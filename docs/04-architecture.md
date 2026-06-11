# 04 — Architecture

## 1. Engine and platform decision

### Browser vs. downloadable client (the brief's Option A vs B)

**MVP: browser. Long-term: browser remains primary**, with an optional desktop wrapper (Tauri) later for creators/competitive players. Rationale:

| Concern | Analysis |
|---|---|
| Onboarding/virality | A share-card link → playing in <60s is the entire acquisition model. Any download kills it. |
| Anti-cheat | The decisive anti-cheat is server authority + information hiding ([06](06-security-anticheat.md)). A downloadable client adds kernel-AC *options* but our threat model (botting, collusion) isn't solved by kernel AC anyway. A client download buys little. |
| Performance | 10 players + ~60 monsters + 2D iso on one large map is comfortably within browser budgets on a 2019 laptop iGPU. |
| App stores | Real-money gaming is unshippable on iOS/Android stores; the web route has no gatekeeper. |
| Revisit trigger | If average stakes grow ~10x and input-automation cheating becomes the dominant fraud cost, revisit a hardened native client for high-stakes tiers only. |

### Engine

**Recommendation: web-native TypeScript — PixiJS v8 renderer + custom thin game framework on the client, Node + Colyseus authoritative server, one shared simulation package.** (User confirmed no existing team; stack chosen on merit, hire to fit.)

Why not the alternatives:

| Option | Why not (for this game) |
|---|---|
| Unity + WebGL | 20–40s first loads vs <3s — fatal for link-click acquisition. Two-language stack (C# client/server + Rust chain + TS web). Unity headless server per match is heavier ops. Choose it only if a strong Unity team materializes instead. |
| Godot 4 web export | Editor productivity is real, but web export remains the platform's weak path (size, threading constraints), and the authoritative sim would be written twice or in GDScript server-side. |
| Phaser | Legitimate alternative to raw PixiJS; we prefer Pixi v8 + thin custom layer because the sim is custom anyway and Phaser's scene/physics layers go unused. Team taste may override — this choice is two weeks deep, not load-bearing. |

The load-bearing choice is **one TypeScript sim package** (`@game/sim`) compiled into the server (authority), the client (prediction), the replay verifier, and the /verify recomputation ([03 §7](03-provably-fair-rng.md)). Deterministic: fixed-tick integer/fixed-point math, seeded streams only from the match seed.

## 2. System overview

```
┌─────────── Browser client (TS + PixiJS + React shell) ───────────┐
│ render / predict own movement / interpolate others / Howler audio │
└───────────────▲────────────────────────────▲─────────────────────┘
        WSS (Colyseus room)            HTTPS (REST)
                │                            │
   ┌────────────┴───────────┐   ┌────────────┴────────────────────┐
   │ Game fleet (Node rooms)│   │ Meta API (modular monolith)      │
   │ @game/sim @ 20Hz       │   │ gateway/auth · matchmaker        │
   │ interest mgmt · replay │   │ economy(ledger) · rng · risk     │
   └────────────┬───────────┘   │ telemetry · admin                │
                │ internal API   └──┬──────┬──────┬───────┬────────┘
                ▼                   ▼      ▼      ▼       ▼
            settle/abort        Postgres Redis  S3   Solana (Helius RPC)
                                                       ├ vault program
                                                       ├ ORAO VRF
                                                       └ Squads multisig
```

One repo (pnpm monorepo): `packages/sim`, `packages/protocol` (schemas), `apps/client`, `apps/gameserver`, `apps/api`, `programs/vault` (Anchor), `tools/verify-cli`, `tools/econ-sim`.

## 3. Client

- **Rendering:** PixiJS v8, 2:1 isometric, texture atlases; budget: initial bundle < 8MB, time-to-interactive < 3s on 50Mbps, 60fps on a 2019 laptop iGPU.
- **Shell UI** (lobby, wallet, results, settings): React over the canvas. In-match HUD: canvas-native (perf + skinning).
- **Prediction/interpolation:** client predicts *own* movement against the shared sim and reconciles on server snapshots; remote entities interpolate ~100ms behind. Ability casts are server-confirmed (cooldowns too short to need prediction; misprediction of combat is worse than 60ms cast latency at this TTK).
- **Networking:** Colyseus client over WSS; snapshot deltas via `packages/protocol` schema codegen.
- **Audio:** Howler; positional model = 2D distance falloff + wall-occlusion factor from sim raycasts ([08 §Audio](08-art-audio.md)).
- Desktop browsers only at MVP (Chrome/Edge/Firefox/Safari last 2). Mobile explicitly out of scope.

## 4. Game server (authoritative)

- Node 22 + Colyseus; **one room per match**; fixed 20Hz tick driving `@game/sim`.
- Clients send **intents only** (move target, cast ability X at point/target, interact, emote). Server validates: speed/path feasibility, cooldowns, ranges, channel interruption rules. Invalid intents are dropped and counted (a high invalid-rate is a bot/cheat telemetry signal — [06](06-security-anticheat.md)).
- **Interest management is the anti-wallhack** ([06 §2](06-security-anticheat.md)): per player per tick, the server computes the visible set (vision radius + LoS vs walls + smoke) and serializes *only* that. Loot values, hidden players, the unseen manifest never reach a client that shouldn't know them. Audio events ship with positional metadata only if within audible range.
- **Match lifecycle:** allocate (from matchmaker) → load seed streams → run → settle (atomic call to economy with payouts; idempotency key = match_id) → upload replay (input log + seed + snapshot hashes) to S3 → recycle.
- **Crash policy:** rooms are stateless beyond the match; a crashed room = voided match per [03 §5](03-provably-fair-rng.md) (refunds). No mid-match migration at MVP — at 5–6 min median matches, voids are cheaper than migration engineering.
- Capacity: a 10-player room at 20Hz with ~120 entities costs roughly 5% of a vCPU; one 4-vCPU node runs ~80 concurrent matches. Fleet = a handful of nodes per region behind the allocator. Regions at launch: **us-east, eu-west** (one is acceptable for closed beta; queue merges across regions are never automatic — latency fairness).

## 5. Matchmaking (brief deliverable #7)

**Queues:** Redis per (tier × region). Entry requires: ledger hold available, geo/KYC tier ok, cluster not already in a match.

**Assembly — anti-collusion by construction** ([06 §5](06-security-anticheat.md) for the why):
1. Tickets accumulate in a **jittered window** (20–45s, randomized per cycle) instead of FIFO-pop — defeats "press queue at 9:00:00 with your friends" synchronization.
2. Within a window, candidate ten-seat lobbies are sampled randomly subject to constraints: **never two tickets from one cluster** (device/IP/funding linkage — a lobby needs 10 distinct clusters); recent-opponent damping (soft penalty for pairs that have met in the last N matches); rookie pool: first 5 real-money matches only with other rookies where liquidity allows.
3. No skill rating at MVP (poker convention: the tier is the rating). Revisit only if data shows predation killing D7.
4. On assembly: buy-in holds locked → room allocated → tokens issued → lobby. Queue timeout (180s): hold released, suggestion to drop a tier or join play-money. Backfill: a ticket lost before lobby lock is replaced from the queue; after lock (buy-ins held, VRF requested) the seat plays out as AFK under the published disconnect policy ([01 §10](01-game-design.md)).

**Liquidity (the real matchmaking problem, sharpened by the 10-player format):** a lobby needs ten concurrent queuers from ten distinct clusters, and a 20-minute match holds them for ~22 minutes — comfortable always-on queues need roughly **150+ CCU per tier-region** (a 3-player format would have needed ~40). Below that threshold, **scheduled session windows are the launch model, not a growth hack**: published daily windows (pushed in Discord) where the population concentrates, two tiers, and effectively one region at first. Play-money with labeled bots is the always-available nursery; **real-money matches never include bots** — an empty queue is a refund, not a fake game ([06 §7](06-security-anticheat.md) on why bot-filling is fraud).

## 6. Meta services (modular monolith)

One deployable `apps/api` with internal modules; split only when scale forces it:

| Module | Responsibilities |
|---|---|
| **gateway/auth** | SIWS (Sign-In-With-Solana) nonce flow for external wallets; Privy session validation for embedded; short-lived JWTs; session/device registry |
| **matchmaker** | §5; room allocation against the fleet registry |
| **economy** | Double-entry ledger ([02 §6](02-economy.md)); deposit crediting from Helius webhooks; withdrawal orchestration (risk check → co-sign → submit); reconciliation jobs |
| **rng** | commit/VRF/settle transaction orchestration; seed custody (KMS) until reveal; shared-round batching ([03 §9](03-provably-fair-rng.md)) |
| **risk** | KYC tier state (Sumsub webhooks); wallet screening (TRM) at deposit/withdrawal; collusion/bot scoring jobs; review queues; case tooling |
| **telemetry** | Match events, client beacons → S3/warehouse; KPI dashboards ([00 §Gates](00-overview.md)) |
| **admin** | Internal back office: case review, match void, player ops, kill switches (auth-gated, audit-logged) |

**Data:** Postgres 16 (ledger, accounts, matches, risk cases — ledger tables append-only with enforced invariants); Redis (queues, presence, rate limits); S3 (replays, telemetry batches); ClickHouse when dashboards outgrow Postgres (post-MVP).

## 7. Replays

Replay = `{match_id, seed S, VRF R, input log, per-second state hashes}`. Because the sim is deterministic, replaying inputs regenerates the match exactly; state hashes prove the recording matches what the server executed (hash also committed in `settle_match`). Uses: dispute resolution, collusion review evidence, 100x+ public fairness artifacts, and (phase 2) the browser replay viewer — the client *is* the renderer, so a replay is just a URL.

## 8. Infrastructure and ops

- **Hosting:** ECS/Fargate (api) + a small EC2/Fly fleet for game rooms with an in-house allocator at MVP scale (Hathora/Edgegap are drop-in alternatives if fleet ops grow tiresome; Agones/K8s is the >50k-CCU path, not now).
- IaC: Terraform. CI/CD: GitHub Actions (typecheck, sim determinism tests, protocol-schema compatibility gate, Anchor tests, deploy).
- Observability: OpenTelemetry → Grafana/Prometheus + Sentry. Golden alerts: queue wait p95, room crash rate, settle failure, ledger invariant breach, reconciliation drift, VRF latency, withdrawal SLA.
- Environments: `dev` (localnet) → `staging` (devnet, play-money) → `prod` (mainnet). Chain addresses/config per env.
- DDoS/abuse: Cloudflare in front of everything; WS connection rate limits; Turnstile on auth and withdrawals.
- Cost at MVP scale (≤1k CCU): **$1–3k/month** all-in (compute is trivial; the real costs are Helius/Sumsub/TRM vendor minimums).

## 9. Tech stack (brief deliverable #10, consolidated)

| Layer | Choice |
|---|---|
| Language | TypeScript end-to-end (client/server/tools); Rust for the Anchor program |
| Client | PixiJS v8, React shell, Vite, Zustand, Howler |
| Netcode | Colyseus (WSS rooms, schema sync), `packages/protocol` codegen |
| Sim | `@game/sim` — deterministic fixed-tick TS, shared by server/client/verifier |
| API | Node 22, Fastify (REST), modular monolith |
| Data | Postgres 16, Redis, S3; ClickHouse later |
| Chain | Anchor (Rust), ORAO VRF (Switchboard alternate), Helius RPC + webhooks, Squads v4, Privy embedded wallets + @solana/wallet-adapter, fee-payer relayer |
| Risk/compliance vendors | Sumsub (KYC), TRM or Chainalysis (wallet screening), MaxMind (geo) + proxy/VPN scoring, Cloudflare Turnstile |
| DevOps | Terraform, GitHub Actions, Docker, OTel/Grafana/Sentry |

## 10. Performance and scale honesty

The game is small-N realtime — the hard problems here are **economic integrity and liquidity, not throughput**. Engineering effort is budgeted accordingly: the ledger, risk, and fairness rails get senior attention; the netcode is deliberately boring (20Hz, intents, snapshots — solved patterns). The scale wall that matters first is *concurrent players per tier per region* (liquidity), and no architecture fixes that — community and scheduling do ([09](09-roadmap-team-budget.md)).
