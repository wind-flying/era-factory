/**
 * 火候试玩的规则。只服务这一页，不改正式对局。
 * 陶窑要前面有粘土、旁边有粮食，并且上下左右挨着篝火，过一天才烧得出陶。
 */
import { createRun, zoneTiles } from "../sim/engine.js";

export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export const SEED = 1;

export function key(x, y) {
  return `${x},${y}`;
}

export function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function ortho(a, b) {
  return dist(a, b) === 1;
}

export function makeBoard(seed = SEED) {
  const state = createRun(seed);
  const path = state.map.path.map((p) => ({ x: p.x, y: p.y }));
  const core = { ...state.map.core };
  const pathSet = new Set(path.map((p) => key(p.x, p.y)));
  const tiles = zoneTiles(state);
  const zoneSet = new Set(tiles.map((t) => key(t.x, t.y)));
  return { seed, path, core, pathSet, tiles, zoneSet };
}

export function isPath(board, x, y) {
  return board.pathSet.has(key(x, y));
}

export function isPlain(board, x, y) {
  return board.zoneSet.has(key(x, y)) && !isPath(board, x, y);
}

export function roadsideSpots(board) {
  return board.tiles.filter((t) => {
    if (!isPlain(board, t.x, t.y)) return false;
    if (dist(t, board.core) > 3) return false;
    return board.path.some((p) => ortho(t, p));
  });
}

function neighbors(x, y) {
  return DIRS.map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
}

function occupiedSet(pieces, skipId = null) {
  const set = new Set();
  for (const p of pieces) {
    if (p.id === skipId) continue;
    set.add(key(p.x, p.y));
  }
  return set;
}

export function pieceAt(pieces, x, y) {
  return pieces.find((p) => p.x === x && p.y === y) || null;
}

export function canStand(board, pieces, id, x, y) {
  if (!isPlain(board, x, y)) return false;
  const other = pieceAt(pieces, x, y);
  return !other || other.id === id;
}

export function kilnStatus(pieces) {
  const kiln = pieces.find((p) => p.id === "kiln");
  const clay = pieces.find((p) => p.id === "clay");
  const farm = pieces.find((p) => p.id === "farm");
  const fire = pieces.find((p) => p.id === "fire");
  if (!kiln || !clay || !farm || !fire) {
    return { ok: false, reason: "场上缺了陶窑、粘土、农田或篝火。" };
  }
  const [dx, dy] = DIRS[kiln.facing] || DIRS[0];
  const front = { x: kiln.x + dx, y: kiln.y + dy };
  if (clay.x !== front.x || clay.y !== front.y) {
    return { ok: false, reason: "陶窑前面没有粘土。转一转窑口，让前面那格对着粘土。" };
  }
  const foodNear = neighbors(kiln.x, kiln.y).some((n) => n.x === farm.x && n.y === farm.y);
  if (!foodNear) {
    return { ok: false, reason: "陶窑旁边没有粮食。农田要挨着陶窑。" };
  }
  if (!ortho(kiln, fire)) {
    return { ok: false, reason: "陶窑旁边没有篝火。把篝火挪到陶窑上下左右挨着的格子。" };
  }
  return { ok: true, reason: "陶窑前面有粘土，旁边有粮食，也挨着篝火。过一天就能烧出陶。" };
}

function facingToward(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const i = DIRS.findIndex(([x, y]) => x === dx && y === dy);
  return i < 0 ? 0 : i;
}

export function startingPieces(board) {
  const spots = roadsideSpots(board);
  const plains = board.tiles.filter((t) => isPlain(board, t.x, t.y));
  let best = null;
  for (const kiln of plains) {
    for (let facing = 0; facing < 4; facing++) {
      const [dx, dy] = DIRS[facing];
      const clay = { x: kiln.x + dx, y: kiln.y + dy };
      if (!isPlain(board, clay.x, clay.y)) continue;
      const free = neighbors(kiln.x, kiln.y).filter(
        (n) => board.zoneSet.has(key(n.x, n.y)) && !(n.x === clay.x && n.y === clay.y),
      );
      const farmSpot = free.find((n) => isPlain(board, n.x, n.y) || isPath(board, n.x, n.y));
      const fireSpot = free.find(
        (n) => isPlain(board, n.x, n.y) && !(farmSpot && n.x === farmSpot.x && n.y === farmSpot.y),
      );
      if (!farmSpot || !fireSpot) continue;
      const roadsideUsed = [kiln, clay, fireSpot].filter((t) => spots.some((s) => s.x === t.x && s.y === t.y)).length;
      const score = roadsideUsed * 10 + dist(kiln, board.core);
      if (!best || score < best.score) {
        best = { kiln, clay, farm: farmSpot, fire: fireSpot, facing, score };
      }
    }
  }
  if (!best) throw new Error("这张早期地图摆不下试玩开局");
  return [
    { id: "core", name: "基地", x: board.core.x, y: board.core.y, movable: false },
    { id: "clay", name: "粘土", x: best.clay.x, y: best.clay.y, movable: false },
    { id: "farm", name: "农田", x: best.farm.x, y: best.farm.y, movable: false },
    { id: "kiln", name: "陶窑", x: best.kiln.x, y: best.kiln.y, facing: best.facing, movable: true },
    { id: "fire", name: "篝火", x: best.fire.x, y: best.fire.y, movable: true },
  ];
}

export function movePiece(board, pieces, id, x, y) {
  const piece = pieces.find((p) => p.id === id);
  if (!piece?.movable) return { ok: false, reason: "这座不能挪。" };
  if (!canStand(board, pieces, id, x, y)) return { ok: false, reason: "这里不能放。陶窑和篝火只能放在空地上。" };
  piece.x = x;
  piece.y = y;
  if (piece.id === "kiln") {
    const clay = pieces.find((p) => p.id === "clay");
    if (clay && ortho(piece, clay)) piece.facing = facingToward(piece, clay);
  }
  return { ok: true };
}

export function rotateKiln(pieces) {
  const kiln = pieces.find((p) => p.id === "kiln");
  if (!kiln) return;
  kiln.facing = (kiln.facing + 1) % 4;
}

export function endDay(state) {
  const status = kilnStatus(state.pieces);
  state.day += 1;
  state.lastOk = status.ok;
  state.lastReason = status.reason;
  if (status.ok) {
    state.pottery += 1;
    state.log = `第 ${state.day} 天：烧出陶。现在有 ${state.pottery} 份陶。`;
  } else {
    state.log = `第 ${state.day} 天：没烧成。${status.reason}`;
  }
  return status;
}

export function freshState(seed = SEED) {
  const board = makeBoard(seed);
  const pieces = startingPieces(board);
  return {
    board,
    pieces,
    day: 1,
    pottery: 0,
    selected: "fire",
    lastOk: kilnStatus(pieces).ok,
    lastReason: kilnStatus(pieces).reason,
    log: "先看陶窑旁边有没有篝火。挪开篝火再过一天，陶窑就会停。",
  };
}

export function roadsideNote(board, pieces) {
  const spots = roadsideSpots(board);
  const taken = spots.filter((s) => {
    const p = pieceAt(pieces, s.x, s.y);
    return p && (p.id === "kiln" || p.id === "fire");
  });
  const free = spots.length - taken.length;
  if (!spots.length) return "这张图基地附近没有标出的路边空地。";
  if (taken.length) {
    return `基地附近有 ${spots.length} 格路边空地，陶窑或篝火占了 ${taken.length} 格，还空着 ${free} 格。这些格子也适合放守路或供给。`;
  }
  return `基地附近有 ${spots.length} 格路边空地，现在都空着。产线可以离开这些格子，把路边留给守路或供给。`;
}
