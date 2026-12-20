import { buildingBrief, buildingDetail, buildings, costText, eras, run, strings } from "../data/content.js";
import { anchorQuota, buildCost, canUpgrade, nodeQuota, onPath, selectedType, supplyLink, upgradeCost } from "../sim/engine.js";

export function guideFor(state, { hint = "", invalid = false, fail = "", pick = "" } = {}) {
  const g = strings.guides;
  if (state.phase === "place" && invalid) return { main: fail || g.invalid, sub: "" };
  if (state.phase === "win" || state.phase === "lose") {
    return { main: strings.endings[state.ending.reason] || "", sub: "" };
  }
  if (state.phase === "choice") {
    const era = eras[state.era];
    return { main: era.choiceGuide || g.choice, sub: pick ? selectedText(pick) : era.notice || "" };
  }
  if (state.phase === "offer") return { main: g.offer, sub: pick ? selectedText(pick) : "" };
  if (state.phase === "work") return { main: g.work, sub: "" };
  if (state.phase === "combat") return { main: g.combat, sub: "" };

  if (state.sel?.kind === "locked") {
    const b = state.buildings.find((item) => item.uid === state.sel.uid);
    let main = g.locked;
    if (buildings[b?.type]?.node && state.era === 1 && ["iron", "copper", "tin"].includes(b.type)) main = g.lockedMetals;
    return { main, sub: b ? selectedText(b.type) : "" };
  }

  const type = selectedType(state);
  const openingReady = state.buildings.some((b) => b.type === "hedge");
  let main = state.day === 1 && !openingReady ? g.day1 : state.day > run.openingSafeDays ? g.wave : g.place;
  if (state.justEra) main = eras[state.era].notice;
  const bits = [];
  if (state.day === 1 && !openingReady && type) bits.push(buildingBrief(type));
  if (type === "stake" && state.sel?.kind === "blueprint" && !(state.day === 1 && !openingReady)) {
    return { main: buildingBrief("stake"), sub: "" };
  }
  if (type && !(state.day === 1 && !openingReady)) {
    main = buildingBrief(type);
    bits.push(buildingDetail(type));
    if (state.sel?.kind === "blueprint") {
      const seats = nodeQuota(state, type);
      if (seats) {
        bits.push(`资源点不花库存，要放在建造范围里，结算时才收进库存；放完觉得不对，结算后也能挪。已经放了 ${seats.used} 座，还能放 ${seats.left} 座。`);
      } else {
        bits.push(`现在建造要花：${costText(buildCost(state, type))}。`);
        const quota = anchorQuota(state, type);
        if (quota && quota.left != null) bits.push(`还能放 ${quota.left} 座。`);
        else if (quota) bits.push(`扩建点不限座数，但越铺越贵：已经放了 ${quota.used} 座。`);
      }
    }
    const selected = state.sel?.kind === "board" ? state.buildings.find((b) => b.uid === state.sel.uid) : null;
    if (selected) {
      const link = supplyLink(state, selected);
      if (link && !link.connected) bits.unshift(strings.marks.dry);
      if (canUpgrade(state, selected)) bits.push(`升级要花：${costText(upgradeCost(state, selected.type))}。`);
    }
  }

  let sub = bits.filter(Boolean).join("");
  // 做出砖、还没炼出青铜：直接把"青铜怎么来"说清楚，别让玩家靠猜
  if (!sub && (state.producedTotal?.brick || 0) > 0 && !(state.producedTotal?.bronze || 0)) {
    sub = g.bronzeHint;
  }
  const note = state.note && strings.notes[state.note];
  if (!sub && note && note !== main) sub = note;
  if (!sub && hint) sub = hint;
  return { main, sub };
}

function selectedText(id) {
  return `${buildingBrief(id)}${buildingDetail(id)}`;
}

export function terrainHint(state, x, y) {
  if (onPath(state, x, y)) return "这是敌人走的路。";
  return "";
}
