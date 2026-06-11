import type { AbilityId, ArmorKind, Band, ClassId, PackKind, WeaponKind } from './types';

export const TICK_HZ = 20;
export const TICK_SECS = 1 / TICK_HZ;

/** Production timings per docs/01 §1; dev/test override via MatchConfig. */
export const DEFAULTS = {
  revealSecs: 30,
  scourSecs: 15 * 60,
  finalSecs: 5 * 60,
};

export const TWO_MIN_WARNING_SECS = 120;
export const LIT_GATE_COUNT = 4;
export const MAX_PLAYERS = 10;

/** Tarkov-style grid inventory: backpacks define the grid, items occupy cells. */
export const PACKS: Record<PackKind, { w: number; h: number; label: string }> = {
  satchel: { w: 3, h: 2, label: 'Satchel' },
  pack: { w: 4, h: 3, label: "Adventurer's Pack" },
  rucksack: { w: 5, h: 4, label: "Giant's Rucksack" },
};

/** Item footprint by rarity band — a crown needs real space, a coin one cell. */
export const BAND_SIZE: Record<Band, { w: number; h: number }> = {
  trinket: { w: 1, h: 1 },
  relic: { w: 2, h: 1 },
  artifact: { w: 2, h: 2 },
  crown: { w: 3, h: 2 },
};

export const CHANNEL_SECS = { pickup: 1, chest: 3, gate: 8 } as const;
export const INTERACT_RANGE = { loot: 3, gate: 4 } as const;

export const REGEN_DELAY_SECS = 8;
export const REGEN_HP_PER_SEC = 2;

export const AURA = { shimmer: 0.1, golden: 0.25 } as const;

export const CLASS_STATS: Record<
  ClassId,
  { maxHp: number; moveSpeed: number; attackDmg: number; attackPeriodSecs: number; attackRange: number }
> = {
  // Nox pace: fast and direct. attack* are legacy fallbacks — combat reads WEAPON_STATS.
  spy: { maxHp: 90, moveSpeed: 10.4, attackDmg: 8, attackPeriodSecs: 0.5, attackRange: 2.5 },
  warrior: { maxHp: 120, moveSpeed: 9.2, attackDmg: 11, attackPeriodSecs: 0.7, attackRange: 2.5 },
};

/** Melee weapons — arc is the full swept angle (radians) a swing covers. */
export const WEAPON_STATS: Record<
  WeaponKind,
  { dmg: number; periodSecs: number; range: number; arc: number }
> = {
  // range ladder: short sword in close, hammer at medium, greatsword sweeps long
  dagger: { dmg: 8, periodSecs: 0.35, range: 2.0, arc: 1.6 },
  sword: { dmg: 11, periodSecs: 0.5, range: 2.2, arc: 1.2 }, // a stab, not a sweep
  greatsword: { dmg: 17, periodSecs: 0.9, range: 3.6, arc: 2.9 },
  hammer: { dmg: 34, periodSecs: 1.7, range: 2.8, arc: 1.6 }, // massive damage, slow windup
  // enchanted greatswords: one spawns per match in the Vault, glowing
  greatsword_fire: { dmg: 20, periodSecs: 0.9, range: 3.6, arc: 2.9 },
  greatsword_ice: { dmg: 20, periodSecs: 0.9, range: 3.6, arc: 2.9 },
  greatsword_storm: { dmg: 20, periodSecs: 0.9, range: 3.6, arc: 2.9 },
  greatsword_venom: { dmg: 20, periodSecs: 0.9, range: 3.6, arc: 2.9 },
  // shank them and run: weak hit, crippling poison
  dagger_venom: { dmg: 5, periodSecs: 0.35, range: 2.0, arc: 1.6 },
};

export const ENCHANTED_GREATSWORDS: WeaponKind[] = [
  'greatsword_fire',
  'greatsword_ice',
  'greatsword_storm',
  'greatsword_venom',
];

/** Who may wield what: heavy steel needs warrior shoulders; venom wants spy hands. */
export const WEAPON_CLASS: Partial<Record<WeaponKind, ClassId>> = {
  greatsword: 'warrior',
  hammer: 'warrior',
  greatsword_fire: 'warrior',
  greatsword_ice: 'warrior',
  greatsword_storm: 'warrior',
  greatsword_venom: 'warrior',
  dagger_venom: 'spy',
};

/** Crippling Poison (the venom dagger): shank them and run. */
export const POISON = {
  slowFactor: 0.6,
  slowSecs: 2.5,
  dotPerSec: 2,
  dotSecs: 3,
};

/** Spy armor v1 — who may wear it and what it does. */
export const ARMOR_CLASS: Record<ArmorKind, ClassId> = {
  boots_speed: 'spy',
  robe_shadows: 'spy',
};
export const BOOTS_SPEED_MULT = 1.12;
export const ROBE_CLOAK_DUR_SECS = 9;
export const ROBE_CLOAK_CD_SECS = 9;

/** Death is a setback, not the end — until the Gates open. */
export const RESPAWN = {
  delaySecs: 5,
  poolShavePerDeath: 0.9, // max hp & mana ×0.9 per death…
  poolFloor: 0.6, // …never below 60% of base
  minDistFromLiving: 22, // the manor is small — respawn a few rooms away
};

/** Generous Nox melee: inside this range a swing connects regardless of angle. */
export const POINT_BLANK = 1.7;
/** Queued swings older than this are stale — drop instead of firing late. */
export const SWING_BUFFER_TICKS = 8;

export const DEFAULT_WEAPON: Record<ClassId, WeaponKind> = {
  spy: 'dagger',
  warrior: 'sword',
};

/** Warrior Charge per Nox: locked trajectory, devastating on contact, stun on a miss. */
export const CHARGE = {
  speed: 26,
  dmg: 80, // one-shots anyone who has taken a scratch; near-lethal even fresh
  hitRadius: 1.3,
  maxSecs: 1.5,
  missStunSecs: 1.3,
  cdSecs: 6,
};

/**
 * Warrior Harpoon: hook a player and reel them in while they fight the line.
 * Pull beats a flat-out runner (drag × run < pull), and lateral fighting
 * builds angular momentum that whips the catch around as the line shortens.
 */
export const HARPOON = {
  range: 24,
  rayWidth: 1.4,
  pullSpeed: 6.5,
  /** hooked targets move at this fraction of their speed */
  drag: 0.45,
  /** rad/s cap so the whip stays violent but sane */
  omegaCap: 5,
  durSecs: 4.5,
  breakDist: 2.4,
  cdSecs: 8,
};

/** Warrior War Cry per Nox: a thunderous AOE yell — stuns and cancels channels. */
export const WARCRY = {
  radius: 9,
  stunSecs: 1.2,
  cdSecs: 10,
};

export const POTION = {
  heal: 35,
  mana: 40,
  cap: 5,
};
export const MAX_MANA = 100;

/** GroundBreaker (rare tome): leap, smash a hole, tunnel to a random spot. */
export const GROUNDBREAKER = {
  leapSecs: 0.6,
  tunnelSecs: 1.4,
  smashRadius: 5,
  smashStunSecs: 0.8,
  cdSecs: 40,
};

export const DEFAULT_ABILITIES: Record<ClassId, AbilityId[]> = {
  warrior: ['charge', 'harpoon', 'warcry'],
  spy: ['cloak', 'pickpocket', 'smoke'],
};

/** The Phantom Thief kit — profit without fighting, escape without winning.
 *  Spy abilities burn mana (warriors run on fatigue alone, per Nox); blue
 *  potions are spy fuel. Mana trickles back at MANA_REGEN_PER_SEC. */
export const MANA_REGEN_PER_SEC = 1.2;
export const CLOAK = {
  durSecs: 6,
  cdSecs: 12,
  mana: 25,
};
export const PICKPOCKET = {
  range: 2.2,
  channelSecs: 1.2,
  breakDist: 3,
  noticeDelaySecs: 2.5,
  cdSecs: 14,
  mana: 20,
};
export const SMOKE = {
  radius: 5,
  durSecs: 4,
  cdSecs: 16,
  mana: 30,
};
export const VANISH = {
  cloakSecs: 10,
  decoySecs: 6,
  cdSecs: 45,
  mana: 50,
};
export const ABILITY_MANA: Record<string, number> = {
  cloak: CLOAK.mana,
  pickpocket: PICKPOCKET.mana,
  smoke: SMOKE.mana,
  vanish: VANISH.mana,
};
/** Spy class passive: daggers in the back hurt; from stealth they maim. */
export const BACKSTAB = {
  /** attacker counts as "behind" when within this angle of the victim's rear */
  rearHalfAngle: 1.1,
  mult: 2.0,
  cloakMult: 2.5,
};

/** Which class can read which tome. */
export const BOOK_CLASS: Record<string, ClassId> = {
  groundbreaker: 'warrior',
  vanish: 'spy',
};

export const PLAYER_RADIUS = 0.6;

/** Manifest shares per docs/02 §3. */
export const MANIFEST = {
  crownShare: 0.3,
  artifactShare: 0.075,
  artifactCount: 4,
  pityPerGladeOfBuyIn: 0.1,
  scatteredCount: 18,
  minItemValue: 0.05,
} as const;

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
