import type { ClassId, SimEvent } from '@sne/sim';
import { initBindings } from './abilities';
import { audio } from './audio';
import { connect } from './net';
import { createRenderer } from './render';
import { createHud } from './hud';
import { bindInput } from './input';

function joinScreen(): Promise<{ name: string; classId: ClassId }> {
  return new Promise((resolve) => {
    const hud = document.getElementById('hud')!;
    const div = document.createElement('div');
    div.className = 'overlay clickable';
    div.id = 'join';
    div.innerHTML = `
      <h1>SEARCH'N'EARN</h1>
      <h2 class="subtitle">The Vale of Aurum — choose your adventurer</h2>
      <div class="classRow">
        <div class="classCard sel" id="pickWarrior" data-class="warrior">
          <img src="/chars/splash/warrior.png" alt="Warrior" />
          <h3>WARRIOR</h3>
          <p class="tagline">Force is a kind of wealth.</p>
          <div class="statline">120 HP · steady · starts with a Short Sword</div>
          <ul>
            <li>⚡ <b>Charge</b><span>A locked-trajectory rush — devastating on contact, dirt on a miss.</span></li>
            <li>🪝 <b>Harpoon</b><span>Hook a runner and reel them in while they fight the line.</span></li>
            <li>📢 <b>War Cry</b><span>A thunderous AOE stun — cancels channels, rips cloaks away.</span></li>
            <li class="tome">🕳 <b>GroundBreaker</b><span>A forbidden tome, hidden somewhere in the Vale…</span></li>
          </ul>
        </div>
        <div class="classCard" id="pickSpy" data-class="spy">
          <img src="/chars/splash/spy.png" alt="Spy" />
          <h3>SPY</h3>
          <p class="tagline">Never be where the fight is.</p>
          <div class="statline">90 HP · fastest · silent feet · backstabs ×2</div>
          <ul>
            <li>🌑 <b>Shadow Cloak</b><span>Vanish from sight until you act. <i>25 mana</i></span></li>
            <li>🤏 <b>Pickpocket</b><span>Lift from a bag — they notice later. <i>20 mana</i></span></li>
            <li>💨 <b>Smoke Bomb</b><span>Snaps harpoons, drops locks, hides names. <i>30 mana</i></span></li>
            <li class="tome">👻 <b>Vanish</b><span>A forbidden tome, sunk somewhere in the Fen… <i>50 mana</i></span></li>
          </ul>
        </div>
      </div>
      <div class="joinRow">
        <input id="joinName" maxlength="16" placeholder="Adventurer name" value="${localStorage.getItem('sne-name') ?? ''}" />
        <button id="joinBtn"><b>Enter the Vale</b></button>
      </div>
      <h2 class="hint">Hold right-click to run · left-click swings · <b>V</b> loots · <b>X</b>/<b>C</b> potions · <b>P</b> spellbook · <b>B</b> bag · <b>E</b> gear · M mutes</h2>
    `;
    hud.appendChild(div);

    let classId: ClassId = 'warrior';
    const cards = div.querySelectorAll('.classCard');
    cards.forEach((card) => {
      card.addEventListener('click', () => {
        audio.unlock();
        audio.uiClick();
        classId = (card as HTMLElement).dataset.class as ClassId;
        cards.forEach((c2) => c2.classList.toggle('sel', c2 === card));
      });
    });
    (div.querySelector('#joinBtn') as HTMLButtonElement).onclick = () => {
      audio.unlock(); // WebAudio needs a user gesture — this click is it
      audio.uiClick();
      const name = (div.querySelector('#joinName') as HTMLInputElement).value.trim() || 'Adventurer';
      localStorage.setItem('sne-name', name);
      div.remove();
      resolve({ name, classId });
    };
  });
}

function bindAudioEvents(net: Awaited<ReturnType<typeof connect>>): void {
  net.onEv((ev: SimEvent) => {
    switch (ev.t) {
      case 'phase':
        if (ev.phase === 'reveal') {
          const mult = net.state()?.multiplier ?? 0;
          audio.reveal(mult);
          audio.setMusic('explore'); // cozy layer starts under the reveal
        }
        break;
      case 'gatesLit':
        audio.gatesOpen();
        break;
      case 'twoMin':
        audio.twoMinBell();
        break;
      case 'angel':
        audio.angel(ev.granted);
        break;
      case 'treasure':
        audio.chime(ev.band);
        break;
      case 'charge':
        audio.warcry();
        break;
      case 'chargeHit':
        if (ev.targetId) audio.chargeImpact();
        else audio.chargeMiss();
        break;
      case 'harpoon':
        audio.harpoonThrow();
        if (ev.targetId) setTimeout(() => audio.hookHit(), 180);
        break;
      case 'warcry':
        audio.shout();
        break;
      case 'learned':
        audio.learned();
        break;
      case 'groundbreaker':
        audio.gbCast();
        setTimeout(() => audio.gbEmerge(), 1900);
        break;
      case 'cloak':
        audio.cloakOn();
        break;
      case 'smoke':
        audio.smokePop();
        break;
      case 'vanish':
        audio.vanishFx();
        break;
      case 'pickpocket':
        if (ev.victimId === net.sessionId) audio.pouchLighter();
        break;
      case 'respawn':
        if (ev.id === net.sessionId) audio.respawnFx();
        break;
      case 'secret':
        audio.stoneSlide();
        break;
      case 'wallbreak':
        audio.wallCrumble();
        break;
      case 'ended':
        audio.setMusic('off');
        break;
    }
  });
  // own pickups chime by band as they land in the bag
  let lastCount = 0;
  net.onInv((items) => {
    if (items.length > lastCount) audio.chime(items[items.length - 1].band);
    lastCount = items.length;
  });
}

async function main(): Promise<void> {
  const { name, classId } = await joinScreen();
  initBindings(classId);
  const net = await connect(name, classId);
  const { loadCharacterSprites } = await import('./spriterig');
  // pre-rendered character sheets (vector fallback for any that are missing)
  await Promise.all([loadCharacterSprites('warrior'), loadCharacterSprites('spy')]);
  const renderer = await createRenderer(net);
  createHud(net, classId);
  bindInput(net, renderer);
  bindAudioEvents(net);
  net.onEv((ev) => renderer.onEvent(ev));
  (window as any).__sne = { net }; // debug/e2e hook
  console.log(`[client] joined match ${net.room.roomId} as ${net.sessionId}`);
}

main().catch((err) => {
  document.getElementById('hud')!.innerHTML = `<div class="overlay"><h1>Connection failed</h1><h2>${err?.message ?? err}<br/>Is the gameserver running on :2567?</h2></div>`;
  console.error(err);
});
