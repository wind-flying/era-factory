import assert from "node:assert/strict";
import test from "node:test";
import { buildings } from "../src/data/content.js";
import {
  acceptOffers,
  beginWork,
  buildingAt,
  choose,
  createRun,
  resolveUntilDecision,
  rotateSelection,
  runOneTick,
  scoreOffer,
  selectHand,
  tryPlace,
} from "../src/sim/engine.js";
import { fieldBarn, fieldBlast, groveCoke, noDefense, orePatient, oreRush, play } from "../scripts/balance.js";

function give(state, type) {
  const item = { uid: state.nextUid++, type };
  state.hand.push(item);
  selectHand(state, item.uid);
  return item;
}

function put(state, type, x, y) {
  give(state, type);
  const res = tryPlace(state, x, y);
  assert.equal(res.ok, true, `${type} @${x},${y} ${res.reason || ""}`);
  return buildingAt(state, x, y);
}

function face(state, building, dir) {
  state.sel = { kind: "board", uid: building.uid };
  let guard = 0;
  while (building.facing !== dir && guard < 4) {
    rotateSelection(state);
    guard += 1;
  }
  assert.equal(building.facing, dir);
}

test("三张地图都是一条走到坊核的正交路", () => {
  for (const id of ["ore", "grove", "field"]) {
    const state = createRun(1, { mapId: id });
    const path = state.map.path;
    assert.ok(path.length >= 2);
    for (let i = 1; i < path.length; i++) {
      const d = Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y);
      assert.equal(d, 1, id);
    }
    const last = path[path.length - 1];
    assert.deepEqual({ x: last.x, y: last.y }, state.map.core);
    assert.equal(state.buildings.some((b) => b.type === "core" && b.x === last.x && b.y === last.y), true);
  }
});

test("开局是建造日，产出石之后才征集石灶", () => {
  const state = createRun(1, { mapId: "ore" });
  assert.equal(state.day, 1);
  assert.equal(state.era, 0);
  assert.equal(state.phase, "place");
  assert.deepEqual(
    state.hand.map((h) => h.type),
    ["hedge", "site", "site"],
  );
  put(state, "site", 1, 3);
  put(state, "site", 1, 5);
  put(state, "hedge", 2, 4);
  beginWork(state);
  resolveUntilDecision(state);
  assert.equal(state.wave.count, 0);
  assert.equal(state.enemies.length, 0);
  assert.equal(state.phase, "offer");
  assert.equal(
    state.offers.some((o) => o.type === "kiln"),
    true,
  );
});

test("第一次炼出锭才出现纪元生产抉择", () => {
  const state = createRun(1, { mapId: "ore" });
  put(state, "site", 1, 3);
  put(state, "site", 1, 5);
  put(state, "hedge", 2, 4);
  beginWork(state);
  resolveUntilDecision(state);
  acceptOffers(state);
  const kiln = put(state, "kiln", 2, 3);
  assert.equal(kiln.facing, 3);
  beginWork(state);
  resolveUntilDecision(state);
  assert.equal(state.phase, "choice");
  assert.equal(state.day, 2);
  assert.deepEqual(state.choiceOptions, ["blast", "coke", "barn"]);
  assert.equal(state.choiceOptions.includes("tower"), false);
  assert.equal(choose(state, "blast").ok, true);
  assert.equal(state.era, 1);
  assert.equal(
    state.hand.some((h) => h.type === "blast"),
    true,
  );
  assert.equal(state.phase, "offer");
  const tower = state.offers.find((o) => o.type === "tower");
  assert.ok(tower);
  assert.match(tower.reason, /吃瘦/);
  assert.equal(
    buildings.blast.tags.includes("era-choice") && state.offers.some((o) => o.type === "blast"),
    false,
  );
});

test("枢桩让不相邻的格子也能供料", () => {
  const state = createRun(1, { mapId: "ore" });
  put(state, "site", 1, 3);
  const kiln = put(state, "kiln", 3, 3);
  face(state, kiln, 1);
  put(state, "hedge", 3, 4);
  runOneTick(state);
  assert.equal(kiln.buffer.ingot, undefined);
  put(state, "relay", 2, 3);
  runOneTick(state);
  assert.ok((kiln.buffer.ingot || 0) >= 1);
});

test("侧向催化在纪元能力出现之前不生效", () => {
  function setup() {
    const state = createRun(1, { mapId: "grove" });
    put(state, "site", 1, 2);
    put(state, "site", 2, 0);
    const kiln = put(state, "kiln", 2, 2);
    face(state, kiln, 3);
    const coke = put(state, "coke", 2, 1);
    face(state, coke, 0);
    put(state, "hedge", 2, 3);
    coke.buffer.coal = 8;
    state.morningMult = 2;
    return state;
  }
  const early = setup();
  early.era = 0;
  runOneTick(early);
  const late = setup();
  late.era = 1;
  runOneTick(late);
  const a = buildingAt(early, 2, 2).buffer.ingot || 0;
  const b = buildingAt(late, 2, 2).buffer.ingot || 0;
  assert.equal(a, 2);
  assert.ok(b > a);
});

test("低库存钩子只在效率不高时加分", () => {
  const state = createRun(1, { mapId: "field" });
  state.producedToday = { stone: 4 };
  state.morningMult = 1;
  const def = {
    id: "slow-line",
    offer: { affinity: { stone: 1 }, minScore: 1, scaleWith: "lowStock", scaleWeight: 7 },
  };
  assert.equal(scoreOffer(state, def), 11);
  state.morningMult = 3;
  assert.equal(scoreOffer(state, def), 4);
});

test("矿图先囤再放塔能守住", () => {
  const state = play("ore", orePatient);
  assert.equal(state.phase, "win");
  assert.equal(state.day, 4);
  assert.ok(state.coreHp >= 10);
});

test("矿图开纪元就上塔会守不住", () => {
  const state = play("ore", oreRush);
  assert.equal(state.phase, "lose");
  assert.equal(state.ending.reason, "coreLow");
  assert.equal(state.coreHp, 0);
});

test("只铺产线、不拦截来路会失守", () => {
  const state = play("ore", noDefense);
  assert.equal(state.phase, "lose");
  assert.equal(state.ending.reason, "core");
  assert.equal(state.coreHp, 0);
});

test("林图走炭、田图走廪或另起高炉都能守住", () => {
  for (const [map, act] of [
    ["grove", groveCoke],
    ["field", fieldBarn],
    ["field", fieldBlast],
  ]) {
    const state = play(map, act);
    assert.equal(state.phase, "win", map + " " + act.name);
    assert.ok(state.coreHp > 0);
  }
});
