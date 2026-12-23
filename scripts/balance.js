/**
 * 从正常开局起跑的对局脚本。不白送材料，每天只花当天库存里实际有的东西。
 * 落点按当前来路和建造范围现找。每天打印生命、库存、时代和胜负。
 */
import { buildings, eras, materials } from "../src/data/content.js";
import {
  beginWork,
  buildCost,
  canAfford,
  canEnterEra,
  canMove,
  canPlace,
  choose,
  chooseOffer,
  createRun,
  enterEra,
  nodeQuota,
  onPath,
  resolveUntilDecision,
  rotateSelection,
  selectBlueprint,
  selectBoard,
  stockSummary,
  tryPlace,
  zoneTiles,
} from "../src/sim/engine.js";

const SEED = 1;
const DAYS = 40;

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

const DIRS = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

function neighbors(x, y) {
  return DIRS.map((d) => ({ x: x + d.x, y: y + d.y }));
}

function countType(state, type) {
  return state.buildings.filter((b) => b.type === type).length;
}

function stockLine(state) {
  const stock = stockSummary(state);
  const bits = Object.keys(materials)
    .filter((id) => stock[id])
    .map((id) => `${materials[id].name}${stock[id]}`);
  return bits.length ? bits.join(" ") : "空";
}

function openTiles(state, type) {
  return zoneTiles(state).filter((t) => canPlace(state, type, t.x, t.y));
}

function tryBuild(state, type, tile) {
  if (!tile || !state.blueprints.includes(type)) return false;
  if (!canAfford(state, buildCost(state, type))) return false;
  selectBlueprint(state, type);
  return tryPlace(state, tile.x, tile.y).ok;
}

function faceToward(state, building, materialsWanted) {
  if (!building) return;
  selectBoard(state, building.uid);
  let best = building.facing;
  let bestScore = -1;
  for (let facing = 0; facing < 4; facing++) {
    while (building.facing !== facing) rotateSelection(state);
    const around = neighbors(building.x, building.y);
    const front = around[building.facing];
    const side = [around[(building.facing + 1) % 4], around[(building.facing + 3) % 4]];
    let score = 0;
    const frontB = state.buildings.find((b) => b.x === front.x && b.y === front.y);
    if (frontB && materialsWanted.front.includes(frontB.type)) score += 4;
    for (const tile of side) {
      const other = state.buildings.find((b) => b.x === tile.x && b.y === tile.y);
      if (other && materialsWanted.side.includes(other.type)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = facing;
    }
  }
  while (building.facing !== best) rotateSelection(state);
}

function freePlainNeighbors(state, tile) {
  return neighbors(tile.x, tile.y).filter((n) => canPlace(state, "hedge", n.x, n.y) && !onPath(state, n.x, n.y)).length;
}

function placeNodes(state, type, n) {
  if (!nodeQuota(state, type)) return 0;
  let placed = 0;
  while (countType(state, type) < n && (nodeQuota(state, type)?.left || 0) > 0) {
    const needRoom = ["clay", "copper", "tin", "coal", "iron"].includes(type);
    const tile = openTiles(state, type)
      .map((t) => ({ t, room: freePlainNeighbors(state, t), d: dist(t, state.map.core) }))
      .sort((a, b) => (needRoom ? b.room - a.room : 0) || a.d - b.d || a.t.y - b.t.y || a.t.x - b.t.x)[0]?.t;
    if (!tryBuild(state, type, tile)) break;
    placed += 1;
  }
  return placed;
}

function pathFarmTiles(state) {
  return openTiles(state, "hedge")
    .filter((t) => onPath(state, t.x, t.y))
    .sort((a, b) => dist(b, state.map.core) - dist(a, state.map.core) || a.y - b.y || a.x - b.x);
}

function placeFarms(state, n) {
  let placed = 0;
  while (countType(state, "hedge") < n) {
    const tile = pathFarmTiles(state)[0];
    if (!tryBuild(state, "hedge", tile)) break;
    placed += 1;
  }
  return placed;
}

function placeFoodBeside(state, type) {
  const nodes = state.buildings.filter((b) => b.type === type);
  if (!nodes.length) return false;
  if (nodes.some((node) => foodTiles(state).some((f) => dist(f, node) <= 2))) return true;
  const tiles = openTiles(state, "hedge").filter((t) => !onPath(state, t.x, t.y));
  const tile = tiles
    .filter((t) => nodes.some((node) => dist(node, t) === 1))
    .sort((a, b) => dist(a, state.map.core) - dist(b, state.map.core))[0];
  return tryBuild(state, "hedge", tile);
}

function foodTiles(state) {
  return state.buildings.filter((b) => b.type === "hedge");
}

function workshopTile(state, type, want) {
  const foods = foodTiles(state);
  const tiles = openTiles(state, type).filter((t) => !onPath(state, t.x, t.y));
  const scored = tiles
    .map((t) => {
      const near = neighbors(t.x, t.y);
      const nearFood = foods.some((f) => dist(f, t) === 1);
      const front = (want.front || []).some((node) =>
        near.some((n) => state.buildings.some((b) => b.type === node && b.x === n.x && b.y === n.y)),
      );
      const side = (want.side || []).some((node) =>
        near.some((n) => state.buildings.some((b) => b.type === node && b.x === n.x && b.y === n.y)),
      );
      if ((want.side || []).length && !side) return { t, score: -1 };
      if ((want.front || []).length && !front) return { t, score: -1 };
      return { t, score: (nearFood ? 8 : 0) + (front ? 6 : 0) + (side ? 4 : 0) - dist(t, state.map.core) * 0.01 };
    })
    .filter((row) => row.score >= 6)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.t || null;
}

function placeWorkshop(state, type, want) {
  if (countType(state, type) > 0) return false;
  const tile = workshopTile(state, type, want);
  if (!tryBuild(state, type, tile)) return false;
  const built = state.buildings.find((b) => b.type === type && b.x === tile.x && b.y === tile.y);
  faceToward(state, built, want);
  return true;
}

function defenseTiles(state, type) {
  return openTiles(state, type)
    .filter((t) => !onPath(state, t.x, t.y) && state.map.path.some((p) => dist(p, t) <= 2))
    .sort((a, b) => dist(a, state.map.core) - dist(b, state.map.core) || a.y - b.y || a.x - b.x);
}

function placeDefense(state, type, n) {
  let placed = 0;
  while (countType(state, type) < n) {
    const tile = defenseTiles(state, type)[0];
    if (!tryBuild(state, type, tile)) break;
    placed += 1;
  }
  return placed;
}

function gatherBasics(state) {
  placeNodes(state, "wood", 2);
  placeNodes(state, "stone", 2);
  if (state.blueprints.includes("clay")) placeNodes(state, "clay", 2);
  if (state.blueprints.includes("sand")) placeNodes(state, "sand", 1);
}

function sharedWorkshopTiles(state, a, b) {
  return openTiles(state, "furnace").filter((t) => {
    if (dist(t, a) !== 1 || dist(t, b) !== 1) return false;
    const ax = a.x - t.x;
    const ay = a.y - t.y;
    const bx = b.x - t.x;
    const by = b.y - t.y;
    return ax * bx + ay * by === 0;
  });
}

function placeBeside(state, type, anchorType) {
  if (!state.blueprints.includes(type) || countType(state, type) > 0) return false;
  const anchors = state.buildings.filter((b) => b.type === anchorType);
  const tile = openTiles(state, type)
    .filter((t) => anchors.some((a) => sharedWorkshopTiles(state, a, t).length > 0))
    .sort((a, b) => dist(a, state.map.core) - dist(b, state.map.core) || a.y - b.y || a.x - b.x)[0];
  return tryBuild(state, type, tile);
}

function metalSpotOk(state, tile) {
  if (onPath(state, tile.x, tile.y)) return false;
  const here = state.buildings.find((b) => b.x === tile.x && b.y === tile.y);
  if (here) return here.type === "copper" || here.type === "tin";
  return canPlace(state, "copper", tile.x, tile.y) || canPlace(state, "tin", tile.x, tile.y);
}

function furnaceSlots(state) {
  const slots = [];
  for (const furnace of openTiles(state, "furnace")) {
    if (onPath(state, furnace.x, furnace.y)) continue;
    const sides = neighbors(furnace.x, furnace.y).filter((n) => metalSpotOk(state, n));
    for (const copper of sides) {
      for (const tin of sides) {
        if (copper.x === tin.x && copper.y === tin.y) continue;
        if ((copper.x - furnace.x) * (tin.x - furnace.x) + (copper.y - furnace.y) * (tin.y - furnace.y) !== 0) continue;
        slots.push({ furnace, copper, tin });
      }
    }
  }
  return slots;
}

function expandOnce(state) {
  if (countType(state, "stake") >= 5) return false;
  const tile = openTiles(state, "stake")
    .filter((t) => !onPath(state, t.x, t.y))
    .sort((a, b) => dist(b, state.map.core) - dist(a, state.map.core) || a.y - b.y || a.x - b.x)[0];
  return tryBuild(state, "stake", tile);
}

function gatherMetals(state) {
  gatherBasics(state);
  if (state.blueprints.includes("copper")) placeNodes(state, "copper", 1);
  if (state.blueprints.includes("tin") && countType(state, "tin") < 1) {
    if (!placeBeside(state, "tin", "copper")) placeNodes(state, "tin", 1);
  }
  if (countType(state, "furnace") > 0 || !state.blueprints.includes("copper") || !state.blueprints.includes("tin")) return;
  for (let i = 0; i < 5 && !furnaceSlots(state).length; i++) {
    if (!expandOnce(state)) break;
  }
  const slot = furnaceSlots(state).sort((a, b) => dist(a.furnace, state.map.core) - dist(b.furnace, state.map.core))[0];
  if (!slot) return;
  const copper = state.buildings.find((b) => b.type === "copper");
  const tin = state.buildings.find((b) => b.type === "tin");
  const copperThere = copper && copper.x === slot.copper.x && copper.y === slot.copper.y;
  const tinThere = tin && tin.x === slot.tin.x && tin.y === slot.tin.y;
  if (copper && !copperThere && tin && tin.x === slot.copper.x && tin.y === slot.copper.y) {
    moveNode(state, tin, slot.tin.x, slot.tin.y);
  }
  if (copper && !copperThere) moveNode(state, copper, slot.copper.x, slot.copper.y);
  else if (!copper) tryBuild(state, "copper", slot.copper);
  const tinNow = state.buildings.find((b) => b.type === "tin");
  if (tinNow && !tinThere) moveNode(state, tinNow, slot.tin.x, slot.tin.y);
  else if (!tinNow) tryBuild(state, "tin", slot.tin);
}

function feedFurnace(state) {
  const furnace = state.buildings.find((b) => b.type === "furnace");
  if (!furnace || foodTiles(state).some((f) => dist(f, furnace) === 1)) return;
  let tile = openTiles(state, "hedge").find((t) => dist(t, furnace) === 1);
  if (!tile) {
    expandOnce(state);
    tile = openTiles(state, "hedge").find((t) => dist(t, furnace) === 1);
  }
  tryBuild(state, "hedge", tile);
}

function growSteam(state) {
  if (state.era < 1) return;
  if (state.blueprints.includes("coal")) placeNodes(state, "coal", 1);
  if (state.blueprints.includes("iron")) placeNodes(state, "iron", 1);
  if (state.blueprints.includes("coal")) placeFoodBeside(state, "coal");
  if (state.blueprints.includes("boiler")) placeWorkshop(state, "boiler", { front: ["coal"], side: [] });
}

function moveNode(state, building, x, y) {
  if (!building || !canMove(state, building)) return false;
  selectBoard(state, building.uid);
  return tryPlace(state, x, y).ok;
}

function preferOffer(state, wanted, avoid = []) {
  if (state.phase !== "offer") return;
  const usable = state.offers.filter((offer) => !avoid.includes(offer.type));
  const pool = usable.length ? usable : state.offers;
  const pick = wanted.find((type) => pool.some((o) => o.type === type)) || pool[0].type;
  chooseOffer(state, pick);
}

function preferChoice(state, wanted) {
  if (state.phase !== "choice") return;
  const pick = wanted.find((type) => state.choiceOptions.includes(type)) || state.choiceOptions[0];
  choose(state, pick);
}

function settle(state, wanted) {
  let guard = 0;
  while (!["place", "win", "lose"].includes(state.phase) && guard < 8) {
    guard += 1;
    if (state.phase === "offer") preferOffer(state, wanted, state.avoidOffers || []);
    else if (state.phase === "choice") preferChoice(state, wanted);
    else break;
  }
}

function enterSteamIfReady(state) {
  if (!canEnterEra(state)) return false;
  enterEra(state);
  if (state.phase === "choice") preferChoice(state, ["boiler", "coke", "barn", "join", "engine"]);
  return state.era >= 1;
}

export function noDefense(state) {
  gatherBasics(state);
}
noDefense.label = "不设防";
noDefense.wanted = ["hedge", "stake"];
noDefense.enterSteam = false;

export function farmsFour(state) {
  gatherBasics(state);
  placeFarms(state, 4);
}
farmsFour.label = "只铺 4 块农田";
farmsFour.wanted = ["hedge", "stake"];
farmsFour.enterSteam = false;

export function farmsMany(state) {
  gatherBasics(state);
  placeFarms(state, 99);
}
farmsMany.label = "尽量多铺农田";
farmsMany.wanted = ["hedge", "stake"];
farmsMany.enterSteam = false;

function buildBronzeLine(state) {
  gatherMetals(state);
  placeFarms(state, 4);
  if (state.blueprints.includes("clay")) placeFoodBeside(state, "clay");
  placeWorkshop(state, "kiln", { front: ["clay"], side: [] });
  gatherMetals(state);
  placeWorkshop(state, "furnace", { front: ["copper"], side: ["tin"] });
  feedFurnace(state);
  growSteam(state);
}

export function catapults(state) {
  gatherBasics(state);
  placeFarms(state, 4);
  if (state.blueprints.includes("watch")) placeDefense(state, "watch", 6);
  buildBronzeLine(state);
  if (state.blueprints.includes("watch")) placeDefense(state, "watch", 6);
}
catapults.label = "投石台";
catapults.wanted = ["watch", "furnace", "kiln", "hedge", "stake"];
catapults.avoid = ["tower"];
catapults.enterSteam = true;

export function watchtowers(state) {
  buildBronzeLine(state);
  if (state.blueprints.includes("tower")) placeDefense(state, "tower", 3);
}
watchtowers.label = "哨塔";
watchtowers.wanted = ["tower", "furnace", "kiln", "hedge", "stake"];
watchtowers.avoid = ["watch"];
// 青铜一出来就进蒸汽，第 6 天波次变多，两座哨塔挡不住。三座哨塔站住后再进。
watchtowers.enterSteam = (state) => countType(state, "tower") >= 3;

export function play(act, { log = false, days = DAYS } = {}) {
  const state = createRun(SEED);
  state.avoidOffers = act.avoid || [];
  if (log) console.log(`\n==== ${act.label || "run"}`);
  const daysLog = [];
  let enteredSteamOn = null;
  for (let i = 0; i < days && state.phase !== "win" && state.phase !== "lose"; i++) {
    if (state.phase === "place") {
      const wantSteam = typeof act.enterSteam === "function" ? act.enterSteam(state) : act.enterSteam;
      if (wantSteam && enterSteamIfReady(state) && enteredSteamOn == null) enteredSteamOn = state.day;
      act(state);
    }
    const day = state.day;
    const eraName = eras[state.era]?.name || String(state.era);
    beginWork(state);
    resolveUntilDecision(state);
    settle(state, act.wanted || []);
    if (state.era >= 1 && enteredSteamOn == null) enteredSteamOn = state.day;
    const row = {
      day,
      hp: state.coreHp,
      stock: stockLine(state),
      phase: state.phase,
      era: state.era,
      eraName,
      farms: countType(state, "hedge"),
      watches: countType(state, "watch"),
      towers: countType(state, "tower"),
    };
    daysLog.push(row);
    if (log) {
      const mark = row.phase === "lose" ? "失败" : row.phase === "win" ? "胜利" : "继续";
      console.log(
        `第${day}天 ${eraName} 血${row.hp} 库存 ${row.stock} 农田${row.farms} 投石台${row.watches} 哨塔${row.towers} ${mark}`,
      );
    }
  }
  const lostOn = state.phase === "lose" ? daysLog.find((r) => r.phase === "lose")?.day ?? state.day : null;
  const survivedPast = state.phase !== "lose" ? daysLog.at(-1)?.day ?? state.day : null;
  if (log) {
    console.log(
      "布局",
      state.buildings
        .filter((b) => !buildings[b.type].fixed)
        .map((b) => `${buildings[b.type].name}@${b.x},${b.y}`)
        .join(" ") || "无",
    );
    if (enteredSteamOn) console.log(`进入蒸汽时代 第${enteredSteamOn}天`);
    else console.log("未进入蒸汽时代");
    if (state.phase === "lose") console.log(`结果 失败 第${lostOn}天 血${state.coreHp}`);
    else if (state.phase === "win") console.log(`结果 胜利 第${state.day}天 血${state.coreHp}`);
    else console.log(`结果 撑过第${survivedPast}天 血${state.coreHp} 未分胜负`);
  }
  return { state, daysLog, lostOn, survivedPast, enteredSteamOn };
}

function failText(run) {
  return run.lostOn ? `第${run.lostOn}天失败` : `撑过第${run.survivedPast}天`;
}

if (process.argv[1]?.endsWith("balance.js")) {
  const acts = [noDefense, farmsFour, farmsMany, catapults, watchtowers];
  const runs = acts.map((act) => play(act, { log: true }));
  console.log("\n==== 验收");
  for (let i = 0; i < acts.length; i++) {
    const steam = runs[i].enteredSteamOn ? `，第${runs[i].enteredSteamOn}天进入蒸汽时代` : "";
    const hp = runs[i].lostOn ? "" : `，生命${runs[i].state.coreHp}`;
    const mix = `，农田${countType(runs[i].state, "hedge")} 投石台${countType(runs[i].state, "watch")} 哨塔${countType(runs[i].state, "tower")}`;
    console.log(`${acts[i].label}：${failText(runs[i])}${hp}${steam}${mix}`);
  }
}
