# 10 — Risks & Failure Points

Ranked by (likelihood × severity) for *this* product. The top four get failure narratives because they are the ways this company actually dies; the rest are managed-by-checklist.

## Risk 1 — Regulatory (existential)

**How it kills:** real-money launch without licensing/geo discipline → payment rails and vendors drop us, platforms ban the content, founders carry personal legal exposure, and any acquirer/investor walks at diligence. Alternatively: we build 10 months assuming a "skill game" theory that no regulator accepts.

**Stance:** assume gambling classification from day zero ([07 §1](07-compliance.md)); counsel engaged at M1 *before* rails are built; play-money gate means the regulated surface doesn't exist until the game deserves it; allowlist geo-fencing; no-US until specifically cleared; the "offshore + VPN" posture is explicitly rejected.

**Leading indicators:** counsel flags the model; Circle ToS conflict ([07 §6](07-compliance.md)); license timeline slipping past M3.

## Risk 2 — Liquidity cold start (sharpened by the 10-player format)

**How it kills:** a lobby needs **ten** concurrent queuers from ten distinct clusters, and each match locks them up for ~22 minutes. Comfortable always-on queues need ~150+ CCU per tier-region — roughly triple what a 3-player format would have needed. 60 concurrent players spread across 2 tiers = three-minute queues → players leave → queues lengthen. Nothing about the game matters if the lobby doesn't fill.

**Stance:** this trade was made deliberately (10 players dilutes collusion and makes a richer world — [06 §5](06-security-anticheat.md)), so the operating model must respect its cost: **scheduled session windows are the launch model, not a growth hack** ([04 §5](04-architecture.md)); effectively one region and two tiers at first; Discord-first community ops with published play times; play-money-with-bots as the always-on nursery so the site never feels dead; real-money queues opened in windows rather than 24/7 at first. Honest metric: CCU and lobby-fill rate per tier-region *during windows*, not vanity DAU.

**Leading indicators:** queue p95 > 90s during scheduled windows; window fill rate declining week-over-week; requeue rate decaying with queue time.

## Risk 3 — The fun doesn't survive contact (design risk)

**How it kills:** three specific failure modes for this format: (a) **the Scour drags** — minutes 6–12 of a 15-minute lockup with nearby loot cleared and no reason to move; (b) **mid-match total loss churns** — with no extraction before 15:00, dying at minute 14 loses everything with nothing banked, and the player closes the tab instead of requeuing; (c) **the Final Five degenerates** — ten players funneling into four Gates becomes either a campfest or a coin-flip mosh. Then retention misses and the whole economic edifice is decoration.

**Stance:** M0 exists *only* to test pacing and the endgame, with kill criteria attached ([09 §M0](09-roadmap-team-budget.md)); pre-identified levers: Scour length, Gate count (4⇄7), Final Five length, pacing events (timed Artifact unlocks, wandering treasure carriers), aura pressure ([01 §14](01-game-design.md)). The treasure-announcement system (Crown toll, Artifact chimes) exists precisely to re-inject objectives into the mid-match. Per-minute engagement telemetry is the dead-air detector ([09 §4](09-roadmap-team-budget.md)). If the format fails twice, we stop — the brief's own goal ("smallest version that proves retention") is the contract.

**Leading indicators:** M0/M1 behavior — per-minute event rates dipping mid-Scour, % matches where players idle near a dormant Gate after minute 10, requeue rate after late deaths vs early deaths, Crown contest rate.

## Risk 4 — Collusion and fraud economics (the ongoing war)

**How it kills:** the 10-player format dilutes the classic duo (20% of a lobby, not two-thirds), but teaming still tilts Gate standoffs, and rings of 3–4 at scale are profitable. Honest players who suspect teaming once don't file a ticket — they quit. Bots that grind +EV at low stakes hollow out the pools. If fraud cost exceeds the 7.2% rake, the business model is arithmetically dead.

**Stance:** prevention in the matchmaker (ten distinct clusters per lobby + jittered assembly, [04 §5](04-architecture.md)), detection in the risk module (co-occurrence, damage asymmetry, funding ancestry, [06 §5](06-security-anticheat.md)), published make-the-victim-whole policy, stakes caps until detection is proven at M3 with an explicit fraud-rate gate ([09 §M3](09-roadmap-team-budget.md)).

**Leading indicators:** flagged-match rate, intra-cluster EV flows, realized rake drifting below design (someone is extracting the difference).

## Risks 5–10 (managed)

| # | Risk | Failure mode | Mitigations |
|---|---|---|---|
| 5 | **Vault/program breach** | Catastrophic fund loss, instant trust death | Minimal program surface + audit + on-chain caps + multisig + hot/cold split + proof-of-reserves + bug bounty ([05](05-solana-integration.md)) |
| 6 | **Economy mispricing** | Insolvent odds (the original brief's draft math was), reserve ruin on jackpot clustering, leaky manifest | Published pinned table, Monte Carlo acceptance ([02 §9](02-economy.md)), reserve policy + tier gating ([02 §7](02-economy.md)), settle identities asserted in code |
| 7 | **Streaming-platform policy** | Twitch tightens further → the organic growth channel closes | Licensed-operator path ([07 §8](07-compliance.md)); play-money mode is platform-safe creator content; Kick fallback; share-card/clip distribution doesn't depend on live platforms |
| 8 | **Crypto UX friction** | Normies bounce at wallet/gas/KYC walls | Embedded wallets, sponsored gas, KYC-at-withdrawal not at first click ([05 §3](05-solana-integration.md), [07 §4](07-compliance.md)); play-money first match in <60s |
| 9 | **Bot arms race at scale** | Good bots in high tiers | Behavioral scoring + review thresholds concentrated where EV is ([06 §4](06-security-anticheat.md)); hardened-client option held in reserve ([04 §1](04-architecture.md)) |
| 10 | **Platform dependencies** | Solana outage (voids spike), USDC depeg/ToS conflict, VRF provider degradation, Privy/Helius/Sumsub outages | Void-and-refund policy ([03 §5](03-provably-fair-rng.md)); provider abstraction + alternates configured; Circle ToS checked at M1; vendor failover in runbooks |

## Kill-criteria recap (the pre-committed stops)

| Gate | Stop if |
|---|---|
| M0 | The Scour drags or the Final Five fizzles after two pacing/map iterations |
| M1 | D7 < 7% after two tuning cycles |
| M2 | Audit reveals architectural (not fixable) flaws; counsel says the model is unlicensable as designed |
| M3 | Fraud > 5% saturated, or stakes collapse retention, or realized rake won't converge to design |

## Open questions (tracked, owner: founder)

1. Which beta market(s) — counsel-led; drives geo allowlist and KYC vendor config.
2. Circle USDC ToS compatibility — checked at M1; fallback is a stablecoin-mix decision.
3. Dungeon Hoard jackpot feature legality per license — before M4 activation.
4. Does the play-money mode itself need regulatory treatment in target markets (simulated gambling rules)?
5. Scour pacing: does the 15-minute lockup need mid-match pacing events, and which? (M0/M1 telemetry.)
6. Gate count and Final Five length: 4-of-7 for five minutes, or wider/longer? (M0 playtests.)
7. Angel of Time probabilities: is 40% grace too reliable to feel miraculous, or too rare to retain hope? (Drama dial; M1 sentiment + clip rates.)
8. Per-match escrow demand: do high-stakes players actually care enough to justify phase-2 non-custodial flows?
