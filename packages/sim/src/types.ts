import type { Pt, Rect } from './map';
import type { SeedStream } from './rng';

export type Phase = 'reveal' | 'scour' | 'finalFive' | 'grace' | 'ended';
export type ClassId = 'spy' | 'warrior';
export type Band = 'trinket' | 'relic' | 'artifact' | 'crown';
export type LootKind = 'ground' | 'chest';
export type ChannelKind = 'pickup' | 'chest' | 'gate' | 'pickpocket';
export type WeaponKind =
  | 'dagger'
  | 'sword'
  | 'greatsword'
  | 'hammer'
  | 'greatsword_fire'
  | 'greatsword_ice'
  | 'greatsword_storm'
  | 'greatsword_venom'
  | 'dagger_venom';

export type ArmorKind = 'boots_speed' | 'robe_shadows';

export interface GroundArmor {
  id: string;
  kind: ArmorKind;
  x: number;
  y: number;
}
export type PackKind = 'satchel' | 'pack' | 'rucksack';
export type AbilityId =
  | 'swing'
  | 'charge'
  | 'harpoon'
  | 'warcry'
  | 'groundbreaker'
  | 'cloak'
  | 'pickpocket'
  | 'smoke'
  | 'vanish';

export interface SmokeCloud {
  id: string;
  x: number;
  y: number;
  untilTick: number;
}

export interface Decoy {
  id: string;
  name: string;
  crest: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  facing: number;
  untilTick: number;
}
export type PotionKind = 'heal' | 'mana';

export interface GroundPotion {
  id: string;
  kind: PotionKind;
  x: number;
  y: number;
}

export interface GroundBook {
  id: string;
  ability: AbilityId;
  x: number;
  y: number;
}

export interface GroundWeapon {
  id: string;
  kind: WeaponKind;
  x: number;
  y: number;
}

export interface GroundPack {
  id: string;
  kind: PackKind;
  x: number;
  y: number;
}

export interface MatchConfig {
  matchId: string;
  buyIn: number;
  revealSecs: number;
  scourSecs: number;
  finalSecs: number;
}

export interface PlayerSpec {
  id: string;
  name: string;
  classId: ClassId;
  isBot: boolean;
}

export interface LootItem {
  id: string;
  value: number;
  band: Band;
  /** grid position inside the carrier's backpack (set on pickup) */
  gx?: number;
  gy?: number;
}

export interface GroundLoot extends LootItem {
  x: number;
  y: number;
  kind: LootKind;
}

export interface Channel {
  kind: ChannelKind;
  targetId: string;
  startTick: number;
  endTick: number;
}

export interface SimPlayer {
  id: string;
  name: string;
  crest: number;
  classId: ClassId;
  isBot: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  extracted: boolean;
  /** radians, 0 = +x; updated by movement, attacking, and channeling */
  facing: number;
  /** total attack swings thrown — clients diff this to animate/sound swings */
  swings: number;
  weapon: WeaponKind;
  banked: number;
  kills: number;
  items: LootItem[];
  moveTarget: Pt | null;
  /** Nox-style steering: unit direction held by the player, no pathing */
  moveDir: Pt | null;
  /** 0..1 speed scale (always 1 for humans; reserved for slows) */
  moveFrac: number;
  /** buffered melee swing direction, executed in step() when off cooldown */
  swingDir: Pt | null;
  swingQueuedTick: number;
  pack: PackKind;
  /** Charge ability: buffered intent, then the locked-trajectory dash */
  chargeDir: Pt | null;
  charge: { dx: number; dy: number; ticksLeft: number } | null;
  chargeCdUntil: number;
  /** Harpoon ability: buffered cast, then the attached hook with whip physics */
  harpoonDir: Pt | null;
  hook: { targetId: string; untilTick: number; omega: number; lastTheta: number } | null;
  /** id of the warrior whose line is on me (movement drag) */
  hookedBy: string | null;
  harpoonCdUntil: number;
  /** War Cry: buffered AOE shout */
  warcryQueued: boolean;
  warcryCdUntil: number;
  stunUntil: number;
  hpPots: number;
  mpPots: number;
  mana: number;
  knownAbilities: AbilityId[];
  /** GroundBreaker: buffered cast, then leap → tunnel → emerge at dest */
  gbQueued: boolean;
  gb: { phase: 'leap' | 'tunnel'; ticksLeft: number; dest: Pt } | null;
  gbCdUntil: number;
  /** Spy kit: stealth window + cooldowns */
  cloakUntil: number;
  cloakCdUntil: number;
  pickpocketCdUntil: number;
  smokeCdUntil: number;
  vanishCdUntil: number;
  /** armor v1 (spy loot) */
  boots: ArmorKind | '';
  robe: ArmorKind | '';
  /** crippling poison */
  slowUntil: number;
  poisonUntil: number;
  poisonBy: string | null;
  /** death + respawn */
  deaths: number;
  maxMana: number;
  respawnAtTick: number;
  attackTarget: string | null;
  channel: Channel | null;
  lastCombatTick: number;
  nextSwingTick: number;
  /** bot scratch state */
  botGoal: string | null;
  botPrev: Pt | null;
  botStuck: number;
}

export interface SimGate {
  id: number;
  x: number;
  y: number;
  lit: boolean;
}

export interface Standing {
  id: string;
  name: string;
  crest: number;
  isBot: boolean;
  banked: number;
  kills: number;
  alive: boolean;
  extracted: boolean;
}

export interface MatchResults {
  multiplier: number;
  pool: number;
  standings: Standing[];
  /** pool value never extracted → jackpot reserve per docs/02 §4 */
  residue: number;
  angelGranted: boolean;
  angelSecs: number;
}

export type SimEvent =
  | { t: 'phase'; phase: Phase }
  | { t: 'gatesLit'; ids: number[] }
  | { t: 'twoMin' }
  | { t: 'angel'; granted: boolean; secs: number }
  | { t: 'kill'; killerId: string | null; victimId: string; via: string }
  | { t: 'respawn'; id: string }
  | { t: 'extracted'; id: string; value: number }
  | { t: 'treasure'; band: Band; by: string }
  | { t: 'charge'; id: string }
  | { t: 'chargeHit'; id: string; targetId: string | null } // null target = wall/expired, stunned
  | { t: 'harpoon'; id: string; targetId: string | null }
  | { t: 'warcry'; id: string; stunned: string[] }
  | { t: 'learned'; id: string; ability: AbilityId }
  | { t: 'groundbreaker'; id: string; fromX: number; fromY: number; toX: number; toY: number }
  | { t: 'secret'; x: number; y: number; open: boolean }
  | { t: 'wallbreak'; x: number; y: number }
  | { t: 'cloak'; id: string; x: number; y: number }
  | { t: 'smoke'; id: string; x: number; y: number }
  | { t: 'vanish'; id: string; x: number; y: number }
  | { t: 'pickpocket'; by: string; victimId: string; value: number }
  | { t: 'ended'; results: MatchResults };

export interface SimState {
  cfg: MatchConfig;
  tick: number;
  phase: Phase;
  phaseEndTick: number;
  multiplier: number;
  pool: number;
  players: Map<string, SimPlayer>;
  loot: Map<string, GroundLoot>;
  weapons: Map<string, GroundWeapon>;
  packs: Map<string, GroundPack>;
  potions: Map<string, GroundPotion>;
  books: Map<string, GroundBook>;
  smokes: Map<string, SmokeCloud>;
  decoys: Map<string, Decoy>;
  armors: Map<string, GroundArmor>;
  respawnStream: SeedStream;
  /** Nox walls: secrets slide open near players; cracked walls take damage */
  secrets: Map<string, { rect: Rect; openUntilTick: number }>;
  cracked: Map<string, { rect: Rect; hp: number }>;
  /** events scheduled for a future tick (e.g. delayed theft notifications) */
  delayedEvents: Array<{ atTick: number; ev: SimEvent }>;
  /** deterministic destinations for GroundBreaker tunnels */
  gbStream: SeedStream;
  /** events raised by intents between ticks, drained by the next step() */
  pendingEvents: SimEvent[];
  gates: SimGate[];
  /** hidden until their reveal moments — never mirrored to clients early */
  hiddenLitGateIds: number[];
  hiddenGraceSecs: number;
  twoMinFired: boolean;
  angelFired: boolean;
  results: MatchResults | null;
}
