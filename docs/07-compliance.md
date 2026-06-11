# 07 — Compliance & Regulatory Strategy

> This document is design-stage analysis by non-lawyers, written so counsel can react to something concrete. **Engaging specialist gaming counsel is a gating dependency** ([09 M1](09-roadmap-team-budget.md)) before any real-money operation. Nothing here is legal advice.

## 1. What this product is, legally

The classic three-element test: **consideration** (the buy-in) + **chance** (the VRF multiplier sizes the prize; seeded placement distributes it) + **prize** (USDC). That is gambling in most jurisdictions.

**The skill argument does not save us, and we won't pretend it does.** Skill-gaming carve-outs (the Skillz-style model) rely on matched players, identical tasks, and outcomes determined predominantly by skill. Our *combat* is skill, but the multiplier — the headline feature — is pure chance applied to the prize itself. Strategy: **assume gambling classification, build like a licensed operator.** This is also commercially aligned: licensed status is what unlocks payment options, marketing channels, and streaming (§8).

## 2. Phased jurisdiction strategy

| Phase | Money | Footprint |
|---|---|---|
| M0–M2 | Play-money + devnet USDC only | Global availability is defensible (no consideration→prize loop); still 18+, still no dark patterns; counsel review of the play-money mode itself (some jurisdictions regulate simulated gambling) |
| M3 closed beta | Real money, capped stakes, invite-only | Only in permissive licensed markets per counsel; geo-fence everything else — **including the US** |
| M4 public beta | Real money | Same footprint, public; expand market-by-market with counsel |

**Licensing options (counsel to finalize):**

| Route | Cost & time (order of magnitude) | Notes |
|---|---|---|
| **Curaçao (LOK regime)** — likely first | $50–150k incl. corporate structure; ~3–6 months | The crypto-gaming default; post-reform regime has real reporting/RG obligations; credible enough for vendors and streaming |
| Isle of Man / Malta MGA | $250k+; 6–12+ months | Upgrade path for banking credibility and market access |
| Kahnawake | Lower cost | Sometimes paired; counsel call |
| US state-by-state RMG | Years, millions | Not an MVP conversation; the multiplier makes skill-gaming registration inapplicable |

**What we will not do:** the "offshore site + everyone uses VPNs" posture common in crypto casinos. It poisons banking, vendors, app distribution, streaming, and any future fundraise — and it's the pattern regulators are actively hunting.

## 3. Geo-fencing

- IP geolocation (MaxMind) + VPN/proxy/datacenter scoring at session start and at every money action (deposit, buy-in, withdrawal) — not just at signup.
- Cross-checks: KYC document country, payment/wallet heuristics, device locale signals. Disagreements → block + review.
- Blocked-by-default until counsel clears a market; an explicit allowlist, not a blocklist.
- Geolocation evidence retained per money action (license audit requirement).

## 4. Age and identity (KYC tiers)

| Tier | Trigger | Checks | Allows |
|---|---|---|---|
| 0 | Visit | none | Spectate, play-money with bots |
| 1 | Any queue | Email, age attestation, geo pass | Play-money matchmaking |
| 2 | First deposit | Wallet screening (TRM), geo re-check, attest 18+ | Deposit, real-money play, withdraw cumulative ≤ $500 |
| 3 | Withdrawal > $500 cumulative or any risk flag | Full KYC (Sumsub: doc + liveness), sanctions/PEP screening | Standard limits ($10k/day, [02 §5](02-economy.md)) |
| 4 | High volume / >$5k single | Enhanced due diligence, source-of-funds | Raised limits |

Friction philosophy: KYC at *withdrawal*, not at first click — but **screening at deposit** (we'd rather reject illicit funds than hold them).

## 5. AML program

- Wallet screening (TRM/Chainalysis) on every deposit source and withdrawal destination; sanctions (OFAC etc.) screening on identities and wallets.
- Monitoring rules ([06 §6](06-security-anticheat.md)): pass-through (deposit→minimal play→withdraw), structuring under thresholds, cluster mule patterns, dormant reactivation.
- Named compliance officer, written AML policy, suspicious-activity reporting per license obligations, record retention (5y+), Travel-Rule applicability assessed by counsel for our custody pattern.
- No deposit bonuses at MVP ([02 §8](02-economy.md)) — eliminates the classic bonus-abuse/AML hybrid vector entirely.

## 6. Custody / money-transmission analysis

Holding player USDC in an operator-controlled vault ([05 §1](05-solana-integration.md)) raises VASP/MSB-type questions **separate from** the gambling license, varying by our corporate seat and target markets. Counsel deliverable: opinion covering (a) the vault model under the chosen license, (b) whether per-match escrow (phase 2) changes the analysis, (c) stablecoin-specific obligations (Circle's USDC terms restrict gambling use in some contexts — **verify our use case against Circle's current ToS early**; the fallback is a different stablecoin mix, which is a product decision we want forced *before* mainnet, not after).

## 7. Responsible gaming (license-required and right)

- Deposit/loss/session limits (player-set, lowering is instant, raising has cooling-off), reality-check timers with session P&L shown, self-exclusion (per-product and operator-wide), 18+ verification per §4.
- Design honesty: the published odds table, the /verify page, and visible rake ([02](02-economy.md), [03](03-provably-fair-rng.md)) are RG features as much as marketing — no "mystery odds" anywhere in the product.
- Problem-gambling resources surfaced in-product per license market requirements.

## 8. Marketing, streaming, and distribution constraints

- **Twitch:** prohibits unlicensed gambling sites (slots/roulette/dice categories) and link/referral promotion of them — see [Twitch's policy](https://safety.twitch.tv/s/article/Prohibiting-Unsafe-Slots-Roulette-and-Dice-Gambling-Sites?language=en_US) and the [2026 enforcement-note clarifications](https://www.gamegrin.com/articles/twitch-details-enforcement-notes-for-gambling-content-what-changes-for-creators-and-viewers/). A *licensed* operator with compliant presentation has a path; an unlicensed one does not. This makes the license a **growth unlock**, not just legal cover. [Kick remains the permissive fallback](https://practicalwebtools.com/blog/gambling-live-streaming-twitch-kick-guide-2026) but skews the audience.
- **Creator safety valve:** play-money mode is stake-free content any creator can stream on any platform — the Reveal is just as clippable with play chips. Real-money creator programs only in licensed markets, with disclosure requirements baked into contracts.
- Ad networks (Google/Meta) require gambling certification per market — another licensed-path dependency. App stores are moot (web-only, [04 §1](04-architecture.md)).

## 9. Tax and reporting

Player-winnings reporting and operator gaming taxes vary per license/market; counsel + accounting scoping at M2. Product implication now: the ledger must export per-player annual statements ([02 §6](02-economy.md) journal makes this trivial).

## 10. Action checklist

| When | Action |
|---|---|
| M0 | Shortlist gaming counsel (crypto-RMG experience); brief them with this doc set |
| M1 | Counsel opinion: classification, license route, corporate structure, play-money review, Circle ToS check |
| M2 | License application in flight; Sumsub/TRM integrated; geo-fencing live in staging; RG features built; AML policy written, officer named |
| M3 | License/approvals in hand for beta markets; geolocation evidence pipeline verified; enforcement transparency page live |
| M4 | Market expansion cadence; ad-network certification; creator program contracts |
