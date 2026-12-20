/**
 * 过回合的表现层：逐座建筑跳数字、当日结算短条、来袭横幅。
 * 只拼文案和片段，不改对局状态。
 */
import { materials, strings } from "../data/content.js";

/**
 * 资源分档。数字只按这几档上色，不按十八种材料各来一色，
 * 否则画面会变成调色盘，玩家反而看不出哪个是这一代的关键材料。
 */
const TIER = {
  food: "raw",
  wood: "raw",
  stone: "raw",
  clay: "raw",
  sand: "raw",
  gravel: "raw",
  copper: "raw",
  tin: "raw",
  iron: "raw",
  coal: "raw",
  oil: "raw",
  brick: "made",
  pottery: "made",
  steel: "made",
  aluminum: "made",
  bronze: "mix",
  stainless: "mix",
  polyethylene: "new",
  pvc: "new",
};

export function tierOf(material) {
  return TIER[material] || "made";
}

/** 一座建筑跳出来的那个数。名字交给格子里的图标，数字只管大、只管理解成"多了多少"。 */
export function popText(amount) {
  return amount > 0 ? `+${amount}` : `${amount}`;
}

/** 一天的库存变化，进账在前、多的在前，方便一行写完。 */
export function diffStock(before, after) {
  const out = [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const key of keys) {
    const delta = (after?.[key] || 0) - (before?.[key] || 0);
    if (!delta) continue;
    out.push({ material: key, name: materials[key]?.name || key, amount: delta });
  }
  out.sort((a, b) => b.amount - a.amount);
  return out;
}

/**
 * 当日结算短条：一天结束贴着盘面滚一行字，不挡操作、不盖棋盘。
 * 素材多的时候只报前三项，其余折成"等 N 项"，避免这条越来越长。
 */
export function dayLine(state, stats = {}) {
  const gains = diffStock(stats.before || {}, state.stock || {}).filter((g) => g.amount > 0);
  const head = strings.settle.day(stats.day ?? state.day);
  const bits = gains.slice(0, 3).map((g) => `${g.name} +${g.amount}`);
  if (gains.length > 3) bits.push(strings.settle.more(gains.length - 3));
  if (!bits.length) bits.push(strings.settle.nothing);
  const hpBefore = typeof stats.hpBefore === "number" ? stats.hpBefore : state.coreHp;
  const lost = hpBefore - state.coreHp;
  bits.push(lost > 0 ? `${strings.settle.hurt}${lost} · ${strings.settle.left}${state.coreHp}` : `${strings.settle.left}${state.coreHp}`);
  return { head, body: bits.join(" · "), tone: lost > 0 ? "bad" : "good" };
}

/** 敌人来袭的横幅，不挡操作，自己会走。 */
export function raidBanner(state, ageMs = 0) {
  return `<div class="raid" style="animation-delay:-${Math.max(0, Math.round(ageMs))}ms"><b>${strings.settle.incoming}</b><span>${strings.settle.incomingSub(state.day, state.wave?.count || 1)}</span></div>`;
}
