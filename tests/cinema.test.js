/**
 * 表现层文案与动画参数的测试。
 * 重绘会把整棵 DOM 换掉，所以动画必须带"已经过去多久"的负延迟，
 * 否则每帧从头播一次，玩家会看到一直闪。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { dayLine, popText, raidBanner } from "../src/ui/cinema.js";

function fakeState(over = {}) {
  return { day: 3, stock: { wood: 8, food: 12 }, coreHp: 34, wave: { count: 2 }, ...over };
}

test("跳出来的数字只有数字，不带材料名", () => {
  assert.equal(popText(8), "+8");
  assert.equal(popText(-3), "-3");
});

test("结算短条最多报三项，其余折成等 N 项", () => {
  const line = dayLine(fakeState({ stock: { wood: 8, food: 12, stone: 4, clay: 2, sand: 1 } }), {
    day: 2,
    before: {},
    hpBefore: 34,
  });
  assert.equal(line.head, "第 2 天");
  assert.ok(line.body.includes("等 2 项"), line.body);
  assert.ok(!line.body.includes("沙子"), line.body);
});

test("结算短条带上剩余生命，受伤时换颜色", () => {
  const safe = dayLine(fakeState(), { day: 3, before: {}, hpBefore: 34 });
  assert.ok(safe.body.includes("剩 34"), safe.body);
  assert.equal(safe.tone, "good");
  const hurt = dayLine(fakeState(), { day: 3, before: {}, hpBefore: 42 });
  assert.ok(hurt.body.includes("挨了 8"), hurt.body);
  assert.equal(hurt.tone, "bad");
});

test("来袭横幅带负延迟，重绘时接着放而不是重播", () => {
  const html = raidBanner(fakeState(), 140);
  assert.ok(html.includes("animation-delay:-140ms"), html);
  assert.ok(html.includes("来袭 2 只"), html);
});
