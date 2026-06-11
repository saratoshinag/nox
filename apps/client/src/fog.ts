import type { Rect } from '@sne/sim';

/**
 * TrueSight: line-of-sight fog the Nox way. A fan of rays is cast from the
 * viewer against every wall rectangle; the resulting polygon is the lit,
 * knowable world. Everything beyond it is black, and entities without a
 * clear ray to the viewer simply do not render.
 */

const RAYS = 220;

/** Distance along a ray (px,py)+(dx,dy)·t at which it enters `r`, or Infinity. */
function rayRect(px: number, py: number, dx: number, dy: number, r: Rect): number {
  // slab method
  let tmin = 0;
  let tmax = Infinity;
  if (Math.abs(dx) < 1e-9) {
    if (px < r.x || px > r.x + r.w) return Infinity;
  } else {
    let t1 = (r.x - px) / dx;
    let t2 = (r.x + r.w - px) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }
  if (Math.abs(dy) < 1e-9) {
    if (py < r.y || py > r.y + r.h) return Infinity;
  } else {
    let t1 = (r.y - py) / dy;
    let t2 = (r.y + r.h - py) / dy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }
  return tmin <= tmax && tmax > 0 ? Math.max(0, tmin) : Infinity;
}

/** The visibility polygon: a fan of clipped rays, as a flat [x,y,…] list. */
export function visibilityPolygon(px: number, py: number, walls: Rect[], radius: number): number[] {
  // pre-cull to walls that could matter
  const near: Rect[] = [];
  for (const r of walls) {
    const cx = Math.max(r.x, Math.min(px, r.x + r.w));
    const cy = Math.max(r.y, Math.min(py, r.y + r.h));
    if ((cx - px) * (cx - px) + (cy - py) * (cy - py) <= radius * radius) near.push(r);
  }
  const pts: number[] = [];
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let t = radius;
    for (const r of near) {
      const hit = rayRect(px, py, dx, dy, r);
      if (hit < t) t = hit;
    }
    // bury the ray end slightly into the wall so its face stays visible
    pts.push(px + dx * (t + 0.4), py + dy * (t + 0.4));
  }
  return pts;
}

/** Can A see B? — no wall rect strictly between them. */
export function hasLOS(ax: number, ay: number, bx: number, by: number, walls: Rect[]): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return true;
  for (const r of walls) {
    const t = rayRect(ax, ay, dx / len, dy / len, r);
    if (t < len - 0.5) return false;
  }
  return true;
}
