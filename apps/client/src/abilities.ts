/**
 * Ability bar bindings: which ability sits on which key (A S D F G).
 * The spellbook drags abilities onto slots; an ability can occupy exactly
 * one slot — assigning it again moves it. Layout persists per class.
 */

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

export const SLOT_KEYS = ['A', 'S', 'D', 'F', 'G'] as const;

/** Mana costs (spy abilities only — warriors run on fatigue). Mirrors @sne/sim ABILITY_MANA. */
export const ABILITY_MANA: Record<string, number> = {
  cloak: 25,
  pickpocket: 20,
  smoke: 30,
  vanish: 50,
};

export const ABILITY_INFO: Record<AbilityId, { icon: string; name: string; desc: string }> = {
  swing: { icon: '⚔', name: 'Swing', desc: 'Strike with your equipped weapon toward the cursor.' },
  charge: { icon: '⚡', name: 'Charge', desc: 'A devastating locked-trajectory rush. Miss and you eat dirt.' },
  harpoon: { icon: '🪝', name: 'Harpoon', desc: 'Hook a player and reel them in while they fight the line.' },
  warcry: { icon: '📢', name: 'War Cry', desc: 'A thunderous yell that stuns everyone near and cancels their channeling.' },
  groundbreaker: { icon: '🕳', name: 'GroundBreaker', desc: 'Leap, smash a hole, and tunnel to a random place in the Vale.' },
  cloak: { icon: '🌑', name: 'Shadow Cloak', desc: 'Vanish from sight. Acting, taking a hit, or a War Cry reveals you. 25 mana.' },
  pickpocket: { icon: '🤏', name: 'Pickpocket', desc: 'Reach into a nearby bag and lift something. They notice — later. 20 mana.' },
  smoke: { icon: '💨', name: 'Smoke Bomb', desc: 'A blinding cloud: harpoon lines snap, locks drop, names vanish. 30 mana.' },
  vanish: { icon: '👻', name: 'Vanish', desc: 'A long cloak — while a phantom of you runs on without you. 50 mana.' },
};

const DEFAULTS: Record<string, (AbilityId | null)[]> = {
  warrior: ['charge', 'harpoon', 'warcry', null, null],
  spy: ['cloak', 'pickpocket', 'smoke', null, null],
};

let classId = 'warrior';
let slots: (AbilityId | null)[] = [...DEFAULTS.warrior];
const listeners: Array<() => void> = [];

function storageKey(): string {
  return `sne-binds2-${classId}`; // v2: spy gained her real kit
}

export function initBindings(cls: string): void {
  classId = cls;
  slots = [...(DEFAULTS[cls] ?? DEFAULTS.warrior)];
  try {
    const raw = localStorage.getItem(storageKey());
    if (raw) {
      const saved = JSON.parse(raw) as (AbilityId | null)[];
      if (Array.isArray(saved) && saved.length === 5) slots = saved;
    }
  } catch {
    /* corrupted storage: keep defaults */
  }
  notify();
}

export function getBindings(): readonly (AbilityId | null)[] {
  return slots;
}

/** Place an ability on a slot; it leaves any slot it previously occupied. */
export function assignBinding(slotIdx: number, ability: AbilityId): void {
  if (slotIdx < 0 || slotIdx > 4) return;
  const from = slots.indexOf(ability);
  if (from !== -1) slots[from] = null;
  slots[slotIdx] = ability;
  localStorage.setItem(storageKey(), JSON.stringify(slots));
  notify();
}

export function onBindingsChange(cb: () => void): void {
  listeners.push(cb);
}

function notify(): void {
  for (const cb of listeners) cb();
}
