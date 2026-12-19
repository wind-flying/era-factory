import assert from "node:assert/strict";
import test from "node:test";
import { buildings } from "../src/data/content.js";
import {
  beginWork,
  buildingAt,
  choose,
  chooseOffer,
  createRun,
  nodeQuota,
  onPath,
  resolveUntilDecision,
  selectBlueprint,
  totalStock,
  tryPlace,
  undoPlacement,
  zoneTiles,
} from "../src/sim/engine.js";

const plain = {
  w: 8,
  h: 7,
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
  nodes: [],
};

function freeSpots(state, n) {
  const spots = zoneTiles(state).filter((t) => !onPath(state, t.x, t.y) && !buildingAt(state, t.x, t.y));
  assert.ok(spots.length >= n, `需要 ${n} 块空地，只有 ${spots.length}`);
  return spots.slice(0, n);
}

function night(state) {
  beginWork(state);
  resolveUntilDecision(state);
}

function toPlace(state) {
  let guard = 0;
  while (state.phase !== "place" && state.phase !== "win" && state.phase !== "lose" && guard < 8) {
    guard += 1;
    if (state.phase === "offer") chooseOffer(state, state.offers[0].type);
    else if (state.phase === "choice") choose(state, state.choiceOptions[0]);
    else break;
  }
}

test("开局资源点在手上，不在棋盘上", () => {
  const state = createRun(1, { layout: plain });
  assert.equal(state.buildings.filter((b) => buildings[b.type].node).length, 0);
  assert.deepEqual(state.blueprints, ["hedge", "stake", "wood", "stone"]);
  assert.equal(state.sel.type, "wood");
  assert.deepEqual(nodeQuota(state, "wood"), { used: 0, quota: 2, left: 2 });
  assert.deepEqual(nodeQuota(state, "stone"), { used: 0, quota: 2, left: 2 });
  assert.equal(nodeQuota(state, "hedge"), null);
});

test("同一种资源点可以放好几座，放满座数后不再能放", () => {
  const state = createRun(1, { layout: plain });
  const spots = freeSpots(state, 3);
  selectBlueprint(state, "wood");
  for (const spot of spots.slice(0, 2)) {
    const res = tryPlace(state, spot.x, spot.y);
    assert.equal(res.ok, true, `${spot.x},${spot.y} ${res.reason || ""}`);
  }
  assert.equal(nodeQuota(state, "wood").left, 0);
  assert.equal(state.buildings.filter((b) => b.type === "wood").length, 2);
  assert.deepEqual(tryPlace(state, spots[2].x, spots[2].y), { ok: false, reason: "quota", type: "wood" });
  assert.equal(state.buildings.filter((b) => b.type === "wood").length, 2);
});

test("本回合收回资源点，座数退回来；石头和木头各算各的", () => {
  const state = createRun(1, { layout: plain });
  const spots = freeSpots(state, 3);
  selectBlueprint(state, "wood");
  assert.equal(tryPlace(state, spots[0].x, spots[0].y).ok, true);
  assert.equal(tryPlace(state, spots[1].x, spots[1].y).ok, true);
  assert.equal(nodeQuota(state, "wood").left, 0);
  const last = state.buildings.filter((b) => b.type === "wood").at(-1);
  state.sel = { kind: "board", uid: last.uid };
  assert.equal(undoPlacement(state).ok, true);
  assert.equal(nodeQuota(state, "wood").left, 1);
  assert.equal(nodeQuota(state, "stone").left, 2);
});

test("摆两座相同的资源点，结算时两座一起进库存", () => {
  const state = createRun(1, { layout: plain });
  const spots = freeSpots(state, 2);
  selectBlueprint(state, "wood");
  assert.equal(tryPlace(state, spots[0].x, spots[0].y).ok, true);
  assert.equal(tryPlace(state, spots[1].x, spots[1].y).ok, true);
  night(state);
  toPlace(state);
  assert.ok(totalStock(state, "wood") >= 4, `木头 ${totalStock(state, "wood")}`);
});

test("资源点卡不会重复发，手牌里只有一张", () => {
  const state = createRun(1, { layout: plain });
  const spots = freeSpots(state, 2);
  selectBlueprint(state, "wood");
  tryPlace(state, spots[0].x, spots[0].y);
  selectBlueprint(state, "stone");
  tryPlace(state, spots[1].x, spots[1].y);
  night(state);
  toPlace(state);
  assert.equal(state.blueprints.filter((id) => id === "wood").length, 1);
  assert.equal(state.blueprints.filter((id) => id === "stone").length, 1);
  assert.equal(state.blueprints.includes("clay"), true);
  assert.equal(state.blueprints.filter((id) => id === "clay").length, 1);
  night(state);
  toPlace(state);
  assert.equal(state.blueprints.filter((id) => id === "clay").length, 1);
});

test("开局棋盘上只有基地，木头和石头在手上", () => {
  const state = createRun(11);
  assert.deepEqual(
    state.buildings.map((b) => b.type),
    ["core"],
  );
  assert.ok(state.blueprints.includes("wood"));
  assert.ok(state.blueprints.includes("stone"));
  assert.deepEqual(nodeQuota(state, "wood"), { used: 0, quota: 2, left: 2 });
});
