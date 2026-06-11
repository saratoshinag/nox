export interface Pt {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Zone {
  name: string;
  rect: Rect;
  tint: number;
  /** floor texture key (see art.groundTexture) */
  floor: string;
}

export type WallStyle = 'stone' | 'vault' | 'timber' | 'rock';

export interface WallPiece {
  rect: Rect;
  style: WallStyle;
}

/**
 * THE MANOR OF AURUM — a compact test map built the Nox way: nine room blocks
 * around a corridor grid, every space enclosed, blackness beyond the walls.
 *
 *        x: 8     44 50     82 88    112
 *   y:8   [BARRACKS] [ ARMORY ] [CELLARS]
 *  y:44   ----------corridor------------
 *  y:50   [ GARDEN ] [GRT HALL] [STORES ]
 *  y:78   ----------corridor------------
 *  y:84   [ CHAPEL ] [  VAULT ] [ CRYPT ]
 *  y:112
 */

const S = 120;

/** Build a room's perimeter walls with door gaps. side: n/s/e/w, at = offset along that side. */
function room(
  x: number,
  y: number,
  w: number,
  h: number,
  style: WallStyle,
  doors: Array<['n' | 's' | 'e' | 'w', number, number?]>,
  T = 1.6, // wall thickness
): WallPiece[] {
  const out: WallPiece[] = [];
  const side = (sx: number, sy: number, sw: number, sh: number, horizontal: boolean, name: 'n' | 's' | 'e' | 'w') => {
    const cuts = doors
      .filter(([d]) => d === name)
      .map(([, at, dw]) => [at, dw ?? 5] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    const len = horizontal ? sw : sh;
    for (const [at, dw] of cuts) {
      if (at > cursor) {
        out.push({
          rect: horizontal ? { x: sx + cursor, y: sy, w: at - cursor, h: sh } : { x: sx, y: sy + cursor, w: sw, h: at - cursor },
          style,
        });
      }
      cursor = at + dw;
    }
    if (cursor < len) {
      out.push({
        rect: horizontal ? { x: sx + cursor, y: sy, w: len - cursor, h: sh } : { x: sx, y: sy + cursor, w: sw, h: len - cursor },
        style,
      });
    }
  };
  side(x, y, w, T, true, 'n');
  side(x, y + h - T, w, T, true, 's');
  side(x, y, T, h, false, 'w');
  side(x + w - T, y, T, h, false, 'e');
  return out;
}

const PLAN: WallPiece[] = [
  // outer ring — the world ends at these walls (gaps where the gates stand)
  ...room(4, 4, 112, 112, 'stone', [
    ['n', 41, 6], // north gate, at the barracks/armory corridor
    ['e', 41, 6], // east gate
    ['s', 75, 6], // south gate, at the vault/crypt corridor
    ['w', 71, 6], // west gate
  ], 2),
  // BARRACKS (timber) — doors east to corridor + south
  ...room(8, 8, 36, 36, 'timber', [['e', 14, 5], ['s', 13, 5]]),
  // inner barracks partition with a doorway
  { rect: { x: 26, y: 9.6, w: 1.4, h: 14 }, style: 'timber' },
  // ARMORY (stone) — doors west, east, south
  ...room(50, 8, 32, 36, 'stone', [['w', 14, 5], ['e', 14, 5], ['s', 13, 6]]),
  // CELLARS (rock, deep) — single door west: one way in
  ...room(88, 8, 24, 36, 'rock', [['w', 26, 5]]),
  { rect: { x: 96, y: 9.6, w: 1.6, h: 16 }, style: 'rock' }, // cellar divider (cracked slot below)
  // GARDEN (open courtyard) — low walls, doors north + east
  ...room(8, 50, 36, 28, 'stone', [['n', 14, 5], ['e', 10, 6]]),
  // GREAT HALL (stone) — grand doors on all four sides
  ...room(50, 50, 32, 28, 'stone', [['n', 13, 6], ['s', 13, 6], ['w', 11, 6], ['e', 11, 6]]),
  // STORES (timber) — doors west + south
  ...room(88, 50, 24, 28, 'timber', [['w', 10, 5], ['s', 9, 5]]),
  // CHAPEL (stone) — door north
  ...room(8, 84, 36, 28, 'stone', [['n', 15, 5]]),
  // VAULT (vault) — one grand north door; the sanctum hides within
  ...room(50, 84, 32, 28, 'vault', [['n', 13, 6]]),
  ...room(58, 94, 18, 14, 'vault', [['n', 7, 4]]), // inner sanctum
  // CRYPT (rock, deep) — door north; the west "door" is sealed by cracked stone
  ...room(88, 84, 24, 28, 'rock', [['n', 10, 5], ['w', 12, 5]]),
];

/** Carve holes (secret/cracked slots) out of the generated wall pieces. */
function carve(plan: WallPiece[], holes: Rect[]): WallPiece[] {
  const out: WallPiece[] = [];
  for (const piece of plan) {
    let parts: Rect[] = [piece.rect];
    for (const hole of holes) {
      const next: Rect[] = [];
      for (const r of parts) {
        const overlapX = Math.min(r.x + r.w, hole.x + hole.w) - Math.max(r.x, hole.x);
        const overlapY = Math.min(r.y + r.h, hole.y + hole.h) - Math.max(r.y, hole.y);
        if (overlapX <= 0.01 || overlapY <= 0.01) {
          next.push(r);
          continue;
        }
        if (r.w >= r.h) {
          // split along x
          if (hole.x > r.x + 0.01) next.push({ x: r.x, y: r.y, w: hole.x - r.x, h: r.h });
          const end = hole.x + hole.w;
          if (end < r.x + r.w - 0.01) next.push({ x: end, y: r.y, w: r.x + r.w - end, h: r.h });
        } else {
          if (hole.y > r.y + 0.01) next.push({ x: r.x, y: r.y, w: r.w, h: hole.y - r.y });
          const end = hole.y + hole.h;
          if (end < r.y + r.h - 0.01) next.push({ x: r.x, y: end, w: r.w, h: r.y + r.h - end });
        }
      }
      parts = next;
    }
    for (const r of parts) out.push({ rect: r, style: piece.style });
  }
  return out;
}

const SECRET_RECTS: Rect[] = [
  { x: 58, y: 98, w: 1.6, h: 5 },
  { x: 96, y: 30, w: 1.6, h: 6 },
  { x: 42.4, y: 92, w: 1.6, h: 5 },
];
const CRACKED_RECTS: Rect[] = [
  { x: 96, y: 25.6, w: 1.6, h: 4.4 },
  { x: 74.4, y: 98, w: 1.6, h: 6 },
  { x: 88, y: 96, w: 1.6, h: 5 },
  { x: 26, y: 23.6, w: 1.4, h: 5 },
];
const CARVED = carve(PLAN, [...SECRET_RECTS, ...CRACKED_RECTS]);

export const VALE = {
  size: S,

  zones: [
    { name: 'The Barracks', rect: { x: 8, y: 8, w: 36, h: 36 }, tint: 0x2b2620, floor: 'Hollow Village' },
    { name: 'The Armory', rect: { x: 50, y: 8, w: 32, h: 36 }, tint: 0x2a2a33, floor: 'Highland Barrow' },
    { name: 'The Cellars', rect: { x: 88, y: 8, w: 24, h: 36 }, tint: 0x15161c, floor: 'cave' },
    { name: 'The Garden', rect: { x: 8, y: 50, w: 36, h: 28 }, tint: 0x1d301d, floor: 'base' },
    { name: 'The Great Hall', rect: { x: 50, y: 50, w: 32, h: 28 }, tint: 0x2e2a1d, floor: 'The Old Causeway' },
    { name: 'The Stores', rect: { x: 88, y: 50, w: 24, h: 28 }, tint: 0x2b2620, floor: 'Hollow Village' },
    { name: 'The Chapel', rect: { x: 8, y: 84, w: 36, h: 28 }, tint: 0x2e2a1d, floor: 'The Old Causeway' },
    { name: 'The Vault', rect: { x: 50, y: 84, w: 32, h: 28 }, tint: 0x241a2e, floor: 'The Sunken Vault' },
    { name: 'The Crypt', rect: { x: 88, y: 84, w: 24, h: 28 }, tint: 0x15161c, floor: 'cave' },
  ] as Zone[],

  /** Every wall in the manor, with its render style. */
  wallPlan: CARVED,

  // legacy collections (kept for shape compatibility; the plan replaces them)
  walls: [] as Rect[],
  rivers: [] as Rect[],
  structures: { timber: [] as Rect[], stone: [] as Rect[] },
  caveWalls: [] as Rect[],

  /** The deep places: near-black inside, skipped by bots. */
  caves: [
    { x: 88, y: 8, w: 24, h: 36 }, // the Cellars
    { x: 88, y: 84, w: 24, h: 28 }, // the Crypt
    { x: 58, y: 94, w: 18, h: 14 }, // the Vault's inner sanctum
  ] as Rect[],

  /** Secret walls — indistinguishable from their neighbors, open at a touch. */
  secretWalls: SECRET_RECTS,

  /** Cracked walls — smash through with steel or worse. */
  crackedWalls: CRACKED_RECTS,

  /** Garden hedges — green lines that turn the courtyard into a small maze. */
  hedges: [
    { x: 14, y: 58, w: 12, h: 1.4 },
    { x: 30, y: 58, w: 8, h: 1.4 },
    { x: 14, y: 68, w: 8, h: 1.4 },
    { x: 26, y: 68, w: 12, h: 1.4 },
  ] as Rect[],

  spawnGlades: [
    { x: 46, y: 16 },
    { x: 85, y: 28 },
    { x: 20, y: 46 },
    { x: 66, y: 46.5 },
    { x: 104, y: 46.5 },
    { x: 46, y: 64 },
    { x: 85, y: 64 },
    { x: 24, y: 81 },
    { x: 66, y: 81 },
    { x: 104, y: 81 },
  ] as Pt[],

  /** Four gates, one in each outer wall, at the corridor mouths. */
  gateSites: [
    { x: 48, y: 8 },
    { x: 112, y: 48 },
    { x: 82, y: 112 },
    { x: 8, y: 78 },
  ] as Pt[],

  crownSpot: { x: 67, y: 101 } as Pt, // the heart of the sanctum

  artifactSpots: [
    { x: 26, y: 105 }, // chapel altar
    { x: 100, y: 14 }, // cellars, past the cracked slab
    { x: 100, y: 105 }, // deep crypt
    { x: 16, y: 74 }, // garden corner
    { x: 66, y: 14 }, // armory back wall
    { x: 106, y: 56 }, // stores attic corner
  ] as Pt[],

  chestSpots: [
    { x: 14, y: 14 }, { x: 36, y: 36 }, { x: 20, y: 30 }, // barracks
    { x: 56, y: 30 }, { x: 76, y: 36 }, // armory
    { x: 92, y: 14 }, { x: 106, y: 38 }, // cellars (deep)
    { x: 20, y: 62 }, { x: 36, y: 72 }, // garden
    { x: 56, y: 56 }, { x: 76, y: 72 }, // great hall
    { x: 94, y: 56 }, { x: 106, y: 72 }, // stores
    { x: 14, y: 96 }, { x: 36, y: 100 }, // chapel
    { x: 54, y: 88 }, // vault antechamber
    { x: 94, y: 90 }, { x: 106, y: 100 }, // crypt (deep)
  ] as Pt[],

  weaponSpots: [
    { kind: 'greatsword', x: 66, y: 20 }, // the armory's pride
    { kind: 'hammer', x: 108, y: 28 }, // cellars (deep)
    { kind: 'dagger_venom', x: 12, y: 28 }, // barracks back room
  ] as Array<{ kind: 'greatsword' | 'hammer' | 'dagger_venom'; x: number; y: number }>,

  packSpots: [
    { kind: 'pack', x: 100, y: 60 }, // the stores, fittingly
    { kind: 'rucksack', x: 62, y: 104 }, // inside the sanctum
  ] as Array<{ kind: 'pack' | 'rucksack'; x: number; y: number }>,

  potionSpots: [
    { kind: 'heal', x: 30, y: 14 }, { kind: 'heal', x: 60, y: 36 }, { kind: 'heal', x: 92, y: 32 },
    { kind: 'heal', x: 30, y: 74 }, { kind: 'heal', x: 60, y: 70 }, { kind: 'heal', x: 100, y: 68 },
    { kind: 'heal', x: 20, y: 90 }, { kind: 'heal', x: 56, y: 90 },
    { kind: 'mana', x: 38, y: 20 }, { kind: 'mana', x: 78, y: 14 }, { kind: 'mana', x: 14, y: 56 },
    { kind: 'mana', x: 78, y: 56 }, { kind: 'mana', x: 30, y: 108 }, { kind: 'mana', x: 94, y: 108 },
  ] as Array<{ kind: 'heal' | 'mana'; x: number; y: number }>,

  bookSpots: [
    { ability: 'groundbreaker', x: 109, y: 11 }, // far corner of the cellars
    { ability: 'vanish', x: 11, y: 75 }, // the garden's shadowed nook
  ] as Array<{ ability: 'groundbreaker' | 'vanish'; x: number; y: number }>,

  armorSpots: [
    { kind: 'boots_speed', x: 40, y: 108 }, // chapel side aisle
    { kind: 'robe_shadows', x: 108, y: 88 }, // hanging in the crypt
  ] as Array<{ kind: 'boots_speed' | 'robe_shadows'; x: number; y: number }>,

  // ------------------------------------------------------------ decor data
  torchSpots: [
    [48, 13], [48, 22], // north gate corridor
    [66, 51], [66, 77], [51, 64], [81, 64], // great hall doorways
    [60, 95], [74, 95], // sanctum mouth
    [14, 86], [38, 86], // chapel door
    [89, 27], [89, 62], [89, 97], // east rooms' doors
    [12, 22], [40, 22], // barracks
    [20, 84.5], [60, 84.5], // south corridor
  ] as Array<[number, number]>,

  propSpots: [
    { name: 'statue', x: 66, y: 62 }, // the Great Hall centerpiece
    { name: 'column', x: 56, y: 56 }, { name: 'column', x: 76, y: 56, flip: true },
    { name: 'column', x: 56, y: 72 }, { name: 'column', x: 76, y: 72, flip: true },
    { name: 'well', x: 26, y: 64 }, // the garden fountain
    { name: 'statue', x: 26, y: 90 }, // chapel idol
    { name: 'column', x: 14, y: 92 }, { name: 'column', x: 38, y: 92, flip: true },
    { name: 'barrel', x: 92, y: 54 }, { name: 'barrel', x: 95, y: 53 }, { name: 'crate', x: 92, y: 58 },
    { name: 'crate', x: 108, y: 54 }, { name: 'cart', x: 102, y: 72 }, // the stores
    { name: 'barrel', x: 12, y: 12 }, { name: 'crate', x: 16, y: 11 }, { name: 'crate', x: 40, y: 40 }, // barracks
    { name: 'cart', x: 34, y: 16, flip: true },
    { name: 'menhir', x: 92, y: 88 }, { name: 'menhir', x: 104, y: 94, flip: true }, // crypt stones
    { name: 'deadtree', x: 38, y: 54 }, // the garden's dead oak
  ] as Array<{ name: string; x: number; y: number; flip?: boolean }>,

  crystalSpots: [
    [92, 20], [106, 30], [100, 96], [108, 104], [60, 100],
  ] as Array<[number, number]>,

  mushroomSpots: [
    [16, 60], [34, 66], [22, 74], [12, 68],
  ] as Array<[number, number]>,

  campfireSpots: [
    [46, 18], [85, 66], [24, 79],
  ] as Array<[number, number]>,

  treeSpots: [
    { x: 12, y: 53, kind: 'broad' }, { x: 20, y: 56, kind: 'broad' }, { x: 36, y: 62, kind: 'broad' },
    { x: 14, y: 64, kind: 'broad' }, { x: 30, y: 70, kind: 'broad' }, { x: 40, y: 74, kind: 'broad' },
    { x: 11, y: 74.5, kind: 'broad' }, // shades the vanish tome
    { x: 43, y: 93, kind: 'broad' }, // hides the chapel bolt-hole
    { x: 58.5, y: 99, kind: 'broad' }, // shades the sanctum's secret slab
  ] as Array<{ x: number; y: number; kind: 'pine' | 'broad' }>,

  /** Where the fireflies drift. */
  firefliesRect: { x: 10, y: 52, w: 32, h: 24 } as Rect,
};

/** Everything movement collides with. */
export const BLOCKERS: Rect[] = [...VALE.wallPlan.map((p) => p.rect), ...VALE.hedges];

/** Is this point inside one of the deep places (caves, inner rooms)? */
export function inDeepZone(p: Pt): boolean {
  for (const c of VALE.caves) {
    if (p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) return true;
  }
  return false;
}

export function pointInRect(p: Pt, r: Rect, pad = 0): boolean {
  return p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;
}

export function dist(a: Pt, b: Pt): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
