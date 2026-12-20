/**
 * 资源平衡的守门测试。
 * 资源种类会一路涨到十几种，靠人眼看肯定漏；这里把"每种材料必须有来处、有去处"写成硬约束。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { buildings, eras, materials, run } from "../src/data/content.js";

function producedBy() {
  const out = {};
  const add = (mat, id) => {
    if (!mat) return;
    (out[mat] = out[mat] || []).push(id);
  };
  for (const [id, def] of Object.entries(buildings)) {
    for (const o of def.node?.outs || []) add(o.material, id);
    for (const o of def.produce?.outs || []) add(o.material, id);
    if (def.recipe?.output) add(def.recipe.output.material, id);
    if (def.pump) add(def.pump.material, id);
  }
  return out;
}

function consumedBy() {
  const out = {};
  const add = (mat, id) => {
    if (!mat) return;
    (out[mat] = out[mat] || []).push(id);
  };
  for (const [id, def] of Object.entries(buildings)) {
    for (const mat of Object.keys(def.cost || {})) add(mat, id);
    for (const mat of Object.keys(def.costWhenCollected?.cost || {})) add(mat, id);
    for (const mat of def.recipe?.primary?.materials || []) add(mat, id);
    for (const mat of def.recipe?.side?.materials || []) add(mat, id);
    for (const mat of def.recipe?.alt?.primary?.materials || []) add(mat, id);
    if (def.recipe?.besideBonus?.material) add(def.recipe.besideBonus.material, id);
    if (def.ammo) add(def.ammo, id);
    if (def.labor) add(def.labor.material, id);
    if (def.drive) add(def.drive.material, id);
    if (def.boiler) add(def.boiler.material, id);
    if (def.upkeep) for (const mat of Object.keys(def.upkeep)) add(mat, id);
  }
  return out;
}

test("每种材料都有产出源，没有凭空出现的材料", () => {
  const src = producedBy();
  const orphans = Object.keys(materials).filter((m) => !(src[m] || []).length);
  assert.deepEqual(orphans, [], `这些材料拿不到：${orphans.join("、")}`);
});

test("每种材料都有消耗点，没有只进不出的死资源", () => {
  const sink = consumedBy();
  const dead = Object.keys(materials).filter((m) => !(sink[m] || []).length);
  assert.deepEqual(dead, [], `这些材料没人要：${dead.join("、")}`);
});

test("每个时代的代表材料、升级材料、弹药都是真材料", () => {
  for (const era of eras) {
    assert.ok(materials[era.keyMaterial], `${era.name} 的代表材料 ${era.keyMaterial} 不存在`);
    assert.ok(materials[era.upgradeMaterial], `${era.name} 的升级材料 ${era.upgradeMaterial} 不存在`);
    assert.ok(materials[era.towerAmmo], `${era.name} 的弹药 ${era.towerAmmo} 不存在`);
  }
});

test("每代的代表材料都真有消耗点，不会只涨不用", () => {
  const sink = consumedBy();
  for (const era of eras) {
    assert.ok((sink[era.keyMaterial] || []).length, `${era.name} 的代表材料没有消耗点`);
  }
});

test("建造花费、配方材料、胜利条件里不出现未定义的材料", () => {
  const known = new Set(Object.keys(materials));
  const bad = [];
  for (const [id, def] of Object.entries(buildings)) {
    const mats = [
      ...Object.keys(def.cost || {}),
      ...Object.keys(def.costWhenCollected?.cost || {}),
      ...(def.recipe?.primary?.materials || []),
      ...(def.recipe?.side?.materials || []),
      ...(def.recipe?.alt?.primary?.materials || []),
      ...(def.node?.outs || []).map((o) => o.material),
      ...(def.produce?.outs || []).map((o) => o.material),
      def.recipe?.output?.material,
      def.pump?.material,
    ].filter(Boolean);
    for (const m of mats) if (!known.has(m)) bad.push(`${id}:${m}`);
  }
  for (const m of Object.keys(run.win?.collect || {})) if (!known.has(m)) bad.push(`win:${m}`);
  for (const m of run.win?.produced || []) if (!known.has(m)) bad.push(`win:${m}`);
  assert.deepEqual(bad, [], `这些地方用了不存在的材料：${bad.join("、")}`);
});

test("扩建点、工坊的造价里保留旧材料，早期资源不会进新代就废", () => {
  for (const era of eras.slice(1)) {
    const anchor = buildings[era.anchor];
    assert.ok(anchor, `${era.name} 缺少扩建点定义`);
    const cost = Object.keys(anchor.cost || {});
    assert.ok(cost.length >= 2, `${anchor.name} 只花一种材料，旧资源容易被架空`);
  }
});
