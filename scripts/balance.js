import { buildings } from "../src/data/content.js";
import {
  acceptOffers,
  beginWork,
  buildingAt,
  canPlace,
  choose,
  createRun,
  describe,
  handTypes,
  onPath,
  resolveUntilDecision,
  rotateSelection,
  selectHand,
  totalStock,
  tryPlace,
} from "../src/sim/engine.js";

export const pocket = {
  w: 8,
  h: 7,
  path: [
    { x: 0, y: 6 },
    { x: 1, y: 6 },
    { x: 2, y: 6 },
    { x: 3, y: 6 },
    { x: 3, y: 5 },
    { x: 3, y: 4 },
    { x: 4, y: 4 },
    { x: 5, y: 4 },
    { x: 6, y: 4 },
    { x: 7, y: 4 },
    { x: 7, y: 5 },
    { x: 7, y: 6 },
  ],
  nodes: [
    { type: "wood", x: 0, y: 0 },
    { type: "stone", x: 5, y: 2 },
  ],
};

function findBlank(state) {
  for (let y = 0; y < state.map.h; y++) {
    for (let x = 0; x < state.map.w; x++) {
      if (canPlace(state, "kiln", x, y)) return { x, y };
    }
  }
  return null;
}

function ensureAt(state, type, x, y) {
  const b = state.buildings.find((item) => item.type === type);
  if (!b || (b.x === x && b.y === y)) return;
  const occ = buildingAt(state, x, y);
  if (occ && occ.uid !== b.uid) {
    const temp = findBlank(state);
    if (!temp) throw new Error(`没有空地挪开 ${occ.type}`);
    state.sel = { kind: "board", uid: occ.uid };
    const moved = tryPlace(state, temp.x, temp.y);
    if (!moved.ok) throw new Error(`腾不开 ${occ.type}：${moved.reason}`);
  }
  state.sel = { kind: "board", uid: b.uid };
  const result = tryPlace(state, x, y);
  if (!result.ok) throw new Error(`挪不动 ${type} ${b.x},${b.y} → ${x},${y}：${result.reason}`);
}

function placeFromHand(state, type, x, y) {
  if (state.buildings.some((b) => b.type === type && b.x === x && b.y === y)) return;
  const onBoard = state.buildings.find((b) => b.type === type);
  if (onBoard) {
    ensureAt(state, type, x, y);
    return;
  }
  const hand = state.hand.find((h) => h.type === type);
  if (!hand) return;
  selectHand(state, hand.uid);
  const result = tryPlace(state, x, y);
  if (!result.ok) throw new Error(`放不下 ${type} @ ${x},${y}：${result.reason} 路${onPath(state, x, y) ? "上" : "外"}`);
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

function layProduction(state, hedgeOnPath) {
  placeFromHand(state, "hut", 6, 3);
  placeFromHand(state, "hedge", hedgeOnPath ? 5 : 4, hedgeOnPath ? 4 : 3);
  placeFromHand(state, "kiln", 5, 3);
  face(state, "kiln", 0);
  if (state.buildings.some((b) => b.type === "ore")) ensureAt(state, "ore", 5, 6);
  if (state.buildings.some((b) => b.type === "coal")) ensureAt(state, "coal", 0, 1);
  if (hedgeOnPath) {
    placeFromHand(state, "blast", 5, 5);
    face(state, "blast", 2);
  }
}

export function patient(state) {
  layProduction(state, true);
  if (state.morningMult >= 4) {
    placeFromHand(state, "tower", 6, 4);
    face(state, "tower", 0);
  }
}
patient.choose = () => "blast";
patient.label = "先囤再塔";

export function rush(state) {
  layProduction(state, true);
  if (state.hand.some((h) => h.type === "tower")) {
    placeFromHand(state, "tower", 6, 4);
    face(state, "tower", 0);
  }
}
rush.choose = () => "blast";
rush.label = "立刻上塔";

export function noDefense(state) {
  layProduction(state, false);
}
noDefense.choose = () => "blast";
noDefense.label = "不拦截来路";

export function play(act, log = false) {
  const state = createRun(1, { layout: pocket });
  if (log) console.log(`\n==== ${act.label || "run"}`);
  let guard = 0;
  while (state.phase !== "win" && state.phase !== "lose" && guard < 40) {
    guard += 1;
    if (state.phase === "place") {
      if (log) {
        console.log(
          `-- 第${state.day}日晨 ×${state.morningMult} 库存${totalStock(state, "ingot")} 血${state.coreHp} 手[${handTypes(state).join(",")}] ${state.note || ""}`,
        );
      }
      act(state);
      if (log) console.log(describe(state));
      beginWork(state);
      resolveUntilDecision(state);
      if (log) {
        console.log(
          `   夜 产出${JSON.stringify(state.producedToday)} 收集${JSON.stringify(state.collectedToday)} 波${JSON.stringify(state.wave)} 血${state.coreHp} 射击${state.towerShotsFired} → ${state.phase}`,
        );
      }
    } else if (state.phase === "choice") {
      const pick = act.choose(state);
      if (log) console.log(`   抉择 ${state.choiceOptions.join("/")} → ${pick}`);
      choose(state, pick);
    } else if (state.phase === "offer") {
      if (log) console.log(`   征集 ${state.offers.map((o) => `${o.type}:${o.score}`).join(" | ")}`);
      acceptOffers(state);
    } else break;
  }
  if (log) console.log(`END ${state.phase} ${state.ending?.reason} 日${state.day} 血${state.coreHp}`);
  return state;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/"));
if (isMain || process.argv[1]?.endsWith("balance.js")) {
  for (const act of [patient, rush, noDefense]) play(act, true);
}
