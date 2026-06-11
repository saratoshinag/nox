# 00 — Overview

## Vision

A game you can explain in one sentence — *"buy in for five bucks, loot a living fantasy vale with nine other players, and get out through the Gates with real money"* — that produces moments worth clipping every few minutes. The product is not an MMO, not a metaverse, and not a token. It is a tight, repeatable, 20-minute gambling-adjacent sport with ten players, real stakes, provable odds, and a world that speaks.

The nearest ancestors each contribute one organ:

- **Poker Spin & Go** — the lottery reveal, the rake model, and the lesson that *liquidity is the moat*.
- **Nox / classic isometric ARPGs** — readable top-down combat a new player understands in 30 seconds: right-click move, left-click attack, five buttons.
- **Extraction games (Tarkov, Dark and Darker)** — loss aversion as the core emotion: nothing is yours until you walk it out — and here, nobody walks out before the Gates open.

## Design pillars

1. **The Reveal is the product.** The multiplier moment gets the largest single art/audio/juice budget in the game. If players clip nothing else, they clip this — until the Angel of Time exists.
2. **Twenty minutes, no dead air.** Queue → reveal → a 15-minute scour with rising dread → the Final Five → results. Every minute must either pay, threaten, or inform; pacing is the #1 thing M0 playtests exist to prove.
3. **The world speaks — listening is the skill.** Audio is gameplay information first and atmosphere always: cozy melodic exploration music, wind through the pines, waterfalls that crash *and conceal*, wolves that howl when they hunt, horns when treasure is claimed. Floor low, ceiling sideways: a poker player who has never played an ARPG must be dangerous within an evening — by learning to read the vale's sights and sounds.
4. **Real stakes, honest odds.** The multiplier distribution is published and pinned on-chain; the rake is stated; the multiplier, the loot, the Gates, and the Angel of Time are all verifiable. We never rely on player confusion for margin.
5. **The server holds the truth.** The client is a renderer. No gameplay fact lives client-side that the player shouldn't know — anti-cheat by information architecture, not by kernel driver.
6. **Smallest game that proves the loop.** One vale, two classes, two buy-in tiers, ten players. Everything else is post-validation.

## The loop (economic view)

```
deposit USDC ──▶ ledger balance ──▶ buy-in ($1/$5)
                                        │
                           10 players matched, buy-ins locked
                                        │
                          on-chain VRF rolls multiplier M (8x–1000x)
                                        │
                        prize pool = M × buy-in → converted to loot manifest
                                        │
                       loot scattered by committed seed across the Vale
                                        │
        15:00 locked-in scour ──▶ THE FINAL FIVE (4 of 7 Gates open) ──▶ 0:00
                                        │                                 │
                              extract via a Gate (8s channel)    Angel of Time roll
                                        │                        (40%: +5–30s grace)
            extracted loot credits at face USDC value ──▶ ledger ──▶ withdraw
            unextracted loot value ──▶ progressive jackpot reserve (not house P&L)
            house revenue = published rake (~7.2%), embedded in the multiplier EV
```

## Player fantasy and audience

**Fantasy:** *I read the vale better than nine other people, walked out rich, and I have the clip.* The dominant emotions are wonder, greed, dread, and relief — in that order, every match.

**Audiences, in priority order:**
1. **Gamba-curious gamers** — poker, fantasy sports, and case-opening audiences who want agency over their variance.
2. **Extraction-game players** who want the Tarkov adrenaline arc in a committed but bounded 20 minutes.
3. **Crypto-native players** — smallest group, loudest early adopters; they validate rails, not retention.
4. **Streamers/creators** — not an audience but the distribution channel. Every design choice (player crests, the Reveal, the aura, the countdown, the Angel of Time, the announcer) is also a broadcast feature.

## MVP definition

**In scope:**
- 10-player FFA, $1 and $5 tiers, one large multi-biome map (the Vale), two classes (Spy, Warrior), 6 findable abilities, 5 monster types + 1 mini-boss
- The Reveal with full juice; the Final Five gate system; the 2-minute warning; the Angel of Time; death-bag looting
- The living soundscape: zone audio beds, audio masking, treasure announcements, positional information audio
- Desktop browser client (<3s to playable), play-money mode with labeled bots
- USDC deposits/withdrawals via audited vault program; embedded wallets; sponsored gas
- Provably fair multiplier (VRF) + committed match seed covering loot, Gates, and the Angel of Time; public /verify page
- Anti-collusion matchmaking, ledger + treasury controls, KYC tiers, geo-fencing
- Post-match share card; basic telemetry and replay capture

**Explicitly out of scope (post-validation):**
- Duos/squads, second map, third class, ranked/MMR
- Progressive jackpot *feature* (the reserve accrues from day one; the feature ships later)
- Marketplace, cosmetics, NFTs, native token, USDT
- Mobile, downloadable client, open replay verifier (replay *capture* is MVP; public verification of 100x+ matches is the bridge)
- In-match voice/chat (emotes + pings only — also a moderation/collusion surface we defer)

## Success gates and kill criteria

Measured on play-money cohorts at M1, re-measured with real money at M3:

| KPI | Gate | Kill signal |
|---|---|---|
| D1 retention | ≥ 35% | < 20% after two tuning cycles |
| D7 retention | ≥ 15% | < 7% |
| Matches per session | ≥ 2 | < 1.5 |
| Requeue within 60s of death | ≥ 50% | < 30% (death feels bad, not moreish) |
| Match completion (no ragequit/disconnect) | ≥ 93% | < 88% |
| Realized rake vs designed (M3) | within ±1pt of 7.2% | sustained deviation = economy leak or fraud |
| Flagged-collusion match rate (M3) | < 2% | > 5% with detection still immature |

The M0/M1 gates exist so that **no chain, audit, or licensing spend happens until the fun is proven.** If the scour drags or the Final Five fizzles with greybox art and fake money, real money will not save it.

## Why past attempts in this niche failed (and our answers)

| Failure mode | Example pattern | Our answer |
|---|---|---|
| Token-first, game-second | P2E titles whose "earn" was emissions, collapsing with the token | No token. Revenue is rake on a zero-sum player pool, like poker. |
| No fun under the finance | RMG wrappers on shallow games | M0 fun gate before any money exists |
| Fraud ate the pool | Bots/collusion made human play -EV | 10-player lobbies dilute teaming; economic forensics as a first-class system ([06](06-security-anticheat.md)) |
| Regulatory ambush | "It's skill-based" until a regulator disagreed | We assume it's gambling and plan licensing ([07](07-compliance.md)) |
| Crypto UX walled the garden | Seed phrases + gas before first match | Email-login embedded wallets, sponsored gas, play-money first match in <60s |

## Glossary

- **Tier** — buy-in level of a queue ($1, $5).
- **M / the multiplier** — VRF-rolled factor applied to one buy-in to size the pool (8x common, 1000x jackpot).
- **The Reveal** — the pre-match multiplier animation all ten players watch.
- **Manifest** — the deterministic conversion of pool value into loot items and placements.
- **The Vale** — the map: one large, multi-biome fantasy landscape with the Sunken Vault at its heart.
- **The Final Five** — the last 5:00 of the match, when 4 of the 7 Gate sites open for extraction.
- **The Angel of Time** — the seeded 40% chance of a 5–30s grace period when the timer hits zero.
- **Extraction efficiency** — % of pool value actually extracted in a match (tracked KPI).
- **Cluster** — a set of accounts linked by device/IP/funding ancestry; the unit of anti-collusion matchmaking.
- **Hold** — total player money retained by the system; designed to equal the rake, with unextracted value routed to the jackpot reserve instead of house P&L.
