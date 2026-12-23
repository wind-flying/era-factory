import test from "node:test";
import assert from "node:assert/strict";
import { bookGroups, bookHtml } from "../src/ui/book.js";
import { buildings } from "../src/data/content.js";
import { createRun, scoreOffer } from "../src/sim/engine.js";

const field = {
  w: 8,
  h: 7,
  path: [
    { x: 0, y: 6 },
    { x: 1, y: 6 },
    { x: 2, y: 6 },
    { x: 3, y: 6 },
    { x: 4, y: 6 },
    { x: 5, y: 6 },
    { x: 5, y: 5 },
    { x: 6, y: 5 },
    { x: 7, y: 5 },
  ],
  nodes: [
    { type: "wood", x: 0, y: 5 },
    { type: "stone", x: 2, y: 5 },
  ],
};

test("图鉴列出所有非固定建筑的配方，未解锁的也写清楚要什么出什么", () => {
  const state = createRun(1, { layout: field });
  const groups = bookGroups(state);
  const rows = groups.flatMap((g) => g.rows);
  const furnace = rows.find((r) => r.id === "furnace");
  assert.ok(furnace, "砖炉必须在图鉴里");
  assert.match(furnace.io, /铜/);
  assert.match(furnace.io, /锡/);
  assert.match(furnace.io, /青铜/);
  assert.equal(furnace.own, false);
  const oil = rows.find((r) => r.id === "oilfield");
  assert.match(oil.io, /石油|抽油机/);
  assert.doesNotMatch(rows.map((r) => r.io).join(""), /undefined|—$/);
  for (const def of Object.values(buildings)) {
    if (!def.id || def.fixed) continue;
    assert.ok(rows.some((r) => r.id === def.id), `${def.id} 漏了`);
  }
});

test("图鉴 HTML 可点关闭，且不出现 undefined", () => {
  const state = createRun(2, { layout: field });
  const html = bookHtml(state);
  assert.match(html, /配方/);
  assert.match(html, /data-act="book-close"/);
  assert.doesNotMatch(html, /undefined|NaN/);
  // 本时代算倍率的那条要能看出来，且不跟"没解锁"混在一起
  assert.match(html, /算倍率/);
  // 倍率要在图鉴里说清楚，不能只留一个"1 倍"的标签
  assert.match(html, /倍率：砖 每 6 个多 1 倍，最多 2 倍/);
  assert.match(html, /普通配方不翻倍/);
  assert.doesNotMatch(html, /\{key\}|\{step\}|\{cap\}|\{now\}/);
});

test("只要铜锡资源卡到手，就算还没产出也能拿到砖炉图纸", () => {
  const state = createRun(3, { layout: field });
  state.era = 1;
  const before = scoreOffer(state, buildings.furnace);
  assert.equal(before, -1);
  state.seenMaterials = ["copper", "tin", "brick"];
  assert.ok(scoreOffer(state, buildings.furnace) >= 0);
});
