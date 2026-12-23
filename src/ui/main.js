import { buildingBrief, buildings, costText, eras, materials, placeFailText, run, strings } from "../data/content.js";
import {
  DIRS,
  adjacencyLinks,
  anchorQuota,
  beginWork,
  buildCost,
  buildingAt,
  canEnterEra,
  canMove,
  canPlace,
  canUndo,
  canUndoUpgrade,
  canUpgrade,
  choose,
  chooseOffer,
  clearSelection,
  createRun,
  enterEra,
  facingFor,
  inBuildZone,
  kilnShortage,
  mapBounds,
  nodeQuota,
  onPath,
  steamMissing,
  resolveUntilDecision,
  anchorLockReason,
  rotateSelection,
  sanitizeRun,
  selectBoard,
  selectBlueprint,
  selectedType,
  step,
  stockSummary,
  supplyLink,
  tryPlace,
  undoPlacement,
  undoUpgrade,
  upgradeBuilding,
  upgradeCost,
} from "../sim/engine.js";
import { clearGame, isResumable, loadGame, saveGame } from "../sim/save.js";
import { bookHtml } from "./book.js";
import { dayLine, popText, raidBanner, tierOf } from "./cinema.js";
import { guideFor, terrainHint } from "./guide.js";
import { glyph } from "./glyphs.js";
import { menuHtml } from "./menu.js";
import { readSettings, writeSettings } from "./settings.js";
import { play, setSoundEnabled, unlockAudio } from "./sound.js";

const DNAME = ["n", "e", "s", "w"];
const STOCK_ORDER = Object.keys(materials);

const app = document.querySelector("#app");
const params = new URLSearchParams(location.search);

const settings = readSettings();
let screen = "menu";
let resumeInfo = null;
// 读档整理过的提示，显示一次就清掉。
let keepNote = "";
let menuNote = "";
let state = null;
let hover = null;
// 鼠标真的在棋盘上动过，才画手里那张卡的预览。
// 开局菜单一关，指针恰好压在棋盘上也会触发一次 mouseover，
// 那时不该凭空冒出一棵树。
let pointerMoved = false;
let cardPreview = null;
let view = { x: 0, y: 0, scale: 1 };
let drag = null;
let dragged = false;
let fast = settings.fast;
let timer = 0;
let invalidTimer = 0;
let invalidUntil = 0;
let failText = "";
let choicePick = null;
let floats = [];
let shots = [];
let shaking = false;
// 过回合的表现：逐座跳数字、当日结算短条、来袭横幅。
let popTimer = 0;
let raidUntil = 0;
let stats = null;
let dayline = null;
let daylineBorn = 0;
let daylineUntil = 0;
let raidBorn = 0;
// 数字还在飘的时候先别清场，否则刚跳出来就被下一帧抹掉
let fxUntil = 0;
let bookOn = false;
/** 两侧栏的时代筛选：null 跟当前时代，或 "all"，或具体时代序号。 */
let railFilter = { build: null, node: null };
let pulses = new Map();

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function resetView() {
  stop();
  hover = null;
  pointerMoved = false;
  cardPreview = null;
  view = { x: 0, y: 0, scale: 1 };
  drag = null;
  dragged = false;
  invalidUntil = 0;
  failText = "";
  choicePick = null;
  floats = [];
  shots = [];
  shaking = false;
  raidUntil = 0;
  stats = null;
  dayline = null;
  daylineBorn = 0;
  daylineUntil = 0;
  raidBorn = 0;
  fxUntil = 0;
  bookOn = false;
  railFilter = { build: null, node: null };
  pulses = new Map();
  clearTimeout(popTimer);
}

function boot(seed) {
  resetView();
  screen = "game";
  state = createRun(seed);
  render();
  persist();
}

function refreshResume() {
  const result = loadGame();
  if (result.ok) {
    const dropped = sanitizeRun(result.state);
    if (dropped) {
      menuNote = `上一局有 ${dropped} 座扩建点站在建造范围外，已经收回手牌。`;
    }
  }
  resumeInfo = result.ok ? result : null;
  if (!result.ok && result.error !== "empty" && result.error !== "storage") {
    menuNote = "上一局的存档读不回来，已经清掉了，只能重开。";
  }
  return resumeInfo;
}

function showMenu(note = "") {
  resetView();
  screen = "menu";
  menuNote = note;
  refreshResume();
  renderMenu();
}

function renderMenu() {
  app.innerHTML = menuHtml({ resume: resumeInfo, settings, note: menuNote });
}

function persist() {
  if (!state || screen !== "game") return;
  if (state.phase === "win" || state.phase === "lose") {
    clearGame();
    return;
  }
  // 动画中途不覆盖上一个决策点，刷新后回到能改布局的那一步
  if (!isResumable(state)) return;
  saveGame(state);
}

function stop() {
  clearTimeout(timer);
  timer = 0;
  clearTimeout(popTimer);
}

function narrow() {
  return window.innerWidth < 720;
}

let fitted = { gap: 3, tile: 48 };
let fitting = false;

function metrics() {
  return fitted;
}

function measureBoard() {
  const stage = app.querySelector(".stage");
  const gap = narrow() ? 2 : 3;
  const frame = 16;
  const availW = Math.max(180, Math.min(stage?.clientWidth || window.innerWidth, window.innerWidth) - frame);
  const availH = Math.max(140, (stage?.clientHeight || 280) - frame);
  const bounds = mapBounds(state);
  const w = bounds.w;
  const h = bounds.h;
  const fit = Math.floor(Math.min((availW - gap * (w - 1)) / w, (availH - gap * (h - 1)) / h));
  const tile = Math.max(narrow() ? 52 : 18, fit);
  return { gap, tile };
}

function selectedBuilding() {
  if (state.sel?.kind !== "board" && state.sel?.kind !== "locked") return null;
  return state.buildings.find((b) => b.uid === state.sel.uid) || null;
}

function validHere(x, y) {
  if (state.phase !== "place" || !state.sel || state.sel.kind === "locked") return false;
  const type = selectedType(state);
  if (!type) return false;
  if (state.sel.kind === "board") {
    const b = selectedBuilding();
    if (!b || (b.x === x && b.y === y)) return false;
    return canMove(state, b) && canPlace(state, type, x, y, b.uid);
  }
  return canPlace(state, type, x, y);
}

function anchorOf(type) {
  if (state.sel?.kind === "board") {
    const b = selectedBuilding();
    return b ? { x: b.x, y: b.y } : null;
  }
  if (state.sel?.kind === "blueprint" && hover && canPlace(state, type, hover.x, hover.y)) return { x: hover.x, y: hover.y };
  return null;
}

function rangeMark(x, y) {
  if (state.phase !== "place" || !state.sel || state.sel.kind === "locked") return "";
  const type = selectedType(state);
  const def = type && buildings[type];
  if (!def) return "";
  const origin = anchorOf(type);
  if (!origin) return "";
  const d = Math.abs(x - origin.x) + Math.abs(y - origin.y);
  if (def.anchor && d > 0 && d <= def.anchor.expand) return "preview-zone";
  if (def.relay && d > 0 && d <= def.relay.radius) return "in-relay";
  if (def.military && d > 0 && d <= def.military.range) return "in-tower";
  return "";
}

function effectCells(type) {
  const def = buildings[type];
  const cells = new Map();
  const mark = (x, y, kind) => {
    const id = `${x},${y}`;
    if (!cells.has(id) || kind === "self") cells.set(id, { x, y, kind });
  };
  mark(0, 0, "self");
  if (def.facing) mark(0, -1, "front");
  if (def.buff || def.pairBuff || def.drive || def.boiler || def.recipe?.besideBonus) {
    for (const [dx, dy] of DIRS) mark(dx, dy, "buff");
  }
  const radius = def.anchor?.expand || def.relay?.radius || def.military?.range || 0;
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const d = Math.abs(x) + Math.abs(y);
      if (d > 0 && d <= radius) mark(x, y, "range");
    }
  }
  return [...cells.values()];
}

function cardPreviewHtml() {
  if (!cardPreview || !buildings[cardPreview]) return "";
  const cells = effectCells(cardPreview);
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const tiles = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cell = cells.find((c) => c.x === x && c.y === y);
      const kind = cell ? cell.kind : "empty";
      const face = kind === "self" && buildings[cardPreview].facing ? `<i class="port n"></i><i class="arrow n"></i>` : "";
      tiles.push(`<i class="shape ${kind}">${kind === "self" ? glyph(cardPreview) : ""}${face}</i>`);
    }
  }
  return `<div class="card-preview" data-preview="${cardPreview}" style="--cols:${maxX - minX + 1}">
    <div class="card-look">${glyph(cardPreview)}<span>${buildings[cardPreview].name}</span></div>
    <div class="shape-grid">${tiles.join("")}</div>
  </div>`;
}

function aimAt() {
  if (state.phase !== "place" || !state.sel || state.sel.kind === "locked") return null;
  const type = selectedType(state);
  if (!type || !buildings[type].facing) return null;
  if (state.sel.kind === "board") {
    const b = selectedBuilding();
    if (!b) return null;
    return { x: b.x + DIRS[b.facing][0], y: b.y + DIRS[b.facing][1], facing: b.facing, link: supplyLink(state, b) };
  }
  if (hover && canPlace(state, type, hover.x, hover.y)) {
    const facing = facingFor(state, type, hover.x, hover.y);
    return { x: hover.x + DIRS[facing][0], y: hover.y + DIRS[facing][1], facing };
  }
  return null;
}

function pathIndex(x, y) {
  return state.map.path.findIndex((p) => p.x === x && p.y === y);
}

function stepDir(dx, dy) {
  if (dy < 0) return "n";
  if (dx > 0) return "e";
  if (dy > 0) return "s";
  return "w";
}

function stockHtml(b) {
  const rows = Object.entries(b.buffer)
    .filter(([, n]) => n > 0)
    .sort((a, c) => STOCK_ORDER.indexOf(a[0]) - STOCK_ORDER.indexOf(c[0]))
    .slice(0, narrow() ? 2 : 3);
  if (!rows.length) return "";
  const lines = rows.map(([m, n]) => `<span class="${m}">${esc(strings.marks.stock)}${esc(materials[m].name)} ${n}</span>`);
  return `<span class="stocks">${lines.join("")}</span>`;
}

function moveMark(b) {
  if (!b || buildings[b.type].fixed || state.phase !== "place") return "";
  // 扩建点范围里有建筑就定住了，哪怕本回合刚放下也标已锁定
  if (buildings[b.type].anchor && !canMove(state, b)) return strings.marks.locked;
  if (!b.committed || b.adjusted || b.upgradedToday) return strings.marks.adjustable;
  if (canMove(state, b)) return strings.marks.movable;
  return strings.marks.locked;
}

function flags(b) {
  if (!b || buildings[b.type].fixed) return "";
  const bits = [];
  const mark = moveMark(b);
  if (mark === strings.marks.locked) bits.push(`<span class="flag lock">${esc(mark)}</span>`);
  else if (mark) bits.push(`<span class="flag move">${esc(mark)}</span>`);
  const lack = state.phase === "place" ? kilnShortage(state, b) : null;
  if (steamMissing(state, b)) bits.push(`<span class="flag dry">${esc(strings.marks.steam)}</span>`);
  else if (lack) bits.push(`<span class="flag dry">${esc(strings.marks.missing)}${esc(materials[lack].name)}</span>`);
  else {
    const link = buildings[b.type].facing ? supplyLink(state, b) : null;
    if (link && !link.connected) bits.push(`<span class="flag dry">${esc(strings.marks.dry)}</span>`);
  }
  if (b.level) bits.push(`<span class="flag lv">已升级</span>`);
  return bits.join("");
}

function tileHtml(x, y, aim) {
  const b = buildingAt(state, x, y);
  const path = onPath(state, x, y);
  const core = b && buildings[b.type].fixed;
  const classes = ["tile", core ? "core" : path ? "path" : "plain"];
  if (!inBuildZone(state, x, y) && !core && !path) {
    return `<div class="tile hidden" data-x="${x}" data-y="${y}" aria-hidden="true"></div>`;
  }
  classes.push("zone");
  const pulseBorn = b ? pulses.get(b.uid) : undefined;
  const pulseAge = pulseBorn == null ? Infinity : performance.now() - pulseBorn;
  if (pulseAge >= 0 && pulseAge < 380) classes.push("pop");
  if (state.phase === "place" && b && !buildings[b.type].fixed) {
    const mark = moveMark(b);
    if (mark === strings.marks.locked) classes.push("locked");
    else if (mark) classes.push("loose");
  }
  if (hover && hover.x === x && hover.y === y && state.phase === "place") classes.push("hot");
  if (b && state.sel && state.sel.uid === b.uid && (state.sel.kind === "board" || state.sel.kind === "locked")) classes.push("on");
  const mark = rangeMark(x, y);
  if (mark) classes.push(mark);
  if (aim && aim.x === x && aim.y === y) classes.push(aim.link && !aim.link.connected ? "aim-bad" : "aim");
  const selected = selectedBuilding();
  if (selected && adjacencyLinks(state, selected).some((l) => l.from === b?.uid)) classes.push("linked");
  const idx = pathIndex(x, y);
  const bits = [];
  if (b) bits.push(`<div class="glyph">${glyph(b.type)}</div>`);
  else if (hover && hover.x === x && hover.y === y && validHere(x, y)) {
    const type = selectedType(state);
    const face = buildings[type].facing ? (state.sel.kind === "board" ? selectedBuilding()?.facing : facingFor(state, type, x, y)) : null;
    bits.push(`<div class="ghost">${glyph(type)}${face != null ? `<i class="port ${DNAME[face]}"></i><i class="arrow ${DNAME[face]}"></i>` : ""}</div>`);
  }
  if (b) bits.push(`<span class="bname">${esc(buildings[b.type].name)}</span>`);
  if (b && buildings[b.type].facing) {
    bits.push(`<i class="port ${DNAME[b.facing]}"></i>`);
    bits.push(`<i class="arrow ${DNAME[b.facing]}"></i>`);
  }
  if (b) bits.push(stockHtml(b));
  if (b) bits.push(flags(b));
  if (core && (state.day > run.openingSafeDays || state.coreHp < run.coreHp)) {
    const low = state.coreHp > 0 && state.coreHp <= Math.ceil(run.coreHp / 3);
    bits.push(`<span class="hp${low ? " low" : ""}">生命${state.coreHp}</span>`);
  }
  if (b && buildings[b.type].military && state.phase === "combat") {
    bits.push(`<span class="shots">${b.disarmed ? "没弹药" : `射击${b.shotsLeft}`}</span>`);
  }
  if (!b && idx >= 0 && idx < state.map.path.length - 1) {
    const n = state.map.path[idx + 1];
    bits.push(`<i class="chev ${stepDir(n.x - x, n.y - y)}"></i>`);
  }
  if (idx === 0) bits.push(`<span class="entry">来</span>`);
  for (const e of state.enemies) {
    if (!e.alive || e.x !== x || e.y !== y) continue;
    bits.push(`<span class="enemy">${esc(e.name || run.enemyName)} ${e.hp}</span>`);
  }
  const label = b ? buildings[b.type].name : path ? "来路" : inBuildZone(state, x, y) ? "空地" : "建造范围外";
  const delay = classes.includes("pop") ? ` style="--pdelay:-${Math.round(pulseAge)}ms"` : "";
  return `<div class="${classes.join(" ")}"${delay} data-x="${x}" data-y="${y}" aria-label="${esc(label)}">${bits.join("")}</div>`;
}

function overlay(tile, gap) {
  const stepPx = tile + gap;
  const origin = mapBounds(state);
  const beams = shots
    .map((s) => {
      const x1 = (s.x - origin.minX) * stepPx + tile / 2;
      const y1 = (s.y - origin.minY) * stepPx + tile / 2;
      const x2 = (s.tx - origin.minX) * stepPx + tile / 2;
      const y2 = (s.ty - origin.minY) * stepPx + tile / 2;
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      return `<i class="beam" style="left:${x1}px;top:${y1}px;width:${len}px;transform:rotate(${ang}deg)"></i>`;
    })
    .join("");
  const risen = floats
    .map((f) => {
      const left = (f.x - origin.minX) * stepPx + tile / 2;
      const pop = f.kind.startsWith("pop");
      // 数字压在格子上方一点，跟着格子大小走，缩放后也不至于糊成一团
      const top = (f.y - origin.minY) * stepPx + (pop ? tile * 0.1 : 8);
      const size = pop ? `;font-size:${Math.max(16, Math.round(tile * 0.56))}px` : "";
      const age = Math.max(0, Math.round(performance.now() - f.born));
      return `<span class="float ${f.kind}" style="left:${left}px;top:${top}px${size};animation-delay:-${age}ms">${esc(f.text)}</span>`;
    })
    .join("");
  if (!beams && !risen) return "";
  return `<div class="fx">${beams}${risen}</div>`;
}

function statusHtml() {
  return [`第${state.day}天`, eras[state.era].name, `<b>今天 ${state.morningMult} 倍</b>`].join('<i class="dot">·</i>');
}

/**
 * 库存单独一条：高度固定、横向滚动。
 * 材料会一路涨到十几种，塞进顶栏会把下面全都顶得上下乱跳。
 */
function stockBarHtml() {
  const stock = stockSummary(state);
  const keys = STOCK_ORDER.filter((m) => stock[m]);
  const key = eras[state.era].keyMaterial;
  const chips = keys
    .map((m) => `<span class="mat t-${tierOf(m)}${m === key ? " key" : ""}"><i>${esc(materials[m].name)}</i><b>${stock[m]}</b>${m === key ? `<em>${esc(strings.keyMark)}</em>` : ""}</span>`)
    .join("");
  return `<div class="stockbar" aria-label="${esc(strings.stock)}">${
    chips || `<span class="mat empty">${esc(strings.stock)} 空</span>`
  }</div>`;
}

function chip(type, mods = "") {
  const def = buildings[type];
  const on = state.sel?.kind === "blueprint" && state.sel.type === type;
  const quota = anchorQuota(state, type) || nodeQuota(state, type);
  const cost = costText(buildCost(state, type));
  const full = !!quota && quota.left != null && quota.left <= 0;
  const note = quota && quota.left != null
    ? full
      ? "已经放满"
      : `还能放${quota.left}座`
    : cost === "不用花库存"
      ? "不用花"
      : quota
        ? `${cost} · 已${quota.used}座`
        : cost;
  const cls = `chip${def.node ? " node" : ""}${on ? " on" : ""}${full ? " full" : ""}${mods ? ` ${mods}` : ""}`;
  return `<button type="button" class="${cls}" data-blue="${esc(type)}"${full ? " disabled" : ""}>${glyph(type)}<span>${esc(def.name)}</span><em>${esc(note)}</em></button>`;
}

/**
 * 两侧栏：左边能造的，右边能采的。
 * 手牌会一路涨到十几种，全堆在底部一排既挤又难找，按时代分栏就能一直看得清。
 */
function railHtml(kind) {
  const all = state.blueprints.filter((type) => (kind === "node" ? !!buildings[type].node : !buildings[type].node));
  const active = railFilter[kind] ?? state.era;
  const eraList = [...new Set(all.map((type) => buildings[type].era || 0))].sort((a, b) => a - b);
  const tabs = [`<button type="button" class="etab${active === "all" ? " on" : ""}" data-rail="${kind}" data-era="all">全部</button>`]
    .concat(
      eraList.map(
        (i) =>
          `<button type="button" class="etab${active === i ? " on" : ""}" data-rail="${kind}" data-era="${i}">${esc(eras[i].name.replace(/时代$/, ""))}</button>`,
      ),
    )
    .join("");
  const list = all.filter((type) => active === "all" || (buildings[type].era || 0) === active);
  const cards = list.length
    ? list.map((type) => chip(type, "inrail")).join("")
    : `<p class="railnote">${esc(strings.railEmpty)}</p>`;
  return `<aside class="rail ${kind}" aria-label="${esc(kind === "node" ? strings.railNodes : strings.railBuild)}">
    <p class="railtitle">${esc(kind === "node" ? strings.railNodes : strings.railBuild)}</p>
    <div class="etabs">${tabs}</div>
    <div class="railcards">${cards}</div>
  </aside>`;
}

function canRotate() {
  const b = state.sel?.kind === "board" ? selectedBuilding() : null;
  return !!(b && buildings[b.type].facing);
}

function card(id, reason, pickable) {
  const on = choicePick === id;
  const body = `<span class="cardglyph">${glyph(id)}</span><span class="cardbody"><strong>${esc(buildings[id].name)}</strong><p>${esc(buildingBrief(id))}</p></span>`;
  if (!pickable) return `<article class="card">${body}</article>`;
  return `<button type="button" class="card${on ? " on" : ""}" data-pick="${esc(id)}">${body}</button>`;
}

function dockHtml() {
  if (state.phase === "choice") {
    const cards = state.choiceOptions.map((id) => card(id, "", true)).join("");
    const name = choicePick ? buildings[choicePick].name : "";
    return `<div class="pick"><div class="cards">${cards}</div><div class="actions"><button type="button" class="act" data-act="choose"${choicePick ? "" : " disabled"}>解锁${esc(name)}</button></div></div>`;
  }
  if (state.phase === "offer") {
    const cards = state.offers.map((o) => card(o.type, o.reason, true)).join("");
    const name = choicePick ? buildings[choicePick].name : "";
    return `<div class="pick"><div class="cards offers">${cards}</div><div class="actions"><button type="button" class="act" data-act="unlock"${choicePick ? "" : " disabled"}>解锁${esc(name)}</button></div></div>`;
  }
  if (state.phase === "win" || state.phase === "lose") {
    return `<div class="actions end"><button type="button" class="act" data-act="again">${esc(strings.again)}</button><button type="button" class="act quiet" data-act="menu">回主菜单</button></div>`;
  }
  if (state.phase === "work" || state.phase === "combat") {
    return `<div class="actions"><button type="button" class="act quiet${fast ? " on" : ""}" data-act="fast">${esc(fast ? strings.slow : strings.speed)}</button><button type="button" class="act" data-act="skip">${esc(strings.skip)}</button></div>`;
  }
  const selected = state.sel?.kind === "board" ? selectedBuilding() : null;
  const undo = canUndo(state, selected);
  const up = selected && canUpgrade(state, selected);
  const undoUp = selected && canUndoUpgrade(state, selected);
  const nextEra = eras[state.era + 1];
  const enter = canEnterEra(state) && nextEra ? `<button type="button" class="act" data-act="enter-era">${esc(`${strings.enterEra}${nextEra.name}`)}</button>` : "";
  return `<div class="placebar"><div class="actions">${undo ? `<button type="button" class="act quiet" data-act="undo">${esc(strings.undo)}</button>` : ""}${undoUp ? `<button type="button" class="act quiet" data-act="undo-up">${esc(strings.undoUpgrade)}</button>` : ""}${up ? `<button type="button" class="act quiet" data-act="upgrade">${esc(strings.upgrade)} ${esc(costText(upgradeCost(state, selected.type)))}</button>` : ""}${canRotate() ? `<button type="button" class="act quiet" data-act="rotate">${esc(strings.rotate)}</button>` : ""}${enter}<button type="button" class="act" data-act="start">${esc(strings.start)}</button></div></div>`;
}

function render() {
  if (screen === "menu" || !state) {
    renderMenu();
    return;
  }
  const now = performance.now();
  for (const [uid, born] of pulses) if (now - born > 460) pulses.delete(uid);
  if (state.phase === "work" || state.phase === "combat" || now < daylineUntil || now < fxUntil) floats = floats.filter((f) => now - f.born < 720);
  else {
    floats = [];
    shots = [];
    shaking = false;
  }
  if (state.phase !== "choice" && state.phase !== "offer") choicePick = null;
  const invalid = now < invalidUntil;
  const hint = hover && state.phase === "place" && !buildingAt(state, hover.x, hover.y) ? terrainHint(state, hover.x, hover.y) : "";
  const guide = guideFor(state, { hint, invalid, fail: failText, pick: choicePick || "" });
  if (keepNote) {
    guide.main = `${keepNote}`;
    guide.sub = "";
    keepNote = "";
  }
  const hasRails = state.phase === "place";
  const m = metrics();
  const aim = aimAt();
  const bounds = mapBounds(state);
  let tiles = "";
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    for (let x = bounds.minX; x <= bounds.maxX; x++) tiles += tileHtml(x, y, aim);
  }
  app.innerHTML = `<div class="shell${narrow() ? " phone" : ""}" data-phase="${state.phase}" data-day="${state.day}" data-mult="${state.morningMult}">
    <header>
      <h1>${esc(strings.title)}</h1>
      <div class="headright">
        <p class="status">${statusHtml()}</p>
        <button type="button" class="act quiet bookbtn" data-act="book">${esc(strings.book.open)}</button>
        <button type="button" class="act quiet menubtn" data-act="menu">菜单</button>
      </div>
    </header>
    ${stockBarHtml()}
    <div class="guidebox ${state.phase}">
      <p class="guide">${esc(guide.main)}</p>
      ${guide.sub ? `<p class="sub">${esc(guide.sub)}</p>` : ""}
    </div>
    <div class="main${hasRails ? " rails" : ""}">
    ${hasRails ? railHtml("build") : ""}
    <div class="stage"><div class="frame"><div class="play${shaking ? " shake" : ""}" style="transform:translate(${view.x}px,${view.y}px) scale(${view.scale})"><div class="board" style="--tile:${m.tile}px;--gap:${m.gap}px;--w:${bounds.w};--h:${bounds.h}">${tiles}</div>${overlay(m.tile, m.gap)}</div></div>${now < daylineUntil && dayline ? `<div class="dayline ${dayline.tone}" style="animation-delay:-${Math.round(now - daylineBorn)}ms"><b>${esc(dayline.head)}</b><span>${esc(dayline.body)}</span></div>` : ""}</div>
    ${hasRails ? railHtml("node") : ""}
    </div>
    <div class="dock">${dockHtml()}</div>
    ${cardPreviewHtml()}
    ${now < raidUntil ? raidBanner(state, Math.round(now - raidBorn)) : ""}
    ${bookOn ? bookHtml(state) : ""}
  </div>`;
  const next = measureBoard();
  if (!fitting && (next.tile !== fitted.tile || next.gap !== fitted.gap)) {
    fitted = next;
    fitting = true;
    render();
    fitting = false;
  }
  if (cardPreview) {
    const anchor = app.querySelector(`[data-blue="${cardPreview}"], [data-pick="${cardPreview}"]`);
    placeCardPreview(anchor);
  }
}

/** 伤害、缺粮这类浮字照旧当场出来；产出数字另走"逐座跳"的队列。 */
function pushFloats(events, born) {
  shots = events.filter((e) => e.type === "shot");
  shaking = events.some((e) => e.type === "core");
  for (const e of events) {
    if (e.type === "starve") floats.push({ x: e.x, y: e.y, text: strings.notes.food, kind: "warn", born });
    else if (e.type === "path" || e.type === "core") floats.push({ x: e.x, y: e.y, text: `-${e.amount}`, kind: "hurt", born });
  }
}

/**
 * 逐座跳数字：一座一座来，数字先大后收，然后散掉。
 * 用一次不长的排队换节奏，别让十几座建筑的数字一帧内糊在一起。
 */
function playPops(items, done) {
  stop();
  clearTimeout(popTimer);
  const gap = items.length > 14 ? 80 : items.length > 8 ? 110 : 160;
  let i = 0;
  const next = () => {
    if (i >= items.length) {
      done();
      return;
    }
    const e = items[i++];
    const born = performance.now();
    pulses.set(e.uid, born);
    fxUntil = born + 760;
    floats.push({ x: e.x, y: e.y, text: popText(e.amount), kind: `pop t-${tierOf(e.material)}`, born });
    play("tick");
    render();
    popTimer = setTimeout(next, gap);
  };
  next();
}

/** 一天结束的那条短字：贴着盘面滚一下就走，不挡操作也不盖棋盘。 */
function showDayLine() {
  // 等最后那个数字收完，再滚结算短条
  const wait = Math.max(0, fxUntil - performance.now()) + 40;
  if (wait > 0) {
    clearTimeout(popTimer);
    popTimer = setTimeout(showDayLine, wait);
    return;
  }
  dayline = dayLine(state, stats || {});
  daylineBorn = performance.now();
  daylineUntil = daylineBorn + 2200;
  clearTimeout(popTimer);
  popTimer = setTimeout(() => render(), 2260);
  render();
}

function tickLoop() {
  stop();
  if (state.phase !== "work" && state.phase !== "combat") {
    render();
    return;
  }
  const prev = state.phase;
  const prevEra = state.era;
  const events = step(state);
  const born = performance.now();
  pushFloats(events, born);
  if (state.era !== prevEra) play("era");
  if (events.some((e) => e.type === "shot")) play("shot");
  if (events.some((e) => e.type === "core" || e.type === "path")) play("hurt");
  if (events.some((e) => e.type === "dead") && state.phase === "combat") play("undo");
  if (state.phase !== prev) {
    if (state.phase === "choice" || state.phase === "offer") play("unlock");
    else if (state.phase === "win") play("win");
    else if (state.phase === "lose") play("lose");
  }
  // 开工转战斗：压一条来袭横幅。哨塔每射出一发，再标出扣掉的那 1 个金属。
  if (prev === "work" && state.phase === "combat") {
    raidBorn = performance.now();
    raidUntil = raidBorn + 1600;
  }
  for (const e of events) {
    if (e.type === "ammo") floats.push({ x: e.x, y: e.y, text: `-${e.amount}`, kind: "hurt", born: performance.now() });
  }
  render();
  const pops = events.filter((e) => e.type === "produce" && e.amount > 0 && e.uid);
  const after = () => {
    if (state.phase !== "work" && state.phase !== "combat") {
      persist();
      showDayLine();
      return;
    }
    persist();
    const delay = fast ? 40 : state.phase === "combat" ? 240 : 200;
    timer = setTimeout(tickLoop, delay);
  };
  if (pops.length && !fast) playPops(pops, after);
  else after();
}

function onStart() {
  if (state.phase !== "place") return;
  stats = {
    day: state.day,
    mult: state.morningMult,
    before: { ...state.stock },
    hpBefore: state.coreHp,
  };
  dayline = null;
  daylineUntil = 0;
  if (!beginWork(state).ok) return;
  play("settle");
  tickLoop();
}

function flashInvalid(text) {
  failText = text || strings.guides.invalid;
  invalidUntil = performance.now() + 1400;
  clearTimeout(invalidTimer);
  invalidTimer = setTimeout(() => {
    failText = "";
    render();
  }, 1400);
  render();
}

function onTile(x, y) {
  if (state.phase !== "place") return;
  const b = buildingAt(state, x, y);
  if (state.sel && state.sel.kind !== "locked") {
    const moving = state.sel.kind === "board" ? selectedBuilding() : null;
    if (!(moving && b && b.uid === moving.uid)) {
      const res = tryPlace(state, x, y);
      if (res.ok) {
        failText = "";
        play("place");
        render();
        persist();
        return;
      }
      if (b && !buildings[b.type].fixed) {
        const pick = selectBoard(state, b.uid);
        if (!pick.ok && pick.reason === "locked" && buildings[b.type].anchor) {
          flashInvalid(anchorLockReason(state, b) === "busy" ? strings.guides.anchorBusy : strings.guides.anchorHolds);
        }
        render();
        return;
      }
      if (b && buildings[b.type].fixed) {
        clearSelection(state);
        render();
        return;
      }
      if (!b) {
        const type = res.type || selectedType(state);
        flashInvalid(placeFailText(type, res.reason, res.cost || (type ? buildCost(state, type) : {})));
        return;
      }
    }
  }
  if (b && !buildings[b.type].fixed) selectBoard(state, b.uid);
  else clearSelection(state);
  render();
}

function onAct(act) {
  if (act === "book") {
    bookOn = !bookOn;
    render();
    return;
  }
  if (act === "book-close") {
    bookOn = false;
    render();
    return;
  }
  if (act === "start") onStart();
  else if (act === "menu") {
    persist();
    showMenu();
    return;
  } else if (act === "undo") {
    undoPlacement(state);
    play("undo");
    render();
  } else if (act === "undo-up") {
    undoUpgrade(state);
    play("undo");
    render();
  } else if (act === "upgrade") {
    const b = selectedBuilding();
    if (b && upgradeBuilding(state, b.uid).ok) play("place");
    render();
  } else if (act === "rotate") {
    rotateSelection(state);
    render();
  } else if (act === "fast") {
    fast = !fast;
    settings.fast = fast;
    writeSettings(settings);
    render();
  } else if (act === "skip") {
    stop();
    clearTimeout(popTimer);
    const prev = state.phase;
    const prevEra = state.era;
    const events = [];
    while ((state.phase === "work" || state.phase === "combat") && events.length < 4000) {
      for (const e of step(state)) {
        events.push(e);
        if (stats && e.type === "dead") stats.kills += 1;
      }
    }
    if (state.era !== prevEra) play("era");
    if (state.phase !== prev && (state.phase === "choice" || state.phase === "offer")) play("unlock");
    else if (state.phase === "win") play("win");
    else if (state.phase === "lose") play("lose");
    persist();
    showDayLine();
    return;
  } else if (act === "unlock") {
    if (choicePick && chooseOffer(state, choicePick).ok) {
      play("unlock");
      render();
    }
  } else if (act === "choose") {
    if (choicePick && choose(state, choicePick).ok) {
      play("unlock");
      render();
    }
  } else if (act === "enter-era") {
    if (enterEra(state).ok) {
      play("era");
      render();
    }
  } else if (act === "again") {
    boot((state.seed + 1) % 100000);
    return;
  }
  persist();
}

function onMenu(item) {
  if (item === "resume") {
    const result = loadGame();
    if (!result.ok) {
      showMenu("上一局的存档读不回来，只能重开。");
      return;
    }
    const dropped = sanitizeRun(result.state);
    resetView();
    screen = "game";
    if (dropped) keepNote = `上一局有 ${dropped} 座扩建点站在建造范围外，已经收回手牌。`;
    state = result.state;
    render();
    return;
  }
  if (item === "new") {
    clearGame();
    boot(Date.now() % 100000);
    return;
  }
  if (item === "sound") {
    settings.sound = !settings.sound;
    writeSettings(settings);
    setSoundEnabled(settings.sound);
    if (settings.sound) play("place");
    renderMenu();
    return;
  }
  if (item === "fast") {
    settings.fast = !settings.fast;
    fast = settings.fast;
    writeSettings(settings);
    renderMenu();
  }
}

app.addEventListener("click", (e) => {
  unlockAudio();
  const menu = e.target.closest("[data-menu]");
  if (menu) {
    onMenu(menu.dataset.menu);
    return;
  }
  if (dragged) {
    dragged = false;
    return;
  }
  // 面板里的空白处点了不关，只有背景和「关闭」按钮关
  if (e.target.closest(".bookpanel") && !e.target.closest("button[data-act='book-close']")) return;
  const etab = e.target.closest("[data-era]");
  if (etab) {
    railFilter[etab.dataset.rail] = etab.dataset.era === "all" ? "all" : Number(etab.dataset.era);
    render();
    return;
  }
  const act = e.target.closest("[data-act]");
  if (act) {
    if (act.disabled) return;
    onAct(act.dataset.act);
    return;
  }
  const pick = e.target.closest("[data-pick]");
  if (pick && (state.phase === "choice" || state.phase === "offer")) {
    choicePick = pick.dataset.pick;
    render();
    return;
  }
  const blue = e.target.closest("[data-blue]");
  if (blue && state.phase === "place") {
    selectBlueprint(state, blue.dataset.blue);
    render();
    return;
  }
  const tile = e.target.closest("[data-x]");
  if (tile) onTile(Number(tile.dataset.x), Number(tile.dataset.y));
});

function paintPreview() {
  const aim = aimAt();
  for (const el of app.querySelectorAll("[data-x]")) {
    const x = Number(el.dataset.x);
    const y = Number(el.dataset.y);
    el.classList.toggle("hot", !!(hover && hover.x === x && hover.y === y));
    for (const name of ["preview-cover", "preview-dead", "preview-zone", "in-relay", "in-tower", "aim", "aim-bad"]) el.classList.remove(name);
    const mark = rangeMark(x, y);
    if (mark) el.classList.add(mark);
    if (aim && aim.x === x && aim.y === y) el.classList.add(aim.link && !aim.link.connected ? "aim-bad" : "aim");
    el.querySelector(".ghost")?.remove();
    if (pointerMoved && hover && hover.x === x && hover.y === y && validHere(x, y) && !buildingAt(state, x, y)) {
      const type = selectedType(state);
      const face = buildings[type].facing ? (state.sel.kind === "board" ? selectedBuilding()?.facing : facingFor(state, type, x, y)) : null;
      el.insertAdjacentHTML("afterbegin", `<div class="ghost">${glyph(type)}${face != null ? `<i class="port ${DNAME[face]}"></i><i class="arrow ${DNAME[face]}"></i>` : ""}</div>`);
    }
  }
}

function placeCardPreview(anchor) {
  const box = app.querySelector(".card-preview");
  if (!box || !anchor) return;
  const rect = anchor.getBoundingClientRect();
  const width = box.offsetWidth || 160;
  const height = box.offsetHeight || 80;
  const left = rect.right + 8 + width < window.innerWidth ? rect.right + 8 : Math.max(8, rect.left - width - 8);
  let top = rect.top;
  if (top + height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - height - 8);
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}

function showCardPreview(type, anchor) {
  cardPreview = type;
  app.querySelector(".card-preview")?.remove();
  if (!type) return;
  app.insertAdjacentHTML("beforeend", cardPreviewHtml());
  placeCardPreview(anchor);
}

function applyView() {
  const node = app.querySelector(".play");
  if (node) node.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.scale})`;
}

app.addEventListener("mousemove", () => {
  pointerMoved = true;
}, { passive: true });

app.addEventListener("mouseover", (e) => {
  if (!state || screen === "menu") return;
  const card = e.target.closest("[data-blue], [data-pick]");
  if (card) {
    const type = card.dataset.blue || card.dataset.pick;
    if (cardPreview !== type) showCardPreview(type, card);
    else placeCardPreview(card);
    return;
  }
  if (cardPreview && !e.target.closest(".card-preview")) showCardPreview(null);
  if (state.phase !== "place") return;
  const t = e.target.closest("[data-x]");
  if (!t) {
    if (hover) {
      hover = null;
      paintPreview();
    }
    return;
  }
  const x = Number(t.dataset.x);
  const y = Number(t.dataset.y);
  if (hover && hover.x === x && hover.y === y) return;
  hover = { x, y };
  paintPreview();
});

app.addEventListener("pointerdown", (e) => {
  if (!state || e.button) return;
  unlockAudio();
  const stage = e.target.closest(".stage");
  if (!stage) return;
  drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
  dragged = false;
});

app.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) < 4 && !dragged) return;
  dragged = true;
  view.x = drag.vx + dx;
  view.y = drag.vy + dy;
  applyView();
});

app.addEventListener("pointerup", () => {
  drag = null;
});

app.addEventListener("wheel", (e) => {
  if (!state || !e.target.closest(".stage")) return;
  e.preventDefault();
  const next = Math.min(2.4, Math.max(0.6, view.scale * (e.deltaY < 0 ? 1.08 : 0.92)));
  view.scale = next;
  applyView();
}, { passive: false });

app.addEventListener("pointerdown", (e) => {
  if (!state || state.phase !== "place" || e.pointerType === "mouse") return;
  const t = e.target.closest("[data-x]");
  if (!t) return;
  pointerMoved = true;
  hover = { x: Number(t.dataset.x), y: Number(t.dataset.y) };
});

document.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  if (screen === "menu") {
    if (e.key === "Enter") onMenu(resumeInfo?.ok ? "resume" : "new");
    return;
  }
  if (!state) return;
  if (e.key === "Escape") {
    if (bookOn) {
      bookOn = false;
      render();
      return;
    }
    persist();
    showMenu();
    return;
  }
  if (e.key === "Enter") {
    if (state.phase === "place") onStart();
    else if (state.phase === "offer" && choicePick) onAct("unlock");
    else if (state.phase === "choice" && choicePick) onAct("choose");
    else if (state.phase === "win" || state.phase === "lose") onAct("again");
  } else if ((e.key === "r" || e.key === "R") && state.phase === "place") onAct("rotate");
  else if ((e.key === "u" || e.key === "U" || e.key === "Backspace") && state.phase === "place") onAct("undo");
});

window.addEventListener("resize", () => {
  if (state && screen === "game") render();
});

const seedParam = Number(params.get("seed"));
if (seedParam) boot(seedParam);
else showMenu();
