# 06 — Security & Anti-Cheat

## 0. Posture

Real money + browser client + 10-player matches define the threat model. Two honest framings drive everything here:

1. **There is no kernel anti-cheat in a browser — and we don't need one.** The client is a renderer; the server never trusts it and never over-shares with it. What remains exploitable is *behavior* (bots) and *structure* (collusion), which kernel AC wouldn't catch anyway.
2. **The most profitable cheat in this game is not aim — it's information and teamwork.** Defense investment is ranked accordingly: information hiding > economic forensics > bot detection > client hardening.

## 1. Threat model

| Actor | Attack | Impact | Primary defense |
|---|---|---|---|
| Modded client | Maphack/ESP (see loot values, players through fog) | Steals the game's core tension | Server-side interest management (§2) — the data isn't there to reveal |
| Scripter | Input bots, perfect kiting, 24/7 grinding | Humans become -EV, leave | Behavioral detection (§4), rake economics |
| Colluding duo/ring | Queue-sync into the same lobby, team up through the Scour and the Gates | Tilts fights and Gate standoffs against solo players | Anti-collusion assembly ([04 §5](04-architecture.md)), cluster detection (§5) |
| Account farmer | Multi-accounting, chip-dumping to a "clean" account | Launders, evades bans/limits | Cluster graph (§5), concurrency caps |
| Fraud ring | Stolen-card/illicit USDC in → play-light → withdraw | AML exposure, clawback losses | Wallet screening, KYC tiers, velocity rules (§6, [07](07-compliance.md)) |
| Attacker | Vault program / signing service exploit | Catastrophic | Program design + audit + caps ([05 §2,5](05-solana-integration.md)) |
| Insider | Seed leakage (knows loot placement), odds tampering | Trust collapse | Seed custody in signing service, on-chain commitments + table pinning ([03](03-provably-fair-rng.md)), audit logs |
| Anyone | DDoS during high-multiplier matches, WS floods | Voided matches, refund costs | Cloudflare, rate limits, void-policy transparency |

## 2. Layer 1 — Information architecture (anti-wallhack at the source)

Per tick, per player, the server computes the legitimate knowledge set and serializes only that ([04 §4](04-architecture.md)):

- Entities: only within vision radius + line of sight, minus smoke. No positions, no health, no inventories of unseen players.
- Loot: chest *existence* is map knowledge (fixed layout); chest *contents* transmit only on opening; other players' carried value transmits only as the aura tier at aura range ([01 §7](01-game-design.md)).
- The manifest, other players' loadouts, the lit Gates before 15:00, the Angel of Time outcome — never transmitted early.
- Audio events carry positional data only when within audible range (the audio system is part of the security boundary, not just polish).

Result: a fully compromised client reveals nothing its player couldn't legitimately know. This is the single highest-leverage anti-cheat decision in the design.

## 3. Layer 2 — Server authority and input validation

- All movement, combat, channels, pickups resolved server-side at 20Hz; clients send intents.
- Validation per intent: speed/path feasibility, cooldown, range, LoS, channel-interrupt rules. Invalid intents dropped + counted; `invalid_rate` is a telemetry feature for §4.
- Sessions: short-lived JWTs bound to device fingerprint; WS tokens single-use; SIWS nonces replay-protected; per-IP and per-account connection and message-rate limits.

## 4. Layer 3 — Bot and automation detection

Features per account, scored continuously (jobs in the risk module, [04 §6](04-architecture.md)):
- Input cadence/entropy (inter-click distributions, too-regular APM), cursor path curvature (human paths are messy), reaction-time distribution vs stimulus onset (sub-150ms consistency is non-human), session length/timing patterns, `invalid_rate`, headless/automation browser signals.
- Actions ladder: shadow-score → Turnstile challenge at next queue → settlement holds → restricted to play-money → ban. Never auto-confiscate on a pure behavior score; holds escalate to human review (§8).
- Economics as backstop: with a 7.2% rake on a zero-sum pool, a bot must beat humans *and* the rake; mediocre bots lose money. The dangerous bot is the *good* one in high-stakes — which is where review thresholds concentrate ([02 §5](02-economy.md)).

## 5. Layer 4 — Collusion and multi-accounting (the existential one)

The 10-player format was chosen partly as collusion defense: a duo is 20% of a lobby instead of two-thirds of one, which dilutes the teaming edge — but does not eliminate it. Duos still win Gate standoffs they shouldn't, and rings of three or four are profitable at scale. Poker fought the same war; we inherit its playbook plus on-chain data.

**Cluster graph.** Accounts are linked by: device fingerprints, IP/ASN history, **funding ancestry on-chain** (deposits traced to shared source wallets — a structural advantage of crypto rails: the money graph is public), withdrawal destinations, behavioral fingerprints (input biometrics). Clusters are the unit of: matchmaking exclusion, concurrency caps (1 live match), promo eligibility.

**Prevention (matchmaking, [04 §5](04-architecture.md)):** jittered assembly windows + randomized lobby sampling + never-same-cluster (ten distinct clusters per lobby) + recent-opponent damping. Queue-sniping a specific lobby is probabilistically defeated, not just policy-forbidden.

**Detection (post-hoc, per match + rolling):**
- Co-occurrence z-score: pairs meeting more often than liquidity predicts.
- Damage-asymmetry matrix: pairs who systematically don't fight each other, or whose fights are theatrical (damage without kill pressure).
- Transfer patterns: one player carries, an accomplice "kills" them at a quiet Gate — value funneling shows up as win/loss flows concentrated within a cluster across matches.
- Outcome flows: per-cluster net EV over time; sustained intra-cluster transfer is chip-dumping regardless of how it looks in any single match.

**Response ladder:** flag → 24h settlement hold (auto) → replay review (the deterministic replay is admissible-quality evidence, [04 §7](04-architecture.md)) → reverse settlements + refund the victim → cluster ban + ToS clawback. Victims of confirmed collusion are made whole from the confiscated funds first, house second — this policy is *published*; being colluded against and seeing the platform fix it is a trust moment, not a support ticket.

## 6. Layer 5 — Financial crime surface

- Wallet screening (TRM/Chainalysis) at deposit and before withdrawal co-sign; sanctioned/illicit-source funds rejected or frozen per policy ([07](07-compliance.md)).
- Velocity rules: deposit→withdraw with <N matches played (pass-through laundering pattern), structuring under review thresholds, dormant-account reactivation with large flows.
- KYC tier gates on withdrawal limits ([02 §5](02-economy.md), [07 §5](07-compliance.md)).

## 7. Things we will not do (stated policy)

- **No bots in real-money matches, ever** — filling paid lobbies with house bots is fraud, full stop. Empty queue = refund.
- No silent odds changes (cryptographically prevented, [03 §6](03-provably-fair-rng.md)).
- No "ghost" intervention in live matches; admin tooling has no write-path into a running room's sim. The void switch is the only lever, and voids are public.
- No confiscation without review + appeal path; published enforcement transparency stats (bans, holds, average resolution time).

## 8. RMG operations

- **Review queue** (risk module): auto-enqueued — 100x+ match participants, withdrawals >$2k, any flag from §4–6. Checklist per case: replay watch, /verify recomputation, cluster panel, funding trace. Target SLA 24h; staffing: founder-led at M3, first dedicated risk-ops hire before public beta ([09](09-roadmap-team-budget.md)).
- **Big-win protocol:** 100x+ payouts get the full checklist *before* settlement release; 1000x gets a second reviewer. The marketing moment ("we paid out $5,000 — verify it yourself") and the fraud check are the same workflow.

## 9. Platform security and incident response

- Standard hygiene: secrets in KMS, least-privilege IAM, dependency audit + lockfiles + Dependabot, signed releases, audit-logged admin actions behind SSO+hardware 2FA, pen test before public beta.
- PII minimization: KYC documents live at Sumsub; we store tokens/results only. GDPR-grade data handling from day one ([07](07-compliance.md)).
- **Kill switches** (independent, multisig- or dual-control-gated, all audit-logged): pause new match starts · pause deposits · pause withdrawals · pause a region · global pause. Ledger invariant breach or reconciliation drift trips pauses automatically ([02 §6](02-economy.md)).
- Incident severities with public comms templates; postmortems published for anything player-affecting (trust is the product).
- DDoS: Cloudflare proxying for HTTP and WS; game nodes behind allocator-issued tokens; regional failover = queue redirection, never silent cross-region matches.
