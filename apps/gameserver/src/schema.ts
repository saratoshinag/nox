import { ArraySchema, MapSchema, Schema, defineTypes } from '@colyseus/schema';

// defineTypes + explicit constructors (instead of decorators) so the schema works
// under any TS toolchain decorator/class-field semantics (tsx/esbuild included).

export class PlayerS extends Schema {
  declare id: string;
  declare name: string;
  declare crest: number;
  declare classId: string;
  declare isBot: boolean;
  declare x: number;
  declare y: number;
  declare hp: number;
  declare maxHp: number;
  declare alive: boolean;
  declare extracted: boolean;
  declare facing: number;
  declare swings: number;
  declare weapon: string;
  declare pack: string;
  declare stunned: boolean;
  declare hookTargetId: string;
  declare chargeCd: number;
  declare harpoonCd: number;
  declare warcryCd: number;
  declare gbCd: number;
  declare tunneling: boolean;
  declare stealthed: boolean;
  declare boots: string;
  declare robe: string;
  declare slowed: boolean;
  declare poisoned: boolean;
  declare deaths: number;
  declare maxMana: number;
  declare respawnIn: number;
  declare cloakCd: number;
  declare pickpocketCd: number;
  declare smokeCd: number;
  declare vanishCd: number;
  declare hpPots: number;
  declare mpPots: number;
  declare mana: number;
  declare abilities: string;
  declare carried: number;
  declare aura: number;
  declare slots: number;
  declare channelPct: number;
  declare channelKind: string;
  declare banked: number;
  declare kills: number;

  constructor() {
    super();
    this.id = '';
    this.name = '';
    this.crest = 0;
    this.classId = 'warrior';
    this.isBot = false;
    this.x = 0;
    this.y = 0;
    this.hp = 0;
    this.maxHp = 0;
    this.alive = true;
    this.extracted = false;
    this.facing = 0;
    this.swings = 0;
    this.weapon = 'sword';
    this.pack = 'satchel';
    this.stunned = false;
    this.hookTargetId = '';
    this.chargeCd = 0;
    this.harpoonCd = 0;
    this.warcryCd = 0;
    this.gbCd = 0;
    this.tunneling = false;
    this.stealthed = false;
    this.boots = '';
    this.robe = '';
    this.slowed = false;
    this.poisoned = false;
    this.deaths = 0;
    this.maxMana = 100;
    this.respawnIn = 0;
    this.cloakCd = 0;
    this.pickpocketCd = 0;
    this.smokeCd = 0;
    this.vanishCd = 0;
    this.hpPots = 0;
    this.mpPots = 0;
    this.mana = 100;
    this.abilities = '';
    this.carried = 0;
    this.aura = 0;
    this.slots = 0;
    this.channelPct = 0;
    this.channelKind = '';
    this.banked = 0;
    this.kills = 0;
  }
}
defineTypes(PlayerS, {
  id: 'string',
  name: 'string',
  crest: 'uint8',
  classId: 'string',
  isBot: 'boolean',
  x: 'number',
  y: 'number',
  hp: 'number',
  maxHp: 'number',
  alive: 'boolean',
  extracted: 'boolean',
  facing: 'number',
  swings: 'uint16',
  weapon: 'string',
  pack: 'string',
  stunned: 'boolean',
  hookTargetId: 'string',
  chargeCd: 'number',
  harpoonCd: 'number',
  warcryCd: 'number',
  gbCd: 'number',
  tunneling: 'boolean',
  stealthed: 'boolean',
  boots: 'string',
  robe: 'string',
  slowed: 'boolean',
  poisoned: 'boolean',
  deaths: 'uint8',
  maxMana: 'number',
  respawnIn: 'number',
  cloakCd: 'number',
  pickpocketCd: 'number',
  smokeCd: 'number',
  vanishCd: 'number',
  hpPots: 'uint8',
  mpPots: 'uint8',
  mana: 'number',
  abilities: 'string',
  carried: 'number',
  aura: 'uint8',
  slots: 'uint8',
  channelPct: 'number',
  channelKind: 'string',
  banked: 'number',
  kills: 'uint8',
});

export class LootS extends Schema {
  declare id: string;
  declare x: number;
  declare y: number;
  declare value: number;
  declare band: string;
  declare kind: string;

  constructor() {
    super();
    this.id = '';
    this.x = 0;
    this.y = 0;
    this.value = 0;
    this.band = 'trinket';
    this.kind = 'ground';
  }
}
defineTypes(LootS, {
  id: 'string',
  x: 'number',
  y: 'number',
  value: 'number',
  band: 'string',
  kind: 'string',
});

export class WeaponS extends Schema {
  declare id: string;
  declare kind: string;
  declare x: number;
  declare y: number;

  constructor() {
    super();
    this.id = '';
    this.kind = 'sword';
    this.x = 0;
    this.y = 0;
  }
}
defineTypes(WeaponS, {
  id: 'string',
  kind: 'string',
  x: 'number',
  y: 'number',
});

export class PackS extends Schema {
  declare id: string;
  declare kind: string;
  declare x: number;
  declare y: number;

  constructor() {
    super();
    this.id = '';
    this.kind = 'satchel';
    this.x = 0;
    this.y = 0;
  }
}
defineTypes(PackS, {
  id: 'string',
  kind: 'string',
  x: 'number',
  y: 'number',
});

export class PotionS extends Schema {
  declare id: string;
  declare kind: string;
  declare x: number;
  declare y: number;

  constructor() {
    super();
    this.id = '';
    this.kind = 'heal';
    this.x = 0;
    this.y = 0;
  }
}
defineTypes(PotionS, { id: 'string', kind: 'string', x: 'number', y: 'number' });

export class BookS extends Schema {
  declare id: string;
  declare ability: string;
  declare x: number;
  declare y: number;

  constructor() {
    super();
    this.id = '';
    this.ability = '';
    this.x = 0;
    this.y = 0;
  }
}
defineTypes(BookS, { id: 'string', ability: 'string', x: 'number', y: 'number' });

export class SmokeS extends Schema {
  declare id: string;
  declare x: number;
  declare y: number;

  constructor() {
    super();
    this.id = '';
    this.x = 0;
    this.y = 0;
  }
}
defineTypes(SmokeS, { id: 'string', x: 'number', y: 'number' });

export class DecoyS extends Schema {
  declare id: string;
  declare name: string;
  declare crest: number;
  declare x: number;
  declare y: number;
  declare facing: number;

  constructor() {
    super();
    this.id = '';
    this.name = '';
    this.crest = 0;
    this.x = 0;
    this.y = 0;
    this.facing = 0;
  }
}
defineTypes(DecoyS, { id: 'string', name: 'string', crest: 'uint8', x: 'number', y: 'number', facing: 'number' });

export class ArmorS extends Schema {
  declare id: string;
  declare kind: string;
  declare x: number;
  declare y: number;

  constructor() {
    super();
    this.id = '';
    this.kind = '';
    this.x = 0;
    this.y = 0;
  }
}
defineTypes(ArmorS, { id: 'string', kind: 'string', x: 'number', y: 'number' });

export class GateS extends Schema {
  declare id: number;
  declare x: number;
  declare y: number;
  declare lit: boolean;

  constructor() {
    super();
    this.id = 0;
    this.x = 0;
    this.y = 0;
    this.lit = false;
  }
}
defineTypes(GateS, {
  id: 'uint8',
  x: 'number',
  y: 'number',
  lit: 'boolean',
});

export class MatchS extends Schema {
  declare matchId: string;
  declare phase: string;
  declare secsLeft: number;
  declare multiplier: number;
  declare pool: number;
  declare buyIn: number;
  declare alive: number;
  declare secretsOpen: string;
  declare crackedLeft: string;
  declare players: MapSchema<PlayerS>;
  declare loot: MapSchema<LootS>;
  declare weapons: MapSchema<WeaponS>;
  declare packs: MapSchema<PackS>;
  declare potions: MapSchema<PotionS>;
  declare books: MapSchema<BookS>;
  declare smokes: MapSchema<SmokeS>;
  declare decoys: MapSchema<DecoyS>;
  declare armors: MapSchema<ArmorS>;
  declare gates: ArraySchema<GateS>;

  constructor() {
    super();
    this.matchId = '';
    this.phase = 'lobby';
    this.secsLeft = 0;
    this.multiplier = 0;
    this.pool = 0;
    this.buyIn = 0;
    this.alive = 0;
    this.secretsOpen = '';
    this.crackedLeft = '';
    this.players = new MapSchema<PlayerS>();
    this.loot = new MapSchema<LootS>();
    this.weapons = new MapSchema<WeaponS>();
    this.packs = new MapSchema<PackS>();
    this.potions = new MapSchema<PotionS>();
    this.books = new MapSchema<BookS>();
    this.smokes = new MapSchema<SmokeS>();
    this.decoys = new MapSchema<DecoyS>();
    this.armors = new MapSchema<ArmorS>();
    this.gates = new ArraySchema<GateS>();
  }
}
defineTypes(MatchS, {
  matchId: 'string',
  phase: 'string',
  secsLeft: 'number',
  multiplier: 'number',
  pool: 'number',
  buyIn: 'number',
  alive: 'uint8',
  secretsOpen: 'string',
  crackedLeft: 'string',
  players: { map: PlayerS },
  loot: { map: LootS },
  weapons: { map: WeaponS },
  packs: { map: PackS },
  potions: { map: PotionS },
  books: { map: BookS },
  smokes: { map: SmokeS },
  decoys: { map: DecoyS },
  armors: { map: ArmorS },
  gates: [GateS],
});
