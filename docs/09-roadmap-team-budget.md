# 09 — Roadmap, Team, Budget

Sequencing principle (user-confirmed): **play-money gate first.** No audit, licensing, or mainnet spend until the game proves fun and retentive with fake money. Each phase has an exit gate and a kill criterion — the cheapest outcome of a bad bet is an early stop.

The 10-player format moves two things earlier than a small-lobby game would need them: **online netcode lands in M0** (you cannot LAN-test ten people informally the way you can three), and **the first audio pass lands in M1** (audio is a design pillar whose absence invalidates playtests — players are supposed to be *navigating by sound*).

## 1. Roadmap

### M0 — Greybox fun gate (weeks 1–5)
- Build: the Vale greybox (all zones blocked out, ~450m), movement/combat/loot, the Final Five gate flow, Angel of Time stub (visible roll + extra seconds, placeholder presentation), both classes (placeholder anims), rough online rooms (10 players, friends-and-family quality), 20:00 match clock with 2-minute warning.
- **Exit gate:** scheduled 10-person playtests say: the Scour holds attention (no minute-6 boredom cliff), the Final Five delivers standoffs, the Angel moment lands even in greybox.
- **Kill criterion:** after two map/pacing iterations the mid-match still drags or the endgame fizzles → stop or re-scope (shorter Scour, smaller Vale, fewer players) *before* any money is spent. ([10 §Risk 3](10-risks.md))

### M1 — Online play-money loop (weeks 6–14)
- Build: hardened server-authoritative netcode ([04](04-architecture.md)), interest management, monsters + Warden, found abilities, treasure announcements, **audio pass 1** (zone beds, positional model, masking, core stingers), play-money ledger, matchmaking v1, labeled practice bots, telemetry + KPI dashboards, share card v1.
- Community: Discord playtests at scheduled session windows — target **300–500 testers** (ten-seat lobbies need a deeper pool than the old 3-seat concept; recruiting is a real M1 workstream).
- Parallel: counsel engaged → classification opinion, license route, Circle ToS check ([07 §10](07-compliance.md)). Artist contract starts (real Vale art lands late M1).
- **Exit gate:** play-money KPIs ([00 §Gates](00-overview.md)): D1 ≥ 35%, D7 ≥ 15%, ≥2 matches/session, requeue ≥ 50%, completion ≥ 93%.
- **Kill criterion:** D7 < 7% after two tuning cycles.

### M2 — Money rails on devnet (weeks 15–22)
- Build: vault program + signing service; deposits/withdrawals (devnet USDC); Privy embedded wallets + SIWS; gas sponsorship; VRF multiplier + commit-reveal live (incl. `gates`/`grace` streams); /verify page; ledger with invariants + reconciliation; KYC tiers (Sumsub) + wallet screening (TRM) in staging; geo-fencing; anti-fraud v1 (cluster graph, queue constraints); admin/review tooling; RG features; audio pass 2 (announcer, the Angel's full presentation).
- Parallel: **security audit** (program + signing service, $25–60k, [05 §7](05-solana-integration.md)); license application in flight; econ sim acceptance run ([02 §9](02-economy.md)).
- **Exit gate:** audit clean (criticals fixed + re-checked); devnet soak: 1k+ matches, zero ledger invariant breaches; KPIs still holding on the play-money population.

### M3 — Real-money closed beta (weeks 23–30)
- Launch: invite-only, permissive licensed market(s) only, $1/$5 tiers, conservative caps and withdrawal SLAs; collusion forensics live; big-win review protocol live; proof-of-reserves dashboard public.
- Measure: retention at stakes, realized rake vs designed 7.2%, extraction efficiency, fraud/flag rates, support load, session-window fill rates.
- **Exit gate:** realized rake within ±1pt of design; flagged-collusion < 2% of matches; D7 at stakes ≥ play-money D7 × 0.8; no sev-1 money incidents.
- **Kill criterion:** fraud economics dominate (sustained flag rate > 5% with detection saturated) or stakes collapse retention.

### M4 — Public beta (weeks 31–40, then ops)
- Launch: public in cleared markets; creator program (play-money mode is the platform-safe on-ramp, [07 §8](07-compliance.md)); session-window liquidity scheduling; browser replay viewer; jackpot ("Dungeon Hoard") feature *if* counsel clears it.
- Scale watch: CCU per tier-region during session windows is the metric that decides everything post-launch ([10 §Risk 2](10-risks.md)).

**Post-MVP backlog (explicitly not now):** duos/squads, second map, third class, $10/$25 tiers and the 10000x band (reserve-gated, [02 §7](02-economy.md)), per-match escrow for high stakes, open replay verifier, USDT, mobile.

## 2. Team

**Core five (hiring order):**

| # | Role | Profile | When |
|---|---|---|---|
| 1 | Gameplay engineer | Senior TS; owns client + `@game/sim`; game-feel instincts | M0 |
| 2 | Backend/infra engineer | Senior Node/Postgres/Redis; owns ledger, matchmaking, fleet, observability; RMG-grade rigor | M0 |
| 3 | Designer-PM (founder assumed) | Owns tuning, economy levers, playtests, community/testfest ops | M0 |
| 4 | 2D/tech artist | Contract→core; owns pipeline, the Vale, the Reveal, the Angel | M1 |
| 5 | Smart-contract engineer | Rust/Anchor, audit-experienced; owns program + signing service + chain infra | M2 (contract-to-hire; ~0.5 FTE after audit) |

**Contract/fractional:** audio designer/composer (starts **M1**, not M3 — audio is a pillar; $20–35k through M3); security audit firm (M2); gaming counsel (M1→ongoing); risk-ops analyst (fractional at M3, first dedicated hire before M4 — until then founder-led review queue, [06 §8](06-security-anticheat.md)).

Notes: the rare profile is #5 — start sourcing at M1; the backend hire is the *most* load-bearing (the ledger is the company). Testfest coordination (filling ten-seat lobbies on schedule) is a real founder workload through M1–M3. No producers, no studio overhead at this size.

## 3. Budget

Assumptions: remote-friendly senior rates, fully loaded ≈ $14–20k/mo per engineer; founder takes minimal salary; figures are planning ranges, not quotes.

| Phase | Line items | Range |
|---|---|---|
| **M0–M1** (mo 1–3.5) | 2 engineers $98–126k · founder $0–28k · artist tranche $20–30k · audio tranche $5–10k · counsel memo $10–25k · placeholder assets/tools/infra $5–8k | **$140–225k** |
| **M2–M3** (mo 3.5–7.5) | 3 engineers $168–240k · artist tranche $40–70k · audio $15–25k · audit $25–60k · counsel (pre-license work) $20–40k · vendors (Sumsub/TRM/Helius minimums) $5–15k · infra $5–10k | **$280–460k** |
| **M4 + 3mo ops** (mo 7.5–12.5) | team (partial 5) $130–190k · creator/marketing $50–150k · risk-ops fractional $10–20k · vendors+infra $10–25k | **$200–385k** |
| **Lean total to public beta** | | **≈ $0.65–1.05M** |
| Licensed path adds | license + corporate structure $50–150k · compliance build-out & counsel $30–80k · compliance ops/RG obligations $20–50k · contingency ~15% | **→ $1.0–1.7M** |

**Separate balance-sheet items (capital, not burn):** prize-variance reserve $50k at launch scaling to $100–250k before $10/$25 tiers or any 10000x band ([02 §7](02-economy.md)); vault hot float ([05 §4](05-solana-integration.md)).

**Fundraise implication:** a $1.3–1.6M pre-seed/seed covers the licensed path plus reserve with margin. The M1 KPI gate is the natural raise milestone — retention data on a play-money RMG loop is the strongest artifact this category can show an investor.

## 4. KPI measurement plan

- Cohorts: by first-match week; play-money and real-money tracked separately (M3's gate compares them).
- Dashboards live from M1 day one (telemetry module, [04 §6](04-architecture.md)): retention curves, matches/session, requeue latency, queue wait p95, session-window fill rates, match completion, extraction efficiency, realized rake, void rate, flag rates, **Scour-phase engagement** (per-minute loot/fight event rates — the dead-air detector for [01 §15](01-game-design.md)).
- Playtest cadence: weekly tuning builds in M1; A/B on tuning levers ([01 §14](01-game-design.md)) only after the base loop gates — don't optimize a loop that hasn't proven itself.
