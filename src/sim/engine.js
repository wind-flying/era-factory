/**
 * 邻坊的规则。只读 content.js，不出现具体建筑名单以外的分支。
 * 行为由建筑上的字段解释：extractor、recipe、aura、relay、military、pathEffect、offer。
 */
import { buildings, eras, maps, materials, run, yields } from "../data/content.js";

export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

function key(x, y) {
  return x + "," + y;
}

export function parseMap(def) {
  const h = def.rows.length;
  const w = def.rows[0].length;
  const terrain = [];
  const pathTiles = [];
  let core = null;
  for (let y = 0; y < h; y++) {
    if (def.rows[y].length !== w) throw new Error("地图行宽不一致：" + def.id);
    terrain[y] = [];
    for (let x = 0; x < w; x++) {
      const ch = def.rows[y][x];
      terrain[y][x] = ch === "G" ? "grove" : ch === "V" ? "vein" : "plain";
      if (ch === "P" || ch === "C") pathTiles.push({ x, y });
      if (ch === "C") core = { x, y };
    }
  }
  if (!core) throw new Error("地图没有坊核：" + def.id);
  const path = tracePath(pathTiles, core);
  return { id: def.id, name: def.name, w, h, terrain, path, core };
}

function tracePath(tiles, core) {
  const set = new Map(tiles.map((t) => [key(t.x, t.y), t]));
  const neigh = (p) => {
    const out = [];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n = set.get(key(p.x + dx, p.y + dy));
      if (n) out.push(n);
    }
    return out;
  };
  const ends = tiles.filter((t) => neigh(t).length === 1);
  if (ends.length !== 2) throw new Error("来路必须是一条没有分叉的路");
  const start = ends.find((t) => t.x !== core.x || t.y !== core.y);
  const path = [start];
  const seen = new Set([key(start.x, start.y)]);
  while (path.length < tiles.length) {
    const cur = path[path.length - 1];
    const nxt = neigh(cur).find((n) => !seen.has(key(n.x, n.y)));
    if (!nxt) break;
    seen.add(key(nxt.x, nxt.y));
    path.push(nxt);
  }
  if (path.length !== tiles.length) throw new Error("来路没有连到坊核");
  const last = path[path.length - 1];
  if (last.x !== core.x || last.y !== core.y) throw new Error("来路的尽头不是坊核");
  return path;
}

export function createRun(seed = 1, opts = {}) {
  const mapDef = opts.mapId ? maps.find((m) => m.id === opts.mapId) : maps[Math.abs(seed) % maps.length];
  if (!mapDef) throw new Error("没有这张地图");
  const map = parseMap(mapDef);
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
  addBuilding(state, "core", map.core.x, map.core.y, 0);
  for (const type of run.startingHand) addHand(state, type);
  state.sel = { kind: "hand", uid: state.hand[0].uid };
  return state;
}

function addHand(state, type) {
  const item = { uid: state.nextUid++, type };
  state.hand.push(item);
  return item;
}

function addBuilding(state, type, x, y, facing, buffer) {
  const b = {
    uid: state.nextUid++,
    type,
    x,
    y,
    facing: facing || 0,
    buffer: buffer ? { ...buffer } : {},
    armed: false,
    disarmed: false,
    shotsLeft: 0,
  };
  state.buildings.push(b);
  return b;
}

export function defOf(type) {
  return buildings[type];
}

export function buildingAt(state, x, y) {
  return state.buildings.find((b) => b.x === x && b.y === y) || null;
}

export function onPath(state, x, y) {
  return state.map.path.some((p) => p.x === x && p.y === y);
}

export function isCoreTile(state, x, y) {
  return state.map.core.x === x && state.map.core.y === y;
}

export function canPlace(state, type, x, y, ignoreUid = null) {
  const def = buildings[type];
  if (!def) return false;
  if (x < 0 || y < 0 || x >= state.map.w || y >= state.map.h) return false;
  if (isCoreTile(state, x, y)) return false;
  if (state.buildings.some((b) => b.x === x && b.y === y && b.uid !== ignoreUid)) return false;
  const terrain = state.map.terrain[y][x];
  const path = onPath(state, x, y);
  if (def.place === "plain") return terrain === "plain" && !path;
  if (def.place === "plain-or-path") return terrain === "plain";
  if (def.place === "resource") return terrain === "grove" || terrain === "vein";
  return false;
}

export function selectHand(state, uid) {
  if (state.phase !== "place") return;
  if (!state.hand.some((h) => h.uid === uid)) return;
  state.sel = { kind: "hand", uid };
}

export function selectBoard(state, uid) {
  if (state.phase !== "place") return;
  const b = state.buildings.find((item) => item.uid === uid);
  if (!b || b.type === "core") return;
  state.sel = { kind: "board", uid };
}

export function clearSelection(state) {
  state.sel = null;
}

export function selectedType(state) {
  if (!state.sel) return null;
  if (state.sel.kind === "hand") return state.hand.find((h) => h.uid === state.sel.uid)?.type || null;
  return state.buildings.find((b) => b.uid === state.sel.uid)?.type || null;
}

export function facingFor(state, type, x, y) {
  const aim = buildings[type].aim;
  if (!buildings[type].facing || !aim) return 0;
  let bestF = 0;
  let bestS = 0;
  for (let f = 0; f < 4; f++) {
    const tx = x + DIRS[f][0];
    const ty = y + DIRS[f][1];
    if (tx < 0 || ty < 0 || tx >= state.map.w || ty >= state.map.h) continue;
    let s = 0;
    const terrain = state.map.terrain[ty][tx];
    if (aim.terrains?.includes(terrain)) s += 3;
    const b = buildingAt(state, tx, ty);
    if (b) {
      for (const m of aim.materials || []) {
        if ((b.buffer[m] || 0) > 0) s += 10 + (b.buffer[m] || 0);
      }
      if (b.type === "site") {
        for (const o of yieldsFor(state.map.terrain[b.y][b.x], state.era)) {
          if (aim.materials?.includes(o.material)) s += 8;
        }
      }
      const bd = buildings[b.type];
      if (bd.extractor?.outs) {
        for (const o of bd.extractor.outs) {
          if (aim.materials?.includes(o.material)) s += 8;
        }
      }
      if (bd.recipe?.output && aim.materials?.includes(bd.recipe.output.material)) s += 7;
    }
    if (s > bestS) {
      bestS = s;
      bestF = f;
    }
  }
  return bestF;
}

export function tryPlace(state, x, y) {
  if (state.phase !== "place" || !state.sel) return { ok: false, reason: "noselection" };
  if (state.sel.kind === "hand") {
    const item = state.hand.find((h) => h.uid === state.sel.uid);
    if (!item) return { ok: false, reason: "noselection" };
    if (!canPlace(state, item.type, x, y)) return { ok: false, reason: "invalid" };
    const facing = buildings[item.type].facing ? facingFor(state, item.type, x, y) : 0;
    const b = addBuilding(state, item.type, x, y, facing);
    state.hand = state.hand.filter((h) => h.uid !== item.uid);
    state.sel = buildings[item.type].facing ? { kind: "board", uid: b.uid } : nextHandSel(state);
    return { ok: true, uid: b.uid };
  }
  const b = state.buildings.find((item) => item.uid === state.sel.uid);
  if (!b || b.type === "core") return { ok: false, reason: "noselection" };
  if (b.x === x && b.y === y) return { ok: true, uid: b.uid };
  if (!canPlace(state, b.type, x, y, b.uid)) return { ok: false, reason: "invalid" };
  b.x = x;
  b.y = y;
  return { ok: true, uid: b.uid };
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
  state.phase = "work";
  state.tick = 0;
  state.sel = null;
  state.producedToday = {};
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

export function runOneTick(state) {
  const events = [];
  const list = [...state.buildings].sort((a, b) => {
    const d = workOrder(a) - workOrder(b);
    return d || a.uid - b.uid;
  });
  for (const b of list) {
    const def = buildings[b.type];
    if (def.extractor) {
      for (const o of extractorOuts(state, b, def)) {
        gain(state, b, o.material, o.amount);
        events.push({ type: "produce", x: b.x, y: b.y, uid: b.uid, material: o.material, amount: o.amount });
      }
      continue;
    }
    if (def.recipe) events.push(...runRecipe(state, b, def));
  }
  return events;
}

function workOrder(b) {
  const def = buildings[b.type];
  if (def.extractor) return 0;
  if (def.recipe) return def.recipe.order ?? 2;
  return 9;
}

function extractorOuts(state, b, def) {
  if (def.extractor.fromTerrain) return yieldsFor(state.map.terrain[b.y][b.x], state.era);
  return def.extractor.outs || [];
}

export function yieldsFor(terrain, era) {
  const table = yields[terrain];
  if (!table) return [];
  let best = null;
  for (const row of table) {
    if (row.minEra <= era && (!best || row.minEra >= best.minEra)) best = row;
  }
  return best ? best.outs : [];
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
    } else if (found && found.building.uid === primary.building.uid) {
      const left = found.building.buffer[found.mat] || 0;
      const opt = cat.options[found.mat];
      const tiers = Math.min(opt.cap, Math.floor(left / opt.per));
      if (tiers > 0 && left >= 1) {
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
  return [
    {
      type: "produce",
      x: b.x,
      y: b.y,
      uid: b.uid,
      material: recipe.output.material,
      amount,
      batch: batching,
      mult: M,
    },
  ];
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

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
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

export function totalStock(state, material) {
  let n = 0;
  for (const b of state.buildings) n += b.buffer[material] || 0;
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
  const band = run.waves.find((row) => today >= row.minToday) || run.waves[run.waves.length - 1];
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
      events.push({
        type: "core",
        amount: bite,
        x: path[path.length - 1].x,
        y: path[path.length - 1].y,
        enemy: e.id,
      });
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
    const dmg = mil.damage;
    target.hp -= dmg;
    tower.shotsLeft -= 1;
    state.towerShotsFired += 1;
    events.push({ type: "shot", x: tower.x, y: tower.y, tx: target.x, ty: target.y, amount: dmg, enemy: target.id });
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
    return end(state, "lose", state.morningMult < 3 ? "coreLow" : "core");
  }
  if ((state.producedToday.ingot || 0) >= run.winIngot) return end(state, "win", "win");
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

export function choose(state, typeId) {
  if (state.phase !== "choice") return { ok: false };
  if (!state.choiceOptions.includes(typeId)) return { ok: false };
  state.era = state.pendingEraIndex;
  state.eraUnlockedDay = state.day;
  state.justEra = true;
  addHand(state, typeId);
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
  const tower = state.hand.find((h) => buildings[h.type].military && !placed(h.type));
  if (tower && state.morningMult >= (buildings[tower.type].offer?.scaleAt ?? 3)) {
    state.sel = { kind: "hand", uid: tower.uid };
    return;
  }
  const first = buildings[state.hand[0].type];
  if (first.extractor && !first.pathEffect) {
    const workshop = state.hand.find((h) => buildings[h.type].recipe && !placed(h.type));
    if (workshop) {
      state.sel = { kind: "hand", uid: workshop.uid };
      return;
    }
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
  return { produced, variety, isolated: countIsolated(state), starved: state.starvedToday, open: openTerrain(state) };
}

function countIsolated(state) {
  const workshops = state.buildings.filter((b) => buildings[b.type].recipe);
  if (!workshops.length) return 0;
  let n = 0;
  for (const site of state.buildings) {
    if (site.type !== "site") continue;
    const linked = workshops.some(
      (w) => portOk(state, w, site, "front") || portOk(state, w, site, "side") || portOk(state, w, site, "any"),
    );
    if (!linked) n += 1;
  }
  return n;
}

function openTerrain(state) {
  let n = 0;
  for (let y = 0; y < state.map.h; y++) {
    for (let x = 0; x < state.map.w; x++) {
      const t = state.map.terrain[y][x];
      if (t !== "grove" && t !== "vein") continue;
      if (buildingAt(state, x, y)) continue;
      n += 1;
    }
  }
  return n;
}

export function scoreOffer(state, def, report = makeReport(state)) {
  if (!def.offer) return -1;
  if ((def.minEra || 0) > state.era) return -1;
  if (countOf(state, def.id) >= (def.maxCount ?? 99)) return -1;
  if (def.tags?.includes("era-choice") && state.eraUnlockedDay != null && state.day === state.eraUnlockedDay) return -1;
  let s = 0;
  for (const [m, qty] of Object.entries(report.produced)) s += qty * (def.offer.affinity?.[m] || 0);
  s += (report.variety || 0) * (def.offer.variety || 0);
  s += (report.isolated || 0) * (def.offer.isolatedWeight || 0);
  s += (report.starved || 0) * (def.offer.starvedWeight || 0);
  s += (report.open || 0) * (def.offer.openTerrainWeight || 0);
  if (def.offer.scaleWith === "lowStock" && state.morningMult <= 1) s += def.offer.scaleWeight || 0;
  if (def.offer.scaleWith === "highStock" && state.morningMult >= (def.offer.scaleAt || 3)) s += def.offer.scaleWeight || 0;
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
  const pool = era.choices.filter((id) => {
    const def = buildings[id];
    return countOf(state, id) < (def.maxCount ?? 1);
  });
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
    stock: totalStock(state, "ingot"),
  };
  for (const line of def.offer?.reasons || []) {
    if (matchIf(line.if, ctx)) {
      return line.text.replaceAll("{mult}", String(ctx.mult)).replaceAll("{stock}", String(ctx.stock));
    }
  }
  return def.blurb || "";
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
      if (b) line += b.type === "core" ? "C" : b.type[0].toUpperCase();
      else if (onPath(state, x, y)) line += "·";
      else if (state.map.terrain[y][x] === "grove") line += "g";
      else if (state.map.terrain[y][x] === "vein") line += "v";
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
      return `${buildings[b.type].name}@${b.x},${b.y}:${DIRS_NAME[b.facing]}${stocks ? "(" + stocks + ")" : ""}`;
    })
    .join(" ");
  lines.push(buf);
  return lines.join("\n");
}

const DIRS_NAME = ["北", "东", "南", "西"];

export function handTypes(state) {
  return state.hand.map((h) => h.type);
}
