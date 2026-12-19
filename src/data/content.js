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
    buildRadius: 1,
    anchor: "stake",
    unlock: ["hut", "hedge", "stake"],
  },
  {
    id: "smelt",
    name: "冶事",
    capabilities: ["side-port", "batch"],
    economy: { stockStep: 4, multCap: 4, multAdd: 0 },
    buildRadius: 2,
    anchor: "post",
    unlock: ["post"],
    upgradeMaterial: "ore",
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
    era: 0,
  },
  stake: {
    id: "stake",
    name: "界桩",
    place: "plain",
    facing: false,
    era: 0,
    anchor: { expand: 1, quota: 3 },
    cost: { wood: 2 },
    costStep: { wood: 2 },
    tags: ["anchor"],
  },
  post: {
    id: "post",
    name: "界碑",
    place: "plain",
    facing: false,
    era: 1,
    anchor: { expand: 2, quota: 2 },
    cost: { stone: 3, ore: 1 },
    costStep: { stone: 2, ore: 1 },
    tags: ["anchor"],
  },
  hedge: {
    id: "hedge",
    name: "谷篱",
    place: "plain-or-path",
    facing: false,
    era: 0,
    freeCopies: 1,
    cost: { wood: 2 },
    costStep: { wood: 2 },
    produce: { outs: [{ material: "millet", amount: 3 }] },
    pathEffect: { damage: 5 },
    buff: { amount: 1, other: true },
    upgrade: { add: 1 },
    tags: ["labor"],
    offer: {
      requires: ["wood"],
      affinity: { millet: 0.2 },
      starvedWeight: 6,
      minScore: 4,
    },
  },
  wood: {
    id: "wood",
    name: "薪点",
    place: "plain",
    facing: false,
    era: 0,
    node: { eraTier: 0, outs: [{ material: "wood", amount: 2 }] },
  },
  stone: {
    id: "stone",
    name: "石点",
    place: "plain",
    facing: false,
    era: 0,
    node: { eraTier: 0, outs: [{ material: "stone", amount: 2 }] },
  },
  coal: {
    id: "coal",
    name: "炭点",
    place: "plain",
    facing: false,
    era: 0,
    node: { eraTier: 0, outs: [{ material: "coal", amount: 2 }] },
  },
  ore: {
    id: "ore",
    name: "矿点",
    place: "plain",
    facing: false,
    era: 1,
    node: { eraTier: 1, outs: [{ material: "ore", amount: 2 }] },
  },
  hut: {
    id: "hut",
    name: "收集小屋",
    place: "plain",
    facing: false,
    era: 0,
    freeCopies: 1,
    cost: { wood: 3 },
    costStep: { wood: 2 },
    collect: { radius: 3 },
    tags: ["collect"],
    offer: {
      requires: ["wood"],
      affinity: {},
      uncoveredWeight: 5,
      needsPlaced: "hut",
      minScore: 4,
    },
  },
  span: {
    id: "span",
    name: "扩程",
    place: "plain",
    facing: false,
    era: 0,
    cost: { wood: 2, stone: 1 },
    costStep: { wood: 2 },
    collectRelay: { radius: 2 },
    tags: ["collect"],
    offer: {
      requires: ["wood", "stone"],
      affinity: {},
      uncoveredWeight: 6,
      needsPlaced: "hut",
      minScore: 4,
    },
  },
  shed: {
    id: "shed",
    name: "帮棚",
    place: "plain",
    facing: false,
    era: 0,
    cost: { wood: 2, millet: 2 },
    costStep: { wood: 2 },
    buff: { amount: 1, other: true },
    tags: ["support"],
    offer: {
      requires: ["wood", "millet"],
      affinity: { millet: 0.4 },
      minScore: 3,
    },
  },
  kiln: {
    id: "kiln",
    name: "石灶",
    place: "plain",
    facing: true,
    era: 0,
    cost: { stone: 2 },
    costStep: { stone: 2 },
    aim: { materials: ["stone"] },
    labor: { material: "millet", amount: 1 },
    upgrade: { add: 1 },
    recipe: {
      order: 2,
      scale: "stock",
      multCap: 2,
      primary: { port: "front", materials: ["stone"], consume: 1 },
      output: { material: "ingot", base: 1 },
      catalyst: ingotCatalyst,
    },
    tags: ["furnace"],
    offer: {
      requires: ["stone", "millet"],
      affinity: { stone: 2 },
      minScore: 2,
    },
  },
  blast: {
    id: "blast",
    name: "高炉",
    place: "plain",
    facing: true,
    era: 1,
    cost: { ore: 2, stone: 2 },
    costStep: { ore: 2 },
    aim: { materials: ["ore"] },
    labor: { material: "millet", amount: 1 },
    upgrade: { add: 1 },
    recipe: {
      order: 2,
      scale: "stock",
      primary: { port: "front", materials: ["ore"], consume: 1 },
      output: { material: "ingot", base: 1 },
      catalyst: ingotCatalyst,
      pace: "surge",
      batch: { requires: "batch", minMult: 2, inputAtLeast: 4, extraConsume: 1, bonus: 1 },
    },
    tags: ["furnace", "era-choice"],
    offer: {
      requires: ["ore", "millet"],
      affinity: { ore: 2 },
      minScore: 2,
    },
  },
  coke: {
    id: "coke",
    name: "炭窑",
    place: "plain",
    facing: true,
    era: 1,
    cost: { wood: 3, stone: 1 },
    costStep: { wood: 2 },
    aim: { materials: ["wood"] },
    upgrade: { add: 1 },
    recipe: {
      order: 1,
      scale: "none",
      primary: { port: "front", materials: ["wood"], consume: 1 },
      output: { material: "coal", base: 2 },
    },
    tags: ["kiln", "era-choice"],
    offer: {
      requires: ["wood"],
      affinity: { wood: 1.2 },
      minScore: 2,
    },
  },
  barn: {
    id: "barn",
    name: "谷廪",
    place: "plain",
    facing: true,
    era: 1,
    cost: { wood: 2, millet: 3 },
    costStep: { millet: 2 },
    aim: { materials: ["millet"] },
    aura: { material: "millet", per: 4, add: 1, cap: 2, range: 1 },
    recipe: {
      order: 1,
      scale: "none",
      counts: false,
      primary: { port: "front", reach: 2, materials: ["millet"], consume: 2 },
      output: { material: "millet", base: 2 },
    },
    tags: ["store", "era-choice"],
    offer: {
      requires: ["millet"],
      affinity: { millet: 0.4 },
      minScore: 2,
    },
  },
  join: {
    id: "join",
    name: "邻炉",
    place: "plain",
    facing: true,
    era: 1,
    cost: { coal: 2, ore: 1 },
    costStep: { coal: 2 },
    aim: { materials: ["coal"] },
    recipe: {
      order: 3,
      scale: "none",
      primary: { port: "front", materials: ["coal"], consume: 1 },
      output: { material: "ingot", base: 1 },
      besideUpgraded: { tag: "furnace", add: 2 },
    },
    tags: ["furnace"],
    offer: {
      requires: ["coal", "ore"],
      affinity: { coal: 1, ore: 1 },
      minScore: 2,
    },
  },
  relay: {
    id: "relay",
    name: "枢桩",
    place: "plain",
    facing: false,
    era: 0,
    cost: { wood: 1, stone: 1 },
    costStep: { stone: 1 },
    relay: { radius: 2 },
    tags: ["link"],
    offer: {
      requires: ["wood", "stone"],
      affinity: {},
      isolatedWeight: 4,
      starvedWeight: 3,
      minScore: 3,
    },
  },
  tower: {
    id: "tower",
    name: "哨塔",
    place: "plain-or-path",
    facing: true,
    era: 0,
    cost: { ingot: 2, wood: 1 },
    costStep: { ingot: 2 },
    aim: { materials: ["ingot"] },
    upgrade: { add: 2, field: "damage" },
    military: { range: 2, damage: 13, ammo: "ingot", port: "front", upkeep: 0.75 },
    tags: ["military"],
    offer: {
      requires: ["ingot"],
      affinity: { ingot: 3 },
      minScore: 2,
      scaleWith: "highStock",
      scaleAt: 4,
      scaleWeight: 4,
    },
  },
};

export const run = {
  ticksPerDay: 4,
  openingSafeDays: 1,
  coreHp: 42,
  keyMaterial: "ingot",
  winAmount: 20,
  readyMult: 4,
  offerCount: 3,
  enemyAttack: 20,
  enemyName: "来敌",
  upgradeCost: { base: 1, step: 1 },
  board: { w: 10, h: 8, minPath: 10, maxPath: 14, nodeGap: 4 },
  startNodes: ["wood", "stone"],
  eraSpawns: { 1: ["coal", "ore"] },
  waves: [
    { minDay: 4, minToday: 0, count: 5, hp: 18 },
    { minToday: 8, count: 2, hp: 12 },
    { minToday: 0, count: 1, hp: 8 },
  ],
};

function matName(id) {
  return materials[id]?.name || id;
}

function outsName(outs) {
  return outs.map((o) => matName(o.material)).join("和");
}

export function costText(cost) {
  const entries = Object.entries(cost || {}).filter(([, n]) => n > 0);
  if (!entries.length) return "不用花库存";
  return entries.map(([m, n]) => `${matName(m)} ${n}`).join("，");
}

export function buildingBrief(id) {
  const def = buildings[id];
  if (!def) return "";
  if (def.fixed) return "敌人走到这里会减少生命。生命到 0 就输了。";
  if (def.node) return `每次开工自己产出${outsName(def.node.outs)}。`;
  if (def.collect) return `周围 ${def.collect.radius} 格内的产出，结算时才收进库存。范围外的留在原地。`;
  if (def.collectRelay) return "必须接在已经能收集的范围上，才能把收集范围再往外扩一圈。";
  if (def.relay) return "让周围的格子可以互相拿材料。";
  if (def.anchor) return "放下后，周围可以多建一些。结算后不能再挪。";
  if (def.military) return `从前面的格子拿${matName(def.military.ammo)}，用来射击。今天倍率越高，射击次数越多。开战时会用掉这一格里大部分的${matName(def.military.ammo)}。`;
  if (def.recipe) {
    const recipe = def.recipe;
    const mats = recipe.primary.materials.map(matName).join("或");
    const from = recipe.primary.reach > 1 ? `前面 ${recipe.primary.reach} 格内` : "前面的格子";
    const labor = def.labor ? `，从旁边拿${matName(def.labor.material)}` : "";
    const made = matName(recipe.output.material);
    if (recipe.counts === false) {
      return `把${from}的${mats}搬到自己这里。自己存的${mats}越多，旁边的工坊做得越快。这次搬运不算今天的产量。`;
    }
    if (recipe.pace === "surge") {
      return `从${from}拿${mats}${labor}，做成${made}。刚开始产量不高。${mats}够多、今天倍率够高时，才会一次做出更多。`;
    }
    if (recipe.besideUpgraded) {
      return `从${from}拿${mats}${labor}，做成${made}。旁边有升级过的旧炉时，会多做一些。`;
    }
    if (recipe.scale === "stock") {
      const cap = recipe.multCap != null ? `，最多 ${recipe.multCap} 倍` : "";
      return `从${from}拿${mats}${labor}，做成${made}。今天倍率越高，做出的${made}越多${cap}。`;
    }
    return `从${from}拿${mats}${labor}，做成${made}。`;
  }
  if (def.produce && def.pathEffect) return `自己产出${outsName(def.produce.outs)}。放在路上时，经过的敌人会受伤。`;
  if (def.produce) return `自己产出${outsName(def.produce.outs)}。`;
  if (def.buff) return "让旁边另一种建筑多做一点。";
  return "";
}

export function buildingDetail(id) {
  const def = buildings[id];
  if (!def) return "";
  const bits = [];
  if (def.fixed) bits.push(`每次最多减少 ${run.enemyAttack} 点生命`);
  if (def.node) {
    const amount = def.node.outs.map((o) => `${o.amount} 个${matName(o.material)}`).join("，");
    bits.push(`每次产出 ${amount}`);
    bits.push("这回合放下或挪过之后，结算前还能改");
    bits.push("结算后要等到更高的时代才能再挪");
  }
  if (def.produce) {
    const amount = def.produce.outs.map((o) => `${o.amount} 个${matName(o.material)}`).join("，");
    bits.push(`每次产出 ${amount}`);
  }
  if (def.pathEffect) bits.push(`敌人经过时减少 ${def.pathEffect.damage} 点生命`);
  if (def.collect) bits.push("小屋周围也能建造，远近跟当前时代一样");
  if (def.collectRelay) bits.push(`接上以后，再往外收 ${def.collectRelay.radius} 格。它不会扩大建造范围`);
  if (def.relay) bits.push(`周围 ${def.relay.radius} 格内可以互相拿材料。它不会扩大建造范围`);
  if (def.anchor) {
    bits.push(`周围 ${def.anchor.expand} 格内可以建造`);
    bits.push(`这个时代最多放 ${def.anchor.quota} 座`);
    bits.push("结算前可以挪开或收回。结算后名额不退回");
  }
  if (def.buff) bits.push(`旁边另一种建筑每次多做 ${def.buff.amount} 个。同一种再放一座，加的会少一些，但不会让原来的变少`);
  if (def.recipe) {
    const recipe = def.recipe;
    bits.push(`每次拿 ${recipe.primary.consume} 个${recipe.primary.materials.map(matName).join("或")}`);
    if (def.labor) bits.push(`旁边没有${matName(def.labor.material)}时，这一次不做`);
    if (recipe.batch) {
      bits.push(`今天至少 ${recipe.batch.minMult} 倍、前面至少有 ${recipe.batch.inputAtLeast} 个时，会再多拿 ${recipe.batch.extraConsume} 个`);
    }
    if (recipe.catalyst) bits.push("新时代以后，旁边有薪或炭会再多做一些");
    if (def.aura) {
      bits.push(`自己每有 ${def.aura.per} 个${matName(def.aura.material)}，旁边的工坊每次多做 ${def.aura.add} 个`);
    }
    if (recipe.besideUpgraded) bits.push(`旁边有升级过的旧炉时，每次再多做 ${recipe.besideUpgraded.add} 个`);
  }
  if (def.military) {
    const mil = def.military;
    bits.push(`能射到 ${mil.range} 格远，每次减少 ${mil.damage} 点生命`);
    bits.push("前面没有锭时，会标出没接上");
  }
  if (def.upgrade) bits.push("新时代以后，可以花新材料在原地升级");
  return bits.length ? `${bits.join("。")}。` : "";
}

export function buildingText(id) {
  return `${buildingBrief(id)}${buildingDetail(id)}`;
}

export function offerReason(requires) {
  const names = (requires || []).map(matName);
  if (!names.length) return "不用先做出某种材料。";
  return `这局里已经做出过${names.join("和")}，所以会出现。`;
}

export const strings = {
  title: "邻坊",
  start: "结算",
  undo: "收回",
  undoUpgrade: "撤销升级",
  upgrade: "升级",
  rotate: "旋转",
  again: "再来一局",
  speed: "快进",
  slow: "正常速度",
  skip: "跳过动画",
  stock: "库存",
  notes: {
    towerDry: "哨塔前面没有锭，这一场不能射击。",
    starved: "有的工坊旁边没有粟，这一次没有开工。",
    noIngot: "没有做出锭。工坊前面要朝着有原料的格子。",
    eraUp: "进入新时代。今天的倍率改成每收集 4 个锭加 1 倍，最多 4 倍。从现在起，旁边的材料可以给工坊加成，材料够多时可以成批生产。",
  },
  endings: {
    win: "今天收进库存的锭达到 20，坊核还在。",
    coreLow: "坊核被攻破了。今天的倍率不够高，哨塔射击次数太少。",
    core: "坊核被攻破了。路上的敌人没有被挡住。",
  },
  guides: {
    day1: "先把收集小屋和谷篱放在亮着的格子里。结算前都能挪开或收回。",
    place: "点亮着的空地来建造。这回合放下、挪过或升级过的，结算前都能再改。",
    wave: "结算后，敌人会沿路走向坊核。",
    locked: "结算后锁住了，现在不能挪。",
    work: "产出先留在原地。收集范围里的，结算时收进库存。",
    combat: "敌人正沿路走向坊核。",
    choice: "第一次做出了锭。选一张图纸，之后用库存建造。",
    offer: "选一张图纸。解锁后用库存建造，可以建好几座。",
    invalid: "这里不能建。要放在亮着的范围里，而且格子要合适。",
    outside: "有的产出不在收集范围里，结算时收不进库存。",
  },
};
