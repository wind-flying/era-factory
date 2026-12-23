import test from "node:test";
import assert from "node:assert/strict";
import { buildings } from "../src/data/content.js";
import {
  adjacencyBonus,
  beginWork,
  buildingAt,
  chooseOffer,
  buildCost,
  createRun,
  grantStock,
  resolveUntilDecision,
  rotateSelection,
  selectBlueprint,
  totalStock,
  towerAmmo,
  tryPlace,
} from "../src/sim/engine.js";

const field = {
  w: 8,
  h: 7,
  path: [[0, 6], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [5, 5], [6, 5], [7, 5]].map(([x, y]) => ({ x, y })),
  nodes: [{ type: "wood", x: 0, y: 5 }, { type: "stone", x: 2, y: 5 }],
};

function build(state, type, x, y) {
  if (!state.blueprints.includes(type)) state.blueprints.push(type);
  selectBlueprint(state, type);
  const res = tryPlace(state, x, y);
  assert.equal(res.ok, true, `${type} @${x},${y} ${res.reason || ""}`);
  return buildingAt(state, x, y);
}

function face(state, b, dir) {
  state.sel = { kind: "board", uid: b.uid };
  let guard = 0;
  while (b.facing !== dir && guard < 4) {
    rotateSelection(state);
    guard += 1;
  }
  return b;
}

function night(state) {
  beginWork(state);
  resolveUntilDecision(state);
}

function toPlace(state) {
  let guard = 0;
  while (!["place", "win", "lose"].includes(state.phase) && guard < 8) {
    guard += 1;
    if (state.phase === "offer") chooseOffer(state, state.offers[0].type);
    else break;
  }
}

test("陶窑从前口拿粘土做陶，陶是陶管和陶罐架的材料", () => {
  const state = createRun(1, { layout: field });
  grantStock(state, "food", 200);
  grantStock(state, "stone", 60);
  grantStock(state, "wood", 60);
  const hedge = build(state, "hedge", 5, 4);
  hedge.buffer.food = 40;
  const pot = build(state, "pottery", 6, 4);
  const clay = build(state, "clay", 7, 4);
  clay.buffer.clay = 8;
  face(state, pot, 1); // 前口朝东，对着粘土
  night(state);
  toPlace(state);
  // 4 个陶 + 旁边农田给的 4 = 8
  assert.equal(totalStock(state, "pottery"), 8);
  assert.ok(buildings.pipe.cost.pottery > 0);
  assert.ok(buildings.potrack.cost.pottery > 0);
  assert.ok(buildings.grind.cost.pottery > 0);
});

test("烟道只有砖窑和砖炉同时贴着时才给两边都加产出", () => {
  const state = createRun(1, { layout: field });
  grantStock(state, "food", 200);
  grantStock(state, "stone", 60);
  grantStock(state, "brick", 20);
  grantStock(state, "sand", 20);
  grantStock(state, "wood", 20);
  build(state, "stake", 5, 4);
  const kiln = build(state, "kiln", 3, 5);
  const flue = build(state, "flue", 4, 5);
  assert.equal(adjacencyBonus(state, kiln), 0, "只贴一座不该有加成");
  build(state, "furnace", 4, 4);
  assert.equal(adjacencyBonus(state, kiln), 4, "两座都贴着烟道时砖窑多 4");
  assert.equal(adjacencyBonus(state, flue), 0, "烟道自己没有相邻加成给自己");
});

test("陶罐架给旁边农田加粮，磨坊能把粮食磨出更多", () => {
  const state = createRun(1, { layout: field });
  grantStock(state, "food", 200);
  grantStock(state, "stone", 60);
  grantStock(state, "wood", 60);
  grantStock(state, "pottery", 20);
  const hedge = build(state, "hedge", 6, 4);
  build(state, "potrack", 7, 4);
  assert.equal(adjacencyBonus(state, hedge), 4);
  hedge.buffer.food = 100;
  const mill = build(state, "mill", 5, 4);
  face(state, mill, 1);
  night(state);
  toPlace(state);
  assert.equal(totalStock(state, "food") > 0, true);
});

test("投石台不花弹药，哨塔还是要青铜，两者伤害拉开", () => {
  const state = createRun(1, { layout: field });
  assert.equal(towerAmmo(state, buildings.watch), null);
  assert.equal(towerAmmo(state, buildings.tower), "bronze");
  assert.equal(buildings.watch.military.damage < buildings.tower.military.damage, true);
});

test("投石台没有石头也能射击，库存石头不减少", () => {
  const bare = {
    ...field,
    nodes: [],
  };
  const state = createRun(1, { layout: bare });
  grantStock(state, "wood", 2);
  grantStock(state, "stone", 2);
  state.blueprints.push("watch");
  const watch = build(state, "watch", 3, 5);
  assert.equal(totalStock(state, "stone"), 0);
  state.day = 4;
  beginWork(state);
  resolveUntilDecision(state);
  assert.ok(state.towerShotsFired >= 1, `投石台应射击，实际 ${state.towerShotsFired}`);
  assert.equal(totalStock(state, "stone"), 0);
  assert.equal(watch.disarmed, false);
});

test("扩建点不限座数：前三座按步长涨，第四座开始涨得更快", () => {
  const state = createRun(1, { layout: field });
  grantStock(state, "wood", 200);
  grantStock(state, "stone", 60);
  const first = buildCost(state, "stake").wood;
  build(state, "stake", 3, 5);
  const second = buildCost(state, "stake").wood;
  build(state, "stake", 4, 5);
  const third = buildCost(state, "stake").wood;
  build(state, "stake", 5, 4);
  const fourth = buildCost(state, "stake").wood;
  assert.equal(first, 2);
  assert.equal(second, 4);
  assert.equal(third, 6);
  assert.equal(fourth, 13);
  assert.equal(Number.isInteger(fourth), true);
});
