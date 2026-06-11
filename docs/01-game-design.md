# 01 — Game Design

All numeric values are first-pass tuning targets for M0/M1 playtests, not commitments. Where a value is load-bearing for the economy (timings, pool splits), it is cross-referenced to [02 — Economy](02-economy.md).

## 1. Match flow

```
QUEUE ─▶ LOBBY LOCK (10 players, buy-ins held) ─▶ THE REVEAL (≤45s) ─▶ 20:00 MATCH ─▶ RESULTS
                                                                          │
                                              0:00–15:00 THE SCOUR (no way out)
                                              15:00 THE FINAL FIVE (Gates open)
                                              18:00 TWO-MINUTE WARNING
                                              20:00 ANGEL OF TIME roll → end
```

| Time | Beat |
|---|---|
| −0:45 | Lobby locked. Ten players, ten fixed crests (color + sigil). Buy-ins moved to in-match hold. VRF requested. |
| −0:30 | **The Reveal**: multiplier animation (spec in [08](08-art-audio.md)). Pool counter rolls up. Loot manifest preview: "The Vale holds **$40.00**: 1 Crown, 4 Artifacts, 19 Relics" (an 8x roll at the $5 tier). Item locations are *not* shown. |
| −0:10 | Class confirm (Spy/Warrior, switchable until drop), controls reminder overlay. |
| 0:00 | **The Scour begins.** Players spawn at ten perimeter glades, each with a guaranteed low-value loot pocket nearby (pity floor, [02 §3](02-economy.md)). **There is no way out until the Gates open** — for fifteen minutes, everything anyone carries is at stake. |
| 0:00–15:00 | Explore the Vale, fight monsters, open chests, hunt aura-glowing players, learn the soundscape. The full map stays open the entire match — no shrinking zone, ever. |
| 15:00 | **The Final Five.** Horns sound across the Vale; the match seed lights **4 of the 7 Gate sites** with sky-beacons ([03 §4](03-provably-fair-rng.md)). Extraction is now possible: 8s channel at any lit Gate. |
| 18:00 | **Two-minute warning.** Three deep bell tolls; a large countdown takes the top of every screen; the music shifts to the endgame layer ([08 §6](08-art-audio.md)). |
| 20:00 | **The Angel of Time** (§9). A seeded roll: 60% — a single final bell, and the Vale claims everyone still inside; 40% — *lightning splits the sky, a blinding golden flash, choir over thunder* — and a grace period of 5–30 seconds is granted to every survivor, Gates still live, countdown pulsing. One roll per match, no second angel. |
| End | Unextracted players die; their loot value routes to the jackpot reserve ([02 §4](02-economy.md)). Results: per-player extracted value, kills, ledger credit confirmation, share card, **Requeue**. |

A match ends early only if all ten players are dead or extracted. Total session including reveal and results: **~22 minutes**.

## 2. Controls and HUD

| Input | Action |
|---|---|
| Right click | Move to point (click-to-move, Nox convention) |
| Left click | Basic attack (auto-pathing into range) |
| A S D F G | Abilities 1–5 |
| Space | Snap camera to character |
| Tab (hold) | Match info: pool, manifest remaining, Gate states, timer, **alive counter** |
| 1–4 | Emotes/pings (the only communication channel — no chat, see [06](06-security-anticheat.md)) |

Camera: fixed-angle isometric, slight mouse-edge nudge, no rotation (readability and parity).

**Information UI is deliberately sparse:** an alive counter ("7 remain") but **no kill feed** — deaths are known only by the alive counter ticking and by what you hear. Who died, where, and who's rich is information you earn with your eyes and ears.

## 3. The map — "The Vale of Aurum"

One handcrafted, multi-biome landscape, ~450m across (~90s corner-to-corner at base speed) — sized so ten players can scour for fifteen minutes and still collide where it matters. Fixed layout — players learn it like a poker table — with **seeded random loot, monster, Gate, and Angel placement/rolls** per match ([03](03-provably-fair-rng.md)).

```
   G1●────────[PINEWOOD]────────●G2        ● = Gate sites (7; seed lights 4)
    │    wolves · wind · mist    │         ☼ = healing shrines (3)
 [HOLLOW         ☼          [HIGHLAND      10 spawn glades on the perimeter
  VILLAGE]   ┌───────┐       BARROW]
    │        │SUNKEN │ archers  │
   G7●       │ VAULT │          ●G3
    │        │Warden+│          │
 [MARSHLIGHT │ Crown │     [CASCADE
    FEN]     └───────┘      GORGE]
    │    ☼              ☼  waterfalls·
   G6●──────[THE OLD────────●G4 river roar
              CAUSEWAY]
                 ●G5
```

**Zones (named for callouts, each with its own audio bed — [08 §6](08-art-audio.md)):**
- **Pinewood** — misty forest; wind gusts through the trees; **Dire Wolf packs howl when they hunt** (audible ~40m: someone woke them).
- **Cascade Gorge** — waterfalls and a rushing river; the roar **masks footsteps and chest channels** within it. The quiet player's route is the loud part of the map.
- **Highland Barrow** — ruined cairns held by Skeleton Archers; long sightlines.
- **Marshlight Fen** — slow bog paths, croaking and insect drone, flickering wisps of light over the better chests.
- **Hollow Village** — abandoned hamlet; creaking shutters; dense chest spawns, dense ambush spots.
- **The Old Causeway** — open crossing routes; fast but exposed.
- **The Sunken Vault** (center) — the dungeon heart. The **Vault Warden** guards the **Crown** (~30% of pool). Breaching the Vault is loud and announced (§7).

**Gates:** 7 fixed, learnable sites around and through the Vale; each match the seed lights **4** at 15:00 (count is a tuning lever — fallback is all 7). Closed Gates are visible, dormant stone arches all match: standing near "your" arch at 14:50 and watching it *not* light is part of the drama.

**Vision:** fog of war; vision radius 12m, blocked by walls/cliffs/foliage volumes (line of sight). Unexplored areas dark; explored-but-unseen areas dim. The server only transmits what each client can legitimately see ([04](04-architecture.md)).

## 4. Combat model

- HP: Spy 90, Warrior 120. No mana — all costs are cooldowns.
- Out-of-combat regen: 2 HP/s after 8s without dealing/taking damage.
- **No random crits or dodge rolls.** All in-match chance lives in the seed streams (auditable); combat is deterministic so fights read fairly and replays verify exactly.
- Target TTK with focus: ~4–6s — long enough to disengage with a defensive ability, short enough that third-parties (far more common with ten players) are lethal.
- Monsters deal contact/projectile damage with 0.5–0.8s telegraphs (red decals). PvE exists to make noise, drain HP/cooldowns before PvP, and gate the best loot.

## 5. Classes

### Spy — mobility, information, theft (HP 90, move 5.2 m/s)
Basic: dagger, 8 dmg / 0.5s (16 DPS).

| Key | Ability | First-pass numbers |
|---|---|---|
| A | **Stealth** | Invisible up to 6s; +10% move; breaks on attacking, channeling, or taking damage. 18s CD. Shimmer visible within 3m. |
| S | **Dash** | 6m instant reposition. 8s CD. |
| D | **Smoke Bomb** | 4m-radius cloud, 4s; blocks all vision in/through (including yours). 16s CD. |
| F | **Backstab** | Melee strike, 18 dmg; 36 from behind. 10s CD. |
| G | **Decoy** | Clone walks to target point for 5s, shows your aura tier. 20s CD. |

Playstyle: route fast and quiet (the Gorge is your highway), third-party fights, ambush Gate channels. The Decoy showing a *fake aura* is the class's signature mind game.

### Warrior — frontline control (HP 120, move 4.6 m/s)
Basic: sword, 11 dmg / 0.7s (15.7 DPS).

| Key | Ability | First-pass numbers |
|---|---|---|
| A | **Charge** | Rush 8m; first enemy hit: 15 dmg + 0.75s stun. 12s CD. |
| S | **Shield Slam** | Cone, 12 dmg, **interrupts channels** (chest-opening, extraction, shrine). 9s CD. |
| D | **Whirlwind** | 10 dmg/s in 3m radius for 3s; move at 60% while spinning. 14s CD. |
| F | **Defensive Stance** | 50% damage reduction 3s; cannot attack. 15s CD. |
| G | **Execute** | 20 dmg; 40 vs targets below 30% HP. 11s CD. |

Playstyle: hold the Vault, win committed fights, own a Gate in the Final Five. The extraction-interrupt is the class's signature moment.

## 6. Found abilities (in-match progression)

Six generic ability scrolls spawn from the manifest (~4–6 per match across the Vale). Picking one up opens a 3s choice UI: **replace one of your five slotted abilities** (the 5-slot cap from the brief is preserved — upgrades are trades, not stacking power).

| Scroll | Effect | CD |
|---|---|---|
| Fireball | 25 dmg projectile, 9m | 12s |
| Blink | 8m teleport (passes walls ≤2m thick) | 14s |
| Mend | Channel 2s, restore 30 HP | 20s |
| Bear Trap | Place trap: root 1.5s + 10 dmg | 18s |
| Haste | +40% move speed, 4s | 16s |
| Stone Shield | Absorb next 35 dmg, 6s | 18s |

They create build variety, comeback potential, and "she found *Blink* carrying the Crown at 19:55" stories. Class-flavored rare scrolls (e.g. Fire Whirlwind) are a post-MVP content faucet.

## 7. Loot, inventory, and treasure announcements

- **Item = face USDC value.** The pickup card shows it plainly: *"Gilded Chalice — $3.20."* Tiers are pure value bands with a universal color language: **Trinket** (gray), **Relic** (blue), **Artifact** (purple), **Crown** (orange). Manifest math in [02 §3](02-economy.md).
- **Inventory: 5 slots.** Full inventory forces drop-to-swap decisions across a long scour (greed pressure). No weight, no Tetris.
- Pickups: 1s channel. Chests: 3s channel, audible through walls (~25m), interruptible. The best chests are the loudest.
- **Treasure is news (the user-facing information economy):**
  - **Crown taken** → a thunder-toll heard across the entire Vale + announcer: *"The Crown walks."* From that moment the hunt is on.
  - **Artifact chest opened** → a global chime + zone callout: *"An Artifact stirs in Cascade Gorge."*
  - **Vault breached** → global announce. Relics/Trinkets: local audio only.
- **Carried-value aura**: carrying >10% of pool = faint shimmer visible ≤8m; >25% = **golden aura** visible ≤14m with a soft heartbeat audible nearby. The Crown alone (30%) always glows gold. Rich players become prey without a scoreboard ever saying so.
- **Death drops a bag** with the victim's full inventory; anyone loots it at 2s/item. Bags persist to match end. Killing the Crown-carrier re-triggers the thunder-toll when it's picked up again.
- Extraction converts carried items to ledger credit at face value, atomically, server-side.

## 8. The Final Five (extraction)

- At 15:00: horns, sky-beacons on the 4 seed-lit Gates, map pings. Before this moment **extraction does not exist** — the Scour is a sealed pressure-cooker by design.
- Stand in a lit Gate → **8s channel**. Global klaxon + map ping: *"Crimson is extracting — Gate 4."* Channel cancels on taking damage or moving; re-channel restarts at 0.
- Success: 1.5s ascension VFX (body targetable for the first 0.5s — last-bullet drama), loot credits, player moves to spectate/results.
- Gates are multi-use and never close once lit (gas never eats them — there is no gas). Camping a Gate is legal and *announced by geometry*: everyone knows where the exits are.
- Extracted players may spectate (full map view) or requeue immediately.

## 9. The Angel of Time (0:00)

The signature luck moment, named in-world. At exactly 20:00:

- A roll from the auditable `grace` seed stream ([03 §4](03-provably-fair-rng.md)) decides, **one roll per match, applying to all survivors**:

| Outcome | Probability |
|---|---|
| No grace — a single deep bell, instant end | 60% |
| +5s | 12% |
| +10s | 12% |
| +15s | 8% |
| +20s | 5% |
| +30s | 3% |

- **Grace presentation** ([08 §5](08-art-audio.md)): a lightning bolt splits the sky, a blinding golden flash, choir-over-thunder stinger, 0.5s slow-mo, banner — **"THE ANGEL OF TIME GRANTS +10 SECONDS"** — then the countdown pulses to a heartbeat. Mid-channel extractions continue through the flash; sprinters get their miracle at the threshold. This is engineered to be the most viral clip in the game.
- Design intent: the probabilities make grace a *gift, not a plan* — anyone relying on the Angel dies 60% of the time. Expected added time ≈ 4.9s.
- The roll is fixed at match commit (deterministic from the committed seed + VRF), unknowable to players, and verifiable post-match like every other chance element. Seed custody keeps it unknowable to staff too ([05 §5](05-solana-integration.md), [06 §1](06-security-anticheat.md)).

## 10. Death, disconnects, and edge cases

- **Death:** killer-cam (3s) → death recap (who, with what, what you dropped) → **Requeue** CTA. No respawns; death before 15:00 loses everything carried — that is the Scour's contract. Spectate optional.
- **Disconnect:** 60s reconnect grace (20-minute matches warrant more than the old 30s); the character stands in place, attackable. After grace, the character persists as AFK until killed or match end. Quitting = death where you stand, bag drops. Policy published; replays resolve disputes. Pull-the-cable must never save a full bag.
- **All-extract/all-dead early:** match ends, results immediately.
- **Server crash mid-match:** match voided, buy-ins refunded, multiplier roll consumed and logged as voided on-chain ([03 §5](03-provably-fair-rng.md)). Never re-rolled.

## 11. Monsters

| Monster | HP | Attack | Role |
|---|---|---|---|
| Crypt Rat | 30 | 5 melee | Noise-makers in packs in the Vault and Village |
| **Dire Wolf** | 50 | 9 lunge | Pinewood packs of 3; **howl on aggro, audible ~40m** — a wolf chorus is a player's position broadcast |
| Skeleton Archer | 40 | 8 projectile, 9m | Zone pressure in the Barrow and around Artifact chests |
| Bone Knight | 90 | 12 cleave, telegraphed | Mini-tank guarding Artifact chests |
| **Vault Warden** (mini-boss) | 350 | 25 slam (0.8s telegraph); at 50% HP summons 4 Crypt Rats | Guards the Crown; soloable at ~30s of commitment — loud, long seconds |

Monsters drop Trinket-band loot from the manifest's small-item pool. All aggro is leashed to zones; monsters never path onto Gate pads (only players interrupt players).

## 12. Onboarding and practice

- **First session target: playing within 60 seconds of landing.** Play-money tier is the default tab; email login (embedded wallet, invisible) only when joining any queue; real-money tiers additionally gate on geo/age/KYC tier ([07](07-compliance.md)).
- 2-minute interactive tutorial (move, attack, one ability, open chest, hear a howl, channel a Gate) — skippable, rewarded with play-money balance.
- **Practice mode = play-money tier with labeled bots** filling empty seats (bots are never in real-money matches, [04 §5](04-architecture.md)). It doubles as the liquidity nursery and the streamer-safe mode.

## 13. Shareability features (MVP-cheap, deliberate)

- **Share card** auto-generated at results: multiplier, headline ("Walked out with $312 from a 100x Vale" / "Saved by the Angel of Time"), kill count, 9:16 and 16:9 variants.
- Reveal, Crown-taken, and Angel of Time moments fire browser-side clip markers (MediaRecorder ring buffer, last 30s, "Clip it" button) — local-only at MVP.
- Fixed crests + named zones + announcer + the giant endgame countdown make any stream legible to a first-time viewer in seconds.

## 14. Tuning levers (ranked by expected use)

1. Gate count lit (4 of 7 ⇄ all 7) and Final Five length (controls endgame congestion and camping)
2. Scour length (15:00) and mid-match pacing events (controls dead air — see §15)
3. Aura thresholds and visibility ranges (controls hunting pressure on rich players)
4. Manifest split and item count (controls roam patterns; [02 §3](02-economy.md))
5. Angel of Time probabilities (drama dial; published table change process, [03 §6](03-provably-fair-rng.md))
6. Extraction channel time (8s) (controls Gate-fight length)
7. TTK via HP/damage scalars (controls third-party lethality)
8. Shrine heal value / respawn (controls attrition reset rate)

## 15. Open design questions for playtests

- **Does the Scour hold attention for 15 minutes?** Risk of dead air in minutes 6–12 once nearby loot is cleared. Candidate pacing events if needed: timed Artifact chest unlocks, a wandering treasure-carrier monster, Warden enrage announcements.
- **Mid-match total loss:** with no extraction before 15:00, dying at 14:00 loses everything with nothing banked. That's the intended tension — but watch requeue rates after late deaths specifically.
- **Gate congestion:** do 10 players funneling into 4 Gates make the Final Five a great brawl or a coin-flip mosh? (Gate count lever.)
- **Is the Crown worth contesting at 30% of pool**, or does everyone farm pity loot and leave? (Manifest split lever.)
- Do players understand the aura and the treasure-toll language without tooltips? (It must be folklore, not a tutorial.)
- Does 5-slot inventory feel right across a 20-minute scour, or does it need 6?
