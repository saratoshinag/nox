import { Text, Texture } from 'pixi.js';

/** Ground tiles: 128 px painted as 16 m of world. */
export const TILE_PX = 128;
export const TILE_METERS = 16;

/** Deterministic scatter so every client sees the same Vale. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(px: number, py = px): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = px;
  c.height = py;
  return [c, c.getContext('2d')!];
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

function speckle(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  count: number,
  colors: string[],
  minR: number,
  maxR: number,
  alpha: number,
): void {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.globalAlpha = alpha * (0.5 + rand() * 0.5);
    const r = minR + rand() * (maxR - minR);
    ctx.beginPath();
    ctx.ellipse(rand() * TILE_PX, rand() * TILE_PX, r, r * (0.6 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Soft large blotches that break up the flat fill. */
function mottle(ctx: CanvasRenderingContext2D, rand: () => number, dark: string, light: string): void {
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? dark : light;
    ctx.globalAlpha = 0.05 + rand() * 0.05;
    ctx.beginPath();
    ctx.ellipse(rand() * TILE_PX, rand() * TILE_PX, 18 + rand() * 30, 14 + rand() * 22, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Painted ground per zone — keyed by zone name, 'base' for open moorland. */
export function groundTexture(kind: string, seed: number): Texture {
  const rand = makeRng(seed);
  const [c, ctx] = canvas(TILE_PX);

  switch (kind) {
    case 'Pinewood': {
      ctx.fillStyle = '#16271a';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      mottle(ctx, rand, '#0d1a10', '#1f3322');
      // fallen needles
      ctx.lineWidth = 1;
      for (let i = 0; i < 90; i++) {
        ctx.strokeStyle = ['#0e1d12', '#24402a', '#2e4423', '#1a2e1d'][Math.floor(rand() * 4)];
        ctx.globalAlpha = 0.4 + rand() * 0.4;
        const x = rand() * TILE_PX, y = rand() * TILE_PX, a = rand() * Math.PI;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      speckle(ctx, rand, 24, ['#0c170e', '#31512f'], 1, 2.2, 0.5);
      break;
    }
    case 'Hollow Village': {
      ctx.fillStyle = '#2b2520';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      mottle(ctx, rand, '#1e1a16', '#3a3128');
      // worn cobble clusters
      for (let k = 0; k < 9; k++) {
        const cx = rand() * TILE_PX, cy = rand() * TILE_PX;
        for (let i = 0; i < 4 + rand() * 4; i++) {
          const x = cx + (rand() - 0.5) * 26, y = cy + (rand() - 0.5) * 26;
          ctx.fillStyle = ['#4a4540', '#3d3833', '#56504a'][Math.floor(rand() * 3)];
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.ellipse(x, y, 3 + rand() * 3, 2.4 + rand() * 2.4, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = '#16120e';
          ctx.beginPath();
          ctx.ellipse(x + 1, y + 1.6, 3 + rand() * 3, 2 + rand() * 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      speckle(ctx, rand, 30, ['#1c1813', '#46403a'], 0.8, 2, 0.5);
      break;
    }
    case 'Highland Barrow': {
      ctx.fillStyle = '#282b32';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      mottle(ctx, rand, '#1c1f25', '#363a44');
      // cracks
      ctx.strokeStyle = '#161920';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        ctx.globalAlpha = 0.7;
        let x = rand() * TILE_PX, y = rand() * TILE_PX;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
          x += (rand() - 0.5) * 26;
          y += (rand() - 0.5) * 26;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      speckle(ctx, rand, 16, ['#4c5a52', '#3f4a55'], 1, 2.6, 0.35); // lichen
      break;
    }
    case 'Cascade Gorge': {
      ctx.fillStyle = '#1b2733';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      mottle(ctx, rand, '#121b24', '#27384a');
      speckle(ctx, rand, 40, ['#101820', '#2e4256', '#3a4d5e'], 0.8, 2.4, 0.55); // wet shale
      break;
    }
    case 'Marshlight Fen': {
      ctx.fillStyle = '#202d1b';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      mottle(ctx, rand, '#15200f', '#2b3c22');
      // standing water
      for (let i = 0; i < 5; i++) {
        const x = rand() * TILE_PX, y = rand() * TILE_PX, r = 6 + rand() * 12;
        ctx.fillStyle = '#15222e';
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.55, rand() * 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3d5a4a';
        ctx.globalAlpha = 0.35;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // reeds
      ctx.strokeStyle = '#3f5430';
      ctx.lineWidth = 1;
      for (let i = 0; i < 30; i++) {
        ctx.globalAlpha = 0.5 + rand() * 0.3;
        const x = rand() * TILE_PX, y = rand() * TILE_PX;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 3, y - 4 - rand() * 5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'The Old Causeway': {
      // sandstone flagstones
      ctx.fillStyle = '#211c14';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      const slab = 32;
      for (let gy = 0; gy < TILE_PX / slab; gy++) {
        for (let gx = 0; gx < TILE_PX / slab; gx++) {
          const t = 0.85 + rand() * 0.3;
          ctx.fillStyle = `rgb(${Math.round(58 * t)},${Math.round(52 * t)},${Math.round(38 * t)})`;
          ctx.fillRect(gx * slab + 1.5, gy * slab + 1.5, slab - 3, slab - 3);
          if (rand() < 0.3) {
            ctx.fillStyle = '#211c14';
            ctx.globalAlpha = 0.5;
            ctx.fillRect(gx * slab + 4 + rand() * 16, gy * slab + 4 + rand() * 16, 6, 4); // chipped
            ctx.globalAlpha = 1;
          }
        }
      }
      speckle(ctx, rand, 20, ['#171310', '#4d4634'], 0.8, 1.8, 0.4);
      break;
    }
    case 'The Sunken Vault': {
      ctx.fillStyle = '#221a2b';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      const t = 32;
      ctx.strokeStyle = '#140f1b';
      ctx.lineWidth = 2;
      for (let i = 0; i <= TILE_PX / t; i++) {
        ctx.beginPath(); ctx.moveTo(i * t, 0); ctx.lineTo(i * t, TILE_PX); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * t); ctx.lineTo(TILE_PX, i * t); ctx.stroke();
      }
      // faint rune glints
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#7a5cc4';
        ctx.globalAlpha = 0.10 + rand() * 0.08;
        ctx.fillRect(Math.floor(rand() * 4) * t + 3, Math.floor(rand() * 4) * t + 3, t - 6, t - 6);
      }
      ctx.globalAlpha = 1;
      mottle(ctx, rand, '#161021', '#2e2438');
      break;
    }
    case 'cave': {
      // bare rock underfoot, in the places the sun never finds
      ctx.fillStyle = '#15161c';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      mottle(ctx, rand, '#0c0d12', '#1f2129');
      speckle(ctx, rand, 36, ['#0a0b10', '#262a33', '#1c2027'], 0.8, 2.6, 0.55);
      // cracks
      ctx.strokeStyle = '#0a0b10';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 5; i++) {
        ctx.globalAlpha = 0.8;
        let x = rand() * TILE_PX, y = rand() * TILE_PX;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let s2 = 0; s2 < 4; s2++) {
          x += (rand() - 0.5) * 24;
          y += (rand() - 0.5) * 24;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    default: {
      // open moorland between zones
      ctx.fillStyle = '#1a2018';
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
      mottle(ctx, rand, '#11160f', '#252e20');
      speckle(ctx, rand, 50, ['#10150e', '#2a341f', '#22301c'], 0.8, 2.2, 0.5);
      // sparse stones
      speckle(ctx, rand, 6, ['#3a3f46'], 1.4, 2.6, 0.6);
    }
  }
  return Texture.from(c);
}

export function waterTexture(seed: number): Texture {
  const rand = makeRng(seed);
  const [c, ctx] = canvas(TILE_PX);
  ctx.fillStyle = '#16314a';
  ctx.fillRect(0, 0, TILE_PX, TILE_PX);
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? '#1d3f60' : '#122a40';
    ctx.globalAlpha = 0.5;
    const x = rand() * TILE_PX;
    ctx.fillRect(x, 0, 3 + rand() * 8, TILE_PX);
  }
  // current highlights
  ctx.strokeStyle = '#6ea4cd';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 14; i++) {
    ctx.globalAlpha = 0.25 + rand() * 0.3;
    const x = rand() * TILE_PX, y = rand() * TILE_PX;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 2, y + 7, x - 1, y + 14 + rand() * 10);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return Texture.from(c);
}

export function plankTexture(): Texture {
  const rand = makeRng(77);
  const [c, ctx] = canvas(64);
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 8; i++) {
    const t = 0.8 + rand() * 0.4;
    ctx.fillStyle = `rgb(${Math.round(74 * t)},${Math.round(56 * t)},${Math.round(36 * t)})`;
    ctx.fillRect(0, i * 8 + 0.8, 64, 6.4);
    ctx.fillStyle = '#241a0f';
    for (let n = 0; n < 2; n++) ctx.fillRect(6 + rand() * 50, i * 8 + 3, 1.6, 1.6); // nails
  }
  return Texture.from(c);
}

/** Tree canopy seen from above — players walk beneath it. */
export function canopyTexture(kind: 'pine' | 'broad', seed: number): Texture {
  const rand = makeRng(seed);
  const px = 96;
  const [c, ctx] = canvas(px);
  const cx = px / 2, cy = px / 2;
  const layers: Array<[number, string]> =
    kind === 'pine'
      ? [[44, '#0b1810'], [35, '#122618'], [26, '#1a3320'], [16, '#234027']]
      : [[44, '#15200f'], [35, '#1f2f15'], [26, '#2a3d1c'], [16, '#364a22']];
  for (const [r, color] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    const points = kind === 'pine' ? 14 : 10;
    for (let i = 0; i <= points; i++) {
      const a = (i / points) * Math.PI * 2;
      const jag = kind === 'pine' ? 0.72 + rand() * 0.34 : 0.86 + rand() * 0.2;
      const rr = r * jag;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  // moonlit highlight, upper-left
  ctx.fillStyle = kind === 'pine' ? '#2e5232' : '#46582a';
  for (let i = 0; i < 7; i++) {
    ctx.globalAlpha = 0.25 + rand() * 0.25;
    ctx.beginPath();
    ctx.ellipse(cx - 8 - rand() * 16, cy - 8 - rand() * 16, 3 + rand() * 5, 2 + rand() * 4, rand(), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return Texture.from(c);
}

/** Boulder cluster sized to a wall rect (8 px per meter). */
export function rockTexture(wMeters: number, hMeters: number, seed: number): Texture {
  const rand = makeRng(seed);
  const ppm = 8;
  const [c, ctx] = canvas(Math.ceil(wMeters * ppm), Math.ceil(hMeters * ppm));
  const n = Math.max(3, Math.round((wMeters * hMeters) / 28));
  for (let i = 0; i < n; i++) {
    const rx = (0.18 + rand() * 0.22) * wMeters * ppm;
    const ry = rx * (0.7 + rand() * 0.4);
    const x = rx + rand() * (wMeters * ppm - rx * 2);
    const y = ry + rand() * (hMeters * ppm - ry * 2);
    const rot = rand() * Math.PI;
    // shadow → base → highlight
    ctx.fillStyle = '#10131a';
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.ellipse(x + 2, y + 3, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = ['#3c424d', '#343a45', '#454c58'][Math.floor(rand() * 3)];
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a6373';
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(x - rx * 0.3, y - ry * 0.35, rx * 0.45, ry * 0.4, rot, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  return Texture.from(c);
}

export function graveTexture(): Texture {
  const [c, ctx] = canvas(22, 26);
  ctx.fillStyle = '#0c0e13';
  ctx.globalAlpha = 0.5;
  ctx.beginPath(); ctx.ellipse(11, 22, 9, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#3e4450';
  ctx.beginPath();
  ctx.moveTo(3, 22); ctx.lineTo(3, 9);
  ctx.arc(11, 9, 8, Math.PI, 0);
  ctx.lineTo(19, 22);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1d2129';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = '#262b35';
  ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(11, 14); ctx.moveTo(7.5, 9); ctx.lineTo(14.5, 9); ctx.stroke();
  return Texture.from(c);
}

/** Dark edges that pull the eye to the torchlight — redone on resize. */
export function vignetteTexture(w: number, h: number): Texture {
  const [c, ctx] = canvas(Math.max(2, Math.round(w / 4)), Math.max(2, Math.round(h / 4)));
  const g = ctx.createRadialGradient(
    c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.36,
    c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.72,
  );
  g.addColorStop(0, 'rgba(4,5,9,0)');
  g.addColorStop(1, 'rgba(4,5,9,0.62)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, c.width, c.height);
  return Texture.from(c);
}

/** World-space text rendered crisply regardless of zoom. */
export function worldText(text: string, sizeMeters: number, fill: number | string, alpha = 1, serif = false): Text {
  const t = new Text({
    text,
    style: {
      fill: typeof fill === 'number' ? hex(fill) : fill,
      fontSize: sizeMeters,
      fontFamily: serif ? 'Georgia, "Times New Roman", serif' : 'Segoe UI, sans-serif',
      letterSpacing: serif ? sizeMeters * 0.1 : 0,
      dropShadow: { alpha: 0.8, angle: Math.PI / 2, blur: 0.12, color: 0x000000, distance: sizeMeters * 0.07 },
    },
  });
  t.resolution = 28;
  t.alpha = alpha;
  t.anchor.set(0.5);
  return t;
}
