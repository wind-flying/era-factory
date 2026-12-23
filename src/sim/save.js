/**
 * 存档。把一局的状态写成 JSON，读回来时先校验结构。
 * 只在决策点存：放置、选图纸、解锁图纸。结算动画中途不存，
 * 因为那时候的状态只对正在跑的动画有意义。
 */
import { buildings, eras } from "../data/content.js";

export const SAVE_VERSION = 3;
/** 还能读回来的旧版本，读的时候顺手整理。 */
const LEGACY_VERSIONS = [1, 2];
export const SAVE_KEY = "linfang-save";
export const RESUMABLE_PHASES = ["place", "choice", "offer"];

export function isResumable(state) {
  return !!(state && RESUMABLE_PHASES.includes(state.phase));
}

function checkState(state) {
  if (!state || typeof state !== "object") return "state";
  if (!RESUMABLE_PHASES.includes(state.phase)) return "phase";
  if (!state.map || !Array.isArray(state.map.path) || state.map.path.length < 2) return "map";
  if (!state.map.core || typeof state.map.core.x !== "number" || typeof state.map.core.y !== "number") return "core";
  if (!Array.isArray(state.buildings) || !state.buildings.length) return "buildings";
  for (const b of state.buildings) {
    if (!b || typeof b.uid !== "number" || typeof b.x !== "number" || typeof b.y !== "number") return "building";
    if (!buildings[b.type]) return "type";
  }
  if (typeof state.day !== "number" || state.day < 1) return "day";
  if (typeof state.era !== "number" || !eras[state.era]) return "era";
  for (const k of ["stock", "producedToday", "collectedToday", "producedTotal", "collectedTotal"]) {
    if (!state[k] || typeof state[k] !== "object") return k;
  }
  if (!Array.isArray(state.blueprints) || !state.blueprints.every((id) => buildings[id])) return "blueprints";
  if (!Array.isArray(state.offers)) return "offers";
  if (!Array.isArray(state.choiceOptions)) return "choiceOptions";
  return null;
}

export function serialize(state, at = Date.now()) {
  return JSON.stringify({ v: SAVE_VERSION, at, state });
}

/**
 * 旧档整理。v1 的时候资源点会自己落在棋盘上，v2 起只发手牌卡。
 * 读旧档时把地上的资源点收成卡，位置不再保留，玩家重新摆一次。
 */
function floorStock(state) {
  if (!state?.stock || typeof state.stock !== "object") return;
  for (const [mat, n] of Object.entries(state.stock)) {
    const whole = Math.floor(Number(n) || 0);
    if (whole > 0) state.stock[mat] = whole;
    else delete state.stock[mat];
  }
}

function migrate(data) {
  const state = data.state;
  if (!state || typeof state !== "object") return state;
  floorStock(state);
  if (LEGACY_VERSIONS.includes(data.v)) {
    const onBoard = Array.isArray(state.buildings) ? state.buildings : [];
    for (const b of onBoard) {
      if (!buildings[b.type]?.node) continue;
      if (!Array.isArray(state.blueprints)) state.blueprints = [];
      if (!state.blueprints.includes(b.type)) state.blueprints.push(b.type);
    }
    state.buildings = onBoard.filter((b) => !buildings[b.type]?.node);
    // 四段改成一回合之后，日内进度没有意义了。
    state.tick = 0;
  }
  return state;
}

export function parseSave(raw) {
  if (!raw) return { ok: false, error: "empty" };
  let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "json" };
  }
  if (!data || typeof data !== "object") return { ok: false, error: "json" };
  if (data.v !== SAVE_VERSION && !LEGACY_VERSIONS.includes(data.v)) return { ok: false, error: "version" };
  const problem = checkState(migrate(data));
  if (problem) return { ok: false, error: problem };
  return { ok: true, state: data.state, at: Number(data.at) || 0 };
}

/** 菜单上要显示的一行摘要。 */
export function summary(state) {
  if (!state) return null;
  const era = eras[state.era];
  return {
    day: state.day,
    eraName: era ? era.name : "",
    buildingCount: state.buildings.length,
  };
}

function store() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function saveGame(state, at = Date.now()) {
  const box = store();
  if (!box || !isResumable(state)) return false;
  try {
    box.setItem(SAVE_KEY, serialize(state, at));
    return true;
  } catch {
    return false;
  }
}

export function loadGame() {
  const box = store();
  if (!box) return { ok: false, error: "storage" };
  let raw = null;
  try {
    raw = box.getItem(SAVE_KEY);
  } catch {
    return { ok: false, error: "storage" };
  }
  const result = parseSave(raw);
  if (!result.ok && result.error !== "empty") clearGame();
  return result;
}

export function clearGame() {
  const box = store();
  if (!box) return;
  try {
    box.removeItem(SAVE_KEY);
  } catch {
    /* 存不进也不该挡住游戏 */
  }
}
