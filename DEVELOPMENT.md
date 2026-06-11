# Development

Play-money prototype, well past M0 — see [docs/11-build-status.md](docs/11-build-status.md) for everything that's built. No wallets, no chain yet.

## Run it

```bash
npm install

# Terminal 1 — authoritative game server (ws://localhost:2567)
npm run dev:server

# Terminal 2 — browser client (http://localhost:5173)
npm run dev:client
```

Open http://localhost:5173, pick a class on the select screen, **Enter the Vale**. The match starts ~5s after the first human joins and fills the remaining seats with labeled bots (10 max).

**Current map:** *The Manor of Aurum* — a compact 120m test map: nine rooms around a corridor grid, TrueSight line-of-sight fog, secret walls, cracked (smashable) walls, deep zones the bots won't enter.

### Controls

| Input | Action |
|---|---|
| **Hold right-click** | Run toward the cursor (Nox steering — no pathfinding, release = stop) |
| **Left-click** | Melee swing toward the cursor (works at a dead run); click a lit Gate to channel |
| **A S D F G** | Ability slots (rebind by dragging in the Spellbook) |
| **V** | Pick up the nearest loot / weapon / pack / potion / tome |
| **X / C** | Drink health / mana potion |
| **B / E / P** | Backpack grid / Equipment / Spellbook |
| **Tab** | Scoreboard |
| **Mouse wheel** | Zoom · **M** mute |

Class kits — Warrior: Charge / Harpoon / War Cry (+ GroundBreaker tome). Spy: Shadow Cloak / Pickpocket / Smoke Bomb (+ Vanish tome); spy abilities cost mana, backstabs ×2 (×2.5 from cloak), silent feet.

### Checks

```bash
npm run typecheck      # all three workspaces
npm run simcheck       # deterministic full-match economy identities
npm run smoke          # end-to-end websocket match
npm run abilitycheck   # 109 sim assertions: combat, abilities, inventory, walls, respawns
```

### Asset pipelines (portable Blender, headless)

Blender lives at `/home/user/blender/blender-4.1.1-linux-x64/blender` (WSL). All sprites render with one shared 3/4 camera so everything matches.

```bash
B=/home/user/blender/blender-4.1.1-linux-x64/blender
$B -b -P tools/character/warrior.py -- apps/client/public/chars/warrior   # banks: sword,greatsword,hammer,enchanted×4,team (+ optional bank filter arg)
$B -b -P tools/character/spy.py     -- apps/client/public/chars/spy      # banks: dagger,sword,greatsword,hammer,team
$B -b -P tools/character/warrior.py -- apps/client/public/chars/splash splash   # select-screen portrait (spy.py likewise)
$B -b -P tools/props/props.py       -- apps/client/public/props          # statues, wells, crystals, campfires…
$B -b -P tools/props/walls.py       -- apps/client/public/walls          # tall wall tileset (stone/vault/timber/rock × h/v)
```

Sprite-direction calibration is settled: dir 0 = south/front, dir 2 = east (`dirIndex` in `spriterig.ts`) — judge from a *run* frame, never a static profile.

### Dev knobs (env vars for the server)

| Var | Default | Meaning |
|---|---|---|
| `REVEAL_SECS` | 12 | Multiplier reveal length |
| `SCOUR_SECS` | 900 | The Scour (no exit; respawns allowed) |
| `FINAL_SECS` | 300 | The Final Five (death is final) |
| `BUY_IN` | 5 | Play-money tier |
| `MIN_HUMANS` | 1 | Humans required to start |
| `LOBBY_SECS` | 5 | Wait after min humans reached |
| `BOTS` | 1 | `0` disables bot fill |
| `PORT` | 2567 | WS port |

## Layout (per docs/04)

```
packages/sim         shared deterministic simulation — the single source of game rules
  constants.ts       timings, class/weapon/ability stats, manifest shares
  odds.ts            multiplier table v1 + Angel of Time table, rejection sampling
  rng.ts             HMAC-DRBG seed streams + commit/derive helpers
  manifest.ts        pool → items (30% Crown / 30% Artifacts / 40% smalls + pity)
  map.ts             THE MANOR OF AURUM — generated room plan, secret/cracked walls, all spot data
  sim.ts             createMatch / step / intents — phases, combat, abilities, inventory, respawns
  bots.ts            practice bots (skip deep zones; play-money only)
apps/gameserver      Colyseus room: 20Hz authoritative tick, schema mirror, bot fill
  abilitycheck.ts    the 109-assertion mechanics test
apps/client          Vite + PixiJS 8: y-sorted tall-wall renderer, TrueSight fog, lighting,
                     sprite rigs, procedural WebAudio, DOM HUD (select, bag grid, spellbook…)
tools/character      Blender pipelines: warrior.py, spy.py (sprite banks + splash portraits)
tools/props          props.py (environment set), walls.py (tall wall tileset)
```

## Gotchas

- **This repo lives on `/mnt/c` (WSL drvfs): no file events.** Vite uses `watch.usePolling` (already configured). `tsx watch` does NOT poll — **restart the game server after sim/server changes**.
- **Restart the server by killing the whole tree**, not just the port holder: `pkill -f 'tsx watch src/index.ts'; pkill -f 'npm run dev:server'` then `npm run dev:server` — otherwise orphan watchers pile up.
- Node 18 (Vite pinned ^5), npm workspaces (no pnpm). Colyseus schema uses `defineTypes` + explicit constructors (tsx decorator semantics).
- Client mana costs in `apps/client/src/abilities.ts` mirror `packages/sim/src/constants.ts` — change both.
- Map geometry: walls are generated from the room plan in `packages/sim/src/map.ts`; secret/cracked slots must be carved out of the plan (the `carve()` pass handles it). The open test arena for sim tests is the Great Hall interior (52–80, 52–76).
- Debug hook in the browser console / e2e scripts: `window.__sne.net.state()`.

## Honest current simplifications

- Fog of war is **client-side only** — the server still syncs full state. Server-side interest management is the real-money anti-cheat item (docs/06 §2).
- The "VRF" is local randomness standing in for ORAO; seeds/commits use the real construction but nothing is published.
- No monsters, no reconnect UI; bots don't fight back; enchanted blades differ only in damage + glow (no elemental effects yet).
- No diagonal walls (collision is axis-aligned); spy has no enchanted-blade sprite banks (falls back to plain greatsword in hand).
