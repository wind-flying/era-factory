/**
 * 邻坊的内容。规则在 src/sim/engine.js。
 * 建筑功能句由字段生成，不另写形容。
 */

export const materials = {
  millet: { name: "粟" },
  wood: { name: "薪" },
  stone: { name: "石" },
  ore: { name: "矿" },
  coal: { name: "炭" },
  ingot: { name: "锭" },
};

export const terrains = {
  plain: { name: "空地" },
  path: { name: "来路" },
};

export const eras = [
  {
    id: "rough",
    name: "粗作",
    capabilities: [],
    economy: { stockStep: 6, multCap: 2, multAdd: 0 },
  },
  {
    id: "smelt",
    name: "冶事",
    capabilities: ["side-port", "batch"],
    economy: { stockStep: 4, multCap: 4, multAdd: 0 },
    trigger: { material: "ingot", amount: 1 },
    choices: ["blast", "coke", "barn"],
    choiceCount: 3,
  },
];

const ingotCatalyst = {
  port: "side",
  requires: "side-port",
  options: {
    wood: { per: 8, add: 1, cap: 1 },
    coal: { per: 4, add: 1, cap: 3 },
  },
};

export const buildings = {
  core: {
    id: "core",
    name: "坊核",
    place: "core",
    facing: false,
    fixed: true,
    maxCount: 1,
  },
  hedge: {
    id: "hedge",
    name: "谷篱",
    place: "plain-or-path",
    facing: false,
    maxCount: 3,
    produce: { outs: [{ material: "millet", amount: 3 }] },
    pathEffect: { damage: 5 },
    offer: {
      affinity: { millet: 0.2 },
      starvedWeight: 6,
      minScore: 8,
      reasons: [{ if: "always", text: "邻格缺粟，或来路上还需要伤害。" }],
    },
  },
  wood: {
    id: "wood",
    name: "薪点",
    place: "plain",
    facing: false,
    maxCount: 1,
    node: { eraTier: 0, outs: [{ material: "wood", amount: 2 }] },
  },
  stone: {
    id: "stone",
    name: "石点",
    place: "plain",
    facing: false,
    maxCount: 1,
    node: { eraTier: 0, outs: [{ material: "stone", amount: 2 }] },
  },
  coal: {
    id: "coal",
    name: "炭点",
    place: "plain",
    facing: false,
    maxCount: 1,
    node: { eraTier: 0, outs: [{ material: "coal", amount: 2 }] },
  },
  ore: {
    id: "ore",
    name: "矿点",
    place: "plain",
    facing: false,
    maxCount: 1,
    node: { eraTier: 1, outs: [{ material: "ore", amount: 2 }] },
  },
  hut: {
    id: "hut",
    name: "收集小屋",
    place: "plain",
    facing: false,
    maxCount: 2,
    collect: { radius: 3 },
    offer: {
      affinity: {},
      uncoveredWeight: 5,
      needsPlaced: "hut",
      minScore: 8,
      reasons: [{ if: "always", text: "还有产出在收集范围外。" }],
    },
  },
  span: {
    id: "span",
    name: "扩程",
    place: "plain",
    facing: false,
    maxCount: 1,
    collectRelay: { radius: 2 },
    offer: {
      affinity: {},
      uncoveredWeight: 6,
      needsPlaced: "hut",
      minScore: 8,
      reasons: [{ if: "always", text: "要接在已有收集范围上，才能再盖一圈。" }],
    },
  },
  kiln: {
    id: "kiln",
    name: "石灶",
    place: "plain",
    facing: true,
    maxCount: 1,
    aim: { materials: ["stone"] },
    labor: { material: "millet", amount: 1 },
    recipe: {
      order: 2,
      scale: "ingot",
      multCap: 2,
      primary: { port: "front", materials: ["stone"], consume: 1 },
      output: { material: "ingot", base: 1 },
      catalyst: ingotCatalyst,
    },
    offer: {
      affinity: { stone: 2 },
      minScore: 4,
      reasons: [{ if: "always", text: "石已经产出。" }],
    },
  },
  blast: {
    id: "blast",
    name: "高炉",
    place: "plain",
    facing: true,
    maxCount: 1,
    minEra: 1,
    tags: ["era-choice"],
    aim: { materials: ["ore"] },
    labor: { material: "millet", amount: 1 },
    recipe: {
      order: 2,
      scale: "ingot",
      primary: { port: "front", materials: ["ore"], consume: 1 },
      output: { material: "ingot", base: 1 },
      catalyst: ingotCatalyst,
      pace: "surge",
      batch: { requires: "batch", minMult: 2, inputAtLeast: 4, extraConsume: 1, bonus: 1 },
    },
    offer: {
      affinity: { ore: 2 },
      minScore: 8,
      reasons: [{ if: "always", text: "矿已经产出。" }],
    },
  },
  coke: {
    id: "coke",
    name: "炭窑",
    place: "plain",
    facing: true,
    maxCount: 1,
    minEra: 1,
    tags: ["era-choice"],
    aim: { materials: ["wood"] },
    recipe: {
      order: 1,
      scale: "none",
      primary: { port: "front", materials: ["wood"], consume: 1 },
      output: { material: "coal", base: 2 },
    },
    offer: {
      affinity: { wood: 1.2 },
      minScore: 8,
      reasons: [{ if: "always", text: "薪已经产出。" }],
    },
  },
  barn: {
    id: "barn",
    name: "谷廪",
    place: "plain",
    facing: true,
    maxCount: 1,
    minEra: 1,
    tags: ["era-choice"],
    aim: { materials: ["millet"] },
    aura: { material: "millet", per: 4, add: 2, cap: 2, range: 1 },
    recipe: {
      order: 1,
      scale: "none",
      counts: false,
      primary: { port: "front", reach: 2, materials: ["millet"], consume: 2 },
      output: { material: "millet", base: 2 },
    },
    offer: {
      affinity: { millet: 0.4 },
      minScore: 10,
      reasons: [{ if: "always", text: "粟已经产出。" }],
    },
  },
  relay: {
    id: "relay",
    name: "枢桩",
    place: "plain",
    facing: false,
    maxCount: 1,
    relay: { radius: 2 },
    offer: {
      affinity: {},
      isolatedWeight: 8,
      starvedWeight: 5,
      minScore: 8,
      reasons: [{ if: "always", text: "有工坊够不到要取的格子。" }],
    },
  },
  tower: {
    id: "tower",
    name: "哨塔",
    place: "plain-or-path",
    facing: true,
    maxCount: 1,
    aim: { materials: ["ingot"] },
    military: { range: 2, damage: 13, ammo: "ingot", port: "front", upkeep: 0.75 },
    offer: {
      affinity: { ingot: 3 },
      minScore: 4,
      scaleWith: "highStock",
      scaleAt: 4,
      scaleWeight: 6,
      reasons: [
        { if: "mult<4", text: "锭势 ×{mult}。射击次数等于锭势。开战消耗端口上 75% 的锭。" },
        { if: "always", text: "锭势 ×{mult}。射击次数等于锭势。端口朝向有锭的格子，射程 2。" },
      ],
    },
  },
};

export const run = {
  ticksPerDay: 4,
  maxDays: 8,
  openingSafeDays: 1,
  coreHp: 42,
  winIngot: 20,
  offerCount: 2,
  enemyAttack: 20,
  board: { w: 8, h: 7, minPath: 8, maxPath: 11, nodeGap: 4 },
  startNodes: ["wood", "stone"],
  eraSpawns: { 1: ["coal", "ore"] },
  startingHand: ["hut", "hedge"],
  waves: [
    { minDay: 4, minToday: 0, count: 5, hp: 18 },
    { minToday: 8, count: 2, hp: 12 },
    { minToday: 0, count: 1, hp: 8 },
  ],
};

const PORT = { front: "正面邻格", side: "侧面邻格", any: "邻格" };

function outsText(outs) {
  return outs.map((o) => `${materials[o.material].name} ${o.amount}`).join("、");
}

function recipeText(def) {
  const recipe = def.recipe;
  const bits = [];
  const reach = recipe.primary.reach > 1 ? `最远 ${recipe.primary.reach} 格` : PORT[recipe.primary.port];
  const mats = recipe.primary.materials.map((m) => materials[m].name).join("或");
  bits.push(`${reach}取${mats} ${recipe.primary.consume}`);
  if (def.labor) bits.push(`邻格取${materials[def.labor.material].name} ${def.labor.amount}`);
  if (recipe.scale === "ingot" && recipe.pace === "surge") {
    bits.push(`未批量时产出${materials[recipe.output.material].name} ${recipe.output.base}，不乘锭势`);
  } else if (recipe.scale === "ingot") {
    const cap = recipe.multCap != null ? `，上限 ×${recipe.multCap}` : "";
    bits.push(`产出${materials[recipe.output.material].name} ${recipe.output.base} × 早晨锭势${cap}`);
  } else {
    bits.push(`产出${materials[recipe.output.material].name} ${recipe.output.base}`);
  }
  if (recipe.batch) {
    const batch = recipe.batch;
    bits.push(
      `有批量能力、锭势 ≥ ×${batch.minMult}、主料 ≥ ${batch.inputAtLeast} 时再消耗 ${batch.extraConsume}，产出改为 ${recipe.output.base} × 锭势 + ${batch.bonus} × 锭势`,
    );
  }
  if (recipe.catalyst) {
    const opts = Object.entries(recipe.catalyst.options)
      .map(([m, o]) => `${materials[m].name}每 ${o.per} 加 ${o.add}，最多 ${o.cap} 档`)
      .join("；");
    bits.push(`有侧向能力时，侧面${opts}，加成再 × 锭势`);
  }
  if (def.aura) {
    const aura = def.aura;
    bits.push(
      `半径 ${aura.range} 内，自身每有${materials[aura.material].name} ${aura.per}，邻格工坊 +${aura.add}，最多 ${aura.cap} 档`,
    );
  }
  if (recipe.counts === false) bits.push("这次搬运不计入当日产量");
  return `${bits.join("。")}。`;
}

export function buildingText(id) {
  const def = buildings[id];
  if (!def) return "";
  if (def.fixed) return `敌人到达时按剩余生命造成伤害，最多 ${run.enemyAttack}。到 0 则失败。`;
  const bits = [];
  if (def.node) {
    bits.push(`每拍产出${outsText(def.node.outs)}。纪元 ${def.node.eraTier} 的资源点`);
    bits.push(`结算前可挪。结算后，当前纪元大于 ${def.node.eraTier} 才能再挪到空地`);
  }
  if (def.produce) bits.push(`每拍产出${outsText(def.produce.outs)}`);
  if (def.pathEffect) bits.push(`放在来路上时，敌人经过受到 ${def.pathEffect.damage} 点伤害`);
  if (def.collect) {
    bits.push(`半径 ${def.collect.radius}。结算时，范围内的资源进入这栋建筑`);
    bits.push("范围外的留在原地，不进库存");
  }
  if (def.collectRelay) {
    bits.push(`自身已在收集范围内时，再覆盖半径 ${def.collectRelay.radius}`);
    bits.push("自身不在范围内则不覆盖");
  }
  if (def.relay) bits.push(`半径 ${def.relay.radius} 内的格子互相算作邻接`);
  if (def.recipe) return `${bits.join("。")}${bits.length ? "。" : ""}${recipeText(def)}`;
  if (def.military) {
    const mil = def.military;
    const pct = Math.round((mil.upkeep ?? 0) * 100);
    bits.push(`正面邻格取${materials[mil.ammo].name}`);
    bits.push(`开战消耗该格存量的 ${pct}%`);
    bits.push(`射击次数等于早晨锭势。射程 ${mil.range}，每发伤害 ${mil.damage}`);
  }
  return `${bits.join("。")}。`;
}

export const strings = {
  title: "邻坊",
  days: ["", "第一日", "第二日", "第三日", "第四日", "第五日", "第六日", "第七日", "第八日", "第九日"],
  start: "结算",
  undo: "收回",
  rotate: "旋转",
  take: "收下",
  adopt: "采用",
  again: "再来一季",
  speed: "快进",
  slow: "原速",
  notes: {
    towerDry: "哨塔端口上没有锭，本场射击次数为 0。",
    starved: "有工坊邻格没有粟，这一拍没有开工。",
    noIngot: "没有产出锭。正面要朝向有原料的格子。",
    eraUp: "进入冶事。锭势按每 4 锭一档计算，上限 ×4。侧向和批量从这一纪元起生效。",
  },
  endings: {
    win: "当日收集的锭达到 20，坊核还在。",
    coreLow: "坊核被攻破。当时锭势低于 ×4，哨塔射击次数等于锭势，开战已消耗端口上 75% 的锭。",
    core: "坊核被攻破。来路上的敌人没有被伤害清掉。",
    season: "第 8 日结束，当日收集的锭仍少于 20。",
  },
  guides: {
    day1: "结算前可挪薪点和石点，结算后锁定。收集范围内的资源，结算时才进库存。",
    place: "点空地放下。本回合放下或挪过的，结算前都能再改。",
    wave: "结算后敌人沿来路走向坊核。",
    locked: "已结算锁定。",
    work: "资源先落在建筑上。收集范围内的，结算时进入收集建筑。",
    combat: "敌人沿来路走向坊核。",
    choice: "第一次产出锭。选一种生产建筑，按它的取料和产出决定。",
    offer: "按今日产出给出的建筑。可以先收下，结算前都能再改位置。",
    invalid: "这个格子不能放。",
    hold: "锭势还不到 ×4。现在放上，开战会消耗端口上 75% 的锭，射击次数仍等于当前锭势。",
    placeTower: "锭势已到 ×4。端口朝向有锭的格子，并离来路 2 格以内。",
  },
};
