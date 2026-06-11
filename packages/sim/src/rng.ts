import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';
import { randomBytes } from '@noble/hashes/utils';

const te = new TextEncoder();

export function generateSeed(): Uint8Array {
  return randomBytes(32);
}

export function commitHash(seed: Uint8Array, matchId: string): Uint8Array {
  return sha256(concat(seed, te.encode(matchId)));
}

/** Effective stream key per docs/03 §4: K = HMAC-SHA256(S, R ‖ match_id). */
export function deriveStreamKey(seedS: Uint8Array, randomnessR: Uint8Array, matchId: string): Uint8Array {
  return hmac(sha256, seedS, concat(randomnessR, te.encode(matchId)));
}

export function concat(...arrs: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrs) {
    out.set(a, o);
    o += a.length;
  }
  return out;
}

/** Domain-separated HMAC-DRBG stream per docs/03 §4: stream(label, n) = HMAC(K, label ‖ counter). */
export class SeedStream {
  private counter = 0;
  private buf: Uint8Array = new Uint8Array(0);
  private off = 0;

  constructor(private key: Uint8Array, private label: string) {}

  private refill(): void {
    this.buf = hmac(sha256, this.key, te.encode(`${this.label}:${this.counter++}`));
    this.off = 0;
  }

  bytes(n: number): Uint8Array {
    const out = new Uint8Array(n);
    let o = 0;
    while (o < n) {
      if (this.off >= this.buf.length) this.refill();
      const take = Math.min(n - o, this.buf.length - this.off);
      out.set(this.buf.subarray(this.off, this.off + take), o);
      this.off += take;
      o += take;
    }
    return out;
  }

  u64(): bigint {
    const b = this.bytes(8);
    return new DataView(b.buffer, b.byteOffset, 8).getBigUint64(0, true);
  }

  /** Uniform in [0, 1). */
  float(): number {
    return Number(this.u64() >> 11n) / 2 ** 53;
  }

  /** Uniform integer in [0, maxExclusive). */
  int(maxExclusive: number): number {
    return Math.floor(this.float() * maxExclusive);
  }

  shuffle<T>(arr: T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
}
