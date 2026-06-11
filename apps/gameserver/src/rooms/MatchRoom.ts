import { Client, Room } from 'colyseus';
import {
  MAX_PLAYERS,
  TICK_HZ,
  applyAttack,
  applyInteract,
  applyMove,
  applyCharge,
  applyCloak,
  applyDrop,
  applyGroundbreaker,
  applyHarpoon,
  applyPickpocket,
  applyPotion,
  applySmoke,
  applyVanish,
  isStealthed,
  applyMoveDir,
  applyStop,
  applySwing,
  applyWarcry,
  auraTier,
  carriedValue,
  channelPct,
  createMatch,
  phaseSecsLeft,
  runBots,
  step,
  type ClassId,
  type MatchConfig,
  type PlayerSpec,
  type SimState,
} from '@sne/sim';
import { ArmorS, BookS, DecoyS, GateS, LootS, MatchS, PackS, PlayerS, PotionS, SmokeS, WeaponS } from '../schema';

const BOT_NAMES = ['Bramble', 'Wick', 'Sorrel', 'Fenn', 'Moss', 'Tansy', 'Rook', 'Alder', 'Briar', 'Nettle'];

function envNum(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

interface JoinOptions {
  name?: string;
  classId?: string;
}

export class MatchRoom extends Room<MatchS> {
  maxClients = MAX_PLAYERS;

  private sim: SimState | null = null;
  private started = false;
  private humans = new Map<string, { name: string; classId: ClassId }>();
  private lastInv = new Map<string, string>();
  private cfg!: MatchConfig;
  private fillBots = true;
  private minHumans = 1;
  private lobbySecs = 5;

  onCreate(): void {
    this.cfg = {
      matchId: this.roomId,
      buyIn: envNum('BUY_IN', 5),
      revealSecs: envNum('REVEAL_SECS', 12),
      scourSecs: envNum('SCOUR_SECS', 15 * 60),
      finalSecs: envNum('FINAL_SECS', 5 * 60),
    };
    this.fillBots = process.env.BOTS !== '0';
    this.minHumans = envNum('MIN_HUMANS', 1);
    this.lobbySecs = envNum('LOBBY_SECS', 5);

    this.setState(new MatchS());
    this.state.matchId = this.roomId;
    this.state.buyIn = this.cfg.buyIn;

    this.onMessage('move', (client, m: { x?: number; y?: number }) => {
      if (this.sim && Number.isFinite(m?.x) && Number.isFinite(m?.y)) {
        applyMove(this.sim, client.sessionId, Number(m.x), Number(m.y));
      }
    });
    this.onMessage('steer', (client, m: { dx?: number; dy?: number }) => {
      if (this.sim && Number.isFinite(m?.dx) && Number.isFinite(m?.dy)) {
        applyMoveDir(this.sim, client.sessionId, Number(m.dx), Number(m.dy));
      }
    });
    this.onMessage('stop', (client) => {
      if (this.sim) applyStop(this.sim, client.sessionId);
    });
    this.onMessage('swing', (client, m: { dx?: number; dy?: number }) => {
      if (this.sim && Number.isFinite(m?.dx) && Number.isFinite(m?.dy)) {
        applySwing(this.sim, client.sessionId, Number(m.dx), Number(m.dy));
      }
    });
    this.onMessage('charge', (client, m: { dx?: number; dy?: number }) => {
      if (this.sim && Number.isFinite(m?.dx) && Number.isFinite(m?.dy)) {
        applyCharge(this.sim, client.sessionId, Number(m.dx), Number(m.dy));
      }
    });
    this.onMessage('harpoon', (client, m: { dx?: number; dy?: number }) => {
      if (this.sim && Number.isFinite(m?.dx) && Number.isFinite(m?.dy)) {
        applyHarpoon(this.sim, client.sessionId, Number(m.dx), Number(m.dy));
      }
    });
    this.onMessage('drop', (client, m: { id?: string }) => {
      if (this.sim && typeof m?.id === 'string') applyDrop(this.sim, client.sessionId, m.id);
    });
    this.onMessage('warcry', (client) => {
      if (this.sim) applyWarcry(this.sim, client.sessionId);
    });
    this.onMessage('potion', (client, m: { kind?: string }) => {
      if (this.sim && (m?.kind === 'heal' || m?.kind === 'mana')) {
        applyPotion(this.sim, client.sessionId, m.kind);
      }
    });
    this.onMessage('groundbreaker', (client) => {
      if (this.sim) applyGroundbreaker(this.sim, client.sessionId);
    });
    this.onMessage('cloak', (client) => {
      if (this.sim) applyCloak(this.sim, client.sessionId);
    });
    this.onMessage('pickpocket', (client) => {
      if (this.sim) applyPickpocket(this.sim, client.sessionId);
    });
    this.onMessage('smoke', (client) => {
      if (this.sim) applySmoke(this.sim, client.sessionId);
    });
    this.onMessage('vanish', (client) => {
      if (this.sim) applyVanish(this.sim, client.sessionId);
    });
    this.onMessage('attack', (client, m: { id?: string }) => {
      if (this.sim && typeof m?.id === 'string') applyAttack(this.sim, client.sessionId, m.id);
    });
    this.onMessage('interact', (client, m: { id?: string }) => {
      if (this.sim && typeof m?.id === 'string') applyInteract(this.sim, client.sessionId, m.id);
    });

    this.setSimulationInterval(() => this.update(), 1000 / TICK_HZ);
  }

  onJoin(client: Client, options: JoinOptions): void {
    const name = String(options?.name ?? 'Adventurer').slice(0, 16).replace(/[^\w \-']/g, '') || 'Adventurer';
    const classId: ClassId = options?.classId === 'spy' ? 'spy' : 'warrior';
    this.humans.set(client.sessionId, { name, classId });

    if (this.humans.size >= this.maxClients) {
      this.startMatch();
    } else if (this.humans.size >= this.minHumans && !this.started) {
      this.clock.setTimeout(() => this.startMatch(), this.lobbySecs * 1000);
    }
  }

  async onLeave(client: Client): Promise<void> {
    if (!this.started) {
      this.humans.delete(client.sessionId);
      return;
    }
    // 60s reconnect grace per docs/01 §10; either way the character persists (AFK) in the sim.
    try {
      await this.allowReconnection(client, 60);
    } catch {
      /* stays as an AFK body until killed or match end */
    }
  }

  private startMatch(): void {
    if (this.started) return;
    this.started = true;
    this.lock();

    const specs: PlayerSpec[] = [...this.humans.entries()].map(([id, h]) => ({
      id,
      name: h.name,
      classId: h.classId,
      isBot: false,
    }));
    if (this.fillBots) {
      let i = 0;
      while (specs.length < MAX_PLAYERS) {
        specs.push({
          id: `bot-${i}`,
          name: `${BOT_NAMES[i % BOT_NAMES.length]} [bot]`,
          classId: i % 2 === 0 ? 'spy' : 'warrior',
          isBot: true,
        });
        i++;
      }
    }

    this.sim = createMatch(this.cfg, specs);
    for (const g of this.sim.gates) {
      const gs = new GateS();
      gs.id = g.id;
      gs.x = g.x;
      gs.y = g.y;
      this.state.gates.push(gs);
    }
    this.mirror();
    this.broadcast('ev', { t: 'phase', phase: 'reveal' });
  }

  private update(): void {
    const sim = this.sim;
    if (!sim || sim.phase === 'ended') return;

    if (sim.tick % 5 === 0) runBots(sim);
    const events = step(sim);
    this.mirror();

    for (const ev of events) {
      this.broadcast('ev', ev);
      if (ev.t === 'ended') {
        this.broadcast('results', ev.results);
        this.clock.setTimeout(() => this.disconnect(), 30_000);
      }
    }
  }

  private mirror(): void {
    const sim = this.sim!;
    const st = this.state;
    st.phase = sim.phase;
    st.secsLeft = phaseSecsLeft(sim);
    st.multiplier = sim.multiplier;
    st.pool = sim.pool;
    st.secretsOpen = [...sim.secrets.entries()]
      .filter(([, sec]) => sim.tick < sec.openUntilTick)
      .map(([id]) => id)
      .join(',');
    st.crackedLeft = [...sim.cracked.keys()].join(',');
    let alive = 0;

    for (const p of sim.players.values()) {
      let ps = st.players.get(p.id);
      if (!ps) {
        ps = new PlayerS();
        ps.id = p.id;
        ps.name = p.name;
        ps.crest = p.crest;
        ps.classId = p.classId;
        ps.isBot = p.isBot;
        ps.maxHp = p.maxHp;
        st.players.set(p.id, ps);
      }
      ps.x = Math.round(p.x * 100) / 100;
      ps.y = Math.round(p.y * 100) / 100;
      ps.hp = Math.ceil(p.hp);
      ps.alive = p.alive;
      ps.extracted = p.extracted;
      ps.facing = Math.round(p.facing * 100) / 100;
      ps.swings = p.swings;
      ps.weapon = p.weapon;
      ps.pack = p.pack;
      ps.stunned = sim.tick < p.stunUntil;
      ps.hookTargetId = p.hook?.targetId ?? '';
      ps.chargeCd = Math.max(0, Math.round(((p.chargeCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.harpoonCd = Math.max(0, Math.round(((p.harpoonCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.warcryCd = Math.max(0, Math.round(((p.warcryCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.gbCd = Math.max(0, Math.round(((p.gbCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.tunneling = p.gb?.phase === 'tunnel';
      ps.stealthed = isStealthed(sim, p);
      ps.boots = p.boots;
      ps.robe = p.robe;
      ps.slowed = sim.tick < p.slowUntil;
      ps.poisoned = sim.tick < p.poisonUntil;
      ps.deaths = p.deaths;
      ps.maxMana = p.maxMana;
      ps.respawnIn = p.respawnAtTick > 0 ? Math.max(0, Math.round(((p.respawnAtTick - sim.tick) / TICK_HZ) * 10) / 10) : 0;
      ps.cloakCd = Math.max(0, Math.round(((p.cloakCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.pickpocketCd = Math.max(0, Math.round(((p.pickpocketCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.smokeCd = Math.max(0, Math.round(((p.smokeCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.vanishCd = Math.max(0, Math.round(((p.vanishCdUntil - sim.tick) / TICK_HZ) * 10) / 10);
      ps.hpPots = p.hpPots;
      ps.mpPots = p.mpPots;
      ps.mana = Math.round(p.mana);
      ps.abilities = p.knownAbilities.join(',');
      ps.carried = carriedValue(p);
      ps.aura = auraTier(p, sim.pool);
      ps.slots = p.items.length;
      ps.channelPct = Math.round(channelPct(sim, p) * 100) / 100;
      ps.channelKind = p.channel?.kind ?? '';
      ps.banked = p.banked;
      ps.kills = p.kills;
      if (p.alive && !p.extracted) alive++;

      if (!p.isBot) {
        const inv = JSON.stringify(p.items);
        if (this.lastInv.get(p.id) !== inv) {
          this.lastInv.set(p.id, inv);
          this.clients.find((c) => c.sessionId === p.id)?.send('inv', p.items);
        }
      }
    }
    st.alive = alive;

    for (const [id, loot] of sim.loot) {
      if (!st.loot.has(id)) {
        const ls = new LootS();
        ls.id = id;
        ls.x = loot.x;
        ls.y = loot.y;
        ls.value = loot.value;
        ls.band = loot.band;
        ls.kind = loot.kind;
        st.loot.set(id, ls);
      }
    }
    for (const id of [...st.loot.keys()]) {
      if (!sim.loot.has(id)) st.loot.delete(id);
    }

    for (const [id, w] of sim.weapons) {
      let ws = st.weapons.get(id);
      if (!ws) {
        ws = new WeaponS();
        ws.id = id;
        ws.x = w.x;
        ws.y = w.y;
        st.weapons.set(id, ws);
      }
      ws.kind = w.kind; // swaps mutate kind in place
    }
    for (const id of [...st.weapons.keys()]) {
      if (!sim.weapons.has(id)) st.weapons.delete(id);
    }

    for (const [id, b] of sim.packs) {
      let bs = st.packs.get(id);
      if (!bs) {
        bs = new PackS();
        bs.id = id;
        bs.x = b.x;
        bs.y = b.y;
        st.packs.set(id, bs);
      }
      bs.kind = b.kind;
    }
    for (const id of [...st.packs.keys()]) {
      if (!sim.packs.has(id)) st.packs.delete(id);
    }

    for (const [id, pt] of sim.potions) {
      if (!st.potions.has(id)) {
        const s2 = new PotionS();
        s2.id = id;
        s2.kind = pt.kind;
        s2.x = pt.x;
        s2.y = pt.y;
        st.potions.set(id, s2);
      }
    }
    for (const id of [...st.potions.keys()]) {
      if (!sim.potions.has(id)) st.potions.delete(id);
    }

    for (const [id, bk] of sim.books) {
      if (!st.books.has(id)) {
        const s2 = new BookS();
        s2.id = id;
        s2.ability = bk.ability;
        s2.x = bk.x;
        s2.y = bk.y;
        st.books.set(id, s2);
      }
    }
    for (const id of [...st.books.keys()]) {
      if (!sim.books.has(id)) st.books.delete(id);
    }

    for (const [id, sm] of sim.smokes) {
      if (!st.smokes.has(id)) {
        const s2 = new SmokeS();
        s2.id = id;
        s2.x = sm.x;
        s2.y = sm.y;
        st.smokes.set(id, s2);
      }
    }
    for (const id of [...st.smokes.keys()]) {
      if (!sim.smokes.has(id)) st.smokes.delete(id);
    }

    for (const [id, a] of sim.armors) {
      if (!st.armors.has(id)) {
        const s2 = new ArmorS();
        s2.id = id;
        s2.kind = a.kind;
        s2.x = a.x;
        s2.y = a.y;
        st.armors.set(id, s2);
      }
    }
    for (const id of [...st.armors.keys()]) {
      if (!sim.armors.has(id)) st.armors.delete(id);
    }

    for (const [id, d] of sim.decoys) {
      let ds = st.decoys.get(id);
      if (!ds) {
        ds = new DecoyS();
        ds.id = id;
        ds.name = d.name;
        ds.crest = d.crest;
        st.decoys.set(id, ds);
      }
      ds.x = Math.round(d.x * 100) / 100;
      ds.y = Math.round(d.y * 100) / 100;
      ds.facing = Math.round(d.facing * 100) / 100;
    }
    for (const id of [...st.decoys.keys()]) {
      if (!sim.decoys.has(id)) st.decoys.delete(id);
    }

    for (const gs of st.gates) {
      gs.lit = sim.gates[gs.id].lit;
    }
  }
}
