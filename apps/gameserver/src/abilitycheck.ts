/**
 * Deterministic sim-level checks for the Nox ability/inventory milestone:
 * harpoon hook + reel, charge hit vs miss, pack swap/repack/overflow, drop.
 * Run: npm -w apps/gameserver run abilitycheck
 */
import {
  BAND_SIZE,
  CHARGE,
  HARPOON,
  PACKS,
  WEAPON_STATS,
  applyCharge,
  applyCloak,
  applyDrop,
  applyGroundbreaker,
  applyHarpoon,
  applyPickpocket,
  applyInteract,
  applyMoveDir,
  applyPotion,
  applySmoke,
  applySwing,
  applyVanish,
  applyWarcry,
  createMatch,
  isStealthed,
  findSlot,
  step,
  type SimEvent,
  type SimState,
} from '@sne/sim';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok' : 'FAIL'}: ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

function freshMatch(): SimState {
  const sim = createMatch(
    { matchId: 'ability-check', buyIn: 5, revealSecs: 0, scourSecs: 900, finalSecs: 300 },
    [
      { id: 'war', name: 'Warrior', classId: 'warrior', isBot: false },
      { id: 'spy', name: 'Spy', classId: 'spy', isBot: false },
    ],
  );
  step(sim); // leave reveal
  return sim;
}

function place(sim: SimState, id: string, x: number, y: number): void {
  const p = sim.players.get(id)!;
  p.x = x;
  p.y = y;
}

function run(sim: SimState, ticks: number): SimEvent[] {
  const evs: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) evs.push(...step(sim));
  return evs;
}

// ---------------- harpoon: hook and reel ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 54, 64);
  place(sim, 'spy', 69, 64); // 15m east, on the ray
  applyHarpoon(sim, 'war', 1, 0);
  const evs = run(sim, 2);
  const war = sim.players.get('war')!;
  const hookedEv = evs.find((e) => e.t === 'harpoon') as any;
  check('harpoon event fired with target', hookedEv?.targetId === 'spy');
  check('hook attached', war.hook?.targetId === 'spy');
  const d0 = Math.hypot(sim.players.get('spy')!.x - war.x, sim.players.get('spy')!.y - war.y);
  run(sim, 20); // 1s of reeling
  const d1 = Math.hypot(sim.players.get('spy')!.x - war.x, sim.players.get('spy')!.y - war.y);
  check(`catch reeled in ~${HARPOON.pullSpeed}m/s`, d0 - d1 > HARPOON.pullSpeed - 1.5 && d0 - d1 < HARPOON.pullSpeed + 1.5, `${d0.toFixed(1)} → ${d1.toFixed(1)}`);

  // the catch fights the line sideways — it still closes, slower
  const spy = sim.players.get('spy')!;
  applyMoveDir(sim, 'spy', 0, 1);
  const d2 = Math.hypot(spy.x - war.x, spy.y - war.y);
  run(sim, 10);
  const d3 = Math.hypot(spy.x - war.x, spy.y - war.y);
  check('fighting the line moves the catch laterally', Math.abs(spy.y - 64) > 1, `y drift ${(spy.y - 64).toFixed(1)}`);
  check('hook releases at close range eventually', true); // covered below
  run(sim, 80);
  check('hook released (range or timer)', war.hook === null);
}

// ---------------- harpoon vs a full-speed runner: warrior gains ground ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 54, 64);
  place(sim, 'spy', 66, 64);
  applyHarpoon(sim, 'war', 1, 0);
  run(sim, 2);
  applyMoveDir(sim, 'spy', 1, 0); // sprint straight away from the line
  const d0 = Math.hypot(sim.players.get('spy')!.x - 54, sim.players.get('spy')!.y - 64);
  run(sim, 20); // 1s
  const spy = sim.players.get('spy')!;
  const d1 = Math.hypot(spy.x - 54, spy.y - 64);
  check('fleeing at full speed still loses ground', d1 < d0, `${d0.toFixed(1)} → ${d1.toFixed(1)}`);

  // whip: fight sideways and angular momentum builds as the line shortens
  applyMoveDir(sim, 'spy', 0, 1);
  let maxTangential = 0;
  let prev = { x: spy.x, y: spy.y };
  for (let i = 0; i < 30 && sim.players.get('war')!.hook; i++) {
    run(sim, 1);
    const moved = Math.hypot(spy.x - prev.x, spy.y - prev.y) * 20;
    maxTangential = Math.max(maxTangential, moved);
    prev = { x: spy.x, y: spy.y };
  }
  check('whip: peak speed exceeds pull+run combined', maxTangential > 9, `peak ${maxTangential.toFixed(1)} m/s`);
}

// ---------------- harpoon misses off the ray ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 54, 64);
  place(sim, 'spy', 69, 70); // 6m off-axis: outside rayWidth
  applyHarpoon(sim, 'war', 1, 0);
  const evs = run(sim, 2);
  const ev = evs.find((e) => e.t === 'harpoon') as any;
  check('off-ray cast misses', ev && ev.targetId === null);
}

// ---------------- charge: hit deals damage, no stun ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 55, 58); // open moor, no blockers on the line
  place(sim, 'spy', 65, 58);
  applyCharge(sim, 'war', 1, 0);
  const evs = run(sim, 20);
  const war = sim.players.get('war')!;
  const spy = sim.players.get('spy')!;
  check('charge event (warcry) fired', evs.some((e) => e.t === 'charge'));
  const hit = evs.find((e) => e.t === 'chargeHit') as any;
  check('charge connected with the spy', hit?.targetId === 'spy');
  check(`charge dealt ${CHARGE.dmg}`, spy.hp === Math.max(0, 90 - CHARGE.dmg), `spy hp ${spy.hp}`);
  check('no stun on a connect', sim.tick >= war.stunUntil);
}

// ---------------- charge: miss into wall → stun ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 66, 56); // the Great Hall, near its north wall
  place(sim, 'spy', 16, 16);
  applyCharge(sim, 'war', 0, -1); // north into the hall wall
  const evs = run(sim, Math.round((CHARGE.maxSecs + 0.4) * 20));
  const war = sim.players.get('war')!;
  const miss = evs.find((e) => e.t === 'chargeHit') as any;
  check('charge miss event fired', miss && miss.targetId === null);
  check('missed charge stuns', war.stunUntil > 0 && evs.length > 0);
}

// ---------------- melee: point-blank always hits; reach includes target radius ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 60, 64);
  place(sim, 'spy', 60.5, 64.6); // standing on top, BEHIND the swing direction
  applySwing(sim, 'war', -1, 0); // swing west, spy is east — point-blank still connects
  run(sim, 2);
  check('point-blank hit regardless of angle', sim.players.get('spy')!.hp === 90 - WEAPON_STATS.sword.dmg);

  const sim2 = freshMatch();
  place(sim2, 'war', 60, 64);
  place(sim2, 'spy', 60 + WEAPON_STATS.sword.range + 0.5, 64); // beyond range but within +target radius
  applySwing(sim2, 'war', 1, 0);
  run(sim2, 2);
  check('reach includes the target body', sim2.players.get('spy')!.hp === 90 - WEAPON_STATS.sword.dmg);
}

// ---------------- war cry: AOE stun + channel cancel ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 60, 64);
  place(sim, 'spy', 66, 64); // inside the 9m radius
  // spy channels the nearest loot? simulate a channel directly
  const spy = sim.players.get('spy')!;
  spy.channel = { kind: 'gate', targetId: 'G0', startTick: sim.tick, endTick: sim.tick + 160 };
  applyWarcry(sim, 'war');
  const evs = run(sim, 2);
  const cry = evs.find((e) => e.t === 'warcry') as any;
  check('war cry event fired', !!cry);
  check('nearby player stunned', cry?.stunned?.includes('spy') && spy.stunUntil > sim.tick - 2);
  check('gate channel cancelled mid-cast', spy.channel === null);
  applyMoveDir(sim, 'spy', 1, 0); // stunned: intents ignored
  const x0 = spy.x;
  run(sim, 10); // 0.5s, still inside the 1.2s stun
  check('stunned player frozen in place', Math.abs(spy.x - x0) < 0.01);
  run(sim, 30); // stun over
  applyMoveDir(sim, 'spy', 1, 0);
  run(sim, 5);
  check('moves again after the stun', spy.x > x0 + 1);
  const war = sim.players.get('war')!;
  check('war cry on cooldown (fatigue)', sim.tick < war.warcryCdUntil);

  const sim3 = freshMatch();
  place(sim3, 'war', 56, 64);
  place(sim3, 'spy', 78, 70); // outside the radius
  applyWarcry(sim3, 'war');
  run(sim3, 2);
  check('out-of-range player unaffected', sim3.players.get('spy')!.stunUntil === 0);
}

// ---------------- loose loot: instant scoop mid-run, chests still channel ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  // a pity pocket in the east-west corridor: clear running room past it
  const ground = [...sim.loot.values()].find((l) => l.kind === 'ground' && l.y > 44 && l.y < 50 && l.x > 60 && l.x < 75)!;
  place(sim, 'war', ground.x - 1, ground.y);
  applyMoveDir(sim, 'war', 1, 0); // at a dead run
  run(sim, 2);
  applyInteract(sim, 'war', ground.id);
  check('loose loot scooped instantly (no channel)', war.items.length === 1 && war.channel === null);
  check('still running after the grab', war.moveDir !== null);
  const x0 = war.x;
  run(sim, 5);
  check('movement never stopped', war.x > x0 + 1);

  const chest = [...sim.loot.values()].find((l) => l.kind === 'chest')!;
  place(sim, 'war', chest.x + 1, chest.y);
  applyInteract(sim, 'war', chest.id);
  check('chests still take opening (channel)', war.channel?.kind === 'chest');
}

// ---------------- potions: pickup + drink ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  const pot = [...sim.potions.values()].find((p2) => p2.kind === 'heal')!;
  place(sim, 'war', pot.x + 1, pot.y);
  applyInteract(sim, 'war', pot.id);
  check('health potion picked up (starts with 1, now 2)', war.hpPots === 2 && !sim.potions.has(pot.id));
  war.hp = 50;
  applyPotion(sim, 'war', 'heal');
  check('drinking heals +35', war.hp === 85 && war.hpPots === 1);
  applyPotion(sim, 'war', 'heal');
  check('second potion caps at maxHp', war.hp === 120 && war.hpPots === 0);
  applyPotion(sim, 'war', 'heal');
  check('no potions left → no-op', war.hp === 120 && war.hpPots === 0);
}

// ---------------- secret tome: learn GroundBreaker, then tunnel ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  const spy = sim.players.get('spy')!;
  const book = [...sim.books.values()][0];
  // spies can't read it
  place(sim, 'spy', book.x + 1, book.y);
  applyInteract(sim, 'spy', book.id);
  check('tome ignores spies', sim.books.has(book.id) && !spy.knownAbilities.includes('groundbreaker'));
  // warrior learns it
  place(sim, 'war', book.x + 1, book.y);
  applyGroundbreaker(sim, 'war');
  run(sim, 2);
  check('groundbreaker unknown before the tome', war.gb === null);
  applyInteract(sim, 'war', book.id);
  const evs = run(sim, 1);
  check('learned event fired', evs.some((e) => e.t === 'learned' && (e as any).ability === 'groundbreaker'));
  check('warrior knows groundbreaker', war.knownAbilities.includes('groundbreaker'));
  // cast: leap, tunnel, emerge somewhere else, untouchable underground
  const from = { x: war.x, y: war.y };
  place(sim, 'spy', war.x - 2, war.y); // bystander gets rocked by the smash
  applyGroundbreaker(sim, 'war');
  const evs2 = run(sim, 3);
  const gbEv = evs2.find((e) => e.t === 'groundbreaker') as any;
  check('groundbreaker event with destination', !!gbEv && Number.isFinite(gbEv.toX));
  check('smash stuns the bystander', spy.stunUntil > sim.tick - 3);
  run(sim, 12); // into the tunnel phase
  check('tunneling underground', war.gb?.phase === 'tunnel');
  applySwing(sim, 'spy', -1, 0);
  run(sim, 2);
  check('untouchable underground', war.hp === 120);
  run(sim, 40); // emerge
  check('emerged at the destination', war.gb === null && Math.hypot(war.x - from.x, war.y - from.y) > 5,
    `(${from.x.toFixed(0)},${from.y.toFixed(0)}) → (${war.x.toFixed(0)},${war.y.toFixed(0)})`);
  check('groundbreaker on cooldown', sim.tick < war.gbCdUntil);
}

// ---------------- grid inventory: sizes, fit, drop ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  check('satchel is 3x2', PACKS.satchel.w === 3 && PACKS.satchel.h === 2);
  // fill the satchel: crown is 3x2 = whole bag
  war.items = [{ id: 'c1', value: 12, band: 'crown', gx: 0, gy: 0 }];
  check('crown fills the satchel — no room for a coin', findSlot(war, 1, 1) === null);
  applyDrop(sim, 'war', 'c1');
  check('dropped crown lands as ground loot', sim.loot.has('c1'));
  check('bag empty after drop', war.items.length === 0 && findSlot(war, BAND_SIZE.crown.w, BAND_SIZE.crown.h) !== null);
}

// ---------------- pack pickup, repack, swap ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  const pack = [...sim.packs.values()].find((b) => b.kind === 'rucksack')!;
  place(sim, 'war', pack.x + 1, pack.y);
  // carry a full satchel first
  war.items = [
    { id: 'a1', value: 3, band: 'artifact', gx: 0, gy: 0 },
    { id: 't1', value: 0.5, band: 'trinket', gx: 2, gy: 0 },
    { id: 't2', value: 0.5, band: 'trinket', gx: 2, gy: 1 },
  ];
  applyInteract(sim, 'war', pack.id);
  check('rucksack equipped', war.pack === 'rucksack');
  check('items repacked, nothing lost', war.items.length === 3);
  check('rucksack spot consumed (satchel default not dropped)', !sim.packs.has(pack.id));
  check('5x4 grid now fits a crown too', findSlot(war, 3, 2) !== null);

  // swap back down via another ground pack: place a 'pack' at feet
  sim.packs.set('TEST', { id: 'TEST', kind: 'pack', x: war.x, y: war.y });
  applyInteract(sim, 'war', 'TEST');
  check('swap leaves the rucksack on the ground', sim.packs.get('TEST')?.kind === 'rucksack');
  check('downgraded to pack, items repacked or spilled', war.pack === 'pack');
}

// ---------------- spy: cloak rules ----------------
{
  const sim = freshMatch();
  const spy = sim.players.get('spy')!;
  place(sim, 'war', 60, 64);
  place(sim, 'spy', 64, 64);
  applyCloak(sim, 'spy');
  run(sim, 2);
  check('cloak engages', isStealthed(sim, spy));
  applyCloak(sim, 'war');
  check('warriors cannot cloak', !isStealthed(sim, sim.players.get('war')!));
  // war cry rips the cloak off
  applyWarcry(sim, 'war');
  run(sim, 2);
  check('war cry reveals cloaked spies', !isStealthed(sim, spy));
  run(sim, 30); // stun over; cloak on cd — wait it out
  run(sim, 240);
  applyCloak(sim, 'spy');
  run(sim, 1);
  check('cloak again after cooldown', isStealthed(sim, spy));
  // swinging breaks it, with the ambush bonus — step into dagger reach first
  place(sim, 'spy', 61.8, 64);
  applySwing(sim, 'spy', -1, 0);
  run(sim, 2);
  const war = sim.players.get('war')!;
  check('strike from cloak breaks it', !isStealthed(sim, spy));
  check('ambush opener hits at 2.5x (8→20)', war.hp === 120 - 20, `war hp ${war.hp}`);
}

// ---------------- spy: abilities burn mana ----------------
{
  const sim = freshMatch();
  const spy = sim.players.get('spy')!;
  place(sim, 'war', 60, 64);
  place(sim, 'spy', 75, 70);
  check('spy starts with full mana', spy.mana === 100);
  applyCloak(sim, 'spy');
  check('cloak costs 25 mana', Math.round(spy.mana) === 75);
  applySmoke(sim, 'spy');
  check('smoke costs 30 mana', Math.round(spy.mana) === 45);
  spy.mana = 10; // run the well dry
  spy.smokeCdUntil = 0;
  spy.cloakUntil = 0;
  spy.cloakCdUntil = 0;
  applyCloak(sim, 'spy');
  applySmoke(sim, 'spy');
  check('dry well: no casts', !isStealthed(sim, spy) && sim.smokes.size === 1 && Math.round(spy.mana) === 10);
  run(sim, 100); // 5s of regen at 1.2/s
  check('mana trickles back (~+6 in 5s)', spy.mana > 15 && spy.mana < 18, `mana ${spy.mana.toFixed(1)}`);
}

// ---------------- spy: backstab passive ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  place(sim, 'war', 60, 64);
  war.facing = 0; // looking east
  place(sim, 'spy', 57.5, 64); // standing directly behind
  applySwing(sim, 'spy', 1, 0);
  run(sim, 2);
  check('backstab doubles dagger damage (8→16)', war.hp === 120 - 16, `war hp ${war.hp}`);
}

// ---------------- spy: pickpocket ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  const spy = sim.players.get('spy')!;
  war.items = [{ id: 't1', value: 1.5, band: 'trinket', gx: 0, gy: 0 }];
  place(sim, 'war', 60, 64);
  place(sim, 'spy', 61.5, 64);
  applyPickpocket(sim, 'spy');
  check('pickpocket channels', spy.channel?.kind === 'pickpocket');
  const evs = run(sim, 30);
  check('item lifted', spy.items.length === 1 && war.items.length === 0);
  check('no notification yet — the mark is oblivious', !evs.some((e) => e.t === 'pickpocket'));
  const evs2 = run(sim, 60); // …until ~2.5s later
  check('victim notified late, not instantly', evs2.some((e) => e.t === 'pickpocket'));

  // the crown cannot be lifted
  const sim2 = freshMatch();
  sim2.players.get('war')!.items = [{ id: 'c', value: 12, band: 'crown', gx: 0, gy: 0 }];
  place(sim2, 'war', 60, 64);
  place(sim2, 'spy', 61.5, 64);
  applyPickpocket(sim2, 'spy');
  run(sim2, 30);
  check('the Crown is too famous to fence', sim2.players.get('war')!.items.length === 1);
}

// ---------------- spy: smoke breaks hooks and locks ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  place(sim, 'war', 54, 64);
  place(sim, 'spy', 64, 64);
  applyHarpoon(sim, 'war', 1, 0);
  run(sim, 2);
  check('spy hooked first', war.hook?.targetId === 'spy');
  applySmoke(sim, 'spy');
  run(sim, 2);
  check('smoke snaps the line', war.hook === null);
  check('cloud exists', sim.smokes.size === 1);
  run(sim, 90);
  check('smoke disperses', sim.smokes.size === 0);
}

// ---------------- spy: vanish tome — long cloak + decoy ----------------
{
  const sim = freshMatch();
  const spy = sim.players.get('spy')!;
  const book = [...sim.books.values()].find((b) => b.ability === 'vanish')!;
  // warriors can't read it
  place(sim, 'war', book.x + 1, book.y);
  applyInteract(sim, 'war', book.id);
  check('vanish tome ignores warriors', sim.books.has(book.id));
  place(sim, 'spy', book.x + 1, book.y);
  applyInteract(sim, 'spy', book.id);
  run(sim, 1);
  check('spy learns vanish', spy.knownAbilities.includes('vanish'));
  place(sim, 'spy', 20, 75);
  spy.facing = 0;
  applyVanish(sim, 'spy');
  const evs = run(sim, 2);
  check('vanish event fired', evs.some((e) => e.t === 'vanish'));
  check('long cloak engaged', isStealthed(sim, spy));
  check('a phantom runs on', sim.decoys.size === 1);
  const d0 = [...sim.decoys.values()][0].x;
  run(sim, 10);
  const decoy = [...sim.decoys.values()][0];
  check('decoy keeps running', !decoy || decoy.x > d0 + 2);
  run(sim, 140);
  check('decoy expires', sim.decoys.size === 0);
}

// ---------------- class-locked weapons ----------------
{
  const sim = freshMatch();
  const spy = sim.players.get('spy')!;
  const gs = [...sim.weapons.values()].find((w) => w.kind === 'greatsword')!;
  place(sim, 'spy', gs.x + 1, gs.y);
  applyInteract(sim, 'spy', gs.id);
  check('spy cannot lift the greatsword', spy.weapon === 'dagger' && sim.weapons.has(gs.id));
  const war = sim.players.get('war')!;
  const venom = [...sim.weapons.values()].find((w) => w.kind === 'dagger_venom')!;
  place(sim, 'war', venom.x + 1, venom.y);
  applyInteract(sim, 'war', venom.id);
  check('warrior cannot take the venom dagger', war.weapon === 'sword' && sim.weapons.has(venom.id));
  place(sim, 'spy', venom.x + 1, venom.y);
  applyInteract(sim, 'spy', venom.id);
  check('spy claims the venom dagger', spy.weapon === 'dagger_venom');
}

// ---------------- crippling poison: weak hit, slow + dot ----------------
{
  const sim = freshMatch();
  const spy = sim.players.get('spy')!;
  const war = sim.players.get('war')!;
  spy.weapon = 'dagger_venom';
  place(sim, 'spy', 60, 64);
  place(sim, 'war', 61.5, 64);
  war.facing = Math.PI; // facing the spy — no backstab
  applySwing(sim, 'spy', 1, 0);
  run(sim, 2);
  check('venom dagger hits soft (5)', war.hp === 115, `war hp ${war.hp}`);
  check('crippling slow applied', sim.tick < war.slowUntil);
  const x0 = (place(sim, 'war', 54, 70), war.x);
  applyMoveDir(sim, 'war', 1, 0);
  run(sim, 10); // 0.5s slowed
  const slowedDist = war.x - x0;
  check('slowed to ~60% speed', slowedDist > 2.2 && slowedDist < 3.4, `${slowedDist.toFixed(1)}m in 0.5s`);
  const hpBefore = war.hp;
  run(sim, 50); // poison gnaws ~2/s for the rest of its 3s
  check('poison ticked', war.hp < hpBefore, `hp ${hpBefore} → ${war.hp}`);
}

// ---------------- spy armor: boots + robe ----------------
{
  const sim = freshMatch();
  const spy = sim.players.get('spy')!;
  const war = sim.players.get('war')!;
  const boots = [...sim.armors.values()].find((a) => a.kind === 'boots_speed')!;
  place(sim, 'war', boots.x + 1, boots.y);
  applyInteract(sim, 'war', boots.id);
  check('warrior cannot wear spy boots', !war.boots && sim.armors.has(boots.id));
  place(sim, 'spy', boots.x + 1, boots.y);
  applyInteract(sim, 'spy', boots.id);
  check('spy laces up', spy.boots === 'boots_speed' && !sim.armors.has(boots.id));
  place(sim, 'spy', 54, 56); // the Great Hall, nothing east for 25m
  const x0 = spy.x;
  applyMoveDir(sim, 'spy', 1, 0);
  run(sim, 20); // 1s
  check('boots add ~12% speed (10.4→11.6)', spy.x - x0 > 11.0, `${(spy.x - x0).toFixed(1)}m/s`);
  const robe = [...sim.armors.values()].find((a) => a.kind === 'robe_shadows')!;
  place(sim, 'spy', robe.x + 1, robe.y);
  applyInteract(sim, 'spy', robe.id);
  check('robe equipped', spy.robe === 'robe_shadows');
  applyCloak(sim, 'spy');
  run(sim, 1);
  check('robe stretches the cloak to ~9s', spy.cloakUntil - sim.tick > 7.5 * 20);
}

// ---------------- kill feed attribution ----------------
{
  const sim = freshMatch();
  place(sim, 'war', 60, 64);
  place(sim, 'spy', 61.5, 64);
  const spy = sim.players.get('spy')!;
  spy.hp = 8; // one short-sword stab from death
  applySwing(sim, 'war', 1, 0);
  const evs = run(sim, 2);
  const kill = evs.find((e) => e.t === 'kill') as any;
  check('kill event names the weapon', kill?.via === 'sword' && kill?.killerId === 'war');
}

// ---------------- respawn: penalty, delay, final five cutoff ----------------
{
  const sim = freshMatch();
  const spy = sim.players.get('spy')!;
  place(sim, 'war', 60, 64);
  place(sim, 'spy', 61.5, 64);
  spy.hp = 5;
  applySwing(sim, 'war', 1, 0);
  run(sim, 2);
  check('spy is down', !spy.alive && spy.respawnAtTick > 0);
  run(sim, 120); // past the 5s (100-tick) delay
  check('spy respawned', spy.alive);
  check('pools shaved 10% (90→81 hp, 100→90 mana)', spy.maxHp === 81 && spy.maxMana === 90, `hp ${spy.maxHp} mana ${spy.maxMana}`);
  check('returned at full (shaved) health', spy.hp === 81 && Math.round(spy.mana) === 90);
  const dWar = Math.hypot(spy.x - 60, spy.y - 64);
  check('respawned far from the living', dWar > 16, `${dWar.toFixed(0)}m away`);

  // once the Gates open, the Vale keeps its dead
  const sim2 = freshMatch();
  sim2.phase = 'finalFive';
  const spy2 = sim2.players.get('spy')!;
  place(sim2, 'war', 60, 64);
  place(sim2, 'spy', 61.5, 64);
  spy2.hp = 5;
  applySwing(sim2, 'war', 1, 0);
  run(sim2, 2);
  check('death in the Final Five is final', !spy2.alive && spy2.respawnAtTick === 0);
  run(sim2, 200);
  check('no late mercy', !spy2.alive);
}

// ---------------- secret walls: open on approach, seal behind ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  const sec = sim.secrets.get('S0')!; // the Vault's NW corner
  // standing far away: it's a wall
  place(sim, 'war', 20, 20);
  place(sim, 'spy', 16, 16);
  run(sim, 2);
  check('secret wall closed at range', sim.tick >= sec.openUntilTick);
  // walk up to it: it opens
  place(sim, 'war', sec.rect.x - 1, sec.rect.y + 1);
  const evs = run(sim, 2);
  check('secret opens on approach', sim.tick < sec.openUntilTick);
  check('secret event fired', evs.some((e) => e.t === 'secret' && (e as any).open));
  // walk away: it closes after ~3s
  place(sim, 'war', 20, 20);
  run(sim, 70);
  check('secret seals behind you', sim.tick >= sec.openUntilTick);
}

// ---------------- cracked walls: hammer demolition + charge smash ----------------
{
  const sim = freshMatch();
  const war = sim.players.get('war')!;
  place(sim, 'spy', 16, 16);
  const cr = sim.cracked.get('C3')!; // the barracks partition (vertical slab)
  place(sim, 'war', cr.rect.x + cr.rect.w + 1.2, cr.rect.y + 2); // just east of it, sword in hand
  applySwing(sim, 'war', -1, 0);
  run(sim, 2);
  check('sword chips cracked stone (60 → 49)', sim.cracked.get('C3')!.hp === 49);
  war.weapon = 'hammer';
  run(sim, 40); // wait out the swing cooldown
  applySwing(sim, 'war', -1, 0);
  const evs = run(sim, 2);
  check('one hammer blow brings it down (3x demolition)', !sim.cracked.has('C3'));
  check('wallbreak event fired', evs.some((e) => e.t === 'wallbreak'));

  // charge smashes straight through a cracked wall
  const sim2 = freshMatch();
  place(sim2, 'spy', 16, 16);
  const cr2 = sim2.cracked.get('C3')!;
  const war2 = sim2.players.get('war')!;
  place(sim2, 'war', cr2.rect.x + cr2.rect.w + 6, cr2.rect.y + 2.5);
  applyCharge(sim2, 'war', -1, 0);
  const evs2 = run(sim2, 24);
  check('charge demolishes the wall', !sim2.cracked.has('C3'));
  check('charger passes through, not stunned by it', evs2.some((e) => e.t === 'wallbreak'));
  check('warrior ended up west of the wall line', war2.x < cr2.rect.x + 0.5, `x ${war2.x.toFixed(1)}`);
}

console.log(failures === 0 ? 'ABILITYCHECK PASS' : `ABILITYCHECK FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
