// ------------------------------------------------------------------
// The horse's looks: a silhouette built from tapered capsules hung on the
// physics skeleton, filled with dots. The work section's 986-dot horse and
// the lab's runners share it. Units are metres; y points up.
// ------------------------------------------------------------------
import { BODY, LEG, mulberry } from './horse-sim.js';

// bones: T torso frame, U0..U3 upper legs, L0..L3 lower legs (each leg's local y runs down the bone)
const T = 0, U = (k) => 1 + k * 2, W = (k) => 2 + k * 2;
// [bone, x0, y0, r0, x1, y1, r1, dot weight]
export const PARTS = [
  [T, 0.46, -0.02, 0.33, 0.05, -0.05, 0.315, 1], // chest → belly
  [T, 0.05, -0.05, 0.315, -0.5, 0.05, 0.31, 1], // belly → croup
  [T, 0.6, 0.12, 0.235, 1.0, 0.44, 0.15, 1.15], // neck, lower half
  [T, 1.0, 0.44, 0.15, 1.24, 0.68, 0.105, 1.25], // neck, upper half
  [T, 1.26, 0.68, 0.112, 1.44, 0.5, 0.085, 1.4], // cheek
  [T, 1.44, 0.5, 0.085, 1.62, 0.31, 0.06, 1.5], // muzzle
  [T, 1.2, 0.76, 0.045, 1.19, 0.9, 0.012, 1.8], // ear
];
for (let k = 0; k < 4; k++) {
  const front = k < 2;
  PARTS.push(front
    ? [U(k), 0.0, 0.0, 0.17, 0.0, -LEG.l1, 0.068, 0.72]
    : [U(k), 0.04, 0.0, 0.24, 0.0, -LEG.l1, 0.074, 0.62]);
  PARTS.push([W(k), 0, 0, 0.062, 0, -LEG.l2 + 0.13, 0.042, 1.5]);
  PARTS.push([W(k), 0, -LEG.l2 + 0.13, 0.045, 0.045, -LEG.l2 + 0.035, 0.058, 1.5]); // pastern and hoof
}
const inCapsule = (p, x, y) => {
  const [, x0, y0, r0, x1, y1, r1] = p, dx = x1 - x0, dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) <= r0 + (r1 - r0) * t;
};

// n dots spread evenly over the silhouette (best-candidate sampling), heart first
export function horseDots(n, seed = 4) {
  const rnd = mulberry(seed);
  const tail = Math.round(n * 0.055), mane = Math.round(n * 0.04), body = n - tail - mane;
  const area = PARTS.map(([, x0, y0, r0, x1, y1, r1, w]) => (Math.hypot(x1 - x0, y1 - y0) * (r0 + r1) + 0.5 * Math.PI * r1 * r1) * w);
  const total = area.reduce((a, b) => a + b, 0);
  const dots = [];
  let carry = 0;
  PARTS.forEach((p, pi) => {
    carry += (body * area[pi]) / total;
    const want = pi === PARTS.length - 1 ? body - dots.length : Math.round(carry) - dots.length;
    const [b, x0, y0, r0, x1, y1, r1] = p, mine = [];
    const R = Math.max(r0, r1), lx = Math.min(x0, x1) - R, hx = Math.max(x0, x1) + R, ly = Math.min(y0, y1) - R, hy = Math.max(y0, y1) + R;
    for (let i = 0; i < want; i++) {
      let best = null, bd = -1;
      for (let c = 0; c < 14; c++) {
        let x, y, tries = 0;
        do { x = lx + rnd() * (hx - lx); y = ly + rnd() * (hy - ly); } while (!inCapsule(p, x, y) && ++tries < 60);
        let d = Infinity;
        for (const m of mine) d = Math.min(d, (m.x - x) ** 2 + (m.y - y) ** 2);
        // keep clear of the parts already filled on the same bone, so overlaps don't clump
        for (let q = 0; q < pi; q++) if (PARTS[q][0] === b && inCapsule(PARTS[q], x, y)) d *= 0.25;
        if (d > bd) { bd = d; best = { b, x, y }; }
      }
      mine.push(best);
    }
    dots.push(...mine);
  });
  for (let i = 0; i < mane; i++) { const u = i / (mane - 1); dots.push({ b: T, x: 0.52 + 0.64 * u - 0.02 + (rnd() - 0.5) * 0.05, y: 0.36 + 0.44 * u + (rnd() - 0.5) * 0.06, mane: u, a: rnd() }); }
  for (let i = 0; i < tail; i++) { const u = (i + 0.5) / tail; dots.push({ b: T, tail: u, x: -0.79, y: 0.18, a: rnd() - 0.5 }); }
  // distance from the heart, for the glow that spreads out of the chest
  for (const d of dots) {
    let x = d.x, y = d.y;
    if (d.b > 0) { const k = (d.b - 1) >> 1; x += BODY.hipX[k]; y += BODY.hipY[k] - (d.b % 2 ? 0 : LEG.l1); }
    if (d.tail) { x -= d.tail * 0.6; y -= d.tail * 0.5; }
    d.r = Math.hypot(x - 0.42, y + 0.02);
  }
  return dots;
}

// world position of every dot for pose q; out = [x, y, x, y, …]. `t` moves mane and tail.
export function poseDots(dots, q, t, out, speed = 5) {
  const c0 = Math.cos(q[2]), s0 = Math.sin(q[2]);
  const ox = [q[0]], oy = [q[1]], cs = [c0], sn = [s0];
  for (let k = 0; k < 4; k++) {
    const hx = q[0] + c0 * BODY.hipX[k] - s0 * BODY.hipY[k], hy = q[1] + s0 * BODY.hipX[k] + c0 * BODY.hipY[k];
    const A = q[3 + k * 2], B = q[4 + k * 2];
    ox.push(hx, hx + LEG.l1 * Math.sin(A)); oy.push(hy, hy - LEG.l1 * Math.cos(A));
    cs.push(Math.cos(A), Math.cos(B)); sn.push(Math.sin(A), Math.sin(B));
  }
  const wind = Math.min(1, Math.abs(speed) / 6);
  for (let i = 0; i < dots.length; i++) {
    const d = dots[i];
    let x = d.x, y = d.y;
    if (d.tail) {
      const u = d.tail, wave = Math.sin(t * 9 - u * 4) * 0.07 * u;
      x -= u * (0.16 + 0.52 * wind) + d.a * 0.1 * (0.4 + u); y += 0.06 * Math.sin(u * 3) - u * (0.72 - 0.5 * wind) + wave + d.a * 0.12 * (0.3 + u);
    } else if (d.mane !== undefined) {
      x -= d.a * (0.05 + 0.1 * wind); y += 0.03 * Math.sin(t * 11 - d.a * 5 + d.mane * 3) * wind;
    }
    const b = d.b;
    out[i * 2] = ox[b] + cs[b] * x - sn[b] * y;
    out[i * 2 + 1] = oy[b] + sn[b] * x + cs[b] * y;
  }
  return out;
}

// the same silhouette as a path on a 2D canvas; side = 'far' draws only the two legs behind the body
export function pathHorse(g, q, side = 'near') {
  const c0 = Math.cos(q[2]), s0 = Math.sin(q[2]);
  g.beginPath();
  for (const [b, x0, y0, r0, x1, y1, r1] of PARTS) {
    if ((b > 0 && ((b - 1) >> 1) % 2 === 1) !== (side === 'far')) continue;
    let ox = q[0], oy = q[1], c = c0, s = s0;
    if (b) {
      const k = (b - 1) >> 1, A = q[3 + k * 2], B = q[4 + k * 2];
      ox += c0 * BODY.hipX[k] - s0 * BODY.hipY[k]; oy += s0 * BODY.hipX[k] + c0 * BODY.hipY[k];
      if (b % 2) { c = Math.cos(A); s = Math.sin(A); } else { ox += LEG.l1 * Math.sin(A); oy -= LEG.l1 * Math.cos(A); c = Math.cos(B); s = Math.sin(B); }
    }
    const ax = ox + c * x0 - s * y0, ay = oy + s * x0 + c * y0, bx = ox + c * x1 - s * y1, by = oy + s * x1 + c * y1;
    const an = Math.atan2(by - ay, bx - ax);
    g.moveTo(ax + r0 * Math.cos(an + Math.PI / 2), ay + r0 * Math.sin(an + Math.PI / 2));
    g.arc(ax, ay, r0, an + Math.PI / 2, an + Math.PI * 1.5);
    g.arc(bx, by, r1, an - Math.PI / 2, an + Math.PI / 2);
    g.closePath();
  }
}

// mane and tail, as a few flowing strokes
export function strokeHair(g, q, t, speed) {
  const c = Math.cos(q[2]), s = Math.sin(q[2]), wind = Math.min(1, Math.abs(speed) / 6);
  const at = (x, y) => [q[0] + c * x - s * y, q[1] + s * x + c * y];
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 5 - 0.5) * 0.16, w = Math.sin(t * 9 - 2 + i * 0.5) * 0.08, L = 1 + 0.12 * Math.sin(i * 2.4);
    const [x0, y0] = at(-0.72, 0.2 + a * 0.35), [x1, y1] = at(-0.72 - (0.2 + 0.2 * wind) * L, 0.3 - 0.12 * (1 - wind) + a), [x2, y2] = at(-0.74 - (0.14 + 0.62 * wind) * L, 0.18 - (0.78 - 0.62 * wind) * L + a * 1.6 + w);
    g.lineWidth = 0.075; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x1, y1, x2, y2); g.stroke();
  }
  for (let i = 0; i < 17; i++) {
    const u = i / 16, [x0, y0] = at(0.56 + 0.6 * u, 0.36 + 0.44 * u), w = 0.035 * Math.sin(t * 11 + i) * wind;
    const [x1, y1] = at(0.56 + 0.6 * u - 0.08 - (0.08 + 0.04 * Math.sin(i * 1.9)) * wind, 0.36 + 0.44 * u + 0.05 + 0.03 * wind + w);
    g.lineWidth = 0.055; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
}
