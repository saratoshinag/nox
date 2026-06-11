import { Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { worldText } from './art';
import { type Rig } from './rig';

/**
 * Pre-rendered sprite rigs (the Nox way): Blender renders each character from
 * a fixed 3/4 overhead camera into 8-direction frames per animation — one body
 * bank per held weapon, so swings carry the real blade. A white "team" layer
 * of the same frames is tinted with the crest color.
 */

const ANIMS: Record<string, number> = { idle: 6, run: 8, swing: 6 };
const DIRS = 8;
const FRAME_PX = 128;
const METERS_PER_FRAME = 2.8; // camera ortho_scale — world meters spanned by a frame
const VISUAL_BOOST = 1.3; // Nox presence
const RUN_RAD_PER_METER = 1.4; // full cycle (2π) ≈ 4.5m of ground — long lope, no happy feet
const SWING_DUR: Record<string, number> = { dagger: 0.18, sword: 0.22, greatsword: 0.5, hammer: 0.65 };
const swingDurFor = (w: string) => SWING_DUR[w] ?? (w.startsWith('greatsword') ? 0.5 : 0.3);

interface CharConfig {
  banks: string[];
  fallbackBank: (weapon: string) => string;
}

const CHARS: Record<string, CharConfig> = {
  warrior: {
    banks: ['sword', 'greatsword', 'hammer', 'greatsword_fire', 'greatsword_ice', 'greatsword_storm', 'greatsword_venom'],
    fallbackBank: (w) => (w.startsWith('greatsword') ? 'greatsword' : 'sword'),
  },
  spy: {
    banks: ['dagger', 'sword', 'greatsword', 'hammer'],
    fallbackBank: (w) => (w.startsWith('greatsword') ? 'greatsword' : w === 'hammer' ? 'hammer' : w === 'sword' ? 'sword' : 'dagger'),
  },
};

interface CharData {
  tex: Record<string, Record<string, Texture[][]>>; // bank → anim → [dir][frame]
  team: Record<string, Texture[][]>;
  loaded: boolean;
}
const DATA: Record<string, CharData> = {};

export function spritesReady(char: string): boolean {
  return !!DATA[char]?.loaded;
}

export async function loadCharacterSprites(char: string): Promise<boolean> {
  const cfg = CHARS[char];
  if (!cfg) return false;
  try {
    const urls: string[] = [];
    for (const [anim, count] of Object.entries(ANIMS)) {
      for (let d = 0; d < DIRS; d++) {
        for (let f = 0; f < count; f++) {
          urls.push(`/chars/${char}/team_${anim}_${d}_${f}.png`);
          for (const b of cfg.banks) urls.push(`/chars/${char}/${b}_${anim}_${d}_${f}.png`);
        }
      }
    }
    const all = await Assets.load(urls);
    const data: CharData = { tex: {}, team: {}, loaded: false };
    for (const [anim, count] of Object.entries(ANIMS)) {
      data.team[anim] = [];
      for (const b of cfg.banks) {
        data.tex[b] ??= {};
        data.tex[b][anim] = [];
      }
      for (let d = 0; d < DIRS; d++) {
        data.team[anim][d] = [];
        for (const b of cfg.banks) data.tex[b][anim][d] = [];
        for (let f = 0; f < count; f++) {
          data.team[anim][d][f] = all[`/chars/${char}/team_${anim}_${d}_${f}.png`];
          for (const b of cfg.banks) data.tex[b][anim][d][f] = all[`/chars/${char}/${b}_${anim}_${d}_${f}.png`];
        }
      }
    }
    data.loaded = true;
    DATA[char] = data;
  } catch (err) {
    console.warn(`[spriterig] ${char} sheets unavailable — falling back to vector rig`, err);
  }
  return spritesReady(char);
}

/** Calibrated against run_2_2 (unambiguous stride): dir 0 = south/front, dir 2 = EAST. */
function dirIndex(facing: number): number {
  return ((Math.round((Math.PI / 2 - facing) / (Math.PI / 4)) % DIRS) + DIRS) % DIRS;
}

export function createSpriteRig(char: string, crestColor: number, isMe: boolean, name: string): Rig {
  const cfg = CHARS[char];
  const data = DATA[char];
  const defaultBank = cfg.banks[0];

  const root = new Container();

  const shadow = new Graphics();
  shadow.ellipse(0, 0.12, 1.0, 0.55).fill({ color: 0x05070b, alpha: 0.45 });

  const aura = new Graphics(); // unused (no indicators) but part of the Rig contract

  const scale = (METERS_PER_FRAME * VISUAL_BOOST) / FRAME_PX;
  const body = new Sprite(data.tex[defaultBank].idle[0][0]);
  body.anchor.set(0.5, 0.62);
  body.scale.set(scale);
  const team = new Sprite(data.team.idle[0][0]);
  team.anchor.set(0.5, 0.62);
  team.scale.set(scale);
  team.tint = crestColor;

  const stun = new Graphics();
  stun.visible = false;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    stun.circle(Math.cos(a) * 0.9, Math.sin(a) * 0.35, 0.13).fill(0xfff2a0);
  }
  stun.position.set(0, -1.8);

  const hpBar = new Graphics(); // kept for the Rig contract; health lives in the HUD vials
  const label = worldText(name, 0.65, isMe ? 0xffffff : 0xd9d2c0, 0.85, true);
  label.position.set(0, -2.15);

  root.addChild(shadow, body, team, stun, hpBar, label);

  const state = {
    phase: 0,
    swingT: 0,
    swingDur: 0.3,
    lastSwings: -1,
    facing: 0,
    init: false,
    weaponKind: defaultBank,
    idleT: Math.random() * 3,
  };

  const rig: Rig = {
    root,
    aura,
    hpBar,
    label,
    tx: 0,
    ty: 0,
    update(p, dt, now) {
      rig.tx = p.x;
      rig.ty = p.y;
      const k = 1 - Math.exp(-dt * 11);
      let px = root.position.x, py = root.position.y;
      if (Math.hypot(rig.tx - px, rig.ty - py) > 30) {
        root.position.set(rig.tx, rig.ty); // teleport (respawn/tunnel): snap, don't slide
        px = rig.tx;
        py = rig.ty;
      }
      root.position.set(px + (rig.tx - px) * k, py + (rig.ty - py) * k);
      const moved = Math.hypot(root.position.x - px, root.position.y - py);
      const speed = dt > 0 ? moved / dt : 0;
      const moving = speed > 0.6;

      const target = p.facing;
      if (!state.init) {
        state.facing = target;
        state.init = true;
        state.lastSwings = p.swings;
      }
      let diff = target - state.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.facing += diff * (1 - Math.exp(-dt * 16));
      const dir = dirIndex(state.facing);

      if (p.weapon && p.weapon !== state.weaponKind) state.weaponKind = p.weapon;
      const wb = data.tex[state.weaponKind] ? state.weaponKind : cfg.fallbackBank(state.weaponKind);

      if (p.swings !== state.lastSwings) {
        state.lastSwings = p.swings;
        state.swingDur = swingDurFor(state.weaponKind);
        state.swingT = state.swingDur;
      }

      let stepped = false;
      let anim = 'idle';
      let frame = 0;
      if (state.swingT > 0) {
        state.swingT = Math.max(0, state.swingT - dt);
        anim = 'swing';
        const t = 1 - state.swingT / state.swingDur;
        frame = Math.min(ANIMS.swing - 1, Math.floor(t * ANIMS.swing));
      } else if (moving) {
        anim = 'run';
        const prev = Math.floor((state.phase / Math.PI) % 2);
        state.phase += moved * RUN_RAD_PER_METER;
        stepped = Math.floor((state.phase / Math.PI) % 2) !== prev;
        frame = Math.floor(((state.phase / (Math.PI * 2)) % 1) * ANIMS.run) % ANIMS.run;
      } else {
        state.idleT += dt;
        frame = Math.floor((state.idleT * 5) % ANIMS.idle);
      }
      body.texture = data.tex[wb][anim][dir][frame];
      team.texture = data.team[anim][dir][frame];

      stun.visible = !!p.stunned;
      if (p.stunned) stun.rotation = now * 5;

      return { stepped, speed };
    },
  };
  return rig;
}
