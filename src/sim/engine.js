/**
 * 邻坊的规则。只解释 content.js 里的字段。
 * 不写死材料名。关键材料和胜负数字从 run 读取。
 */
import { buildings, eras, materials, offerReason, run } from "../data/content.js";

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

function canExtend(route, next) {
  if (route.some((p) => p.x === next.x && p.y === next.y)) return false;
  const end = route[route.length - 1];
  for (const p of route) {
    if (p.x === end.x && p.y === end.y) continue;
    if (dist(p, next) === 1) return false;
  }
  return true;
}

function growRoute(rand, count) {
  const route = [{ x: 0, y: 0 }];
  while (route.length < count) {
    const end = route[route.length - 1];
    const opts = [];
    for (const [dx, dy] of DIRS) {
      const next = { x: end.x + dx, y: end.y + dy };
      if (canExtend(route, next)) opts.push(next);
    }
    if (!opts.length) return null;
    route.push(opts[Math.floor(rand() * opts.length)]);
  }
  return route;
}

function fallbackRoute(count) {
  const route = [];
  for (let i = 0; i < count; i++) route.push({ x: i, y: 0 });
  return route;
}

function checkPath(path) {
  if (!path || path.length < 2) throw new Error("来路太短");
  const seen = new Set();
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    const id = key(p.x, p.y);
    if (seen.has(id)) throw new Error("来路重叠");
    seen.add(id);
    if (i > 0 && dist(p, path[i - 1]) !== 1) throw new Error("来路不是正交的");
  }
}

function openMap(path) {
  checkPath(path);
  const core = path[path.length - 1];
  return { id: "route", name: "", path, core: { x: core.x, y: core.y } };
}

export function generateRoute(seed, board = run.board) {
  const rand = rngOf(seed);
  const minLen = board.minPath;
  const maxLen = board.maxPath;
  const count = minLen + Math.floor(rand() * (maxLen - minLen + 1));
  for (let attempt = 0; attempt < 80; attempt++) {
    const grown = growRoute(rand, count);
    if (grown) return openMap(grown.reverse());
  }
  return openMap(fallbackRoute(count).reverse());
}

function mapFromLayout(layout) {
  const path = layout.path.map((p) => ({ x: p.x, y: p.y }));
  return openMap(path);
}

function onPathMap(map, x, y) {
  return map.path.some((p) => p.x === x && p.y === y);
}

export function zoneTiles(state) {
  const seen = new Set();
  const tiles = [];
  const add = (x, y) => {
    const id = key(x, y);
    if (seen.has(id) || !inBuildZone(state, x, y)) return;
    seen.add(id);
    tiles.push({ x, y });
  };
  const radius = buildRadius(state);
  for (const p of state.map.path) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= radius) add(p.x + dx, p.y + dy);
      }
    }
  }
  for (const b of state.buildings) {
    const expand = buildings[b.type]?.anchor?.expand || 0;
    for (let dy = -expand; dy <= expand; dy++) {
      for (let dx = -expand; dx <= expand; dx++) {
        if (Math.abs(dx) + Math.abs(dy) <= expand) add(b.x + dx, b.y + dy);
      }
    }
  }
  return tiles;
}

export function mapBounds(state) {
  const tiles = zoneTiles(state);
  let minX = state.map.core.x;
  let minY = state.map.core.y;
  let maxX = state.map.core.x;
  let maxY = state.map.core.y;
  for (const t of tiles) {
    if (t.x < minX) minX = t.x;
    if (t.y < minY) minY = t.y;
    if (t.x > maxX) maxX = t.x;
    if (t.y > maxY) maxY = t.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function eraOf(state) {
  return eras[state.era] || eras[0];
}

function keyMaterial(state) {
  return eraOf(state).keyMaterial;
}

export function towerAmmo(state, def = null) {
  const own = def?.military?.ammo;
  if (own === "") return null; // 明确写空串 = 不吃弹药
  return own || eraOf(state).towerAmmo;
}

function eraReady(state, era) {
  if (!era) return false;
  if (era.triggerAll) return era.triggerAll.every((mat) => (state.producedTotal[mat] || 0) > 0);
  if (era.trigger) return (state.producedTotal[era.trigger.material] || 0) >= era.trigger.amount;
  return false;
}

function hasCard(state, type) {
  return state.blueprints.includes(type);
}

export function buildRadius(state) {
  return eraOf(state).buildRadius || 1;
}

function inBaseZone(state, x, y) {
  const radius = buildRadius(state);
  if (dist({ x, y }, state.map.core) <= radius) return true;
  return state.map.path.some((p) => dist(p, { x, y }) <= radius);
}

/** 只看给定的这几座扩建点，能不能够到这一格。读档理范围时按层验证用。 */
function zoneWith(state, x, y, anchors, ignoreUid = null) {
  if (inBaseZone(state, x, y)) return true;
  for (const b of anchors) {
    if (ignoreUid != null && b.uid === ignoreUid) continue;
    if (dist(b, { x, y }) <= buildings[b.type].anchor.expand) return true;
  }
  return false;
}

function anchorsOf(state) {
  return state.buildings.filter((b) => buildings[b.type]?.anchor);
}

/**
 * 从基地和来路出发，一层层把站得住的扩建点收进来。
 * 一座扩建点只有挨着已经站得住的范围，才算数；两座互相撑着的谁也进不来，
 * 也就没法轮流往外挪、把范围一路搬到棋盘边上。
 */
export function trustedAnchors(state, ignoreUid = null) {
  const anchors = anchorsOf(state).filter((b) => b.uid !== ignoreUid);
  const trusted = [];
  for (let pass = 0; pass <= anchors.length; pass++) {
    let grew = false;
    for (const b of anchors) {
      if (trusted.includes(b)) continue;
      if (zoneWith(state, b.x, b.y, trusted)) {
        trusted.push(b);
        grew = true;
      }
    }
    if (!grew) break;
  }
  return trusted;
}

/**
 * 建造范围：基地和来路周围，加上站得住的扩建点各自己那一圈。
 * 扩建点可以一层贴一层往外接，这一回合里新放的也算，所以能一回合连着铺几层。
 */
export function inBuildZone(state, x, y, ignoreUid = null) {
  return zoneWith(state, x, y, trustedAnchors(state, ignoreUid));
}

/**
 * 扩建点的范围里是不是站着「靠它才站得住」的建筑。只有这种才算承担东西，这一回合才搬不动。
 * 本来就落在基地或别的扩建点范围里的建筑不算：它不靠这座扩建点，挪走它照样在。
 * 别的扩建点也不算：一座垫一座往外接是允许的，接起来的几座还能继续调位置，
 * 因为每挪一次都得落在现有范围里，范围不会靠垫脚无限长出去。
 */
export function anchorHoldsBuildings(state, stake) {
  if (!stake) return false;
  const expand = buildings[stake.type]?.anchor?.expand || 0;
  if (!expand) return false;
  return state.buildings.some((b) => {
    const other = buildings[b.type];
    // 基地和来路是地形，不算压着东西；别的扩建点也不算，一座垫一座往外接是允许的。
    if (!other || other.fixed || other.anchor) return false;
    if (dist(stake, b) > expand) return false;
    // 自己就能站住的建筑不算压在扩建点上（比如本来就在基地范围里）
    return !inBuildZone(state, b.x, b.y, stake.uid);
  });
}

function movingAnchor(state, ignoreUid) {
  if (ignoreUid == null) return null;
  const building = state.buildings.find((item) => item.uid === ignoreUid);
  if (!building || !buildings[building.type]?.anchor) return null;
  return building;
}

function anchorMoveKeepsBuildings(state, stake, x, y) {
  // 挨着这座扩建点站着的建筑，挪完还得够得着。每座都忽略它自己的扩张，
  // 不然扩建点自带的那一圈会让检查永远成立。
  const others = state.buildings.filter((b) => b.uid !== stake.uid);
  const covered = others.filter((b) => inBuildZone(state, b.x, b.y, b.uid));
  const ox = stake.x;
  const oy = stake.y;
  stake.x = x;
  stake.y = y;
  const ok = covered.every((b) => inBuildZone(state, b.x, b.y, b.uid));
  stake.x = ox;
  stake.y = oy;
  return ok;
}

function placeStartNodes(state) {
  // 资源点不再自动落地，开局以卡片发到手上，由玩家自己选位置。
  unlockList(state, run.startNodes);
}

function unlockList(state, ids) {
  for (const id of ids || []) {
    if (!state.blueprints.includes(id)) state.blueprints.push(id);
  }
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
    blueprints: [],
    offers: [],
    choiceOptions: [],
    pendingEraIndex: null,
    nextUid: 1,
    sel: null,
    producedToday: {},
    producedTotal: {},
    seenMaterials: [],
    collectedToday: {},
    collectedTotal: {},
    stock: {},
    clayDay: null,
    eraChoiceFrom: null,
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
    upgradeCount: {},
  };
  addBuilding(state, "core", map.core.x, map.core.y, 0, { committed: true });
  unlockList(state, eras[0].unlock);
  if (opts.layout?.nodes?.length) {
    for (const node of opts.layout.nodes) {
      addBuilding(state, node.type, node.x, node.y, 0, { committed: false });
    }
  } else {
    placeStartNodes(state);
  }
  const firstCard = run.startNodes.find((type) => state.blueprints.includes(type)) || state.blueprints[0];
  state.sel = firstCard ? { kind: "blueprint", type: firstCard } : null;
  return state;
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
    fromBuild: extra.fromBuild ?? false,
    paid: extra.paid ? { ...extra.paid } : {},
    level: extra.level || 0,
    upgradedToday: 0,
    upgradePaid: {},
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

/**
 * 这座扩建点这一回合为什么搬不动。"busy" 是范围里站着真建筑，
 * "holds" 是外面的扩建点全靠它撑着。null 表示能搬。
 */
export function anchorLockReason(state, stake) {
  if (!stake || !buildings[stake.type]?.anchor) return null;
  if (anchorHoldsBuildings(state, stake)) return "busy";
  const total = anchorsOf(state).length;
  if (trustedAnchors(state, stake.uid).length !== total - 1) return "holds";
  return null;
}

export function canMove(state, building) {
  if (!building || state.phase !== "place") return false;
  const def = buildings[building.type];
  if (!def || def.fixed) return false;
  if (def.anchor) return anchorLockReason(state, building) === null;
  if (!building.committed || building.adjusted) return true;
  // 资源点跟普通建筑一样，结算后也能挪。能放几座仍看 node.quota。
  return true;
}

export function canUndo(state, building) {
  return !!(building && state.phase === "place" && building.fromBuild && !building.committed);
}

export function canUndoUpgrade(state, building) {
  return !!(building && state.phase === "place" && building.upgradedToday > 0);
}

export function copiesOf(state, type) {
  return state.buildings.filter((b) => b.type === type).length;
}

export function buildCost(state, type) {
  const def = buildings[type];
  if (!def) return {};
  const built = copiesOf(state, type);
  const free = def.freeCopies || 0;
  if (built < free) return {};
  const paid = built - free;
  const cost = { ...(def.cost || {}) };
  const curve = def.growth;
  const strain = curve ? 1 + (curve.factor || 0) * Math.max(0, paid - (curve.after ?? 0)) : 1;
  for (const [mat, step] of Object.entries(def.costStep || {})) {
    cost[mat] = (cost[mat] || 0) + step * paid * strain;
  }
  if (def.extraFrom && built >= def.extraFrom.after) {
    for (const [mat, n] of Object.entries(def.extraFrom.cost || {})) {
      cost[mat] = (cost[mat] || 0) + n;
    }
  }
  const later = def.costWhenCollected;
  if (later && (state.collectedTotal[later.material] || 0) > 0) {
    for (const [mat, n] of Object.entries(later.cost || {})) {
      cost[mat] = (cost[mat] || 0) + n;
    }
  }
  for (const mat of Object.keys(cost)) {
    cost[mat] = Math.ceil(cost[mat] || 0);
    if (cost[mat] <= 0) delete cost[mat];
  }
  return cost;
}

export function stockOf(state, material) {
  return totalStock(state, material);
}

export function canAfford(state, cost) {
  return Object.entries(cost || {}).every(([mat, n]) => stockOf(state, mat) >= n);
}

export function anchorQuota(state, type) {
  const def = buildings[type];
  if (!def?.anchor) return null;
  const used = copiesOf(state, type);
  const quota = def.anchor.quota ?? null;
  // 扩建点不设硬上限：想多铺就多掏材料，造价按 growth 曲线往上走。
  return { used, quota, left: quota == null ? null : Math.max(0, quota - used) };
}

/**
 * 资源点是手牌里的一张卡，本局能放几座写在 node.quota 上。
 * 落下一座耗一座，本回合收回就退回。刷新读档也一样：已落地的按座数算。
 */
export function nodeQuota(state, type) {
  const def = buildings[type];
  if (!def?.node) return null;
  const used = copiesOf(state, type);
  const quota = def.node.quota ?? 1;
  return { used, quota, left: Math.max(0, quota - used) };
}

export function canPlace(state, type, x, y, ignoreUid = null) {
  const def = buildings[type];
  if (!def || def.fixed) return false;
  if (isCoreTile(state, x, y)) return false;
  if (state.buildings.some((b) => b.x === x && b.y === y && b.uid !== ignoreUid)) return false;
  const stake = movingAnchor(state, ignoreUid);
  if (!inBuildZone(state, x, y, stake ? stake.uid : null)) return false;
  if (stake && (stake.x !== x || stake.y !== y) && !anchorMoveKeepsBuildings(state, stake, x, y)) return false;
  const path = onPath(state, x, y);
  if (def.place === "plain") return !path;
  if (def.place === "plain-or-path") return true;
  return false;
}

/**
 * 读档兜底。旧版本扩建点可以互相垫脚一路搬出去，存档里可能留着站在合法范围外的扩建点。
 * 从基地和来路出发一层层找够得着的扩建点，找不到的那几座收回手牌，位置不要。
 */
export function sanitizeRun(state) {
  if (!state || !Array.isArray(state.buildings)) return 0;
  if (!Array.isArray(state.seenMaterials)) state.seenMaterials = [];
  const anchors = anchorsOf(state);
  const trusted = trustedAnchors(state);
  const bad = anchors.filter((b) => !trusted.includes(b));
  if (!bad.length) return 0;
  state.buildings = state.buildings.filter((b) => !bad.includes(b));
  for (const b of bad) {
    if (!state.blueprints.includes(b.type)) state.blueprints.push(b.type);
  }
  if (state.sel?.kind === "board" && !state.buildings.some((b) => b.uid === state.sel.uid)) state.sel = null;
  return bad.length;
}

export function selectBlueprint(state, type) {
  if (state.phase !== "place") return;
  if (!state.blueprints.includes(type)) return;
  state.sel = { kind: "blueprint", type };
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
  if (state.sel.kind === "blueprint") return state.sel.type;
  return state.buildings.find((b) => b.uid === state.sel.uid)?.type || null;
}

function recipeMaterials(state, def) {
  const recipe = def?.recipe;
  if (!recipe) return [];
  const mats = [...(recipe.primary.materials || [])];
  if (recipe.alt && state.era >= recipe.alt.fromEra) mats.push(...(recipe.alt.primary.materials || []));
  return mats;
}

function aimMaterials(state, type) {
  const def = buildings[type];
  if (!def) return [];
  // 哨塔弹药从全局库存扣，不再朝格子上的金属瞄准。
  if (def.military) return [];
  if (def.recipe) return recipeMaterials(state, def);
  return def.aim?.materials || [];
}

export function facingFor(state, type, x, y) {
  const aimMats = aimMaterials(state, type);
  if (!buildings[type].facing || !aimMats.length) return 0;
  let bestF = 0;
  let bestS = -1;
  for (let f = 0; f < 4; f++) {
    const tx = x + DIRS[f][0];
    const ty = y + DIRS[f][1];
    const other = buildingAt(state, tx, ty);
    if (!other) continue;
    let s = 0;
    for (const m of aimMats) {
      if ((other.buffer[m] || 0) > 0) s += 10 + (other.buffer[m] || 0);
    }
    const outs = buildings[other.type].node?.outs || buildings[other.type].produce?.outs || [];
    for (const o of outs) {
      if (aimMats.includes(o.material)) s += 8;
    }
    const recipe = buildings[other.type].recipe;
    if (recipe?.output && aimMats.includes(recipe.output.material)) s += 7;
    if (recipe?.alt?.output && aimMats.includes(recipe.alt.output.material)) s += 7;
    if (s > bestS) {
      bestS = s;
      bestF = f;
    }
  }
  return bestF;
}

function spendStock(state, cost) {
  if (!canAfford(state, cost)) return false;
  for (const [mat, n] of Object.entries(cost || {})) {
    state.stock[mat] = (state.stock[mat] || 0) - n;
    if (state.stock[mat] <= 0) delete state.stock[mat];
  }
  return true;
}

function refundStock(state, cost) {
  for (const [mat, n] of Object.entries(cost || {})) {
    if (!n) continue;
    state.stock[mat] = (state.stock[mat] || 0) + n;
  }
}

export function tryPlace(state, x, y) {
  if (state.phase !== "place" || !state.sel || state.sel.kind === "locked") return { ok: false, reason: "noselection" };
  if (state.sel.kind === "blueprint") {
    const type = state.sel.type;
    const def = buildings[type];
    if (!def || !state.blueprints.includes(type)) return { ok: false, reason: "noselection" };
    if ((def.era || 0) > state.era) return { ok: false, reason: "era" };
    const quota = anchorQuota(state, type);
    if (quota && quota.left != null && quota.left <= 0) return { ok: false, reason: "quota", type };
    const nodeLeft = nodeQuota(state, type);
    if (nodeLeft && nodeLeft.left <= 0) return { ok: false, reason: "quota", type };
    if (!inBuildZone(state, x, y)) return { ok: false, reason: "range", type };
    if (!canPlace(state, type, x, y)) return { ok: false, reason: "invalid", type };
    const cost = buildCost(state, type);
    if (!canAfford(state, cost)) return { ok: false, reason: "cost", type, cost };
    if (!spendStock(state, cost)) return { ok: false, reason: "cost", type, cost };
    const facing = def.facing ? facingFor(state, type, x, y) : 0;
    const b = addBuilding(state, type, x, y, facing, { committed: false, fromBuild: true, paid: cost });
    state.sel = def.facing ? { kind: "board", uid: b.uid } : { kind: "blueprint", type };
    return { ok: true, uid: b.uid };
  }
  const b = state.buildings.find((item) => item.uid === state.sel.uid);
  if (!b) return { ok: false, reason: "noselection" };
  if (!canMove(state, b)) {
    const why = anchorLockReason(state, b);
    if (why === "busy") return { ok: false, reason: "anchor-busy", type: b.type };
    if (why === "holds") return { ok: false, reason: "anchor-holds", type: b.type };
    return { ok: false, reason: "locked" };
  }
  if (b.x === x && b.y === y) return { ok: true, uid: b.uid };
  const ignoreAnchor = buildings[b.type]?.anchor ? b.uid : null;
  if (!inBuildZone(state, x, y, ignoreAnchor)) return { ok: false, reason: "range", type: b.type };
  if (ignoreAnchor != null && !anchorMoveKeepsBuildings(state, b, x, y)) {
    return { ok: false, reason: "anchor-holds", type: b.type };
  }
  if (!canPlace(state, b.type, x, y, b.uid)) return { ok: false, reason: "invalid", type: b.type };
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
  refundStock(state, b.paid);
  state.sel = { kind: "blueprint", type: b.type };
  return { ok: true };
}

export function upgradeCost(state, type) {
  const mat = eraOf(state).upgradeMaterial;
  if (!mat) return null;
  const n = state.upgradeCount[type] || 0;
  const amount = (run.upgradeCost?.base || 1) + n * (run.upgradeCost?.step || 1);
  return { [mat]: amount };
}

function upgradeAllowed(state, def) {
  if (!def?.upgrade) return false;
  const era = eraOf(state);
  if (!era.upgradeMaterial) return false;
  if (era.upgradeTypes) return era.upgradeTypes.includes(def.id);
  return (def.era || 0) < state.era;
}

export function canUpgrade(state, building) {
  if (!building || state.phase !== "place") return false;
  const def = buildings[building.type];
  const mat = eraOf(state).upgradeMaterial;
  if (!upgradeAllowed(state, def) || !mat) return false;
  if (!(state.producedTotal[mat] > 0)) return false;
  return canAfford(state, upgradeCost(state, building.type));
}

export function upgradeBuilding(state, uid) {
  const b = state.buildings.find((item) => item.uid === uid);
  if (!canUpgrade(state, b)) return { ok: false, reason: "upgrade" };
  const cost = upgradeCost(state, b.type);
  if (!spendStock(state, cost)) return { ok: false, reason: "cost" };
  b.level += 1;
  b.upgradedToday += 1;
  for (const [mat, n] of Object.entries(cost)) b.upgradePaid[mat] = (b.upgradePaid[mat] || 0) + n;
  state.upgradeCount[b.type] = (state.upgradeCount[b.type] || 0) + 1;
  state.sel = { kind: "board", uid: b.uid };
  return { ok: true, level: b.level };
}

export function undoUpgrade(state) {
  if (state.phase !== "place") return { ok: false };
  const uid = state.sel?.uid;
  const b = state.buildings.find((item) => item.uid === uid);
  if (!canUndoUpgrade(state, b)) return { ok: false };
  b.level -= 1;
  b.upgradedToday -= 1;
  state.upgradeCount[b.type] = Math.max(0, (state.upgradeCount[b.type] || 0) - 1);
  const mat = eraOf(state).upgradeMaterial;
  const unit = (run.upgradeCost?.base || 1) + (state.upgradeCount[b.type] || 0) * (run.upgradeCost?.step || 1);
  const refund = { [mat]: unit };
  b.upgradePaid[mat] = Math.max(0, (b.upgradePaid[mat] || 0) - unit);
  refundStock(state, refund);
  return { ok: true };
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
    b.upgradedToday = 0;
    b.upgradePaid = {};
    b.steaming = false;
  }
  runBoilers(state);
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
    if (state.tick >= run.ticksPerDay) {
      settleBoilerCoal(state);
      events.push(...runDayDrives(state));
      finishWork(state);
    }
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
  if (def.node || def.produce || def.pump) return 0;
  if (def.recipe) return def.recipe.order ?? 2;
  return 9;
}

function directOuts(def) {
  if (def.node) return def.node.outs;
  if (def.produce) return def.produce.outs;
  return null;
}

function levelAdd(def, b) {
  if (!def.upgrade || def.upgrade.field === "damage") return 0;
  return (b.level || 0) * (def.upgrade.add || 1);
}

export function adjacencyLinks(state, building) {
  if (!building) return [];
  const links = [];
  for (const other of state.buildings) {
    if (other.uid === building.uid) continue;
    if (dist(other, building) !== 1) continue;
    const buff = buildings[other.type].buff;
    if (!buff) continue;
    if (buff.other && other.type === building.type) continue;
    if (buff.workshops && !buildings[building.type].recipe) continue;
    links.push({ from: other.uid, to: building.uid, type: other.type });
  }
  for (const other of state.buildings) {
    const spec = buildings[other.type].pairBuff;
    if (!spec || other.uid === building.uid || dist(other, building) !== 1) continue;
    if (pairTouches(state, other, building, spec)) links.push({ from: other.uid, to: building.uid, type: other.type });
  }
  return links;
}

function pairTouches(state, rack, building, spec) {
  if (spec.types) {
    if (!spec.types.includes(building.type)) return false;
    return spec.types.every((type) => state.buildings.some((b) => b.type === type && dist(b, rack) === 1));
  }
  if (spec.outputs) {
    if (!spec.outputs.some((mat) => produces(building, mat))) return false;
    return spec.outputs.every((mat) => state.buildings.some((b) => dist(b, rack) === 1 && produces(b, mat)));
  }
  return false;
}

function pairBonus(state, building) {
  let add = 0;
  for (const rack of state.buildings) {
    const spec = buildings[rack.type].pairBuff;
    if (!spec || rack.uid === building.uid || dist(rack, building) !== 1) continue;
    if (pairTouches(state, rack, building, spec)) add += spec.add || 0;
  }
  return add;
}

export function adjacencyBonus(state, building) {
  const def = buildings[building.type];
  const groups = new Map();
  for (const other of state.buildings) {
    if (other.uid === building.uid || dist(other, building) !== 1) continue;
    const buff = buildings[other.type].buff;
    if (!buff) continue;
    if (buff.other && other.type === building.type) continue;
    if (buff.workshops && !def.recipe) continue;
    let amount = buff.amount || 0;
    if (buff.upgradedExtra && (building.level || 0) > 0 && (def.era || 0) < (buildings[other.type].era || 0)) {
      amount += buff.upgradedExtra;
    }
    const list = groups.get(other.type) || [];
    list.push(amount);
    groups.set(other.type, list);
  }
  let add = pairBonus(state, building);
  // 同一种建筑贴两座，只算加成最高的那一座，第二座起是 0。
  for (const amounts of groups.values()) {
    add += Math.max(...amounts);
  }
  return add;
}

export function runOneTick(state) {
  const events = [];
  const list = [...state.buildings].sort((a, b) => workOrder(a) - workOrder(b) || a.uid - b.uid);
  for (const b of list) {
    const def = buildings[b.type];
    const outs = directOuts(def);
    if (outs) {
      if (!outs.length) continue;
      const bonus = adjacencyBonus(state, b);
      for (const o of outs) {
        const amount = o.amount + levelAdd(def, b) + bonus;
        gain(state, b, o.material, amount);
        events.push({ type: "produce", x: b.x, y: b.y, uid: b.uid, material: o.material, amount });
      }
      continue;
    }
    if (def.pump) {
      const near = state.buildings.some((other) => other.type === def.pump.near && dist(other, b) === 1);
      if (!near) {
        events.push({ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "input" });
        continue;
      }
      const amount = def.pump.amount + levelAdd(def, b) + adjacencyBonus(state, b);
      gain(state, b, def.pump.material, amount);
      events.push({ type: "produce", x: b.x, y: b.y, uid: b.uid, material: def.pump.material, amount });
      continue;
    }
    if (def.recipe) {
      if (def.needsSteam && !b.steaming) {
        events.push({ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "steam" });
        continue;
      }
      events.push(...runRecipe(state, b, def));
    }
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

function besideUpgraded(state, building, spec) {
  if (!spec) return 0;
  for (const other of state.buildings) {
    if (other.uid === building.uid || dist(other, building) !== 1) continue;
    if ((other.level || 0) < 1) continue;
    const tags = buildings[other.type].tags || [];
    if (tags.includes(spec.tag)) return spec.add || 0;
  }
  return 0;
}

function besideMaterialBonus(state, building, spec) {
  if (!spec) return 0;
  for (const other of state.buildings) {
    if (other.uid === building.uid || dist(other, building) !== 1) continue;
    if ((other.buffer[spec.material] || 0) > 0) return spec.add || 0;
  }
  return 0;
}

function workshopConnected(state, engine, workshop) {
  if (workshop.uid === engine.uid) return false;
  if (!buildings[workshop.type].recipe) return false;
  return dist(engine, workshop) === 1 || sameZone(state, engine, workshop);
}

function reachableCoalSources(state, boiler) {
  const spec = buildings[boiler.type].boiler;
  if (!spec) return [];
  const mat = spec.material;
  return state.buildings.filter((other) => {
    if (!portOk(state, boiler, other, spec.port || "front")) return false;
    return produces(other, mat) || (other.buffer[mat] || 0) > 0;
  });
}

function coalNodeWillProduce(source, mat) {
  const nodeOut = buildings[source.type].node?.outs?.find((out) => out.material === mat);
  return !!(nodeOut && (nodeOut.amount || 0) > 0);
}

function kilnInputsReady(state, source, mat) {
  const def = buildings[source.type];
  const recipeOut = def.recipe?.output?.material === mat
    ? def.recipe
    : def.recipe?.alt && state.era >= def.recipe.alt.fromEra && def.recipe.alt.output?.material === mat
      ? def.recipe.alt
      : null;
  if (!recipeOut) return false;
  const primary = recipeOut.primary;
  if (!canObtain(state, source, primary.port, primary.materials, primary.reach || 1)) return false;
  if (def.labor && !canObtain(state, source, "any", [def.labor.material])) return false;
  return true;
}

function kilnCanReceiveSteam(state, kiln, supplying, selfBoiler) {
  if (selfBoiler && dist(kiln, selfBoiler) === 1) return true;
  return state.buildings.some((other) => (
    buildings[other.type].boiler && supplying.has(other.uid) && dist(other, kiln) === 1
  ));
}

function deferredCoalSource(state, boiler, supplying) {
  const spec = buildings[boiler.type].boiler;
  const mat = spec.material;
  const sources = reachableCoalSources(state, boiler);
  const tile = sources.find((source) => coalNodeWillProduce(source, mat));
  if (tile) return tile;
  return sources.find((source) => (
    kilnInputsReady(state, source, mat) && kilnCanReceiveSteam(state, source, supplying, boiler)
  )) || null;
}

function predictBoilerSteam(state) {
  const boilers = state.buildings
    .filter((b) => buildings[b.type].boiler)
    .sort((a, b) => a.uid - b.uid);
  const supplying = new Set();
  const paidFromStock = new Set();
  const deferred = new Map();
  const coalLeft = { ...(state.stock || {}) };

  for (const boiler of boilers) {
    const spec = buildings[boiler.type].boiler;
    if (!reachableCoalSources(state, boiler).length) continue;
    const need = spec.consume || 1;
    if ((coalLeft[spec.material] || 0) < need) continue;
    coalLeft[spec.material] -= need;
    supplying.add(boiler.uid);
    paidFromStock.add(boiler.uid);
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const boiler of boilers) {
      if (supplying.has(boiler.uid)) continue;
      const source = deferredCoalSource(state, boiler, supplying);
      if (!source) continue;
      supplying.add(boiler.uid);
      deferred.set(boiler.uid, source);
      changed = true;
    }
  }

  return { supplying, paidFromStock, deferred };
}

function boilerCanFeed(state, boiler) {
  if (!boiler || !buildings[boiler.type]?.boiler) return false;
  return predictBoilerSteam(state).supplying.has(boiler.uid);
}

function runBoilers(state) {
  state.boilerCoalDue = [];
  const plan = predictBoilerSteam(state);
  for (const b of state.buildings) {
    if (!buildings[b.type].boiler || !plan.supplying.has(b.uid)) continue;
    const spec = buildings[b.type].boiler;
    const mat = spec.material;
    const need = spec.consume || 1;
    b.steaming = true;
    if (plan.paidFromStock.has(b.uid)) {
      state.stock[mat] = (state.stock[mat] || 0) - need;
      if (state.stock[mat] <= 0) delete state.stock[mat];
      continue;
    }
    const source = plan.deferred.get(b.uid);
    if (source) state.boilerCoalDue.push({ sourceUid: source.uid, mat, amount: need });
  }
  for (const b of state.buildings) {
    if (!buildings[b.type].needsSteam) continue;
    b.steaming = state.buildings.some((other) => buildings[other.type].boiler && other.steaming && dist(other, b) === 1);
  }
}

function settleBoilerCoal(state) {
  for (const due of state.boilerCoalDue || []) {
    const source = state.buildings.find((b) => b.uid === due.sourceUid);
    if (!source || (source.buffer[due.mat] || 0) < due.amount) continue;
    source.buffer[due.mat] -= due.amount;
    if (source.buffer[due.mat] <= 0) delete source.buffer[due.mat];
  }
  state.boilerCoalDue = [];
}

export function steamMissing(state, building) {
  if (!building || !buildings[building.type]?.needsSteam) return false;
  if (state.phase !== "place") return !building.steaming;
  return !state.buildings.some((other) => buildings[other.type].boiler && dist(other, building) === 1 && boilerCanFeed(state, other));
}

export function runDayDrives(state) {
  const events = [];
  for (const b of state.buildings) {
    const drive = buildings[b.type].drive;
    if (!drive) continue;
    if (buildings[b.type].needsSteam && !b.steaming) {
      events.push({ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "steam" });
      continue;
    }
    const src = findSource(state, b, {
      port: drive.port || "front",
      materials: [drive.material],
      amount: drive.consume || 1,
    });
    if (!src) {
      events.push({ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "input" });
      continue;
    }
    pullFrom(src, drive.consume || 1);
    const runs = drive.extraRuns || 1;
    const workshops = state.buildings
      .filter((other) => workshopConnected(state, b, other))
      .sort((a, c) => workOrder(a) - workOrder(c) || a.uid - c.uid);
    for (const workshop of workshops) {
      const def = buildings[workshop.type];
      for (let i = 0; i < runs; i++) events.push(...runRecipe(state, workshop, def));
    }
  }
  return events;
}

function runRecipe(state, b, def) {
  if (def.needsSteam && !b.steaming) {
    return [{ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "steam" }];
  }
  const recipe = def.recipe;
  let primarySpec = recipe.primary;
  let output = recipe.output;
  let sideSpec = recipe.side;
  let primary = findSource(state, b, {
    port: primarySpec.port,
    materials: primarySpec.materials,
    amount: primarySpec.consume,
    reach: primarySpec.reach,
  });
  if (!primary && recipe.alt && state.era >= recipe.alt.fromEra) {
    primarySpec = recipe.alt.primary;
    output = recipe.alt.output;
    sideSpec = null;
    primary = findSource(state, b, {
      port: primarySpec.port,
      materials: primarySpec.materials,
      amount: primarySpec.consume,
      reach: primarySpec.reach,
    });
  }
  if (!primary) return [{ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "input" }];

  let sideSrc = null;
  if (sideSpec) {
    sideSrc = findSource(state, b, { port: sideSpec.port, materials: sideSpec.materials, amount: sideSpec.consume });
    if (!sideSrc) return [{ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "input" }];
  }

  let laborSrc = null;
  if (def.labor) {
    laborSrc = findSource(state, b, { port: "any", materials: [def.labor.material], amount: def.labor.amount });
    if (!laborSrc) {
      state.starvedToday += 1;
      return [{ type: "starve", x: b.x, y: b.y, uid: b.uid }];
    }
  }

  const M = recipe.scale === "stock" ? Math.min(state.morningMult, recipe.multCap ?? Infinity) : 1;
  let consume = primarySpec.consume;
  let batching = false;
  const batch = recipe.batch;
  if (
    batch &&
    hasCap(state, batch.requires) &&
    state.morningMult >= batch.minMult &&
    primary.have >= batch.inputAtLeast &&
    primary.have >= consume + batch.extraConsume
  ) {
    consume = consume + batch.extraConsume;
    batching = true;
  }
  if (primary.have < consume) return [{ type: "idle", x: b.x, y: b.y, uid: b.uid, reason: "input" }];

  pullFrom(primary, consume);
  if (sideSrc) pullFrom(sideSrc, sideSpec.consume);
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
  const extra = adjacencyBonus(state, b) + levelAdd(def, b) + besideUpgraded(state, b, recipe.besideUpgraded) + besideMaterialBonus(state, b, recipe.besideBonus);
  const amount = Math.floor(output.base * scaled + inputBonus + catalystBonus + aura + batchBonus + extra);
  if (amount > 0) gain(state, b, output.material, amount, recipe.counts !== false);
  return [{ type: "produce", x: b.x, y: b.y, uid: b.uid, material: output.material, amount, batch: batching, mult: M }];
}

function auraBonus(state, building) {
  let add = 0;
  for (const other of state.buildings) {
    const aura = buildings[other.type].aura;
    if (!aura || other.uid === building.uid) continue;
    if (buildings[other.type].needsSteam && !other.steaming) continue;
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

export function supplyLink(state, building) {
  if (!building) return null;
  const def = buildings[building.type];
  const dir = DIRS[building.facing] || [0, 0];
  const tx = building.x + dir[0];
  const ty = building.y + dir[1];
  if (def.military) {
    const ammo = towerAmmo(state, def);
    if (!ammo) {
      return { x: tx, y: ty, connected: true, material: null, facingHas: false };
    }
    const have = totalStock(state, ammo) >= 1;
    return { x: tx, y: ty, connected: have, material: ammo, facingHas: have };
  }
  const spec = def.recipe
    ? { port: def.recipe.primary.port, materials: recipeMaterials(state, def), amount: 1, reach: def.recipe.primary.reach }
      : def.drive
      ? { port: def.drive.port || "front", materials: [def.drive.material], amount: def.drive.consume || 1 }
      : def.boiler
        ? { port: def.boiler.port || "front", materials: [def.boiler.material], amount: def.boiler.consume || 1 }
        : null;
  if (!spec) return null;
  const source = findSource(state, building, spec);
  const facingTile = buildingAt(state, tx, ty);
  const facingHas = !!(facingTile && spec.materials.some((m) => (facingTile.buffer[m] || 0) > 0 || produces(facingTile, m)));
  const connected = !!source || (((!spec.reach || spec.reach <= 1) && facingHas));
  return {
    x: tx,
    y: ty,
    connected,
    material: spec.materials[0],
    facingHas,
  };
}

function canObtain(state, building, port, mats, reach = 1) {
  for (const other of state.buildings) {
    if (!portOk(state, building, other, port, reach)) continue;
    if (mats.some((mat) => produces(other, mat) || (other.buffer[mat] || 0) > 0)) return true;
  }
  return false;
}

export function kilnShortage(state, building) {
  if (!building || building.type !== "kiln") return null;
  const def = buildings.kiln;
  const primary = def.recipe.primary;
  if (!canObtain(state, building, primary.port, primary.materials, primary.reach || 1)) return primary.materials[0];
  if (def.labor && !canObtain(state, building, "any", [def.labor.material])) return def.labor.material;
  return null;
}

function produces(building, material) {
  const def = buildings[building.type];
  const outs = def.node?.outs || def.produce?.outs || [];
  if (outs.some((o) => o.material === material)) return true;
  if (def.pump?.material === material) return true;
  if (def.recipe?.alt?.output?.material === material) return true;
  return def.recipe?.output?.material === material;
}

export function isCovered(state, x, y) {
  return inBuildZone(state, x, y);
}

export function isOutsideProducer(state, building) {
  if (!building) return false;
  const def = buildings[building.type];
  if (def?.node && !(def.node.outs || []).length) return false;
  if (!def?.node && !def?.produce && !def?.recipe && !def?.pump) return false;
  return !inBuildZone(state, building.x, building.y);
}

export function outsideProducers(state) {
  return state.buildings.filter((b) => isOutsideProducer(state, b));
}

function sweep(state) {
  for (const b of state.buildings) {
    if (!inBuildZone(state, b.x, b.y)) continue;
    const entries = Object.entries(b.buffer);
    if (!entries.length) continue;
    for (const [material, amount] of entries) {
      if (!amount) continue;
      state.stock[material] = (state.stock[material] || 0) + amount;
      state.collectedToday[material] = (state.collectedToday[material] || 0) + amount;
      state.collectedTotal[material] = (state.collectedTotal[material] || 0) + amount;
    }
    b.buffer = {};
  }
}

export function totalStock(state, material) {
  return state.stock[material] || 0;
}

export function stockSummary(state) {
  const out = {};
  for (const id of Object.keys(materials)) {
    const n = totalStock(state, id);
    if (n > 0) out[id] = n;
  }
  return out;
}

export function multFromStock(state, stock) {
  const mat = keyMaterial(state);
  if (!(state.producedTotal[mat] > 0)) return 1;
  const economy = eraOf(state).economy;
  const steps = Math.floor((stock || 0) / economy.stockStep);
  return Math.max(1, Math.min(economy.multCap, (economy.multAdd || 0) + 1 + steps));
}

function hasCap(state, name) {
  if (!name) return true;
  return (eraOf(state).capabilities || []).includes(name);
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
  const today = state.producedToday[keyMaterial(state)] || 0;
  const w = run.waves;
  const day = state.day;
  const era = state.era || 0;
  const grown = Math.max(0, day - (run.openingSafeDays + 1));
  const count = Math.min(
    (w.maxCount || 1) + era * (w.countPerEra || 0),
    Math.max(1, (w.baseCount || 1) + Math.floor(grown / (w.countEvery || 1)) + era * (w.countPerEra || 0)),
  );
  const earlyDays = Math.max(0, Math.min(day, w.lateDay || day) - 1);
  const lateDays = Math.max(0, day - (w.lateDay || day));
  const hp = Math.min(
    (w.maxHp || 1) + era * (w.hpPerEra || 0),
    Math.max(
      1,
      (w.baseHp || 1) + earlyDays * (w.hpPerDay || 0) + lateDays * (w.lateHpPerDay || w.hpPerDay || 0) + era * (w.hpPerEra || 0),
    ),
  );
  return { count, hp, dev: today };
}

function farmDamageCap(enemy) {
  const ratio = run.waves?.farmDamageCap;
  if (!(ratio > 0)) return Infinity;
  return Math.floor((enemy.maxHp || 0) * ratio);
}

function farmHit(enemy, raw) {
  const already = enemy.farmDamage || 0;
  const dealt = Math.max(0, Math.min(raw || 0, farmDamageCap(enemy) - already));
  enemy.farmDamage = already + dealt;
  return dealt;
}

function towerDamage(b) {
  const def = buildings[b.type];
  const base = def.military?.damage || 0;
  if (def.upgrade?.field === "damage") return base + (b.level || 0) * (def.upgrade.add || 0);
  return base;
}

function spendAmmo(state, material) {
  if ((state.stock[material] || 0) < 1) return false;
  state.stock[material] -= 1;
  if (state.stock[material] <= 0) delete state.stock[material];
  return true;
}

function armTowers(state) {
  for (const b of state.buildings) {
    const mil = buildings[b.type].military;
    b.armed = false;
    b.disarmed = false;
    b.shotsLeft = 0;
    b.upkeepTaken = 0;
    if (!mil) continue;
    const ammo = towerAmmo(state, buildings[b.type]);
    if (!ammo) {
      b.armed = true;
      b.shotsLeft = state.morningMult;
      continue;
    }
    // 弹药从本时代全局库存扣。开战时没有就不射；有则按倍率给射击次数，每射一发再扣 1。
    if (totalStock(state, ammo) < 1) {
      b.disarmed = true;
      continue;
    }
    b.armed = true;
    b.shotsLeft = state.morningMult;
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
      farmDamage: 0,
      alive: true,
      x: -1,
      y: -1,
      name: run.enemyName,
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
      const dealt = farmHit(e, pe.damage);
      if (dealt > 0) {
        e.hp -= dealt;
        events.push({ type: "path", x: tile.x, y: tile.y, amount: dealt, enemy: e.id });
        if (e.hp <= 0) {
          e.alive = false;
          events.push({ type: "dead", x: tile.x, y: tile.y, enemy: e.id });
        }
      }
    }
  }
  for (const tower of state.buildings) {
    const mil = buildings[tower.type].military;
    if (!mil || !tower.armed || tower.shotsLeft <= 0) continue;
    const target = closestEnemy(state, tower, mil.range);
    if (!target) continue;
    const ammo = towerAmmo(state, buildings[tower.type]);
    if (ammo) {
      if (!spendAmmo(state, ammo)) {
        tower.shotsLeft = 0;
        tower.disarmed = true;
        continue;
      }
      tower.upkeepTaken = (tower.upkeepTaken || 0) + 1;
      events.push({ type: "ammo", x: tower.x, y: tower.y, material: ammo, amount: 1 });
    }
    target.hp -= towerDamage(tower);
    tower.shotsLeft -= 1;
    state.towerShotsFired += 1;
    events.push({ type: "shot", x: tower.x, y: tower.y, tx: target.x, ty: target.y, amount: towerDamage(tower), enemy: target.id });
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

function won(state) {
  const win = run.win;
  if (!win) return false;
  if (!(win.produced || []).every((mat) => (state.producedTotal[mat] || 0) > 0)) return false;
  return Object.entries(win.collect || {}).every(([mat, n]) => (state.collectedToday[mat] || 0) >= n);
}

function spawnEndOfDay(state) {
  const spec = run.progressNodes;
  if (!spec) return;
  if ((state.producedTotal[spec.metalsAfter] || 0) > 0) grantNodes(state, spec.metals);
}

function spawnProgressMorning(state) {
  const spec = run.progressNodes;
  if (!spec) return;
  const collected = (spec.clayAfterCollect || []).some((mat) => (state.collectedTotal[mat] || 0) > 0);
  if (collected && spec.clay && !hasCard(state, spec.clay[0])) {
    grantNodes(state, spec.clay);
    state.clayDay = state.day;
  }
  if (state.clayDay != null && state.day > state.clayDay && spec.afterClay && !hasCard(state, spec.afterClay[0])) {
    grantNodes(state, spec.afterClay);
  }
}

function openEraChoice(state, from) {
  state.choiceOptions = rollChoices(state, eras[state.era]);
  state.eraChoiceFrom = from;
  if (state.choiceOptions.length) {
    state.phase = "choice";
    return true;
  }
  state.eraChoiceFrom = null;
  return false;
}

function finishCombat(state) {
  if (state.phase !== "combat" && state.phase !== "work") return;
  state.note = computeNote(state);
  if (state.coreHp <= 0) {
    state.coreHp = 0;
    const towerBuilt = state.buildings.some((b) => buildings[b.type].military);
    const reason = towerBuilt && state.morningMult < run.readyMult ? "coreLow" : "core";
    return end(state, "lose", reason);
  }
  if (won(state)) return end(state, "win", "win");
  spawnEndOfDay(state);
  const nxt = eras[state.era + 1];
  if (nxt && !nxt.manual && eraReady(state, nxt)) {
    state.pendingEraIndex = state.era + 1;
    advanceEra(state);
    if (openEraChoice(state, "day")) return;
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
  return null;
}

/**
 * 资源点出现时只发卡，不落地。手上多一张卡，放到哪、放几座由玩家决定，
 * 上限看 def.node.quota。已经发过的卡不重复发。
 */
function grantNodes(state, types) {
  if (!Array.isArray(state.seenMaterials)) state.seenMaterials = [];
  for (const type of types || []) {
    const def = buildings[type];
    if (!def?.node) continue;
    // 卡一到手就算"见过这种材料"：图纸不再要求先产出，玩家不必冒着放错的风险去试。
    for (const out of def.node.outs || []) {
      if (out.material && !state.seenMaterials.includes(out.material)) state.seenMaterials.push(out.material);
    }
    if (state.blueprints.includes(type)) continue;
    state.blueprints.push(type);
  }
}

function advanceEra(state) {
  state.era = state.pendingEraIndex;
  state.eraUnlockedDay = state.day;
  state.justEra = true;
  unlockList(state, eras[state.era].unlock);
  grantNodes(state, run.eraSpawns[state.era]);
  state.morningMult = multFromStock(state, totalStock(state, keyMaterial(state)));
}

export function canEnterEra(state) {
  const nxt = eras[state.era + 1];
  return state.phase === "place" && !!nxt?.manual && eraReady(state, nxt);
}

export function enterEra(state) {
  if (!canEnterEra(state)) return { ok: false };
  state.pendingEraIndex = state.era + 1;
  advanceEra(state);
  if (openEraChoice(state, "button")) return { ok: true };
  state.phase = "place";
  return { ok: true };
}

export function choose(state, typeId) {
  if (state.phase !== "choice") return { ok: false };
  if (!state.choiceOptions.includes(typeId)) return { ok: false };
  unlockList(state, [typeId]);
  const from = state.eraChoiceFrom;
  state.choiceOptions = [];
  state.pendingEraIndex = null;
  state.eraChoiceFrom = null;
  if (from === "button") {
    state.phase = "place";
    state.sel = { kind: "blueprint", type: typeId };
    return { ok: true };
  }
  openOffers(state);
  return { ok: true };
}

/** 见过 = 已经产出过，或者这种材料的资源卡已经发到手。 */
function hasSeen(state, mat) {
  if ((state.producedTotal[mat] || 0) > 0) return true;
  return Array.isArray(state.seenMaterials) && state.seenMaterials.includes(mat);
}

function historicallyReady(state, def) {
  const need = def.offer?.requires || [];
  if (!need.every((mat) => hasSeen(state, mat))) return false;
  const any = def.offer?.requiresAny || [];
  if (any.length && !any.some((mat) => hasSeen(state, mat))) return false;
  return true;
}

function openOffers(state) {
  const offers = rollOffers(state);
  if (offers.length) {
    state.offers = offers;
    state.phase = "offer";
  } else beginNextMorning(state);
}

export function chooseOffer(state, typeId) {
  if (state.phase !== "offer") return { ok: false };
  if (!state.offers.some((o) => o.type === typeId)) return { ok: false };
  unlockList(state, [typeId]);
  state.offers = [];
  beginNextMorning(state);
  return { ok: true };
}

function beginNextMorning(state) {
  state.day += 1;
  spawnProgressMorning(state);
  state.producedToday = {};
  state.starvedToday = 0;
  state.tick = 0;
  state.enemies = [];
  state.morningStock = totalStock(state, keyMaterial(state));
  state.morningMult = multFromStock(state, state.morningStock);
  state.phase = "place";
  if (state.blueprints.length) state.sel = { kind: "blueprint", type: state.blueprints[0] };
  else state.sel = null;
}

function makeReport(state) {
  const produced = state.producedToday;
  const variety = Object.values(produced).filter((n) => n > 0).length;
  return {
    produced,
    variety,
    isolated: countIsolated(state),
    starved: state.starvedToday,
    uncovered: outsideProducers(state).length,
  };
}

function countIsolated(state) {
  const workshops = state.buildings.filter((b) => buildings[b.type].recipe);
  let n = 0;
  for (const node of state.buildings) {
    const outs = buildings[node.type].node?.outs;
    if (!outs) continue;
    const linked = workshops.some((w) => {
      const wants = buildings[w.type].recipe.primary.materials;
      if (!outs.some((o) => wants.includes(o.material))) return false;
      return portOk(state, w, node, "front") || portOk(state, w, node, "side") || portOk(state, w, node, "any");
    });
    if (!linked) n += 1;
  }
  return n;
}

export function scoreOffer(state, def, report = makeReport(state)) {
  if (!def.offer) return -1;
  if (state.blueprints.includes(def.id)) return -1;
  if ((def.era || 0) > state.era) return -1;
  if (!historicallyReady(state, def)) return -1;
  if (def.offer.needsPlaced && !state.buildings.some((b) => b.type === def.offer.needsPlaced)) return -1;
  if (def.tags?.includes("era-choice") && state.eraUnlockedDay != null && state.day === state.eraUnlockedDay) return -1;
  let s = 1;
  for (const [m, qty] of Object.entries(report.produced)) s += qty * (def.offer.affinity?.[m] || 0);
  s += (report.variety || 0) * (def.offer.variety || 0);
  s += (report.isolated || 0) * (def.offer.isolatedWeight || 0);
  s += (report.starved || 0) * (def.offer.starvedWeight || 0);
  s += (report.uncovered || 0) * (def.offer.uncoveredWeight || 0);
  if (def.offer.scaleWith === "lowStock" && state.morningMult <= 1) s += def.offer.scaleWeight || 0;
  if (def.offer.scaleWith === "highStock" && state.morningMult >= (def.offer.scaleAt || run.readyMult)) s += def.offer.scaleWeight || 0;
  return s;
}

function rollOffers(state) {
  const report = makeReport(state);
  return Object.values(buildings)
    .map((def) => ({ def, score: scoreOffer(state, def, report) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.def.id.localeCompare(b.def.id))
    .slice(0, run.offerCount)
    .map((x) => ({
      type: x.def.id,
      reason: offerReason(x.def.offer?.requires, x.def.offer?.requiresAny),
      score: x.score,
    }));
}

function rollChoices(state, era) {
  const pool = (era.choices || []).filter((id) => !state.blueprints.includes(id));
  const n = era.choiceCount ?? pool.length;
  if (pool.length <= n) return pool;
  return pool.slice(0, n);
}

export function describe(state) {
  const lines = [];
  const bounds = mapBounds(state);
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    let line = "";
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const b = buildingAt(state, x, y);
      if (b) line += buildings[b.type].fixed ? "C" : b.type[0];
      else if (onPath(state, x, y)) line += "·";
      else if (!inBuildZone(state, x, y)) line += " ";
      else line += ".";
    }
    lines.push(line);
  }
  const buf = state.buildings
    .filter((b) => !buildings[b.type].fixed)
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

/**
 * 排布用的便捷函数：发卡并直接把资源点落在建造范围里离基地最远的空地，返回这座建筑。
 * 正式对局里资源点只发卡，落点由玩家自己选；测试和平衡脚本用它快速搭好棋盘。
 */
export function spawnNode(state, type) {
  grantNodes(state, [type]);
  const core = state.map.core;
  const taken = new Set(state.buildings.map((b) => key(b.x, b.y)));
  const free = zoneTiles(state).filter((t) => !onPathMap(state.map, t.x, t.y) && !taken.has(key(t.x, t.y)));
  const freeKeys = new Set(free.map((t) => key(t.x, t.y)));
  const room = (t) => DIRS.filter(([dx, dy]) => freeKeys.has(key(t.x + dx, t.y + dy))).length;
  const best = free.sort((a, b) => room(b) - room(a) || dist(b, core) - dist(a, core) || a.y - b.y || a.x - b.x)[0];
  if (!best) return null;
  return addBuilding(state, type, best.x, best.y, 0, { committed: false });
}

export function grantStock(state, material, amount) {
  if (amount <= 0) return false;
  state.stock[material] = (state.stock[material] || 0) + amount;
  return true;
}
