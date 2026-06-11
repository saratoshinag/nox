# Search'n'Earn (working title)

**A 10-player, real-money extraction ARPG on Solana.** Buy in for $1–$5. A provably fair on-chain roll multiplies the prize pool — usually 8x one buy-in, very rarely 1000x. The pool is converted into loot and scattered across a rich fantasy vale. For fifteen minutes there is no way out; then the Gates open for the final five — and when the timer hits zero, only the Angel of Time can save you.

Poker Spin & Go economics × Nox-simple ARPG combat × extraction-game tension, in a browser tab.

---

## The four signature moments

1. **The Reveal.** Ten strangers watch the multiplier wheel together before the match begins. Usually it lands 8x. One match in ten thousand, the screen turns gold and a $5 lobby is suddenly worth $5,000.
2. **The Golden Aura.** Pick up too much of the pool and you start to glow. Everyone in the vale knows someone is rich — they just have to find you before the Gates open.
3. **The Final Five.** At 15:00 the horns sound and four of the seven Gate sites light up. Five minutes, a giant two-minute countdown, and everything you've carried for a quarter of an hour on the line.
4. **The Angel of Time.** The timer hits zero mid-sprint — and a bolt of lightning splits the sky: +10 seconds, granted by chance, verified on-chain. The luckiest, loudest, most clippable moment in the game.

## Core numbers

| Parameter | Value |
|---|---|
| Players per match | 10 (free-for-all) |
| Buy-in tiers at launch | $1, $5 (USDC) |
| Match length | 20:00 (Gates open at 15:00; 2-minute warning at 18:00; ~22 min total session) |
| Multiplier range | 8x – 1000x, applied to **one buy-in** |
| Effective rake | ~7.2% (published distribution, E[M] = 9.2772 on 10 buy-ins) |
| 1000x odds | 1 in 10,000 matches ($5,000 pool at the $5 tier) |
| Angel of Time | 40% chance of a 5–30s grace period at 0:00, rolled from the auditable match seed |
| Platform | Desktop browser (no download, no install) |
| Chain | Solana — USDC only, no token, no NFTs |

## Document index

| Doc | Contents |
|---|---|
| [00 — Overview](docs/00-overview.md) | Vision, design pillars, MVP definition, success and kill gates |
| [01 — Game Design](docs/01-game-design.md) | Match flow, the Vale, classes, loot, the Final Five, Angel of Time, onboarding |
| [02 — Economy](docs/02-economy.md) | Multiplier math, loot manifest, ledger, treasury, withdrawals |
| [03 — Provably Fair RNG](docs/03-provably-fair-rng.md) | VRF + commit-reveal protocol, verification page, abort policy |
| [04 — Architecture](docs/04-architecture.md) | Client, authoritative server, netcode, matchmaking, infra, stack |
| [05 — Solana Integration](docs/05-solana-integration.md) | Custody, vault program, wallets, gas sponsorship, audit plan |
| [06 — Security & Anti-Cheat](docs/06-security-anticheat.md) | Threat model, info hiding, bot/collusion defense, RMG ops |
| [07 — Compliance](docs/07-compliance.md) | Gambling classification, licensing, KYC/AML, geo-fencing, responsible gaming |
| [08 — Art & Audio](docs/08-art-audio.md) | Art direction, the living soundscape, the Reveal and Angel of Time specs |
| [09 — Roadmap, Team, Budget](docs/09-roadmap-team-budget.md) | M0–M4 with gates, hiring plan, budget ranges |
| [10 — Risks](docs/10-risks.md) | Ranked risk register with failure narratives and mitigations |
| [11 — Build Status](docs/11-build-status.md) | **What's actually built** — the playable prototype as of 2026-06-11, test coverage, next steps |

## Brief traceability

Where each deliverable requested in the project brief is answered:

| # | Brief deliverable | Where |
|---|---|---|
| 1 | Core gameplay design | [01](docs/01-game-design.md), [00](docs/00-overview.md) |
| 2 | Technical architecture | [04](docs/04-architecture.md) |
| 3 | Backend architecture | [04 §Meta services](docs/04-architecture.md) |
| 4 | Solana integration strategy | [05](docs/05-solana-integration.md) |
| 5 | Economy design | [02](docs/02-economy.md) |
| 6 | Anti-cheat strategy | [06](docs/06-security-anticheat.md) |
| 7 | Matchmaking system | [04 §Matchmaking](docs/04-architecture.md) |
| 8 | Provably fair RNG system | [03](docs/03-provably-fair-rng.md) |
| 9 | Recommended game engine | [04 §Engine decision](docs/04-architecture.md) |
| 10 | Recommended tech stack | [04 §Tech stack](docs/04-architecture.md) |
| 11 | Art direction | [08](docs/08-art-audio.md) |
| 12 | Audio direction | [08 §Audio](docs/08-art-audio.md) |
| 13 | Development roadmap | [09](docs/09-roadmap-team-budget.md) |
| 14 | Team requirements | [09 §Team](docs/09-roadmap-team-budget.md) |
| 15 | Estimated budget ranges | [09 §Budget](docs/09-roadmap-team-budget.md) |
| 16 | Biggest risks and failure points | [10](docs/10-risks.md) |

And the brief's explicit "questions to solve":

| Question | Answer (short) | Where |
|---|---|---|
| Custody model | Pooled Anchor program vault + off-chain double-entry ledger, multisig admin, daily proof-of-reserves | [05 §Custody](docs/05-solana-integration.md) |
| Wallet integration | Privy embedded wallets (email login) + wallet-adapter; all gas sponsored — players never need SOL | [05 §Wallets](docs/05-solana-integration.md) |
| Smart contract architecture | One small audited vault program: deposit / withdraw (co-signed, capped) / commit_match / settle_match | [05 §Program](docs/05-solana-integration.md) |
| Prize escrow system | Buy-ins held on internal ledger backed 1:1 by the on-chain vault; per-match on-chain escrow deferred to phase 2 | [05](docs/05-solana-integration.md), [02 §Ledger](docs/02-economy.md) |
| Regulatory considerations | This is gambling in most jurisdictions — licensed-operator path, geo-fencing, KYC/AML, responsible gaming | [07](docs/07-compliance.md) |
| Browser vs. download | **Browser for MVP and long-term primary**; desktop wrapper later for creators | [04 §Engine decision](docs/04-architecture.md) |

## One correction to the original brief

The brief applied the multiplier to the **total pool** with 2x as the common outcome — that pays out at least double what was collected on every common match and is insolvent by construction. This design applies the multiplier to **one buy-in** (the poker Spin & Go convention): pool = multiplier × buy-in. With 10 buy-ins collected per match, the distribution starts at 8x (the common roll) and the published odds set the house edge at ~7.2%. Full math in [02 — Economy](docs/02-economy.md).

## Status

**M0 in progress — the greybox prototype runs.** A playable 10-player Vale with the full match arc (Reveal → Scour → Final Five → 2-minute warning → Angel of Time → results), seeded loot manifest, Gates, extraction, combat, and bots. See [DEVELOPMENT.md](DEVELOPMENT.md) to run it locally (`npm run dev:server` + `npm run dev:client`). The M0 question to answer in playtests: *does the 20-minute scour hold attention, and does the Final Five deliver?*

> All figures in these documents are first-pass design values for simulation and playtesting, not commitments. Nothing here is legal advice; gaming counsel is a gating dependency before any real-money operation.
