import { Client, Room } from 'colyseus.js';
import type { LootItem, SimEvent, MatchResults, ClassId } from '@sne/sim';

export interface Net {
  room: Room;
  sessionId: string;
  state: () => any;
  sendMove: (x: number, y: number) => void;
  sendSteer: (dx: number, dy: number) => void;
  sendStop: () => void;
  sendSwing: (dx: number, dy: number) => void;
  sendCharge: (dx: number, dy: number) => void;
  sendHarpoon: (dx: number, dy: number) => void;
  sendWarcry: () => void;
  sendPotion: (kind: 'heal' | 'mana') => void;
  sendGroundbreaker: () => void;
  sendCloak: () => void;
  sendPickpocket: () => void;
  sendSmoke: () => void;
  sendVanish: () => void;
  sendDrop: (id: string) => void;
  sendAttack: (id: string) => void;
  sendInteract: (id: string) => void;
  onEv: (cb: (ev: SimEvent) => void) => void;
  onInv: (cb: (items: LootItem[]) => void) => void;
  onResults: (cb: (r: MatchResults) => void) => void;
}

export async function connect(name: string, classId: ClassId): Promise<Net> {
  const override = new URLSearchParams(location.search).get('server');
  const endpoint = override ?? `ws://${location.hostname}:2567`;
  const client = new Client(endpoint);
  const room = await client.joinOrCreate('match', { name, classId });

  const evCbs: Array<(ev: SimEvent) => void> = [];
  const invCbs: Array<(items: LootItem[]) => void> = [];
  const resCbs: Array<(r: MatchResults) => void> = [];
  room.onMessage('ev', (e: SimEvent) => evCbs.forEach((cb) => cb(e)));
  room.onMessage('inv', (items: LootItem[]) => invCbs.forEach((cb) => cb(items)));
  room.onMessage('results', (r: MatchResults) => resCbs.forEach((cb) => cb(r)));

  return {
    room,
    sessionId: room.sessionId,
    state: () => room.state as any,
    sendMove: (x, y) => room.send('move', { x, y }),
    sendSteer: (dx, dy) => room.send('steer', { dx, dy }),
    sendStop: () => room.send('stop'),
    sendSwing: (dx, dy) => room.send('swing', { dx, dy }),
    sendCharge: (dx, dy) => room.send('charge', { dx, dy }),
    sendHarpoon: (dx, dy) => room.send('harpoon', { dx, dy }),
    sendWarcry: () => room.send('warcry'),
    sendPotion: (kind) => room.send('potion', { kind }),
    sendGroundbreaker: () => room.send('groundbreaker'),
    sendCloak: () => room.send('cloak'),
    sendPickpocket: () => room.send('pickpocket'),
    sendSmoke: () => room.send('smoke'),
    sendVanish: () => room.send('vanish'),
    sendDrop: (id) => room.send('drop', { id }),
    sendAttack: (id) => room.send('attack', { id }),
    sendInteract: (id) => room.send('interact', { id }),
    onEv: (cb) => evCbs.push(cb),
    onInv: (cb) => invCbs.push(cb),
    onResults: (cb) => resCbs.push(cb),
  };
}
