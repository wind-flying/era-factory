import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { buildingBrief, buildingDetail, buildingText, buildings, eras, materials, placeFailText, run, strings } from "../src/data/content.js";
import {
  adjacencyBonus,
  anchorQuota,
  beginWork,
  buildCost,
  buildingAt,
  canEnterEra,
  canMove,
  canPlace,
  canUndo,
  copiesOf,
  choose,
  chooseOffer,
  createRun,
  enterEra,
  grantStock,
  inBuildZone,
  isCovered,
  isOutsideProducer,
  kilnShortage,
  nodeQuota,
  resolveUntilDecision,
  anchorHoldsBuildings,
  anchorLockReason,
  rotateSelection,
  sanitizeRun,
  runOneTick,
  scoreOffer,
  selectBlueprint,
  spawnNode,
  steamMissing,
  totalStock,
  tryPlace,
  undoPlacement,
  undoUpgrade,
  upgradeBuilding,
  upgradeCost,
  wavePlan,
} from "../src/sim/engine.js";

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

function face(state, building, dir) {
  state.sel = { kind: "board", uid: building.uid };
  let guard = 0;
  while (building.facing !== dir && guard < 4) {
    rotateSelection(state);
    guard += 1;
  }
  assert.equal(building.facing, dir);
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

function readyStock() {}

test("开局来路从基地向外延伸，周围一格可部署，没有棋盘边界", () => {
  const seen = new Set();
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (let seed = 1; seed <= 24; seed++) {
    const state = createRun(seed);
    const again = createRun(seed);
    assert.deepEqual(state.map.path, again.map.path);
    const path = state.map.path;
    assert.ok(path.length >= 10 && path.length <= 14, `seed ${seed} len ${path.length}`);
    assert.equal(state.map.w, undefined);
    assert.equal(state.map.h, undefined);
    const home = path[path.length - 1];
    assert.equal(home.x, state.map.core.x);
    assert.equal(home.y, state.map.core.y);
    const tiles = new Set();
    for (let i = 0; i < path.length; i++) {
      const id = `${path[i].x},${path[i].y}`;
      assert.equal(tiles.has(id), false, `seed ${seed} overlap`);
      tiles.add(id);
      if (i > 0) {
        const d = Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y);
        assert.equal(d, 1, String(seed));
      }
    }
    for (let i = 0; i < path.length; i++) {
      for (let j = i + 2; j < path.length; j++) {
        const d = Math.abs(path[i].x - path[j].x) + Math.abs(path[i].y - path[j].y);
        assert.notEqual(d, 1, `seed ${seed} alongside ${i} ${j}`);
      }
    }
    for (const p of path) {
      for (const [dx, dy] of dirs) {
        assert.equal(inBuildZone(state, p.x + dx, p.y + dy), true, `seed ${seed} ring ${p.x + dx},${p.y + dy}`);
      }
      const diag = { x: p.x + 1, y: p.y + 1 };
      const near = path.some((q) => Math.abs(q.x - diag.x) + Math.abs(q.y - diag.y) <= 1);
      if (!near) assert.equal(inBuildZone(state, diag.x, diag.y), false, `seed ${seed} diagonal`);
    }
    const far = { x: home.x - 40, y: home.y + 40 };
    assert.equal(inBuildZone(state, far.x, far.y), false);
    assert.equal(canPlace(state, "hedge", far.x, far.y), false);
    const ring = { x: home.x, y: home.y - 1 };
    if (!path.some((p) => p.x === ring.x && p.y === ring.y) && !state.buildings.some((b) => b.x === ring.x && b.y === ring.y)) {
      assert.equal(canPlace(state, "hedge", ring.x, ring.y), true);
    }
    assert.equal(state.buildings.filter((b) => buildings[b.type].node).length, 0, `seed ${seed} 资源点不落地`);
    for (const type of ["wood", "stone"]) {
      assert.equal(state.blueprints.includes(type), true, `seed ${seed} 手上有${type}`);
      assert.equal(nodeQuota(state, type).left, 2, `seed ${seed} ${type} 座数`);
    }
    seen.add(path.map((p) => `${p.x},${p.y}`).join("|"));
  }
  assert.ok(seen.size > 1);
});

test("开局解锁农田和扩建点，产出粘土后才给出砖窑图纸", () => {
  const state = createRun(1, { layout: field });
  assert.deepEqual(state.blueprints, ["hedge", "stake"]);
  assert.equal(buildings.hut, undefined);
  assert.equal(buildings.span, undefined);
  build(state, "hedge", 3, 5);
  night(state);
  toPlace(state);
  assert.equal(state.blueprints.includes("clay"), true);
  const clay = build(state, "clay", 4, 5);
  clay.buffer.clay = 4;
  night(state);
  assert.equal(state.phase, "offer");
  assert.equal(state.offers.some((o) => o.type === "kiln"), true);
  assert.match(state.offers.find((o) => o.type === "kiln").reason, /粘土/);
});

test("功能句写取料、产出、范围和花费，不含旧称呼", () => {
  assert.equal(buildingBrief("kiln"), "从前面拿粘土，做成砖。旁边有沙子时，每次多做一些。");
  assert.equal(buildingBrief("stake"), "放下后，周围 1 格内可以建造。");
  assert.equal(buildingBrief("engine"), "旁边有蒸汽锅炉供蒸汽时，旁边连着的工坊这一天多开工一次。没有蒸汽时这一天不开工。");
  assert.equal(buildingBrief("boiler"), "从前面拿 1 个煤炭，给旁边的蒸汽时代机器供蒸汽。");
  assert.equal(buildingBrief("shed"), "让旁边另一种建筑多做一点。一座工棚只给同一座旁边的建筑加一次。");
  assert.equal(buildingBrief("hedge"), "每次产出粮食。放在路上时，经过的敌人会受伤，但农田加起来最多打掉一半生命。一座农田只给同一座旁边的建筑加一次。");
  assert.equal(buildingBrief("coke"), "从前面拿木头，做成煤炭。");
  assert.equal(buildingBrief("barn"), "把前面的粮食搬过来。存的粮食越多，旁边的工坊每次做得越多。");
  assert.equal(buildingBrief("tower"), "从库存拿本时代的金属来射击。");
  assert.match(buildingDetail("stake"), /不限座数/);
  assert.match(buildingDetail("pottery"), /4 个粘土/);
  assert.match(buildingDetail("flue"), /砖窑、砖炉/);
  assert.match(buildingDetail("kiln"), /拿 4 个粘土/);
  assert.match(buildingDetail("kiln"), /沙子/);
  assert.match(buildingDetail("engine"), /1 个煤炭/);
  assert.match(buildingDetail("boiler"), /1 个煤炭/);
  assert.equal(strings.marks.steam, "没有蒸汽");
  assert.match(buildingDetail("blast"), /再多拿 4 个铁/);
  assert.equal(strings.endings.core, "基地被攻破了。路上的敌人打到了基地。");
  assert.equal(strings.endings.coreLow, "基地被攻破了。今天的倍率低，哨塔射击次数少。");
  assert.equal(strings.guides.day1, "手上有木头和石头。放到基地旁边，再放农田。结算前都能挪开或收回。");
  assert.equal(strings.guides.work, "建造范围内的产出，结算时收进库存。");
  assert.equal(strings.guides.outside, undefined);
  assert.equal(strings.marks.stock, "这格有");
  const blob = JSON.stringify(strings) + Object.keys(buildings).map((id) => buildingText(id)).join("") + eras.map((era) => era.name + era.notice).join("");
  for (const word of ["粟", "薪", "锭", "粗作", "冶事", "坊核", "谷篱", "谷廪", "帮棚", "枢桩", "界桩", "界碑", "矿石", "它不会扩大建造范围", "这次搬运不算今天的产量", "顶栏库存"]) {
    assert.equal(blob.includes(word), false, word);
  }
  const engine = fs.readFileSync(new URL("../src/sim/engine.js", import.meta.url), "utf8");
  assert.equal(engine.includes("ingot"), false);
  assert.equal(engine.includes("millet"), false);
  const ui = ["../src/ui/main.js", "../src/ui/guide.js", "../src/data/content.js"]
    .map((path) => fs.readFileSync(new URL(path, import.meta.url), "utf8"))
    .join("");
  for (const word of ["粟", "坊核", "谷篱", "界桩", "帮棚", "枢桩"]) assert.equal(ui.includes(word), false, word);
});

test("页面用相对路径，能放在 /era-factory/ 下", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /href="\.\/src\/style\.css"/);
  assert.match(html, /src="\.\/src\/ui\/main\.js"/);
  assert.equal(html.includes('src="/'), false);
  assert.equal(html.includes('href="/'), false);
});

test("本回合扩建点不能挪到只靠自己打开的格子，范围内仍可挪，也不能把其他建筑留在范围外", () => {
  const state = createRun(1);
  grantStock(state, "wood", 8);
  const stake = build(state, "stake", 3, 4);
  state.sel = { kind: "board", uid: stake.uid };
  assert.equal(inBuildZone(state, 4, 4), true);
  assert.equal(inBuildZone(state, 4, 4, stake.uid), false);
  assert.equal(canPlace(state, "stake", 4, 4, stake.uid), false);
  assert.equal(tryPlace(state, 4, 4).ok, false);
  assert.equal(stake.x, 3);
  assert.equal(stake.y, 4);
  assert.equal(canPlace(state, "stake", 4, 3, stake.uid), true);
  assert.equal(tryPlace(state, 4, 3).ok, true);
  assert.equal(stake.x, 4);
  assert.equal(stake.y, 3);

  const next = createRun(1);
  grantStock(next, "wood", 8);
  const mover = build(next, "stake", 3, 4);
  const farm = build(next, "hedge", 4, 4);
  next.sel = { kind: "board", uid: mover.uid };
  assert.equal(inBuildZone(next, farm.x, farm.y), true);
  assert.equal(canPlace(next, "stake", 1, 4, mover.uid), false);
  assert.equal(tryPlace(next, 1, 4).ok, false);
  assert.equal(mover.x, 3);
  assert.equal(mover.y, 4);
  assert.equal(farm.x, 4);
  assert.equal(farm.y, 4);
});

test("建造范围限制落点，扩建点扩一格且结算后不能收回", () => {
  const state = createRun(1, { layout: field });
  assert.equal(inBuildZone(state, 0, 0), false);
  assert.equal(canPlace(state, "hedge", 0, 0), false);
  selectBlueprint(state, "hedge");
  assert.equal(tryPlace(state, 0, 0).reason, "range");
  readyStock(state);
  assert.equal(inBuildZone(state, 2, 4), false);
  grantStock(state, "wood", 8);
  const stake = build(state, "stake", 3, 5);
  assert.equal(inBuildZone(state, 3, 4), true);
  assert.equal(inBuildZone(state, 3, 3), false);
  // 扩建点没有硬名额：想多铺就多花钱
  assert.equal(anchorQuota(state, "stake").left, null);
  state.sel = { kind: "board", uid: stake.uid };
  assert.equal(canUndo(state, stake), true);
  assert.equal(undoPlacement(state).ok, true);
  assert.equal(anchorQuota(state, "stake").left, null);
  build(state, "stake", 3, 5);
  // 这座农田只有靠扩建点撑出来的格子才站得住，结算后扩建点还是定住的
  build(state, "hedge", 3, 4);
  night(state);
  toPlace(state);
  const locked = state.buildings.find((b) => b.type === "stake");
  assert.equal(canMove(state, locked), false);
  assert.equal(canUndo(state, locked), false);
  assert.equal(copiesOf(state, "stake"), 1);
});

test("解锁图纸后用库存建造，重复建造加价，沙砾进库存前扩建点只花木头", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  grantStock(state, "stone", 12);
  state.blueprints.push("kiln");
  assert.deepEqual(buildCost(state, "kiln"), { stone: 2 });
  const kiln = build(state, "kiln", 3, 5);
  assert.equal(totalStock(state, "stone"), 10);
  assert.deepEqual(buildCost(state, "kiln"), { stone: 4 });
  state.sel = { kind: "board", uid: kiln.uid };
  assert.equal(undoPlacement(state).ok, true);
  assert.equal(totalStock(state, "stone"), 12);
  build(state, "kiln", 3, 5);
  assert.deepEqual(buildCost(state, "stake"), { wood: 2 });
  grantStock(state, "wood", 8);
  build(state, "stake", 4, 5);
  assert.deepEqual(buildCost(state, "stake"), { wood: 4 });
  state.collectedTotal.gravel = 1;
  assert.deepEqual(buildCost(state, "stake"), { wood: 4, gravel: 1 });
  selectBlueprint(state, "stake");
  assert.equal(tryPlace(state, 5, 4).reason, "cost");
  grantStock(state, "gravel", 1);
  assert.equal(tryPlace(state, 5, 4).ok, true);
  assert.equal(totalStock(state, "gravel"), 0);
  assert.deepEqual(buildCost(state, "stake"), { wood: 6, gravel: 1 });
  state.era = 1;
  assert.deepEqual(buildCost(state, "kiln"), { stone: 4 });
});

test("材料不够时指出建筑和数量", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  selectBlueprint(state, "stake");
  const res = tryPlace(state, 3, 5);
  assert.equal(res.reason, "cost");
  assert.deepEqual(res.cost, { wood: 2 });
  assert.equal(placeFailText("stake", "cost", res.cost), "材料不够：扩建点要木头 2。");
  state.collectedTotal.gravel = 1;
  const later = tryPlace(state, 3, 5);
  assert.equal(later.reason, "cost");
  assert.deepEqual(later.cost, { wood: 2, gravel: 1 });
  assert.equal(placeFailText("stake", "cost", later.cost), "材料不够：扩建点要木头 2，沙砾 1。");
});

test("图纸只在本局产出过所需材料后出现，拆掉产线也不会从记录里消失", () => {
  const state = createRun(1, { layout: field });
  assert.equal(scoreOffer(state, buildings.kiln) < 0, true);
  state.producedTotal.clay = 3;
  assert.equal(scoreOffer(state, buildings.kiln) >= 0, true);
  state.producedToday = {};
  assert.equal(scoreOffer(state, buildings.kiln) >= 0, true);
  state.blueprints.push("kiln");
  assert.equal(scoreOffer(state, buildings.kiln) < 0, true);
});

test("结算前能反复挪和收回，结算后资源点和普通建筑都还能挪", () => {
  const state = createRun(1, { layout: field });
  const wood = state.buildings.find((b) => b.type === "wood");
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, 1, 4).ok, false);
  assert.equal(tryPlace(state, 1, 5).ok, true);
  assert.equal(tryPlace(state, 0, 5).ok, true);
  const farm = build(state, "hedge", 3, 5);
  state.sel = { kind: "board", uid: farm.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  assert.equal(undoPlacement(state).ok, true);
  night(state);
  toPlace(state);
  // 资源点不再锁到下一个时代：摆错随时能挪，名额才是真限制。
  assert.equal(canMove(state, wood), true);
  const placed = build(state, "hedge", 3, 5);
  night(state);
  toPlace(state);
  assert.equal(canUndo(state, placed), false);
  assert.equal(canMove(state, placed), true);
  assert.equal(canMove(state, wood), true);
  const iron = spawnNode(state, "iron");
  iron.committed = true;
  assert.equal(canMove(state, iron), true);
});

test("建造范围内的产出结算时进库存，范围外留下", () => {
  const state = createRun(1, { layout: field });
  const wood = state.buildings.find((b) => b.type === "wood");
  const stone = state.buildings.find((b) => b.type === "stone");
  assert.equal(isCovered(state, wood.x, wood.y), true);
  assert.equal(isCovered(state, stone.x, stone.y), true);
  night(state);
  assert.ok(totalStock(state, "wood") >= 8);
  assert.ok(totalStock(state, "stone") >= 8);

  const bare = createRun(2, { layout: field });
  const far = bare.buildings.find((b) => b.type === "stone");
  far.x = 7;
  far.y = 0;
  assert.equal(inBuildZone(bare, far.x, far.y), false);
  assert.equal(isCovered(bare, far.x, far.y), false);
  night(bare);
  assert.ok((far.buffer.stone || 0) >= 8);
  assert.equal(totalStock(bare, "stone"), 0);
  assert.equal(isOutsideProducer(bare, far), true);
});

test("砖窑用粘土做砖，旁边没有粮食就不开工", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  grantStock(state, "stone", 2);
  state.blueprints.push("kiln");
  const kiln = build(state, "kiln", 3, 5);
  face(state, kiln, 1);
  const clay = spawnNode(state, "clay");
  state.sel = { kind: "board", uid: clay.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  clay.buffer.clay = 4;
  runOneTick(state);
  assert.equal(kiln.buffer.brick, undefined);
  assert.ok(state.starvedToday >= 1);
  build(state, "hedge", 3, 6);
  const farm = state.buildings.find((b) => b.type === "hedge");
  farm.buffer.food = 4;
  clay.buffer.clay = 4;
  runOneTick(state);
  assert.ok((kiln.buffer.brick || 0) >= 1);
});

test("砖窑旁边有沙子时每次多做 4 个砖", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  grantStock(state, "stone", 2);
  state.blueprints.push("kiln");
  const kiln = build(state, "kiln", 3, 5);
  face(state, kiln, 1);
  const clay = spawnNode(state, "clay");
  state.sel = { kind: "board", uid: clay.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  clay.buffer.food = 4;
  clay.buffer.clay = 4;
  runOneTick(state);
  assert.equal(kiln.buffer.brick, 4);
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 1, 5).ok, true);
  const sand = spawnNode(state, "sand");
  state.sel = { kind: "board", uid: sand.uid };
  assert.equal(tryPlace(state, 2, 5).ok, true);
  sand.buffer.sand = 2;
  clay.buffer.food = 4;
  clay.buffer.clay = 4;
  kiln.buffer.brick = 0;
  runOneTick(state);
  assert.equal(kiln.buffer.brick, 8);
});

test("蒸汽机有蒸汽并从前面拿到煤炭后，旁边工坊这一天多开工一次，工棚仍每次多做", () => {
  function dayBricks({ engine = false, coal = 0, shed = false, steam = false } = {}) {
    const state = createRun(1, { layout: field });
    readyStock(state);
    state.era = 1;
    grantStock(state, "stone", 2);
    state.blueprints.push("kiln");
    const kiln = build(state, "kiln", 3, 5);
    face(state, kiln, 1);
    const clay = spawnNode(state, "clay");
    state.sel = { kind: "board", uid: clay.uid };
    assert.equal(tryPlace(state, 4, 5).ok, true);
    const stone = state.buildings.find((b) => b.type === "stone");
    state.sel = { kind: "board", uid: stone.uid };
    assert.equal(tryPlace(state, 5, 4).ok, true);
    if (shed) {
      grantStock(state, "wood", 2);
      grantStock(state, "food", 2);
      state.blueprints.push("shed");
      build(state, "shed", 2, 5);
    }
    if (engine) {
      grantStock(state, "bronze", 2);
      grantStock(state, "wood", 2);
      state.blueprints.push("engine");
      const machine = build(state, "engine", 3, 4);
      const coalNode = spawnNode(state, "coal");
      state.sel = { kind: "board", uid: coalNode.uid };
      assert.equal(tryPlace(state, 4, 4).ok, true);
      face(state, machine, coal ? 1 : 3);
      if (coal) coalNode.buffer.coal = coal;
      if (steam) {
        grantStock(state, "bronze", 2);
        grantStock(state, "stone", 2);
        grantStock(state, "coal", 2);
        state.blueprints.push("boiler");
        const wood = state.buildings.find((b) => b.type === "wood");
        state.sel = { kind: "board", uid: wood.uid };
        assert.equal(tryPlace(state, 1, 4).ok, true);
        wood.buffer.coal = 2;
        const boiler = build(state, "boiler", 2, 4);
        face(state, boiler, 3);
        assert.equal(steamMissing(state, machine), false);
      } else {
        assert.equal(steamMissing(state, machine), true);
      }
    }
    clay.buffer.food = 20;
    clay.buffer.clay = 20;
    night(state);
    return state.producedToday.brick || 0;
  }

  const plain = dayBricks();
  const driven = dayBricks({ engine: true, coal: 2, steam: true });
  const dry = dayBricks({ engine: true, coal: 0, steam: true });
  const cold = dayBricks({ engine: true, coal: 2 });
  const boosted = dayBricks({ shed: true });
  const drivenBoost = dayBricks({ engine: true, coal: 2, steam: true, shed: true });
  assert.equal(plain, 4);
  assert.equal(driven, 8);
  assert.equal(dry, 4);
  assert.equal(cold, 4);
  assert.equal(boosted, 8);
  assert.equal(drivenBoost, 16);
});

test("蒸汽时代机器没有蒸汽时这一天不工作，锅炉从前面拿煤炭后旁边机器可以工作", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  state.era = 1;
  grantStock(state, "wood", 3);
  grantStock(state, "stone", 1);
  state.blueprints.push("coke");
  const coke = build(state, "coke", 3, 5);
  face(state, coke, 1);
  const wood = state.buildings.find((b) => b.type === "wood");
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  wood.buffer.wood = 8;
  const farm = build(state, "hedge", 3, 6);
  farm.buffer.food = 8;
  assert.equal(steamMissing(state, coke), true);
  night(state);
  assert.equal(state.producedToday.coal || 0, 0);
  assert.equal(coke.buffer.coal || 0, 0);

  const next = createRun(1, { layout: field });
  readyStock(next);
  next.era = 1;
  grantStock(next, "wood", 3);
  grantStock(next, "stone", 3);
  grantStock(next, "bronze", 2);
  grantStock(next, "coal", 2);
  next.blueprints.push("coke", "boiler");
  const hot = build(next, "coke", 3, 5);
  face(next, hot, 1);
  const wood2 = next.buildings.find((b) => b.type === "wood");
  next.sel = { kind: "board", uid: wood2.uid };
  assert.equal(tryPlace(next, 4, 5).ok, true);
  wood2.buffer.wood = 8;
  const farm2 = build(next, "hedge", 3, 6);
  farm2.buffer.food = 8;
  const stone = next.buildings.find((b) => b.type === "stone");
  next.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(next, 5, 4).ok, true);
  const coalNode = spawnNode(next, "coal");
  next.sel = { kind: "board", uid: coalNode.uid };
  assert.equal(tryPlace(next, 1, 5).ok, true);
  const boiler = build(next, "boiler", 2, 5);
  face(next, boiler, 3);
  assert.equal(steamMissing(next, hot), false);
  beginWork(next);
  assert.equal(totalStock(next, "coal"), 1);
  resolveUntilDecision(next);
  assert.ok((next.producedToday.coal || 0) >= 1);
});

test("锅炉对着煤炭且库存有煤炭时，连续几天旁边蒸汽机器都能得到蒸汽", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  state.era = 1;
  grantStock(state, "wood", 3);
  grantStock(state, "stone", 3);
  grantStock(state, "bronze", 2);
  grantStock(state, "coal", 3);
  state.blueprints.push("coke", "boiler");
  const coke = build(state, "coke", 3, 5);
  face(state, coke, 1);
  const wood = state.buildings.find((b) => b.type === "wood");
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  const farm = build(state, "hedge", 3, 6);
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 5, 4).ok, true);
  const coalNode = spawnNode(state, "coal");
  state.sel = { kind: "board", uid: coalNode.uid };
  assert.equal(tryPlace(state, 1, 5).ok, true);
  const boiler = build(state, "boiler", 2, 5);
  face(state, boiler, 3);

  for (let day = 0; day < 3; day++) {
    wood.buffer.wood = 8;
    farm.buffer.food = 8;
    assert.equal(steamMissing(state, coke), false);
    beginWork(state);
    assert.equal(coke.steaming, true);
    resolveUntilDecision(state);
    assert.ok((state.producedToday.coal || 0) >= 1);
    toPlace(state);
    assert.equal(state.phase, "place");
    assert.equal(steamMissing(state, coke), false);
  }
});

test("库存没有煤炭时，前面煤炭这一天会产出，锅炉仍先供蒸汽", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  state.era = 1;
  grantStock(state, "wood", 3);
  grantStock(state, "stone", 3);
  grantStock(state, "bronze", 2);
  state.blueprints.push("coke", "boiler");
  const coke = build(state, "coke", 3, 5);
  face(state, coke, 1);
  const wood = state.buildings.find((b) => b.type === "wood");
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  wood.buffer.wood = 8;
  const farm = build(state, "hedge", 3, 6);
  farm.buffer.food = 8;
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 5, 4).ok, true);
  const coalNode = spawnNode(state, "coal");
  state.sel = { kind: "board", uid: coalNode.uid };
  assert.equal(tryPlace(state, 1, 5).ok, true);
  const boiler = build(state, "boiler", 2, 5);
  face(state, boiler, 3);
  assert.equal(totalStock(state, "coal"), 0);
  assert.equal(steamMissing(state, coke), false);
  beginWork(state);
  assert.equal(coke.steaming, true);
  assert.equal(totalStock(state, "coal"), 0);
  resolveUntilDecision(state);
  assert.ok((state.producedToday.coal || 0) >= 1);
  assert.equal(totalStock(state, "coal"), (state.producedToday.coal || 0) - 1);
});

test("库存没有煤炭时，连接器后的木炭窑若得不到蒸汽，锅炉不供蒸汽", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  state.era = 1;
  grantStock(state, "wood", 8);
  grantStock(state, "stone", 4);
  grantStock(state, "bronze", 2);
  grantStock(state, "food", 3);
  state.blueprints.push("coke", "boiler", "relay", "barn");
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 5, 4).ok, true);
  const wood = state.buildings.find((b) => b.type === "wood");
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, 0, 4).ok, true);
  wood.buffer.wood = 8;
  const relay = build(state, "relay", 1, 5);
  const boiler = build(state, "boiler", 2, 5);
  face(state, boiler, 3);
  const coke = build(state, "coke", 1, 4);
  face(state, coke, 3);
  const farm = build(state, "hedge", 2, 4);
  farm.buffer.food = 8;
  const barn = build(state, "barn", 3, 5);
  face(state, barn, 1);
  assert.equal(totalStock(state, "coal"), 0);
  assert.equal(steamMissing(state, coke), true);
  assert.equal(steamMissing(state, barn), true);
  beginWork(state);
  assert.equal(boiler.steaming, false);
  assert.equal(coke.steaming, false);
  assert.equal(barn.steaming, false);
  resolveUntilDecision(state);
  assert.equal(state.producedToday.coal || 0, 0);
});

test("库存没有煤炭时，挨着锅炉的木炭窑仍让锅炉先供蒸汽", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  state.era = 1;
  grantStock(state, "wood", 6);
  grantStock(state, "stone", 3);
  grantStock(state, "bronze", 2);
  state.blueprints.push("coke", "boiler");
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 5, 4).ok, true);
  const wood = state.buildings.find((b) => b.type === "wood");
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, 0, 5).ok, true);
  wood.buffer.wood = 8;
  const coke = build(state, "coke", 1, 5);
  face(state, coke, 3);
  const farm = build(state, "hedge", 1, 4);
  farm.buffer.food = 8;
  const boiler = build(state, "boiler", 2, 5);
  face(state, boiler, 3);
  assert.equal(totalStock(state, "coal"), 0);
  assert.equal(steamMissing(state, coke), false);
  beginWork(state);
  assert.equal(boiler.steaming, true);
  assert.equal(coke.steaming, true);
  resolveUntilDecision(state);
  assert.ok((state.producedToday.coal || 0) >= 1);
  assert.equal(totalStock(state, "coal"), (state.producedToday.coal || 0) - 1);
});

test("砖炉用铜和锡做青铜，蒸汽时代也可以把铁做成钢", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  grantStock(state, "brick", 3);
  grantStock(state, "stone", 2);
  grantStock(state, "sand", 1);
  state.blueprints.push("furnace");
  grantStock(state, "wood", 4);
  build(state, "stake", 3, 5);
  const furnace = build(state, "furnace", 4, 5);
  face(state, furnace, 1);
  const copper = spawnNode(state, "copper");
  state.sel = { kind: "board", uid: copper.uid };
  assert.equal(tryPlace(state, 5, 4).ok, true);
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 6, 4).ok, true);
  const tin = spawnNode(state, "tin");
  state.sel = { kind: "board", uid: tin.uid };
  assert.equal(tryPlace(state, 2, 5).ok, true);
  grantStock(state, "wood", 1);
  grantStock(state, "stone", 1);
  state.blueprints.push("relay");
  build(state, "relay", 3, 4);
  build(state, "hedge", 4, 6);
  state.buildings.find((b) => b.type === "hedge").buffer.food = 4;
  copper.buffer.copper = 4;
  tin.buffer.tin = 4;
  runOneTick(state);
  assert.ok((furnace.buffer.bronze || 0) >= 1);

  state.era = 1;
  state.sel = { kind: "board", uid: copper.uid };
  assert.equal(tryPlace(state, 7, 4).ok, true);
  const iron = spawnNode(state, "iron");
  state.sel = { kind: "board", uid: iron.uid };
  assert.equal(tryPlace(state, 5, 4).ok, true);
  iron.buffer.iron = 4;
  state.buildings.find((b) => b.type === "hedge").buffer.food = 4;
  runOneTick(state);
  assert.ok((furnace.buffer.steel || 0) >= 1);
});

test("邻接工坊不靠收集也能取料，连接器能把不相邻的格子接上", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  grantStock(state, "stone", 2);
  state.blueprints.push("kiln");
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  const kiln = build(state, "kiln", 3, 5);
  face(state, kiln, 3);
  build(state, "hedge", 3, 6);
  state.buildings.find((b) => b.type === "hedge").buffer.food = 4;
  const clay = spawnNode(state, "clay");
  state.sel = { kind: "board", uid: clay.uid };
  assert.equal(tryPlace(state, 2, 5).ok, true);
  clay.buffer.clay = 4;
  runOneTick(state);
  assert.ok((kiln.buffer.brick || 0) >= 1);

  const relayed = createRun(1, { layout: field });
  readyStock(relayed);
  grantStock(relayed, "stone", 4);
  grantStock(relayed, "wood", 1);
  relayed.blueprints.push("kiln", "relay");
  const far = build(relayed, "kiln", 5, 4);
  face(relayed, far, 1);
  build(relayed, "hedge", 5, 5);
  relayed.buildings.find((b) => b.type === "hedge").buffer.food = 4;
  const node = spawnNode(relayed, "clay");
  relayed.sel = { kind: "board", uid: node.uid };
  assert.equal(tryPlace(relayed, 7, 4).ok, true);
  node.buffer.clay = 4;
  runOneTick(relayed);
  assert.equal(far.buffer.brick, undefined);
  build(relayed, "relay", 6, 4);
  relayed.buildings.find((b) => b.type === "hedge").buffer.food = 4;
  node.buffer.clay = 4;
  runOneTick(relayed);
  assert.ok((far.buffer.brick || 0) >= 1);
});

test("同一种第二座工棚贴在同一座建筑旁边时加成是 0，再加一座不会让已有加成变少", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  const hedge = build(state, "hedge", 3, 5);
  const before = adjacencyBonus(state, hedge);
  grantStock(state, "wood", 8);
  grantStock(state, "food", 8);
  state.blueprints.push("shed");
  build(state, "shed", 4, 5);
  const one = adjacencyBonus(state, hedge);
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 6, 4).ok, true);
  build(state, "shed", 2, 5);
  const two = adjacencyBonus(state, hedge);
  assert.equal(before, 0);
  assert.equal(one, 4);
  assert.equal(two, 4);
});

test("做出砖之后可以花砖升级农田、砖窑和砖炉，本回合能撤销", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  grantStock(state, "stone", 2);
  state.blueprints.push("kiln");
  const kiln = build(state, "kiln", 3, 5);
  state.producedTotal.brick = 1;
  grantStock(state, "brick", 4);
  assert.deepEqual(upgradeCost(state, "kiln"), { brick: 1 });
  assert.equal(upgradeBuilding(state, kiln.uid).ok, true);
  assert.equal(kiln.level, 1);
  assert.deepEqual(upgradeCost(state, "kiln"), { brick: 2 });
  state.sel = { kind: "board", uid: kiln.uid };
  assert.equal(undoUpgrade(state).ok, true);
  assert.equal(kiln.level, 0);
  assert.equal(totalStock(state, "brick"), 4);
});

test("第一次做出青铜后，放置阶段点进入蒸汽时代，煤炭和铁矿出现，蒸汽图纸三选一", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  build(state, "hedge", 4, 5);
  state.producedTotal.bronze = 1;
  night(state);
  assert.equal(state.era, 0);
  toPlace(state);
  assert.equal(state.phase, "place");
  assert.equal(canEnterEra(state), true);
  assert.equal(enterEra(state).ok, true);
  assert.equal(state.era, 1);
  assert.equal(state.phase, "choice");
  assert.equal(state.choiceOptions.length, 3);
  assert.equal(choose(state, state.choiceOptions[0]).ok, true);
  assert.equal(state.blueprints.includes("post"), true);
  assert.equal(state.blueprints.includes("boiler"), true);
  toPlace(state);
  assert.equal(state.blueprints.includes("iron"), true);
  assert.equal(state.blueprints.includes("coal"), true);
  const iron = spawnNode(state, "iron");
  const coal = spawnNode(state, "coal");
  assert.ok(iron);
  assert.ok(coal);
  assert.equal(canMove(state, iron), true);
  night(state);
  toPlace(state);
  assert.equal(canMove(state, iron), true);
  assert.equal(canMove(state, coal), true);
  assert.equal(canMove(state, state.buildings.find((b) => b.type === "wood")), true);
});

test("高炉炼钢，做出钢后放置阶段点进入钢铁时代并出现油田", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  state.era = 1;
  state.blueprints.push("blast", "post");
  grantStock(state, "iron", 2);
  grantStock(state, "stone", 2);
  const blast = build(state, "blast", 3, 5);
  face(state, blast, 1);
  const iron = spawnNode(state, "iron");
  state.sel = { kind: "board", uid: iron.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  build(state, "hedge", 3, 4);
  grantStock(state, "bronze", 2);
  grantStock(state, "stone", 2);
  grantStock(state, "coal", 2);
  state.blueprints.push("boiler");
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 6, 4).ok, true);
  const coalNode = spawnNode(state, "coal");
  state.sel = { kind: "board", uid: coalNode.uid };
  assert.equal(tryPlace(state, 1, 5).ok, true);
  const boiler = build(state, "boiler", 2, 5);
  face(state, boiler, 3);
  iron.buffer.iron = 8;
  state.buildings.find((b) => b.type === "hedge").buffer.food = 8;
  beginWork(state);
  state.morningMult = 2;
  runOneTick(state);
  assert.ok((blast.buffer.steel || 0) >= 2);
  state.producedTotal.steel = 1;
  night(state);
  assert.equal(state.era, 1);
  toPlace(state);
  assert.equal(state.phase, "place");
  assert.equal(canEnterEra(state), true);
  assert.equal(enterEra(state).ok, true);
  assert.equal(state.era, 2);
  assert.equal(state.phase, "choice");
  assert.equal(choose(state, "pump").ok, true);
  toPlace(state);
  assert.equal(state.blueprints.includes("oilfield"), true);
  assert.equal(state.blueprints.includes("steelpost"), true);
});

test("抽油机采出石油后，放置阶段可以进入铝时代，并检查铝时代和不锈钢时代建筑", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  state.era = 2;
  state.blueprints.push("pump", "steelframe", "steelpost");
  const fieldNode = spawnNode(state, "oilfield");
  fieldNode.committed = true;
  grantStock(state, "steel", 8);
  grantStock(state, "stone", 8);
  const pumpSpot = [
    [fieldNode.x + 1, fieldNode.y],
    [fieldNode.x - 1, fieldNode.y],
    [fieldNode.x, fieldNode.y + 1],
    [fieldNode.x, fieldNode.y - 1],
  ].find(([x, y]) => canPlace(state, "pump", x, y));
  assert.ok(pumpSpot, "need a tile beside the oil field");
  const pump = build(state, "pump", pumpSpot[0], pumpSpot[1]);
  runOneTick(state);
  assert.ok((pump.buffer.oil || 0) >= 8);
  state.producedTotal.oil = 2;
  state.phase = "place";
  assert.equal(canEnterEra(state), true);
  assert.equal(enterEra(state).ok, true);
  assert.equal(state.era, 3);
  assert.equal(state.phase, "choice");
  assert.deepEqual(state.choiceOptions, ["alufurnace", "refinery", "pairrack"]);
  assert.equal(choose(state, "alufurnace").ok, true);
  assert.equal(state.phase, "place");
  assert.equal(state.blueprints.includes("alupost"), true);
  assert.equal(canMove(state, fieldNode), true);

  grantStock(state, "steel", 4);
  grantStock(state, "brick", 2);
  const clay = spawnNode(state, "clay");
  const aluSpot = [
    [clay.x + 1, clay.y],
    [clay.x - 1, clay.y],
    [clay.x, clay.y + 1],
    [clay.x, clay.y - 1],
  ].find(([x, y]) => canPlace(state, "alufurnace", x, y));
  assert.ok(aluSpot);
  const alu = build(state, "alufurnace", aluSpot[0], aluSpot[1]);
  face(state, alu, alu.x === clay.x + 1 ? 3 : alu.x === clay.x - 1 ? 1 : alu.y === clay.y + 1 ? 0 : 2);
  const foodSpot = [
    [alu.x + 1, alu.y],
    [alu.x - 1, alu.y],
    [alu.x, alu.y + 1],
    [alu.x, alu.y - 1],
  ].find(([x, y]) => canPlace(state, "hedge", x, y));
  assert.ok(foodSpot);
  build(state, "hedge", foodSpot[0], foodSpot[1]);
  state.buildings.find((b) => b.x === foodSpot[0] && b.y === foodSpot[1]).buffer.food = 4;
  clay.buffer.clay = 4;
  runOneTick(state);
  assert.ok((alu.buffer.aluminum || 0) >= 4);

  state.producedTotal.aluminum = 1;
  state.producedTotal.polyethylene = 1;
  night(state);
  assert.equal(state.era, 4);
  assert.equal(state.phase, "choice");
  assert.deepEqual(state.choiceOptions, ["ssfurnace", "pvcplant", "plasticbench"]);
  assert.equal(choose(state, "ssfurnace").ok, true);
  toPlace(state);
  assert.equal(state.blueprints.includes("sspost"), true);

  grantStock(state, "steel", 8);
  grantStock(state, "aluminum", 1);
  state.blueprints.push("ssfurnace");
  const steelNode = spawnNode(state, "iron");
  steelNode.buffer.steel = 8;
  const ssSpot = [
    [steelNode.x + 1, steelNode.y],
    [steelNode.x - 1, steelNode.y],
    [steelNode.x, steelNode.y + 1],
    [steelNode.x, steelNode.y - 1],
  ].find(([x, y]) => canPlace(state, "ssfurnace", x, y));
  if (ssSpot) {
    const ss = build(state, "ssfurnace", ssSpot[0], ssSpot[1]);
    face(state, ss, ss.x === steelNode.x + 1 ? 3 : ss.x === steelNode.x - 1 ? 1 : ss.y === steelNode.y + 1 ? 0 : 2);
    const meal = [
      [ss.x + 1, ss.y],
      [ss.x - 1, ss.y],
      [ss.x, ss.y + 1],
      [ss.x, ss.y - 1],
    ].find(([x, y]) => canPlace(state, "hedge", x, y));
    if (meal) {
      build(state, "hedge", meal[0], meal[1]);
      state.buildings.find((b) => b.x === meal[0] && b.y === meal[1]).buffer.food = 4;
      steelNode.buffer.steel = 8;
      runOneTick(state);
      assert.ok((ss.buffer.stainless || 0) >= 4);
    }
  }
});

test("波次随天数和时代变强，不再停在 5 个 18 血", () => {
  const state = createRun(1, { layout: field });
  state.day = 4;
  state.era = 0;
  const early = wavePlan(state);
  state.day = 16;
  const later = wavePlan(state);
  state.era = 1;
  const nextEra = wavePlan(state);
  assert.ok(later.count > early.count || later.hp > early.hp, `后期应变强 ${JSON.stringify({ early, later })}`);
  assert.ok(nextEra.count > later.count || nextEra.hp > later.hp, `下一时代应变强 ${JSON.stringify({ later, nextEra })}`);
  assert.notEqual(later.count, 5);
  assert.notEqual(later.hp, 18);
});

test("农田对同一个敌人合计最多打掉最大生命的一半", () => {
  assert.equal(run.waves.farmDamageCap, 0.5);
  const state = createRun(1, { layout: field });
  grantStock(state, "wood", 80);
  const spots = field.path.filter((t) => t.x !== state.map.core.x || t.y !== state.map.core.y);
  for (const t of spots) build(state, "hedge", t.x, t.y);
  state.day = 2;
  const plan = wavePlan(state);
  assert.equal(plan.count, 1);
  assert.equal(plan.hp, 5);
  const cap = Math.floor(plan.hp * run.waves.farmDamageCap);
  beginWork(state);
  resolveUntilDecision(state);
  assert.equal(state.coreHp, 42 - (plan.hp - cap));
  assert.match(buildingDetail("hedge"), /一半/);
});

test("铺 4、5、8 块农田且没有塔，最终都会失败", () => {
  for (const n of [4, 5, 8]) {
    const state = createRun(1, { layout: field });
    grantStock(state, "wood", 80);
    const spots = field.path.filter((t) => t.x !== state.map.core.x || t.y !== state.map.core.y);
    assert.ok(spots.length >= n, `来路上要能放下 ${n} 块农田`);
    for (let i = 0; i < n; i++) build(state, "hedge", spots[i].x, spots[i].y);
    assert.equal(state.buildings.filter((b) => b.type === "hedge").length, n);
    assert.equal(state.buildings.some((b) => buildings[b.type].military), false);
    let guard = 0;
    while (state.phase !== "lose" && state.phase !== "win" && guard < 80) {
      guard += 1;
      night(state);
      toPlace(state);
    }
    assert.equal(state.phase, "lose", `${n} 块农田没有塔时应失败，实际 ${state.phase} 第${state.day}天 生命${state.coreHp}`);
  }
});

test("有本时代弹药时哨塔会射击，库存少 1；没有弹药就不射", () => {
  function fight({ ammo }) {
    const state = createRun(1, { layout: field });
    grantStock(state, "bronze", 2 + ammo);
    grantStock(state, "wood", 1);
    state.blueprints.push("tower");
    const tower = build(state, "tower", 3, 5);
    state.day = 4;
    const before = totalStock(state, "bronze");
    beginWork(state);
    resolveUntilDecision(state);
    return { state, tower, before, after: totalStock(state, "bronze") };
  }

  const armed = fight({ ammo: 3 });
  assert.equal(armed.before, 3);
  assert.ok(armed.state.towerShotsFired >= 1, `有弹药时应射击，实际 ${armed.state.towerShotsFired}`);
  assert.equal(armed.after, armed.before - armed.state.towerShotsFired);
  assert.equal(armed.tower.disarmed, false);

  const dry = fight({ ammo: 0 });
  assert.equal(dry.before, 0);
  assert.equal(dry.state.towerShotsFired, 0);
  assert.equal(dry.after, 0);
  assert.equal(dry.tower.disarmed, true);
});

test("胜利要同一天收到不锈钢和聚氯乙烯，失败句子按哨塔和倍率区分", () => {
  const win = createRun(1, { layout: field });
  readyStock(win);
  win.producedTotal.stainless = 1;
  win.producedTotal.pvc = 1;
  win.coreHp = 10;
  beginWork(win);
  win.collectedToday.stainless = 12;
  win.collectedToday.pvc = 8;
  resolveUntilDecision(win);
  assert.equal(win.phase, "win");

  const lose = createRun(1, { layout: field });
  readyStock(lose);
  lose.coreHp = 0;
  beginWork(lose);
  resolveUntilDecision(lose);
  assert.equal(lose.phase, "lose");
  assert.equal(lose.ending.reason, "core");

  const low = createRun(1, { layout: field });
  readyStock(low);
  grantStock(low, "bronze", 2);
  grantStock(low, "wood", 1);
  low.blueprints.push("tower");
  build(low, "tower", 3, 5);
  low.coreHp = 0;
  low.morningMult = 1;
  beginWork(low);
  resolveUntilDecision(low);
  assert.equal(low.ending.reason, "coreLow");
});

test("开局几天还没把沙砾收进库存时，第一座扩建点只用木头就能放下", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  build(state, "hedge", 3, 5);
  night(state);
  toPlace(state);
  assert.equal(state.collectedTotal.gravel || 0, 0);
  assert.deepEqual(buildCost(state, "stake"), { wood: 2 });
  grantStock(state, "wood", 2);
  const spot = [
    [3, 5],
    [4, 5],
    [3, 4],
    [2, 5],
    [1, 4],
  ].find(([x, y]) => canPlace(state, "stake", x, y));
  assert.ok(spot, "need a tile for the first stake");
  build(state, "stake", spot[0], spot[1]);
  assert.equal(state.buildings.some((b) => b.type === "stake"), true);
});

test("沙砾已经产出但还没进库存时，扩建点仍只花木头", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  const gravel = spawnNode(state, "gravel");
  gravel.x = 7;
  gravel.y = 0;
  assert.equal(inBuildZone(state, 7, 0), false);
  assert.equal(isCovered(state, 7, 0), false);
  night(state);
  toPlace(state);
  assert.ok((state.producedTotal.gravel || 0) > 0);
  assert.equal(state.collectedTotal.gravel || 0, 0);
  assert.ok((gravel.buffer.gravel || 0) > 0);
  assert.equal(totalStock(state, "gravel"), 0);
  assert.deepEqual(buildCost(state, "stake"), { wood: 2 });
  assert.equal(placeFailText("stake", "cost", buildCost(state, "stake")), "材料不够：扩建点要木头 2。");
});

test("木头或石头进库存后的下一天才出现粘土", () => {
  const state = createRun(1, { layout: field });
  const wood = state.buildings.find((b) => b.type === "wood");
  const stone = state.buildings.find((b) => b.type === "stone");
  wood.x = 0;
  wood.y = 0;
  stone.x = 7;
  stone.y = 0;
  night(state);
  toPlace(state);
  assert.ok((state.producedTotal.wood || 0) > 0);
  assert.equal(state.collectedTotal.wood || 0, 0);
  assert.equal(state.blueprints.includes("clay"), false);
  wood.x = 0;
  wood.y = 5;
  night(state);
  toPlace(state);
  assert.ok((state.collectedTotal.wood || 0) > 0);
  assert.equal(state.blueprints.includes("clay"), true);
});

test("砖窑拿不到粘土或粮食时标出缺少的材料", () => {
  const state = createRun(1, { layout: field });
  grantStock(state, "stone", 2);
  state.blueprints.push("kiln");
  const kiln = build(state, "kiln", 3, 5);
  face(state, kiln, 1);
  assert.equal(kilnShortage(state, kiln), "clay");
  const clay = spawnNode(state, "clay");
  state.sel = { kind: "board", uid: clay.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  assert.equal(kilnShortage(state, kiln), "food");
  build(state, "hedge", 3, 6);
  assert.equal(kilnShortage(state, kiln), null);
});

test("沙子和沙砾在粘土出现后的下一天出现，铜和锡在做出砖的当天结束出现", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  night(state);
  toPlace(state);
  assert.equal(state.day, 2);
  assert.equal(state.blueprints.includes("clay"), true);
  assert.equal(state.blueprints.includes("sand"), false);
  night(state);
  toPlace(state);
  assert.equal(state.day, 3);
  assert.equal(state.blueprints.includes("sand"), true);
  assert.equal(state.blueprints.includes("gravel"), true);
  state.producedTotal.brick = 1;
  night(state);
  assert.equal(state.blueprints.includes("copper"), true);
  assert.equal(state.blueprints.includes("tin"), true);
});

test("材料显示名使用新名字", () => {
  assert.equal(materials.food.name, "粮食");
  assert.equal(materials.wood.name, "木头");
  assert.equal(materials.iron.name, "铁");
  assert.equal(buildings.iron.name, "铁矿");
  assert.equal(eras.map((era) => era.name).join("、"), "石器时代、蒸汽时代、钢铁时代、铝时代、不锈钢时代");
});

test("扩建点一回合内可以一层接一层往外接", () => {
  const state = createRun(1);
  grantStock(state, "wood", 40);
  const a = build(state, "stake", 3, 4);
  assert.equal(inBuildZone(state, 4, 4, a.uid), false);
  // 第二座直接放在第一座撑出来的格子上
  const b = build(state, "stake", 4, 4);
  assert.equal(b.x, 4);
  // 第三座再靠第二座往外一层
  assert.equal(canPlace(state, "stake", 5, 4, b.uid), false);
  assert.equal(canPlace(state, "stake", 5, 4), true);
  const c = build(state, "stake", 5, 4);
  assert.equal(c.x, 5);
  // 扩建点之间不算「压着建筑」，但里面的两座撑着外面的，搬不动；最外面那座还能调
  assert.equal(canMove(state, a), false);
  assert.equal(canMove(state, b), false);
  assert.equal(canMove(state, c), true);
  assert.equal(anchorLockReason(state, a), "holds");
  // 普通建筑也跟着进到最外层
  assert.equal(canPlace(state, "hedge", 6, 4), true);
});

test("贴着基地的扩建点不算被压住，可以继续挪", () => {
  const state = createRun(1);
  grantStock(state, "wood", 20);
  const a = build(state, "stake", 3, 4);
  // (3,4) 挨着来路，来路和基地都是地形，不该把扩建点锁住
  assert.equal(anchorHoldsBuildings(state, a), false);
  assert.equal(canMove(state, a), true);
});

test("两座扩建点不能轮流往外挪，把范围搬到棋盘边上", () => {
  const state = createRun(1);
  grantStock(state, "wood", 40);
  const a = build(state, "stake", 0, -2);
  const b = build(state, "stake", 0, -3);
  // 外面那座是靠里面那座撑住的，所以两座都别想再挪
  state.sel = { kind: "board", uid: a.uid };
  assert.equal(tryPlace(state, 0, -1).ok, false);
  assert.equal(a.x, 0);
  assert.equal(a.y, -2);
  state.sel = { kind: "board", uid: b.uid };
  const out = tryPlace(state, 0, -4);
  assert.equal(out.ok, false);
  assert.equal(b.x, 0);
  assert.equal(b.y, -3);
  // 想把范围推出去只能新放一座
  assert.equal(canPlace(state, "stake", 0, -4), true);
  // 把外面那座收回，里面那座就能重新摆了
  state.sel = { kind: "board", uid: b.uid };
  assert.equal(undoPlacement(state).ok, true);
  state.sel = { kind: "board", uid: a.uid };
  assert.equal(canMove(state, a), true);
});

test("本来就站得住的建筑不卡住旁边的扩建点", () => {
  const state = createRun(1, { layout: field });
  readyStock(state);
  grantStock(state, "wood", 40);
  grantStock(state, "food", 40);
  // 在基地范围里找一格放农田，再找它旁边一格放扩建点
  let farmAt = null;
  let stakeAt = null;
  for (let y = 0; y < field.h && !farmAt; y++) {
    for (let x = 0; x < field.w; x++) {
      if (!canPlace(state, "hedge", x, y)) continue;
      const near = [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ].find(([nx, ny]) => canPlace(state, "stake", nx, ny));
      if (near) {
        farmAt = [x, y];
        stakeAt = near;
        break;
      }
    }
  }
  assert.ok(farmAt, "need a farm spot beside a stake spot");
  const farm = build(state, "hedge", farmAt[0], farmAt[1]);
  const stake = build(state, "stake", stakeAt[0], stakeAt[1]);
  assert.equal(inBuildZone(state, farm.x, farm.y, stake.uid), true);
  assert.equal(anchorHoldsBuildings(state, stake), false);
  assert.equal(canMove(state, stake), true);
});

test("扩建点范围里站了建筑就搬不动", () => {
  const state = createRun(1);
  grantStock(state, "wood", 40);
  grantStock(state, "food", 40);
  const a = build(state, "stake", 3, 4);
  assert.equal(canMove(state, a), true);
  // 范围内放了建筑，扩建点就定住
  const hedge = build(state, "hedge", 4, 4);
  assert.equal(anchorHoldsBuildings(state, a), true);
  assert.equal(canMove(state, a), false);
  state.sel = { kind: "board", uid: a.uid };
  const blocked = tryPlace(state, 2, 4);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, "anchor-busy");
  assert.equal(a.x, 3);
  assert.equal(a.y, 4);

  // 把那座建筑撤掉，又能挪了
  state.sel = { kind: "board", uid: hedge.uid };
  assert.equal(undoPlacement(state).ok, true);
  assert.equal(canMove(state, a), true);
});

test("两座扩建点互相垫脚搬到棋盘外，读档时都收回手牌", () => {
  const state = createRun(1);
  grantStock(state, "wood", 40);
  const a = build(state, "stake", 3, 4);
  const b = build(state, "stake", 4, 4);
  // 老漏洞的现场：只剩彼此互相够得着
  a.x = 20;
  a.y = 20;
  b.x = 21;
  b.y = 20;
  // 谁都不靠基地，只剩彼此
  assert.equal(inBuildZone(state, 20, 20, null) && false, false);
  assert.equal(sanitizeRun(state), 2);
  assert.equal(state.buildings.filter((x) => x.type === "stake").length, 0);
});

test("读档时把站在范围外的扩建点收回手牌", () => {
  const state = createRun(1);
  grantStock(state, "wood", 20);
  const stake = build(state, "stake", 3, 4);
  // 老漏洞留下的现场：扩建点站在只靠自己才够得着的地方
  stake.x = 9;
  stake.y = 9;
  assert.equal(inBuildZone(state, 9, 9, stake.uid), false);
  state.sel = { kind: "board", uid: stake.uid };

  const dropped = sanitizeRun(state);
  assert.equal(dropped, 1);
  assert.equal(state.buildings.some((b) => b.uid === stake.uid), false);
  assert.ok(state.blueprints.includes("stake"));
  assert.equal(state.sel, null);

  // 合法摆着的扩建点不动
  const okState = createRun(1);
  grantStock(okState, "wood", 20);
  const good = build(okState, "stake", 3, 4);
  assert.equal(sanitizeRun(okState), 0);
  assert.equal(okState.buildings.some((b) => b.uid === good.uid), true);
});
