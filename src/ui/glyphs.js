function svg(body) {
  return `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
}

const glyphs = {
  core: svg(`
    <polygon points="4,14 16,4 28,14" fill="#f2d48a"/>
    <rect x="7" y="14" width="18" height="13" fill="#c4923a"/>
    <rect x="13" y="18" width="6" height="9" fill="#3a2612"/>
  `),
  hedge: svg(`
    <rect x="5" y="22" width="22" height="4" rx="1" fill="#6a4424"/>
    <rect x="8" y="11" width="3" height="13" fill="#3f8a45"/>
    <rect x="14" y="6" width="3" height="18" fill="#2c6b38"/>
    <rect x="20" y="12" width="3" height="12" fill="#58a056"/>
  `),
  wood: svg(`
    <rect x="14" y="16" width="4" height="11" fill="#6b4428"/>
    <circle cx="16" cy="12" r="7" fill="#2f8a45"/>
    <circle cx="12" cy="14" r="4" fill="#3e9a52"/>
  `),
  stone: svg(`
    <polygon points="6,24 10,14 16,18 22,12 27,24" fill="#9a9186"/>
    <polygon points="10,24 14,16 18,20 20,24" fill="#6e675e"/>
  `),
  coal: svg(`
    <ellipse cx="16" cy="20" rx="10" ry="6" fill="#2a2624"/>
    <circle cx="12" cy="16" r="4" fill="#3a342f"/>
    <circle cx="19" cy="15" r="5" fill="#1c1917"/>
  `),
  iron: svg(`
    <polygon points="6,24 12,10 18,16 26,8 28,24" fill="#b87333"/>
    <polygon points="12,24 16,14 22,18 24,24" fill="#8a5a2a"/>
  `),
  clay: svg(`
    <ellipse cx="16" cy="20" rx="11" ry="6" fill="#c4845a"/>
    <ellipse cx="16" cy="16" rx="8" ry="4" fill="#d9a078"/>
  `),
  sand: svg(`
    <ellipse cx="16" cy="22" rx="12" ry="5" fill="#e2c98a"/>
    <circle cx="12" cy="18" r="2" fill="#c4a46a"/>
    <circle cx="18" cy="17" r="2" fill="#d4b87a"/>
  `),
  gravel: svg(`
    <circle cx="11" cy="20" r="4" fill="#8a847c"/>
    <circle cx="18" cy="18" r="5" fill="#6e675e"/>
    <circle cx="22" cy="22" r="3" fill="#9a9186"/>
  `),
  copper: svg(`
    <polygon points="8,22 12,10 22,12 24,22" fill="#c46a3a"/>
    <polygon points="12,22 15,14 20,16 21,22" fill="#e08a52"/>
  `),
  tin: svg(`
    <rect x="8" y="12" width="16" height="12" rx="2" fill="#c5cdd4"/>
    <rect x="11" y="9" width="10" height="5" fill="#9aa6b0"/>
  `),
  oilfield: svg(`
    <ellipse cx="16" cy="22" rx="11" ry="5" fill="#2a2624"/>
    <rect x="14" y="8" width="4" height="12" fill="#3a342f"/>
    <circle cx="16" cy="8" r="3" fill="#1c1917"/>
  `),
  hut: svg(`
    <polygon points="5,16 16,6 27,16" fill="#d27a3a"/>
    <rect x="8" y="16" width="16" height="10" fill="#e6c48a"/>
    <circle cx="16" cy="14" r="6" fill="none" stroke="#2f6f86" stroke-width="2"/>
  `),
  span: svg(`
    <rect x="14" y="8" width="4" height="16" fill="#8d6a3a"/>
    <circle cx="16" cy="12" r="6" fill="none" stroke="#2f6f86" stroke-width="2"/>
    <circle cx="16" cy="12" r="2" fill="#2f6f86"/>
  `),
  kiln: svg(`
    <path d="M5 17 Q16 3 27 17 Z" fill="#c46a48"/>
    <rect x="5" y="16" width="22" height="11" rx="1" fill="#a3543c"/>
    <rect x="12" y="18" width="8" height="6" fill="#2a140e"/>
  `),
  blast: svg(`
    <rect x="6" y="18" width="20" height="10" fill="#3a3634"/>
    <rect x="11" y="7" width="10" height="13" fill="#2a2726"/>
    <rect x="14" y="2" width="4" height="6" fill="#514c48"/>
  `),
  coke: svg(`
    <ellipse cx="16" cy="22" rx="11" ry="5" fill="#2a2624"/>
    <rect x="8" y="12" width="16" height="8" fill="#5c4030"/>
    <rect x="14" y="6" width="4" height="8" fill="#3a2a22"/>
  `),
  barn: svg(`
    <polygon points="4,16 16,6 28,16" fill="#a33b32"/>
    <rect x="6" y="15" width="20" height="12" fill="#e2c27a"/>
  `),
  relay: svg(`
    <rect x="14.5" y="8" width="3" height="18" fill="#8d6a3a"/>
    <circle cx="16" cy="13" r="7" fill="none" stroke="#f2d48a" stroke-width="2"/>
  `),
  tower: svg(`
    <rect x="8" y="7" width="16" height="4" fill="#4e545a"/>
    <rect x="10" y="10" width="12" height="16" fill="#7c838a"/>
    <rect x="14" y="14" width="4" height="5" fill="#1c2126"/>
  `),
  stake: svg(`
    <rect x="14" y="6" width="4" height="20" fill="#8d6a3a"/>
    <rect x="8" y="10" width="16" height="4" fill="#c4a46a"/>
  `),
  post: svg(`
    <rect x="12" y="4" width="8" height="22" fill="#6e675e"/>
    <rect x="8" y="8" width="16" height="5" fill="#b7aea2"/>
  `),
  shed: svg(`
    <polygon points="4,16 16,7 28,16" fill="#6a8f4e"/>
    <rect x="7" y="16" width="18" height="10" fill="#d7c39a"/>
  `),
  join: svg(`
    <rect x="5" y="14" width="10" height="12" fill="#a3543c"/>
    <rect x="17" y="10" width="10" height="16" fill="#3a3634"/>
    <rect x="13" y="18" width="6" height="4" fill="#e2b34d"/>
  `),
  furnace: svg(`
    <rect x="6" y="14" width="20" height="12" fill="#a3543c"/>
    <polygon points="8,14 16,6 24,14" fill="#c46a48"/>
    <rect x="13" y="18" width="6" height="5" fill="#2a140e"/>
  `),
  engine: svg(`
    <rect x="6" y="12" width="20" height="12" rx="2" fill="#6e675e"/>
    <circle cx="16" cy="18" r="4" fill="#e2b34d"/>
    <rect x="14" y="6" width="4" height="7" fill="#3a3634"/>
  `),
  steelpost: svg(`
    <rect x="12" y="4" width="8" height="22" fill="#5c6a78"/>
    <rect x="8" y="8" width="16" height="5" fill="#9aafc0"/>
  `),
  pump: svg(`
    <rect x="8" y="16" width="16" height="8" fill="#5c6a78"/>
    <rect x="14" y="6" width="4" height="12" fill="#3a4650"/>
    <circle cx="16" cy="8" r="3" fill="#e2b34d"/>
  `),
  steelframe: svg(`
    <rect x="6" y="8" width="20" height="4" fill="#9aafc0"/>
    <rect x="6" y="20" width="20" height="4" fill="#9aafc0"/>
    <rect x="8" y="8" width="4" height="16" fill="#5c6a78"/>
    <rect x="20" y="8" width="4" height="16" fill="#5c6a78"/>
  `),
  alupost: svg(`
    <rect x="12" y="4" width="8" height="22" fill="#8a9aaa"/>
    <rect x="8" y="8" width="16" height="5" fill="#d5dee6"/>
  `),
  alufurnace: svg(`
    <rect x="7" y="12" width="18" height="14" fill="#8a9aaa"/>
    <rect x="12" y="6" width="8" height="8" fill="#d5dee6"/>
  `),
  refinery: svg(`
    <rect x="6" y="14" width="8" height="12" fill="#3a4650"/>
    <rect x="16" y="8" width="10" height="18" fill="#5c6a78"/>
    <rect x="19" y="4" width="4" height="6" fill="#e2b34d"/>
  `),
  pairrack: svg(`
    <rect x="5" y="10" width="9" height="14" fill="#8a9aaa"/>
    <rect x="18" y="10" width="9" height="14" fill="#5c6a78"/>
    <rect x="12" y="15" width="8" height="4" fill="#e2b34d"/>
  `),
  sspost: svg(`
    <rect x="12" y="4" width="8" height="22" fill="#7a8490"/>
    <rect x="8" y="8" width="16" height="5" fill="#e8eef2"/>
  `),
  ssfurnace: svg(`
    <rect x="6" y="12" width="20" height="14" fill="#7a8490"/>
    <rect x="11" y="6" width="10" height="8" fill="#e8eef2"/>
  `),
  pvcplant: svg(`
    <rect x="7" y="10" width="18" height="16" fill="#4a6a58"/>
    <rect x="12" y="6" width="8" height="6" fill="#8fbf9a"/>
  `),
  plasticbench: svg(`
    <rect x="5" y="16" width="22" height="8" fill="#6a8f4e"/>
    <rect x="8" y="10" width="6" height="8" fill="#8fbf9a"/>
    <rect x="18" y="10" width="6" height="8" fill="#4a6a58"/>
  `),
};

export function glyph(id) {
  return glyphs[id] || "";
}
