# 11 — Build Status (as of 2026-06-11)

What exists in the playable prototype, written for picking the project back up. Run instructions and gotchas live in [DEVELOPMENT.md](../DEVELOPMENT.md).

## The map: The Manor of Aurum

A compact 120×120m **fully-enclosed test map** (the original open 450m Vale is in git history). Nine rooms around a 6m corridor grid, all walls generated from a room/door plan in `packages/sim/src/map.ts`:

| | | |
|---|---|---|
| **Barracks** (timber, venom dagger) | **Armory** (stone, greatsword) | **Cellars** (rock, *deep*: hammer + GroundBreaker tome) |
| **Garden** (hedge maze, Vanish tome, fireflies) | **Great Hall** (columns, statue — open test arena) | **Stores** (packs) |
| **Chapel** (artifact altar, speed boots) | **Vault + inner sanctum** (*deep*: Crown, rucksack, enchanted blade) | **Crypt** (rock, *deep*: artifact, shadow robe) |

- **3 secret walls** (auto-open on touch, auto-close, indistinguishable from neighbors) and **4 cracked walls** (60hp; hammer ×3 one-blow; Charge smashes through; GroundBreaker shatters in radius). Both carved out of the generated plan and synced (`secretsOpen` / `crackedLeft`).
- **Deep zones** (Cellars/Crypt/sanctum): near-black inside, bots refuse to enter — the best loot is humans-only.
- 4 extraction gates at the corridor mouths in the outer ring wall.

## TrueSight fog of war (`apps/client/src/fog.ts`)

220-ray visibility polygon from the player against all walls (including closed secrets / intact cracked — breaking a wall permanently changes sightlines). Lighting, ambient, and every light source are clipped to the polygon; unseen space is black; players, decoys, and ground items without line of sight don't render, on-screen or on the minimap. Door gaps spill light in wedges, exactly like Nox. **Client-side only** — server interest management is still the M-real-money anti-cheat item.

## Rendering

- **Y-sorted world**: tall Blender-rendered wall pieces (stone/vault/timber/rock) with tops + faces occlude players who walk behind them; props, loot, gates, and rigs all share one depth-sorted layer.
- **Pre-rendered characters** (the Nox pipeline, `tools/character/*.py`): 8 directions × idle/run/swing, per-weapon body banks (swings carry the real blade — stab/slice/overhead per weapon), team-color mask layers, crest tinting. Warrior + Spy models; splash portraits for the select screen.
- Lighting engine (multiply canvas): torch pools, crystal/mushroom glow, campfires + embers, enchanted-blade auras, cave darkness, Angel flash. Long directional shadows on everything. Black void beyond the outer walls.
- Procedural everything else: zone floor tiles with organic jittered edges, canvas trees with walk-under canopies, WebAudio music (explore / Final Five / grace) and ~40 synthesized SFX.

## Systems

- **Movement**: Nox steering (hold-RMB toward cursor, no pathing), full speed always, walls slide/pin.
- **Combat**: directional melee, point-blank always hits, weapon range ladder (sword < hammer < greatsword), per-weapon attack rates and animations. Kill feed with weapon/ability attribution (Tab = scoreboard).
- **Warrior**: Charge (locked dash, 80 dmg, stun on miss), Harpoon (hook + reel with whip physics, drag on the catch), War Cry (AOE stun, cancels channels, reveals cloaks). Tome: **GroundBreaker** (leap → tunnel → random emerge).
- **Spy** (mana-fueled; 1.2/s regen + blue potions): Shadow Cloak, Pickpocket (victim notified 2.5s late), Smoke Bomb (snaps harpoons, drops locks). Passives: backstab ×2 (×2.5 from cloak), silent feet. Tome: **Vanish** (long cloak + a running decoy). Spy loot: Poison Dagger (crippling slow + DoT), Boots of Speed, Robe of Shadows.
- **Inventory**: Tarkov grid (items have footprints; crown 3×2), backpack upgrades (satchel→pack→rucksack) that swap/spill, V quick-loot mid-run, right-click drop. Equipment panel (armor slots scaffolded), Spellbook with drag-and-drop ability binding.
- **Class-locked gear**: heavy steel = warrior; venom dagger + spy armor = spy. One seeded enchanted greatsword (fire/ice/storm/venom) per match in the sanctum.
- **Respawns**: die in the Scour → back in 5s at a seeded spot ≥22m from the living, max HP & mana ×0.9 per death (floor 60%); bag/great-weapon/pack drop at the corpse. **Once the Final Five starts, death is final.**
- Economy unchanged from docs/02: provably-fair multiplier → manifest → extraction; simcheck asserts the settle identities every run.

## Test coverage

`npm run abilitycheck` = 109 deterministic sim assertions (combat math, every ability, stealth rules, inventory grid, pack swaps, class locks, poison, respawn penalties and the Final Five cutoff, secret/cracked walls). Plus `simcheck` (economy), `smoke` (ws e2e), `typecheck`.

## Next candidates (in rough priority)

1. **Playtest the Manor with 2+ humans** — room sizes, corridor widths, door placement are one-line tweaks in the plan; the fog/stealth/secret-wall interplay has only been tested solo.
2. **Server-side interest management** — make the fog authoritative (anti-cheat; required before any competitive play).
3. **Monsters + waypoint ambient creatures** — PvE guarding deep loot; the deferred "aliveness" item.
4. **Elemental effects** for the enchanted blades (burn/slow/chain/stack) on the poison-status plumbing.
5. **Armor itemization** for the scaffolded Head/Bracers/Hands/Legs slots.
6. Diagonal walls (stepped collision under angled sprites), atlas-packing the ~2,800 sprite PNGs, death/channel animations, reconnect UI.
7. Scale the Manor's room-grammar up to a full-size map once the test map feels right.
