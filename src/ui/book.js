/**
 * 配方图鉴。玩家不该靠猜"什么能造出青铜"：
 * 没解锁的建筑也把「要什么、出什么」写清楚，能提前规划摆法。
 * 纯函数，只读数据和对局状态。
 */
import { buildingBrief, buildings, costText, eras, materials, strings } from "../data/content.js";

const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function matName(id) {
  return materials[id]?.name || id;
}

function outsText(outs) {
  return (outs || []).map((o) => `${matName(o.material)} ${o.amount}`).join(" · ");
}

function inputText(recipe) {
  const bits = [];
  const label = (part) => (part?.materials || []).map((m) => `${matName(m)} ${part.consume}`).join(" + ");
  if (recipe.primary) bits.push(label(recipe.primary));
  if (recipe.side) bits.push(`侧口 ${label(recipe.side)}`);
  if (recipe.alt?.primary) bits.push(`或 ${label(recipe.alt.primary)}`);
  return bits.filter(Boolean).join(" / ");
}

/** 图鉴的三组：采集、加工、其它。 */
export function bookGroups(state) {
  const owned = new Set(state.blueprints || []);
  const key = eras[state.era]?.keyMaterial;
  const gather = [];
  const craft = [];
  const other = [];
  for (const def of Object.values(buildings)) {
    if (!def.id || def.fixed) continue;
    const row = { id: def.id, name: def.name, own: owned.has(def.id), key: false, pay: def.cost ? costText(def.cost) : "" };
    if (def.node) {
      const io = def.node.outs?.length
        ? `产出 ${outsText(def.node.outs)}`
        : def.pump
          ? `就近采 ${matName(def.pump.material)} ${def.pump.amount}`
          : buildingBrief(def.id);
      gather.push({ ...row, key: def.node.outs?.some((o) => o.material === key), io });
    } else if (def.recipe) {
      const out = def.recipe.output;
      craft.push({
        ...row,
        key: out.material === key,
        io: `${inputText(def.recipe) || "—"} → ${matName(out.material)} ${out.base}`,
      });
    } else if (def.produce?.outs?.length) {
      other.push({
        ...row,
        key: def.produce.outs.some((o) => o.material === key),
        io: `产出 ${outsText(def.produce.outs)}`,
      });
    } else if (def.pump) {
      other.push({ ...row, io: `就近采 ${matName(def.pump.material)} ${def.pump.amount}` });
    } else {
      other.push({ ...row, io: buildingBrief(def.id) });
    }
  }
  return [
    { title: strings.book.gather, rows: gather },
    { title: strings.book.craft, rows: craft },
    { title: strings.book.other, rows: other },
  ];
}

/** 倍率一句话说清：哪种材料、多少个加一倍、上限多少。 */
function noteText(state) {
  const economy = eras[state.era].economy || {};
  const key = matName(eras[state.era].keyMaterial);
  return strings.book.mult
    .replaceAll("{key}", key)
    .replace("{step}", economy.stockStep ?? 1)
    .replace("{cap}", economy.multCap ?? 1)
    .replace("{now}", state.morningMult ?? 1);
}

export function bookHtml(state) {
  const groups = bookGroups(state)
    .map(
      (g) => `<section>
      <h3>${g.title}</h3>
      <ul>${g.rows
        .map(
          (r) =>
            `<li class="${r.own ? "own" : "locked"}${r.key ? " key" : ""}"><b>${r.name}</b>${r.io ? `<span>${r.io}</span>` : ""}${r.pay ? `<span class="pay">花 ${r.pay}</span>` : ""}${
              r.key ? `<em class="k">${strings.keyMark}</em>` : r.own ? "" : `<em>${strings.book.locked}</em>`
            }</li>`,
        )
        .join("")}</ul>
    </section>`,
    )
    .join("");
  return `<div class="book" data-act="book-close">
    <div class="bookpanel" role="dialog" aria-label="${strings.book.title}">
      <header><b>${strings.book.title}</b><button type="button" class="act quiet" data-act="book-close">${strings.book.close}</button></header>
      <div class="bookbody">${groups}</div>
      <p class="booknote">${esc(noteText(state))}</p>
    </div>
  </div>`;
}
