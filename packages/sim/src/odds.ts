import { SeedStream } from './rng';

/**
 * Multiplier odds table v1 per docs/02 §2 — bands over [0, 10^8), cumulative upper bounds
 * exactly as published in docs/03 §3. E[M] = 9.2772 on 10 buy-ins → ~7.2% rake.
 */
export const ODDS_TABLE_V1: ReadonlyArray<{ m: number; upTo: number }> = [
  { m: 8, upTo: 85_340_000 },
  { m: 10, upTo: 94_340_000 },
  { m: 15, upTo: 97_840_000 },
  { m: 25, upTo: 99_240_000 },
  { m: 50, upTo: 99_740_000 },
  { m: 100, upTo: 99_940_000 },
  { m: 250, upTo: 99_990_000 },
  { m: 1000, upTo: 100_000_000 },
];

const MOD = 100_000_000n;
const LIMIT = (2n ** 64n / MOD) * MOD;

/** Rejection-sampled mapping of randomness → multiplier per docs/03 §3. */
export function rollMultiplier(stream: SeedStream): number {
  let u = stream.u64();
  while (u >= LIMIT) u = stream.u64();
  const x = Number(u % MOD);
  for (const band of ODDS_TABLE_V1) {
    if (x < band.upTo) return band.m;
  }
  return ODDS_TABLE_V1[ODDS_TABLE_V1.length - 1].m;
}

/** Angel of Time table per docs/01 §9: 60% no grace; else 5–30s. */
export const ANGEL_TABLE: ReadonlyArray<{ secs: number; p: number }> = [
  { secs: 0, p: 0.6 },
  { secs: 5, p: 0.12 },
  { secs: 10, p: 0.12 },
  { secs: 15, p: 0.08 },
  { secs: 20, p: 0.05 },
  { secs: 30, p: 0.03 },
];

export function rollAngel(stream: SeedStream): number {
  const x = stream.float();
  let cum = 0;
  for (const row of ANGEL_TABLE) {
    cum += row.p;
    if (x < cum) return row.secs;
  }
  return 0;
}
