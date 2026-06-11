import { INTERACT_RANGE } from './constants';
import { dist, inDeepZone } from './map';
import { applyInteract, applyMove, findSlot, itemSize } from './sim';
import type { SimState } from './types';

/**
 * Greybox practice bots: loot during the Scour, head for a lit Gate in the Final Five.
 * Bots issue the same intents as humans (no private API) and exist only in play-money
 * matches per docs/04 §5 — never in real-money lobbies.
 */
export function runBots(state: SimState): void {
  if (state.phase === 'reveal' || state.phase === 'ended') return;

  for (const p of state.players.values()) {
    if (!p.isBot || !p.alive || p.extracted || p.channel) continue;

    // Unstick: straight-line movers pin against building walls. If a bot with
    // a move order hasn't progressed, jink sideways (deterministic — no RNG).
    if (p.moveTarget && p.botPrev) {
      if (dist(p, p.botPrev) < 0.4) {
        p.botStuck++;
        if (p.botStuck >= 3) {
          const goal = p.moveTarget;
          const ang = Math.atan2(goal.y - p.y, goal.x - p.x);
          const side = (Math.floor(state.tick / 120) + p.crest) % 2 === 0 ? 1 : -1;
          const jink = ang + (side * Math.PI) / 2;
          p.botGoal = null; // re-target after the detour
          p.botStuck = 0;
          applyMove(state, p.id, p.x + Math.cos(jink) * 12, p.y + Math.sin(jink) * 12);
          p.botPrev = { x: p.x, y: p.y };
          continue;
        }
      } else {
        p.botStuck = 0;
      }
    }
    p.botPrev = { x: p.x, y: p.y };

    if (state.phase !== 'scour') {
      const lit = state.gates.filter((g) => g.lit);
      if (lit.length === 0) continue;
      const gate = lit.reduce((a, b) => (dist(p, a) <= dist(p, b) ? a : b));
      if (dist(p, gate) <= INTERACT_RANGE.gate - 0.5) {
        applyInteract(state, p.id, `G${gate.id}`);
      } else if (!p.moveTarget) {
        applyMove(state, p.id, gate.x, gate.y);
      }
      continue;
    }

    {
      let best = null as { id: string; x: number; y: number } | null;
      let bestD = Infinity;
      for (const loot of state.loot.values()) {
        const s = itemSize(loot);
        if (!findSlot(p, s.w, s.h)) continue; // won't fit the bag
        if (inDeepZone(loot)) continue; // bots fear the dark — deep loot is for humans
        const d = dist(p, loot);
        if (d < bestD) {
          bestD = d;
          best = loot;
        }
      }
      if (best) {
        if (bestD <= INTERACT_RANGE.loot - 0.5) {
          applyInteract(state, p.id, best.id);
        } else if (!p.moveTarget || p.botGoal !== best.id) {
          p.botGoal = best.id;
          applyMove(state, p.id, best.x, best.y);
        }
      }
    }
  }
}
