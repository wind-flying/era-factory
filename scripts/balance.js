import { buildings } from "../src/data/content.js";
import {
  acceptOffers,
  beginWork,
  buildingAt,
  choose,
  createRun,
  describe,
  handTypes,
  resolveUntilDecision,
  rotateSelection,
  selectHand,
  totalStock,
  tryPlace,
} from "../src/sim/engine.js";

function placeFromHand(state, type, x, y) {
  const hand = state.hand.find((h) => h.type === type);
  if (!hand) return false;
  selectHand(state, hand.uid);
  const result = tryPlace(state, x, y);
  if (!result.ok) throw new Error(`放不下 ${type} @ ${x},${y}`);
  return true;
}

function placeIf(state, type, x, y) {
  if (state.buildings.some((b) => b.type === type && b.x === x && b.y === y)) return;
  placeFromHand(state, type, x, y);
}

function moveType(state, type, x, y) {
  const b = state.buildings.find((item) => item.type === type);
  if (!b || (b.x === x && b.y === y)) return;
  state.sel = { kind: "board", uid: b.uid };
  const result = tryPlace(state, x, y);
  if (!result.ok) throw new Error(`挪不动 ${type} → ${x},${y}，上面是 ${buildingAt(state, x, y)?.type}`);
}

function face(state, type, dir) {
  const b = state.buildings.find((item) => item.type === type && item.x !== undefined);
  if (!b || !buildings[b.type].facing) return;
  state.sel = { kind: "board", uid: b.uid };
  let guard = 0;
  while (b.facing !== dir && guard < 4) {
    rotateSelection(state);
    guard += 1;
  }
}

function tower(state, x, y, minMult) {
  if (state.buildings.some((b) => b.type === "tower")) return;
  if (state.morningMult < minMult) return;
  if (!state.hand.some((h) => h.type === "tower")) return;
  placeFromHand(state, "tower", x, y);
  face(state, "tower", facingToward(state, x, y));
}

function facingToward(state, x, y) {
  let best = 0;
  let score = -1;
  for (let f = 0; f < 4; f++) {
    const b = buildingAt(state, x + [0, 1, 0, -1][f], y + [-1, 0, 1, 0][f]);
    const n = b?.buffer?.ingot || 0;
    if (n > score) {
      score = n;
      best = f;
    }
  }
  return best;
}

export function play(mapId, act, log = false) {
  const state = createRun(1, { mapId });
  if (log) console.log(`\n==== ${act.label || mapId}`);
  let guard = 0;
  while (state.phase !== "win" && state.phase !== "lose" && guard < 40) {
    guard += 1;
    if (state.phase === "place") {
      if (log) {
        console.log(
          `-- 第${state.day}日晨 ×${state.morningMult} 锭${totalStock(state, "ingot")} 血${state.coreHp} 手[${handTypes(state).join(",")}] ${state.note || ""}`,
        );
      }
      act(state);
      if (log) console.log(describe(state));
      beginWork(state);
      resolveUntilDecision(state);
      if (log) {
        console.log(
          `   夜 产出${JSON.stringify(state.producedToday)} 波${JSON.stringify(state.wave)} 血${state.coreHp} 射击${state.towerShotsFired} → ${state.phase}`,
        );
      }
    } else if (state.phase === "choice") {
      const pick = act.choose(state);
      if (log) console.log(`   抉择 ${state.choiceOptions.join("/")} → ${pick}`);
      choose(state, pick);
    } else if (state.phase === "offer") {
      if (log) console.log(`   征集 ${state.offers.map((o) => `${o.type}:${o.score} ${o.reason}`).join(" | ")}`);
      acceptOffers(state);
    } else break;
  }
  if (log) {
    console.log(`END ${state.phase} ${state.ending?.reason} 日${state.day} 血${state.coreHp} 总锭${state.producedTotal.ingot || 0}`);
  }
  return state;
}

export function orePatient(state) {
  if (state.day === 1) {
    placeFromHand(state, "site", 1, 3);
    placeFromHand(state, "site", 1, 5);
    placeFromHand(state, "hedge", 2, 4);
  }
  placeIf(state, "kiln", 2, 3);
  face(state, "kiln", 3);
  placeIf(state, "blast", 2, 5);
  face(state, "blast", 3);
  tower(state, 3, 5, 3);
}
orePatient.choose = () => "blast";

export function oreRush(state) {
  if (state.day === 1) {
    placeFromHand(state, "site", 1, 3);
    placeFromHand(state, "site", 1, 5);
    placeFromHand(state, "hedge", 2, 4);
  }
  placeIf(state, "kiln", 2, 3);
  face(state, "kiln", 3);
  placeIf(state, "blast", 2, 5);
  face(state, "blast", 3);
  tower(state, 3, 3, 0);
}
oreRush.choose = () => "blast";

export function groveCoke(state) {
  if (state.day === 1) {
    placeFromHand(state, "site", 1, 2);
    placeFromHand(state, "site", 2, 0);
    placeFromHand(state, "hedge", 2, 3);
  }
  placeIf(state, "kiln", 2, 2);
  face(state, "kiln", 3);
  placeIf(state, "coke", 2, 1);
  face(state, "coke", 0);
  tower(state, 3, 2, 3);
}
groveCoke.choose = () => "coke";

export function fieldBarn(state) {
  if (state.day === 1) {
    placeFromHand(state, "site", 1, 4);
    placeFromHand(state, "hedge", 2, 5);
  }
  placeIf(state, "kiln", 2, 4);
  face(state, "kiln", 3);
  placeIf(state, "barn", 3, 4);
  tower(state, 2, 3, 3);
}
fieldBarn.choose = () => "barn";

export function fieldBlast(state) {
  if (state.day === 1) {
    placeFromHand(state, "site", 1, 4);
    placeFromHand(state, "hedge", 2, 5);
  }
  if (state.hand.some((h) => h.type === "blast")) {
    moveType(state, "kiln", 5, 4);
    placeFromHand(state, "blast", 2, 4);
    face(state, "blast", 3);
  } else {
    placeIf(state, "kiln", 2, 4);
    face(state, "kiln", 3);
  }
  tower(state, 2, 3, 3);
}
fieldBlast.choose = () => "blast";

export function noDefense(state) {
  if (state.day === 1) {
    placeFromHand(state, "site", 1, 3);
    placeFromHand(state, "site", 1, 5);
    placeFromHand(state, "hedge", 2, 4);
  }
  placeIf(state, "kiln", 2, 3);
  face(state, "kiln", 3);
  placeIf(state, "blast", 2, 5);
  face(state, "blast", 3);
}
noDefense.choose = () => "blast";

const cases = [
  ["ore", "矿图-先囤再塔", orePatient],
  ["ore", "矿图-立刻上塔", oreRush],
  ["grove", "林图-炭窑", groveCoke],
  ["field", "田图-谷廪", fieldBarn],
  ["field", "田图-高炉", fieldBlast],
  ["ore", "矿图-只产不防", noDefense],
];

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/"));
if (isMain || process.argv[1]?.endsWith("balance.js")) {
  for (const [mapId, label, act] of cases) {
    act.label = label;
    play(mapId, act, true);
  }
}
