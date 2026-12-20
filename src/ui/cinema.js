/**
 * 结算播片。每过一天先放一张收成卡，数字一行一行砸出来，
 * 敌人来袭时压一条横幅，最后再落一张当日结算卡。
 * 只做表现，不改对局状态。
 */
import { buildings, materials, strings } from "../data/content.js";

const ORDER = ["wood", "stone", "clay", "sand", "gravel", "copper", "tin", "iron", "coal", "oil", "steel", "aluminium"];

/** 拿一天的库存变化算收成。正数是进账，负数是消耗。 */
export function diffStock(before, after) {
  const out = [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const key of keys) {
    const delta = (after?.[key] || 0) - (before?.[key] || 0);
    if (!delta) continue;
    out.push({ material: key, name: materials[key]?.name || key, amount: delta });
  }
  out.sort((a, b) => {
    const ia = ORDER.indexOf(a.material);
    const ib = ORDER.indexOf(b.material);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return out;
}

/** 结算卡上的几行字。纯函数，方便测。 */
export function settleRows(state, stats = {}) {
  const gains = diffStock(stats.before || {}, state.stock || {});
  const rows = [];
  const up = gains.filter((g) => g.amount > 0);
  const down = gains.filter((g) => g.amount < 0);

  rows.push({
    label: strings.settle.income,
    value: up.length ? up.map((g) => `${g.name} +${g.amount}`).join(" · ") : strings.settle.nothing,
    tone: up.length ? "good" : "flat",
  });

  if (down.length) {
    rows.push({
      label: strings.settle.spend,
      value: down.map((g) => `${g.name} ${g.amount}`).join(" · "),
      tone: "flat",
    });
  }

  const hpBefore = typeof stats.hpBefore === "number" ? stats.hpBefore : state.coreHp;
  const lost = hpBefore - state.coreHp;
  rows.push({
    label: strings.settle.core,
    value: lost > 0 ? `${strings.settle.hurt}${lost} · ${strings.settle.left}${state.coreHp}` : `${strings.settle.safe} · ${strings.settle.left}${state.coreHp}`,
    tone: lost > 0 ? "bad" : "good",
  });

  const wave = state.wave?.count || 0;
  rows.push({
    label: strings.settle.raid,
    value: wave
      ? `${strings.settle.incomingShort}${wave} · ${stats.kills ? `${strings.settle.kill}${stats.kills}` : strings.settle.broke}`
      : strings.settle.noRaid,
    tone: stats.kills ? "good" : wave ? "bad" : "flat",
  });

  if (state.starvedToday) {
    rows.push({ label: strings.settle.starve, value: strings.settle.starveText(state.starvedToday), tone: "bad" });
  }
  return rows;
}

function rowHtml(row, i) {
  return `<li class="srow ${row.tone}" style="--i:${i}"><span class="slabel">${row.label}</span><span class="svalue">${row.value}</span></li>`;
}

/** 收成卡：一天开始，把今天的进账一行一行砸出来。 */
export function gainCard(state, stats = {}) {
  const gains = diffStock(stats.before || {}, state.stock || {}).filter((g) => g.amount > 0);
  const rows = gains.length
    ? gains.map((g, i) => `<li class="grow" style="--i:${i}"><span class="gname">${g.name}</span><span class="gnum">+${g.amount}</span></li>`).join("")
    : `<li class="grow empty" style="--i:0"><span class="gname">${strings.settle.nothing}</span></li>`;
  const day = stats.day ?? state.day;
  const mult = stats.mult ?? state.morningMult;
  return `<div class="cine-card gain" data-cutin="gain">
    <p class="ckicker">${strings.settle.day(day)}</p>
    <p class="cmult">${strings.settle.mult(mult)}</p>
    <ul class="grows">${rows}</ul>
    <p class="chint">${strings.settle.tap}</p>
  </div>`;
}

/** 结算卡：这一天收了多少、掉了多少血、来了几波。 */
export function reportCard(state, stats = {}) {
  const rows = settleRows(state, stats);
  const picks = (state.offers || []).filter((o) => buildings[o.type]).slice(0, 3).map((o) => buildings[o.type].name);
  const offers = picks.length ? `<p class="coffer">${strings.settle.offer}${picks.join("、")}</p>` : "";
  const day = stats.day ?? state.day;
  return `<div class="cine-card report" data-cutin="report">
    <p class="ckicker">${strings.settle.reportDay(day)}</p>
    <ul class="srows">${rows.map(rowHtml).join("")}</ul>
    ${offers}
    <button type="button" class="act" data-act="cutin-go">${strings.settle.go}</button>
  </div>`;
}

/** 敌人来袭的横幅，不挡操作，自己会走。 */
export function raidBanner(state) {
  return `<div class="raid"><b>${strings.settle.incoming}</b><span>${strings.settle.incomingSub(state.day, state.wave?.count || 1)}</span></div>`;
}
