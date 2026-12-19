import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { buildingBrief, buildingDetail, buildingText, buildings, strings } from "../src/data/content.js";
import {
  adjacencyBonus,
  anchorQuota,
  beginWork,
  buildCost,
  buildingAt,
  canMove,
  canPlace,
  canUndo,
  choose,
  chooseOffer,
  createRun,
  inBuildZone,
  isCovered,
  isOutsideProducer,
  resolveUntilDecision,
  rotateSelection,
  runOneTick,
  scoreOffer,
  selectBlueprint,
  totalStock,
  tryPlace,
  undoPlacement,
  undoUpgrade,
  upgradeBuilding,
  upgradeCost,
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

function stock(state, material, amount) {
  const hut = state.buildings.find((b) => buildings[b.type].collect);
  assert.ok(hut, "need a collector");
  hut.buffer[material] = (hut.buffer[material] || 0) + amount;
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

test("随机来路是一条走到坊核的正交弯路，棋盘没有预设地形", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 16; seed++) {
    const state = createRun(seed);
    const again = createRun(seed);
    assert.deepEqual(state.map.path, again.map.path);
    const path = state.map.path;
    assert.ok(path.length >= 10);
    let turns = 0;
    for (let i = 1; i < path.length; i++) {
      const d = Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y);
      assert.equal(d, 1, String(seed));
      if (i >= 2) {
        const dx0 = path[i - 1].x - path[i - 2].x;
        const dy0 = path[i - 1].y - path[i - 2].y;
        const dx1 = path[i].x - path[i - 1].x;
        const dy1 = path[i].y - path[i - 1].y;
        if (dx0 !== dx1 || dy0 !== dy1) turns += 1;
      }
    }
    assert.ok(turns >= 2, `seed ${seed} turns ${turns}`);
    for (const row of state.map.terrain) assert.ok(row.every((cell) => cell === "plain"));
    const nodes = state.buildings.filter((b) => buildings[b.type].node);
    assert.deepEqual(nodes.map((b) => b.type).sort(), ["stone", "wood"]);
    for (const node of nodes) {
      assert.equal(canMove(state, node), true);
      assert.equal(inBuildZone(state, node.x, node.y), true);
    }
    seen.add(path.map((p) => `${p.x},${p.y}`).join("|"));
  }
  assert.ok(seen.size > 1);
});

test("开局解锁收集小屋、谷篱和界桩，石和粟都产出过才给出石灶图纸", () => {
  const state = createRun(1, { layout: field });
  assert.deepEqual(state.blueprints, ["hut", "hedge", "stake"]);
  build(state, "hut", 1, 5);
  build(state, "hedge", 3, 5);
  night(state);
  assert.equal(state.phase, "offer");
  assert.equal(state.offers.some((o) => o.type === "kiln"), true);
  assert.match(state.offers.find((o) => o.type === "kiln").reason, /石/);
  assert.match(state.offers.find((o) => o.type === "kiln").reason, /粟/);
});

test("功能句写取料、产出、范围和花费，不含旧称呼", () => {
  assert.match(buildingBrief("hut"), /周围 3 格/);
  assert.match(buildingBrief("span"), /已经能收集的范围/);
  assert.match(buildingBrief("kiln"), /从前面的格子拿石/);
  assert.match(buildingBrief("kiln"), /最多 2 倍/);
  assert.match(buildingBrief("blast"), /刚开始产量不高/);
  assert.match(buildingBrief("coke"), /从前面的格子拿薪，做成炭/);
  assert.match(buildingBrief("barn"), /这次搬运不算今天的产量/);
  assert.match(buildingBrief("tower"), /开战时会用掉这一格里大部分的锭/);
  assert.match(buildingDetail("stake"), /最多放 3 座/);
  assert.match(buildingDetail("kiln"), /拿 1 个石/);
  assert.match(strings.notes.eraUp, /进入新时代/);
  const blob = JSON.stringify(strings) + Object.keys(buildings).map((id) => buildingText(id)).join("");
  for (const word of ["采点", "林带", "矿脉", "早晨锭势", "侧向能力", "批量能力", "先拿着", "可放", "这次搬运不计入当日产量", "锭势", "每拍", "纪元", "倍率 ×"]) {
    assert.equal(blob.includes(word), false, word);
  }
  const engine = fs.readFileSync(new URL("../src/sim/engine.js", import.meta.url), "utf8");
  assert.equal(engine.includes("ingot"), false);
  assert.equal(engine.includes("winIngot"), false);
});

test("页面用相对路径，能放在 /era-factory/ 下", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /href="\.\/src\/style\.css"/);
  assert.match(html, /src="\.\/src\/ui\/main\.js"/);
  assert.equal(html.includes('src="/'), false);
  assert.equal(html.includes('href="/'), false);
});

test("建造范围限制落点，普通建筑不扩范围，界桩扩一格且结算后锁定不退名额", () => {
  const state = createRun(1, { layout: field });
  assert.equal(inBuildZone(state, 0, 0), false);
  assert.equal(canPlace(state, "hut", 0, 0), false);
  selectBlueprint(state, "hut");
  assert.equal(tryPlace(state, 0, 0).reason, "invalid");
  build(state, "hut", 1, 5);
  assert.equal(inBuildZone(state, 2, 4), false);
  assert.equal(inBuildZone(state, 3, 3), false);
  stock(state, "wood", 4);
  const stake = build(state, "stake", 3, 5);
  assert.equal(inBuildZone(state, 3, 4), true);
  assert.equal(inBuildZone(state, 3, 3), false);
  assert.equal(anchorQuota(state, "stake").left, 2);
  state.sel = { kind: "board", uid: stake.uid };
  assert.equal(canUndo(state, stake), true);
  assert.equal(undoPlacement(state).ok, true);
  assert.equal(anchorQuota(state, "stake").left, 3);
  assert.equal(inBuildZone(state, 3, 4), false);
  build(state, "stake", 3, 5);
  night(state);
  toPlace(state);
  const locked = state.buildings.find((b) => b.type === "stake");
  assert.equal(canMove(state, locked), false);
  assert.equal(canUndo(state, locked), false);
  assert.equal(anchorQuota(state, "stake").left, 2);
  assert.equal(canMove(state, state.buildings.find((b) => b.type === "hut")), true);
});

test("解锁图纸后用库存建造，重复建造加价，收回会退回库存", () => {
  const state = createRun(1, { layout: field });
  build(state, "hut", 1, 5);
  stock(state, "stone", 12);
  state.blueprints.push("kiln");
  assert.deepEqual(buildCost(state, "kiln"), { stone: 2 });
  const kiln = build(state, "kiln", 3, 5);
  assert.equal(totalStock(state, "stone"), 10);
  assert.deepEqual(buildCost(state, "kiln"), { stone: 4 });
  state.sel = { kind: "board", uid: kiln.uid };
  assert.equal(undoPlacement(state).ok, true);
  assert.equal(totalStock(state, "stone"), 12);
  build(state, "kiln", 3, 5);
  build(state, "kiln", 4, 5);
  assert.equal(totalStock(state, "stone"), 6);
  state.era = 1;
  assert.deepEqual(buildCost(state, "kiln"), { stone: 6 });
});

test("图纸只在本局产出过所需材料后出现，拆掉产线也不会从记录里消失", () => {
  const state = createRun(1, { layout: field });
  state.producedTotal = { stone: 4 };
  assert.equal(scoreOffer(state, buildings.kiln) < 0, true);
  state.producedTotal.millet = 3;
  assert.equal(scoreOffer(state, buildings.kiln) >= 0, true);
  state.producedToday = {};
  assert.equal(scoreOffer(state, buildings.kiln) >= 0, true);
  state.blueprints.push("kiln");
  assert.equal(scoreOffer(state, buildings.kiln) < 0, true);
});

test("结算前能反复挪和收回，结算后资源点才按纪元锁定，普通建筑仍可挪", () => {
  const state = createRun(1, { layout: field });
  const wood = state.buildings.find((b) => b.type === "wood");
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, 1, 4).ok, false);
  assert.equal(tryPlace(state, 1, 5).ok, true);
  assert.equal(tryPlace(state, 0, 5).ok, true);
  const hut = build(state, "hut", 3, 5);
  state.sel = { kind: "board", uid: hut.uid };
  assert.equal(tryPlace(state, 4, 5).ok, true);
  assert.equal(undoPlacement(state).ok, true);
  night(state);
  toPlace(state);
  assert.equal(canMove(state, wood), false);
  const placed = build(state, "hut", 3, 5);
  night(state);
  toPlace(state);
  assert.equal(canUndo(state, placed), false);
  assert.equal(canMove(state, placed), true);
  assert.equal(canMove(state, wood), false);
  state.era = 1;
  assert.equal(canMove(state, wood), true);
});

test("收集范围内的资源进库存，范围外留下，扩程只在已覆盖时延伸", () => {
  const state = createRun(1, { layout: field });
  const wood = state.buildings.find((b) => b.type === "wood");
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 7, 4).ok, true);
  build(state, "hut", 3, 5);
  assert.equal(isCovered(state, wood.x, wood.y), true);
  assert.equal(isCovered(state, stone.x, stone.y), false);
  state.blueprints.push("span");
  stock(state, "wood", 2);
  stock(state, "stone", 1);
  const span = build(state, "span", 6, 4);
  assert.equal(isCovered(state, stone.x, stone.y), false);
  state.sel = { kind: "board", uid: span.uid };
  assert.equal(tryPlace(state, 5, 4).ok, true);
  assert.equal(isCovered(state, stone.x, stone.y), true);
  night(state);
  assert.ok(totalStock(state, "wood") >= 8);
  assert.ok(totalStock(state, "stone") >= 8);

  const bare = createRun(2, { layout: field });
  const far = bare.buildings.find((b) => b.type === "stone");
  bare.sel = { kind: "board", uid: far.uid };
  assert.equal(tryPlace(bare, 7, 4).ok, true);
  build(bare, "hut", 3, 5);
  night(bare);
  assert.ok((far.buffer.stone || 0) >= 8);
  assert.equal(totalStock(bare, "stone"), 0);
  assert.equal(isOutsideProducer(bare, far), true);
});

test("邻接工坊不靠收集也能取料，枢桩能把不相邻的格子接上", () => {
  const state = createRun(1, { layout: field });
  build(state, "hut", 1, 5);
  stock(state, "stone", 2);
  state.blueprints.push("kiln");
  const kiln = build(state, "kiln", 3, 5);
  face(state, kiln, 3);
  build(state, "hedge", 4, 5);
  const stone = state.buildings.find((b) => b.type === "stone");
  stone.buffer.stone = 4;
  runOneTick(state);
  assert.ok((kiln.buffer.ingot || 0) >= 1);

  const relayed = createRun(1, { layout: field });
  const node = relayed.buildings.find((b) => b.type === "stone");
  relayed.sel = { kind: "board", uid: node.uid };
  assert.equal(tryPlace(relayed, 7, 4).ok, true);
  build(relayed, "hut", 1, 5);
  stock(relayed, "stone", 4);
  stock(relayed, "wood", 1);
  relayed.blueprints.push("kiln", "relay");
  const far = build(relayed, "kiln", 5, 4);
  face(relayed, far, 1);
  build(relayed, "hedge", 5, 5);
  node.buffer.stone = 4;
  runOneTick(relayed);
  assert.equal(far.buffer.ingot, undefined);
  build(relayed, "relay", 6, 4);
  runOneTick(relayed);
  assert.ok((far.buffer.ingot || 0) >= 1);
});

test("邻格帮工加成递减，再加一座不会让已有加成变少", () => {
  const state = createRun(1, { layout: field });
  build(state, "hut", 1, 5);
  const hedge = build(state, "hedge", 3, 5);
  const before = adjacencyBonus(state, hedge);
  stock(state, "wood", 8);
  stock(state, "millet", 8);
  state.blueprints.push("shed");
  build(state, "shed", 4, 5);
  const one = adjacencyBonus(state, hedge);
  const stone = state.buildings.find((b) => b.type === "stone");
  state.sel = { kind: "board", uid: stone.uid };
  assert.equal(tryPlace(state, 6, 4).ok, true);
  build(state, "shed", 2, 5);
  const two = adjacencyBonus(state, hedge);
  assert.equal(before, 0);
  assert.ok(one > before);
  assert.ok(two >= one);
});

test("新纪元材料可以原地升级，本回合能撤销，同类升级越来越贵", () => {
  const state = createRun(1, { layout: field });
  build(state, "hut", 1, 5);
  stock(state, "stone", 2);
  state.blueprints.push("kiln");
  const kiln = build(state, "kiln", 3, 5);
  state.era = 1;
  state.producedTotal.ore = 2;
  stock(state, "ore", 4);
  assert.deepEqual(upgradeCost(state, "kiln"), { ore: 1 });
  assert.equal(upgradeBuilding(state, kiln.uid).ok, true);
  assert.equal(kiln.level, 1);
  assert.deepEqual(upgradeCost(state, "kiln"), { ore: 2 });
  state.sel = { kind: "board", uid: kiln.uid };
  assert.equal(undoUpgrade(state).ok, true);
  assert.equal(kiln.level, 0);
  assert.equal(totalStock(state, "ore"), 4);
});

test("侧向催化在纪元能力出现之前不生效", () => {
  function setup() {
    const state = createRun(1, { layout: field });
    build(state, "hut", 1, 5);
    stock(state, "stone", 2);
    state.blueprints.push("kiln");
    const kiln = build(state, "kiln", 3, 5);
    face(state, kiln, 3);
    const side = build(state, "hedge", 3, 6);
    side.buffer.coal = 8;
    const stone = state.buildings.find((b) => b.type === "stone");
    stone.buffer.stone = 4;
    state.morningMult = 2;
    return { state, kiln };
  }
  const early = setup();
  early.state.era = 0;
  runOneTick(early.state);
  const late = setup();
  late.state.era = 1;
  runOneTick(late.state);
  const a = early.kiln.buffer.ingot || 0;
  const b = late.kiln.buffer.ingot || 0;
  assert.ok(a >= 2);
  assert.ok(b > a);
});

test("第一次产出锭才出现纪元图纸抉择，新资源点和界碑本回合还能挪", () => {
  const state = createRun(1, { layout: field });
  build(state, "hut", 1, 5);
  build(state, "hedge", 4, 5);
  night(state);
  assert.equal(state.offers.some((o) => o.type === "kiln"), true);
  chooseOffer(state, "kiln");
  stock(state, "stone", 2);
  const kiln = build(state, "kiln", 3, 5);
  face(state, kiln, 3);
  night(state);
  assert.equal(state.phase, "choice");
  assert.deepEqual(state.choiceOptions, ["blast", "coke", "barn"]);
  assert.equal(choose(state, "blast").ok, true);
  assert.equal(state.era, 1);
  assert.equal(state.blueprints.includes("blast"), true);
  assert.equal(state.blueprints.includes("post"), true);
  toPlace(state);
  const ore = state.buildings.find((b) => b.type === "ore");
  const coal = state.buildings.find((b) => b.type === "coal");
  assert.ok(ore);
  assert.ok(coal);
  assert.equal(canMove(state, ore), true);
  assert.equal(canMove(state, coal), true);
  assert.equal(canMove(state, state.buildings.find((b) => b.type === "wood")), true);
});
