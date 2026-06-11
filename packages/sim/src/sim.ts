import {
  AURA,
  BACKSTAB,
  BAND_SIZE,
  ARMOR_CLASS,
  BOOK_CLASS,
  BOOTS_SPEED_MULT,
  CHANNEL_SECS,
  CHARGE,
  CLASS_STATS,
  CLOAK,
  DEFAULT_ABILITIES,
  DEFAULT_WEAPON,
  ENCHANTED_GREATSWORDS,
  GROUNDBREAKER,
  HARPOON,
  MANA_REGEN_PER_SEC,
  MAX_MANA,
  PICKPOCKET,
  POISON,
  POTION,
  RESPAWN,
  ROBE_CLOAK_CD_SECS,
  ROBE_CLOAK_DUR_SECS,
  SMOKE,
  VANISH,
  WEAPON_CLASS,
  INTERACT_RANGE,
  LIT_GATE_COUNT,
  PACKS,
  PLAYER_RADIUS,
  POINT_BLANK,
  REGEN_DELAY_SECS,
  REGEN_HP_PER_SEC,
  SWING_BUFFER_TICKS,
  TICK_HZ,
  TWO_MIN_WARNING_SECS,
  WARCRY,
  WEAPON_STATS,
  round2,
} from './constants';
import { BLOCKERS, VALE, dist, type Pt, type Rect } from './map';
import { buildManifest } from './manifest';
import { rollAngel, rollMultiplier } from './odds';
import { SeedStream, deriveStreamKey, generateSeed } from './rng';
import type {
  GroundLoot,
  LootItem,
  MatchConfig,
  MatchResults,
  PlayerSpec,
  SimEvent,
  SimPlayer,
  SimState,
  WeaponKind,
} from './types';

export function createMatch(cfg: MatchConfig, specs: PlayerSpec[]): SimState {
  // Play-money stand-ins for the real flows: S = committed seed, R = VRF randomness (docs/03 §2).
  const seedS = generateSeed();
  const randomnessR = generateSeed();
  const key = deriveStreamKey(seedS, randomnessR, cfg.matchId);

  const multiplierStream = new SeedStream(randomnessR, 'multiplier');
  const multiplier = rollMultiplier(multiplierStream);
  const pool = round2(multiplier * cfg.buyIn);

  const loot = new Map<string, GroundLoot>();
  for (const item of buildManifest(pool, cfg.buyIn, new SeedStream(key, 'manifest'), new SeedStream(key, 'placement'))) {
    loot.set(item.id, item);
  }

  const gates = VALE.gateSites.map((p, i) => ({ id: i, x: p.x, y: p.y, lit: false }));
  const gatesStream = new SeedStream(key, 'gates');
  const hiddenLitGateIds = gatesStream
    .shuffle(gates.map((g) => g.id))
    .slice(0, LIT_GATE_COUNT)
    .sort((a, b) => a - b);
  const hiddenGraceSecs = rollAngel(new SeedStream(key, 'grace'));

  const spawnStream = new SeedStream(key, 'spawns');
  const glades = spawnStream.shuffle(VALE.spawnGlades);
  const players = new Map<string, SimPlayer>();
  specs.slice(0, 10).forEach((spec, i) => {
    const stats = CLASS_STATS[spec.classId];
    players.set(spec.id, {
      id: spec.id,
      name: spec.name,
      crest: i,
      classId: spec.classId,
      isBot: spec.isBot,
      x: glades[i].x,
      y: glades[i].y,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      alive: true,
      extracted: false,
      facing: Math.atan2(VALE.size / 2 - glades[i].y, VALE.size / 2 - glades[i].x),
      swings: 0,
      weapon: DEFAULT_WEAPON[spec.classId],
      banked: 0,
      kills: 0,
      items: [],
      moveTarget: null,
      moveDir: null,
      moveFrac: 1,
      swingDir: null,
      swingQueuedTick: 0,
      pack: 'satchel',
      chargeDir: null,
      charge: null,
      chargeCdUntil: 0,
      harpoonDir: null,
      hook: null,
      hookedBy: null,
      harpoonCdUntil: 0,
      warcryQueued: false,
      warcryCdUntil: 0,
      stunUntil: 0,
      hpPots: 1, // everyone starts with one red potion in their belt
      mpPots: 0,
      mana: MAX_MANA,
      knownAbilities: [...DEFAULT_ABILITIES[spec.classId]],
      gbQueued: false,
      gb: null,
      gbCdUntil: 0,
      cloakUntil: 0,
      cloakCdUntil: 0,
      pickpocketCdUntil: 0,
      smokeCdUntil: 0,
      vanishCdUntil: 0,
      boots: '',
      robe: '',
      slowUntil: 0,
      poisonUntil: 0,
      poisonBy: null,
      deaths: 0,
      maxMana: MAX_MANA,
      respawnAtTick: 0,
      attackTarget: null,
      channel: null,
      lastCombatTick: -10_000,
      nextSwingTick: 0,
      botGoal: null,
      botPrev: null,
      botStuck: 0,
    });
  });

  const weapons = new Map(
    VALE.weaponSpots.map((w, i) => [`W${i}`, { id: `W${i}`, kind: w.kind as WeaponKind, x: w.x, y: w.y }]),
  );
  // one enchanted greatsword per match, hidden in the Vault — which one is the seed's secret
  const enchantStream = new SeedStream(key, 'enchant');
  const enchanted = ENCHANTED_GREATSWORDS[Math.floor(enchantStream.float() * ENCHANTED_GREATSWORDS.length)];
  weapons.set('WE', { id: 'WE', kind: enchanted, x: 70, y: 97 });
  const packs = new Map(
    VALE.packSpots.map((b, i) => [`B${i}`, { id: `B${i}`, kind: b.kind, x: b.x, y: b.y }]),
  );
  const potions = new Map(
    VALE.potionSpots.map((p2, i) => [`P${i}`, { id: `P${i}`, kind: p2.kind, x: p2.x, y: p2.y }]),
  );
  const books = new Map(
    VALE.bookSpots.map((b, i) => [`BK${i}`, { id: `BK${i}`, ability: b.ability, x: b.x, y: b.y }]),
  );
  const armors = new Map(
    VALE.armorSpots.map((a, i) => [`A${i}`, { id: `A${i}`, kind: a.kind, x: a.x, y: a.y }]),
  );

  return {
    cfg,
    tick: 0,
    phase: 'reveal',
    phaseEndTick: cfg.revealSecs * TICK_HZ,
    multiplier,
    pool,
    players,
    loot,
    weapons,
    packs,
    potions,
    books,
    gbStream: new SeedStream(key, 'groundbreaker'),
    pendingEvents: [],
    smokes: new Map(),
    decoys: new Map(),
    armors,
    respawnStream: new SeedStream(key, 'respawn'),
    secrets: new Map(VALE.secretWalls.map((r, i) => [`S${i}`, { rect: r, openUntilTick: 0 }])),
    cracked: new Map(VALE.crackedWalls.map((r, i) => [`C${i}`, { rect: r, hp: 60 }])),
    delayedEvents: [],
    gates,
    hiddenLitGateIds,
    hiddenGraceSecs,
    twoMinFired: false,
    angelFired: false,
    results: null,
  };
}

// ---------------------------------------------------------------- inventory grid

export function itemSize(item: { band: LootItem['band'] }): { w: number; h: number } {
  return BAND_SIZE[item.band];
}

/** First-fit scan for a w×h footprint in the player's backpack grid. */
export function findSlot(p: SimPlayer, w: number, h: number): { gx: number; gy: number } | null {
  const grid = PACKS[p.pack];
  if (w > grid.w || h > grid.h) return null;
  const used: boolean[][] = Array.from({ length: grid.h }, () => Array(grid.w).fill(false));
  for (const it of p.items) {
    const s = itemSize(it);
    for (let y = it.gy!; y < it.gy! + s.h; y++) {
      for (let x = it.gx!; x < it.gx! + s.w; x++) used[y][x] = true;
    }
  }
  for (let gy = 0; gy + h <= grid.h; gy++) {
    for (let gx = 0; gx + w <= grid.w; gx++) {
      let free = true;
      for (let y = gy; y < gy + h && free; y++) {
        for (let x = gx; x < gx + w && free; x++) if (used[y][x]) free = false;
      }
      if (free) return { gx, gy };
    }
  }
  return null;
}

/** Re-pack items into the (possibly different) grid; returns the overflow. */
function repack(p: SimPlayer): LootItem[] {
  const items = [...p.items].sort((a, b) => {
    const sa = itemSize(a), sb = itemSize(b);
    return sb.w * sb.h - sa.w * sa.h || b.value - a.value;
  });
  p.items = [];
  const overflow: LootItem[] = [];
  for (const it of items) {
    const s = itemSize(it);
    const spot = findSlot(p, s.w, s.h);
    if (spot) {
      it.gx = spot.gx;
      it.gy = spot.gy;
      p.items.push(it);
    } else {
      overflow.push(it);
    }
  }
  return overflow;
}

function dropItemAt(state: SimState, item: LootItem, x: number, y: number, spread: number): void {
  const n = state.loot.size;
  const angle = ((n * 47) % 360) * (Math.PI / 180); // deterministic scatter
  state.loot.set(item.id, {
    id: item.id,
    value: item.value,
    band: item.band,
    x: clamp(x + Math.cos(angle) * spread, 1, VALE.size - 1),
    y: clamp(y + Math.sin(angle) * spread, 1, VALE.size - 1),
    kind: 'ground',
  });
}

// ---------------------------------------------------------------- intents

export function applyMove(state: SimState, playerId: string, x: number, y: number): void {
  const p = activePlayer(state, playerId);
  if (!p) return;
  const s = VALE.size;
  p.moveTarget = { x: clamp(x, 1, s - 1), y: clamp(y, 1, s - 1) };
  p.moveDir = null;
  p.attackTarget = null;
  cancelChannel(p);
}

/**
 * Nox-style steering: run full-tilt in this direction while the button is
 * held. No pathfinding — pushing toward a wall just slides along it.
 */
export function applyMoveDir(state: SimState, playerId: string, dx: number, dy: number): void {
  const p = activePlayer(state, playerId);
  if (!p) return;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  p.moveDir = { x: dx / len, y: dy / len };
  p.moveFrac = 1;
  p.moveTarget = null;
  p.attackTarget = null;
  cancelChannel(p);
}

/**
 * Swing the equipped weapon toward a direction — no target needed, works
 * mid-run (Nox melee). Buffered until the weapon comes off cooldown, then
 * executed inside step() so damage and events stay in the deterministic tick.
 */
export function applySwing(state: SimState, playerId: string, dx: number, dy: number): void {
  const p = activePlayer(state, playerId);
  if (!p || state.phase === 'reveal') return;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  p.swingDir = { x: dx / len, y: dy / len };
  p.swingQueuedTick = state.tick;
  p.attackTarget = null;
  cancelChannel(p);
}

/** Warrior War Cry: buffered; step() lets out the AOE shout when off cooldown. */
export function applyWarcry(state: SimState, playerId: string): void {
  const p = activePlayer(state, playerId);
  if (!p || p.classId !== 'warrior' || state.phase === 'reveal') return;
  if (state.tick < p.warcryCdUntil) return;
  p.warcryQueued = true;
}

export function applyStop(state: SimState, playerId: string): void {
  const p = activePlayer(state, playerId);
  if (!p) return;
  p.moveDir = null;
  p.moveTarget = null;
}

/** Warrior Charge: buffered; step() launches the locked-trajectory dash. */
export function applyCharge(state: SimState, playerId: string, dx: number, dy: number): void {
  const p = activePlayer(state, playerId);
  if (!p || p.classId !== 'warrior' || state.phase === 'reveal') return;
  if (state.tick < p.chargeCdUntil) return;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  p.chargeDir = { x: dx / len, y: dy / len };
  p.moveDir = null;
  p.moveTarget = null;
  p.attackTarget = null;
  p.swingDir = null;
  cancelChannel(p);
}

/** Warrior Harpoon: buffered; step() casts the hook along the ray. */
export function applyHarpoon(state: SimState, playerId: string, dx: number, dy: number): void {
  const p = activePlayer(state, playerId);
  if (!p || p.classId !== 'warrior' || state.phase === 'reveal') return;
  if (state.tick < p.harpoonCdUntil || p.hook) return;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  p.harpoonDir = { x: dx / len, y: dy / len };
  cancelChannel(p);
}

export function isStealthed(state: SimState, p: SimPlayer): boolean {
  return state.tick < p.cloakUntil;
}

function breakCloak(p: SimPlayer): void {
  p.cloakUntil = 0;
}

function inSmoke(state: SimState, pt: { x: number; y: number }): boolean {
  for (const s of state.smokes.values()) {
    if (dist(s, pt) <= SMOKE.radius) return true;
  }
  return false;
}

/** Shadow Cloak: vanish from sight until you act, take a hit, or it expires. */
export function applyCloak(state: SimState, playerId: string): void {
  const p = activePlayer(state, playerId);
  if (!p || p.classId !== 'spy' || state.phase === 'reveal') return;
  if (state.tick < p.cloakCdUntil || isStealthed(state, p)) return;
  if (p.mana < CLOAK.mana) return;
  p.mana -= CLOAK.mana;
  const robed = p.robe === 'robe_shadows';
  p.cloakUntil = state.tick + Math.round((robed ? ROBE_CLOAK_DUR_SECS : CLOAK.durSecs) * TICK_HZ);
  p.cloakCdUntil = state.tick + Math.round((robed ? ROBE_CLOAK_CD_SECS : CLOAK.cdSecs) * TICK_HZ);
  state.pendingEvents.push({ t: 'cloak', id: p.id, x: p.x, y: p.y });
}

/** Pickpocket: a short reach into the nearest player's bag. They notice — later. */
export function applyPickpocket(state: SimState, playerId: string): void {
  const p = activePlayer(state, playerId);
  if (!p || p.classId !== 'spy' || state.phase === 'reveal') return;
  if (state.tick < p.pickpocketCdUntil) return;
  let mark: SimPlayer | null = null;
  let best = PICKPOCKET.range;
  for (const t of state.players.values()) {
    if (t.id === p.id || !t.alive || t.extracted || t.gb) continue;
    const d = dist(p, t);
    if (d <= best) {
      best = d;
      mark = t;
    }
  }
  if (!mark || mark.items.length === 0) return;
  if (p.mana < PICKPOCKET.mana) return;
  p.mana -= PICKPOCKET.mana;
  p.pickpocketCdUntil = state.tick + Math.round(PICKPOCKET.cdSecs * TICK_HZ);
  p.moveTarget = null;
  p.moveDir = null;
  p.channel = {
    kind: 'pickpocket',
    targetId: mark.id,
    startTick: state.tick,
    endTick: state.tick + Math.round(PICKPOCKET.channelSecs * TICK_HZ),
  };
}

/** Smoke Bomb: a blinding cloud — lines snap, locks drop, names vanish. */
export function applySmoke(state: SimState, playerId: string): void {
  const p = activePlayer(state, playerId);
  if (!p || p.classId !== 'spy' || state.phase === 'reveal') return;
  if (state.tick < p.smokeCdUntil) return;
  if (p.mana < SMOKE.mana) return;
  p.mana -= SMOKE.mana;
  p.smokeCdUntil = state.tick + Math.round(SMOKE.cdSecs * TICK_HZ);
  const id = `SM${state.tick}-${p.crest}`;
  state.smokes.set(id, { id, x: p.x, y: p.y, untilTick: state.tick + Math.round(SMOKE.durSecs * TICK_HZ) });
  // lines into the cloud snap immediately
  for (const hooker of state.players.values()) {
    if (!hooker.hook) continue;
    const target = state.players.get(hooker.hook.targetId);
    if (target && dist({ x: p.x, y: p.y }, target) <= SMOKE.radius) {
      target.hookedBy = null;
      hooker.hook = null;
    }
  }
  state.pendingEvents.push({ t: 'smoke', id: p.id, x: p.x, y: p.y });
}

/** Vanish (tome): a long cloak — and a phantom of you runs on without you. */
export function applyVanish(state: SimState, playerId: string): void {
  const p = activePlayer(state, playerId);
  if (!p || p.classId !== 'spy' || state.phase === 'reveal') return;
  if (!p.knownAbilities.includes('vanish')) return;
  if (state.tick < p.vanishCdUntil) return;
  if (p.mana < VANISH.mana) return;
  p.mana -= VANISH.mana;
  p.vanishCdUntil = state.tick + Math.round(VANISH.cdSecs * TICK_HZ);
  p.cloakUntil = state.tick + Math.round(VANISH.cloakSecs * TICK_HZ);
  const id = `D${state.tick}-${p.crest}`;
  state.decoys.set(id, {
    id,
    name: p.name,
    crest: p.crest,
    x: p.x,
    y: p.y,
    dx: Math.cos(p.facing),
    dy: Math.sin(p.facing),
    facing: p.facing,
    untilTick: state.tick + Math.round(VANISH.decoySecs * TICK_HZ),
  });
  state.pendingEvents.push({ t: 'vanish', id: p.id, x: p.x, y: p.y });
}

/** Drink a potion from the belt: heal restores hp, mana refills the well. */
export function applyPotion(state: SimState, playerId: string, kind: 'heal' | 'mana'): void {
  const p = activePlayer(state, playerId);
  if (!p) return;
  if (kind === 'heal') {
    if (p.hpPots <= 0 || p.hp >= p.maxHp) return;
    p.hpPots--;
    p.hp = Math.min(p.maxHp, p.hp + POTION.heal);
  } else {
    if (p.mpPots <= 0 || p.mana >= p.maxMana) return;
    p.mpPots--;
    p.mana = Math.min(p.maxMana, p.mana + POTION.mana);
  }
}

/** GroundBreaker: buffered; step() runs leap → smash → tunnel → emerge. */
export function applyGroundbreaker(state: SimState, playerId: string): void {
  const p = activePlayer(state, playerId);
  if (!p || state.phase === 'reveal') return;
  if (!p.knownAbilities.includes('groundbreaker')) return;
  if (state.tick < p.gbCdUntil || p.gb) return;
  p.gbQueued = true;
}

/** Drop an item from the backpack onto the ground at your feet. */
export function applyDrop(state: SimState, playerId: string, itemId: string): void {
  const p = activePlayer(state, playerId);
  if (!p) return;
  const idx = p.items.findIndex((it) => it.id === itemId);
  if (idx === -1) return;
  const [item] = p.items.splice(idx, 1);
  dropItemAt(state, item, p.x, p.y, 1.4);
}

export function applyAttack(state: SimState, playerId: string, targetId: string): void {
  const p = activePlayer(state, playerId);
  const target = state.players.get(targetId);
  if (!p || !target || !target.alive || target.extracted || targetId === playerId) return;
  p.attackTarget = targetId;
  p.moveTarget = null;
  p.moveDir = null;
  cancelChannel(p);
}

export function applyInteract(state: SimState, playerId: string, targetId: string): void {
  const p = activePlayer(state, playerId);
  if (!p || state.phase === 'reveal') return;
  breakCloak(p); // acting in the world reveals you

  // ground weapons: instant equip; carried great-weapons swap to the ground
  const groundWeapon = state.weapons.get(targetId);
    if (groundWeapon) {
    if (dist(p, groundWeapon) > INTERACT_RANGE.loot) return;
    const needs = WEAPON_CLASS[groundWeapon.kind];
    if (needs && needs !== p.classId) return; // not for your hands
    p.facing = Math.atan2(groundWeapon.y - p.y, groundWeapon.x - p.x);
    const old = p.weapon;
    p.weapon = groundWeapon.kind;
    if (old === DEFAULT_WEAPON[p.classId]) {
      state.weapons.delete(targetId);
    } else {
      groundWeapon.kind = old; // swap in place
    }
    return;
  }

  // spy gear: instant equip into its armor slot
  const groundArmor = state.armors.get(targetId);
  if (groundArmor) {
    if (dist(p, groundArmor) > INTERACT_RANGE.loot) return;
    if (ARMOR_CLASS[groundArmor.kind] !== p.classId) return;
    if (groundArmor.kind === 'boots_speed') {
      if (p.boots) return;
      p.boots = groundArmor.kind;
    } else {
      if (p.robe) return;
      p.robe = groundArmor.kind;
    }
    state.armors.delete(targetId);
    return;
  }

  // potions: instant pickup into the belt
  const potion = state.potions.get(targetId);
  if (potion) {
    if (dist(p, potion) > INTERACT_RANGE.loot) return;
    if (potion.kind === 'heal') {
      if (p.hpPots >= POTION.cap) return;
      p.hpPots++;
    } else {
      if (p.mpPots >= POTION.cap) return;
      p.mpPots++;
    }
    state.potions.delete(targetId);
    return;
  }

  // secret tomes: learn the ability (warrior tomes need warrior hands)
  const book = state.books.get(targetId);
  if (book) {
    if (dist(p, book) > INTERACT_RANGE.loot) return;
    if (BOOK_CLASS[book.ability] !== p.classId) return; // tomes choose their readers
    if (!p.knownAbilities.includes(book.ability)) {
      p.knownAbilities.push(book.ability);
      state.books.delete(targetId);
      state.pendingEvents.push({ t: 'learned', id: p.id, ability: book.ability });
    }
    return;
  }

  // backpack upgrades: instant swap; items re-pack, overflow spills at your feet
  const groundPack = state.packs.get(targetId);
  if (groundPack) {
    if (dist(p, groundPack) > INTERACT_RANGE.loot) return;
    p.facing = Math.atan2(groundPack.y - p.y, groundPack.x - p.x);
    const old = p.pack;
    p.pack = groundPack.kind;
    if (old === 'satchel') {
      state.packs.delete(targetId);
    } else {
      groundPack.kind = old; // swap in place
    }
    for (const spilled of repack(p)) dropItemAt(state, spilled, p.x, p.y, 1.6);
    return;
  }

  const loot = state.loot.get(targetId);
  if (loot) {
    const s = itemSize(loot);
    const spot = findSlot(p, s.w, s.h);
    if (!spot) return; // no room in the backpack
    if (dist(p, loot) > INTERACT_RANGE.loot) return;
    if (loot.kind === 'chest') {
      // chests still take opening
      p.facing = Math.atan2(loot.y - p.y, loot.x - p.x);
      startChannel(state, p, 'chest', targetId, CHANNEL_SECS.chest);
      return;
    }
    // loose loot: scooped instantly, even at a dead run — no channel, no stop
    state.loot.delete(loot.id);
    p.items.push({ id: loot.id, value: loot.value, band: loot.band, gx: spot.gx, gy: spot.gy });
    if (loot.band === 'crown' || loot.band === 'artifact') {
      state.pendingEvents.push({ t: 'treasure', band: loot.band, by: p.id });
    }
    return;
  }

  const gate = state.gates.find((g) => `G${g.id}` === targetId);
  if (gate) {
    const lit = state.phase !== 'scour' && state.hiddenLitGateIds.includes(gate.id);
    if (!lit || dist(p, gate) > INTERACT_RANGE.gate) return;
    p.facing = Math.atan2(gate.y - p.y, gate.x - p.x);
    startChannel(state, p, 'gate', targetId, CHANNEL_SECS.gate);
  }
}

function activePlayer(state: SimState, id: string): SimPlayer | null {
  const p = state.players.get(id);
  if (!p || !p.alive || p.extracted || state.phase === 'ended') return null;
  // stunned, mid-charge, or mid-tunnel: locked out of new intents
  if (state.tick < p.stunUntil || p.charge || p.chargeDir || p.gb) return null;
  return p;
}

function startChannel(state: SimState, p: SimPlayer, kind: 'pickup' | 'chest' | 'gate', targetId: string, secs: number): void {
  p.moveTarget = null;
  p.moveDir = null;
  p.attackTarget = null;
  p.channel = { kind, targetId, startTick: state.tick, endTick: state.tick + Math.round(secs * TICK_HZ) };
}

function cancelChannel(p: SimPlayer): void {
  p.channel = null;
}

// ---------------------------------------------------------------- step

export function step(state: SimState): SimEvent[] {
  if (state.phase === 'ended') return [];
  const events: SimEvent[] = state.pendingEvents.splice(0);
  state.tick++;

  // delayed notifications come due (e.g. "your pouch feels lighter…")
  for (let i = state.delayedEvents.length - 1; i >= 0; i--) {
    if (state.tick >= state.delayedEvents[i].atTick) {
      events.push(state.delayedEvents[i].ev);
      state.delayedEvents.splice(i, 1);
    }
  }
  // smoke disperses; decoys run on until they expire or meet a wall
  for (const [id, s] of state.smokes) {
    if (state.tick > s.untilTick) state.smokes.delete(id);
  }
  for (const [id, d] of state.decoys) {
    if (state.tick > d.untilTick) {
      state.decoys.delete(id);
      continue;
    }
    const stepLen = CLASS_STATS.spy.moveSpeed / TICK_HZ;
    const nx = d.x + d.dx * stepLen;
    const ny = d.y + d.dy * stepLen;
    if (collides(state, { x: nx, y: ny }) || nx < 1 || ny < 1 || nx > VALE.size - 1 || ny > VALE.size - 1) {
      state.decoys.delete(id); // phantoms shatter on stone
    } else {
      d.x = nx;
      d.y = ny;
    }
  }
  // secret walls slide open for anyone close enough — and seal again after
  for (const sec of state.secrets.values()) {
    let near = false;
    for (const p of state.players.values()) {
      if (!p.alive || p.extracted) continue;
      if (circleRect(p, 1.6, sec.rect)) {
        near = true;
        break;
      }
    }
    if (near) {
      if (state.tick >= sec.openUntilTick) {
        events.push({ t: 'secret', x: sec.rect.x + sec.rect.w / 2, y: sec.rect.y + sec.rect.h / 2, open: true });
      }
      sec.openUntilTick = state.tick + 3 * TICK_HZ;
    } else if (sec.openUntilTick > 0 && state.tick === sec.openUntilTick) {
      events.push({ t: 'secret', x: sec.rect.x + sec.rect.w / 2, y: sec.rect.y + sec.rect.h / 2, open: false });
    }
  }

  // crippling poison gnaws once a second
  for (const p of state.players.values()) {
    if (!p.alive || p.extracted) continue;
    if (state.tick < p.poisonUntil && state.tick % TICK_HZ === 0) {
      const venomer = p.poisonBy ? state.players.get(p.poisonBy) ?? null : null;
      damage(state, p, POISON.dotPerSec, venomer, events, 'Crippling Poison');
    }
  }
  // the fallen claw their way back — while the Scour lasts
  for (const p of state.players.values()) {
    if (p.alive || p.extracted || p.respawnAtTick === 0) continue;
    if (state.phase !== 'scour') {
      p.respawnAtTick = 0; // the Gates opened while you were down
      continue;
    }
    if (state.tick < p.respawnAtTick) continue;
    respawn(state, p, events);
  }

  if (state.phase !== 'reveal') {
    for (const p of state.players.values()) {
      if (!p.alive || p.extracted) continue;
      updateChannel(state, p, events);
      updateMovementAndCombat(state, p, events);
      updateRegen(state, p);
    }

    // Harpoon reel with whip physics: the line shortens at pullSpeed while the
    // catch's lateral fight feeds angular momentum — which amplifies as the
    // radius shrinks, whipping them around the warrior near the end.
    for (const p of state.players.values()) {
      if (!p.hook) continue;
      const target = state.players.get(p.hook.targetId);
      const release =
        !p.alive || p.extracted || !target || !target.alive || target.extracted || !!target.gb || !!p.gb ||
        (target && inSmoke(state, target)) || state.tick > p.hook.untilTick;
      if (release) {
        if (target) target.hookedBy = null;
        p.hook = null;
        continue;
      }
      const d = dist(p, target);
      if (d <= HARPOON.breakDist) {
        target.hookedBy = null;
        p.hook = null;
        continue;
      }
      const hook = p.hook;
      const theta = Math.atan2(target.y - p.y, target.x - p.x);
      // lateral fight (and warrior strafing) feeds rotation
      let dTheta = theta - hook.lastTheta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      hook.omega = hook.omega * 0.82 + dTheta * TICK_HZ * 0.35;
      const rNew = Math.max(HARPOON.breakDist, d - HARPOON.pullSpeed / TICK_HZ);
      // conservation-ish: shorter line spins faster
      hook.omega *= Math.sqrt(d / rNew);
      hook.omega = clamp(hook.omega, -HARPOON.omegaCap, HARPOON.omegaCap);
      const thetaNew = theta + hook.omega / TICK_HZ;
      const tx = p.x + Math.cos(thetaNew) * rNew;
      const ty = p.y + Math.sin(thetaNew) * rNew;
      const mv = Math.hypot(tx - target.x, ty - target.y);
      if (mv > 1e-6) {
        stepWithSlide(state, target, (tx - target.x) / mv, (ty - target.y) / mv, mv);
      }
      hook.lastTheta = Math.atan2(target.y - p.y, target.x - p.x);
      target.lastCombatTick = state.tick;
    }
  }

  updatePhase(state, events);

  const contenders = [...state.players.values()].filter(
    (p) => (p.alive || p.respawnAtTick > 0) && !p.extracted,
  );
  if (contenders.length === 0 && state.results === null) {
    endMatch(state, events);
  }

  return events;
}

function updatePhase(state: SimState, events: SimEvent[]): void {
  const { cfg } = state;

  if (
    state.phase === 'finalFive' &&
    !state.twoMinFired &&
    state.phaseEndTick - state.tick <= TWO_MIN_WARNING_SECS * TICK_HZ
  ) {
    state.twoMinFired = true;
    events.push({ t: 'twoMin' });
  }

  if (state.tick < state.phaseEndTick) return;

  switch (state.phase) {
    case 'reveal':
      state.phase = 'scour';
      state.phaseEndTick = state.tick + cfg.scourSecs * TICK_HZ;
      events.push({ t: 'phase', phase: 'scour' });
      break;
    case 'scour': {
      state.phase = 'finalFive';
      state.phaseEndTick = state.tick + cfg.finalSecs * TICK_HZ;
      for (const g of state.gates) g.lit = state.hiddenLitGateIds.includes(g.id);
      events.push({ t: 'gatesLit', ids: state.hiddenLitGateIds });
      events.push({ t: 'phase', phase: 'finalFive' });
      break;
    }
    case 'finalFive': {
      state.angelFired = true;
      const secs = state.hiddenGraceSecs;
      events.push({ t: 'angel', granted: secs > 0, secs });
      if (secs > 0) {
        state.phase = 'grace';
        state.phaseEndTick = state.tick + secs * TICK_HZ;
        events.push({ t: 'phase', phase: 'grace' });
      } else {
        endMatch(state, events);
      }
      break;
    }
    case 'grace':
      endMatch(state, events);
      break;
  }
}

function updateChannel(state: SimState, p: SimPlayer, events: SimEvent[]): void {
  const ch = p.channel;
  if (!ch) return;

  // pickpocket: the mark slipping away breaks the lift mid-reach
  if (ch.kind === 'pickpocket') {
    const mark = state.players.get(ch.targetId);
    if (!mark || !mark.alive || mark.extracted || mark.gb || dist(p, mark) > PICKPOCKET.breakDist) {
      p.channel = null;
      return;
    }
    if (state.tick < ch.endTick) return;
    p.channel = null;
    const candidates = mark.items.filter((it) => {
      if (it.band === 'crown') return false; // the Crown is too famous to fence
      const s = itemSize(it);
      return findSlot(p, s.w, s.h) !== null;
    });
    if (candidates.length === 0) return;
    const item = candidates[state.tick % candidates.length];
    mark.items = mark.items.filter((it) => it.id !== item.id);
    const s = itemSize(item);
    const spot = findSlot(p, s.w, s.h)!;
    p.items.push({ ...item, gx: spot.gx, gy: spot.gy });
    breakCloak(p); // the lift itself gives you away — eventually
    state.delayedEvents.push({
      atTick: state.tick + Math.round(PICKPOCKET.noticeDelaySecs * TICK_HZ),
      ev: { t: 'pickpocket', by: p.id, victimId: mark.id, value: item.value },
    });
    return;
  }

  if (state.tick < ch.endTick) return;
  p.channel = null;

  if (ch.kind === 'gate') {
    p.extracted = true;
    p.banked = round2(p.items.reduce((a, i) => a + i.value, 0));
    p.items = [];
    // great-weapons and packs stay in the Vale — dropped at the gate
    if (p.weapon !== DEFAULT_WEAPON[p.classId]) {
      state.weapons.set(`W-${p.id}`, { id: `W-${p.id}`, kind: p.weapon, x: p.x, y: p.y });
      p.weapon = DEFAULT_WEAPON[p.classId];
    }
    if (p.pack !== 'satchel') {
      state.packs.set(`B-${p.id}`, { id: `B-${p.id}`, kind: p.pack, x: p.x, y: p.y });
      p.pack = 'satchel';
    }
    events.push({ t: 'extracted', id: p.id, value: p.banked });
    return;
  }

  const loot = state.loot.get(ch.targetId);
  if (!loot) return;
  const s = itemSize(loot);
  const spot = findSlot(p, s.w, s.h);
  if (!spot) return;
  state.loot.delete(loot.id);
  p.items.push({ id: loot.id, value: loot.value, band: loot.band, gx: spot.gx, gy: spot.gy });
  if (loot.band === 'crown' || loot.band === 'artifact') {
    events.push({ t: 'treasure', band: loot.band, by: p.id });
  }
}

function updateMovementAndCombat(state: SimState, p: SimPlayer, events: SimEvent[]): void {
  // GroundBreaker: leap → (already smashed) → tunnel underground → emerge
  if (p.gbQueued) {
    p.gbQueued = false;
    if (state.tick >= p.gbCdUntil && !p.gb) {
      p.gbCdUntil = state.tick + Math.round(GROUNDBREAKER.cdSecs * TICK_HZ);
      // deterministic random destination, clear of blockers
      let dest = { x: VALE.size / 2, y: VALE.size / 2 };
      for (let i = 0; i < 12; i++) {
        const cand = {
          x: 20 + state.gbStream.float() * (VALE.size - 40),
          y: 20 + state.gbStream.float() * (VALE.size - 40),
        };
        if (!collides(state, cand)) {
          dest = cand;
          break;
        }
      }
      p.gb = { phase: 'leap', ticksLeft: Math.round(GROUNDBREAKER.leapSecs * TICK_HZ), dest };
      p.moveDir = null;
      p.moveTarget = null;
      p.attackTarget = null;
      p.swingDir = null;
      cancelChannel(p);
      // the smash shatters cracked stone nearby
      for (const [cid, cr] of state.cracked) {
        const cx = Math.max(cr.rect.x, Math.min(p.x, cr.rect.x + cr.rect.w));
        const cy = Math.max(cr.rect.y, Math.min(p.y, cr.rect.y + cr.rect.h));
        if (Math.hypot(cx - p.x, cy - p.y) <= GROUNDBREAKER.smashRadius) {
          state.cracked.delete(cid);
          events.push({ t: 'wallbreak', x: cr.rect.x + cr.rect.w / 2, y: cr.rect.y + cr.rect.h / 2 });
        }
      }
      // the smash: nearby enemies are rocked off their feet
      for (const target of state.players.values()) {
        if (target.id === p.id || !target.alive || target.extracted || target.gb) continue;
        if (dist(p, target) <= GROUNDBREAKER.smashRadius) {
          target.stunUntil = state.tick + Math.round(GROUNDBREAKER.smashStunSecs * TICK_HZ);
          cancelChannel(target);
        }
      }
      events.push({ t: 'groundbreaker', id: p.id, fromX: p.x, fromY: p.y, toX: dest.x, toY: dest.y });
    }
  }
  if (p.gb) {
    p.gb.ticksLeft--;
    if (p.gb.ticksLeft <= 0) {
      if (p.gb.phase === 'leap') {
        p.gb = { phase: 'tunnel', ticksLeft: Math.round(GROUNDBREAKER.tunnelSecs * TICK_HZ), dest: p.gb.dest };
      } else {
        p.x = p.gb.dest.x;
        p.y = p.gb.dest.y;
        p.gb = null;
      }
    }
    return; // airborne or underground: nothing else happens
  }

  // stunned: helpless until it wears off
  if (state.tick < p.stunUntil) return;

  // Charge launch + locked-trajectory dash
  if (p.chargeDir) {
    p.charge = { dx: p.chargeDir.x, dy: p.chargeDir.y, ticksLeft: Math.round(CHARGE.maxSecs * TICK_HZ) };
    p.chargeDir = null;
    p.facing = Math.atan2(p.charge.dy, p.charge.dx);
    p.chargeCdUntil = state.tick + Math.round(CHARGE.cdSecs * TICK_HZ);
    events.push({ t: 'charge', id: p.id });
  }
  if (p.charge) {
    const c = p.charge;
    c.ticksLeft--;
    const stepLen = CHARGE.speed / TICK_HZ;
    const nx = p.x + c.dx * stepLen;
    const ny = p.y + c.dy * stepLen;
    let blocked =
      collides(state, { x: nx, y: ny }) || nx < 1 || ny < 1 || nx > VALE.size - 1 || ny > VALE.size - 1;
    if (blocked) {
      // a charging warrior turns cracked stone into gravel and keeps going
      for (const [cid, cr] of state.cracked) {
        if (circleRect({ x: nx, y: ny }, PLAYER_RADIUS, cr.rect)) {
          state.cracked.delete(cid);
          events.push({ t: 'wallbreak', x: cr.rect.x + cr.rect.w / 2, y: cr.rect.y + cr.rect.h / 2 });
          blocked = collides(state, { x: nx, y: ny });
          break;
        }
      }
    }
    if (!blocked) {
      p.x = nx;
      p.y = ny;
    }
    // connect with a player → devastating hit, no stun
    for (const target of state.players.values()) {
      if (target.id === p.id || !target.alive || target.extracted || target.gb) continue;
      if (dist(p, target) <= CHARGE.hitRadius) {
        p.charge = null;
        p.lastCombatTick = state.tick;
        events.push({ t: 'chargeHit', id: p.id, targetId: target.id });
        damage(state, target, CHARGE.dmg, p, events, 'Charge');
        return;
      }
    }
    if (blocked || c.ticksLeft <= 0) {
      // missed — slammed into terrain or ran out of steam: stunned
      p.charge = null;
      p.stunUntil = state.tick + Math.round(CHARGE.missStunSecs * TICK_HZ);
      events.push({ t: 'chargeHit', id: p.id, targetId: null });
    }
    return; // locked in: nothing else happens this tick
  }

  // Harpoon cast: hit-scan along the ray, hook the nearest player on it
  if (p.harpoonDir) {
    const d = p.harpoonDir;
    p.harpoonDir = null;
    p.facing = Math.atan2(d.y, d.x);
    p.harpoonCdUntil = state.tick + Math.round(HARPOON.cdSecs * TICK_HZ);
    let best: { id: string; along: number } | null = null;
    for (const target of state.players.values()) {
      if (target.id === p.id || !target.alive || target.extracted || target.gb) continue;
      const tx = target.x - p.x;
      const ty = target.y - p.y;
      const along = tx * d.x + ty * d.y;
      if (along < 1 || along > HARPOON.range) continue;
      const perp = Math.abs(tx * d.y - ty * d.x);
      if (perp > HARPOON.rayWidth + PLAYER_RADIUS) continue;
      if (!best || along < best.along) best = { id: target.id, along };
    }
    if (best) {
      const target = state.players.get(best.id)!;
      p.hook = {
        targetId: best.id,
        untilTick: state.tick + Math.round(HARPOON.durSecs * TICK_HZ),
        omega: 0,
        lastTheta: Math.atan2(target.y - p.y, target.x - p.x),
      };
      target.hookedBy = p.id;
      p.lastCombatTick = state.tick;
    }
    events.push({ t: 'harpoon', id: p.id, targetId: best?.id ?? null });
  }

  // War Cry: thunderous AOE — stuns everyone nearby, cancels their channels
  if (p.warcryQueued) {
    p.warcryQueued = false;
    if (state.tick >= p.warcryCdUntil) {
      p.warcryCdUntil = state.tick + Math.round(WARCRY.cdSecs * TICK_HZ);
      p.lastCombatTick = state.tick;
      const stunned: string[] = [];
      for (const target of state.players.values()) {
        if (target.id === p.id || !target.alive || target.extracted || target.gb) continue;
        if (dist(p, target) > WARCRY.radius) continue;
        target.stunUntil = state.tick + Math.round(WARCRY.stunSecs * TICK_HZ);
        target.moveDir = null;
        target.moveTarget = null;
        target.swingDir = null;
        target.attackTarget = null;
        breakCloak(target); // the thunderous yell rips cloaked spies into view
        cancelChannel(target); // the spell-interrupt: gate/chest channels die mid-cast
        stunned.push(target.id);
      }
      events.push({ t: 'warcry', id: p.id, stunned });
    }
  }

  if (p.channel) return;
  const stats = CLASS_STATS[p.classId];
  const weapon = WEAPON_STATS[p.weapon];

  // buffered directional swing (Nox melee) — fires the moment the weapon is
  // ready; stale buffers are dropped so swings never fire late at old aim
  if (p.swingDir && state.tick - p.swingQueuedTick > SWING_BUFFER_TICKS) p.swingDir = null;
  if (p.swingDir && state.tick >= p.nextSwingTick) {
    p.facing = Math.atan2(p.swingDir.y, p.swingDir.x);
    p.swingDir = null;
    p.nextSwingTick = state.tick + Math.round(weapon.periodSecs * TICK_HZ);
    p.swings++;
    p.lastCombatTick = state.tick;
    const fromCloak = isStealthed(state, p);
    breakCloak(p); // the strike reveals the striker
    for (const target of state.players.values()) {
      if (target.id === p.id || !target.alive || target.extracted || target.gb) continue;
      const d = dist(p, target);
      if (d > weapon.range + PLAYER_RADIUS) continue;
      // point-blank always connects — standing on top of someone is a hit
      if (d > POINT_BLANK) {
        let diff = Math.atan2(target.y - p.y, target.x - p.x) - p.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > weapon.arc / 2) continue;
      }
      // spy passive: daggers in the back hurt; from the shadows they maim
      let dmg = weapon.dmg;
      if (p.classId === 'spy') {
        let rear = Math.atan2(p.y - target.y, p.x - target.x) - target.facing;
        while (rear > Math.PI) rear -= Math.PI * 2;
        while (rear < -Math.PI) rear += Math.PI * 2;
        const behind = Math.abs(rear) > Math.PI - BACKSTAB.rearHalfAngle;
        if (fromCloak) dmg = Math.round(dmg * BACKSTAB.cloakMult);
        else if (behind) dmg = Math.round(dmg * BACKSTAB.mult);
      }
      damage(state, target, dmg, p, events, p.weapon);
      if (p.weapon === 'dagger_venom' && target.alive) {
        target.slowUntil = state.tick + Math.round(POISON.slowSecs * TICK_HZ);
        target.poisonUntil = state.tick + Math.round(POISON.dotSecs * TICK_HZ);
        target.poisonBy = p.id;
      }
    }
    // steel against cracked stone — hammers excel at demolition
    for (const [cid, cr] of state.cracked) {
      const cx = Math.max(cr.rect.x, Math.min(p.x, cr.rect.x + cr.rect.w));
      const cy = Math.max(cr.rect.y, Math.min(p.y, cr.rect.y + cr.rect.h));
      if (Math.hypot(cx - p.x, cy - p.y) > weapon.range + 0.5) continue;
      cr.hp -= p.weapon === 'hammer' ? weapon.dmg * 3 : weapon.dmg;
      if (cr.hp <= 0) {
        state.cracked.delete(cid);
        events.push({ t: 'wallbreak', x: cr.rect.x + cr.rect.w / 2, y: cr.rect.y + cr.rect.h / 2 });
      }
    }
  }

  if (p.attackTarget) {
    const target = state.players.get(p.attackTarget);
    if (!target || !target.alive || target.extracted || isStealthed(state, target) || inSmoke(state, target)) {
      p.attackTarget = null; // lost them in the dark
    } else if (dist(p, target) <= weapon.range + PLAYER_RADIUS) {
      p.facing = Math.atan2(target.y - p.y, target.x - p.x);
      if (state.tick >= p.nextSwingTick) {
        p.nextSwingTick = state.tick + Math.round(weapon.periodSecs * TICK_HZ);
        p.swings++;
        damage(state, target, weapon.dmg, p, events, p.weapon);
        p.lastCombatTick = state.tick;
      }
      return;
    } else {
      let chaseDrag = p.hookedBy ? HARPOON.drag : 1;
      if (state.tick < p.slowUntil) chaseDrag *= POISON.slowFactor;
      if (p.boots === 'boots_speed') chaseDrag *= BOOTS_SPEED_MULT;
      moveToward(state, p, target, stats.moveSpeed * chaseDrag);
      return;
    }
  }

  // a harpoon line drags you; crippling poison slows; speed boots quicken
  let drag = p.hookedBy ? HARPOON.drag : 1;
  if (state.tick < p.slowUntil) drag *= POISON.slowFactor;
  if (p.boots === 'boots_speed') drag *= BOOTS_SPEED_MULT;

  if (p.moveDir) {
    p.facing = Math.atan2(p.moveDir.y, p.moveDir.x);
    stepWithSlide(state, p, p.moveDir.x, p.moveDir.y, (stats.moveSpeed * p.moveFrac * drag) / TICK_HZ);
    return;
  }

  if (p.moveTarget) {
    if (dist(p, p.moveTarget) < 0.25) {
      p.moveTarget = null;
    } else {
      moveToward(state, p, p.moveTarget, stats.moveSpeed * drag);
    }
  }
}

function damage(state: SimState, victim: SimPlayer, amount: number, attacker: SimPlayer | null, events: SimEvent[], via = 'blade'): void {
  if (victim.gb) return; // airborne or underground — untouchable
  breakCloak(victim); // pain reveals
  victim.hp -= amount;
  victim.lastCombatTick = state.tick;
  cancelChannel(victim);
  if (victim.hp > 0) return;

  victim.hp = 0;
  victim.alive = false;
  victim.moveTarget = null;
  victim.moveDir = null;
  victim.swingDir = null;
  victim.attackTarget = null;
  victim.charge = null;
  victim.chargeDir = null;
  victim.harpoonDir = null;
  if (victim.hook) {
    const caught = state.players.get(victim.hook.targetId);
    if (caught) caught.hookedBy = null;
    victim.hook = null;
  }
  // an upgraded backpack falls with its bearer
  if (victim.pack !== 'satchel') {
    state.packs.set(`B-${victim.id}`, { id: `B-${victim.id}`, kind: victim.pack, x: victim.x, y: victim.y });
    victim.pack = 'satchel';
  }
  // a looted great-weapon falls with its bearer
  if (victim.weapon !== DEFAULT_WEAPON[victim.classId]) {
    state.weapons.set(`W-${victim.id}`, {
      id: `W-${victim.id}`,
      kind: victim.weapon,
      x: victim.x,
      y: victim.y,
    });
    victim.weapon = DEFAULT_WEAPON[victim.classId];
  }
  // Death drops the full bag as ground loot per docs/01 §7
  victim.items.forEach((item, i) => {
    const angle = (i / Math.max(1, victim.items.length)) * Math.PI * 2;
    state.loot.set(item.id, {
      ...item,
      x: clamp(victim.x + Math.cos(angle) * 1.6, 1, VALE.size - 1),
      y: clamp(victim.y + Math.sin(angle) * 1.6, 1, VALE.size - 1),
      kind: 'ground',
    });
  });
  victim.items = [];
  if (attacker) attacker.kills++;
  victim.deaths++;
  // death is a setback during the Scour; once the Gates open, the Vale keeps you
  victim.respawnAtTick = state.phase === 'scour' ? state.tick + Math.round(RESPAWN.delaySecs * TICK_HZ) : 0;
  victim.slowUntil = 0;
  victim.poisonUntil = 0;
  victim.poisonBy = null;
  events.push({ t: 'kill', killerId: attacker?.id ?? null, victimId: victim.id, via });
}

function updateRegen(state: SimState, p: SimPlayer): void {
  p.mana = Math.min(p.maxMana, p.mana + MANA_REGEN_PER_SEC / TICK_HZ);
  if (p.hp >= p.maxHp) return;
  if (state.tick - p.lastCombatTick < REGEN_DELAY_SECS * TICK_HZ) return;
  p.hp = Math.min(p.maxHp, p.hp + REGEN_HP_PER_SEC / TICK_HZ);
}

function moveToward(state: SimState, p: SimPlayer, target: Pt, speed: number): void {
  const d = dist(p, target);
  if (d < 1e-6) return;
  p.facing = Math.atan2(target.y - p.y, target.x - p.x);
  const stepLen = Math.min(speed / TICK_HZ, d);
  stepWithSlide(state, p, (target.x - p.x) / d, (target.y - p.y) / d, stepLen);
}

/** Axis-separated wall collision so players slide along walls. */
function stepWithSlide(state: SimState, p: SimPlayer, dx: number, dy: number, stepLen: number): void {
  const nx = p.x + dx * stepLen;
  const ny = p.y + dy * stepLen;
  if (!collides(state, { x: nx, y: p.y })) p.x = nx;
  if (!collides(state, { x: p.x, y: ny })) p.y = ny;
  p.x = clamp(p.x, 1, VALE.size - 1);
  p.y = clamp(p.y, 1, VALE.size - 1);
}

function collides(state: SimState, p: Pt): boolean {
  for (const w of BLOCKERS) {
    if (circleRect(p, PLAYER_RADIUS, w)) return true;
  }
  for (const sec of state.secrets.values()) {
    if (state.tick >= sec.openUntilTick && circleRect(p, PLAYER_RADIUS, sec.rect)) return true;
  }
  for (const cr of state.cracked.values()) {
    if (circleRect(p, PLAYER_RADIUS, cr.rect)) return true;
  }
  return false;
}

function circleRect(c: Pt, r: number, rect: Rect): boolean {
  const cx = clamp(c.x, rect.x, rect.x + rect.w);
  const cy = clamp(c.y, rect.y, rect.y + rect.h);
  const dx = c.x - cx;
  const dy = c.y - cy;
  return dx * dx + dy * dy < r * r;
}

function respawn(state: SimState, p: SimPlayer, events: SimEvent[]): void {
  const base = CLASS_STATS[p.classId];
  const factor = Math.max(RESPAWN.poolFloor, Math.pow(RESPAWN.poolShavePerDeath, p.deaths));
  p.maxHp = Math.round(base.maxHp * factor);
  p.maxMana = Math.round(MAX_MANA * factor);
  p.hp = p.maxHp;
  p.mana = p.maxMana;
  // somewhere quiet, away from the living
  const living = [...state.players.values()].filter((o) => o.id !== p.id && o.alive && !o.extracted);
  let spot = { x: VALE.size / 2, y: VALE.size / 2 };
  let bestMin = -1;
  for (let i = 0; i < 14; i++) {
    const cand = {
      x: 20 + state.respawnStream.float() * (VALE.size - 40),
      y: 20 + state.respawnStream.float() * (VALE.size - 40),
    };
    if (collides(state, cand)) continue;
    const minD = living.length ? Math.min(...living.map((o) => dist(o, cand))) : Infinity;
    if (minD >= RESPAWN.minDistFromLiving) {
      spot = cand;
      bestMin = minD;
      break;
    }
    if (minD > bestMin) {
      bestMin = minD;
      spot = cand;
    }
  }
  p.x = spot.x;
  p.y = spot.y;
  p.alive = true;
  p.respawnAtTick = 0;
  p.stunUntil = 0;
  p.cloakUntil = 0;
  p.lastCombatTick = state.tick;
  events.push({ t: 'respawn', id: p.id });
}

function endMatch(state: SimState, events: SimEvent[]): void {
  state.phase = 'ended';
  const standings = [...state.players.values()]
    .map((p) => ({
      id: p.id,
      name: p.name,
      crest: p.crest,
      isBot: p.isBot,
      banked: p.banked,
      kills: p.kills,
      alive: p.alive,
      extracted: p.extracted,
    }))
    .sort((a, b) => b.banked - a.banked || b.kills - a.kills);

  const extractedTotal = round2(standings.reduce((a, s) => a + s.banked, 0));
  const results: MatchResults = {
    multiplier: state.multiplier,
    pool: state.pool,
    standings,
    residue: round2(state.pool - extractedTotal),
    angelGranted: state.hiddenGraceSecs > 0 && state.angelFired,
    angelSecs: state.angelFired ? state.hiddenGraceSecs : 0,
  };
  state.results = results;
  events.push({ t: 'ended', results });
}

export function carriedValue(p: SimPlayer): number {
  return round2(p.items.reduce((a, i) => a + i.value, 0));
}

export function auraTier(p: SimPlayer, pool: number): number {
  const carried = carriedValue(p);
  if (carried >= pool * AURA.golden) return 2;
  if (carried >= pool * AURA.shimmer) return 1;
  return 0;
}

export function channelPct(state: SimState, p: SimPlayer): number {
  const ch = p.channel;
  if (!ch) return 0;
  return Math.min(1, (state.tick - ch.startTick) / (ch.endTick - ch.startTick));
}

export function phaseSecsLeft(state: SimState): number {
  if (state.phase === 'ended') return 0;
  return Math.max(0, Math.ceil((state.phaseEndTick - state.tick) / TICK_HZ));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
