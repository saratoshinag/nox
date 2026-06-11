# 02 — Economy

## 0. Principles

1. **The house edge lives in one place** — the published multiplier distribution. Everything downstream (loot, PvP, looting kills) is zero-sum among players.
2. **No hidden hold.** Unextracted loot value does *not* become house revenue; it accrues to a labeled jackpot reserve. The realized hold should equal the published rake, and we publish the stats proving it.
3. **Exposure is capped before it is earned.** Tiers unlock as the treasury can absorb their worst case.
4. **Every number here is simulated before it is shipped** (§9).

## 1. Correcting the original brief's multiplier model

The brief: multiplier applied to the **total pool**, "2x (common)". A 2x-minimum on the pool pays ≥ 200% of revenue on every common match — insolvent regardless of how rare the big multipliers are.

**Model used instead (poker Spin & Go convention):** the multiplier applies to **one buy-in**. With **10 players**:

```
collected = 10B        pool = M × B        rake = 1 − E[M]/10
```

The common multiplier becomes **8x** (pool = 80% of collected — the same "common spin" economics as poker's 2x on 3 buy-ins), and the spread plus the rare giant rolls are funded by it. The excitement curve survives intact: an 8x floor *sounds* generous, mid rolls are frequent, and the 1000x jackpot is real.

## 2. Multiplier distribution (launch values, table v1)

| M | P(M) | Cumulative | Contribution to E[M] | Pool at $1 | Pool at $5 |
|---|---|---|---|---|---|
| 8x | 85.34% | 85.34% | 6.8272 | $8 | $40 |
| 10x | 9% | 94.34% | 0.90 | $10 | $50 |
| 15x | 3.5% | 97.84% | 0.525 | $15 | $75 |
| 25x | 1.4% | 99.24% | 0.35 | $25 | $125 |
| 50x | 0.5% | 99.74% | 0.25 | $50 | $250 |
| 100x | 0.2% | 99.94% | 0.20 | $100 | $500 |
| 250x | 0.05% | 99.99% | 0.125 | $250 | $1,250 |
| 1000x | 0.01% | 100.00% | 0.10 | $1,000 | $5,000 |

- **E[M] = 9.2772** → expected payout per match = 9.2772B against 10B collected → **effective rake ≈ 7.2%** (poker Spin & Gos run ≈ 7%).
- 1000x = **1 in 10,000 matches**; 100x+ = 1 in ~385; 25x+ = 1 in ~46 — a nightly player sees a "big vale" regularly; the jackpot stays news.
- Break-even check for a player: at 10x+ (14.66% of matches) the pool exceeds total buy-ins — roughly 1 match in 7 is a "positive-sum vale," a marketable, true statistic.
- The table is versioned JSON whose SHA-256 is pinned on-chain ([03 §6](03-provably-fair-rng.md)); changing the odds silently is cryptographically detectable.
- Tier roadmap: $1 and $5 at launch. $10 unlocks when the variance reserve covers it (§7), $25 after; a $25 tier makes the headline jackpot **$25,000**. A 10000x micro-band (1 in ~200k) is a v2 candidate once reserves exceed $250k — it would put a $50,000 roll in a $5 lobby.

## 3. Loot manifest (pool → items)

Deterministic function of (pool P, stream seed) — fully recomputable by anyone after the match ([03](03-provably-fair-rng.md)).

**Value split:**

| Band | Share of P | Items | Placement |
|---|---|---|---|
| **Crown** (orange) | 30% | 1 | Always the Sunken Vault, behind the Warden |
| **Artifact** (purple) | 30% | 4 × 7.5% | Zone chests (Pinewood / Gorge / Barrow / Fen / Village / Causeway — seed picks 4 zones) |
| **Relic** (blue) + **Trinket** (gray) | 40% | 18–30, value-weighted random | Scattered chests, monster drops, pity pockets |

**Rules:**
- **Pity floor:** each of the 10 spawn glades holds small items totaling ≥ **0.1B** (e.g. $0.50 at the $5 tier), reachable solo. 10 × 0.1B = 1.0B sits inside the 40% small-item budget at the minimum 8x pool (3.2B) — ~31% of the band, checked by construction, with the remainder scattered.
- Small-item count scales with pool: 8x–10x ≈ 18–22 items; 25x–50x ≈ 24–26; 100x+ ≈ 30 (capped — at giant pools item *values* inflate, so even Trinkets are worth real money and every corner of a 1000x Vale pays).
- Minimum item value $0.05; all values rounded to cents; rounding remainder lands on the Crown.
- Monster drops draw from the small-item budget (a Dire Wolf pack is worth killing; it is also a howling announcement).

**Player EV intuition** (for tuning, not marketing): expected pool per player = 0.928B. A pity-only scour banks ~0.1B plus whatever the Vale yields cheaply; each Artifact is worth 0.075·M·B (0.6B at 8x); the Crown is worth 0.3·M·B — from 2.4B in an 8x match to 300B in a 1000x. The map *is* the pay table.

## 4. Extraction efficiency and where unextracted value goes

- **Extraction efficiency** = extracted value ÷ pool. Tracked per match, published as a rolling stat. Mid-match kills don't destroy value (the killer carries the bag); value is lost only in bags and chests left behind at the end. Design intent: 75–90% — the four lit Gates, the two-minute warning, and the Angel of Time all exist partly to get loot *out*.
- Realized player return = 92.8% × efficiency (e.g. 85% efficiency → 78.9% of buy-ins returned per match). This is the number players actually feel; if efficiency tests low, fix the *game* (Gate count, Final Five length), never by quietly fattening the rake.
- **Unextracted value → "Dungeon Hoard" jackpot reserve**, a labeled liability, not house P&L. The visible Hoard counter is a lobby retention hook from day one; the redemption *feature* (seeding bonus items into future matches or periodic jackpot events) ships post-MVP and needs counsel review ([07](07-compliance.md)) before activation.
- Voided matches (crash, VRF timeout): full buy-in refunds, logged on-chain ([03 §5](03-provably-fair-rng.md)).

## 5. Player money flows

```
USDC (wallet) ──deposit──▶ vault (on-chain) ══credits══▶ ledger: available
   ▲                                                        │ buy-in
   └──withdraw (co-signed, capped)◀══debits══ ledger ◀──────┤ hold: in_match
                                                            ▼
                                          match settle: extracted value → available
                                          house margin; unextracted → hoard reserve
```

- **Deposits:** USDC on Solana only. Credited at finalized confirmation (~seconds). Wallet screened at deposit time ([07 §KYC/AML](07-compliance.md)).
- **Buy-in:** ledger move `available → in_match` at lobby lock; refunded on queue timeout or void.
- **Settlement:** at match end, one atomic journal transaction settles the match. Two per-match identities are asserted in code on every settle: `Σpayouts + hoard_residue = M×B` (the pool is fully accounted for) and `house margin = 10B − M×B` (positive on 8x matches, zero at 10x, negative above; its expectation across matches is the 7.2% rake).
- **Withdrawals:** min $10. Limits by KYC tier ([07](07-compliance.md)): light (email+geo+age): cumulative $500 lifetime withdrawal cap; full KYC: $10k/day standard. Automatic holds: any participant payout from a 100x+ match, any withdrawal > $2k, or any risk flag → manual review queue (target SLA 24h, communicated in-product). Gas sponsored; no withdrawal fees at MVP.

## 6. Ledger design (summary; service detail in [04](04-architecture.md))

Double-entry, append-only journal in Postgres. Accounts: `user:<id>:available`, `user:<id>:in_match`, `house:margin`, `reserve:hoard`, `reserve:variance`, `vault:float` (mirror of on-chain). Every mutation is a journal txn with idempotency key (match_id / deposit sig / withdrawal id). Invariants checked continuously:

1. Σ(all user balances) + reserves + house = vault mirror
2. Vault mirror = actual on-chain vault balance (reconciliation job, hourly + daily attestation, [05](05-solana-integration.md))
3. Per-match settle identities (§5)

Any invariant breach → automatic global pause of new buy-ins and withdrawals (kill switches, [06 §9](06-security-anticheat.md)).

## 7. Treasury and variance reserve

The rake covers jackpots **in expectation**; the reserve covers them **in sequence**.

Worked example — $5 tier at 6,000 matches/month (60,000 buy-ins):
- 1000x hits: Poisson λ = 0.6/month at $5,000 each. 250x: λ = 3/month at $1,250. 100x: λ = 12/month at $500.
- Monthly payout SD ≈ √(0.6)×$5,000 ⊕ √(3)×$1,250 ⊕ √(12)×$500 ≈ √(3.87k² + 2.17k² + 1.73k²) ≈ **$4.8k**; 3σ ≈ $14k.
- **Reserve policy: ≥ max(3σ month, 6 × largest single payout) per active tier** → $5 tier: 6 × $5k = **$30k**; with the $1 tier, **$50k total is comfortable at launch volumes**; scale to $100–250k before unlocking $10/$25 (where a single 1000x is $10k/$25k) or any 10000x band.

Treasury mechanics: hot vault float ≈ 2 weeks of expected payouts + reserve; excess swept weekly to cold (Squads multisig); on-chain per-tx and daily withdrawal caps as a breach backstop ([05](05-solana-integration.md)).

## 8. Promotions and abuse guardrails

- **No deposit bonuses at MVP** — they are the #1 bonus-abuse and AML vector in RMG. First-match-free style promos use play-money only.
- Referral program deferred until cluster detection ([06](06-security-anticheat.md)) is proven against self-referral farming.
- One account per person (ToS), enforced by cluster heuristics; concurrent matches per cluster: 1.

## 9. Simulation plan (pre-launch acceptance)

A Monte Carlo notebook (TypeScript, same code as the manifest implementation) must show, before real money:
- 1M-match runs: realized rake = 7.2% ± 0.2; treasury path never breaches reserve policy at planned volumes (10k paths).
- Manifest sanity: pity floors satisfied at every multiplier; item counts and values within bands; no pool value lost to rounding.
- Sensitivity: rake and reserve under ±20% volume, distribution table v1 vs candidate v2s (incl. the 10000x band).
- Behavioral scenarios with assumed extraction-efficiency curves (60–95%) and Angel of Time outcomes → published expected player ROI per behavior profile (timid / standard / Crown-hunter), used for game tuning, not marketing.

## 10. Tuning levers

| Lever | Moves | Constraint |
|---|---|---|
| Distribution table | Rake, excitement cadence | Republish + on-chain repin, ≥24h notice |
| Manifest split (30/30/40) | Roaming and conflict patterns | Pity floor must fit smalls band at 8x |
| Pity floor (0.1B × 10 glades) | Churn protection vs free-roll farming | Keep < ⅓ of smalls band |
| Gate count / Final Five length | Extraction efficiency, endgame congestion | Efficiency target 75–90% |
| Angel of Time table | Drama vs reliance | Published change process, ≥24h notice |
| Buy-in tiers | Liquidity concentration, exposure | Reserve policy gates unlocks |
| Hold/review thresholds | Fraud surface vs payout friction | Publish SLAs |
