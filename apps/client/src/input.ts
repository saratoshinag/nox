import { dist } from '@sne/sim';
import { ABILITY_MANA, getBindings, type AbilityId } from './abilities';
import { audio } from './audio';
import type { Net } from './net';
import type { Renderer } from './render';

const STEER_MS = 80; // direction restream rate while the button is held
const DEADZONE_M = 1.0; // cursor on top of the character = stand still

export function bindInput(net: Net, renderer: Renderer): void {
  const canvas = renderer.app.canvas as HTMLCanvasElement;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    renderer.setZoom(renderer.world.scale.x * (e.deltaY > 0 ? 0.9 : 1.1));
  }, { passive: false });

  const me = () => net.state()?.players?.get?.(net.sessionId);
  const canAct = (): boolean => {
    const p = me();
    return !!p && p.alive && !p.extracted;
  };

  const cursorDir = (): { dx: number; dy: number } | null => {
    const p = me();
    if (!p) return null;
    const w = renderer.toWorld(renderer.cursor.x, renderer.cursor.y);
    const dx = w.x - p.x;
    const dy = w.y - p.y;
    return Math.hypot(dx, dy) < 0.05 ? null : { dx, dy };
  };

  function swingAtCursor(): void {
    const d = cursorDir();
    if (d) net.sendSwing(d.dx, d.dy);
  }

  // Nox movement: hold the right button and the character runs full speed
  // straight toward the cursor — no pathfinding; release stops instantly.
  let steerTimer: ReturnType<typeof setInterval> | null = null;
  let wasSteering = false;

  function steerTick(): void {
    if (!canAct()) {
      stopSteering();
      return;
    }
    const p = me();
    const w = renderer.toWorld(renderer.cursor.x, renderer.cursor.y);
    const dx = w.x - p.x;
    const dy = w.y - p.y;
    if (Math.hypot(dx, dy) < DEADZONE_M) {
      if (wasSteering) {
        net.sendStop();
        wasSteering = false;
      }
      return;
    }
    net.sendSteer(dx, dy);
    wasSteering = true;
  }

  function startSteering(): void {
    if (steerTimer) return;
    steerTick();
    steerTimer = setInterval(steerTick, STEER_MS);
  }

  function stopSteering(): void {
    if (steerTimer) {
      clearInterval(steerTimer);
      steerTimer = null;
    }
    if (wasSteering) {
      net.sendStop();
      wasSteering = false;
    }
  }

  function castAbility(id: AbilityId): void {
    if (!canAct()) return;
    const cost = ABILITY_MANA[id];
    if (cost && (me()?.mana ?? 0) < cost) {
      audio.deny(); // dry well — drink something blue
      document.dispatchEvent(new CustomEvent('sne:nomana'));
      return;
    }
    const d = cursorDir();
    switch (id) {
      case 'swing':
        swingAtCursor();
        break;
      case 'charge':
        if (d) net.sendCharge(d.dx, d.dy);
        break;
      case 'harpoon':
        if (d) net.sendHarpoon(d.dx, d.dy);
        break;
      case 'warcry':
        net.sendWarcry();
        break;
      case 'groundbreaker':
        net.sendGroundbreaker();
        break;
      case 'cloak':
        net.sendCloak();
        break;
      case 'pickpocket':
        net.sendPickpocket();
        break;
      case 'smoke':
        net.sendSmoke();
        break;
      case 'vanish':
        net.sendVanish();
        break;
    }
  }

  // V: pick up the nearest thing on the ground — loot, weapon, pack,
  // potion, or tome. Kept off the mouse so fights over loot piles stay fights.
  // Loose loot is scooped instantly mid-run; only chests make you stop to open.
  function pickupNearest(): void {
    if (!canAct()) return;
    const st = net.state();
    const p = me();
    let best: { id: string; d: number; chest: boolean } | null = null;
    const consider = (g: any, chest = false) => {
      const d = dist(p, g);
      if (d < 3.2 && (!best || d < best.d)) best = { id: g.id, d, chest };
    };
    st.loot?.forEach((l: any) => consider(l, l.kind === 'chest'));
    st.weapons?.forEach((g: any) => consider(g));
    st.packs?.forEach((g: any) => consider(g));
    st.potions?.forEach((g: any) => consider(g));
    st.books?.forEach((g: any) => consider(g));
    st.armors?.forEach((g: any) => consider(g));
    if (best) {
      const b = best as { id: string; chest: boolean };
      if (b.chest) stopSteering(); // opening takes a moment — steering would cancel it
      net.sendInteract(b.id);
    }
  }

  // Ability bar A S D F G runs whatever the spellbook bound to each key.
  const ABILITY_KEYS = ['a', 's', 'd', 'f', 'g'];
  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'Tab') {
      e.preventDefault(); // keep focus where it is — Tab is the scoreboard
      document.dispatchEvent(new CustomEvent('sne:score'));
      return;
    }
    const key = e.key.toLowerCase();
    if (key === 'm') {
      audio.toggleMute();
      return;
    }
    if (key === 'b') {
      document.dispatchEvent(new CustomEvent('sne:bag'));
      return;
    }
    if (key === 'e') {
      document.dispatchEvent(new CustomEvent('sne:gear'));
      return;
    }
    if (key === 'p') {
      document.dispatchEvent(new CustomEvent('sne:book'));
      return;
    }
    if (key === 'v') {
      pickupNearest();
      return;
    }
    if (key === 'x') {
      if (canAct()) net.sendPotion('heal');
      return;
    }
    if (key === 'c') {
      if (canAct()) net.sendPotion('mana');
      return;
    }
    const idx = ABILITY_KEYS.indexOf(key);
    if (idx === -1) return;
    document.dispatchEvent(new CustomEvent('sne:slot', { detail: { idx } }));
    const bound = getBindings()[idx];
    if (bound) castAbility(bound);
  });

  canvas.addEventListener('pointermove', (e) => {
    renderer.cursor.x = e.clientX;
    renderer.cursor.y = e.clientY;
  });
  canvas.addEventListener('pointerleave', () => stopSteering());
  window.addEventListener('blur', () => stopSteering());

  // NOTE: mousedown/mouseup, not pointerdown — pointerdown only fires on the
  // FIRST button press; a left click while right is held would never arrive,
  // which is exactly the swing-while-running case.
  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 2) stopSteering();
  });

  canvas.addEventListener('mousedown', (e) => {
    const st = net.state();
    if (!st?.players || !canAct()) return;
    renderer.cursor.x = e.clientX;
    renderer.cursor.y = e.clientY;

    if (e.button === 2) {
      startSteering();
      return;
    }
    if (e.button !== 0) return;

    // Left click: a lit gate is channeled when clicked directly — everything
    // else is a melee swing (pickups live on V, so loot piles stay fights).
    const w = renderer.toWorld(e.clientX, e.clientY);

    let bestGate: { id: number; d: number } | null = null;
    st.gates?.forEach((g: any) => {
      if (!g.lit) return;
      const d = dist(w, g);
      if (d < 5 && (!bestGate || d < bestGate.d)) bestGate = { id: g.id, d };
    });
    if (bestGate) {
      stopSteering();
      net.sendInteract(`G${(bestGate as { id: number }).id}`);
      return;
    }

    swingAtCursor();
  });
}
