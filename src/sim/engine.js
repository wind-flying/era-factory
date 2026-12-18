/**
 * 邻坊的规则。只解释 content.js 里的字段。
 * 资源点、收集范围、纪元挪动和结算锁定都由字段决定。
 */
import { buildings, eras, materials, run } from "../data/content.js";

export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

function key(x, y) {
  return `${x},${y}`;
}

function rngOf(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function turnsOf(path) {
  let n = 0;
  for (let i = 2; i < path.length; i++) {
    const dx0 = path[i - 1].x - path[i - 2].x;
    const dy0 = path[i - 1].y - path[i - 2].y;
    const dx1 = path[i].x - path[i - 1].x;
    const dy1 = path[i].y - path[i - 1].y;
    if (dx0 !== dx1 || dy0 !== dy1) n += 1;
  }
  return n;
}

function borderCells(w, h) {
  const cells = [];
  for (let x = 0; x < w; x++) {
    cells.push({ x, y: 0 });
    if (h > 1) cells.push({ x, y: h - 1 });
  }
  for (let y = 1; y < h - 1; y++) {
    cells.push({ x: 0, y });
    if (w > 1) cells.push({ x: w - 1, y });
  }
  return cells;
}

function tryWalk(rand, w, h, target) {
  const borders = borderCells(w, h);
  const start = borders[Math.floor(rand() * borders.length)];
  const path = [{ x: start.x, y: start.y }];
  const seen = new Set([key(start.x, start.y)]);
  while (path.length < target) {
    const cur = path[path.length - 1];
    const prev = path.length > 1 ? path[path.length - 2] : null;
    const opts = [];
    for (const [dx, dy] of DIRS) {
      const x = cur.x + dx;
      const y = cur.y + dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if (seen.has(key(x, y))) continue;
      let score = rand();
      if (prev && (dx !== cur.x - prev.x || dy !== cur.y - prev.y)) score += 0.7;
      opts.push({ x, y, score });
    }
    if (!opts.length) return null;
    opts.sort((a, b) => b.score - a.score);
    const pick = opts[0];
    seen.add(key(pick.x, pick.y));
    path.push({ x: pick.x, y: pick.y });
  }
  if (turnsOf(path) < 2) return null;
  return path;
}

function fallbackPath(w, h) {
  const path = [];
  const bend = Math.min(2, w - 1);
  for (let x = 0; x <= bend; x++) path.push({ x, y: 1 });
  for (let y = 2; y <= h - 2; y++) path.push({ x: bend, y });
  for (let x = bend + 1; x < w; x++) path.push({ x, y: h - 2 });
  return path;
}

function checkPath(path, w, h) {
  if (!path || path.length < 2) throw new Error("来路太短");
  const seen = new Set();
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (p.x < 0 || p.y < 0 || p.x >= w || p.y >= h) throw new Error("来路超出棋盘");
    const id = key(p.x, p.y);
    if (seen.has(id)) throw new Error("来路重叠");
    seen.add(id);
    if (i > 0 && dist(p, path[i - 1]) !== 1) throw new Error("来路不是正交的");
  }
}

function plainMap(w, h, path) {
  checkPath(path, w, h);
  const terrain = [];
  for (let y = 0; y < h; y++) terrain[y] = Array(w).fill("plain");
  const core = path[path.length - 1];
  return { id: "route", name: "", w, h, terrain, path, core: { x: core.x, y: core.y } };
}

export function generateRoute(seed, board = run.board) {
  const rand = rngOf(seed);
  const minLen = board.minPath;
  const maxLen = board.maxPath;
  for (let attempt = 0; attempt < 60; attempt++) {
    const target = minLen + Math.floor(rand() * (maxLen - minLen + 1));
    const path = tryWalk(rand, board.w, board.h, target);
    if (path) return plainMap(board.w, board.h, path);
  }
  return plainMap(board.w, board.h, fallbackPath(board.w, board.h));
}

function mapFromLayout(layout) {
  const path = layout.path.map((p) => ({ x: p.x, y: p.y }));
  return plainMap(layout.w, layout.h, path);
}

function onPathMap(map, x, y) {
  return map.path.some((p) => p.x === x && p.y === y);
}

function openness(map, x, y, other) {
  let n = 0;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
    if (onPathMap(map, nx, ny)) continue;
    if (other && other.x === nx && other.y === ny) continue;
    n += 1;
  }
  return n;
}

function blanksOf(map, buildingsOnIt) {
  const taken = new Set(buildingsOnIt.map((b) => key(b.x, b.y)));
  const tiles = [];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      if (onPathMap(map, x, y) || taken.has(key(x, y))) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

function placeStartNodes(state) {
  const open = blanksOf(state.map, state.buildings);
  const gap = run.board.nodeGap;
  let best = null;
  for (let i = 0; i < open.length; i++) {
    for (let j = i + 1; j < open.length; j++) {
      const d = dist(open[i], open[j]);
      if (d < gap) continue;
      const room = openness(state.map, open[i].x, open[i].y, open[j]) + openness(state.map, open[j].x, open[j].y, open[i]);
      const score = room * 10 + d;
      if (!best || score > best.score) best = { a: open[i], b: open[j], score };
    }
  }
  if (!best && open.length >= 2) best = { a: open[0], b: open[open.length - 1] };
  if (!best) return;
  addBuilding(state, run.startNodes[0], best.a.x, best.a.y, 0, { committed: false });
  addBuilding(state, run.startNodes[1], best.b.x, best.b.y, 0, { committed: false });
}

export function createRun(seed = 1, opts = {}) {
  const map = opts.layout ? mapFromLayout(opts.layout) : generateRoute(seed);
  const state = {
    seed,
    map,
    day: 1,
    phase: "place",
    era: 0,
    eraUnlockedDay: null,
    buildings: [],
    hand: [],
    offers: [],
    choiceOptions: [],
    pendingEraIndex: null,
    nextUid: 1,
    sel: null,
    producedToday: {},
    producedTotal: {},
    collectedToday: {},
    starvedToday: 0,
    tick: 0,
    morningMult: 1,
    morningStock: 0,
    enemies: [],
    coreHp: run.coreHp,
    note: null,
    justEra: false,
    ending: null,
    wave: { count: 0, hp: 0 },
    towerShotsFired: 0,
  };
  addBuilding(state, "core", map.core.x, map.core.y, 0, { committed: true });
  if (opts.layout?.nodes) {
    for (const node of opts.layout.nodes) {
      addBuilding(state, node.type, node.x, node.y, 0, { committed: false });
    }
  } else {
    placeStartNodes(state);
  }
  for (const type of run.startingHand) addHand(state, type);
  state.sel = state.hand.length ? { kind: "hand", uid: state.hand[0].uid } : null;
  return state;
}

function addHand(state, type) {
  const item = { uid: state.nextUid++, type };
  state.hand.push(item);
  return item;
}

function addBuilding(state, type, x, y, facing, extra = {}) {
  const b = {
    uid: state.nextUid++,
    type,
    x,
    y,
    facing: facing || 0,
    buffer: extra.buffer ? { ...extra.buffer } : {},
    armed: false,
    disarmed: false,
    shotsLeft: 0,
    committed: extra.committed ?? false,
    adjusted: false,
    fromHand: extra.fromHand ?? false,
  };
  state.buildings.push(b);
  return b;
}

export function buildingAt(state, x, y) {
  return state.buildings.find((b) => b.x === x && b.y === y) || null;
}

export function onPath(state, x, y) {
  return onPathMap(state.map, x, y);
}

export function isCoreTile(state, x, y) {
  return state.map.core.x === x && state.map.core.y === y;
}

export function canMove(state, building) {
  if (!building || state.phase !== "place") return false;
  const def = buildings[building.type];
  if (!def || def.fixed) return false;
  if (!building.committed || building.adjusted) return true;
  if (def.node) return def.node.eraTier < state.era;
  return true;
}

export function canUndo(state, building) {
  return !!(building && state.phase === "place" && building.fromHand && !building.committed);
}

export function canPlace(state, type, x, y, ignoreUid = null) {
  const def = buildings[type];
  if (!def || def.fixed) return false;
  if (x < 0 || y < 0 || x >= state.map.w || y >= state.map.h) return false;
  if (isCoreTile(state, x, y)) return false;
  if (state.buildings.some((b) => b.x === x && b.y === y && b.uid !== ignoreUid)) return false;
  const path = onPath(state, x, y);
  if (def.place === "plain") return !path;
  if (def.place === "plain-or-path") return true;
  return false;
}

export function selectHand(state, uid) {
  if (state.phase !== "place") return;
  if (!state.hand.some((h) => h.uid === uid)) return;
  state.sel = { kind: "hand", uid };
}

export function selectBoard(state, uid) {
  if (state.phase !== "place") return { ok: false };
  const b = state.buildings.find((item) => item.uid === uid);
  if (!b || buildings[b.type].fixed) return { ok: false };
  if (!canMove(state, b)) {
    state.sel = { kind: "locked", uid };
    return { ok: false, reason: "locked" };
  }
  state.sel = { kind: "board", uid };
  return { ok: true };
}

export function clearSelection(state) {
  state.sel = null;
}

export function selectedType(state) {
  if (!state.sel || state.sel.kind === "locked") return null;
  if (state.sel.kind === "hand") return state.hand.find((h) => h.uid === state.sel.uid)?.type || null;
  return state.buildings.find((b) => b.uid === state.sel.uid)?.type || null;
}

export function facingFor(state, type, x, y) {
  const aim = buildings[type].aim;
  if (!buildings[type].facing || !aim) return 0;
  let bestF = 0;
  let bestS = -1;
  for (let f = 0; f < 4; f++) {
    const tx = x + DIRS[f][0];
    const ty = y + DIRS[f][1];
    if (tx < 0 || ty < 0 || tx >= state.map.w || ty >= state.map.h) continue;
    const other = buildingAt(state, tx, ty);
    if (!other) continue;
    let s = 0;
    for (const m of aim.materials || []) {
      if ((other.buffer[m] || 0) > 0) s += 10 + (other.buffer[m] || 0);
    }
    const outs = buildings[other.type].node?.outs || buildings[other.type].produce?.outs || [];
    for (const o of outs) {
      if (aim.materials?.includes(o.material)) s += 8;
    }
    const recipe = buildings[other.type].recipe;
    if (recipe?.output && aim.materials?.includes(recipe.output.material)) s += 7;
    if (s > bestS) {
      bestS = s;
      bestF = f;
    }
  }
  return bestF;
}

export function tryPlace(state, x, y) {
  if (state.phase !== "place" || !state.sel || state.sel.kind === "locked") return { ok: false, reason: "noselection" };
  if (state.sel.kind === "hand") {
    const item = state.hand.find((h) => h.uid === state.sel.uid);
    if (!item) return { ok: false, reason: "noselection" };
    if (!canPlace(state, item.type, x, y)) return { ok: false, reason: "invalid" };
    const facing = buildings[item.type].facing ? facingFor(state, item.type, x, y) : 0;
    const b = addBuilding(state, item.type, x, y, facing, { committed: false, fromHand: true });
    state.hand = state.hand.filter((h) => h.uid !== item.uid);
    state.sel = buildings[item.type].facing ? { kind: "board", uid: b.uid } : nextHandSel(state);
    return { ok: true, uid: b.uid };
  }
  const b = state.buildings.find((item) => item.uid === state.sel.uid);
  if (!b) return { ok: false, reason: "noselection" };
  if (!canMove(state, b)) return { ok: false, reason: "locked" };
  if (b.x === x && b.y === y) return { ok: true, uid: b.uid };
  if (!canPlace(state, b.type, x, y, b.uid)) return { ok: false, reason: "invalid" };
  b.x = x;
  b.y = y;
  b.adjusted = true;
  return { ok: true, uid: b.uid };
}

export function undoPlacement(state) {
  if (state.phase !== "place" || state.sel?.kind !== "board") return { ok: false };
  const b = state.buildings.find((item) => item.uid === state.sel.uid);
  if (!canUndo(state, b)) return { ok: false };
  state.buildings = state.buildings.filter((item) => item.uid !== b.uid);
  const item = addHand(state, b.type);
  state.sel = { kind: "hand", uid: item.uid };
  return { ok: true };
}

function nextHandSel(state) {
  return state.hand.length ? { kind: "hand", uid: state.hand[0].uid } : null;
}

export function rotateSelection(state) {
  if (state.phase !== "place" || state.sel?.kind !== "board") return { ok: false };
  const b = state.buildings.find((item) => item.uid === state.sel.uid);
  if (!b || !buildings[b.type].facing) return { ok: false };
  b.facing = (b.facing + 1) % 4;
  return { ok: true, facing: b.facing };
}

export function beginWork(state) {
  if (state.phase !== "place") return { ok: false };
  for (const b of state.buildings) {
    b.committed = true;
    b.adjusted = false;
  }
  state.phase = "work";
  state.tick = 0;
  state.sel = null;
  state.producedToday = {};
  state.collectedToday = {};
  state.starvedToday = 0;
  state.towerShotsFired = 0;
  state.justEra = false;
  return { ok: true };
}

export function step(state) {
  if (state.phase === "work") {
    const events = runOneTick(state);
    state.tick += 1;
    if (state.tick >= run.ticksPerDay) finishWork(state);
    return events;
  }
  if (state.phase === "combat") return stepCombat(state);
  return [];
}

export function resolveUntilDecision(state) {
  let guard = 0;
  while ((state.phase === "work" || state.phase === "combat") && guard < 800) {
    step(state);
    guard += 1;
  }
  return state;
}

function workOrder(b) {
  const def = buildings[b.type];
  if (def.node || def.produce) return 0;
  if (def.recipe) return def.recipe.order ?? 2;
  return 9;
}

function directOuts(def) {
  if (def.node) return def.node.outs;
  if (def.produce) return def.produce.outs;
  return null;
}

export function runOneTick(state) {
  const events = [];
  const list = [...state.buildings].sort((a, b) => workOrder(a) - workOrder(b) || a.uid - b.uid);
  for (const b of list) {
    const def = buildings[b.type];
    const outs = directOuts(def);
    if (outs) {
      for (const o of outs) {
        gain(state, b, o.material, o.amount);
        events.push({ type: "produce", x: b.x, y: b.y, uid: b.uid, material: o.material, amount: o.amount });
      }
      continue;
    }
    if (def.recipe) events.push(...runRecipe(state, b, def));
  }
  return events;
}

function gain(state, b, material, amount, count = true) {
  if (amount <= 0) return;
  b.buffer[material] = (b.buffer[material] || 0) + amount;
  if (!count) return;
  state.producedToday[material] = (state.producedToday[material] || 0) + amount;
  state.producedTotal[material] = (state.producedTotal[material] || 0) + amount;
}

function runRecipe(state, b, def) {
  const recipe = def.recipe;
  const primary = findSource(state, b, {
    port: recipe.primary.port,
    materials: recipe.primary.materials,
    amount: recipe.primary.consume,
    reach: recipe.primary.reach,
  });
  if (!primary) return [{ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "input" }];

  let laborSrc = null;
  if (def.labor) {
    laborSrc = findSource(state, b, { port: "any", materials: [def.labor.material], amount: def.labor.amount });
    if (!laborSrc) {
      state.starvedToday += 1;
      return [{ type: "starve", x: b.x, y: b.y, uid: b.uid }];
    }
  }

  const M = recipe.scale === "ingot" ? Math.min(state.morningMult, recipe.multCap ?? Infinity) : 1;
  let consume = recipe.primary.consume;
  let batching = false;
  const batch = recipe.batch;
  if (
    batch &&
    hasCap(state, batch.requires) &&
    M >= batch.minMult &&
    primary.have >= batch.inputAtLeast &&
    primary.have >= consume + batch.extraConsume
  ) {
    consume = consume + batch.extraConsume;
    batching = true;
  }
  if (primary.have < consume) return [{ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "input" }];

  pullFrom(primary, consume);
  if (laborSrc) pullFrom(laborSrc, def.labor.amount);

  let catalystBonus = 0;
  const cat = recipe.catalyst;
  if (cat && hasCap(state, cat.requires)) {
    const found = findSource(state, b, { port: cat.port, materials: Object.keys(cat.options), amount: 1 });
    if (found && found.building.uid !== primary.building.uid) {
      const opt = cat.options[found.mat];
      const tiers = Math.min(opt.cap, Math.floor(found.have / opt.per));
      if (tiers > 0) {
        pullFrom(found, 1);
        catalystBonus = tiers * opt.add * M;
      }
    }
  }

  const aura = auraBonus(state, b);
  const inputBonus = (recipe.inputBonus?.[primary.mat] || 0) * M;
  const scaled = recipe.pace === "surge" && !batching ? 1 : M;
  const batchBonus = batching ? batch.bonus * M : 0;
  const amount = Math.floor(recipe.output.base * scaled + inputBonus + catalystBonus + aura + batchBonus);
  if (amount > 0) gain(state, b, recipe.output.material, amount, recipe.counts !== false);
  return [{ type: "produce", x: b.x, y: b.y, uid: b.uid, material: recipe.output.material, amount, batch: batching, mult: M }];
}

function auraBonus(state, building) {
  let add = 0;
  for (const other of state.buildings) {
    const aura = buildings[other.type].aura;
    if (!aura || other.uid === building.uid) continue;
    if (!auraTouches(state, other, building, aura)) continue;
    const stock = other.buffer[aura.material] || 0;
    add += Math.min(aura.cap, Math.floor(stock / aura.per)) * aura.add;
  }
  return add;
}

function auraTouches(state, source, target, aura) {
  if (sameZone(state, source, target)) return true;
  const d = dist(source, target);
  return d > 0 && d <= (aura.range || 1);
}

function orthogonal(a, b) {
  return dist(a, b) === 1;
}

function sameZone(state, a, b) {
  if (a.x === b.x && a.y === b.y) return false;
  for (const r of state.buildings) {
    const relay = buildings[r.type].relay;
    if (!relay) continue;
    if (dist(r, a) <= relay.radius && dist(r, b) <= relay.radius) return true;
  }
  return false;
}

function portOk(state, building, target, port, reach = 1) {
  if (building.uid === target.uid) return false;
  if (sameZone(state, building, target)) return true;
  if (reach > 1 && dist(building, target) > 0 && dist(building, target) <= reach) return true;
  if (port === "any") return orthogonal(building, target);
  const dir = DIRS[building.facing];
  if (port === "front") return target.x === building.x + dir[0] && target.y === building.y + dir[1];
  if (port === "side") {
    const left = DIRS[(building.facing + 3) % 4];
    const right = DIRS[(building.facing + 1) % 4];
    return (
      (target.x === building.x + left[0] && target.y === building.y + left[1]) ||
      (target.x === building.x + right[0] && target.y === building.y + right[1])
    );
  }
  return false;
}

function findSource(state, building, spec) {
  let best = null;
  for (const other of state.buildings) {
    if (!portOk(state, building, other, spec.port, spec.reach || 1)) continue;
    for (let i = 0; i < spec.materials.length; i++) {
      const mat = spec.materials[i];
      const have = other.buffer[mat] || 0;
      if (have >= spec.amount) {
        const candidate = { building: other, mat, have, prefer: i };
        if (!best || candidate.prefer < best.prefer || (candidate.prefer === best.prefer && candidate.have > best.have)) {
          best = candidate;
        }
        break;
      }
    }
  }
  return best;
}

function pullFrom(src, amount) {
  src.building.buffer[src.mat] -= amount;
  if (src.building.buffer[src.mat] <= 0) delete src.building.buffer[src.mat];
  src.have -= amount;
}

export function coverageZones(state) {
  const sources = [];
  const links = [];
  for (const b of state.buildings) {
    const def = buildings[b.type];
    if (def.collect) sources.push(b);
    else if (def.collectRelay) links.push(b);
  }
  const active = sources.map((b) => ({ b, radius: buildings[b.type].collect.radius }));
  const used = new Set(sources.map((b) => b.uid));
  let grew = true;
  while (grew) {
    grew = false;
    for (const b of links) {
      if (used.has(b.uid)) continue;
      if (!active.some((z) => dist(z.b, b) <= z.radius)) continue;
      used.add(b.uid);
      active.push({ b, radius: buildings[b.type].collectRelay.radius });
      grew = true;
    }
  }
  return active;
}

function nearestZone(zones, x, y) {
  let best = null;
  for (const z of zones) {
    const d = Math.abs(z.b.x - x) + Math.abs(z.b.y - y);
    if (d <= z.radius && (!best || d < best.d)) best = { b: z.b, radius: z.radius, d };
  }
  return best;
}

export function isCovered(state, x, y) {
  return !!nearestZone(coverageZones(state), x, y);
}

export function isOutsideProducer(state, building) {
  if (!building) return false;
  const def = buildings[building.type];
  if (!def?.node && !def?.produce && !def?.recipe) return false;
  return !isCovered(state, building.x, building.y);
}

function sweep(state) {
  const zones = coverageZones(state);
  if (!zones.length) return;
  for (const b of state.buildings) {
    const zone = nearestZone(zones, b.x, b.y);
    if (!zone || zone.b.uid === b.uid) continue;
    const entries = Object.entries(b.buffer);
    if (!entries.length) continue;
    for (const [material, amount] of entries) {
      if (!amount) continue;
      zone.b.buffer[material] = (zone.b.buffer[material] || 0) + amount;
      state.collectedToday[material] = (state.collectedToday[material] || 0) + amount;
    }
    b.buffer = {};
  }
}

export function totalStock(state, material) {
  let n = 0;
  const zones = coverageZones(state);
  for (const b of state.buildings) {
    if (!nearestZone(zones, b.x, b.y)) continue;
    n += b.buffer[material] || 0;
  }
  return n;
}

export function multFromStock(state, stock) {
  const economy = eras[state.era].economy;
  const steps = Math.floor((stock || 0) / economy.stockStep);
  return Math.max(1, Math.min(economy.multCap, (economy.multAdd || 0) + 1 + steps));
}

function hasCap(state, name) {
  if (!name) return true;
  return (eras[state.era].capabilities || []).includes(name);
}

function finishWork(state) {
  sweep(state);
  state.wave = wavePlan(state);
  if (state.wave.count > 0) {
    armTowers(state);
    spawn(state, state.wave);
    state.phase = "combat";
    state.combatSteps = 0;
  } else {
    state.enemies = [];
    finishCombat(state);
  }
}

export function wavePlan(state) {
  if (state.day <= run.openingSafeDays) return { count: 0, hp: 0, dev: 0 };
  const today = state.producedToday.ingot || 0;
  const band =
    run.waves.find((row) => (row.minDay == null || state.day >= row.minDay) && today >= (row.minToday ?? 0)) ||
    run.waves[run.waves.length - 1];
  return { count: band.count, hp: band.hp, dev: today };
}

function armTowers(state) {
  for (const b of state.buildings) {
    const mil = buildings[b.type].military;
    b.armed = false;
    b.disarmed = false;
    b.shotsLeft = 0;
    if (!mil) continue;
    const src = findSource(state, b, { port: mil.port, materials: [mil.ammo], amount: 1 });
    if (!src) {
      b.disarmed = true;
      continue;
    }
    const take = Math.min(src.have, Math.max(1, Math.ceil(src.have * (mil.upkeep ?? 0.5))));
    pullFrom(src, take);
    b.armed = true;
    b.shotsLeft = state.morningMult;
    b.upkeepTaken = take;
  }
}

function spawn(state, plan) {
  state.enemies = [];
  for (let i = 0; i < plan.count; i++) {
    state.enemies.push({
      id: state.nextUid++,
      pos: -1 - i,
      hp: plan.hp,
      maxHp: plan.hp,
      alive: true,
      x: -1,
      y: -1,
    });
  }
}

function stepCombat(state) {
  const events = [];
  const path = state.map.path;
  const living = state.enemies.filter((e) => e.alive).sort((a, b) => b.pos - a.pos);
  for (const e of living) {
    e.pos += 1;
    if (e.pos < 0) continue;
    if (e.pos >= path.length - 1) {
      e.alive = false;
      const bite = Math.max(1, Math.min(run.enemyAttack, e.hp));
      state.coreHp = Math.max(0, state.coreHp - bite);
      events.push({ type: "core", amount: bite, x: path[path.length - 1].x, y: path[path.length - 1].y, enemy: e.id });
      continue;
    }
    const tile = path[e.pos];
    e.x = tile.x;
    e.y = tile.y;
    const b = buildingAt(state, tile.x, tile.y);
    const pe = b ? buildings[b.type].pathEffect : null;
    if (pe) {
      e.hp -= pe.damage;
      events.push({ type: "path", x: tile.x, y: tile.y, amount: pe.damage, enemy: e.id });
      if (e.hp <= 0) {
        e.alive = false;
        events.push({ type: "dead", x: tile.x, y: tile.y, enemy: e.id });
      }
    }
  }
  for (const tower of state.buildings) {
    const mil = buildings[tower.type].military;
    if (!mil || !tower.armed || tower.shotsLeft <= 0) continue;
    const target = closestEnemy(state, tower, mil.range);
    if (!target) continue;
    target.hp -= mil.damage;
    tower.shotsLeft -= 1;
    state.towerShotsFired += 1;
    events.push({ type: "shot", x: tower.x, y: tower.y, tx: target.x, ty: target.y, amount: mil.damage, enemy: target.id });
    if (target.hp <= 0) {
      target.alive = false;
      events.push({ type: "dead", x: target.x, y: target.y, enemy: target.id });
    }
  }
  state.combatSteps += 1;
  const still = state.enemies.some((e) => e.alive) && state.coreHp > 0;
  const limit = path.length + state.enemies.length + 2;
  if (!still || state.combatSteps > limit || state.coreHp <= 0) {
    finishCombat(state);
    events.push({ type: "combatEnd" });
  }
  return events;
}

function closestEnemy(state, tower, range) {
  let best = null;
  for (const e of state.enemies) {
    if (!e.alive || e.pos < 0) continue;
    if (Math.abs(e.x - tower.x) + Math.abs(e.y - tower.y) > range) continue;
    if (!best || e.pos > best.pos) best = e;
  }
  return best;
}

function finishCombat(state) {
  if (state.phase !== "combat" && state.phase !== "work") return;
  state.note = computeNote(state);
  if (state.coreHp <= 0) {
    state.coreHp = 0;
    return end(state, "lose", state.morningMult < 4 ? "coreLow" : "core");
  }
  if ((state.collectedToday.ingot || 0) >= run.winIngot) return end(state, "win", "win");
  if (state.day >= run.maxDays) return end(state, "lose", "season");
  const nxt = eras[state.era + 1];
  if (nxt?.trigger && (state.producedTotal[nxt.trigger.material] || 0) >= nxt.trigger.amount) {
    state.pendingEraIndex = state.era + 1;
    state.choiceOptions = rollChoices(state, nxt);
    state.phase = "choice";
    return;
  }
  openOffers(state);
}

function end(state, kind, reason) {
  state.phase = kind;
  state.ending = { kind, reason };
  state.enemies = state.enemies.filter((e) => e.alive && e.pos >= 0);
}

function computeNote(state) {
  if (state.buildings.some((b) => buildings[b.type].military && b.disarmed)) return "towerDry";
  if (state.starvedToday > 0) return "starved";
  const furnaces = state.buildings.some((b) => buildings[b.type].recipe?.output?.material === "ingot");
  if (furnaces && !(state.producedToday.ingot > 0)) return "noIngot";
  if (state.justEra) return "eraUp";
  return null;
}

function spawnListed(state, types) {
  for (const type of types || []) {
    if (state.buildings.some((b) => b.type === type)) continue;
    const tiles = blanksOf(state.map, state.buildings);
    if (!tiles.length) continue;
    const i = Math.abs((state.seed + state.day * 17 + type.charCodeAt(0) * 13) % tiles.length);
    const spot = tiles[i];
    addBuilding(state, type, spot.x, spot.y, 0, { committed: false });
  }
}

export function choose(state, typeId) {
  if (state.phase !== "choice") return { ok: false };
  if (!state.choiceOptions.includes(typeId)) return { ok: false };
  state.era = state.pendingEraIndex;
  state.eraUnlockedDay = state.day;
  state.justEra = true;
  addHand(state, typeId);
  spawnListed(state, run.eraSpawns[state.era]);
  state.choiceOptions = [];
  state.morningMult = multFromStock(state, totalStock(state, "ingot"));
  openOffers(state);
  return { ok: true };
}

function openOffers(state) {
  const offers = rollOffers(state);
  if (offers.length) {
    state.offers = offers;
    state.phase = "offer";
  } else beginNextMorning(state);
}

export function acceptOffers(state) {
  if (state.phase !== "offer") return { ok: false };
  for (const o of state.offers) addHand(state, o.type);
  state.offers = [];
  beginNextMorning(state);
  return { ok: true };
}

function beginNextMorning(state) {
  if (state.justEra && state.note !== "towerDry" && state.note !== "starved" && state.note !== "noIngot") state.note = "eraUp";
  state.day += 1;
  state.producedToday = {};
  state.starvedToday = 0;
  state.tick = 0;
  state.enemies = [];
  state.morningStock = totalStock(state, "ingot");
  state.morningMult = multFromStock(state, state.morningStock);
  state.phase = "place";
  selectMorning(state);
}

function selectMorning(state) {
  if (!state.hand.length) {
    state.sel = null;
    return;
  }
  const placed = (type) => state.buildings.some((b) => b.type === type);
  const hut = state.hand.find((h) => buildings[h.type].collect && !placed(h.type));
  if (hut) {
    state.sel = { kind: "hand", uid: hut.uid };
    return;
  }
  const tower = state.hand.find((h) => buildings[h.type].military && !placed(h.type));
  if (tower && state.morningMult >= (buildings[tower.type].offer?.scaleAt ?? 4)) {
    state.sel = { kind: "hand", uid: tower.uid };
    return;
  }
  const workshop = state.hand.find((h) => buildings[h.type].recipe && !placed(h.type));
  if (workshop) {
    state.sel = { kind: "hand", uid: workshop.uid };
    return;
  }
  state.sel = { kind: "hand", uid: state.hand[0].uid };
}

function countOf(state, type) {
  return (
    state.buildings.filter((b) => b.type === type).length +
    state.hand.filter((h) => h.type === type).length +
    state.offers.filter((o) => o.type === type).length
  );
}

function makeReport(state) {
  const produced = state.producedToday;
  const variety = Object.values(produced).filter((n) => n > 0).length;
  return {
    produced,
    variety,
    isolated: countIsolated(state),
    starved: state.starvedToday,
    uncovered: countUncovered(state),
  };
}

function countUncovered(state) {
  return state.buildings.filter((b) => isOutsideProducer(state, b)).length;
}

function countIsolated(state) {
  const workshops = state.buildings.filter((b) => buildings[b.type].recipe);
  let n = 0;
  for (const node of state.buildings) {
    const outs = buildings[node.type].node?.outs;
    if (!outs) continue;
    const linked = workshops.some((w) => {
      const wants = w && buildings[w.type].recipe.primary.materials;
      if (!outs.some((o) => wants.includes(o.material))) return false;
      return portOk(state, w, node, "front") || portOk(state, w, node, "side") || portOk(state, w, node, "any");
    });
    if (!linked) n += 1;
  }
  return n;
}

export function scoreOffer(state, def, report = makeReport(state)) {
  if (!def.offer) return -1;
  if ((def.minEra || 0) > state.era) return -1;
  if (countOf(state, def.id) >= (def.maxCount ?? 99)) return -1;
  if (def.offer.needsPlaced && !state.buildings.some((b) => b.type === def.offer.needsPlaced)) return -1;
  if (def.tags?.includes("era-choice") && state.eraUnlockedDay != null && state.day === state.eraUnlockedDay) return -1;
  let s = 0;
  for (const [m, qty] of Object.entries(report.produced)) s += qty * (def.offer.affinity?.[m] || 0);
  s += (report.variety || 0) * (def.offer.variety || 0);
  s += (report.isolated || 0) * (def.offer.isolatedWeight || 0);
  s += (report.starved || 0) * (def.offer.starvedWeight || 0);
  s += (report.uncovered || 0) * (def.offer.uncoveredWeight || 0);
  if (def.offer.scaleWith === "lowStock" && state.morningMult <= 1) s += def.offer.scaleWeight || 0;
  if (def.offer.scaleWith === "highStock" && state.morningMult >= (def.offer.scaleAt || 4)) s += def.offer.scaleWeight || 0;
  if (s < (def.offer.minScore ?? 1)) return -1;
  return s;
}

function rollOffers(state) {
  const report = makeReport(state);
  return Object.values(buildings)
    .map((def) => ({ def, score: scoreOffer(state, def, report) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.def.id.localeCompare(b.def.id))
    .slice(0, run.offerCount)
    .map((x) => ({ type: x.def.id, reason: fillReason(x.def, state, report), score: x.score }));
}

function rollChoices(state, era) {
  const pool = era.choices.filter((id) => countOf(state, id) < (buildings[id].maxCount ?? 1));
  const n = era.choiceCount ?? pool.length;
  if (pool.length <= n) return pool;
  const report = makeReport(state);
  return pool
    .map((id) => ({ id, score: rawAffinity(buildings[id], report) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, n)
    .map((x) => x.id);
}

function rawAffinity(def, report) {
  let s = 0;
  for (const [m, qty] of Object.entries(report.produced)) s += qty * (def.offer?.affinity?.[m] || 0);
  return s;
}

function fillReason(def, state, report) {
  const ctx = {
    mult: state.morningMult,
    isolated: report.isolated,
    starved: report.starved,
    variety: report.variety,
    uncovered: report.uncovered,
    stock: totalStock(state, "ingot"),
  };
  for (const line of def.offer?.reasons || []) {
    if (matchIf(line.if, ctx)) {
      return line.text.replaceAll("{mult}", String(ctx.mult)).replaceAll("{stock}", String(ctx.stock));
    }
  }
  return "";
}

function matchIf(cond, ctx) {
  if (!cond || cond === "always") return true;
  const m = /^(\w+)(<=|>=|<|>|==)(-?\d+)$/.exec(cond);
  if (!m) return false;
  const v = ctx[m[1]];
  const n = Number(m[3]);
  if (m[2] === "<") return v < n;
  if (m[2] === "<=") return v <= n;
  if (m[2] === ">") return v > n;
  if (m[2] === ">=") return v >= n;
  return v === n;
}

export function describe(state) {
  const lines = [];
  for (let y = 0; y < state.map.h; y++) {
    let line = "";
    for (let x = 0; x < state.map.w; x++) {
      const b = buildingAt(state, x, y);
      if (b) line += b.type === "core" ? "C" : b.type[0];
      else if (onPath(state, x, y)) line += "·";
      else line += ".";
    }
    lines.push(line);
  }
  const buf = state.buildings
    .filter((b) => b.type !== "core")
    .map((b) => {
      const stocks = Object.entries(b.buffer)
        .map(([m, n]) => materials[m].name + n)
        .join("");
      const mark = b.committed ? "" : "未";
      return `${buildings[b.type].name}@${b.x},${b.y}${mark}${stocks ? `(${stocks})` : ""}`;
    })
    .join(" ");
  lines.push(buf);
  return lines.join("\n");
}

export function handTypes(state) {
  return state.hand.map((h) => h.type);
}

export function spawnNode(state, type) {
  spawnListed(state, [type]);
  return state.buildings.find((b) => b.type === type) || null;
}
