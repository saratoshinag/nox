import { MANIFEST, round2 } from './constants';
import { VALE } from './map';
import type { SeedStream } from './rng';
import type { GroundLoot } from './types';

/**
 * Pool → items per docs/02 §3: Crown 30% (Vault), 4 Artifacts × 7.5% (zone chests),
 * 40% smalls (10 pity pockets of 0.1·B + scattered), rounding remainder onto the Crown.
 */
export function buildManifest(
  pool: number,
  buyIn: number,
  manifestStream: SeedStream,
  placementStream: SeedStream,
): GroundLoot[] {
  const out: GroundLoot[] = [];
  let seq = 0;
  const id = () => `L${++seq}`;

  const crownValue = round2(pool * MANIFEST.crownShare);
  const artifactValue = round2(pool * MANIFEST.artifactShare);
  const pityValue = Math.max(MANIFEST.minItemValue, round2(buyIn * MANIFEST.pityPerGladeOfBuyIn));

  // Pity pockets — one per spawn glade, guaranteed reachable solo
  for (const glade of VALE.spawnGlades) {
    out.push({
      id: id(),
      value: pityValue,
      band: 'trinket',
      x: glade.x + 1.2,
      y: glade.y + 1.2,
      kind: 'ground',
    });
  }

  // Scattered smalls from the remaining smalls budget, random weights
  const smallsBand = round2(pool - crownValue - MANIFEST.artifactCount * artifactValue);
  const scatteredBudget = round2(smallsBand - VALE.spawnGlades.length * pityValue);
  const weights = Array.from({ length: MANIFEST.scatteredCount }, () => 0.5 + manifestStream.float());
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const scatterSpots = placementStream.shuffle(VALE.chestSpots).slice(0, MANIFEST.scatteredCount);
  let scatteredTotal = 0;
  for (let i = 0; i < MANIFEST.scatteredCount; i++) {
    const value = Math.max(MANIFEST.minItemValue, round2((scatteredBudget * weights[i]) / weightSum));
    scatteredTotal = round2(scatteredTotal + value);
    out.push({
      id: id(),
      value,
      band: value >= buyIn * 0.5 ? 'relic' : 'trinket',
      x: scatterSpots[i].x,
      y: scatterSpots[i].y,
      kind: 'ground',
    });
  }

  // Artifact chests in 4 of the 6 zone spots
  const artifactSpots = placementStream.shuffle(VALE.artifactSpots).slice(0, MANIFEST.artifactCount);
  for (const spot of artifactSpots) {
    out.push({ id: id(), value: artifactValue, band: 'artifact', x: spot.x, y: spot.y, kind: 'chest' });
  }

  // Crown in the Vault; rounding drift lands here per docs/02 §3
  const drift = round2(scatteredBudget - scatteredTotal);
  out.push({
    id: id(),
    value: round2(crownValue + drift),
    band: 'crown',
    x: VALE.crownSpot.x,
    y: VALE.crownSpot.y,
    kind: 'chest',
  });

  return out;
}
