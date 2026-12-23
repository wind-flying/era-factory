import {
  canStand,
  endDay,
  freshState,
  key,
  kilnStatus,
  movePiece,
  ortho,
  pieceAt,
  roadsideNote,
  roadsideSpots,
  rotateKiln,
} from "./rules.js";

const app = document.querySelector("#app");
let state = freshState();
let drag = null;
let suppressClick = false;

function bounds(board) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const t of board.tiles) {
    minX = Math.min(minX, t.x);
    minY = Math.min(minY, t.y);
    maxX = Math.max(maxX, t.x);
    maxY = Math.max(maxY, t.y);
  }
  return { minX, minY, maxX, maxY };
}

function render() {
  const { board, pieces } = state;
  const status = kilnStatus(pieces);
  const roads = new Set(roadsideSpots(board).map((t) => key(t.x, t.y)));
  const kiln = pieces.find((p) => p.id === "kiln");
  const box = bounds(board);
  const cols = box.maxX - box.minX + 1;
  const cells = [];
  for (let y = box.minY; y <= box.maxY; y++) {
    for (let x = box.minX; x <= box.maxX; x++) {
      if (!board.zoneSet.has(key(x, y))) {
        cells.push(`<div class="tile" aria-hidden="true"></div>`);
        continue;
      }
      const piece = pieceAt(pieces, x, y);
      const path = board.pathSet.has(key(x, y));
      const cls = [
        "tile",
        path ? "path" : "plain",
        piece?.id === "core" ? "core" : "",
        roads.has(key(x, y)) ? "road" : "",
        kiln && ortho(kiln, { x, y }) ? "hot" : "",
        piece && state.selected === piece.id ? "sel" : "",
        drag && drag.id === piece?.id ? "ghost" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const label = piece ? piece.name : path ? "来路" : roads.has(key(x, y)) ? "路边" : "空地";
      const face = piece?.id === "kiln" ? "·口" : "";
      cells.push(
        `<button type="button" class="${cls}" data-x="${x}" data-y="${y}" data-id="${piece?.id || ""}">${label}${face}</button>`,
      );
    }
  }

  app.innerHTML = `<div class="wrap">
    <h1>邻坊 · 火候试玩</h1>
    <p class="lede">这是单独的试玩页，正式对局没有改。陶窑要挨着篝火才烧陶。路边空地也能留着守路或放供给。</p>
    <div class="bar">
      <div class="stat">第 ${state.day} 天</div>
      <div class="stat">陶 ${state.pottery}</div>
      <div class="stat">篝火已在场上</div>
    </div>
    <div class="board-wrap">
      <div class="board" style="grid-template-columns: repeat(${cols}, var(--tile))">${cells.join("")}</div>
    </div>
    <p class="reason ${status.ok ? "ok" : "bad"}" id="reason">${status.reason}</p>
    <p class="note" id="road-note">${roadsideNote(board, pieces)}</p>
    <p class="log" id="log">${state.log}</p>
    <div class="tools">
      <button type="button" class="primary" id="end-day">过一天</button>
      <button type="button" id="rotate">转动陶窑</button>
      <button type="button" id="reset">重新开始</button>
    </div>
    <p class="help">点陶窑或篝火，再点空地，就能挪过去。也可以按住拖过去。斜着挨着不算。正式游戏仍在 <a href="../../">原来的邻坊</a>。</p>
  </div>`;
}

function tileFromPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  return el?.closest?.(".tile[data-x]") || null;
}

function tryMove(id, x, y) {
  const result = movePiece(state.board, state.pieces, id, x, y);
  if (!result.ok) {
    state.log = result.reason;
    return false;
  }
  const status = kilnStatus(state.pieces);
  state.lastOk = status.ok;
  state.lastReason = status.reason;
  state.log = status.ok ? "位置改好了。过一天看看能不能烧出陶。" : status.reason;
  return true;
}

app.addEventListener("click", (ev) => {
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  const btn = ev.target.closest("button");
  if (!btn) return;
  if (btn.id === "end-day") {
    endDay(state);
    render();
    return;
  }
  if (btn.id === "rotate") {
    rotateKiln(state.pieces);
    state.log = kilnStatus(state.pieces).reason;
    render();
    return;
  }
  if (btn.id === "reset") {
    state = freshState();
    render();
    return;
  }
  if (!btn.dataset.x) return;
  const x = Number(btn.dataset.x);
  const y = Number(btn.dataset.y);
  const hit = pieceAt(state.pieces, x, y);
  if (hit?.movable) {
    state.selected = hit.id;
    render();
    return;
  }
  if (state.selected && canStand(state.board, state.pieces, state.selected, x, y)) {
    tryMove(state.selected, x, y);
    render();
  }
});

app.addEventListener("pointerdown", (ev) => {
  const btn = ev.target.closest(".tile[data-id]");
  if (!btn?.dataset.id) return;
  const piece = state.pieces.find((p) => p.id === btn.dataset.id);
  if (!piece?.movable) return;
  drag = { id: piece.id, moved: false, x: ev.clientX, y: ev.clientY };
  state.selected = piece.id;
  btn.setPointerCapture?.(ev.pointerId);
});

app.addEventListener("pointermove", (ev) => {
  if (!drag) return;
  if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) > 8) drag.moved = true;
});

app.addEventListener("pointerup", (ev) => {
  if (!drag) return;
  const current = drag;
  drag = null;
  if (!current.moved) return;
  suppressClick = true;
  const tile = tileFromPoint(ev.clientX, ev.clientY);
  if (tile) tryMove(current.id, Number(tile.dataset.x), Number(tile.dataset.y));
  render();
});

render();
