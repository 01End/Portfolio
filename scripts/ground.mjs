// Hills to train the horse on (scripts/train_horse.mjs).
// A closed track: heights sampled along its length, joined with straight lines.
export function groundFrom(heights, length) {
  const n = heights.length;
  return (x) => {
    let u = (x / length) % 1; if (u < 0) u += 1;
    const f = u * n, i = Math.min(n - 1, f | 0);
    return heights[i] + (heights[i + 1 === n ? 0 : i + 1] - heights[i]) * (f - i);
  };
}

// Nothing steeper than about 27°, close to what dry sand can hold, and no knife-edge crests.
export const STEEP = 0.5;
export function settle(heights, length, steep = STEEP, rounds = 200, soft = 24) {
  const n = heights.length, m = steep * (length / n);
  for (let r = 0, moved = true; moved && r < rounds; r++) {
    moved = false;
    for (let i = 0; i < n; i++) {
      const a = i, b = (i + 1) % n, d = heights[b] - heights[a];
      if (Math.abs(d) > m * 1.01) { moved = true; const c = ((Math.abs(d) - m) / 2) * Math.sign(d); heights[a] += c; heights[b] -= c; }
    }
  }
  for (let r = 0; r < soft; r++) { let was = heights[n - 1], first = heights[0]; for (let i = 0; i < n; i++) { const h = heights[i]; heights[i] = (was + 2 * h + (i + 1 < n ? heights[i + 1] : first)) / 4; was = h; } }
}

// The hardest of it: `count` walls in a row, as high and steep as the sand allows
export function walls(rnd, count, length = 20, n = 180) {
  const h = new Float32Array(n);
  for (let q = 0; q < count; q++) { const c = 4 + q * (16 / count) + rnd() * 2; for (let i = 0; i < n; i++) h[i] = Math.max(h[i], 1.25 - Math.max(0, Math.abs((i / n) * length - c) - 0.4) * 1.2); }
  settle(h, length);
  return h;
}

// Rolling land with a few hills raised on it.
// `hard` (0 to 1) sets how high and how steep.
export function randomTrack(rnd, hard, length = 20, n = 180) {
  const h = new Float32Array(n);
  const w = Array.from({ length: 3 }, (_, i) => [((0.16 * hard) / (1 + i)) * rnd(), i + 1 + Math.floor(rnd() * 3), rnd() * 6.28]);
  for (let i = 0; i < n; i++) for (const [a, f, p] of w) h[i] += a * Math.sin((i / n) * 2 * Math.PI * f + p);
  const hills = Math.floor(rnd() * 4 * Math.min(1, hard * 2));
  for (let k = 0; k < hills; k++) {
    const c = rnd() * length, wide = 0.5 + rnd() * 1.6, flat = rnd() * 1.5, up = hard * (rnd() < 0.8 ? 0.3 + rnd() * 1.1 : -0.35 * rnd());
    for (let i = 0; i < n; i++) { let d = Math.abs((i / n) * length - c); d = Math.max(0, Math.min(d, length - d) - flat / 2); h[i] += up * Math.exp(-((d / wide) ** 2)); }
  }
  for (let i = 0; i < n; i++) h[i] = Math.max(-0.35, Math.min(1.25, h[i]));
  settle(h, length, Math.max(0.12, STEEP * hard));
  return h;
}
