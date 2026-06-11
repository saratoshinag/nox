/**
 * Headless end-to-end smoke test: boots the server in-process with compressed timers,
 * joins two clients, fills with bots, and asserts the full match arc — reveal → scour →
 * gates lit (4) → angel roll → results — plus movement and the economic settle identity.
 */
process.env.REVEAL_SECS = '1';
process.env.SCOUR_SECS = '5';
process.env.FINAL_SECS = '4';
process.env.LOBBY_SECS = '1';
process.env.MIN_HUMANS = '2';
process.env.BOTS = '1';
process.env.BUY_IN = '5';

import { Server } from 'colyseus';
import { Client, Room } from 'colyseus.js';
import { ODDS_TABLE_V1 } from '@sne/sim';
import { MatchRoom } from './rooms/MatchRoom';

const PORT = 2599;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(cond: () => boolean, ms: number, what: string): Promise<void> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (cond()) return;
    await sleep(100);
  }
  throw new Error(`timeout waiting for: ${what}`);
}

function assert(cond: unknown, what: string): void {
  if (!cond) throw new Error(`assertion failed: ${what}`);
  console.log(`  ok: ${what}`);
}

async function main(): Promise<void> {
  const server = new Server();
  server.define('match', MatchRoom);
  await server.listen(PORT);
  console.log(`smoke: server on :${PORT}`);

  const events: any[] = [];
  let results: any = null;

  const c1 = new Client(`ws://localhost:${PORT}`);
  const r1: Room = await c1.joinOrCreate('match', { name: 'SmokeA', classId: 'warrior' });
  r1.onMessage('ev', (e) => events.push(e));
  r1.onMessage('results', (r) => (results = r));
  r1.onMessage('inv', () => {});

  const c2 = new Client(`ws://localhost:${PORT}`);
  const r2: Room = await c2.joinOrCreate('match', { name: 'SmokeB', classId: 'spy' });
  r2.onMessage('ev', () => {});
  r2.onMessage('results', () => {});
  r2.onMessage('inv', () => {});

  assert(r1.roomId === r2.roomId, 'both clients joined the same match');

  const state = () => r1.state as any;
  await waitFor(() => state().phase === 'scour', 20_000, 'match reaches scour');
  assert(state().players.size === 10, '10 players in the match (2 humans + 8 bots)');

  const validM = ODDS_TABLE_V1.some((b) => b.m === state().multiplier);
  assert(validM, `multiplier ${state().multiplier}x is a published band`);
  assert(Math.abs(state().pool - state().multiplier * 5) < 0.01, 'pool = M × buy-in');

  const me = () => state().players.get(r1.sessionId);
  const sx = me().x;
  const sy = me().y;
  r1.send('move', { x: sx + 12, y: sy });
  await sleep(1500);
  assert(Math.abs(me().x - sx) > 3, `move intent moved the player (${sx.toFixed(1)} → ${me().x.toFixed(1)})`);

  await waitFor(() => events.some((e) => e.t === 'gatesLit'), 20_000, 'gates lit');
  const lit = events.find((e) => e.t === 'gatesLit');
  assert(lit.ids.length === 4, `exactly 4 of 7 gates lit (${lit.ids.join(',')})`);

  await waitFor(() => !!results, 30_000, 'results');
  const angel = events.find((e) => e.t === 'angel');
  assert(!!angel, `angel of time rolled (granted=${angel?.granted} secs=${angel?.secs})`);
  assert(results.standings.length === 10, 'results cover all 10 players');

  const banked = results.standings.reduce((a: number, s: any) => a + s.banked, 0);
  const identity = Math.abs(banked + results.residue - results.pool);
  assert(identity < 0.051, `settle identity holds: ${banked.toFixed(2)} banked + ${results.residue.toFixed(2)} residue ≈ ${results.pool.toFixed(2)} pool`);

  const extractedBots = results.standings.filter((s: any) => s.isBot && s.extracted).length;
  console.log(`  info: multiplier ${results.multiplier}x, pool $${results.pool}, ${extractedBots} bots extracted, angel ${angel.granted ? `+${angel.secs}s` : 'no grace'}`);

  console.log('SMOKE PASS');
  process.exit(0);
}

main().catch((err) => {
  console.error('SMOKE FAIL:', err.message ?? err);
  process.exit(1);
});
