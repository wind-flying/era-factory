import { buildingText, buildings, eras, materials, run, strings } from "../data/content.js";
import {
  DIRS,
  acceptOffers,
  beginWork,
  buildingAt,
  canMove,
  canPlace,
  canUndo,
  choose,
  clearSelection,
  createRun,
  facingFor,
  isCovered,
  isOutsideProducer,
  onPath,
  rotateSelection,
  selectBoard,
  selectHand,
  selectedType,
  step,
  tryPlace,
  undoPlacement,
} from "../sim/engine.js";
import { guideFor, terrainHint } from "./guide.js";
import { glyph } from "./glyphs.js";

const DNAME = ["n", "e", "s", "w"];
const STOCK_ORDER = ["ingot", "ore", "coal", "stone", "wood", "millet"];

const app = document.querySelector("#app");
const params = new URLSearchParams(location.search);

let state = null;
let hover = null;
let fast = false;
let timer = 0;
let invalidTimer = 0;
let invalidUntil = 0;
let choicePick = null;
let floats = [];
let shots = [];
let shaking = false;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function boot(seed) {
  stop();
  hover = null;
  fast = false;
  invalidUntil = 0;
  choicePick = null;
  floats = [];
  shots = [];
  shaking = false;
  state = createRun(seed);
  render();
}

function stop() {
  clearTimeout(timer);
  timer = 0;
}

function narrow() {
  return window.innerWidth < 720;
}

function dockReserve() {
  const phone = narrow();
  if (state.phase === "choice") return phone ? Math.min(280, Math.round(window.innerHeight * 0.42)) : 220;
  if (state.phase === "offer") return phone ? Math.min(220, Math.round(window.innerHeight * 0.36)) : 168;
  return phone ? 108 : 96;
}

function metrics(hasSub) {
  const gap = narrow() ? 3 : 4;
  const chrome = (narrow() ? 132 : 168) + (hasSub ? (narrow() ? 36 : 28) : 0) + dockReserve();
  const availW = Math.max(240, window.innerWidth - (narrow() ? 28 : 64));
  const availH = Math.max(160, window.innerHeight - chrome);
  const w = state.map.w;
  const h = state.map.h;
  const tile = Math.max(28, Math.min(88, Math.floor(Math.min((availW - gap * (w - 1)) / w, (availH - gap * (h - 1)) / h))));
  return { gap, tile };
}

function chipTag(type) {
  const def = buildings[type];
  if (!def?.military) return "";
  if (state.buildings.some((b) => b.type === type)) return "";
  return state.morningMult >= (def.offer?.scaleAt ?? 4) ? "可放" : "先拿着";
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

function besideAim(def, x, y) {
  for (const [dx, dy] of DIRS) {
    const other = buildingAt(state, x + dx, y + dy);
    if (!other) continue;
    if ((def.aim.materials || []).some((m) => (other.buffer[m] || 0) > 0)) return true;
    const outs = buildings[other.type].node?.outs || buildings[other.type].produce?.outs || [];
    if (outs.some((o) => def.aim.materials?.includes(o.material))) return true;
  }
  return false;
}

function hinted(x, y) {
  if (state.phase !== "place" || state.sel?.kind !== "hand") return false;
  if (!validHere(x, y)) return false;
  const def = buildings[selectedType(state)];
  if (!def) return false;
  if (def.collect) {
    return state.buildings.some((b) => buildings[b.type].node && Math.abs(b.x - x) + Math.abs(b.y - y) <= def.collect.radius);
  }
  if (def.collectRelay) return isCovered(state, x, y);
  if (def.pathEffect && !def.recipe) return onPath(state, x, y);
  if (def.military) return besideAim(def, x, y);
  if (def.aim) return besideAim(def, x, y);
  return false;
}

function anchorOf(type) {
  if (state.sel?.kind === "board") {
    const b = selectedBuilding();
    return b ? { x: b.x, y: b.y } : null;
  }
  if (state.sel?.kind === "hand" && hover && canPlace(state, type, hover.x, hover.y)) return { x: hover.x, y: hover.y };
  return null;
}

function rangeMark(x, y) {
  if (state.phase !== "place" || !state.sel || state.sel.kind === "locked") return "";
  const type = selectedType(state);
  const def = type && buildings[type];
  const radius = def?.collect?.radius || def?.collectRelay?.radius || def?.relay?.radius || def?.military?.range || 0;
  if (!radius) return "";
  const origin = anchorOf(type);
  if (!origin) return "";
  const d = Math.abs(x - origin.x) + Math.abs(y - origin.y);
  if (d <= 0 || d > radius) return "";
  if (def.collect || def.collectRelay) return def.collectRelay && !isCovered(state, origin.x, origin.y) ? "preview-dead" : "preview-cover";
  return def.relay ? "in-relay" : "in-tower";
}

function aimAt() {
  if (state.phase !== "place" || !state.sel || state.sel.kind === "locked") return null;
  const type = selectedType(state);
  if (!type || !buildings[type].facing) return null;
  let x;
  let y;
  let facing;
  if (state.sel.kind === "board") {
    const b = selectedBuilding();
    if (!b) return null;
    x = b.x;
    y = b.y;
    facing = b.facing;
  } else if (hover && canPlace(state, type, hover.x, hover.y)) {
    x = hover.x;
    y = hover.y;
    facing = facingFor(state, type, x, y);
  } else return null;
  return { x: x + DIRS[facing][0], y: y + DIRS[facing][1], facing };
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
    .slice(0, 3);
  if (!rows.length) return "";
  return `<span class="stocks">${rows.map(([m, n]) => `<span class="${m}">${esc(materials[m].name)}${n}</span>`).join("")}</span>`;
}

function flags(b) {
  if (!b || b.type === "core") return "";
  const bits = [];
  const def = buildings[b.type];
  if (state.phase === "place" && def.node) {
    if (canMove(state, b)) bits.push(`<span class="flag move">可挪</span>`);
    else bits.push(`<span class="flag lock">锁</span>`);
  } else if (state.phase === "place" && !b.committed) bits.push(`<span class="flag move">可改</span>`);
  if (isOutsideProducer(state, b)) bits.push(`<span class="flag out">外</span>`);
  return bits.join("");
}

function tileHtml(x, y, aim) {
  const b = buildingAt(state, x, y);
  const path = onPath(state, x, y);
  const core = b?.type === "core";
  const classes = ["tile", core ? "core" : path ? "path" : "plain"];
  if (isCovered(state, x, y)) classes.push("covered");
  if (b && isOutsideProducer(state, b)) classes.push("outofrange");
  if (state.phase === "place" && b && b.type !== "core") {
    if (buildings[b.type].node && !canMove(state, b)) classes.push("locked");
    else if (!b.committed || buildings[b.type].node) classes.push("loose");
  }
  if (hinted(x, y)) classes.push("hint");
  if (hover && hover.x === x && hover.y === y && state.phase === "place") classes.push("hot");
  if (b && state.sel && state.sel.uid === b.uid && (state.sel.kind === "board" || state.sel.kind === "locked")) classes.push("on");
  const mark = rangeMark(x, y);
  if (mark) classes.push(mark);
  if (aim && aim.x === x && aim.y === y) classes.push("aim");
  const idx = pathIndex(x, y);
  const entry = idx === 0;
  const bits = [];
  if (b) bits.push(`<div class="glyph">${glyph(b.type)}</div>`);
  else if (hover && hover.x === x && hover.y === y && validHere(x, y)) {
    const type = selectedType(state);
    const face = buildings[type].facing ? (state.sel.kind === "board" ? selectedBuilding()?.facing : facingFor(state, type, x, y)) : null;
    bits.push(`<div class="ghost">${glyph(type)}${face != null ? `<i class="port ${DNAME[face]}"></i>` : ""}</div>`);
  }
  if (b) bits.push(`<span class="bname">${esc(buildings[b.type].name)}</span>`);
  if (b && buildings[b.type].facing) bits.push(`<i class="port ${DNAME[b.facing]}"></i>`);
  if (b) bits.push(stockHtml(b));
  if (b) bits.push(flags(b));
  if (core && (state.day > run.openingSafeDays || state.coreHp < run.coreHp)) {
    const low = state.coreHp > 0 && state.coreHp <= Math.ceil(run.coreHp / 3);
    bits.push(`<span class="hp${low ? " low" : ""}">${state.coreHp}</span>`);
  }
  if (b && buildings[b.type].military && state.phase === "combat") {
    bits.push(`<span class="shots">${b.disarmed ? "没锭" : `${b.shotsLeft}发`}</span>`);
  }
  if (!b && idx >= 0 && idx < state.map.path.length - 1) {
    const n = state.map.path[idx + 1];
    bits.push(`<i class="chev ${stepDir(n.x - x, n.y - y)}"></i>`);
  }
  if (entry) bits.push(`<span class="entry">来</span>`);
  for (const e of state.enemies) {
    if (!e.alive || e.x !== x || e.y !== y) continue;
    bits.push(`<span class="enemy">${e.hp}</span>`);
  }
  const label = b ? `${buildings[b.type].name} ${buildingText(b.type)}` : path ? "来路" : "空地";
  return `<div class="${classes.join(" ")}" data-x="${x}" data-y="${y}" aria-label="${esc(label)}">${bits.join("")}</div>`;
}

function overlay(tile, gap) {
  const step = tile + gap;
  const beams = shots
    .map((s) => {
      const x1 = s.x * step + tile / 2;
      const y1 = s.y * step + tile / 2;
      const x2 = s.tx * step + tile / 2;
      const y2 = s.ty * step + tile / 2;
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
      return `<i class="beam" style="left:${x1}px;top:${y1}px;width:${len}px;transform:rotate(${ang}deg)"></i>`;
    })
    .join("");
  const risen = floats
    .map((f) => {
      const left = f.x * step + tile / 2;
      const top = f.y * step + 8;
      return `<span class="float ${f.kind}" style="left:${left}px;top:${top}px">${esc(f.text)}</span>`;
    })
    .join("");
  if (!beams && !risen) return "";
  return `<div class="fx">${beams}${risen}</div>`;
}

function statusHtml() {
  const bits = [esc(strings.days[state.day] || `第${state.day}日`)];
  if (state.era >= 1 || state.morningMult >= 2) bits.push(`<b>锭势 ×${state.morningMult}</b>`);
  if (state.era >= 1) bits.push(esc(eras[state.era].name));
  if ((state.collectedToday.ingot || 0) > 0) bits.push(`收集锭 ${state.collectedToday.ingot}`);
  return bits.join('<i class="dot">·</i>');
}

function chip(item) {
  const on = state.sel?.kind === "hand" && state.sel.uid === item.uid;
  const tag = chipTag(item.type);
  return `<button type="button" class="chip${on ? " on" : ""}" data-hand="${item.uid}">${glyph(item.type)}<span>${esc(buildings[item.type].name)}</span>${tag ? `<em>${esc(tag)}</em>` : ""}</button>`;
}

function canRotate() {
  const b = state.sel?.kind === "board" ? selectedBuilding() : null;
  return !!(b && buildings[b.type].facing);
}

function cardBody(id, reason) {
  if (buildings[id].military && reason) return reason;
  return buildingText(id);
}

function dockHtml() {
  if (state.phase === "choice") {
    const cards = state.choiceOptions
      .map((id) => {
        const on = choicePick === id;
        return `<button type="button" class="card${on ? " on" : ""}" data-pick="${esc(id)}"><span class="cardglyph">${glyph(id)}</span><span class="cardbody"><strong>${esc(buildings[id].name)}</strong><p>${esc(buildingText(id))}</p></span></button>`;
      })
      .join("");
    const name = choicePick ? buildings[choicePick].name : "";
    return `<div class="cards">${cards}</div><div class="actions"><button type="button" class="act" data-act="choose"${choicePick ? "" : " disabled"}>${esc(strings.adopt)}${name ? esc(name) : ""}</button></div>`;
  }
  if (state.phase === "offer") {
    const cards = state.offers
      .map((o) => {
        return `<article class="card"><span class="cardglyph">${glyph(o.type)}</span><span class="cardbody"><strong>${esc(buildings[o.type].name)}</strong><p>${esc(cardBody(o.type, o.reason))}</p></span></article>`;
      })
      .join("");
    return `<div class="cards offers">${cards}</div><div class="actions"><button type="button" class="act" data-act="take">${esc(strings.take)}</button></div>`;
  }
  if (state.phase === "win" || state.phase === "lose") {
    return `<div class="actions end"><button type="button" class="act" data-act="again">${esc(strings.again)}</button></div>`;
  }
  if (state.phase === "work" || state.phase === "combat") {
    return `<div class="actions"><button type="button" class="act quiet${fast ? " on" : ""}" data-act="fast">${esc(fast ? strings.slow : strings.speed)}</button></div>`;
  }
  const undo = canUndo(state, state.sel?.kind === "board" ? selectedBuilding() : null);
  return `<div class="placebar"><div class="hand">${state.hand.map(chip).join("")}</div><div class="actions">${undo ? `<button type="button" class="act quiet" data-act="undo">${esc(strings.undo)}</button>` : ""}${canRotate() ? `<button type="button" class="act quiet" data-act="rotate">${esc(strings.rotate)}</button>` : ""}<button type="button" class="act" data-act="start">${esc(strings.start)}</button></div></div>`;
}

function render() {
  const now = performance.now();
  if (state.phase === "work" || state.phase === "combat") floats = floats.filter((f) => now - f.born < 460);
  else {
    floats = [];
    shots = [];
    shaking = false;
  }
  if (state.phase !== "choice") choicePick = null;
  const invalid = now < invalidUntil;
  const hint = hover && state.phase === "place" && !buildingAt(state, hover.x, hover.y) ? terrainHint(state, hover.x, hover.y) : "";
  const guide = guideFor(state, { hint, invalid });
  const m = metrics(!!guide.sub);
  const aim = aimAt();
  let tiles = "";
  for (let y = 0; y < state.map.h; y++) {
    for (let x = 0; x < state.map.w; x++) tiles += tileHtml(x, y, aim);
  }
  app.innerHTML = `<div class="shell${narrow() ? " phone" : ""}" data-phase="${state.phase}" data-day="${state.day}" data-mult="${state.morningMult}">
    <header>
      <h1>${esc(strings.title)}</h1>
      <p class="status">${statusHtml()}</p>
    </header>
    <div class="guidebox ${state.phase}">
      <p class="guide">${esc(guide.main)}</p>
      ${guide.sub ? `<p class="sub">${esc(guide.sub)}</p>` : ""}
    </div>
    <div class="stage"><div class="frame"><div class="play${shaking ? " shake" : ""}"><div class="board" style="--tile:${m.tile}px;--gap:${m.gap}px;--w:${state.map.w};--h:${state.map.h}">${tiles}</div>${overlay(m.tile, m.gap)}</div></div></div>
    <div class="dock">${dockHtml()}</div>
  </div>`;
}

function pushFloats(events, born) {
  shots = events.filter((e) => e.type === "shot");
  shaking = events.some((e) => e.type === "core");
  for (const e of events) {
    if (e.type === "produce" && e.amount > 0) {
      const name = materials[e.material]?.name || "";
      floats.push({ x: e.x, y: e.y, text: `+${e.amount}${name}`, kind: e.batch ? "batch" : "produce", born });
    } else if (e.type === "starve") floats.push({ x: e.x, y: e.y, text: "缺粟", kind: "warn", born });
    else if (e.type === "path" || e.type === "core") floats.push({ x: e.x, y: e.y, text: `-${e.amount}`, kind: "hurt", born });
  }
}

function tickLoop() {
  stop();
  if (state.phase !== "work" && state.phase !== "combat") {
    render();
    return;
  }
  const prev = state.phase;
  const events = step(state);
  const born = performance.now();
  pushFloats(events, born);
  if (prev === "work" && state.phase === "combat") {
    for (const b of state.buildings) {
      if (b.upkeepTaken) floats.push({ x: b.x, y: b.y, text: `消耗${b.upkeepTaken}`, kind: "hurt", born });
    }
  }
  render();
  if (state.phase === "work" || state.phase === "combat") {
    const delay = fast ? 55 : state.phase === "combat" ? 480 : 340;
    timer = setTimeout(tickLoop, delay);
  }
}

function onStart() {
  if (state.phase !== "place") return;
  if (!beginWork(state).ok) return;
  tickLoop();
}

function onTile(x, y) {
  if (state.phase !== "place") return;
  const b = buildingAt(state, x, y);
  if (state.sel && state.sel.kind !== "locked") {
    const moving = state.sel.kind === "board" ? selectedBuilding() : null;
    if (!(moving && b && b.uid === moving.uid)) {
      const res = tryPlace(state, x, y);
      if (res.ok) {
        render();
        return;
      }
      if (b && b.type !== "core" && (res.reason === "locked" || res.reason === "invalid")) {
        selectBoard(state, b.uid);
        if (!b && res.reason === "invalid") {
          invalidUntil = performance.now() + 1100;
          clearTimeout(invalidTimer);
          invalidTimer = setTimeout(render, 1100);
        }
        render();
        return;
      }
      if (res.reason === "invalid" && !b) {
        invalidUntil = performance.now() + 1100;
        clearTimeout(invalidTimer);
        invalidTimer = setTimeout(render, 1100);
        render();
        return;
      }
    }
  }
  if (b && b.type !== "core") selectBoard(state, b.uid);
  else clearSelection(state);
  render();
}

function onAct(act) {
  if (act === "start") onStart();
  else if (act === "undo") {
    undoPlacement(state);
    render();
  } else if (act === "rotate") {
    rotateSelection(state);
    render();
  } else if (act === "fast") {
    fast = !fast;
    render();
  } else if (act === "take") {
    acceptOffers(state);
    render();
  } else if (act === "choose") {
    if (choicePick && choose(state, choicePick).ok) render();
  } else if (act === "again") boot((state.seed + 1) % 100000);
}

app.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]");
  if (act) {
    if (act.disabled) return;
    onAct(act.dataset.act);
    return;
  }
  const pick = e.target.closest("[data-pick]");
  if (pick && state.phase === "choice") {
    choicePick = pick.dataset.pick;
    render();
    return;
  }
  const hand = e.target.closest("[data-hand]");
  if (hand && state.phase === "place") {
    selectHand(state, Number(hand.dataset.hand));
    render();
    return;
  }
  const tile = e.target.closest("[data-x]");
  if (tile) onTile(Number(tile.dataset.x), Number(tile.dataset.y));
});

app.addEventListener("mouseover", (e) => {
  if (!state || state.phase !== "place") return;
  const t = e.target.closest("[data-x]");
  if (!t) {
    if (hover) {
      hover = null;
      render();
    }
    return;
  }
  const x = Number(t.dataset.x);
  const y = Number(t.dataset.y);
  if (hover && hover.x === x && hover.y === y) return;
  hover = { x, y };
  render();
});

document.addEventListener("keydown", (e) => {
  if (!state || e.repeat) return;
  if (e.key === "Enter") {
    if (state.phase === "place") onStart();
    else if (state.phase === "offer") onAct("take");
    else if (state.phase === "choice" && choicePick) onAct("choose");
    else if (state.phase === "win" || state.phase === "lose") onAct("again");
  } else if ((e.key === "r" || e.key === "R") && state.phase === "place") onAct("rotate");
  else if ((e.key === "u" || e.key === "U" || e.key === "Backspace") && state.phase === "place") onAct("undo");
  else if (state.phase === "choice" && "123".includes(e.key)) {
    const id = state.choiceOptions[Number(e.key) - 1];
    if (id) {
      choicePick = id;
      render();
    }
  }
});

window.addEventListener("resize", () => {
  if (state) render();
});

boot(Number(params.get("seed")) || (Date.now() % 100000));
