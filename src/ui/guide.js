import { buildings, run, strings } from "../data/content.js";
import { onPath, selectedType } from "../sim/engine.js";

export function guideFor(state, { hint = "", invalid = false } = {}) {
  const g = strings.guides;
  if (invalid) return { main: g.invalid, sub: "" };
  if (state.phase === "win" || state.phase === "lose") {
    return { main: strings.endings[state.ending.reason], sub: "" };
  }
  if (state.phase === "choice") return { main: g.choice, sub: "" };
  if (state.phase === "offer") return { main: g.offer, sub: "" };
  if (state.phase === "work") return { main: g.work, sub: "" };
  if (state.phase === "combat") return { main: g.combat, sub: "" };

  const type = selectedType(state);
  const def = type ? buildings[type] : null;
  const waiting = state.hand.find((h) => buildings[h.type].military && !state.buildings.some((b) => b.type === h.type));
  const placedMil = state.buildings.find((b) => buildings[b.type].military);
  const ready = (item) => state.morningMult >= (buildings[item.type].offer?.scaleAt ?? 3);
  let main = state.day === 1 ? g.day1 : g.wave;
  if (def?.military) {
    if (!ready({ type })) main = state.sel?.kind === "board" ? g.unface : g.hold;
    else main = state.sel?.kind === "board" ? g.tower : g.placeTower;
  } else if (state.sel?.kind === "board" && def?.facing) main = g.move;
  else if (type === "hedge") main = state.day === 1 ? g.day1 : g.hedge;
  else if (type === "site") main = state.day === 1 ? g.day1 : g.site;
  else if (type === "relay") main = g.relay;
  else if (def?.facing) main = g.port;

  let sub = "";
  const note = state.note && strings.notes[state.note];
  if (note && note !== main) sub = note;
  else if (waiting && type !== waiting.type) sub = ready(waiting) ? g.placeTower : g.hold;
  else if (placedMil && !ready(placedMil) && type !== placedMil.type) sub = g.unface;
  else if (state.day > run.openingSafeDays && main !== g.wave) sub = g.wave;
  if (!sub && hint) sub = hint;
  return { main, sub };
}

export function terrainHint(state, x, y) {
  if (onPath(state, x, y)) return "来路";
  const t = state.map.terrain[y][x];
  if (t === "grove") return "林带";
  if (t === "vein") return "矿脉";
  return "";
}
