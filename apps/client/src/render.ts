import { Application, Assets, Container, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import { BLOCKERS, VALE, dist, type Rect } from '@sne/sim';
import type { Net } from './net';
import type { SimEvent } from '@sne/sim';
import {
  TILE_METERS,
  TILE_PX,
  canopyTexture,
  graveTexture,
  groundTexture,
  makeRng,
  plankTexture,
  rockTexture,
  vignetteTexture,
  waterTexture,
  worldText,
} from './art';
import { audio } from './audio';
import { ENCHANT_COLORS, createRig, drawWeapon, type Rig } from './rig';
import { createSpriteRig, spritesReady } from './spriterig';
import { hasLOS, visibilityPolygon } from './fog';

export const DEFAULT_PPM = 32; // pixels per meter — Nox proportions: ~45m wide, hero ~10% of screen height
export const MIN_PPM = 20;
export const MAX_PPM = 44;

export const CRESTS = [
  0xe8b923, 0x2ec4b6, 0xd7263d, 0x8338ec, 0x43aa8b, 0xffb703, 0x3a86ff, 0xef6ea1, 0x9aa0a6, 0xf1f1e6,
];

export const BAND_COLORS: Record<string, number> = {
  trinket: 0x9aa0a6,
  relic: 0x4f8df7,
  artifact: 0xa64ff7,
  crown: 0xff9b1a,
};

export interface Renderer {
  app: Application;
  world: Container;
  cursor: { x: number; y: number };
  toWorld: (clientX: number, clientY: number) => { x: number; y: number };
  setZoom: (ppm: number) => void;
  onEvent: (ev: SimEvent) => void;
}

interface Light {
  x: number;
  y: number;
  r: number;
  color: string; // 'r,g,b'
  strength: number;
  flicker?: number; // phase offset
}

interface Transient {
  c: Container;
  ttl: number;
  max: number;
  light?: Light;
  /** scale grows toward this as ttl burns down (shockwaves) */
  grow?: number;
}

const LIGHT_SCALE = 3; // lighting canvas at 1/3 screen res

export async function createRenderer(net: Net): Promise<Renderer> {
  // pre-rendered 3D props (same Blender camera/lighting as the characters)
  const PROP_SIZE: Record<string, number> = {
    menhir: 3.2, statue: 3.4, well: 3.0, cart: 3.4, barrel: 1.9, crate: 1.9,
    crystal: 2.4, mushrooms: 1.7, campfire: 2.2, deadtree: 4.2, column: 2.8,
  };
  let propTex: Record<string, Texture> = {};
  let wallTex: Record<string, Texture> = {};
  try {
    propTex = await Assets.load(Object.keys(PROP_SIZE).map((n) => `/props/${n}.png`));
    wallTex = await Assets.load(
      ['stone', 'vault', 'timber', 'rock'].flatMap((st2) => [`/walls/${st2}_h.png`, `/walls/${st2}_v.png`]),
    );
  } catch {
    console.warn('[render] props/walls missing — run tools/props scripts');
  }

  const app = new Application();
  await app.init({ resizeTo: window, background: 0x07090d, antialias: true });
  document.getElementById('app')!.appendChild(app.canvas);

  const world = new Container();
  world.scale.set(DEFAULT_PPM);
  app.stage.addChild(world);

  const tileScale = TILE_METERS / TILE_PX;

  // ================= ground =================
  const ground = new Container();
  world.addChild(ground);

  const base = new TilingSprite({ texture: groundTexture('Highland Barrow', 11), width: VALE.size, height: VALE.size });
  base.tileScale.set(tileScale);
  ground.addChild(base);

  VALE.zones.forEach((z, i) => {
    const t = new TilingSprite({ texture: groundTexture((z as any).floor ?? z.name, 31 + i * 7), width: z.rect.w + 8, height: z.rect.h + 8 });
    // masonry zones tile at half size so slabs read ~2m, not 4m
    const masonry = ['The Old Causeway', 'The Sunken Vault'].includes((z as any).floor ?? z.name);
    t.tileScale.set(tileScale * (masonry ? 0.5 : 1));
    t.position.set(z.rect.x - 4, z.rect.y - 4);
    ground.addChild(t);
    // organic auto-edge (the Nox way): a jittered border instead of a rectangle
    const er = makeRng(500 + i);
    const m = new Graphics();
    const pts: number[] = [];
    const walk = (x0: number, y0: number, x1: number, y1: number) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.max(2, Math.round(len / 4));
      const nx = (y1 - y0) / len, ny = -(x1 - x0) / len; // perpendicular
      for (let k2 = 0; k2 < steps; k2++) {
        const u = k2 / steps;
        const j = (er() - 0.5) * 1.6;
        pts.push(x0 + (x1 - x0) * u + nx * j, y0 + (y1 - y0) * u + ny * j);
      }
    };
    const { x, y, w, h } = z.rect;
    walk(x, y, x + w, y);
    walk(x + w, y, x + w, y + h);
    walk(x + w, y + h, x, y + h);
    walk(x, y + h, x, y);
    m.poly(pts).fill(0xffffff);
    ground.addChild(m);
    t.mask = m;
  });


  // rivers (animated) + banks + bridges
  const waterSprites: TilingSprite[] = [];
  for (const r of VALE.rivers) {
    const bank = new Graphics();
    bank.rect(r.x - 0.7, r.y, r.w + 1.4, r.h).fill(0x10181f);
    ground.addChild(bank);
    const w = new TilingSprite({ texture: waterTexture(101), width: r.w, height: r.h });
    w.tileScale.set(tileScale * 0.6);
    w.position.set(r.x, r.y);
    ground.addChild(w);
    waterSprites.push(w);
    const foam = new Graphics();
    foam.rect(r.x + 0.15, r.y, 0.25, r.h).fill({ color: 0x8fc3e8, alpha: 0.18 });
    foam.rect(r.x + r.w - 0.4, r.y, 0.25, r.h).fill({ color: 0x8fc3e8, alpha: 0.18 });
    ground.addChild(foam);
  }
  // plank bridges across the two gaps in the gorge river
  const gaps: Rect[] = [];
  for (const g of gaps) {
    const planks = new TilingSprite({ texture: plankTexture(), width: g.w, height: g.h });
    planks.tileScale.set(8 / 64);
    planks.position.set(g.x, g.y);
    ground.addChild(planks);
    const rails = new Graphics();
    rails.rect(g.x, g.y, g.w, 0.35).fill(0x241a0f);
    rails.rect(g.x, g.y + g.h - 0.35, g.w, 0.35).fill(0x241a0f);
    ground.addChild(rails);
  }

  // walls: tall vault masonry (drawn later, y-sorted) vs scattered boulders
  const pendingWalls: Array<[Rect, string]> = [];
  const inVault = (r: Rect) => r.x >= 185 && r.x + r.w <= 265 && r.y >= 185 && r.y + r.h <= 265;
  for (const wRect of VALE.walls) {
    if (inVault(wRect)) {
      pendingWalls.push([wRect, 'vault']);
    } else {
      const rocks = new Sprite(rockTexture(wRect.w, wRect.h, Math.round(wRect.x * 7 + wRect.y)));
      rocks.position.set(wRect.x, wRect.y);
      rocks.scale.set(1 / 8); // texture painted at 8 px/m
      ground.addChild(rocks);
    }
  }

  for (const g of VALE.spawnGlades) {
    const ring = new Graphics();
    ring.circle(g.x, g.y, 2.4).stroke({ width: 0.2, color: 0x4a5240, alpha: 0.5 });
    ring.circle(g.x, g.y, 0.4).fill({ color: 0x4a5240, alpha: 0.5 });
    ground.addChild(ring);
  }

  // hedgerows: dense bush-lines along their collision rects
  {
    const hr = makeRng(820);
    for (const hRect of VALE.hedges) {
      const along = Math.max(hRect.w, hRect.h);
      const horizontal = hRect.w >= hRect.h;
      for (let d2 = 0; d2 < along; d2 += 1.4) {
        const bx = horizontal ? hRect.x + d2 : hRect.x + hRect.w / 2 + (hr() - 0.5);
        const by = horizontal ? hRect.y + hRect.h / 2 + (hr() - 0.5) : hRect.y + d2;
        const bush = new Graphics();
        const r0 = 1.0 + hr() * 0.5;
        bush.circle(0, 0.25, r0).fill({ color: 0x04060a, alpha: 0.3 });
        bush.circle(0, 0, r0).fill(0x1c3018);
        bush.circle(-r0 * 0.3, -r0 * 0.3, r0 * 0.55).fill(0x2a4422);
        bush.position.set(bx, by);
        ground.addChild(bush);
      }
    }
  }

  // ---------- the deep places: bare-rock floors + heavy cave walls ----------
  for (const c of VALE.caves) {
    const floor = new TilingSprite({ texture: groundTexture('cave', 901), width: c.w, height: c.h });
    floor.tileScale.set(tileScale * 0.7);
    floor.position.set(c.x, c.y);
    ground.addChild(floor);
  }



  for (const wp of VALE.wallPlan) pendingWalls.push([wp.rect, wp.style]);

  for (const z of VALE.zones) {
    const label = worldText(z.name.toUpperCase(), 2.6, 0xcfc6ae, 0.32, true);
    label.position.set(z.rect.x + z.rect.w / 2, z.rect.y + 4.5);
    ground.addChild(label);
  }

  // ================= layers =================
  // one y-sorted stage: walls, props, loot, and players occlude each other by y
  const sortLayer = new Container();
  sortLayer.sortableChildren = true;
  const propLayer = sortLayer;
  const gateLayer = sortLayer;
  const lootLayer = sortLayer;
  const playerLayer = sortLayer;
  const fxLayer = new Container();
  const canopyLayer = new Container(); // tree crowns — players walk beneath
  const voidLayer = new Container(); // the black beyond the Vale
  world.addChild(sortLayer, fxLayer, canopyLayer, voidLayer);

  // tall walls: overlapping pieces along each run, each sorted by its base
  const WALL_M = 5.6; // world meters spanned by a 256px wall frame
  function wallShadow(r2: Rect): void {
    const g2 = new Graphics();
    g2.poly([
      r2.x + 0.8, r2.y + r2.h,
      r2.x + r2.w + 0.8, r2.y + r2.h,
      r2.x + r2.w + 2.4, r2.y + r2.h + 1.7,
      r2.x + 2.4, r2.y + r2.h + 1.7,
    ]).fill({ color: 0x04060a, alpha: 0.22 });
    ground.addChild(g2);
  }
  function wallRun(r2: Rect, style: string): Container {
    const c2 = new Container();
    c2.zIndex = r2.y + r2.h;
    const horiz = r2.w >= r2.h;
    const tex = wallTex[`/walls/${style}_${horiz ? 'h' : 'v'}.png`];
    if (!tex) {
      const g2 = new Graphics();
      g2.rect(r2.x, r2.y, r2.w, r2.h).fill(0x2b2f3a);
      c2.addChild(g2);
      sortLayer.addChild(c2);
      return c2;
    }
    wallShadow(r2);
    const sc = WALL_M / 256;
    if (horiz) {
      const n2 = Math.max(1, Math.ceil(r2.w / 3.4));
      for (let i2 = 0; i2 <= n2; i2++) {
        const px2 = r2.x + Math.min(r2.w, (i2 * r2.w) / n2);
        const spr2 = new Sprite(tex);
        spr2.anchor.set(0.5, 0.86);
        spr2.scale.set(sc);
        spr2.position.set(Math.max(r2.x + 1.6, Math.min(r2.x + r2.w - 1.6, px2)), r2.y + r2.h);
        spr2.zIndex = r2.y + r2.h;
        c2.addChild(spr2);
      }
    } else {
      const n2 = Math.max(1, Math.ceil(r2.h / 3.0));
      for (let i2 = n2; i2 >= 0; i2--) {
        const py2 = r2.y + Math.min(r2.h, (i2 * r2.h) / n2);
        const spr2 = new Sprite(tex);
        spr2.anchor.set(0.5, 0.86);
        spr2.scale.set(sc);
        spr2.position.set(r2.x + r2.w / 2, Math.max(r2.y + 1.2, py2));
        spr2.zIndex = spr2.position.y;
        c2.addChild(spr2);
      }
    }
    sortLayer.addChild(c2);
    return c2;
  }
  for (const [r3, st3] of pendingWalls) wallRun(r3, st3);

  // ================= decor scatter (deterministic) =================
  const torchLights: Light[] = [];
  const flames: Array<{ g: Graphics; phase: number }> = [];

  const rand = makeRng(20260610);

  function plantTree(x: number, y: number, kind: 'pine' | 'broad'): void {
    const scale = 0.8 + rand() * 0.55;
    const shadow = new Graphics();
    shadow.ellipse(0, 0, 4.6 * scale, 1.5 * scale).fill({ color: 0x04060a, alpha: 0.28 });
    shadow.rotation = 0.5; // the long afternoon shadow, thrown south-east
    shadow.position.set(x + 2.4 * scale, y + 1.6 * scale);
    ground.addChild(shadow);
    const trunk = new Graphics();
    trunk.circle(x, y, 0.42 * scale).fill(0x2c2014).stroke({ width: 0.1, color: 0x191107 });
    trunk.zIndex = y;
    propLayer.addChild(trunk);
    const canopy = new Sprite(canopyTexture(kind, 9000 + Math.round(rand() * 4)));
    canopy.anchor.set(0.5);
    canopy.position.set(x, y);
    canopy.rotation = rand() * Math.PI * 2;
    canopy.scale.set((scale * 8.5) / 96); // 96px texture ≈ 8.5m crown
    canopy.alpha = 0.96;
    canopyLayer.addChild(canopy);
  }

  for (const ts of VALE.treeSpots) plantTree(ts.x, ts.y, ts.kind);

  function placeTorch(x: number, y: number): void {
    const pole = new Graphics();
    pole.rect(x - 0.09, y - 1.0, 0.18, 1.15).fill(0x33241a).stroke({ width: 0.05, color: 0x16100a });
    pole.circle(x, y - 1.05, 0.16).fill(0x222); // sconce
    pole.zIndex = y;
    propLayer.addChild(pole);
    const flame = new Graphics();
    flame.circle(0, 0, 0.34).fill({ color: 0xff9c33, alpha: 0.85 });
    flame.circle(0, -0.05, 0.18).fill({ color: 0xffe9a3, alpha: 0.95 });
    flame.position.set(x, y - 1.15);
    fxLayer.addChild(flame);
    const phase = rand() * 10;
    flames.push({ g: flame, phase });
    torchLights.push({ x, y: y - 1, r: 9, color: '255,170,80', strength: 0.55, flicker: phase });
  }
  const torchSpots: Array<[number, number]> = [...VALE.torchSpots];
  for (const g of VALE.gateSites) torchSpots.push([g.x - 3.2, g.y + 1.2], [g.x + 3.2, g.y + 1.2]);
  for (const [x, y] of torchSpots) placeTorch(x, y);

  // ---------- pre-rendered props + glow + particles (all map data) ----------
  const propLights: Light[] = [];
  function placeProp(name: string, x: number, y: number, opts: { flip?: boolean } = {}): void {
    const tex = propTex[`/props/${name}.png`];
    if (!tex) return;
    const size = PROP_SIZE[name];
    const sh = new Graphics();
    sh.ellipse(0, 0, size * 0.62, size * 0.2).fill({ color: 0x04060a, alpha: 0.26 });
    sh.rotation = 0.5;
    sh.position.set(x + size * 0.4, y + size * 0.22);
    ground.addChild(sh);
    const spr = new Sprite(tex);
    spr.anchor.set(0.5, 0.8);
    spr.scale.set(size / 160);
    if (opts.flip) spr.scale.x *= -1;
    spr.position.set(x, y);
    spr.zIndex = y;
    propLayer.addChild(spr);
  }
  for (const ps2 of VALE.propSpots) placeProp(ps2.name, ps2.x, ps2.y, { flip: ps2.flip });
  for (const [mx, my] of VALE.mushroomSpots) {
    placeProp('mushrooms', mx, my);
    propLights.push({ x: mx, y: my, r: 4, color: '90,220,90', strength: 0.3, flicker: mx });
  }
  for (const [cx, cy] of VALE.crystalSpots) {
    placeProp('crystal', cx, cy);
    propLights.push({ x: cx, y: cy, r: 6, color: '90,190,255', strength: 0.5, flicker: cx });
  }
  const emberSpots: Array<[number, number]> = [...VALE.campfireSpots];
  for (const [fx2, fy] of emberSpots) {
    placeProp('campfire', fx2, fy);
    torchLights.push({ x: fx2, y: fy, r: 11, color: '255,160,70', strength: 0.65, flicker: fy });
  }
  const embers: Array<{ g: Graphics; ox: number; oy: number; ph: number }> = [];
  for (const [fx2, fy] of emberSpots) {
    for (let i = 0; i < 4; i++) {
      const g = new Graphics();
      g.circle(0, 0, 0.07).fill({ color: 0xffa040, alpha: 0.9 });
      fxLayer.addChild(g);
      embers.push({ g, ox: fx2, oy: fy, ph: i * 1.7 + fx2 });
    }
  }
  const fireflies: Array<{ g: Graphics; ox: number; oy: number; ph: number }> = [];
  {
    const fenRng = makeRng(777);
    const fr = VALE.firefliesRect;
    for (let i = 0; i < 12; i++) {
      const g = new Graphics();
      g.circle(0, 0, 0.09).fill({ color: 0xc8ff7a, alpha: 0.9 });
      fxLayer.addChild(g);
      fireflies.push({ g, ox: fr.x + fenRng() * fr.w, oy: fr.y + fenRng() * fr.h, ph: fenRng() * 10 });
    }
  }

  // ================= gates =================
  const gateSprites = new Map<number, { arch: Graphics; portal: Graphics; lit: boolean }>();
  function drawGateStatic(id: number, x: number, y: number, lit: boolean): void {
    let entry = gateSprites.get(id);
    if (!entry) {
      const portal = new Graphics();
      const arch = new Graphics();
      portal.zIndex = y + 2.5;
      arch.zIndex = y + 2.6;
      gateLayer.addChild(portal, arch);
      const t = worldText(`GATE ${id + 1}`, 1.15, 0xa9a290, 0.75, true);
      t.position.set(x, y - 6);
      t.zIndex = y + 2.7;
      gateLayer.addChild(t);
      entry = { arch, portal, lit: !lit }; // force first draw
      gateSprites.set(id, entry);
    }
    if (entry.lit === lit) return;
    entry.lit = lit;
    const stone = lit ? 0x6a5a36 : 0x474c58;
    const rim = lit ? 0xcfa84e : 0x5d6370;
    const a = entry.arch;
    a.clear();
    a.ellipse(x, y + 2.6, 3.6, 0.8).fill({ color: 0x05070a, alpha: 0.4 }); // shadow
    // pillars with stone courses
    for (const px of [-2.6, 1.5]) {
      a.rect(x + px, y - 3.6, 1.1, 6.2).fill(stone).stroke({ width: 0.12, color: 0x14161c });
      for (let i = 1; i < 5; i++) a.moveTo(x + px, y - 3.6 + i * 1.24).lineTo(x + px + 1.1, y - 3.6 + i * 1.24).stroke({ width: 0.08, color: 0x14161c, alpha: 0.8 });
      a.rect(x + px - 0.15, y - 3.6, 1.4, 0.45).fill(rim); // capital
      a.rect(x + px - 0.15, y + 2.25, 1.4, 0.45).fill(rim); // base
    }
    a.rect(x - 3.1, y - 4.6, 6.2, 1.1).fill(stone).stroke({ width: 0.12, color: 0x14161c }); // lintel
    a.rect(x - 3.1, y - 4.6, 6.2, 0.3).fill({ color: rim, alpha: 0.9 });
  }

  // ================= loot =================
  const lootSprites = new Map<string, { c: Container; band: string; pulse: Graphics | null }>();
  function upsertLoot(l: any): void {
    if (lootSprites.has(l.id)) return;
    const c = new Container();
    const color = BAND_COLORS[l.band] ?? 0x9aa0a6;
    const g = new Graphics();
    let pulse: Graphics | null = null;

    if (l.kind === 'chest') {
      g.ellipse(0.1, 0.4, 1.7, 0.8).fill({ color: 0x05070a, alpha: 0.4 });
      g.roundRect(-1.4, -1.0, 2.8, 2.1, 0.3).fill(0x3a2c1c).stroke({ width: 0.14, color: 0x1c1208 });
      g.roundRect(-1.4, -1.0, 2.8, 0.75, 0.3).fill(0x4a3a26); // lid
      g.rect(-1.4, -0.3, 2.8, 0.32).fill({ color, alpha: 0.95 }); // metal band
      g.rect(-0.22, -0.45, 0.44, 0.7).fill({ color, alpha: 0.9 }); // clasp
      g.circle(0, -0.1, 0.12).fill(0x14100a);
      if (l.band === 'crown' || l.band === 'artifact') {
        const beam = new Graphics();
        beam.moveTo(-0.7, 0).lineTo(-0.25, -8.5).lineTo(0.25, -8.5).lineTo(0.7, 0).closePath().fill({ color, alpha: 0.2 });
        c.addChild(beam);
      }
    } else if (l.band === 'crown') {
      g.ellipse(0, 0.5, 1.2, 0.5).fill({ color: 0x05070a, alpha: 0.4 });
      g.moveTo(-1.0, 0.4).lineTo(-1.0, -0.5).lineTo(-0.5, 0).lineTo(0, -0.9).lineTo(0.5, 0).lineTo(1.0, -0.5).lineTo(1.0, 0.4).closePath()
        .fill(0xffc23e).stroke({ width: 0.1, color: 0x8a5f12 });
      g.circle(0, -0.05, 0.16).fill(0xd7263d); // jewel
      pulse = new Graphics();
      pulse.circle(0, 0, 1.9).stroke({ width: 0.12, color: 0xffc23e, alpha: 0.5 });
      c.addChild(pulse);
    } else if (l.band === 'artifact') {
      g.ellipse(0, 0.5, 0.9, 0.4).fill({ color: 0x05070a, alpha: 0.4 });
      g.circle(0, 0, 0.62).fill(0x3a1f5c).stroke({ width: 0.1, color });
      g.circle(-0.15, -0.15, 0.22).fill({ color: 0xd9b8ff, alpha: 0.9 });
      pulse = new Graphics();
      pulse.circle(0, 0, 1.4).stroke({ width: 0.1, color, alpha: 0.5 });
      c.addChild(pulse);
    } else {
      g.ellipse(0, 0.35, 0.75, 0.3).fill({ color: 0x05070a, alpha: 0.35 });
      g.moveTo(0, -0.85).lineTo(0.72, 0).lineTo(0, 0.85).lineTo(-0.72, 0).closePath()
        .fill(color).stroke({ width: 0.12, color: 0x0a0c10 });
      g.moveTo(0, -0.85).lineTo(0.72, 0).lineTo(0, 0).closePath().fill({ color: 0xffffff, alpha: 0.25 }); // facet
    }
    c.addChild(g);
    const t = worldText(`$${Number(l.value).toFixed(2)}`, 1.0, color, 0.95);
    t.position.set(0, 2.1);
    c.addChild(t);
    c.position.set(l.x, l.y);
    c.zIndex = l.y;
    lootLayer.addChild(c);
    lootSprites.set(l.id, { c, band: l.band, pulse });
  }

  // ================= ground weapons =================
  const WEAPON_LABEL: Record<string, string> = {
    dagger: 'Dagger',
    sword: 'Short Sword',
    greatsword: 'Greatsword',
    hammer: 'Warhammer',
    greatsword_fire: 'Fiery Greatsword',
    greatsword_ice: 'Frozen Greatsword',
    greatsword_storm: 'Storm Greatsword',
    greatsword_venom: 'Venom Greatsword',
  };
  const weaponSprites = new Map<string, { c: Container; g: Graphics; ring: Graphics; label: any; kind: string }>();
  function upsertWeapon(w: any): void {
    let e = weaponSprites.get(w.id);
    if (!e) {
      const c = new Container();
      const shadow = new Graphics();
      shadow.ellipse(0, 0.4, 1.4, 0.55).fill({ color: 0x05070a, alpha: 0.4 });
      const ring = new Graphics();
      ring.circle(0, 0, 1.7).stroke({ width: 0.14, color: 0xfff2cd, alpha: 0.55 });
      const g = new Graphics();
      g.rotation = 2.3; // lying on the ground
      g.scale.set(1.5);
      const label = worldText('', 1.0, 0xfff2cd, 0.9, true);
      label.position.set(0, 2.5);
      c.addChild(shadow, ring, g, label);
      c.position.set(w.x, w.y);
      c.zIndex = w.y;
      lootLayer.addChild(c);
      e = { c, g, ring, label, kind: '' };
      weaponSprites.set(w.id, e);
    }
    if (e.kind !== w.kind) {
      e.kind = w.kind;
      drawWeapon(e.g, w.kind);
      e.label.text = WEAPON_LABEL[w.kind] ?? w.kind;
    }
    e.c.position.set(w.x, w.y);
  }

  // ================= ground backpacks =================
  const PACK_LABEL: Record<string, string> = {
    satchel: 'Satchel',
    pack: "Adventurer's Pack",
    rucksack: "Giant's Rucksack",
  };
  const packSprites = new Map<string, { c: Container; g: Graphics; ring: Graphics; label: any; kind: string }>();
  function drawPack(g: Graphics, kind: string): void {
    g.clear();
    const big = kind === 'rucksack';
    const w = big ? 1.5 : 1.2;
    const h = big ? 1.7 : 1.3;
    const leather = big ? 0x6b4a26 : 0x55432a;
    g.ellipse(0, h / 2 - 0.1, w * 0.7, 0.35).fill({ color: 0x05070a, alpha: 0.4 });
    g.roundRect(-w / 2, -h / 2, w, h, 0.3).fill(leather).stroke({ width: 0.07, color: dark2(leather, 0.5) });
    g.roundRect(-w / 2, -h / 2, w, h * 0.38, 0.3).fill(dark2(leather, 0.78)); // flap
    g.rect(-w * 0.28, -h / 2, 0.12, h).fill(dark2(leather, 0.55)); // straps
    g.rect(w * 0.16, -h / 2, 0.12, h).fill(dark2(leather, 0.55));
    g.circle(0, -h * 0.06, 0.09).fill(0xc9b07a); // buckle
  }
  function dark2(c: number, f: number): number {
    const r = Math.round(((c >> 16) & 0xff) * f);
    const gr = Math.round(((c >> 8) & 0xff) * f);
    const b = Math.round((c & 0xff) * f);
    return (r << 16) | (gr << 8) | b;
  }
  function upsertPack(b: any): void {
    let e = packSprites.get(b.id);
    if (!e) {
      const c = new Container();
      const ring = new Graphics();
      ring.circle(0, 0, 1.6).stroke({ width: 0.13, color: 0xc9b07a, alpha: 0.55 });
      const g = new Graphics();
      const label = worldText('', 1.0, 0xc9b07a, 0.9, true);
      label.position.set(0, 2.3);
      c.addChild(ring, g, label);
      c.position.set(b.x, b.y);
      c.zIndex = b.y;
      lootLayer.addChild(c);
      e = { c, g, ring, label, kind: '' };
      packSprites.set(b.id, e);
    }
    if (e.kind !== b.kind) {
      e.kind = b.kind;
      drawPack(e.g, b.kind);
      e.label.text = PACK_LABEL[b.kind] ?? b.kind;
    }
    e.c.position.set(b.x, b.y);
  }

  // ================= potions + tomes =================
  const potionSprites = new Map<string, Container>();
  function upsertPotion(pt: any): void {
    if (potionSprites.has(pt.id)) return;
    const c = new Container();
    const g = new Graphics();
    const color = pt.kind === 'heal' ? 0xc92e3f : 0x3b6fe0;
    g.ellipse(0, 0.45, 0.55, 0.22).fill({ color: 0x05070a, alpha: 0.35 });
    g.circle(0, 0.08, 0.34).fill(color).stroke({ width: 0.06, color: 0x10131a }); // bulb
    g.rect(-0.1, -0.5, 0.2, 0.32).fill(0x9aa4b5); // neck
    g.rect(-0.13, -0.58, 0.26, 0.1).fill(0x5a4226); // cork
    g.circle(-0.1, 0, 0.09).fill({ color: 0xffffff, alpha: 0.5 }); // glint
    c.addChild(g);
    c.position.set(pt.x, pt.y);
    c.zIndex = pt.y;
    lootLayer.addChild(c);
    potionSprites.set(pt.id, c);
  }
  const bookSprites = new Map<string, { c: Container; glow: Graphics }>();
  function upsertBook(b: any): void {
    if (bookSprites.has(b.id)) return;
    const c = new Container();
    const glow = new Graphics();
    glow.circle(0, 0, 1.6).fill({ color: 0xa64ff7, alpha: 0.18 });
    const g = new Graphics();
    g.ellipse(0, 0.5, 0.9, 0.32).fill({ color: 0x05070a, alpha: 0.4 });
    g.roundRect(-0.7, -0.5, 1.4, 1.0, 0.1).fill(0x3a1f5c).stroke({ width: 0.08, color: 0xc9b07a }); // tome
    g.rect(-0.06, -0.5, 0.12, 1.0).fill(0xc9b07a); // spine
    g.moveTo(0.18, -0.2).lineTo(0.44, -0.2).moveTo(0.31, -0.33).lineTo(0.31, -0.07).stroke({ width: 0.07, color: 0xd9b8ff }); // rune
    c.addChild(glow, g);
    c.position.set(b.x, b.y);
    c.zIndex = b.y;
    lootLayer.addChild(c);
    bookSprites.set(b.id, { c, glow });
  }

  // ================= ground armor (spy gear) =================
  const ARMOR_LABEL: Record<string, string> = {
    boots_speed: 'Boots of Speed',
    robe_shadows: 'Robe of Shadows',
  };
  const armorSprites = new Map<string, Container>();
  function upsertArmor(a: any): void {
    if (armorSprites.has(a.id)) return;
    const c = new Container();
    const ring = new Graphics();
    ring.circle(0, 0, 1.5).stroke({ width: 0.13, color: 0x9ad1ff, alpha: 0.55 });
    const g = new Graphics();
    g.ellipse(0, 0.45, 1.0, 0.4).fill({ color: 0x05070a, alpha: 0.4 });
    if (a.kind === 'boots_speed') {
      for (const sx of [-0.32, 0.32]) {
        g.roundRect(sx - 0.18, -0.45, 0.36, 0.75, 0.12).fill(0x6a4a26).stroke({ width: 0.06, color: 0x33240f });
        g.roundRect(sx - 0.22, 0.1, 0.44, 0.3, 0.1).fill(0x4a3318); // the foot
        g.moveTo(sx - 0.1, -0.3).lineTo(sx + 0.1, -0.3).stroke({ width: 0.05, color: 0xc9b07a }); // gilded trim
      }
    } else {
      g.moveTo(-0.7, -0.5).quadraticCurveTo(0, -0.75, 0.7, -0.5).lineTo(0.5, 0.55).quadraticCurveTo(0, 0.72, -0.5, 0.55)
        .closePath().fill(0x232636).stroke({ width: 0.07, color: 0x0f1118 });
      g.moveTo(0, -0.6).lineTo(0, 0.6).stroke({ width: 0.05, color: 0x3a4054 }); // folded seam
    }
    const label = worldText(ARMOR_LABEL[a.kind] ?? a.kind, 1.0, 0x9ad1ff, 0.9, true);
    label.position.set(0, 2.3);
    c.addChild(ring, g, label);
    c.position.set(a.x, a.y);
    c.zIndex = a.y;
    lootLayer.addChild(c);
    armorSprites.set(a.id, c);
  }

  // ---------- Nox walls: secrets that slide, cracked stone that shatters ----------
  const SECRET_STYLE: Record<number, string> = { 0: 'vault', 1: 'rock', 2: 'stone' };
  const secretSprites = new Map<string, Container>();
  VALE.secretWalls.forEach((r, i) => {
    const c2 = wallRun(r, SECRET_STYLE[i] ?? 'rock');
    secretSprites.set(`S${i}`, c2);
  });
  const CRACK_STYLE: Record<number, string> = { 0: 'rock', 1: 'vault', 2: 'rock', 3: 'timber' };
  const crackedSprites = new Map<string, { intact: Container; rubble: Graphics }>();
  VALE.crackedWalls.forEach((r, i) => {
    const intact = wallRun(r, CRACK_STYLE[i] ?? 'rock');
    const cr = makeRng(70 + i);
    // the cracks that give it away, scrawled over the face
    const crackG = new Graphics();
    for (let c3 = 0; c3 < 3; c3++) {
      let cx2 = r.x + cr() * r.w, cy2 = r.y + cr() * r.h;
      crackG.moveTo(cx2, cy2 - 1.4);
      for (let s2 = 0; s2 < 3; s2++) {
        cx2 += (cr() - 0.5) * r.w * 0.7;
        cy2 += (cr() - 0.5) * r.h * 0.7;
        crackG.lineTo(Math.max(r.x, Math.min(r.x + r.w, cx2)), Math.max(r.y - 1.4, Math.min(r.y + r.h, cy2)));
      }
      crackG.stroke({ width: 0.16, color: 0x0a0b10, alpha: 0.95 });
    }
    crackG.zIndex = r.y + r.h + 0.01;
    intact.addChild(crackG);
    const rubble = new Graphics();
    for (let b2 = 0; b2 < 7; b2++) {
      rubble.ellipse(r.x + cr() * r.w, r.y + cr() * r.h, 0.5 + cr() * 0.5, 0.4 + cr() * 0.4).fill(0x232730);
    }
    rubble.visible = false;
    ground.addChild(rubble);
    crackedSprites.set(`C${i}`, { intact, rubble });
  });

  // harpoon ropes, redrawn each frame
  const ropes = new Graphics();
  fxLayer.addChild(ropes);

  // ================= smoke clouds + decoys =================
  const smokeSprites = new Map<string, { c: Container; puffs: Graphics[] }>();
  function upsertSmoke(s: any): void {
    if (smokeSprites.has(s.id)) return;
    const c = new Container();
    const puffs: Graphics[] = [];
    for (let i = 0; i < 7; i++) {
      const g = new Graphics();
      const a = (i / 7) * Math.PI * 2;
      const r = i === 0 ? 0 : 2.2 + (i % 3) * 0.8;
      g.circle(0, 0, 2.2 + (i % 3) * 0.7).fill({ color: 0x3a3f4a, alpha: 0.55 });
      g.circle(-0.5, -0.5, 1.3).fill({ color: 0x555c6a, alpha: 0.4 });
      g.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.8);
      c.addChild(g);
      puffs.push(g);
    }
    c.position.set(s.x, s.y);
    fxLayer.addChild(c);
    smokeSprites.set(s.id, { c, puffs });
  }
  const SMOKE_R = 5;
  function inSmokeClient(st: any, pt: { x: number; y: number }): boolean {
    let inside = false;
    st.smokes?.forEach((s: any) => {
      if (!inside && Math.hypot(s.x - pt.x, s.y - pt.y) <= SMOKE_R) inside = true;
    });
    return inside;
  }

  const decoyRigs = new Map<string, Rig>();

  // ================= players =================
  interface Tracked {
    rig: Rig;
    lastHp: number;
    lastSwings: number;
    lastWeapon: string;
    lastHpPots: number;
    lastMpPots: number;
    wasAlive: boolean;
    wasExtracted: boolean;
    wasChanneling: string;
  }
  const players = new Map<string, Tracked>();
  function upsertPlayer(p: any): Tracked {
    let tr = players.get(p.id);
    if (!tr) {
      const crest = CRESTS[p.crest % CRESTS.length];
      const isMe = p.id === net.sessionId;
      // pre-rendered sprite rig when that class's sheets loaded, vector fallback
      const rig = spritesReady(p.classId)
        ? createSpriteRig(p.classId, crest, isMe, p.name)
        : createRig(crest, p.classId, isMe, p.name);
      rig.root.position.set(p.x, p.y);
      playerLayer.addChild(rig.root);
      tr = {
        rig,
        lastHp: p.hp,
        lastSwings: p.swings ?? 0,
        lastWeapon: p.weapon ?? '',
        lastHpPots: p.hpPots ?? 0,
        lastMpPots: p.mpPots ?? 0,
        wasAlive: true,
        wasExtracted: false,
        wasChanneling: '',
      };
      players.set(p.id, tr);
    }
    return tr;
  }

  // ================= transients =================
  const transients: Transient[] = [];
  function spawnBlood(x: number, y: number): void {
    const g = new Graphics();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.5;
      g.circle(Math.cos(a) * (0.3 + i * 0.12), Math.sin(a) * (0.3 + i * 0.1), 0.16 - i * 0.015).fill(0xa31621);
    }
    const c = new Container();
    c.addChild(g);
    c.position.set(x, y);
    fxLayer.addChild(c);
    transients.push({ c, ttl: 0.35, max: 0.35 });
  }
  function spawnShockwave(x: number, y: number, radius: number): void {
    const c = new Container();
    const g = new Graphics();
    g.circle(0, 0, radius).stroke({ width: 0.5, color: 0xffe9a3, alpha: 0.8 });
    g.circle(0, 0, radius * 0.6).stroke({ width: 0.3, color: 0xffffff, alpha: 0.5 });
    c.addChild(g);
    c.scale.set(0.2);
    c.position.set(x, y);
    fxLayer.addChild(c);
    transients.push({ c, ttl: 0.45, max: 0.45, grow: 1 });
  }
  function spawnPillar(x: number, y: number, color: number): void {
    const c = new Container();
    const g = new Graphics();
    g.moveTo(-1.4, 0).lineTo(-0.5, -14).lineTo(0.5, -14).lineTo(1.4, 0).closePath().fill({ color, alpha: 0.5 });
    g.ellipse(0, 0, 2.2, 0.9).fill({ color, alpha: 0.5 });
    c.addChild(g);
    c.position.set(x, y);
    fxLayer.addChild(c);
    transients.push({ c, ttl: 1.4, max: 1.4, light: { x, y, r: 14, color: '255,214,120', strength: 0.9 } });
  }

  // ================= lighting overlay =================
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d')!;
  let lightTexture = Texture.from(lightCanvas);
  const lightSprite = new Sprite(lightTexture);
  lightSprite.blendMode = 'multiply';
  app.stage.addChild(lightSprite);

  let vignette = new Sprite(vignetteTexture(app.screen.width, app.screen.height));
  app.stage.addChild(vignette);
  let vigW = app.screen.width;

  // minimap above the lighting/vignette
  const MINI = 0.32;
  const minimap = new Container();
  const miniBase = new Graphics();
  miniBase.rect(0, 0, VALE.size * MINI, VALE.size * MINI).fill({ color: 0x0a0c10, alpha: 0.85 });
  for (const z of VALE.zones) {
    miniBase.rect(z.rect.x * MINI, z.rect.y * MINI, z.rect.w * MINI, z.rect.h * MINI).fill({ color: z.tint, alpha: 0.9 });
  }
  for (const r of VALE.rivers) {
    miniBase.rect(r.x * MINI, r.y * MINI, r.w * MINI, r.h * MINI).fill(0x1d4060);
  }
  for (const c of VALE.caves) {
    miniBase.rect(c.x * MINI, c.y * MINI, c.w * MINI, c.h * MINI).fill({ color: 0x05060a, alpha: 0.9 });
  }
  miniBase.rect(0, 0, VALE.size * MINI, VALE.size * MINI).stroke({ width: 1.4, color: 0x6a5a36 });
  const miniDots = new Graphics();
  minimap.addChild(miniBase, miniDots);
  app.stage.addChild(minimap);

  function ensureOverlaySizes(): void {
    const w = Math.max(2, Math.ceil(app.screen.width / LIGHT_SCALE));
    const h = Math.max(2, Math.ceil(app.screen.height / LIGHT_SCALE));
    if (lightCanvas.width !== w || lightCanvas.height !== h) {
      lightCanvas.width = w;
      lightCanvas.height = h;
      lightTexture.destroy(true);
      lightTexture = Texture.from(lightCanvas);
      lightSprite.texture = lightTexture;
    }
    lightSprite.width = app.screen.width;
    lightSprite.height = app.screen.height;
    if (vigW !== app.screen.width) {
      vigW = app.screen.width;
      vignette.destroy(true);
      vignette = new Sprite(vignetteTexture(app.screen.width, app.screen.height));
      app.stage.addChildAt(vignette, app.stage.getChildIndex(minimap));
    }
    vignette.width = app.screen.width;
    vignette.height = app.screen.height;
  }

  const AMBIENT: Record<string, [number, number, number]> = {
    lobby: [150, 154, 168],
    reveal: [150, 154, 168],
    scour: [92, 98, 122],
    finalFive: [74, 80, 108],
    grace: [148, 138, 170],
    ended: [120, 124, 140],
  };

  // ================= TrueSight fog =================
  const staticFogWalls: Rect[] = VALE.wallPlan.map((wp2) => wp2.rect);
  let fogWalls: Rect[] = [];
  let fogKey = 'init';
  function rebuildFogWalls(st2: any): void {
    const key = `${st2.secretsOpen ?? ''}|${st2.crackedLeft ?? ''}`;
    if (key === fogKey) return;
    fogKey = key;
    const openSet = new Set((st2.secretsOpen ?? '').split(',').filter(Boolean));
    const leftSet = new Set((st2.crackedLeft ?? '').split(',').filter(Boolean));
    fogWalls = [...staticFogWalls];
    VALE.secretWalls.forEach((r2, i2) => {
      if (!openSet.has(`S${i2}`)) fogWalls.push(r2);
    });
    VALE.crackedWalls.forEach((r2, i2) => {
      if (leftSet.has(`C${i2}`)) fogWalls.push(r2);
    });
  }
  const losCache = new Map<string, boolean>();
  let losTimer = 0;
  let visPts: number[] = [];

  // ================= events (flashes, pillars) =================
  let flashT = 0;
  let shakeT = 0;
  let lastPhase = '';
  function onEvent(ev: SimEvent): void {
    if (ev.t === 'angel') flashT = ev.granted ? 1.6 : 0.9;
    if (ev.t === 'extracted') {
      const tr = players.get(ev.id);
      if (tr) spawnPillar(tr.rig.root.position.x, tr.rig.root.position.y, 0xffd166);
    }
    if (ev.t === 'gatesLit') flashT = Math.max(flashT, 0.5);
    if (ev.t === 'chargeHit') {
      const tr = players.get(ev.targetId ?? ev.id);
      if (tr) {
        const burst = new Graphics();
        burst.circle(0, 0, 1.6).stroke({ width: 0.3, color: ev.targetId ? 0xffd166 : 0x9aa4b5 });
        const c = new Container();
        c.addChild(burst);
        c.position.set(tr.rig.root.position.x, tr.rig.root.position.y);
        fxLayer.addChild(c);
        transients.push({ c, ttl: 0.4, max: 0.4 });
      }
      if (ev.targetId === net.sessionId || ev.id === net.sessionId) shakeT = 0.3;
    }
    if (ev.t === 'warcry') {
      const tr = players.get(ev.id);
      if (tr) spawnShockwave(tr.rig.root.position.x, tr.rig.root.position.y, 9);
      if (ev.id === net.sessionId || ev.stunned.includes(net.sessionId)) shakeT = 0.25;
    }
    if (ev.t === 'wallbreak') {
      const burst = new Graphics();
      for (let i3 = 0; i3 < 8; i3++) {
        const a3 = (i3 / 8) * Math.PI * 2 + 0.3;
        burst.ellipse(Math.cos(a3) * (0.6 + (i3 % 3) * 0.5), Math.sin(a3) * (0.5 + (i3 % 2) * 0.5), 0.32, 0.26)
          .fill(i3 % 2 ? 0x3a3f4a : 0x232730);
      }
      const bc2 = new Container();
      bc2.addChild(burst);
      bc2.position.set(ev.x, ev.y);
      fxLayer.addChild(bc2);
      transients.push({ c: bc2, ttl: 0.8, max: 0.8, grow: 1.2 });
      shakeT = Math.max(shakeT, 0.2);
    }
    if (ev.t === 'groundbreaker') {
      // the smashed hole at the launch point, lingering
      const hole = new Graphics();
      hole.ellipse(0, 0, 2.2, 1.6).fill(0x0a0c10).stroke({ width: 0.3, color: 0x2c2418 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        hole.moveTo(Math.cos(a) * 2.2, Math.sin(a) * 1.6).lineTo(Math.cos(a) * 3.2, Math.sin(a) * 2.4)
          .stroke({ width: 0.22, color: 0x1c1812 });
      }
      const hc = new Container();
      hc.addChild(hole);
      hc.position.set(ev.fromX, ev.fromY);
      fxLayer.addChild(hc);
      transients.push({ c: hc, ttl: 8, max: 8 });
      spawnShockwave(ev.fromX, ev.fromY, 5);
      shakeT = Math.max(shakeT, 0.3);
      // dirt eruption at the exit, when the tunneler emerges
      setTimeout(() => {
        const burst = new Graphics();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + 0.4;
          burst.circle(Math.cos(a) * (0.5 + (i % 3) * 0.5), Math.sin(a) * (0.4 + (i % 3) * 0.4), 0.3 - (i % 3) * 0.06)
            .fill(i % 2 ? 0x4a3826 : 0x2c2418);
        }
        const bc = new Container();
        bc.addChild(burst);
        bc.position.set(ev.toX, ev.toY);
        fxLayer.addChild(bc);
        transients.push({ c: bc, ttl: 0.7, max: 0.7, grow: 1.4 });
      }, 1900);
    }
  }

  // ================= frame loop =================
  const cursor = { x: app.screen.width / 2, y: app.screen.height / 2 };
  let now = 0;

  app.ticker.add((ticker) => {
    const st = net.state();
    if (!st) return;
    const dt = Math.min(0.1, ticker.deltaMS / 1000);
    now += dt;
    const ppm = world.scale.x;
    const me = st.players?.get?.(net.sessionId);

    // water flow + torch flicker
    for (const w of waterSprites) w.tilePosition.y += dt * 14;
    for (const f of flames) {
      const s = 0.82 + 0.2 * Math.sin(now * 12 + f.phase) + 0.09 * Math.sin(now * 31 + f.phase * 2.3);
      f.g.scale.set(s);
      f.g.alpha = 0.75 + 0.25 * Math.sin(now * 17 + f.phase);
    }
    for (const e2 of embers) {
      const t2 = (now * 0.45 + e2.ph) % 1;
      e2.g.position.set(e2.ox + Math.sin((now + e2.ph) * 2.2) * 0.4, e2.oy - 0.3 - t2 * 2.4);
      e2.g.alpha = (1 - t2) * 0.85;
    }
    for (const ff of fireflies) {
      ff.g.position.set(
        ff.ox + Math.sin(now * 0.5 + ff.ph) * 3.2 + Math.sin(now * 1.7 + ff.ph * 2) * 0.8,
        ff.oy + Math.cos(now * 0.4 + ff.ph * 1.3) * 2.6,
      );
      ff.g.alpha = 0.35 + 0.55 * Math.max(0, Math.sin(now * 1.6 + ff.ph * 3));
    }

    st.gates?.forEach((g: any) => drawGateStatic(g.id, g.x, g.y, g.lit));

    // TrueSight: the world is what your sightlines say it is
    rebuildFogWalls(st);
    const meRig = players.get(net.sessionId)?.rig;
    const eye = meRig && me?.alive ? meRig.root.position : null;
    if (eye) visPts = visibilityPolygon(eye.x, eye.y, fogWalls, 55);
    losTimer -= dt;
    if (losTimer <= 0) {
      losTimer = 0.12;
      losCache.clear();
      if (eye) {
        const check = (id2: string, px2: number, py2: number) =>
          losCache.set(id2, hasLOS(eye.x, eye.y, px2, py2, fogWalls));
        st.players?.forEach((p2: any) => {
          if (p2.id !== net.sessionId) check(p2.id, p2.x, p2.y);
        });
        st.decoys?.forEach((d2: any) => check(d2.id, d2.x, d2.y));
        const items = [lootSprites, weaponSprites, packSprites, bookSprites] as Array<Map<string, any>>;
        st.loot?.forEach((l2: any) => check(`i${l2.id}`, l2.x, l2.y));
        st.weapons?.forEach((w2: any) => check(`i${w2.id}`, w2.x, w2.y));
        st.packs?.forEach((b2: any) => check(`i${b2.id}`, b2.x, b2.y));
        st.potions?.forEach((p3: any) => check(`i${p3.id}`, p3.x, p3.y));
        st.books?.forEach((b3: any) => check(`i${b3.id}`, b3.x, b3.y));
        st.armors?.forEach((a2: any) => check(`i${a2.id}`, a2.x, a2.y));
        void items;
      }
    }
    const seen = (id2: string) => !eye || (losCache.get(id2) ?? true);
    for (const [id2, e4] of lootSprites) e4.c.visible = seen(`i${id2}`);
    for (const [id2, e4] of weaponSprites) e4.c.visible = seen(`i${id2}`);
    for (const [id2, e4] of packSprites) e4.c.visible = seen(`i${id2}`);
    for (const [id2, c4] of potionSprites) c4.visible = seen(`i${id2}`);
    for (const [id2, e4] of bookSprites) e4.c.visible = seen(`i${id2}`);
    for (const [id2, c4] of armorSprites) c4.visible = seen(`i${id2}`);

    // dynamic walls: secrets fade aside, broken stone becomes rubble
    {
      const openSet = new Set((st.secretsOpen ?? '').split(',').filter(Boolean));
      for (const [id, g] of secretSprites) {
        const target = openSet.has(id) ? 0.12 : 1;
        g.alpha += (target - g.alpha) * (1 - Math.exp(-dt * 8));
      }
      const leftSet = new Set((st.crackedLeft ?? '').split(',').filter(Boolean));
      for (const [id, e3] of crackedSprites) {
        const broken = !leftSet.has(id);
        e3.intact.visible = !broken;
        e3.rubble.visible = broken;
      }
    }

    // loot lifecycle + idle pulse
    if (st.loot) {
      const seen = new Set<string>();
      st.loot.forEach((l: any) => {
        seen.add(l.id);
        upsertLoot(l);
      });
      for (const [id, entry] of lootSprites) {
        if (!seen.has(id)) {
          entry.c.destroy({ children: true });
          lootSprites.delete(id);
        } else if (entry.pulse) {
          entry.pulse.scale.set(1 + 0.18 * Math.sin(now * 2.4));
          entry.pulse.alpha = 0.5 + 0.3 * Math.sin(now * 2.4);
        }
      }
    }

    // ground weapons lifecycle + idle shimmer
    if (st.weapons) {
      const seenW = new Set<string>();
      st.weapons.forEach((w: any) => {
        seenW.add(w.id);
        upsertWeapon(w);
      });
      for (const [id, e] of weaponSprites) {
        if (!seenW.has(id)) {
          e.c.destroy({ children: true });
          weaponSprites.delete(id);
        } else {
          e.ring.scale.set(1 + 0.14 * Math.sin(now * 2.8));
          e.ring.alpha = 0.55 + 0.3 * Math.sin(now * 2.8);
        }
      }
    }

    // ground packs lifecycle
    if (st.packs) {
      const seenP = new Set<string>();
      st.packs.forEach((b: any) => {
        seenP.add(b.id);
        upsertPack(b);
      });
      for (const [id, e] of packSprites) {
        if (!seenP.has(id)) {
          e.c.destroy({ children: true });
          packSprites.delete(id);
        } else {
          e.ring.scale.set(1 + 0.14 * Math.sin(now * 2.8 + 1));
          e.ring.alpha = 0.55 + 0.3 * Math.sin(now * 2.8 + 1);
        }
      }
    }

    // potions + tomes lifecycle
    if (st.potions) {
      const seen2 = new Set<string>();
      st.potions.forEach((pt: any) => {
        seen2.add(pt.id);
        upsertPotion(pt);
      });
      for (const [id, c] of potionSprites) {
        if (!seen2.has(id)) {
          c.destroy({ children: true });
          potionSprites.delete(id);
        }
      }
    }
    if (st.books) {
      const seen3 = new Set<string>();
      st.books.forEach((b: any) => {
        seen3.add(b.id);
        upsertBook(b);
      });
      for (const [id, e] of bookSprites) {
        if (!seen3.has(id)) {
          e.c.destroy({ children: true });
          bookSprites.delete(id);
        } else {
          e.glow.alpha = 0.6 + 0.4 * Math.sin(now * 3.2);
        }
      }
    }

    // ground armor lifecycle
    if (st.armors) {
      const seenA = new Set<string>();
      st.armors.forEach((a: any) => {
        seenA.add(a.id);
        upsertArmor(a);
      });
      for (const [id, c] of armorSprites) {
        if (!seenA.has(id)) {
          c.destroy({ children: true });
          armorSprites.delete(id);
        }
      }
    }

    // smoke clouds drift and churn
    if (st.smokes) {
      const seenS = new Set<string>();
      st.smokes.forEach((s: any) => {
        seenS.add(s.id);
        upsertSmoke(s);
      });
      for (const [id, e] of smokeSprites) {
        if (!seenS.has(id)) {
          e.c.destroy({ children: true });
          smokeSprites.delete(id);
        } else {
          e.puffs.forEach((g, i) => {
            g.position.x += Math.sin(now * 1.4 + i * 2) * 0.012;
            g.position.y += Math.cos(now * 1.1 + i * 1.3) * 0.01;
            g.rotation = now * 0.3 + i;
          });
        }
      }
    }

    // decoys: phantoms that look exactly like players
    if (st.decoys) {
      const seenD = new Set<string>();
      st.decoys.forEach((d: any) => {
        seenD.add(d.id);
        if (!seen(d.id)) {
          const hidden = decoyRigs.get(d.id);
          if (hidden) hidden.root.visible = false;
          return;
        }
        let rig = decoyRigs.get(d.id);
        if (!rig) {
          rig = createRig(CRESTS[d.crest % CRESTS.length], 'spy', false, d.name);
          rig.root.position.set(d.x, d.y);
          playerLayer.addChild(rig.root);
          decoyRigs.set(d.id, rig);
        }
        rig.update(
          { x: d.x, y: d.y, facing: d.facing, swings: 0, weapon: 'dagger', channelKind: '', stunned: false },
          dt,
          now,
        );
        rig.root.visible = true;
        rig.root.zIndex = rig.root.position.y;
      });
      for (const [id, rig] of decoyRigs) {
        if (!seenD.has(id)) {
          rig.root.destroy({ children: true });
          decoyRigs.delete(id);
        }
      }
    }

    // harpoon ropes (slight sag, drawn hooker → catch)
    ropes.clear();
    st.players?.forEach((p: any) => {
      if (!p.hookTargetId) return;
      const a = players.get(p.id)?.rig.root.position ?? p;
      const t = st.players.get(p.hookTargetId);
      if (!t) return;
      const b = players.get(p.hookTargetId)?.rig.root.position ?? t;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + 0.8;
      ropes.moveTo(a.x, a.y).quadraticCurveTo(mx, my, b.x, b.y).stroke({ width: 0.14, color: 0x8a6f3a });
      ropes.circle(b.x, b.y, 0.28).stroke({ width: 0.1, color: 0xb9c2cf }); // the hook
    });

    // players: rig update + audio cues from state diffs
    st.players?.forEach((p: any) => {
      const tr = upsertPlayer(p);
      const rig = tr.rig;
      const isMe = p.id === net.sessionId;
      const dToMe = me ? dist(p, me) : 999;
      // underground or cloaked (and not you) = unseen
      const out = !p.alive || p.extracted || p.tunneling || (p.stealthed && !isMe) || (!isMe && !seen(p.id));
      rig.root.visible = !out;
      rig.root.alpha = isMe && p.stealthed ? 0.45 : 1; // you see your own ghost
      rig.label.visible = !inSmokeClient(st, p) || isMe; // names die inside smoke

      rig.root.zIndex = rig.root.position.y;
      if (!out) {
        const { stepped } = rig.update(p, dt, now);
        // silent feet: spies make no footfall others can hear
        if (stepped && dToMe < 26) {
          if (isMe) audio.footstep(p.classId === 'spy' ? 0.45 : 1);
          else if (p.classId !== 'spy') audio.footstep(Math.max(0.15, 1 - dToMe / 26) * 0.6);
        }

        if ((p.swings ?? 0) !== tr.lastSwings) {
          tr.lastSwings = p.swings ?? 0;
          if (dToMe < 30) {
            const vol = isMe ? 1 : 0.6;
            if (p.weapon === 'hammer') audio.swingHeavy(vol, true);
            else if (p.weapon === 'greatsword') audio.swingHeavy(vol);
            else audio.swing(vol);
          }
        }
        if ((p.weapon ?? '') !== tr.lastWeapon) {
          tr.lastWeapon = p.weapon ?? '';
          if (isMe || dToMe < 20) audio.equip();
        }
        if (isMe && ((p.hpPots ?? 0) < tr.lastHpPots || (p.mpPots ?? 0) < tr.lastMpPots)) audio.drink();
        tr.lastHpPots = p.hpPots ?? 0;
        tr.lastMpPots = p.mpPots ?? 0;
        if (p.hp < tr.lastHp) {
          spawnBlood(rig.root.position.x, rig.root.position.y);
          if (isMe) {
            audio.myHit();
            shakeT = 0.22;
          } else if (dToMe < 30) audio.hit(0.7);
        }
        tr.lastHp = p.hp;

        // no bars or rings on characters — health lives in the HUD vials

        if (isMe) {
          if (p.channelKind === 'gate' && tr.wasChanneling !== 'gate') audio.humStart();
          if (p.channelKind === 'gate') audio.humProgress(p.channelPct);
          if (p.channelKind !== 'gate' && tr.wasChanneling === 'gate') audio.humStop();
          if (tr.wasChanneling === 'chest' && !p.channelKind && p.slots > 0) audio.chestOpen();
          tr.wasChanneling = p.channelKind;
        }
      }

      if (tr.wasAlive && !p.alive) {
        tr.wasAlive = false;
        const grave = new Sprite(graveTexture());
        grave.anchor.set(0.5, 0.85);
        grave.position.set(rig.root.position.x, rig.root.position.y);
        grave.scale.set(1.7 / 22);
        grave.zIndex = grave.position.y;
        propLayer.addChild(grave);
        audio.death(isMe);
        if (isMe) {
          audio.humStop();
          audio.setMusic('off');
        }
      }
      if (!tr.wasExtracted && p.extracted) {
        tr.wasExtracted = true;
        audio.extracted(isMe);
        if (isMe) audio.humStop();
      }
    });

    // phase → music + ambience mode
    if (st.phase !== lastPhase) {
      lastPhase = st.phase;
      if (me?.alive && !me?.extracted) {
        if (st.phase === 'scour') audio.setMusic('explore');
        if (st.phase === 'finalFive') audio.setMusic('final');
        if (st.phase === 'grace') audio.setMusic('grace');
      }
      if (st.phase === 'ended') audio.setMusic('off');
    }

    // river proximity ambience
    if (me) {
      let dRiver = 999;
      for (const r of VALE.rivers) {
        const dx = Math.max(r.x - me.x, 0, me.x - (r.x + r.w));
        const dy = Math.max(r.y - me.y, 0, me.y - (r.y + r.h));
        dRiver = Math.min(dRiver, Math.hypot(dx, dy));
      }
      audio.setRiverProximity(1 - Math.min(1, dRiver / 35));
    }

    // transients
    for (let i = transients.length - 1; i >= 0; i--) {
      const tr = transients[i];
      tr.ttl -= dt;
      tr.c.alpha = Math.max(0, tr.ttl / tr.max);
      if (tr.grow !== undefined) tr.c.scale.set(0.2 + (1 - tr.ttl / tr.max) * tr.grow);
      if (tr.ttl <= 0) {
        tr.c.destroy({ children: true });
        transients.splice(i, 1);
      }
    }

    // camera: follow + lean toward cursor + brief shake on taking a hit
    const focus = players.get(net.sessionId)?.rig;
    shakeT = Math.max(0, shakeT - dt);
    const shake = shakeT > 0 ? 7 * (shakeT / 0.22) : 0;
    // Nox keeps the hero dead-center; just a whisper of lean toward the cursor
    const leanX = Math.max(-36, Math.min(36, (cursor.x - app.screen.width / 2) * 0.05));
    const leanY = Math.max(-36, Math.min(36, (cursor.y - app.screen.height / 2) * 0.05));
    if (focus) {
      world.position.set(
        app.screen.width / 2 - focus.root.position.x * ppm - leanX + (Math.random() - 0.5) * shake,
        app.screen.height / 2 - focus.root.position.y * ppm - leanY + (Math.random() - 0.5) * shake,
      );
    } else {
      world.position.set(
        app.screen.width / 2 - (VALE.size / 2) * ppm,
        app.screen.height / 2 - (VALE.size / 2) * ppm,
      );
    }

    // ================= lighting =================
    ensureOverlaySizes();
    flashT = Math.max(0, flashT - dt);
    const amb = AMBIENT[st.phase] ?? AMBIENT.scour;
    const flash = Math.min(1, flashT);
    const ar = Math.round(amb[0] + (255 - amb[0]) * flash);
    const ag = Math.round(amb[1] + (255 - amb[1]) * flash);
    const ab = Math.round(amb[2] + (255 - amb[2]) * flash);
    lightCtx.globalCompositeOperation = 'source-over';
    // beyond your sightlines: blackness
    lightCtx.fillStyle = 'rgb(11,12,17)';
    lightCtx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    if (eye && visPts.length > 4) {
      lightCtx.save();
      lightCtx.beginPath();
      lightCtx.moveTo((visPts[0] * ppm + world.position.x) / LIGHT_SCALE, (visPts[1] * ppm + world.position.y) / LIGHT_SCALE);
      for (let vi = 2; vi < visPts.length; vi += 2) {
        lightCtx.lineTo((visPts[vi] * ppm + world.position.x) / LIGHT_SCALE, (visPts[vi + 1] * ppm + world.position.y) / LIGHT_SCALE);
      }
      lightCtx.closePath();
      lightCtx.clip();
    }
    lightCtx.fillStyle = `rgb(${ar},${ag},${ab})`;
    lightCtx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    // the deep places swallow the ambient light — bring your own
    lightCtx.fillStyle = 'rgb(26,28,36)';
    for (const c of VALE.caves) {
      const sx = (c.x * ppm + world.position.x) / LIGHT_SCALE;
      const sy = (c.y * ppm + world.position.y) / LIGHT_SCALE;
      lightCtx.fillRect(sx, sy, (c.w * ppm) / LIGHT_SCALE, (c.h * ppm) / LIGHT_SCALE);
    }
    lightCtx.globalCompositeOperation = 'lighter';

    const drawLight = (l: Light) => {
      const sx = (l.x * ppm + world.position.x) / LIGHT_SCALE;
      const sy = (l.y * ppm + world.position.y) / LIGHT_SCALE;
      const sr = (l.r * ppm) / LIGHT_SCALE;
      if (sx < -sr || sy < -sr || sx > lightCanvas.width + sr || sy > lightCanvas.height + sr) return;
      let str = l.strength;
      if (l.flicker !== undefined) str *= 0.82 + 0.18 * Math.sin(now * 11 + l.flicker);
      const grad = lightCtx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      grad.addColorStop(0, `rgba(${l.color},${str})`);
      grad.addColorStop(0.45, `rgba(${l.color},${str * 0.55})`); // generous warm core
      grad.addColorStop(1, `rgba(${l.color},0)`);
      lightCtx.fillStyle = grad;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, sr, 0, Math.PI * 2);
      lightCtx.fill();
    };

    for (const l of torchLights) drawLight(l);
    for (const l of propLights) drawLight(l);
    for (const ff of fireflies) {
      drawLight({ x: ff.g.position.x, y: ff.g.position.y, r: 2, color: '180,255,120', strength: 0.3 * ff.g.alpha });
    }
    st.gates?.forEach((g: any) => {
      if (g.lit) drawLight({ x: g.x, y: g.y - 1, r: 17, color: '255,209,102', strength: 0.6 + 0.15 * Math.sin(now * 3) });
    });
    st.loot?.forEach((l: any) => {
      if (l.band === 'crown') drawLight({ x: l.x, y: l.y, r: 8, color: '255,170,60', strength: 0.5 });
      else if (l.band === 'artifact') drawLight({ x: l.x, y: l.y, r: 6, color: '170,110,255', strength: 0.4 });
    });
    st.weapons?.forEach((w: any) => {
      const ec = ENCHANT_COLORS[w.kind];
      if (ec) {
        const rgb = `${(ec >> 16) & 0xff},${(ec >> 8) & 0xff},${ec & 0xff}`;
        drawLight({ x: w.x, y: w.y, r: 8, color: rgb, strength: 0.55, flicker: w.x });
      } else {
        drawLight({ x: w.x, y: w.y, r: 5, color: '225,232,255', strength: 0.35 });
      }
    });
    // enchanted blades light their bearer
    st.players?.forEach((p: any) => {
      if (!p.alive || p.extracted || p.tunneling) return;
      const ec = ENCHANT_COLORS[p.weapon];
      if (!ec) return;
      const tr = players.get(p.id);
      const rgb = `${(ec >> 16) & 0xff},${(ec >> 8) & 0xff},${ec & 0xff}`;
      drawLight({
        x: tr ? tr.rig.root.position.x : p.x,
        y: tr ? tr.rig.root.position.y : p.y,
        r: 9,
        color: rgb,
        strength: 0.5,
        flicker: p.crest,
      });
    });
    st.players?.forEach((p: any) => {
      if (!p.alive || p.extracted || p.tunneling) return;
      if (p.stealthed && p.id !== net.sessionId) return; // cloaked: no glow betrays them
      const tr = players.get(p.id);
      const px = tr ? tr.rig.root.position.x : p.x;
      const py = tr ? tr.rig.root.position.y : p.y;
      if (p.id === net.sessionId) drawLight({ x: px, y: py, r: 31, color: '255,236,200', strength: 0.95 });
      else if (p.classId === 'spy') drawLight({ x: px, y: py, r: 7, color: '200,205,235', strength: 0.28 });
      else drawLight({ x: px, y: py, r: 10, color: '220,225,255', strength: 0.4 });
    });
    // decoys glow like the real thing — that's the point
    st.decoys?.forEach((d: any) => {
      drawLight({ x: d.x, y: d.y, r: 7, color: '200,205,235', strength: 0.28 });
    });
    for (const tr of transients) if (tr.light) drawLight({ ...tr.light, strength: tr.light.strength * (tr.ttl / tr.max) });
    if (eye && visPts.length > 4) lightCtx.restore();
    lightTexture.source.update();

    // ================= minimap =================
    minimap.position.set(app.screen.width - VALE.size * MINI - 14, app.screen.height - VALE.size * MINI - 14);
    miniDots.clear();
    st.gates?.forEach((g: any) => {
      if (g.lit) {
        miniDots.circle(g.x * MINI, g.y * MINI, 4 + Math.sin(now * 4)).stroke({ width: 1.2, color: 0xffd166 });
        miniDots.circle(g.x * MINI, g.y * MINI, 2).fill(0xffd166);
      } else {
        miniDots.rect(g.x * MINI - 1.5, g.y * MINI - 1.5, 3, 3).fill(0x6a7180);
      }
    });
    st.loot?.forEach((l: any) => {
      if (l.band === 'crown') miniDots.circle(l.x * MINI, l.y * MINI, 2.4).fill(0xff9b1a);
    });
    st.players?.forEach((p: any) => {
      if (!p.alive || p.extracted || p.tunneling) return;
      const isMe = p.id === net.sessionId;
      if (!isMe && (p.stealthed || inSmokeClient(st, p) || !seen(p.id))) return; // off the map, off the mind
      miniDots.circle(p.x * MINI, p.y * MINI, isMe ? 3 : 2).fill(isMe ? 0xffffff : CRESTS[p.crest % CRESTS.length]);
    });
    st.decoys?.forEach((d: any) => {
      miniDots.circle(d.x * MINI, d.y * MINI, 2).fill(CRESTS[d.crest % CRESTS.length]);
    });
  });

  return {
    app,
    world,
    cursor,
    toWorld: (cx, cy) => ({
      x: (cx - world.position.x) / world.scale.x,
      y: (cy - world.position.y) / world.scale.y,
    }),
    setZoom: (ppm) => world.scale.set(Math.max(MIN_PPM, Math.min(MAX_PPM, ppm))),
    onEvent,
  };
}
