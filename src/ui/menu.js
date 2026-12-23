/**
 * 开局菜单。显示标题、续上一局、设置和一段玩法说明。
 * 这里只产出 HTML，点击由 main.js 统一处理。
 */
import { BUILD, eras, strings } from "../data/content.js";
import { summary } from "../sim/save.js";

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function stamp(at) {
  if (!at) return "";
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function resumeBlock(resume) {
  if (!resume?.ok) return "";
  const s = summary(resume.state);
  if (!s) return "";
  return `<button type="button" class="menu-act wide" data-menu="resume">
    <strong>继续上一局</strong>
    <em>第${s.day}天 · ${esc(s.eraName)} · ${s.buildingCount}座建筑${resume.at ? ` · ${stamp(resume.at)}` : ""}</em>
  </button>`;
}

export function menuHtml({ resume = null, settings, note = "" } = {}) {
  const sound = settings?.sound ? "声音：开" : "声音：关";
  const speed = settings?.fast ? "结算动画：快" : "结算动画：正常";
  const eraNames = eras.map((e) => e.name).join("、");
  return `<div class="menu">
    <div class="menu-card">
      <p class="kicker">一局可以打完的建造对局</p>
      <h1>${esc(strings.title)}</h1>
      <p class="lede">摆下建筑，供给只走邻格，产出决定下一轮能拿到什么。</p>
      ${note ? `<p class="menu-note">${esc(note)}</p>` : ""}
      <div class="menu-main">
        ${resumeBlock(resume)}
        <button type="button" class="menu-act wide${resume?.ok ? "" : " primary"}" data-menu="new"><strong>开始新局</strong><em>${resume?.ok ? "另起一局，旧的存档会被覆盖" : "从石器时代的一天开始"}</em></button>
      </div>
      <div class="menu-settings">
        <button type="button" class="menu-toggle" data-menu="sound" aria-pressed="${settings?.sound ? "true" : "false"}">${esc(sound)}</button>
        <button type="button" class="menu-toggle" data-menu="fast" aria-pressed="${settings?.fast ? "true" : "false"}">${esc(speed)}</button>
      </div>
      <details class="menu-help">
        <summary>怎么玩</summary>
        <ul>
          <li>一回合里：放置、结算、若有敌人则战斗、然后解锁一张图纸。</li>
          <li>建造范围从基地和来路周围 1 格开始，扩建点按自己的形状扩大它，可以一层接一层往外接。</li>
          <li>扩建点的范围里站了建筑就定住，这一回合搬不动。</li>
          <li>结算时，建造范围内的产出才收进库存；范围外的留在格子上。</li>
          <li>工坊从正面的格子拿材料，侧面是左右邻格。旁边要有粮食才开工。</li>
          <li>库存攒够本时代的代表材料，倍率就更高。倍率只让哨塔和投石台打更多次，高炉在铁够多时也能一次多做。普通配方不翻倍。</li>
          <li>来路上的农田会让经过的敌人受伤。所有农田对同一个敌人合计最多打掉它最大生命的一半，剩下的要靠投石台或哨塔。</li>
          <li>哨塔每射一次花 1 个本时代金属，从库存扣。库存没有就不射。投石台不花材料。</li>
          <li>资源点放下之后随时能挪。扩建点不限座数，铺得越多越贵。</li>
          <li>时代依次是${esc(eraNames)}。做出新代表材料后，可以点按钮进入下一时代。</li>
          <li>不锈钢和聚氯乙烯都做过之后，同一天收进不锈钢 12、聚氯乙烯 8 就赢。</li>
        </ul>
        <p class="keys">版本 ${esc(BUILD)} · 回车结算 · R 旋转 · U 收回 · Esc 打开菜单</p>
      </details>
    </div>
  </div>`;
}
