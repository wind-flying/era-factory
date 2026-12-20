/**
 * 渲染冒烟测试：给 main.js 一套最小的假 DOM，直接把一局开到棋盘上并渲染一次。
 * 目的不是查像素，而是拦住"某个格子上没有建筑却去读 uid"这类一开局就崩的错。
 */
import assert from "node:assert/strict";
import test from "node:test";

function stubDom(seed) {
  const app = {
    innerHTML: "",
    addEventListener() {},
    removeEventListener() {},
    querySelector(sel) {
      if (sel === ".stage") return { clientWidth: 900, clientHeight: 600 };
      return null;
    },
    querySelectorAll() {
      return [];
    },
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    getBoundingClientRect() {
      return { width: 900, height: 600, top: 0, left: 0 };
    },
  };
  const store = new Map();
  globalThis.window = {
    innerWidth: 1200,
    innerHeight: 760,
    devicePixelRatio: 1,
    addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  };
  globalThis.document = {
    querySelector: () => app,
    querySelectorAll: () => [],
    addEventListener() {},
    createElement: () => ({ style: {}, appendChild() {}, classList: { add() {} } }),
    body: app,
    documentElement: app,
  };
  globalThis.localStorage = window.localStorage;
  globalThis.location = { search: `?seed=${seed}`, href: "http://localhost/", hash: "" };
  return app;
}

test("带 seed 打开页面能直接把一局渲染出来，不抛错", async () => {
  const app = stubDom(7);
  await import("../src/ui/main.js");
  const html = app.innerHTML;
  assert.ok(html.includes('class="shell'), "没有渲染出对局界面");
  assert.ok(html.includes('class="stockbar'), "库存条没渲染");
  assert.ok(html.includes("board"), "棋盘没渲染");
  assert.ok(!html.includes("undefined"), "界面里出现了 undefined");
  assert.ok(!html.includes("NaN"), "界面里出现了 NaN");
});
