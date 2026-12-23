/**
 * 固定地图上的对局脚本。用来看每天的生命、库存和胜负，不靠写死的格子坐标。
 * 落点按当前来路和建造范围现找，地图改了也不会放到路上或范围外。
 */
import { buildings, materials } from "../src/data/content.js";
import {
  beginWork,
  canPlace,
  choose,
  chooseOffer,
  createRun,
  grantStock,
  onPath,
  resolveUntilDecision,
  selectBlueprint,
  stockSummary,
  tryPlace,
  zoneTiles,
} from "../src/sim/engine.js";

export const field = {
  path: [
    { x: 0, y: 6 },
    { x: 1, y: 6 },
    { x: 2, y: 6 },
    { x: 3, y: 6 },
    { x: 4, y: 6 },
    { x: 5, y: 6 },
    { x: 5, y: 5 },
    { x: 6, y: 5 },
    { x: 7, y: 5 },
  ],
  nodes: [
    { type: "wood", x: 0, y: 5 },
    { type: "stone", x: 2, y: 5 },
  ],
};

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function nearPath(state, x, y, range = 2) {
  return state.map.path.some((p) => dist(p, { x, y }) <= range);
}

function openTiles(state, type) {
  return zoneTiles(state).filter((t) => canPlace(state, type, t.x, t.y));
}

function place(state, type, tile) {
  if (!tile) return false;
  if (!state.blueprints.includes(type)) state.blueprints.push(type);
  selectBlueprint(state, type);
  const result = tryPlace(state, tile.x, tile.y);
  return result.ok;
}

function placeMany(state, type, n, pick) {
  let placed = 0;
  for (const tile of pick(openTiles(state, type))) {
    if (!canPlace(state, type, tile.x, tile.y)) continue;
    if (place(state, type, tile)) placed += 1;
    if (placed >= n) break;
  }
  return placed;
}

function pathTiles(state, type) {
  return openTiles(state, type).filter((t) => onPath(state, t.x, t.y));
}

function defenseTiles(state, type) {
  const core = state.map.core;
  return openTiles(state, type)
    .filter((t) => nearPath(state, t.x, t.y))
    .sort((a, b) => dist(a, core) - dist(b, core) || a.y - b.y || a.x - b.x);
}

function stockLine(state) {
  const stock = stockSummary(state);
  const bits = Object.keys(materials)
    .filter((id) => stock[id])
    .map((id) => `${materials[id].name}${stock[id]}`);
  return bits.length ? bits.join(" ") : "空";
}

function settle(state) {
  let guard = 0;
  while (!["place", "win", "lose"].includes(state.phase) && guard < 8) {
    guard += 1;
    if (state.phase === "offer") chooseOffer(state, state.offers[0].type);
    else if (state.phase === "choice") choose(state, state.choiceOptions[0]);
    else break;
  }
}

function prep(state) {
  grantStock(state, "wood", 120);
  grantStock(state, "stone", 120);
  grantStock(state, "bronze", 200);
}

export function noDefense(state) {
  prep(state);
}
noDefense.label = "不设防";

export function farmsOnly(state) {
  prep(state);
  placeMany(state, "hedge", 4, () => pathTiles(state, "hedge"));
}
farmsOnly.label = "只铺农田";

export function catapults(state) {
  prep(state);
  placeMany(state, "hedge", 4, () => pathTiles(state, "hedge"));
  placeMany(state, "watch", 3, () => defenseTiles(state, "watch"));
}
catapults.label = "农田加投石台";

export function watchtowers(state) {
  prep(state);
  placeMany(state, "hedge", 4, () => pathTiles(state, "hedge"));
  placeMany(state, "tower", 2, () => defenseTiles(state, "tower"));
}
watchtowers.label = "农田加哨塔";

export function play(act, { log = false, days = 40 } = {}) {
  const state = createRun(1, { layout: field });
  act(state);
  if (log) {
    console.log(`\n==== ${act.label || "run"}`);
    console.log(
      "布局",
      state.buildings
        .filter((b) => !buildings[b.type].fixed && !buildings[b.type].node)
        .map((b) => `${buildings[b.type].name}@${b.x},${b.y}`)
        .join(" ") || "无",
    );
  }
  const daysLog = [];
  for (let i = 0; i < days && state.phase !== "win" && state.phase !== "lose"; i++) {
    const day = state.day;
    const hpBefore = state.coreHp;
    beginWork(state);
    resolveUntilDecision(state);
    settle(state);
    const row = {
      day,
      hp: state.coreHp,
      hpBefore,
      stock: stockLine(state),
      phase: state.phase,
      era: state.era,
    };
    daysLog.push(row);
    if (log) console.log(`第${day}天 血${row.hp} 库存 ${row.stock} ${row.phase === "lose" ? "失败" : row.phase === "win" ? "胜利" : "继续"}`);
  }
  const lostOn = state.phase === "lose" ? daysLog.find((r) => r.phase === "lose")?.day ?? state.day : null;
  const survivedPast = state.phase !== "lose" ? daysLog.at(-1)?.day ?? state.day : null;
  if (log) {
    if (state.phase === "lose") console.log(`结果 失败 第${lostOn}天 血${state.coreHp}`);
    else if (state.phase === "win") console.log(`结果 胜利 第${state.day}天 血${state.coreHp}`);
    else console.log(`结果 撑过第${survivedPast}天 血${state.coreHp} 未分胜负`);
  }
  return { state, daysLog, lostOn, survivedPast };
}

if (process.argv[1]?.endsWith("balance.js")) {
  const runs = [noDefense, farmsOnly, catapults, watchtowers].map((act) => play(act, { log: true }));
  const noDef = runs[0];
  const farms = runs[1];
  const cats = runs[2];
  const towers = runs[3];
  console.log("\n==== 验收");
  console.log(`不设防：${noDef.lostOn ? `第${noDef.lostOn}天失败` : `撑过第${noDef.survivedPast}天`}`);
  console.log(`只铺农田：${farms.lostOn ? `第${farms.lostOn}天失败` : `撑过第${farms.survivedPast}天`}`);
  console.log(`农田加投石台：${cats.lostOn ? `第${cats.lostOn}天失败` : `撑过第${cats.survivedPast}天`}`);
  console.log(`农田加哨塔：${towers.lostOn ? `第${towers.lostOn}天失败` : `撑过第${towers.survivedPast}天`}`);
}
