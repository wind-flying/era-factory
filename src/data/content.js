/**
 * 邻坊的内容数据。
 * 规则在 src/sim/engine.js，不写死具体建筑。
 * 加纪元、建筑、地图，只改这个文件。见 DESIGN.md。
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
  grove: { name: "林带" },
  vein: { name: "矿脉" },
  path: { name: "来路" },
};

/** 采点按「当前纪元能用的最高一档」出产，不叠加旧档。 */
export const yields = {
  grove: [
    { minEra: 0, outs: [{ material: "wood", amount: 2 }] },
    { minEra: 1, outs: [{ material: "wood", amount: 3 }] },
  ],
  vein: [
    { minEra: 0, outs: [{ material: "stone", amount: 2 }] },
    { minEra: 1, outs: [{ material: "stone", amount: 1 }, { material: "ore", amount: 2 }] },
  ],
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
    blurb: "结算产出、给出建筑。被走到就会掉血。",
    place: "core",
    facing: false,
    maxCount: 1,
  },
  hedge: {
    id: "hedge",
    name: "谷篱",
    blurb: "产粟。放在来路上，走过的敌人会受伤。",
    place: "plain-or-path",
    facing: false,
    maxCount: 3,
    extractor: { outs: [{ material: "millet", amount: 3 }] },
    pathEffect: { damage: 5 },
    offer: {
      affinity: { millet: 0.35 },
      starvedWeight: 5,
      minScore: 8,
      reasons: [
        { if: "starved>0", text: "有工坊缺粟，再围一道篱，贴着它放。" },
        { if: "always", text: "粟很多，可以再围一道篱，放在来路上。" },
      ],
    },
  },
  site: {
    id: "site",
    name: "采点",
    blurb: "立在林带或矿脉上。出产随纪元改变。",
    place: "resource",
    facing: false,
    maxCount: 4,
    extractor: { fromTerrain: true },
    offer: {
      affinity: { stone: 0.25, wood: 0.25, ore: 0.25 },
      openTerrainWeight: 2,
      minScore: 8,
      reasons: [{ if: "always", text: "还有空着的林带或矿脉。" }],
    },
  },
  kiln: {
    id: "kiln",
    name: "石灶",
    blurb: "端口对着石，慢慢炼锭。锭存得越多，出得越快，但灶有上限。",
    place: "plain",
    facing: true,
    maxCount: 1,
    aim: { materials: ["stone"], terrains: ["vein"] },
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
      affinity: { stone: 2, ore: 0.5 },
      minScore: 4,
      reasons: [{ if: "always", text: "石已经挖出来了，可以砌灶慢慢炼锭。" }],
    },
  },
  blast: {
    id: "blast",
    name: "高炉",
    blurb: "端口对着矿。矿堆够了，并且早晨锭势不低，就会成批出锭。",
    choiceHint: "面前就是矿脉时最顺。",
    place: "plain",
    facing: true,
    maxCount: 1,
    minEra: 1,
    tags: ["era-choice"],
    aim: { materials: ["ore", "stone"], terrains: ["vein"] },
    labor: { material: "millet", amount: 1 },
    recipe: {
      order: 2,
      scale: "ingot",
      primary: { port: "front", materials: ["ore"], consume: 1 },
      output: { material: "ingot", base: 1 },
      catalyst: ingotCatalyst,
      pace: "surge",
      batch: { requires: "batch", minMult: 2, inputAtLeast: 6, extraConsume: 1, bonus: 1 },
    },
    offer: {
      affinity: { ore: 2.2, ingot: 0.4 },
      minScore: 8,
      reasons: [{ if: "always", text: "矿在出，高炉能把存量炼成一批。" }],
    },
  },
  coke: {
    id: "coke",
    name: "炭窑",
    blurb: "端口对着薪，烧成炭。炭贴在炉的侧面，出锭会随炭的存量变多。",
    choiceHint: "炉子侧面挨得着林带时最顺。",
    place: "plain",
    facing: true,
    maxCount: 1,
    minEra: 1,
    tags: ["era-choice"],
    aim: { materials: ["wood"], terrains: ["grove"] },
    recipe: {
      order: 1,
      scale: "none",
      primary: { port: "front", materials: ["wood"], consume: 1 },
      output: { material: "coal", base: 2 },
    },
    offer: {
      affinity: { wood: 1.4, coal: 1 },
      minScore: 10,
      reasons: [{ if: "always", text: "薪很多，烧成炭贴在炉侧。" }],
    },
  },
  barn: {
    id: "barn",
    name: "谷廪",
    blurb: "贴着工坊放。两格内的谷篱会把粟运进来，旁边的工坊跟着变快。",
    choiceHint: "石灶旁边还有空地、谷篱又在近处时最顺。",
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
      affinity: { millet: 0.7 },
      minScore: 14,
      reasons: [{ if: "always", text: "粟囤得住，旁边的工坊会跟着变快。" }],
    },
  },
  relay: {
    id: "relay",
    name: "枢桩",
    blurb: "范围内的格子，彼此都算邻接。端口和供粟都按这个算。",
    place: "plain",
    facing: false,
    maxCount: 1,
    relay: { radius: 2 },
    offer: {
      affinity: {},
      isolatedWeight: 14,
      starvedWeight: 4,
      minScore: 8,
      reasons: [
        { if: "isolated>0", text: "有采点碰不到工坊。桩能把一片连成邻接。" },
        { if: "starved>0", text: "有工坊挨不到粟。桩能把一片连成邻接。" },
        { if: "always", text: "把一小片格子连成邻接。" },
      ],
    },
  },
  tower: {
    id: "tower",
    name: "哨塔",
    blurb: "端口对着锭。开打时吃掉那一格上大半的锭，锭势越高，开枪次数越多。",
    place: "plain-or-path",
    facing: true,
    maxCount: 1,
    aim: { materials: ["ingot"] },
    military: { range: 2, damage: 13, ammo: "ingot", port: "front", upkeep: 0.75 },
    offer: {
      affinity: { ingot: 4 },
      minScore: 4,
      scaleWith: "highStock",
      scaleAt: 3,
      scaleWeight: 4,
      reasons: [
        { if: "mult<3", text: "锭势 ×{mult}。现在放下去会把库存吃瘦，等锭势再高一点，放到锭旁边。" },
        { if: "always", text: "锭势 ×{mult}。开枪次数够了，把端口朝向有锭的格子。" },
      ],
    },
  },
};

export const maps = [
  {
    id: "ore",
    name: "坡矿",
    rows: [
      ".....GG.",
      "......G.",
      "........",
      ".V......",
      "PPPPP...",
      ".V..P.V.",
      "....PPPC",
    ],
  },
  {
    id: "grove",
    name: "密林",
    rows: [
      "..G.....",
      "........",
      ".V....V.",
      "PPPPP...",
      "....P...",
      "....P.G.",
      "....PPPC",
    ],
  },
  {
    id: "field",
    name: "广田",
    rows: [
      "......G.",
      "........",
      "........",
      "........",
      ".V......",
      "PPPPP...",
      "....PPPC",
    ],
  },
];

export const run = {
  ticksPerDay: 4,
  maxDays: 8,
  openingSafeDays: 1,
  coreHp: 42,
  winIngot: 20,
  offerCount: 2,
  enemyAttack: 20,
  waves: [
    { minToday: 18, count: 5, hp: 18 },
    { minToday: 8, count: 2, hp: 10 },
    { minToday: 0, count: 1, hp: 8 },
  ],
  startingHand: ["hedge", "site", "site"],
};

export const strings = {
  title: "邻坊",
  days: ["", "第一日", "第二日", "第三日", "第四日", "第五日", "第六日", "第七日", "第八日", "第九日"],
  start: "开工",
  rotate: "旋转",
  take: "收下",
  adopt: "采用",
  again: "再来一季",
  speed: "快进",
  slow: "原速",
  notes: {
    towerDry: "哨塔没有吃到锭，这一仗没开火。端口要朝向有锭的格子。",
    starved: "有工坊缺粟。把它挪到谷篱旁边，或让谷廪挨着它。",
    noIngot: "没有出锭。端口要朝向采点上的原料。",
    eraUp: "进入冶事。同样的锭更顶用；新的产法头一两天仍然慢。",
  },
  endings: {
    win: "这一季守住了。锭放量之后，火力才压过了来的人。",
    coreLow: "坊核被攻破了。锭势还低，哨塔吃掉的那些换不来多少伤害。",
    core: "坊核被攻破了。来路上的人没有被拦住。",
    season: "季末了。锭没有放量，这一季到此为止。",
  },
  guides: {
    day1: "把谷篱放到来路上：能产粟，敌人走过也会受伤。采点立在林带或矿脉。",
    hedge: "谷篱放在来路上能伤敌，贴着空地则给旁边的工坊供粟。",
    site: "采点只能立在林带或矿脉上。",
    port: "点空地放下。端口朝向原料；放好之后还可以旋转、挪走。",
    tower: "端口朝向有锭的格子，并离来路近一些。开打会吃掉大半锭。",
    relay: "放下之后，范围内的格子彼此算作邻接。",
    move: "点别的空地就能挪。朝向不对就旋转。",
    wave: "今晚有人沿来路来。",
    hold: "哨塔先拿着。锭势还低，它吃掉的锭比打出去的多。",
    unface: "锭势还低。把哨塔挪开，或把端口转离锭，库存才不会被吃瘦。",
    placeTower: "锭势够了。把哨塔放到有锭的格子旁边，并离来路近一点。",
    work: "开工。原料先落进格子，工坊再取用。",
    combat: "有人顺着来路靠近坊核。",
    choice: "第一次炼出锭。看着地上的原料，选一种冶事的产法。",
    offer: "坊核按今天的产出留下了这些。可以先拿着，不一定现在放。",
    invalid: "这里放不下。",
  },
};
