# 03 — Provably Fair RNG

## 1. Goals and threat model

| Threat | Who benefits | Defense |
|---|---|---|
| Operator biases the multiplier (rolls after seeing who's playing, re-rolls bad outcomes) | House | Buy-ins lock **before** the VRF request; one roll per match_id; voids are refunds, never re-rolls; all on-chain |
| Operator biases loot placement (favors house-friendly accounts) | House / insiders | Seed committed on-chain before the VRF result exists; effective seed mixes both |
| Player predicts loot placement, the lit Gates, or the Angel of Time | Cheater | Seed S is secret until post-match reveal |
| Operator silently changes the odds table | House | Table hash pinned on-chain, versioned, change notice ≥24h |
| Abort bias (void matches heading to big payouts) | House | Voids are on-chain events with published refund policy; void rate is a public stat |
| Modulo bias in mapping randomness → multiplier | House (microscopically) | Rejection sampling (§3) |

**Scope honesty:** this protocol makes the *chance* elements provable — multiplier, loot manifest, placements, monster spawns, the lit Gates, the Angel of Time. It does **not** make combat outcomes trustless: the authoritative server could in principle misreport a fight. Mitigations: deterministic sim + signed replay hashes on-chain at settle, public replay files for every 100x+ match at MVP, and an open replay verifier as the phase-2 bridge ([04 §Sim](04-architecture.md)). We say this plainly on the /fairness page rather than overclaiming "trustless."

## 2. Multiplier protocol (per match)

```
1. LOBBY LOCK      10 buy-ins moved to in_match holds (ledger). Roster frozen.
2. COMMIT          Server generates 32-byte secret S.
                   Tx: commit_match(match_id, H = SHA-256(S ‖ match_id), table_version)
3. VRF REQUEST     Tx: request randomness for match_id (ORAO VRF; Switchboard On-Demand as alternate).
4. FULFILL         VRF posts randomness R on-chain (sub-second to seconds), with proof.
5. REVEAL (UI)     Client animation plays; multiplier = map(R) per §3. Pool = M × B.
6. MATCH           All in-match randomness drawn from K = HMAC-SHA256(S, R ‖ match_id) (§4).
7. SETTLE          Tx: settle_match(match_id, S, results_hash, payout_summary_hash).
                   Anyone can now check SHA-256(S ‖ match_id) = H and recompute everything.
```

Ordering is the security: at step 2 the server cannot know R (doesn't exist), so S cannot be ground against it; at steps 4–6 players cannot know S, so nothing derived from K is predictable. Both parties are committed before either learns anything.

## 3. Mapping randomness → multiplier

- Interpret the first 8 bytes of R as a little-endian u64 `u`.
- Rejection sampling to kill modulo bias: let `LIMIT = floor(2^64 / 10^8) × 10^8`; if `u ≥ LIMIT`, advance to the next 8 bytes of R (VRF outputs ≥ 64 bytes; probability of a single rejection ≈ 5×10⁻¹², of exhausting R ≈ negligible, and the procedure is deterministic either way).
- `x = u mod 10^8`, mapped against the pinned table (v1):

| x in [0 … 10^8) | M |
|---|---|
| [0, 85,340,000) | 8x |
| [85,340,000, 94,340,000) | 10x |
| [94,340,000, 97,840,000) | 15x |
| [97,840,000, 99,240,000) | 25x |
| [99,240,000, 99,740,000) | 50x |
| [99,740,000, 99,940,000) | 100x |
| [99,940,000, 99,990,000) | 250x |
| [99,990,000, 100,000,000) | 1000x |

Band widths are exactly the probabilities in [02 §2](02-economy.md); the table JSON (bands + version + effective slot) hashes to the on-chain pin.

## 4. In-match randomness (commit-reveal stream)

Effective seed: `K = HMAC-SHA256(S, R ‖ match_id)`. Subsystems draw from domain-separated streams: `stream(label, n) = HMAC-SHA256(K, label ‖ counter)` (an HMAC-DRBG; implemented once in the shared sim package and used by server, replay verifier, and the /verify recomputation).

| Label | Decides |
|---|---|
| `manifest` | Item count, values, tier assignment ([02 §3](02-economy.md)) |
| `placement` | Which chest/pocket gets which item |
| `monsters` | Spawn points and pack composition |
| `scrolls` | Which found-abilities spawn where |
| `gates` | Which 4 of the 7 Gate sites light at 15:00 ([01 §8](01-game-design.md)) |
| `grace` | The Angel of Time outcome at 0:00 — grace or not, and its duration ([01 §9](01-game-design.md)) |

Combat itself uses **no randomness** ([01 §4](01-game-design.md)) — a deliberate choice so the provable surface covers all chance in the game.

## 5. Abort and refund policy (published verbatim in-product)

- **VRF timeout (>30s):** match void, all buy-ins refunded, `void_match(match_id, reason)` on-chain. The request is never re-used for another roster.
- **Server crash before settle:** match void, refunds, on-chain void with reason.
- **A revealed multiplier is never re-rolled.** If a 1000x match crashes, it voids and refunds — it does not migrate.
- Void rate is a public rolling statistic; a rising void rate is the visible symptom of abort-bias and we expose it on purpose.

## 6. Odds-table governance

- Table = versioned JSON: `{version, bands[], effective_slot}`. SHA-256 pinned in the program config (multisig-gated instruction).
- Changes: announced ≥24h ahead in-product with both hashes; old table remains valid for matches committed before `effective_slot`.
- Every `commit_match` records `table_version`, so each match is verifiable against the odds in force at its time.

## 7. /verify — the public fairness page

Input: `match_id`. The page (and an open-source CLI doing the same):
1. Fetches `commit_match`, VRF fulfillment, `settle_match` from chain (via public RPC — independently checkable).
2. Checks `SHA-256(S ‖ match_id) = H`; checks VRF proof; checks table_version pin.
3. Recomputes M from R (§3) and the full manifest/placements/lit Gates/Angel of Time outcome from K (§4) using the published sim package.
4. Renders: the multiplier band hit, the regenerated loot map, and the settle identities from [02 §5](02-economy.md).

Every results screen links its own /verify page. For 100x+ matches the replay file is attached.

## 8. Provider choice and fallback

- **Primary: ORAO VRF** — Solana-native, ~0.001 SOL per request, sub-second fulfillment, on-chain proof. ([orao.network/solana-vrf](https://orao.network/solana-vrf), [github.com/orao-network/solana-vrf](https://github.com/orao-network/solana-vrf))
- **Alternate: Switchboard On-Demand randomness** (TEE-based) — integrated behind the same interface; provider is a config flag per environment. ([switchboard docs](https://switchboardxyz.medium.com/verifiable-randomness-on-solana-46f72a46d9cf))
- Provider degradation → matches void per §5 (never silently fall back to server-local randomness for the multiplier). Background on Solana randomness pitfalls: [Adevar Labs, On-Chain Randomness on Solana](https://www.adevarlabs.com/blog/on-chain-randomness-on-solana-predictability-manipulation-safer-alternatives-part-1).

## 9. Costs — and the $1-tier margin

Per match: 1 VRF request (~0.001 SOL, call it $0.15–0.25 depending on SOL price) + 2–3 program txs (≈ $0.01 total).

Set against expected rake per match (10 × B × 7.2%): $1 tier ≈ $0.72 rake — the VRF roll is ~20–35% of it (thin but viable); $5 tier ≈ $3.61 rake — VRF is ~4–7%. Ten buy-ins per match amortize chain costs far better than the original 3-player concept did. Plan:

- Accept the $1 tier as a thin-margin onboarding tier at MVP volumes; the margin tier is $5+.
- **Scale fix — shared VRF rounds:** all lobbies locked within a batching window (e.g. 5s) share one VRF round R; each match's multiplier = map(HMAC-SHA256(R, match_id)) with rejection sampling as in §3. Sound because every match_id and seed commit exists on-chain *before* R is requested, and each derived value is independently verifiable. One request amortizes across N matches; the /verify page handles both single and shared rounds.
- Merkle-batch `commit/settle` records at volume; keep per-match txs while volumes are small (better marketing transparency).
