import test from "node:test";
import assert from "node:assert/strict";
import {
  endDay,
  freshState,
  kilnStatus,
  movePiece,
  ortho,
  roadsideSpots,
} from "../src/heat/rules.js";

test("火候试玩开局有篝火，陶窑挨着篝火时能烧陶", () => {
  const state = freshState();
  const kiln = state.pieces.find((p) => p.id === "kiln");
  const fire = state.pieces.find((p) => p.id === "fire");
  assert.ok(fire);
  assert.equal(ortho(kiln, fire), true);
  assert.equal(kilnStatus(state.pieces).ok, true);
  endDay(state);
  assert.equal(state.pottery, 1);
});

test("把篝火挪开后陶窑停烧，挪回来又继续", () => {
  const state = freshState();
  const kiln = state.pieces.find((p) => p.id === "kiln");
  const fire = state.pieces.find((p) => p.id === "fire");
  const away = state.board.tiles.find((t) => {
    if (state.board.pathSet.has(`${t.x},${t.y}`)) return false;
    if (state.pieces.some((p) => p.x === t.x && p.y === t.y)) return false;
    return !ortho(kiln, t);
  });
  assert.ok(away, "要有一格能把篝火挪开");
  assert.equal(movePiece(state.board, state.pieces, "fire", away.x, away.y).ok, true);
  assert.equal(kilnStatus(state.pieces).ok, false);
  endDay(state);
  assert.equal(state.pottery, 0);
  const back = state.board.tiles.find((t) => {
    if (state.board.pathSet.has(`${t.x},${t.y}`)) return false;
    if (state.pieces.some((p) => p.x === t.x && p.y === t.y)) return false;
    return ortho(kiln, t);
  });
  assert.ok(back, "要有一格能把篝火挪回陶窑旁边");
  assert.equal(movePiece(state.board, state.pieces, "fire", back.x, back.y).ok, true);
  assert.equal(kilnStatus(state.pieces).ok, true);
  endDay(state);
  assert.equal(state.pottery, 1);
});

test("陶窑也能挪，路边空地会标出来", () => {
  const state = freshState();
  const spots = roadsideSpots(state.board);
  assert.ok(spots.length > 0);
  const kiln = state.pieces.find((p) => p.id === "kiln");
  const dest = state.board.tiles.find((t) => {
    if (state.board.pathSet.has(`${t.x},${t.y}`)) return false;
    if (state.pieces.some((p) => p.x === t.x && p.y === t.y)) return false;
    return t.x !== kiln.x || t.y !== kiln.y;
  });
  assert.equal(movePiece(state.board, state.pieces, "kiln", dest.x, dest.y).ok, true);
  assert.equal(state.pieces.find((p) => p.id === "kiln").x, dest.x);
});
