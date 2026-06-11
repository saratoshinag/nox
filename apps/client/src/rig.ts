import { Container, Graphics, Text } from 'pixi.js';
import { worldText } from './art';

const STRIDE_RAD_PER_METER = 1.5; // long strides matching the sprite lope — no happy feet
const SKIN = 0xc8a47e;
const SKIN_SHADE = 0xa3825f;

/** Per-weapon swing feel: hammer winds up then slams; swords sweep. */
const SWING_CFG: Record<string, { dur: number; back: number; through: number; windup: number }> = {
  dagger: { dur: 0.13, back: -0.9, through: 1.1, windup: 0 },
  sword: { dur: 0.18, back: -1.3, through: 1.7, windup: 0 },
  greatsword: { dur: 0.3, back: -2.1, through: 2.1, windup: 0.2 },
  hammer: { dur: 0.6, back: -2.5, through: 1.7, windup: 0.55 },
};

export interface Rig {
  root: Container;
  aura: Graphics;
  hpBar: Graphics;
  label: Text;
  tx: number;
  ty: number;
  update: (p: PlayerLike, dt: number, now: number) => { stepped: boolean; speed: number };
}

interface PlayerLike {
  x: number;
  y: number;
  facing: number;
  swings: number;
  weapon: string;
  channelKind: string;
  stunned?: boolean;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const dark = (c: number, f: number) => {
  const r = Math.round(((c >> 16) & 0xff) * f);
  const g = Math.round(((c >> 8) & 0xff) * f);
  const b = Math.round((c & 0xff) * f);
  return (r << 16) | (g << 8) | b;
};

export const ENCHANT_COLORS: Record<string, number> = {
  greatsword_fire: 0xff6a1a,
  greatsword_ice: 0x6ad1ff,
  greatsword_storm: 0xffe85c,
  greatsword_venom: 0x57e85c,
};

/** Blade/haft art per weapon kind, drawn pointing forward (-y). */
export function drawWeapon(blade: Graphics, kind: string): void {
  blade.clear();
  if (ENCHANT_COLORS[kind]) {
    const c = ENCHANT_COLORS[kind];
    blade.circle(0, -0.85, 1.1).fill({ color: c, alpha: 0.18 }); // elemental haze
    blade.rect(-0.08, -1.7, 0.16, 1.5).fill(c).stroke({ width: 0.05, color: 0xffffff, alpha: 0.6 });
    blade.moveTo(-0.08, -1.7).lineTo(0, -1.95).lineTo(0.08, -1.7).closePath().fill(c);
    blade.rect(-0.28, -0.22, 0.56, 0.11).fill(0x8a6f3a);
    blade.rect(-0.05, -0.11, 0.1, 0.36).fill(0x4a3320);
    blade.circle(0, 0.29, 0.075).fill(0x8a6f3a);
    return;
  }
  switch (kind) {
    case 'dagger':
      blade.rect(-0.035, -0.52, 0.07, 0.42).fill(0xb9c2cf).stroke({ width: 0.025, color: 0x646c7a });
      blade.moveTo(-0.035, -0.52).lineTo(0, -0.64).lineTo(0.035, -0.52).closePath().fill(0xd7dee8);
      blade.rect(-0.09, -0.12, 0.18, 0.06).fill(0x5a4a2e);
      blade.rect(-0.03, -0.06, 0.06, 0.14).fill(0x33271a);
      break;
    case 'greatsword':
      blade.rect(-0.07, -1.55, 0.14, 1.38).fill(0xcdd6e2).stroke({ width: 0.035, color: 0x6b7383 });
      blade.moveTo(-0.07, -1.55).lineTo(0, -1.78).lineTo(0.07, -1.55).closePath().fill(0xe2e8f0);
      blade.rect(-0.02, -1.5, 0.04, 1.3).fill(0x8d97a8);
      blade.rect(-0.26, -0.2, 0.52, 0.1).fill(0x8a6f3a);
      blade.rect(-0.045, -0.1, 0.09, 0.34).fill(0x4a3320);
      blade.circle(0, 0.27, 0.07).fill(0x8a6f3a);
      break;
    case 'hammer':
      blade.rect(-0.05, -1.18, 0.1, 1.22).fill(0x5a4226).stroke({ width: 0.03, color: 0x2e2010 });
      blade.roundRect(-0.3, -1.5, 0.6, 0.42, 0.06).fill(0x707a8a).stroke({ width: 0.045, color: 0x2f3540 });
      blade.rect(-0.3, -1.4, 0.6, 0.08).fill(0x9aa4b5);
      blade.rect(-0.08, -0.2, 0.16, 0.1).fill(0x2e2010);
      break;
    default: // sword
      blade.rect(-0.045, -1.0, 0.09, 0.88).fill(0xc2cbd8).stroke({ width: 0.03, color: 0x6b7383 });
      blade.moveTo(-0.045, -1.0).lineTo(0, -1.16).lineTo(0.045, -1.0).closePath().fill(0xd7dee8);
      blade.rect(-0.16, -0.16, 0.32, 0.08).fill(0x8a6f3a);
      blade.rect(-0.035, -0.08, 0.07, 0.2).fill(0x4a3320);
  }
}

/**
 * Overhead Nox-proportioned figure. Warriors spawn bare-chested in pants and
 * shoes; spies in a hooded robe. Arms pump opposite the legs at a run, the
 * gimbal rotates to facing, and the walk cycle is driven by distance covered.
 */
export function createRig(crestColor: number, classId: string, isMe: boolean, name: string): Rig {
  const root = new Container();

  const shadow = new Graphics();
  shadow.ellipse(0, 0.12, 0.95, 0.55).fill({ color: 0x05070b, alpha: 0.45 });

  const aura = new Graphics();
  const gimbal = new Container();
  const warrior = classId === 'warrior';

  // ---- feet / shoes ----
  const shoeColor = warrior ? 0x4a3320 : 0x241c14;
  const footL = new Graphics();
  footL.ellipse(0, 0, 0.22, 0.34).fill(shoeColor).stroke({ width: 0.05, color: dark(shoeColor, 0.5) });
  const footR = new Graphics();
  footR.ellipse(0, 0, 0.22, 0.34).fill(shoeColor).stroke({ width: 0.05, color: dark(shoeColor, 0.5) });
  footL.position.set(-0.32, 0.3);
  footR.position.set(0.32, 0.3);

  const trunk = new Container();

  if (warrior) {
    // pants at the hips (crest-colored), bare torso above
    const pants = new Graphics();
    pants.ellipse(0, 0.34, 0.48, 0.4).fill(dark(crestColor, 0.55)).stroke({ width: 0.05, color: dark(crestColor, 0.3) });
    pants.moveTo(-0.45, 0.34).quadraticCurveTo(0, 0.5, 0.45, 0.34).stroke({ width: 0.06, color: 0x3a2c16 }); // belt
    const torso = new Graphics();
    torso.ellipse(0, -0.04, 0.52, 0.56).fill(SKIN).stroke({ width: 0.06, color: SKIN_SHADE });
    torso.moveTo(0, -0.5).lineTo(0, 0.18).stroke({ width: 0.045, color: SKIN_SHADE }); // spine/chest line
    torso.moveTo(-0.3, -0.18).quadraticCurveTo(0, -0.04, 0.3, -0.18).stroke({ width: 0.045, color: SKIN_SHADE }); // pecs
    trunk.addChild(pants, torso);
  } else {
    // hooded robe, crest-tinted
    const robe = new Graphics();
    robe
      .moveTo(-0.55, -0.12)
      .quadraticCurveTo(-0.66, 0.55, 0, 1.0)
      .quadraticCurveTo(0.66, 0.55, 0.55, -0.12)
      .quadraticCurveTo(0, -0.5, -0.55, -0.12)
      .closePath()
      .fill(dark(crestColor, 0.5))
      .stroke({ width: 0.05, color: dark(crestColor, 0.28) });
    robe.moveTo(0, -0.3).lineTo(0, 0.85).stroke({ width: 0.04, color: dark(crestColor, 0.3) }); // seam
    const chest = new Graphics();
    chest.ellipse(0, -0.04, 0.48, 0.52).fill(dark(crestColor, 0.62)).stroke({ width: 0.05, color: dark(crestColor, 0.34) });
    trunk.addChild(robe, chest);
  }

  // ---- arms (pump opposite the legs at a run) ----
  const armColor = warrior ? SKIN : dark(crestColor, 0.58);
  const armL = new Graphics();
  armL.ellipse(0, 0, 0.18, 0.26).fill(armColor).stroke({ width: 0.045, color: warrior ? SKIN_SHADE : dark(crestColor, 0.3) });
  armL.position.set(-0.6, 0.0);
  const armR = new Graphics();
  armR.ellipse(0, 0, 0.18, 0.26).fill(armColor).stroke({ width: 0.045, color: warrior ? SKIN_SHADE : dark(crestColor, 0.3) });
  armR.position.set(0.6, 0.0);

  // ---- head ----
  const head = new Graphics();
  if (warrior) {
    head.circle(0, -0.4, 0.3).fill(SKIN).stroke({ width: 0.045, color: SKIN_SHADE });
    head.ellipse(0, -0.52, 0.26, 0.16).fill(0x3a2a18); // hair from above
    head.ellipse(0, -0.3, 0.1, 0.05).fill(SKIN_SHADE); // nose hint, forward
  } else {
    head.circle(0, -0.38, 0.33).fill(dark(crestColor, 0.45)); // hood
    head.ellipse(0, -0.46, 0.16, 0.12).fill(0x14110e); // shadowed face
    head.ellipse(0, -0.48, 0.12, 0.07).fill(SKIN_SHADE); // glimpse of a face
    head.circle(0, -0.2, 0.1).fill(dark(crestColor, 0.32)); // hood point
  }

  // ---- weapon, held in the right hand ----
  const weapon = new Container();
  const blade = new Graphics();
  drawWeapon(blade, warrior ? 'sword' : 'dagger');
  weapon.addChild(blade);
  weapon.position.set(0.62, 0.02);
  const hand = new Graphics();
  hand.circle(0, 0, 0.11).fill(SKIN);
  weapon.addChild(hand);
  const WEAPON_REST = 0.4;
  weapon.rotation = WEAPON_REST;

  trunk.addChild(armL, weapon, armR, head);
  gimbal.addChild(footL, footR, trunk);
  // Nox presence: the hero is a figure on the field, not a token
  gimbal.scale.set(1.7);
  shadow.scale.set(1.7);

  // ---- stun stars ----
  const stun = new Graphics();
  stun.visible = false;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    stun.circle(Math.cos(a) * 0.9, Math.sin(a) * 0.35, 0.13).fill(0xfff2a0);
  }
  stun.position.set(0, -1.6);

  const hpBar = new Graphics(); // kept for the Rig contract; health lives in the HUD vials
  const label = worldText(name, 0.65, isMe ? 0xffffff : 0xd9d2c0, 0.85, true);
  label.position.set(0, -2.3);

  root.addChild(shadow, aura, gimbal, stun, hpBar, label);

  const state = {
    phase: 0,
    footAmp: 0,
    swingT: 0,
    lastSwings: -1,
    facing: 0,
    init: false,
    weaponKind: warrior ? 'sword' : 'dagger',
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

      // walk cycle from distance covered
      const prevPlant = Math.floor(state.phase / Math.PI);
      state.phase += moved * STRIDE_RAD_PER_METER;
      const stepped = moving && Math.floor(state.phase / Math.PI) !== prevPlant;

      state.footAmp += ((moving ? 1 : 0) - state.footAmp) * (1 - Math.exp(-dt * 9));
      const s = Math.sin(state.phase) * 0.46 * state.footAmp;
      footL.position.set(-0.32, 0.3 - s);
      footR.position.set(0.32, 0.3 + s);
      // arms pump opposite the legs
      armL.position.set(-0.6, 0.0 + s * 0.6);
      armR.position.set(0.6, 0.0 - s * 0.6);

      trunk.position.y = -Math.abs(Math.sin(state.phase)) * 0.09 * state.footAmp;
      trunk.rotation = Math.sin(state.phase) * 0.05 * state.footAmp;
      const breath = 1 + (1 - state.footAmp) * 0.018 * Math.sin(now * 2.2);
      trunk.scale.set(breath);

      // facing (server-authoritative, shortest-arc smoothing)
      const target = p.facing + Math.PI / 2;
      if (!state.init) {
        state.facing = target;
        state.init = true;
        state.lastSwings = p.swings;
      }
      state.facing += wrapAngle(target - state.facing) * (1 - Math.exp(-dt * 16)); // Nox turns are near-instant
      gimbal.rotation = state.facing;

      // stun
      stun.visible = !!p.stunned;
      if (p.stunned) stun.rotation = now * 5;

      // weapon swaps
      if (p.weapon && p.weapon !== state.weaponKind) {
        state.weaponKind = p.weapon;
        drawWeapon(blade, p.weapon);
        weapon.addChildAt(blade, 0);
      }

      // attack swing, shaped per weapon
      const cfg = SWING_CFG[state.weaponKind] ?? SWING_CFG.sword;
      if (p.swings !== state.lastSwings) {
        state.lastSwings = p.swings;
        state.swingT = cfg.dur;
      }
      if (state.swingT > 0) {
        state.swingT = Math.max(0, state.swingT - dt);
        const t = 1 - state.swingT / cfg.dur;
        if (cfg.windup > 0 && t < cfg.windup) {
          const u = t / cfg.windup;
          weapon.rotation = WEAPON_REST + (1 - (1 - u) * (1 - u)) * (cfg.back - WEAPON_REST);
        } else {
          const u = cfg.windup > 0 ? (t - cfg.windup) / (1 - cfg.windup) : t;
          weapon.rotation = cfg.back + u * u * (cfg.through - cfg.back);
          trunk.position.y -= Math.sin(u * Math.PI) * (cfg.windup > 0 ? 0.22 : 0.14);
        }
      } else if (p.channelKind) {
        weapon.rotation += (WEAPON_REST + 1.1 - weapon.rotation) * (1 - Math.exp(-dt * 8));
      } else {
        weapon.rotation += (WEAPON_REST - weapon.rotation) * (1 - Math.exp(-dt * 8));
      }

      return { stepped, speed };
    },
  };
  return rig;
}
