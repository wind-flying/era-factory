import assert from "node:assert/strict";
import test from "node:test";
import { beginWork, buildingAt, createRun, resolveUntilDecision, choose, chooseOffer, selectBlueprint, tryPlace } from "../src/sim/engine.js";
import { SAVE_VERSION, isResumable, loadGame, parseSave, saveGame, serialize, summary } from "../src/sim/save.js";

const field = {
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
  nodes: [
    { type: "wood", x: 0, y: 5 },
    { type: "stone", x: 2, y: 5 },
  ],
};

function build(state, type, x, y) {
  if (!state.blueprints.includes(type)) state.blueprints.push(type);
  selectBlueprint(state, type);
  const res = tryPlace(state, x, y);
  assert.equal(res.ok, true, `${type} @${x},${y} ${res.reason || ""}`);
  return buildingAt(state, x, y);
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

function played(seed = 5) {
  const state = createRun(seed, { layout: field });
  build(state, "hedge", 1, 5);
  night(state);
  toPlace(state);
  return state;
}

test("存档把一局原样写进去，再读回来还是同一局", () => {
  const state = played();
  const back = parseSave(serialize(state));
  assert.equal(back.ok, true);
  assert.deepEqual(back.state, JSON.parse(JSON.stringify(state)));
  assert.equal(back.state.day, state.day);
  assert.equal(back.state.buildings.length, state.buildings.length);
  assert.ok(back.at > 0);
});

test("读回的存档能接着打，和没存过的一局结果一样", () => {
  const live = played();
  const reloaded = parseSave(serialize(played())).state;
  for (const s of [live, reloaded]) {
    night(s);
    toPlace(s);
  }
  assert.equal(reloaded.day, live.day);
  assert.equal(reloaded.era, live.era);
  assert.deepEqual(reloaded.stock, live.stock);
  assert.deepEqual(
    reloaded.buildings.map((b) => [b.type, b.x, b.y, b.level]),
    live.buildings.map((b) => [b.type, b.x, b.y, b.level]),
  );
});

test("只存决策点，动画中途和结束的一局不续", () => {
  const state = played();
  assert.equal(isResumable(state), true);
  const working = { ...state, phase: "work" };
  assert.equal(isResumable(working), false);
  assert.equal(isResumable({ ...state, phase: "win" }), false);
});

test("坏存档读不回来，会报出原因", () => {
  assert.equal(parseSave("").error, "empty");
  assert.equal(parseSave("{").error, "json");
  assert.equal(parseSave(JSON.stringify({ v: SAVE_VERSION + 1, state: {} })).error, "version");

  const state = played();
  const broken = JSON.parse(serialize(state));

  const noPath = JSON.parse(JSON.stringify(broken));
  noPath.state.map.path = [];
  assert.equal(parseSave(JSON.stringify(noPath)).error, "map");

  const badType = JSON.parse(JSON.stringify(broken));
  badType.state.buildings[1].type = "hut";
  assert.equal(parseSave(JSON.stringify(badType)).error, "type");

  const midWork = JSON.parse(JSON.stringify(broken));
  midWork.state.phase = "work";
  assert.equal(parseSave(JSON.stringify(midWork)).error, "phase");
});

test("没有 localStorage 时存档不报错，只是存不下", () => {
  assert.equal(saveGame(played()), false);
  assert.deepEqual(loadGame(), { ok: false, error: "storage" });
});

test("菜单摘要写的是天数、时代和建筑数", () => {
  const state = played();
  const info = summary(state);
  assert.equal(info.day, state.day);
  assert.equal(info.buildingCount, state.buildings.length);
  assert.ok(info.eraName.length > 0);
  assert.equal(summary(null), null);
});

test("旧档里落在地上的资源点读回来会收成手牌卡", () => {
  const state = played();
  const legacy = JSON.parse(serialize(state));
  legacy.v = 1;
  legacy.state.tick = 2;
  legacy.state.buildings.push({
    uid: 900,
    type: "wood",
    x: 0,
    y: 5,
    facing: 0,
    buffer: {},
    level: 0,
    committed: false,
  });
  const back = parseSave(JSON.stringify(legacy));
  assert.equal(back.ok, true);
  assert.equal(back.state.buildings.some((b) => b.type === "wood"), false);
  assert.ok(back.state.blueprints.includes("wood"));
  assert.equal(back.state.blueprints.filter((id) => id === "wood").length, 1);
  assert.equal(back.state.tick, 0);
  assert.ok(back.state.buildings.some((b) => b.type === "hedge"));
});

test("旧档里带小数的库存读回来会向下取整", () => {
  const legacy = JSON.parse(serialize(played()));
  legacy.state.stock.wood = 12.8;
  legacy.state.stock.stone = 3.2;
  const back = parseSave(JSON.stringify(legacy));
  assert.equal(back.ok, true);
  assert.equal(back.state.stock.wood, 12);
  assert.equal(back.state.stock.stone, 3);
});

test("v2 旧档还能读，读回来按新版本存", () => {
  const legacy = JSON.parse(serialize(played()));
  legacy.v = 2;
  const back = parseSave(JSON.stringify(legacy));
  assert.equal(back.ok, true);
  assert.equal(JSON.parse(serialize(back.state)).v, SAVE_VERSION);
});
