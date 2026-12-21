// 6 Thematic 3D Maze Worlds for ISO PAC-MAN 3D
// Stage progression cycles automatically (1: Neon -> 2: LEGO -> 3: Snow -> 4: Jungle -> 5: Sci-Fi -> 6: Volcano),
// and players can also cycle/override themes anytime with the HUD THEME button or 'T' key!

export const MAZE_THEMES = [
  {
    id: 'neon',
    name: 'NEON ARCADE',
    shortLabel: 'NEON',
    bgHex: 0x050816,
    fogDensity: 0.014,
    pedestalHex: 0x05091a,
    ambientHex: 0x4b68b8,
    ambientIntensity: 0.95,
    dirHex: 0xcde2ff,
    dirIntensity: 1.35,
    wallBody: { color: 0x1638b8, emissive: 0x0b1f7a, emissiveIntensity: 0.65, roughness: 0.28, metalness: 0.32 },
    wallCap: { color: 0x3b86ff, emissive: 0x2674ff, emissiveIntensity: 0.95, roughness: 0.18, metalness: 0.2 },
    frightBodyHex: 0x1c1470,
    frightCapHex: 0x8a5cff,
    gateHex: 0xffa6e6,
    gateEmissive: 0xff59c7,
    portalHex: 0x5ceeff,
    portalEmissive: 0x18c8ff,
    housePadHex: 0x3b1b5e,
    dotHex: 0xffe4b8,
    dotEmissive: 0xffb866,
    minimapWall: '#265cff',
    particleStyle: 'stars', // subtle ambient floating dust/stars
    particleColor: 0x5d8cff,
    decorStyle: 'none',
    floorStyle: 'neon',
  },
  {
    id: 'lego',
    name: 'BRICK WORLD',
    shortLabel: 'LEGO',
    bgHex: 0x0b1630,
    fogDensity: 0.011,
    pedestalHex: 0x112548,
    ambientHex: 0x8db6ff,
    ambientIntensity: 1.15,
    dirHex: 0xfff6e0,
    dirIntensity: 1.55,
    wallBody: { color: 0xd92626, emissive: 0x4a0606, emissiveIntensity: 0.28, roughness: 0.14, metalness: 0.06 },
    wallCap: { color: 0xff3b30, emissive: 0x5c0a0a, emissiveIntensity: 0.25, roughness: 0.12, metalness: 0.05 },
    frightBodyHex: 0x1854d6,
    frightCapHex: 0x3b82ff,
    gateHex: 0xffe033,
    gateEmissive: 0xcc9900,
    portalHex: 0x2de06b,
    portalEmissive: 0x149940,
    housePadHex: 0x193d8c,
    dotHex: 0xfff08a,
    dotEmissive: 0xffcc22,
    minimapWall: '#ef3b2d',
    particleStyle: 'confetti',
    particleColor: 0xffdf38,
    decorStyle: 'legoStuds',
    floorStyle: 'lego',
  },
  {
    id: 'snow',
    name: 'ARCTIC SNOW',
    shortLabel: 'SNOW',
    bgHex: 0x08182e,
    fogDensity: 0.014,
    pedestalHex: 0x0c223f,
    ambientHex: 0x9ecfff,
    ambientIntensity: 1.25,
    dirHex: 0xe6f5ff,
    dirIntensity: 1.45,
    wallBody: { color: 0x2d7ec9, emissive: 0x0e3a6e, emissiveIntensity: 0.45, roughness: 0.18, metalness: 0.22 },
    wallCap: { color: 0xf0f8ff, emissive: 0xaad8ff, emissiveIntensity: 0.42, roughness: 0.62, metalness: 0.02 },
    frightBodyHex: 0x3b2bb8,
    frightCapHex: 0xd4e4ff,
    gateHex: 0x9ef7ff,
    gateEmissive: 0x38d8ff,
    portalHex: 0xb8f8ff,
    portalEmissive: 0x4ae4ff,
    housePadHex: 0x193f66,
    dotHex: 0xfff4c2,
    dotEmissive: 0xffd066,
    minimapWall: '#7fd0ff',
    particleStyle: 'snowfall',
    particleColor: 0xffffff,
    decorStyle: 'snowCaps',
    floorStyle: 'snow',
  },
  {
    id: 'jungle',
    name: 'JUNGLE TEMPLE',
    shortLabel: 'JUNGLE',
    bgHex: 0x061710,
    fogDensity: 0.015,
    pedestalHex: 0x0c2116,
    ambientHex: 0x6ec98c,
    ambientIntensity: 1.1,
    dirHex: 0xffecc2,
    dirIntensity: 1.45,
    wallBody: { color: 0x8f6b40, emissive: 0x2d1e0c, emissiveIntensity: 0.32, roughness: 0.72, metalness: 0.06 },
    wallCap: { color: 0x2ca84b, emissive: 0x0d4f1f, emissiveIntensity: 0.45, roughness: 0.55, metalness: 0.04 },
    frightBodyHex: 0x2d348f,
    frightCapHex: 0x5288ff,
    gateHex: 0xffd054,
    gateEmissive: 0xc98a10,
    portalHex: 0x6dff88,
    portalEmissive: 0x1ec94a,
    housePadHex: 0x2b2612,
    dotHex: 0xffe478,
    dotEmissive: 0xffb824,
    minimapWall: '#39b856',
    particleStyle: 'fireflies',
    particleColor: 0xc8ff66,
    decorStyle: 'jungleFoliage',
    floorStyle: 'jungle',
  },
  {
    id: 'scifi',
    name: 'CYBER STATION',
    shortLabel: 'SCI-FI',
    bgHex: 0x060912,
    fogDensity: 0.014,
    pedestalHex: 0x0c111e,
    ambientHex: 0x58a6b8,
    ambientIntensity: 1.0,
    dirHex: 0xd0f7ff,
    dirIntensity: 1.4,
    wallBody: { color: 0x243147, emissive: 0x0c1729, emissiveIntensity: 0.5, roughness: 0.22, metalness: 0.72 },
    wallCap: { color: 0x00f0b5, emissive: 0x00d9a3, emissiveIntensity: 1.1, roughness: 0.16, metalness: 0.45 },
    frightBodyHex: 0x351454,
    frightCapHex: 0xff3df2,
    gateHex: 0xff42b8,
    gateEmissive: 0xe61494,
    portalHex: 0x00ffd0,
    portalEmissive: 0x00c8a8,
    housePadHex: 0x102c36,
    dotHex: 0xc8fff2,
    dotEmissive: 0x36ffd0,
    minimapWall: '#00e6ae',
    particleStyle: 'cyberData',
    particleColor: 0x00ffd0,
    decorStyle: 'scifiConduits',
    floorStyle: 'scifi',
  },
  {
    id: 'volcano',
    name: 'LAVA FORTRESS',
    shortLabel: 'VOLCANO',
    bgHex: 0x160705,
    fogDensity: 0.015,
    pedestalHex: 0x1f0a06,
    ambientHex: 0xd46a44,
    ambientIntensity: 1.0,
    dirHex: 0xffd2a8,
    dirIntensity: 1.4,
    wallBody: { color: 0x342829, emissive: 0x2b0b05, emissiveIntensity: 0.55, roughness: 0.78, metalness: 0.15 },
    wallCap: { color: 0xff621a, emissive: 0xff3b00, emissiveIntensity: 1.15, roughness: 0.35, metalness: 0.1 },
    frightBodyHex: 0x241d63,
    frightCapHex: 0x5484ff,
    gateHex: 0xffb838,
    gateEmissive: 0xff7700,
    portalHex: 0xff922e,
    portalEmissive: 0xff4c00,
    housePadHex: 0x3d1208,
    dotHex: 0xffe896,
    dotEmissive: 0xffaa22,
    minimapWall: '#ff6a24',
    particleStyle: 'embers',
    particleColor: 0xff7b29,
    decorStyle: 'volcanoCracks',
    floorStyle: 'volcano',
  },
];

export function getThemeForLevel(level) {
  const idx = ((Math.max(1, level) - 1) % MAZE_THEMES.length);
  return MAZE_THEMES[idx];
}

// Generate rich theme-specific seamless 512x512 floor textures
export function createThemedFloorCanvas(style) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const step = 64;

  if (style === 'lego') {
    // Glossy classic dark-slate LEGO baseplate with subtle circular baseplate studs!
    ctx.fillStyle = '#142038';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    for (let x = 16; x < 512; x += 32) {
      for (let y = 16; y < 512; y += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    return c;
  }

  if (style === 'snow') {
    // Crisp frosted glacier ice floor with subtle crystalline facets
    ctx.fillStyle = '#10243d';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(165, 224, 255, 0.2)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    // Frost sheen patches
    for (let i = 0; i < 40; i++) {
      const rx = ((i * 97) % 480) + 16;
      const ry = ((i * 173) % 480) + 16;
      const r = 16 + (i % 4) * 8;
      const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, r);
      g.addColorStop(0, 'rgba(210, 244, 255, 0.14)');
      g.addColorStop(1, 'rgba(210, 244, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(rx, ry, r, 0, Math.PI * 2); ctx.fill();
    }
    return c;
  }

  if (style === 'jungle') {
    // Carved dark mossy Mayan temple stone pavers
    ctx.fillStyle = '#132419';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const shade = ((x / step + y / step) % 2 === 0) ? '#1a2f20' : '#16291c';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
        ctx.strokeStyle = 'rgba(65, 168, 86, 0.2)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, step - 6, step - 6);
      }
    }
    // Subtle moss flecks in cracks
    ctx.fillStyle = 'rgba(72, 198, 92, 0.16)';
    for (let i = 0; i < 64; i++) {
      const mx = (i * 83) % 512;
      const my = (i * 137) % 512;
      ctx.beginPath(); ctx.arc(mx, my, 4 + (i % 5), 0, Math.PI * 2); ctx.fill();
    }
    return c;
  }

  if (style === 'scifi') {
    // Dark brushed metal starship deck with neon teal circuit traces
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(0, 240, 181, 0.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    // Tech corner brackets & trace nodes
    ctx.fillStyle = 'rgba(0, 240, 181, 0.25)';
    for (let x = 0; x < 512; x += step) {
      for (let y = 0; y < 512; y += step) {
        ctx.fillRect(x + 28, y + 28, 8, 8);
        ctx.strokeStyle = 'rgba(0, 210, 255, 0.14)';
        ctx.strokeRect(x + 12, y + 12, step - 24, step - 24);
      }
    }
    return c;
  }

  if (style === 'volcano') {
    // Dark volcanic basalt floor with subtle warm glowing magma seams
    ctx.fillStyle = '#170c0a';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(255, 102, 26, 0.24)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    for (let i = 0; i < 36; i++) {
      const lx = (i * 113) % 512;
      const ly = (i * 199) % 512;
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 18);
      g.addColorStop(0, 'rgba(255, 92, 20, 0.18)');
      g.addColorStop(1, 'rgba(255, 92, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lx, ly, 18, 0, Math.PI * 2); ctx.fill();
    }
    return c;
  }

  // Default: Classic Neon Arcade midnight grid
  ctx.fillStyle = '#070b1e';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(38, 86, 210, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(55, 118, 255, 0.14)';
  for (let x = 32; x < 512; x += step) {
    for (let y = 32; y < 512; y += step) {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }
  return c;
}

// Bright, crisp mid-tone checkerboard arena floors tailored specifically for Bomberman
// so black iron bombs, white/red/blue/gold Bombermen, soft blocks, and power-ups ALL pop with high contrast!
export function createBomberFloorCanvas(style) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const step = 128; // Matches 1x1 arena tiles cleanly (repeat = cols/4, rows/4)

  const palettes = {
    neon:    { a: '#2e6b5e', b: '#377c6d', line: 'rgba(12, 34, 30, 0.32)', accent: 'rgba(255, 255, 255, 0.08)' },
    lego:    { a: '#6d7c8f', b: '#7b8ba0', line: 'rgba(20, 28, 42, 0.28)', accent: 'rgba(255, 255, 255, 0.14)' },
    snow:    { a: '#5d8bb3', b: '#6c9cc4', line: 'rgba(20, 48, 76, 0.25)', accent: 'rgba(235, 248, 255, 0.18)' },
    jungle:  { a: '#4c7847', b: '#598a53', line: 'rgba(18, 42, 16, 0.30)', accent: 'rgba(190, 240, 140, 0.12)' },
    scifi:   { a: '#41556e', b: '#4c637f', line: 'rgba(0, 235, 185, 0.22)', accent: 'rgba(0, 240, 190, 0.12)' },
    volcano: { a: '#634942', b: '#73554d', line: 'rgba(32, 14, 10, 0.34)', accent: 'rgba(255, 130, 60, 0.12)' },
  };
  const pal = palettes[style] || palettes.neon;

  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const even = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = even ? pal.a : pal.b;
      ctx.fillRect(x, y, step, step);

      // Subtle inner tile bevel highlight for tactile depth
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 4, y + 4, step - 8, step - 8);

      // Clean tile border
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, step - 3, step - 3);

      // LEGO baseplate flat subtle studs on the mid-gray floor
      if (style === 'lego') {
        for (const ox of [32, 96]) {
          for (const oy of [32, 96]) {
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, 14, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
        }
      }
    }
  }

  return c;
}
