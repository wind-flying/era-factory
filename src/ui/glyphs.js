function svg(body) {
  return `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
}

const glyphs = {
  core: svg(`
    <polygon points="4,14 16,4 28,14" fill="#f2d48a"/>
    <rect x="7" y="14" width="18" height="13" fill="#c4923a"/>
    <rect x="13" y="18" width="6" height="9" fill="#3a2612"/>
    <rect x="14" y="8" width="4" height="4" fill="#fff2c6"/>
  `),
  hedge: svg(`
    <rect x="5" y="22" width="22" height="4" rx="1" fill="#6a4424"/>
    <rect x="8" y="11" width="3" height="13" fill="#3f8a45"/>
    <rect x="14" y="6" width="3" height="18" fill="#2c6b38"/>
    <rect x="20" y="12" width="3" height="12" fill="#58a056"/>
  `),
  site: svg(`
    <rect x="15" y="5" width="3" height="16" fill="#6b4428"/>
    <rect x="7" y="13" width="18" height="3" fill="#8a5a32"/>
    <polygon points="11,16 22,16 19,26 13,26" fill="#d9c09a"/>
    <rect x="14" y="18" width="4" height="3" fill="#a68455"/>
  `),
  kiln: svg(`
    <path d="M5 17 Q16 3 27 17 Z" fill="#c46a48"/>
    <rect x="5" y="16" width="22" height="11" rx="1" fill="#a3543c"/>
    <rect x="12" y="18" width="8" height="6" fill="#2a140e"/>
    <rect x="13" y="20" width="6" height="3" fill="#f0a040"/>
  `),
  blast: svg(`
    <rect x="6" y="18" width="20" height="10" fill="#3a3634"/>
    <rect x="11" y="7" width="10" height="13" fill="#2a2726"/>
    <rect x="14" y="2" width="4" height="6" fill="#514c48"/>
    <rect x="13" y="20" width="6" height="4" fill="#f08a28"/>
  `),
  coke: svg(`
    <ellipse cx="16" cy="23" rx="11" ry="5" fill="#2a2624"/>
    <circle cx="11" cy="18" r="4" fill="#4a4038"/>
    <circle cx="17" cy="15" r="5" fill="#241e1b"/>
    <circle cx="22" cy="19" r="3.5" fill="#5c5148"/>
  `),
  barn: svg(`
    <polygon points="4,16 16,6 28,16" fill="#a33b32"/>
    <rect x="6" y="15" width="20" height="12" fill="#e2c27a"/>
    <circle cx="12" cy="21" r="1.5" fill="#f6e7b4"/>
    <circle cx="16" cy="22" r="1.5" fill="#f6e7b4"/>
    <circle cx="20" cy="21" r="1.5" fill="#f6e7b4"/>
  `),
  relay: svg(`
    <rect x="14.5" y="8" width="3" height="18" fill="#8d6a3a"/>
    <circle cx="16" cy="13" r="7" fill="none" stroke="#f2d48a" stroke-width="2"/>
    <circle cx="16" cy="13" r="2.2" fill="#f2d48a"/>
  `),
  tower: svg(`
    <rect x="8" y="7" width="16" height="4" fill="#4e545a"/>
    <rect x="10" y="10" width="12" height="16" fill="#7c838a"/>
    <rect x="14" y="14" width="4" height="5" fill="#1c2126"/>
    <rect x="13" y="24" width="6" height="3" fill="#c4472d"/>
  `),
};

export function glyph(id) {
  return glyphs[id] || "";
}
