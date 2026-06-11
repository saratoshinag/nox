# 08 — Art & Audio Direction

## 1. Art pillars

1. **Readability is non-negotiable.** Every entity identifiable at a glance at gameplay zoom; combat legible to a first-time Twitch viewer. When pretty fights readable, readable wins.
2. **One juice budget, spent where the money is.** The Reveal and the Angel of Time get AAA-grade polish; grass tufts get "good enough." The polish gradient *is* the art direction.
3. **Value has a universal color language.** Trinket gray → Relic blue → Artifact purple → Crown orange, used identically in chests, item cards, loot beams, auras, and the share card. Players should feel rarity before they read it.
4. **Players are crests.** Ten fixed color+sigil identities (Gold, Teal, Crimson, Violet, Jade, Amber, Cobalt, Rose, Slate, Ivory — each with a distinct sigil), saturated rim-light on characters, used in every announcer line ("Crimson is extracting — Gate 4"). Built for spectation from day one.
5. **A vale worth wandering.** The brief's world is now a *landscape*, not a corridor: each zone must be recognizable from a single screenshot — mist through pines, white water in the gorge, wisp-light over the fen — because zone identity is also gameplay information.

## 2. Style

Stylized painterly fantasy, 2:1 isometric. The Vale reads warm and alive — golden-hour light, deep greens, mist and water — with the Sunken Vault as the dark, torch-lit counterpoint at its heart. Environments stay desaturated *relative to* loot color, player crests, and VFX, which own the saturation budget. Big silhouettes, chunky proportions (Nox-era clarity with modern lighting), no photorealism (cost, readability, timeless screenshots). Cozy on the surface, predatory underneath — the art should make the player relax exactly as much as the design needs them to.

## 3. The Reveal (hero asset #1)

The multiplier reveal is the product's first soul moment, engineered as a ≤15s clip with three acts:

1. **Anticipation (3–4s):** ten player crests slam in; a vertical multiplier wheel spins with rising heartbeat audio; lobby lighting dims. (The wheel is cosmetic theater over an already-determined VRF result and never misrepresents odds; the odds table is one tap away — [07 §7](07-compliance.md).)
2. **The hit (1–2s):** tier-colored impact. 8x–10x: clean stamp, quick. 15x–25x: metal shatter + coin burst. 50x: gold takeover + slow zoom. 100x–250x: slow-mo, vault doors blow open, announcer. 1000x: 6s full-screen legendary cinematic, golden rain, unique leitmotif — seen ~once per 10,000 matches and screenshotted forever.
3. **The stakes (3s):** pool counter rolls up to the dollar figure; manifest preview cards flip ("1 Crown · 4 Artifacts · 19 Relics"); the Vale fades in.

## 4. The Angel of Time (hero asset #2)

The 0:00 grace moment ([01 §9](01-game-design.md)) is the game's second engineered viral artifact — rarer in feel than the Reveal because it only matters when someone is *almost* out:

- **No grace (60%):** one deep bell. Hard cut. The Vale goes dark for those inside. Cold, instant, memorable by absence.
- **Grace (40%):** the sky **splits with a lightning bolt**, a blinding golden flash whites the screen for ~0.3s, a choir-over-thunder stinger hits, 0.5s of slow-mo, then the banner — **"THE ANGEL OF TIME GRANTS +10 SECONDS"** — golden afterglow raining, the countdown re-lit and pulsing with an accelerating heartbeat. Sprinting players crossing a Gate threshold during grace get a unique "graced extraction" results badge and share-card variant.
- Art deliverables: sky-bolt VFX, full-screen flash grade, angel sigil/banner kit, graced-extraction badge, countdown re-light states.

## 5. Asset plan (MVP)

| Set | Contents | Est. external cost |
|---|---|---|
| The Vale | 3 biome tile kits (forest/exterior, gorge/water, crypt interior) + village/fen/barrow dressing sets, 7 Gate arches + beacon states, ~50 props | $20–35k |
| Characters | Spy + Warrior, 8-direction (Spine skeletal — cheap iteration on 10 ability anims each), 10 crest/rim-light variants | $10–18k |
| Monsters | Rat, Dire Wolf, Archer, Bone Knight, Vault Warden (+ telegraph decal kit) | $8–13k |
| VFX | ~20 ability/impact effects, loot beams, auras, Gate beacons, extraction, **Angel of Time sequence** | $8–14k |
| UI kit | HUD (incl. giant 2-minute countdown), item cards, lobby, results, share-card templates (16:9 + 9:16), /verify skin | $5–8k |
| **The Reveal** | Full sequence, all tiers | $5–10k (protected budget) |
| Identity | Logo, palette, type system | $3–5k |

Strategy: marketplace placeholder packs for M0 greybox only (never shipped — visual identity is a trust signal for a money product); one contracted artist or two-person studio across M1–M3 (~4 months, **$60–100k** total, [09 §Budget](09-roadmap-team-budget.md)).

Pipeline: Aseprite/Photoshop + Spine; TexturePacker atlases; naming conventions and atlas budgets enforced in CI (bundle <8MB — biome kits are atlased per zone and streamed after first paint, [04 §3](04-architecture.md)).

## 6. Audio direction — the living soundscape

Audio is a **core pillar** ([00 §Pillar 3](00-overview.md)), not post-production. The Vale is designed to be played eyes-half-closed: every system below is gameplay information wearing atmosphere as a coat.

### 6.1 Mix philosophy
Priority: threat/info sounds > global announcements > UI > music > ambience. The audio system sits inside the security boundary — sounds ship to a client only when legitimately audible ([06 §2](06-security-anticheat.md)).

### 6.2 The two registers
- **Exploration (the cozy register):** warm, melodic, folk-fantasy themes — gentle strings, woodwinds, a music-box motif — ducking automatically near other players so the world itself goes quiet when danger is close (silence *is* the warning).
- **Endgame (the pressure register):** at the 2-minute warning the score shifts — low percussion, rising strings, the countdown bell motif; during Angel grace, a single sustained choir note over heartbeat.

### 6.3 Zone ambience beds (one per zone, [01 §3](01-game-design.md))
- **Pinewood:** wind gusting through trees (gusts dynamically raise the noise floor — *timing a chest-crack to a gust is a real stealth play*), distant wolf howls, creaking boughs.
- **Cascade Gorge:** waterfall roar and river rush — a **masking field** that genuinely suppresses footstep/channel audibility within it; the loud place is the quiet route.
- **Marshlight Fen:** insect drone, croaks, bubbling bog, wisp shimmer-tones over better chests.
- **Highland Barrow:** thin wind, bone-chimes, crow calls.
- **Hollow Village:** creaking shutters, a banging door, rope on wood.
- **The Sunken Vault:** drips, deep stone groans, the Warden's slow breathing — audible from the stairs.

### 6.4 Information audio (the radar)
Positional model: 2D distance falloff + wall/cliff occlusion from sim raycasts + zone masking fields; audible ranges are design data shared with the interest-management layer (chest 25m, footsteps 14m, combat 30m, wolf howl 40m).
- Footsteps class-distinct; chest and Gate channels audible through walls; shrine hums.
- **Monster audio is player intel:** wolf packs howl on aggro — a howl chorus means *someone* is in Pinewood; Warden slams boom across mid-map.
- **Treasure announcements** ([01 §7](01-game-design.md)): Crown taken → Vale-wide thunder-toll + announcer; Artifact chest → global chime + zone callout; Vault breach → global. The economy's biggest events are broadcast as *sound first, text second*.
- Aura heartbeat: a soft pulse audible near a golden-aura player — hunters feel the rich before they see them.

### 6.5 Stingers and announcer
Global stingers: Reveal ramp (tempo scales with tier), Final Five horns, Gate-lit fanfare, extraction klaxon, two-minute bells, the 0:00 bell, **the Angel's choir-thunder**, graced-extraction flourish, jackpot leitmotif. Announcer: sparse, broadcast-flavored, ~35 lines ("The Gates are open", "The Crown walks", "Crimson is extracting — Gate 4", "The Angel of Time smiles"). Doubles as accessibility and stream legibility.

### 6.6 Scope and budget
~6 zone beds, ~70 SFX, ~35 announcer lines, exploration suite (2–3 cozy melodic loops), endgame layer, stinger set, two hero stingers (Reveal, Angel). Howler.js with audio sprites; dynamic ducking rules in the client mixer. External cost **$20–35k** (sound designer + composer + VO session) — deliberately ~2x the original audio budget because audio is now a stated pillar.

## 7. Share card (the static viral artifact)

Auto-generated at results ([01 §13](01-game-design.md)): multiplier tier styling, headline ("Walked out with $312 from a 100x Vale" / "Graced by the Angel of Time — +10s"), crest, kills, pool, QR/link to the match's /verify page — the fairness proof *is* the flex. 16:9 and 9:16 templates from the UI kit.
