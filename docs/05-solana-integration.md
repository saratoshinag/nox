# 05 — Solana Integration

## 1. Custody model (the brief's core open question)

**Chosen: pooled program vault + internal ledger ("custodial-lite").** One audited Anchor program holds all player USDC in a PDA-owned token account; balances and match flows live on the off-chain double-entry ledger ([02 §6](02-economy.md)); deposits and withdrawals are the only player-facing on-chain events.

| Model | Verdict | Why |
|---|---|---|
| **Pooled program vault + ledger** ✅ | MVP choice | Instant, free buy-ins (no per-match txs or signing friction); one small auditable program; supports sponsored-gas UX. Cost: players trust the operator between deposit and withdrawal — mitigated by on-chain caps, multisig, proof-of-reserves, and the fact that *gameplay outcomes are operator-trusted anyway* (no custody model fixes that). |
| Per-match escrow PDAs (non-custodial) | Phase 2, high-stakes tiers first | Each buy-in is an on-chain tx into a match PDA released by result attestation. Trust-minimizes custody but: 3 wallet signatures + confirmations before every match (UX/latency), and the "oracle" reporting results is still the game server — it reduces custody risk, not trust in outcomes. Worth doing once stakes justify it. |
| Omnibus CEX-style wallet (no program) | Rejected | Simplest to build, worst on every axis we care about: no on-chain caps, no programmatic controls, weakest fairness story. |

Regulatory note: holding player funds has MSB/VASP implications analyzed in [07 §6](07-compliance.md) — custody design and licensing strategy must be finalized together with counsel.

## 2. The vault program (Anchor)

Deliberately small — the entire attack surface for real money:

**Accounts**
- `Config` PDA: admin = Squads multisig; backend co-signer pubkey; odds-table hash + version ([03 §6](03-provably-fair-rng.md)); per-tx / rolling-daily withdrawal caps; paused flags (deposits / withdrawals / commits independently).
- `Vault` PDA + USDC ATA: the pooled funds.
- `MatchRecord` PDA per match (closeable after a retention window to reclaim rent): seed hash, table version, VRF account reference, status (committed / settled / voided), results hash, payout summary hash.
- `WithdrawalWindow` PDA: rolling 24h withdrawal accumulator enforcing the daily cap on-chain.

**Instructions**

| Ix | Signers | Notes |
|---|---|---|
| `initialize / set_config` | multisig | Caps, co-signer rotation, table re-pin, pause switches |
| `deposit(amount)` | user | USDC transfer in; event → Helius webhook → ledger credit at finalized commitment |
| `withdraw(amount, nonce, expiry)` | user **+ backend co-signer** | Program enforces caps + pause + nonce uniqueness; backend signs only after risk checks pass ([06 §8](06-security-anticheat.md)) |
| `commit_match(match_id, seed_hash, table_version)` | backend | Pre-reveal commitment ([03 §2](03-provably-fair-rng.md)) |
| `settle_match(match_id, seed, results_hash, payout_summary_hash)` | backend | Reveals seed; payouts themselves are ledger entries, not transfers |
| `void_match(match_id, reason)` | backend | Refund record per abort policy |
| `attest_reserves(ledger_liabilities_total)` | backend | Daily: program logs vault balance vs reported liabilities (§4) |
| `sweep_to_cold(amount)` | multisig | Treasury management ([02 §7](02-economy.md)) |

Defense-in-depth intent: even a fully compromised backend signer cannot drain the vault faster than `per-tx cap × daily cap`, cannot move funds anywhere but user-initiated withdrawals to the user's own wallet, and cannot touch the cold balance. Compromise of the multisig is the catastrophic scenario, handled by Squads policy (threshold, hardware keys, timelocked config changes).

## 3. Wallets and the no-crypto-feeling UX

- **Embedded wallets (Privy)** — default path: email/social login creates a Solana wallet the user never has to think about; exportable later (their keys, our UX). Session signing happens server-coordinated with user approval UX, no extension required.
- **wallet-adapter** for natives: Phantom / Solflare / Backpack, SIWS for auth.
- **All gas sponsored.** A fee-payer relayer (rate-limited per account/cluster, kill-switchable) pays SOL fees for deposits and withdrawals. **Players never hold, see, or are asked for SOL.** Sponsorship cost ≈ $0.001–0.01/tx — noise next to VRF costs ([03 §9](03-provably-fair-rng.md)).
- Deposit UX: show address + QR for transfers from exchanges (most newcomers' actual path), with in-app guidance; on-ramp widget (e.g. card → USDC) is a fast-follow, gated on compliance review.

## 4. Proof of reserves

Daily `attest_reserves` writes (vault balance, reported total liabilities) on-chain; a public dashboard charts both lines plus the reconciliation state. Invariant: **vault ≥ user liabilities + hoard reserve** at all times ([02 §6](02-economy.md)). Any drift pauses deposits/withdrawals automatically and pages on-call. This is cheap to build and is the single most credible trust artifact a custodial-lite operator can publish.

## 5. Key management

- Backend co-signer + rng orchestration keys: KMS/HSM-backed (or Turnkey), per-environment, rotated; signing service exposes *policy-checked intents only* (never raw signing).
- Admin: **Squads v4 multisig** (3-of-5: founders + independent), hardware-keyed, timelock on config changes.
- Match seeds S: generated and held in the signing service until reveal; never touch application logs.
- Full runbook: rotation cadence, compromise procedures, who can hit which kill switch ([06 §9](06-security-anticheat.md)).

## 6. Indexing and reconciliation

- Helius webhooks for vault events (deposits, withdrawals, attestations) → economy module; finalized commitment before credit.
- Hourly reconciliation: on-chain event log ↔ ledger journal ↔ vault balance. Daily attestation (§4). Any mismatch = automatic pause + page ([02 §6](02-economy.md)).
- RPC: Helius primary, fallback provider configured; all chain reads idempotent and replayable from slots.

## 7. Audit and release gating

- **No mainnet funds before an audit** of the program + signing service by a Solana-native firm (OtterSec / Neodyme / Zellic); scope is small — budget $25–60k, 3–5 weeks calendar ([09](09-roadmap-team-budget.md)).
- Anchor test suite + fuzzing on caps/nonce/pause logic; localnet integration tests in CI; devnet soak through M1–M2 ([09](09-roadmap-team-budget.md)).
- Post-audit: modest bug bounty (e.g. Immunefi listing) before public beta.

## 8. Costs (chain ops)

| Item | Per unit | Notes |
|---|---|---|
| VRF roll | ~0.001 SOL | Largest line; shared rounds amortize it ([03 §9](03-provably-fair-rng.md)) |
| commit + settle txs | ~$0.01/match | Merkle-batch at volume |
| Deposit/withdrawal sponsorship | ~$0.001–0.01/tx | Rate-limited |
| MatchRecord rent | ~0.002 SOL, reclaimed on close | Close after 90-day retention |
| Helius / vendors | $200–500/mo at MVP | Scales with webhooks/reads |

## 9. Explicitly deferred (and why)

- **Native token** — regulatory risk, speculation distraction, and the P2E death pattern ([00 §Why past attempts failed](00-overview.md)). Revenue is rake; USDC is the unit of account.
- **NFT loot** — items are fungible USDC values; NFTs add marketplace, custody, and securities/AML questions for zero MVP gameplay value.
- **USDT** — fast-follow only if user demand is real; one more mint to support everywhere.
- **Per-match escrow** — phase 2 for high-stakes tiers (§1).
- **MagicBlock ephemeral rollups / fully on-chain gameplay** — interesting if the "fully on-chain game" narrative ever becomes commercially relevant; our fairness story ([03](03-provably-fair-rng.md)) covers the chance elements without it.
