import { buildings } from "../src/data/content.js";
import {
  beginWork,
  buildingAt,
  canEnterEra,
  canPlace,
  choose,
  chooseOffer,
  createRun,
  describe,
  enterEra,
  resolveUntilDecision,
  rotateSelection,
  selectBlueprint,
  totalStock,
  tryPlace,
} from "../src/sim/engine.js";

export const pocket = {
  w: 8,
  h: 7,
  path: [
    { x: 0, y: 5 },
    { x: 1, y: 5 },
    { x: 2, y: 5 },
    { x: 2, y: 4 },
    { x: 3, y: 4 },
    { x: 4, y: 4 },
    { x: 5, y: 4 },
    { x: 6, y: 4 },
    { x: 7, y: 4 },
  ],
  nodes: [
    { type: "wood", x: 0, y: 4 },
    { type: "stone", x: 5, y: 3 },
  ],
};

function build(state, type, x, y) {
  if (state.buildings.some((b) => b.type === type && b.x === x && b.y === y)) return;
  if (!state.blueprints.includes(type)) return;
  selectBlueprint(state, type);
  const result = tryPlace(state, x, y);
  if (!result.ok && result.reason !== "cost") {
    throw new Error(`放不下 ${type} @ ${x},${y}：${result.reason}`);
  }
}

function face(state, type, dir) {
  const b = state.buildings.find((item) => item.type === type);
  if (!b || !buildings[b.type].facing) return;
  state.sel = { kind: "board", uid: b.uid };
  let guard = 0;
  while (b.facing !== dir && guard < 4) {
    rotateSelection(state);
    guard += 1;
  }
}

function lay(state, defend) {
  build(state, "hut", 1, 4);
  build(state, "hedge", defend ? 6 : 3, defend ? 4 : 3);
  const stone = state.buildings.find((b) => b.type === "stone");
  if (stone && (stone.x !== 5 || stone.y !== 3) && canPlace(state, "stone", 5, 3, stone.uid)) {
    state.sel = { kind: "board", uid: stone.uid };
    tryPlace(state, 5, 3);
  }
  if (state.blueprints.includes("kiln")) {
    build(state, "kiln", 5, 4);
    face(state, "kiln", 0);
  }
  if (state.blueprints.includes("blast")) {
    build(state, "blast", 5, 5);
    face(state, "blast", 2);
  }
}

export function patient(state) {
  lay(state, true);
  if (state.blueprints.includes("tower") && state.morningMult >= 4) {
    build(state, "tower", 6, 3);
    face(state, "tower", 2);
  }
}
patient.choose = () => "blast";
patient.offer = (state) => (state.offers.some((o) => o.type === "kiln") ? "kiln" : state.offers.some((o) => o.type === "tower") ? "tower" : state.offers[0].type);
patient.label = "先囤再塔";

export function rush(state) {
  lay(state, true);
  if (state.blueprints.includes("tower")) {
    build(state, "tower", 6, 3);
    face(state, "tower", 2);
  }
}
rush.choose = () => "blast";
rush.offer = patient.offer;
rush.label = "立刻上塔";

export function noDefense(state) {
  lay(state, false);
}
noDefense.choose = () => "blast";
noDefense.offer = patient.offer;
noDefense.label = "不拦截来路";

export function play(act, log = false) {
  const state = createRun(1, { layout: pocket });
  if (log) console.log(`\n==== ${act.label || "run"}`);
  let guard = 0;
  while (state.phase !== "win" && state.phase !== "lose" && guard < 24) {
    guard += 1;
    if (state.phase === "place") {
      if (log) console.log(`-- 第${state.day}日 倍率${state.morningMult} 库存${totalStock(state, "brick")} 血${state.coreHp}`);
      act(state);
      if (canEnterEra(state)) enterEra(state);
      if (state.phase !== "place") continue;
      if (log) console.log(describe(state));
      beginWork(state);
      resolveUntilDecision(state);
    } else if (state.phase === "choice") {
      choose(state, act.choose(state));
    } else if (state.phase === "offer") {
      chooseOffer(state, act.offer(state));
    } else break;
  }
  if (log) console.log(`END ${state.phase} ${state.ending?.reason || ""} 日${state.day} 血${state.coreHp}`);
  return state;
}

if (process.argv[1]?.endsWith("balance.js")) {
  for (const act of [patient, rush, noDefense]) play(act, true);
}
