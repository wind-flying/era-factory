import { buildingBrief, buildingDetail, buildings, materials, run, strings } from "../data/content.js";
import { anchorQuota, buildCost, canUpgrade, onPath, outsideProducers, selectedType, supplyLink, upgradeCost } from "../sim/engine.js";
import { costText } from "../data/content.js";

export function guideFor(state, { hint = "", invalid = false, pick = "" } = {}) {
  const g = strings.guides;
  if (state.phase === "place" && invalid) return { main: g.invalid, sub: "" };
  if (state.phase === "win" || state.phase === "lose") {
    return { main: endingText(state.ending.reason), sub: "" };
  }
  if (state.phase === "choice") return { main: g.choice, sub: pick ? selectedText(pick) : "" };
  if (state.phase === "offer") return { main: g.offer, sub: pick ? selectedText(pick) : "" };
  if (state.phase === "work") return { main: g.work, sub: "" };
  if (state.phase === "combat") return { main: g.combat, sub: "" };

  if (state.sel?.kind === "locked") {
    const b = state.buildings.find((item) => item.uid === state.sel.uid);
    const def = buildings[b?.type];
    let main = g.locked;
    if (def?.node) main = "结算后锁住了。要到更高的时代才能再挪。";
    else if (def?.anchor) main = "结算后锁住了，不能再挪，名额也不退回。";
    return { main, sub: b ? selectedText(b.type) : "" };
  }

  const type = selectedType(state);
  const outside = outsideProducers(state).length;
  let main = state.day === 1 ? g.day1 : state.day > run.openingSafeDays ? g.wave : g.place;
  const bits = [];
  if (type) {
    main = buildingBrief(type);
    bits.push(buildingDetail(type));
    if (state.sel?.kind === "blueprint") {
      bits.push(`现在建造要花：${costText(buildCost(state, type))}。`);
      const quota = anchorQuota(state, type);
      if (quota) bits.push(`还能放 ${quota.left} 座。`);
    }
    const selected = state.sel?.kind === "board" ? state.buildings.find((b) => b.uid === state.sel.uid) : null;
    if (selected) {
      const link = supplyLink(state, selected);
      if (link) main = link.connected ? "前面已经接到材料。" : "前面还没接到材料。旋转一下，或挪到旁边。";
      if (link) bits.unshift(buildingBrief(type));
      if (canUpgrade(state, selected)) bits.push(`升级要花：${costText(upgradeCost(state, selected.type))}。`);
    }
  }

  let sub = bits.filter(Boolean).join("");
  if (outside && !sub) sub = `${g.outside}现在有 ${outside} 处。`;
  const note = state.note && strings.notes[state.note];
  if (state.justEra || state.note === "eraUp") {
    sub = [strings.notes.eraUp, sub].filter(Boolean).join(" ");
    main = "进入新时代。";
  } else if (!sub && note && note !== main) sub = note;
  if (!sub && hint) sub = hint;
  return { main, sub };
}

function selectedText(id) {
  return `${buildingBrief(id)}${buildingDetail(id)}`;
}

function endingText(reason) {
  if (reason === "win") return `今天收进库存的${materials[run.keyMaterial].name}达到 ${run.winAmount}，坊核还在。`;
  return strings.endings[reason] || "";
}

export function terrainHint(state, x, y) {
  if (onPath(state, x, y)) return "这是敌人走的路。";
  return "";
}
