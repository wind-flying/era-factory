import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { buildingText, buildings, strings } from "../src/data/content.js";
import {
  acceptOffers,
  beginWork,
  buildingAt,
  canMove,
  canPlace,
  canUndo,
  choose,
  createRun,
  isCovered,
  isOutsideProducer,
  resolveUntilDecision,
  rotateSelection,
  runOneTick,
  scoreOffer,
  selectBoard,
  selectHand,
  totalStock,
  tryPlace,
  undoPlacement,
} from "../src/sim/engine.js";
import { noDefense, patient, play, pocket, rush } from "../scripts/balance.js";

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

function blanks(state, ignoreUid = null) {
  const tiles = [];
  for (let y = 0; y < state.map.h; y++) {
    for (let x = 0; x < state.map.w; x++) {
      if (canPlace(state, "kiln", x, y, ignoreUid)) tiles.push({ x, y });
    }
  }
  return tiles;
}

function moveTo(state, building, tile) {
  state.sel = { kind: "board", uid: building.uid };
  const res = tryPlace(state, tile.x, tile.y);
  assert.equal(res.ok, true, res.reason || "");
  assert.equal(building.x, tile.x);
  assert.equal(building.y, tile.y);
}

function toPlace(state) {
  let guard = 0;
  while (state.phase !== "place" && state.phase !== "win" && state.phase !== "lose" && guard < 6) {
    guard += 1;
    if (state.phase === "offer") acceptOffers(state);
    else if (state.phase === "choice") choose(state, state.choiceOptions[0]);
    else break;
  }
}

const field = {
  w: 8,
  h: 7,
  path: [
    { x: 0, y: 6 },
    { x: 1, y: 6 },
    { x: 2, y: 6 },
    { x: 2, y: 5 },
    { x: 3, y: 5 },
    { x: 4, y: 5 },
    { x: 5, y: 5 },
    { x: 6, y: 5 },
    { x: 7, y: 5 },
  ],
  nodes: [
    { type: "wood", x: 0, y: 0 },
    { type: "stone", x: 6, y: 0 },
  ],
};

test("随机来路是一条走到坊核的正交弯路，棋盘没有预设地形", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const state = createRun(seed);
    const again = createRun(seed);
    assert.deepEqual(state.map.path, again.map.path);
    assert.deepEqual(
      state.buildings.filter((b) => buildings[b.type].node).map((b) => [b.type, b.x, b.y]),
      again.buildings.filter((b) => buildings[b.type].node).map((b) => [b.type, b.x, b.y]),
    );
    const path = state.map.path;
    assert.ok(path.length >= 8);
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
    const last = path[path.length - 1];
    assert.deepEqual(state.map.core, { x: last.x, y: last.y });
    for (const row of state.map.terrain) assert.ok(row.every((cell) => cell === "plain"));
    const nodes = state.buildings.filter((b) => buildings[b.type].node);
    assert.deepEqual(nodes.map((b) => b.type).sort(), ["stone", "wood"]);
    for (const node of nodes) {
      assert.equal(state.map.path.some((p) => p.x === node.x && p.y === node.y), false);
      assert.equal(canMove(state, node), true);
      assert.equal(node.committed, false);
    }
    seen.add(path.map((p) => `${p.x},${p.y}`).join("|"));
  }
  assert.ok(seen.size > 1);
});

test("开局只有薪点、石点和收集小屋，产出石之后才给出石灶", () => {
  const state = createRun(1);
  assert.equal(state.day, 1);
  assert.equal(state.era, 0);
  assert.equal(state.phase, "place");
  assert.deepEqual(
    state.hand.map((h) => h.type),
    ["hut", "hedge"],
  );
  assert.equal(buildings.site, undefined);
  assert.equal(state.buildings.some((b) => b.type === "wood"), true);
  assert.equal(state.buildings.some((b) => b.type === "stone"), true);
  beginWork(state);
  resolveUntilDecision(state);
  assert.equal(state.wave.count, 0);
  assert.equal(state.phase, "offer");
  assert.equal(
    state.offers.some((o) => o.type === "kiln"),
    true,
  );
});

test("功能句只写取料、产出、半径和纪元", () => {
  assert.match(buildingText("hut"), /半径 3/);
  assert.match(buildingText("hut"), /范围外/);
  assert.match(buildingText("span"), /自身已在收集范围内/);
  assert.match(buildingText("wood"), /纪元 0/);
  assert.match(buildingText("ore"), /纪元 1/);
  assert.match(buildingText("kiln"), /石 1/);
  assert.match(buildingText("tower"), /75%/);
  const blob = JSON.stringify(strings) + JSON.stringify(Object.values(buildings).map((b) => b.name));
  assert.equal(blob.includes("采点"), false);
  assert.equal(blob.includes("林带"), false);
  assert.equal(blob.includes("矿脉"), false);
});

test("页面用相对路径，能放在 /era-factory/ 下", () => {
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /href="\.\/src\/style\.css"/);
  assert.match(html, /src="\.\/src\/ui\/main\.js"/);
  assert.equal(html.includes('src="/'), false);
  assert.equal(html.includes('href="/'), false);
});

test("结算前能反复挪和收回，结算后资源点才按纪元锁定", () => {
  const state = createRun(1, { layout: field });
  const wood = state.buildings.find((b) => b.type === "wood");
  const open = blanks(state, wood.uid);
  moveTo(state, wood, open[0]);
  moveTo(state, wood, open[1]);
  const hutTile = blanks(state).find((t) => t.x !== wood.x || t.y !== wood.y);
  selectHand(state, state.hand.find((h) => h.type === "hut").uid);
  assert.equal(tryPlace(state, hutTile.x, hutTile.y).ok, true);
  const hut = buildingAt(state, hutTile.x, hutTile.y);
  const next = blanks(state, hut.uid)[0];
  moveTo(state, hut, next);
  assert.equal(canUndo(state, hut), true);
  assert.equal(undoPlacement(state).ok, true);
  assert.equal(buildingAt(state, next.x, next.y), null);
  assert.equal(
    state.hand.some((h) => h.type === "hut"),
    true,
  );

  beginWork(state);
  resolveUntilDecision(state);
  toPlace(state);
  assert.equal(state.phase, "place");
  assert.equal(wood.committed, true);
  assert.equal(canMove(state, wood), false);
  assert.equal(selectBoard(state, wood.uid).reason, "locked");
  const dest = blanks(state)[0];
  state.sel = { kind: "board", uid: wood.uid };
  assert.equal(tryPlace(state, dest.x, dest.y).reason, "locked");

  const placedHut = put(state, "hut", dest.x, dest.y);
  const kiln = put(state, "kiln", blanks(state)[0].x, blanks(state)[0].y);
  moveTo(state, kiln, blanks(state, kiln.uid)[0]);
  beginWork(state);
  resolveUntilDecision(state);
  toPlace(state);
  assert.equal(canUndo(state, placedHut), false);
  assert.equal(canMove(state, kiln), true);
  assert.equal(canMove(state, wood), false);

  state.era = 1;
  const ore = state.buildings.find((b) => b.type === "ore") || putNode(state, "ore");
  assert.equal(ore.committed, false);
  assert.equal(canMove(state, ore), true);
  const oreSpots = blanks(state, ore.uid);
  moveTo(state, ore, oreSpots[0]);
  moveTo(state, ore, oreSpots[1]);
  const coal = state.buildings.find((b) => b.type === "coal") || putNode(state, "coal");
  assert.equal(buildings.coal.node.eraTier, 0);
  assert.equal(canMove(state, coal), true);
  beginWork(state);
  resolveUntilDecision(state);
  toPlace(state);
  assert.equal(state.phase, "place");
  assert.equal(canMove(state, ore), false);
  assert.equal(canMove(state, wood), true);
  assert.equal(canMove(state, coal), true);
  const woodSpots = blanks(state, wood.uid);
  moveTo(state, wood, woodSpots[0]);
  moveTo(state, wood, woodSpots[1]);
  beginWork(state);
  assert.equal(wood.committed, true);
  assert.equal(wood.adjusted, false);
  state.phase = "place";
  assert.equal(state.era, 1);
  assert.equal(canMove(state, wood), true);
  assert.equal(canMove(state, ore), false);
  moveTo(state, wood, woodSpots[0]);
});

function putNode(state, type) {
  const tile = blanks(state)[0];
  state.buildings.push({
    uid: state.nextUid++,
    type,
    x: tile.x,
    y: tile.y,
    facing: 0,
    buffer: {},
    armed: false,
    disarmed: false,
    shotsLeft: 0,
    committed: false,
    adjusted: false,
    fromHand: false,
  });
  return state.buildings.find((b) => b.type === type);
}

test("收集范围内的资源进库存，范围外留下，扩程只在已覆盖时延伸", () => {
  const state = createRun(1, { layout: field });
  const wood = state.buildings.find((b) => b.type === "wood");
  const stone = state.buildings.find((b) => b.type === "stone");
  put(state, "hut", 1, 0);
  assert.equal(isCovered(state, wood.x, wood.y), true);
  assert.equal(isCovered(state, stone.x, stone.y), false);
  put(state, "span", 7, 0);
  assert.equal(isCovered(state, stone.x, stone.y), false);
  const span = state.buildings.find((b) => b.type === "span");
  moveTo(state, span, { x: 4, y: 0 });
  assert.equal(isCovered(state, stone.x, stone.y), true);
  beginWork(state);
  resolveUntilDecision(state);
  assert.equal(wood.buffer.wood, undefined);
  assert.equal(stone.buffer.stone, undefined);
  assert.ok(totalStock(state, "wood") >= 8);
  assert.ok(totalStock(state, "stone") >= 8);
  assert.equal(isOutsideProducer(state, wood), false);
  assert.equal(isOutsideProducer(state, stone), false);

  const bare = createRun(2, { layout: field });
  const far = bare.buildings.find((b) => b.type === "stone");
  put(bare, "hut", 1, 0);
  beginWork(bare);
  resolveUntilDecision(bare);
  assert.ok((far.buffer.stone || 0) >= 8);
  assert.equal(totalStock(bare, "stone"), 0);
  assert.equal(isOutsideProducer(bare, far), true);
  assert.ok(totalStock(bare, "wood") >= 8);
});

test("邻接工坊不靠收集也能取料，枢桩能把不相邻的格子接上", () => {
  const state = createRun(1, { layout: field });
  const stone = state.buildings.find((b) => b.type === "stone");
  moveTo(state, stone, { x: 3, y: 0 });
  const kiln = put(state, "kiln", 3, 1);
  face(state, kiln, 0);
  put(state, "hedge", 2, 1);
  runOneTick(state);
  assert.ok((kiln.buffer.ingot || 0) >= 1);
  assert.equal(totalStock(state, "ingot"), 0);

  const relayed = createRun(1, { layout: field });
  const node = relayed.buildings.find((b) => b.type === "stone");
  moveTo(relayed, node, { x: 3, y: 0 });
  const far = put(relayed, "kiln", 3, 2);
  face(relayed, far, 2);
  put(relayed, "hedge", 2, 2);
  runOneTick(relayed);
  assert.equal(far.buffer.ingot, undefined);
  put(relayed, "relay", 3, 1);
  runOneTick(relayed);
  assert.ok((far.buffer.ingot || 0) >= 1);
});

test("侧向催化在纪元能力出现之前不生效", () => {
  function setup() {
    const state = createRun(1, { layout: field });
    const stone = state.buildings.find((b) => b.type === "stone");
    moveTo(state, stone, { x: 5, y: 1 });
    const kiln = put(state, "kiln", 4, 1);
    face(state, kiln, 1);
    const side = put(state, "hedge", 4, 0);
    side.buffer.coal = 8;
    state.morningMult = 2;
    return state;
  }
  const early = setup();
  early.era = 0;
  runOneTick(early);
  const late = setup();
  late.era = 1;
  runOneTick(late);
  const a = buildingAt(early, 4, 1).buffer.ingot || 0;
  const b = buildingAt(late, 4, 1).buffer.ingot || 0;
  assert.equal(a, 2);
  assert.ok(b > a);
});

test("低库存钩子只在效率不高时加分", () => {
  const state = createRun(1, { layout: field });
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

test("第一次产出锭才出现纪元生产抉择，新资源点本回合还能挪", () => {
  const state = createRun(1, { layout: pocket });
  put(state, "hut", 6, 3);
  put(state, "hedge", 5, 4);
  beginWork(state);
  resolveUntilDecision(state);
  assert.equal(
    state.offers.some((o) => o.type === "kiln"),
    true,
  );
  acceptOffers(state);
  const kiln = state.buildings.find((b) => b.type === "kiln") || put(state, "kiln", 5, 3);
  if (kiln.x !== 5 || kiln.y !== 3) moveTo(state, kiln, { x: 5, y: 3 });
  face(state, kiln, 0);
  beginWork(state);
  resolveUntilDecision(state);
  assert.equal(state.phase, "choice");
  assert.deepEqual(state.choiceOptions, ["blast", "coke", "barn"]);
  assert.equal(choose(state, "blast").ok, true);
  assert.equal(state.era, 1);
  toPlace(state);
  const ore = state.buildings.find((b) => b.type === "ore");
  const coal = state.buildings.find((b) => b.type === "coal");
  assert.ok(ore);
  assert.ok(coal);
  assert.equal(buildings.ore.node.eraTier, 1);
  assert.equal(buildings.coal.node.eraTier, 0);
  assert.equal(canMove(state, ore), true);
  assert.equal(canMove(state, coal), true);
  assert.equal(canMove(state, state.buildings.find((b) => b.type === "wood")), true);
});

test("先囤到锭势 ×4 再放塔能守住", () => {
  const state = play(patient);
  assert.equal(state.phase, "win");
  assert.equal(state.day, 4);
  assert.ok(state.coreHp >= 10);
});

test("开纪元就上塔会守不住", () => {
  const state = play(rush);
  assert.equal(state.phase, "lose");
  assert.equal(state.ending.reason, "coreLow");
  assert.equal(state.coreHp, 0);
});

test("不拦截来路会失守", () => {
  const state = play(noDefense);
  assert.equal(state.phase, "lose");
  assert.equal(state.ending.reason, "core");
  assert.equal(state.coreHp, 0);
});
