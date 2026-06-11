import type { LootItem, MatchResults, SimEvent } from '@sne/sim';
import { BAND_SIZE, PACKS } from '@sne/sim';
import { ABILITY_INFO, ABILITY_MANA, SLOT_KEYS, assignBinding, getBindings, onBindingsChange, type AbilityId } from './abilities';
import type { Net } from './net';
import { BAND_COLORS, CRESTS } from './render';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export function createHud(net: Net, myClassId: string): void {
  const hud = document.getElementById('hud')!;
  const slotCells = SLOT_KEYS.map(
    (k, i) =>
      `<div class="ability slot clickable" data-idx="${i}"><span class="key">${k}</span><span class="what" id="ability${i}">—</span><span class="cd" id="cd${i}"></span></div>`,
  ).join('');
  hud.innerHTML = `
    <div class="topbar">
      <div class="chip" id="poolChip">…</div>
      <div class="chip" id="timer">--:--</div>
      <div class="chip" id="aliveChip">…</div>
    </div>
    <div id="feed"></div>
    <div id="killfeed"></div>
    <div id="scorePanel" class="hidden">
      <h3>THE VALE'S LEDGER</h3>
      <div id="scoreRows"></div>
      <div class="bagHint"><b>Tab</b> closes</div>
    </div>
    <div id="toast" class="hidden"></div>
    <div class="bottombar">
      <div id="channelLabel"></div>
      <div id="channel"><div class="fill"></div></div>
      <div id="abilities">
        ${slotCells}
        <div class="ability clickable" id="hpPotBtn"><span class="key">X</span><span class="what" id="hpPotLabel">🧪 ×0</span></div>
        <div class="ability clickable" id="mpPotBtn"><span class="key">C</span><span class="what" id="mpPotLabel">🔮 ×0</span></div>
        <div class="ability clickable" id="bagBtn"><span class="key">B</span><span class="what" id="bagLabel">🎒 $0.00</span></div>
        <div class="ability clickable" id="gearBtn"><span class="key">E</span><span class="what">🛡 Gear</span></div>
        <div class="ability clickable" id="bookBtn"><span class="key">P</span><span class="what">📖 Book</span></div>
      </div>
    </div>
    <div id="vials">
      <div class="vial"><div class="vfill hp" id="hpFill"></div><div class="vglass"></div><span class="vlabel">HP</span></div>
      <div class="vial"><div class="vfill mp" id="mpFill"></div><div class="vglass"></div><span class="vlabel">MANA</span></div>
    </div>
    <div id="bagPanel" class="clickable hidden">
      <h3 id="bagTitle">SATCHEL</h3>
      <div id="bagGrid"></div>
      <div id="bagTotal"></div>
      <div class="bagHint">right-click an item to drop it</div>
    </div>
    <div id="gearPanel" class="clickable hidden">
      <h3>EQUIPMENT</h3>
      <div class="gearSlot"><span>Head</span><b class="empty">—</b></div>
      <div class="gearSlot"><span>Chest</span><b id="gearChest" class="empty">—</b></div>
      <div class="gearSlot"><span>Bracers</span><b class="empty">—</b></div>
      <div class="gearSlot"><span>Hands</span><b class="empty">—</b></div>
      <div class="gearSlot"><span>Legs</span><b class="empty">—</b></div>
      <div class="gearSlot"><span>Boots</span><b id="gearBoots" class="empty">—</b></div>
      <div class="gearSlot"><span>Weapon</span><b id="gearWeapon">—</b></div>
      <div class="gearSlot"><span>Backpack</span><b id="gearPack">—</b></div>
      <div class="bagHint">armor drops are coming to the Vale</div>
    </div>
    <div id="bookPanel" class="clickable hidden">
      <h3>SPELLBOOK</h3>
      <div id="bookList"></div>
      <div class="bagHint">drag an ability onto <b>A–G</b> — one slot each</div>
    </div>
    <div id="reveal" class="overlay hidden">
      <h2>THE VALE HOLDS</h2>
      <div class="mult" id="revealMult">?</div>
      <h2 id="revealPool"></h2>
    </div>
    <div id="angel" class="overlay hidden"></div>
    <div id="status" class="overlay hidden"></div>
    <div id="resultsOverlay" class="overlay hidden"></div>
  `;

  const el = (id: string) => document.getElementById(id)!;
  const playerName = (id: string) => net.state()?.players?.get?.(id)?.name ?? 'someone';
  const fmt = (v: number) => `$${Number(v).toFixed(2)}`;

  // ---------------- kill feed (top-left, fades) ----------------
  const VIA_LABEL: Record<string, string> = {
    dagger: 'Dagger', sword: 'Short Sword', greatsword: 'Greatsword', hammer: 'Warhammer',
    greatsword_fire: 'Fiery Greatsword', greatsword_ice: 'Frozen Greatsword',
    greatsword_storm: 'Storm Greatsword', greatsword_venom: 'Venom Greatsword',
    dagger_venom: 'Poison Dagger', Charge: 'Charge', 'Crippling Poison': 'Crippling Poison',
  };
  const className = (id: string) => {
    const p2 = net.state()?.players?.get?.(id);
    return p2 ? (p2.classId === 'spy' ? 'Spy' : 'Warrior') : '?';
  };
  function killFeed(killerId: string | null, victimId: string, via: string): void {
    const div = document.createElement('div');
    const weapon = VIA_LABEL[via] ?? via;
    div.innerHTML = killerId
      ? `<b>${playerName(killerId)}</b> (${className(killerId)}) ☠ <b>${playerName(victimId)}</b> (${className(victimId)}) — ${weapon}`
      : `<b>${playerName(victimId)}</b> (${className(victimId)}) fell — ${weapon}`;
    if (killerId === net.sessionId || victimId === net.sessionId) div.classList.add('mine');
    el('killfeed').prepend(div);
    while (el('killfeed').children.length > 6) el('killfeed').lastChild?.remove();
    setTimeout(() => div.remove(), 8000);
  }

  // ---------------- feed ----------------
  function feed(text: string, gold = false): void {
    const div = document.createElement('div');
    div.textContent = text;
    if (gold) div.classList.add('gold');
    el('feed').prepend(div);
    while (el('feed').children.length > 8) el('feed').lastChild?.remove();
    setTimeout(() => div.remove(), 12_000);
  }

  // ---------------- ability bar ← spellbook bindings ----------------
  function renderAbilityBar(): void {
    getBindings().forEach((ability, i) => {
      const what = el(`ability${i}`);
      const cost = ability ? ABILITY_MANA[ability] : undefined;
      what.innerHTML = ability
        ? `${ABILITY_INFO[ability].icon} ${ABILITY_INFO[ability].name}${cost ? ` <span class="mcost">${cost}</span>` : ''}`
        : '—';
      what.parentElement!.dataset.ability = ability ?? '';
    });
  }
  onBindingsChange(renderAbilityBar);
  renderAbilityBar();

  // slots accept spellbook drags
  hud.querySelectorAll('.ability.slot').forEach((node) => {
    const slot = node as HTMLElement;
    slot.addEventListener('dragover', (e) => {
      e.preventDefault();
      slot.classList.add('dragover');
    });
    slot.addEventListener('dragleave', () => slot.classList.remove('dragover'));
    slot.addEventListener('drop', (e) => {
      e.preventDefault();
      slot.classList.remove('dragover');
      const ability = e.dataTransfer?.getData('text/plain') as AbilityId;
      if (ability && ABILITY_INFO[ability]) assignBinding(Number(slot.dataset.idx), ability);
    });
  });

  // ---------------- spellbook ----------------
  let lastAbilitiesCsv = '';
  function renderBook(csv: string): void {
    lastAbilitiesCsv = csv;
    const known = csv.split(',').filter(Boolean) as AbilityId[];
    el('bookList').innerHTML = known
      .map((a) => {
        const info = ABILITY_INFO[a];
        if (!info) return '';
        return `<div class="bookEntry" draggable="true" data-ability="${a}">
          <span class="bookIcon">${info.icon}</span>
          <span><b>${info.name}</b><br/><small>${info.desc}</small></span></div>`;
      })
      .join('');
    el('bookList').querySelectorAll('.bookEntry').forEach((node) => {
      node.addEventListener('dragstart', (e) => {
        (e as DragEvent).dataTransfer?.setData('text/plain', (node as HTMLElement).dataset.ability ?? '');
      });
    });
  }
  renderBook('');

  function toast(text: string): void {
    const t = el('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    setTimeout(() => t.classList.add('hidden'), 3500);
  }

  // ---------------- scoreboard (Tab) ----------------
  function renderScore(): void {
    const st = net.state();
    if (!st?.players) return;
    const rows: any[] = [];
    st.players.forEach((p2: any) => rows.push(p2));
    rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || b.carried - a.carried);
    el('scoreRows').innerHTML =
      `<div class="scoreRow head"><span class="sName">Adventurer</span><span>Class</span><span>K</span><span>D</span></div>` +
      rows
        .map((p2) => {
          const status = p2.extracted ? '⛩' : p2.alive ? '' : '☠';
          const cls = p2.classId === 'spy' ? 'Spy' : 'Warrior';
          const mine = p2.id === net.sessionId ? ' mine' : '';
          return `<div class="scoreRow${mine}">
            <span class="sName"><span class="crest" style="background:${hex(CRESTS[p2.crest % CRESTS.length])}"></span>${p2.name} ${status}</span>
            <span>${cls}</span><span>${p2.kills}</span><span>${p2.deaths}</span></div>`;
        })
        .join('');
  }
  document.addEventListener('sne:score', () => {
    const panel = el('scorePanel');
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) renderScore();
  });

  document.addEventListener('sne:nomana', () => {
    const vial = document.querySelectorAll('#vials .vial')[1] as HTMLElement | undefined;
    if (vial) {
      vial.classList.remove('flash');
      void vial.offsetWidth;
      vial.classList.add('flash');
    }
  });

  el('gearBtn').onclick = () => el('gearPanel').classList.toggle('hidden');
  el('bookBtn').onclick = () => el('bookPanel').classList.toggle('hidden');
  el('hpPotBtn').onclick = () => net.sendPotion('heal');
  el('mpPotBtn').onclick = () => net.sendPotion('mana');
  document.addEventListener('sne:gear', () => el('gearPanel').classList.toggle('hidden'));
  document.addEventListener('sne:book', () => el('bookPanel').classList.toggle('hidden'));

  // ---------------- backpack: Tarkov-style grid ----------------
  const CELL = 48; // px per grid cell
  let bagItems: LootItem[] = [];
  let lastPack = '';

  function renderBag(): void {
    const me = net.state()?.players?.get?.(net.sessionId);
    const pack = PACKS[(me?.pack ?? 'satchel') as keyof typeof PACKS] ?? PACKS.satchel;
    el('bagTitle').textContent = pack.label.toUpperCase();
    const grid = el('bagGrid');
    grid.style.width = `${pack.w * CELL}px`;
    grid.style.height = `${pack.h * CELL}px`;
    let cells = '';
    for (let y = 0; y < pack.h; y++) {
      for (let x = 0; x < pack.w; x++) {
        cells += `<div class="cell" style="left:${x * CELL}px;top:${y * CELL}px"></div>`;
      }
    }
    const blocks = bagItems
      .map((it) => {
        const s = BAND_SIZE[it.band];
        const c = hex(BAND_COLORS[it.band]);
        return `<div class="bagItem" data-id="${it.id}" style="left:${(it.gx ?? 0) * CELL + 2}px;top:${(it.gy ?? 0) * CELL + 2}px;width:${s.w * CELL - 4}px;height:${s.h * CELL - 4}px;border-color:${c}">
          <span class="band" style="color:${c}">${it.band}</span><b>${fmt(it.value)}</b></div>`;
      })
      .join('');
    grid.innerHTML = cells + blocks;
    grid.querySelectorAll('.bagItem').forEach((node) => {
      node.addEventListener('mouseenter', () => node.classList.add('hover'));
      node.addEventListener('mouseleave', () => node.classList.remove('hover'));
      // right-click drops the item at your feet — no confirm, the Vale is hungry
      node.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const id = (node as HTMLElement).dataset.id;
        if (id) net.sendDrop(id);
      });
    });
    el('bagTotal').textContent = `carrying ${fmt(bagItems.reduce((a, i) => a + i.value, 0))}`;
  }
  renderBag();
  net.onInv((items) => {
    bagItems = items;
    renderBag();
  });

  el('bagBtn').onclick = () => el('bagPanel').classList.toggle('hidden');
  document.addEventListener('sne:bag', () => el('bagPanel').classList.toggle('hidden'));
  document.addEventListener('sne:slot', (e) => {
    const idx = (e as CustomEvent).detail?.idx;
    const slot = hud.querySelector(`.ability[data-idx="${idx}"]`);
    if (slot) {
      slot.classList.remove('pressed');
      void (slot as HTMLElement).offsetWidth; // restart the animation
      slot.classList.add('pressed');
    }
  });

  // ---------------- reveal ----------------
  let revealShown = false;
  function showReveal(): void {
    if (revealShown) return;
    revealShown = true;
    el('reveal').classList.remove('hidden');
    const options = [8, 10, 15, 25, 50, 100, 250, 1000];
    let spins = 0;
    const iv = setInterval(() => {
      spins++;
      const st = net.state();
      if (spins < 16) {
        el('revealMult').textContent = `${options[Math.floor(Math.random() * options.length)]}x`;
      } else {
        clearInterval(iv);
        el('revealMult').textContent = `${st.multiplier}x`;
        el('revealPool').textContent = `${fmt(st.pool)} scattered across the Vale — buy-in ${fmt(st.buyIn)}`;
      }
    }, 80);
  }

  // ---------------- events ----------------
  net.onEv((ev: SimEvent) => {
    switch (ev.t) {
      case 'phase':
        if (ev.phase === 'reveal') showReveal();
        if (ev.phase === 'scour') {
          el('reveal').classList.add('hidden');
          feed('The Scour begins. No way out until the Gates open.');
        }
        break;
      case 'gatesLit':
        feed(`⛩ THE GATES ARE OPEN — ${ev.ids.map((i) => `G${i + 1}`).join(' · ')}`, true);
        break;
      case 'twoMin':
        feed('🔔 TWO MINUTES REMAIN', true);
        break;
      case 'treasure':
        feed(ev.band === 'crown' ? `👑 The Crown walks — ${playerName(ev.by)}` : `✦ An Artifact stirs — ${playerName(ev.by)}`, true);
        break;
      case 'kill':
        killFeed(ev.killerId, ev.victimId, ev.via);
        break;
      case 'respawn':
        if (ev.id === net.sessionId) feed('You claw your way back. The Vale took its tithe.', true);
        break;
      case 'extracted':
        feed(`⛩ ${playerName(ev.id)} escaped with ${fmt(ev.value)}`);
        break;
      case 'pickpocket': {
        if (ev.victimId === net.sessionId) {
          feed(`👝 Your pouch feels lighter… (−${fmt(ev.value)})`, true);
        } else if (ev.by === net.sessionId) {
          feed(`🤏 Lifted ${fmt(ev.value)} clean. They'll notice soon.`, true);
        }
        break;
      }
      case 'learned': {
        if (ev.id === net.sessionId) {
          toast(`✨ NEW ABILITY LEARNED — ${ABILITY_INFO[ev.ability]?.name?.toUpperCase() ?? ev.ability}`);
          feed(`✨ You learned ${ABILITY_INFO[ev.ability]?.name ?? ev.ability}! Open your Spellbook (P) and drag it to your bar.`, true);
        } else {
          feed(`✨ ${playerName(ev.id)} learned a forbidden art`, true);
        }
        break;
      }
      case 'angel': {
        const angel = el('angel');
        angel.classList.remove('hidden');
        angel.classList.toggle('denied', !ev.granted);
        angel.innerHTML = ev.granted
          ? `<h1>⚡ THE ANGEL OF TIME ⚡</h1><h1>GRANTS +${ev.secs} SECONDS</h1>`
          : `<h1>THE VALE CLAIMS THE REST</h1><h2>No grace was given.</h2>`;
        setTimeout(() => angel.classList.add('hidden'), ev.granted ? 3000 : 2200);
        break;
      }
    }
  });

  // ---------------- results ----------------
  net.onResults((r: MatchResults) => {
    const rows = r.standings
      .map((s) => {
        const status = s.extracted ? 'Escaped' : s.alive ? 'Lost in the Vale' : 'Fell';
        return `<tr><td><span class="crest" style="background:${hex(CRESTS[s.crest % CRESTS.length])}"></span>${s.name}</td><td>${fmt(s.banked)}</td><td>${s.kills}</td><td>${status}</td></tr>`;
      })
      .join('');
    const overlay = el('resultsOverlay');
    overlay.classList.remove('hidden');
    overlay.innerHTML = `
      <h1>${r.multiplier}x VALE — ${fmt(r.pool)}</h1>
      <h2>${r.angelGranted ? `⚡ The Angel granted +${r.angelSecs}s` : 'The Angel gave no grace'} · ${fmt(r.residue)} returned to the Hoard</h2>
      <table class="results"><tr><th>Adventurer</th><th>Extracted</th><th>Kills</th><th>Fate</th></tr>${rows}</table>
      <button class="clickable" onclick="location.reload()">Run it back</button>
    `;
    el('status').classList.add('hidden');
  });

  // ---------------- per-frame state ----------------
  let wasDeadOrOut = false;
  setInterval(() => {
    const st = net.state();
    if (!st || !st.phase) return;

    if (st.phase === 'reveal') showReveal();

    const secs = st.secsLeft ?? 0;
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    const phaseLabel =
      st.phase === 'lobby' ? 'WAITING' :
      st.phase === 'reveal' ? 'REVEAL' :
      st.phase === 'scour' ? 'THE SCOUR' :
      st.phase === 'finalFive' ? 'THE FINAL FIVE' :
      st.phase === 'grace' ? '⚡ GRACE' : 'ENDED';
    el('timer').textContent = `${phaseLabel} ${mm}:${ss}`;
    el('timer').classList.toggle('warning', (st.phase === 'finalFive' && secs <= 120) || st.phase === 'grace');
    el('poolChip').innerHTML = st.multiplier ? `<b>${st.multiplier}x</b> · pool <b>$${Number(st.pool).toFixed(2)}</b>` : 'waiting for adventurers…';
    if (!el('scorePanel').classList.contains('hidden')) renderScore();
    el('aliveChip').innerHTML = `<b>${st.alive ?? '–'}</b> remain`;

    const me = st.players?.get?.(net.sessionId);
    if (me) {
      el('bagLabel').textContent = `🎒 $${Number(me.carried).toFixed(2)}`;
      if (me.pack !== lastPack) {
        lastPack = me.pack;
        renderBag();
      }
      // cooldowns by whatever ability sits on each slot
      const cds: Record<string, number> = {
        charge: me.chargeCd, harpoon: me.harpoonCd, warcry: me.warcryCd, groundbreaker: me.gbCd, swing: 0,
        cloak: me.cloakCd, pickpocket: me.pickpocketCd, smoke: me.smokeCd, vanish: me.vanishCd,
      };
      getBindings().forEach((ability, i) => {
        const cd = ability ? cds[ability] ?? 0 : 0;
        const dry = !!ability && (ABILITY_MANA[ability] ?? 0) > me.mana;
        el(`cd${i}`).textContent = cd > 0 ? cd.toFixed(0) : '';
        el(`cd${i}`).parentElement!.classList.toggle('cooling', cd > 0 || dry);
      });
      el('hpPotLabel').textContent = `🧪 ×${me.hpPots}`;
      el('mpPotLabel').textContent = `🔮 ×${me.mpPots}`;
      el('hpFill').style.height = `${Math.max(0, Math.min(100, (me.hp / me.maxHp) * 100))}%`;
      el('mpFill').style.height = `${Math.max(0, Math.min(100, (me.mana / Math.max(1, me.maxMana)) * 100))}%`;
      const weaponLabels: Record<string, string> = {
        dagger: 'Dagger', sword: 'Short Sword', greatsword: 'Greatsword', hammer: 'Warhammer',
        greatsword_fire: '🔥 Fiery Greatsword', greatsword_ice: '❄ Frozen Greatsword',
        greatsword_storm: '⚡ Storm Greatsword', greatsword_venom: '☠ Venom Greatsword',
      };
      el('gearWeapon').textContent = weaponLabels[me.weapon] ?? me.weapon;
      el('gearBoots').textContent = me.boots === 'boots_speed' ? '👢 Boots of Speed' : '—';
      el('gearBoots').classList.toggle('empty', !me.boots);
      el('gearChest').textContent = me.robe === 'robe_shadows' ? '🥷 Robe of Shadows' : '—';
      el('gearChest').classList.toggle('empty', !me.robe);
      el('gearPack').textContent = PACKS[me.pack as keyof typeof PACKS]?.label ?? me.pack;
      if (me.abilities !== lastAbilitiesCsv) renderBook(me.abilities ?? '');
      const ch = el('channel');
      const label = el('channelLabel');
      if (me.channelPct > 0 && me.alive && !me.extracted) {
        ch.style.display = 'block';
        (ch.firstElementChild as HTMLElement).style.width = `${Math.round(me.channelPct * 100)}%`;
        label.textContent =
          me.channelKind === 'gate' ? 'EXTRACTING'
          : me.channelKind === 'chest' ? 'OPENING CHEST'
          : me.channelKind === 'pickpocket' ? 'PICKPOCKETING…'
          : 'PICKING UP';
      } else {
        ch.style.display = 'none';
        label.textContent = '';
      }

      const status = el('status');
      if (me.extracted) {
        if (!wasDeadOrOut && st.phase !== 'ended') {
          wasDeadOrOut = true;
          status.classList.remove('hidden');
          status.innerHTML = `<h1>ESCAPED WITH $${Number(me.banked).toFixed(2)}</h1><h2>Spectating until the match ends…</h2>`;
          setTimeout(() => status.classList.add('hidden'), 5000);
        }
      } else if (!me.alive && st.phase !== 'ended') {
        status.classList.remove('hidden');
        status.innerHTML = me.respawnIn > 0
          ? `<h1>YOU FELL</h1><h2>Your bag lies where you died. The Vale takes its tithe —<br/>rising again in <b>${Math.ceil(me.respawnIn)}</b>…</h2>`
          : `<h1>YOU FELL</h1><h2>The Gates are open — the Vale keeps its dead. Spectating…</h2><button class="clickable" onclick="location.reload()">Run it back</button>`;
        wasDeadOrOut = true;
      } else if (wasDeadOrOut && me.alive) {
        status.classList.add('hidden');
        wasDeadOrOut = false;
      }
    }
  }, 120);
}
