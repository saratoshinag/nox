/**
 * Deterministic, synchronous sim check (no networking, no timers): drives one player
 * through the full value loop — pity loot pickup → travel to a lit Gate → 8s channel →
 * extraction → banked value — and asserts the economic identities at settle.
 */
import {
  ODDS_TABLE_V1,
  applyInteract,
  applyMove,
  createMatch,
  dist,
  step,
  type PlayerSpec,
  type SimEvent,
  type SimState,
} from '@sne/sim';

function assert(cond: unknown, what: string): void {
  if (!cond) throw new Error(`assertion failed: ${what}`);
  console.log(`  ok: ${what}`);
}

const cfg = { matchId: 'simcheck', buyIn: 5, revealSecs: 0.05, scourSecs: 3, finalSecs: 95 };
const specs: PlayerSpec[] = Array.from({ length: 10 }, (_, i) => ({
  id: `p${i}`,
  name: `P${i}`,
  classId: i % 2 === 0 ? 'spy' : 'warrior',
  isBot: false,
}));

const sim: SimState = createMatch(cfg, specs);
const hero = sim.players.get('p0')!;
const events: SimEvent[] = [];
let goal = '';

function drive(): void {
  if (!hero.alive || hero.extracted || hero.channel) return;

  if (sim.phase === 'scour') {
    if (hero.items.length > 0) return;
    let best: { id: string; x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const l of sim.loot.values()) {
      const d = dist(hero, l);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    if (!best) return;
    if (bestD <= 2.5) {
      applyInteract(sim, hero.id, best.id);
    } else if (goal !== best.id) {
      goal = best.id;
      applyMove(sim, hero.id, best.x, best.y);
    }
    return;
  }

  if (sim.phase === 'finalFive' || sim.phase === 'grace') {
    const lit = sim.gates.filter((g) => g.lit);
    if (lit.length === 0) return;
    const gate = lit.reduce((a, b) => (dist(hero, a) <= dist(hero, b) ? a : b));
    if (dist(hero, gate) <= 3.5) {
      applyInteract(sim, hero.id, `G${gate.id}`);
    } else if (goal !== `G${gate.id}`) {
      goal = `G${gate.id}`;
      applyMove(sim, hero.id, gate.x, gate.y);
    }
  }
}

const maxTicks = 20 * (cfg.revealSecs + cfg.scourSecs + cfg.finalSecs + 35);
for (let i = 0; i < maxTicks && !sim.results; i++) {
  events.push(...step(sim));
  drive();
}

const r = sim.results;
assert(r, 'match reached results');
assert(ODDS_TABLE_V1.some((b) => b.m === r!.multiplier), `multiplier ${r!.multiplier}x is a published band`);
assert(events.find((e) => e.t === 'gatesLit' && e.ids.length === 4), 'exactly 4 gates lit');
assert(events.some((e) => e.t === 'angel'), 'angel of time rolled');

const heroRow = r!.standings.find((s) => s.id === 'p0')!;
assert(heroRow.extracted, 'driven player extracted through a lit Gate');
assert(heroRow.banked > 0, `driven player banked value ($${heroRow.banked.toFixed(2)})`);

const banked = r!.standings.reduce((a, s) => a + s.banked, 0);
assert(
  Math.abs(banked + r!.residue - r!.pool) < 0.051,
  `settle identity: ${banked.toFixed(2)} banked + ${r!.residue.toFixed(2)} residue ≈ ${r!.pool.toFixed(2)} pool`,
);

const lootTotal = [...sim.loot.values()].reduce((a, l) => a + l.value, 0);
assert(
  Math.abs(lootTotal - r!.residue) < 0.051,
  `residue equals loot left in the Vale ($${lootTotal.toFixed(2)})`,
);

console.log(`  info: ${r!.multiplier}x, pool $${r!.pool}, hero banked $${heroRow.banked.toFixed(2)}, angel ${r!.angelGranted ? `+${r!.angelSecs}s` : 'no grace'}`);
console.log('SIMCHECK PASS');
