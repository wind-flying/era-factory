import { buildingText, buildings, run, strings } from "../data/content.js";
import { onPath, selectedType } from "../sim/engine.js";

export function guideFor(state, { hint = "", invalid = false } = {}) {
  const g = strings.guides;
  if (invalid) return { main: g.invalid, sub: "" };
  if (state.phase === "win" || state.phase === "lose") {
    return { main: endingText(state.ending.reason), sub: "" };
  }
  if (state.phase === "choice") return { main: g.choice, sub: "" };
  if (state.phase === "offer") return { main: g.offer, sub: "" };
  if (state.phase === "work") return { main: g.work, sub: "" };
  if (state.phase === "combat") return { main: g.combat, sub: "" };

  if (state.sel?.kind === "locked") {
    const b = state.buildings.find((item) => item.uid === state.sel.uid);
    const tier = buildings[b?.type]?.node?.eraTier;
    const main =
      tier == null
        ? g.locked
        : `已结算锁定。这是纪元 ${tier} 的资源点，当前纪元 ${state.era}。大于 ${tier} 才能挪。`;
    return { main, sub: b ? buildingText(b.type) : "" };
  }

  const type = selectedType(state);
  const def = type ? buildings[type] : null;
  const waiting = state.hand.find((h) => buildings[h.type].military && !state.buildings.some((b) => b.type === h.type));
  const ready = (item) => state.morningMult >= (buildings[item.type].offer?.scaleAt ?? 4);

  if (state.day === 1) {
    return { main: g.day1, sub: def ? buildingText(type) : "" };
  }

  let main = state.day > run.openingSafeDays ? g.wave : g.place;
  if (def?.military && !ready({ type })) main = g.hold;
  else if (def?.military) main = g.placeTower;
  else if (def) main = buildingText(type);

  let sub = "";
  const note = state.note && strings.notes[state.note];
  if (note && note !== main) sub = note;
  else if (waiting && type !== waiting.type) sub = ready(waiting) ? g.placeTower : g.hold;
  else if (state.day > run.openingSafeDays && main !== g.wave && !def?.military) sub = g.wave;
  if (!sub && hint) sub = hint;
  return { main, sub };
}

function endingText(reason) {
  if (reason === "win") return `当日收集的锭达到 ${run.winIngot}，坊核还在。`;
  if (reason === "season") return `第 ${run.maxDays} 日结束，当日收集的锭仍少于 ${run.winIngot}。`;
  return strings.endings[reason];
}

export function terrainHint(state, x, y) {
  if (onPath(state, x, y)) return "来路";
  return "";
}
