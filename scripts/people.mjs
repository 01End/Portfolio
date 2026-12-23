// ------------------------------------------------------------------
// People writing in the air, for the tests: a hand made from real ones as the model
// tracked them (hands.json, landmarks only), moved the way people move. It comes up from below, is held
// up, travels to where a digit starts, pinches, writes, lets go, travels on. It trembles,
// the tracking drops frames and now and then puts it somewhere else, and other people's
// hands are in the picture. The camera behaves like the real model: one hand at a time,
// and it stays with the one it found until that one is gone.
// ------------------------------------------------------------------
import { readFileSync } from 'node:fs';
const real = JSON.parse(readFileSync(new URL('./hands.json', import.meta.url)));
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (a) => Math.hypot(...a), unit = (a) => a.map((v) => v / (len(a) || 1)), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), mean = (...l) => l[0].map((_, i) => l.reduce((s, p) => s + p[i], 0) / l.length);
export const random = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// the same hand with thumb and index finger apart, and with all fingers folded
const P = real.pinch.world, along = unit(sub(P[9], P[0])), side = unit(sub(sub(P[5], P[17]), along.map((v) => v * sub(P[5], P[17]).reduce((s, x, i) => s + x * along[i], 0))));
const chain = (w, ids, dirs) => ids.slice(1).forEach((k, i) => { const l = len(sub(P[k], P[ids[i]])); w[k] = add(w[ids[i]], unit(dirs[i]), l); });
const apart = P.map((p) => p.slice()); chain(apart, [5, 6, 7, 8], [add(along, side, 0.35), add(along, side, 0.25), add(along, side, 0.15)]); chain(apart, [2, 3, 4], [add(along, side, 1.1), add(along, side, 0.9)]);
const flat = apart.map((p) => p.slice()); for (const [m, s] of [[9, 0.05], [13, -0.12], [17, -0.35]]) chain(flat, [m, m + 1, m + 2, m + 3], [add(along, side, s), add(along, side, s), add(along, side, s)]);
export const POSES = { pinch: P, apart, open: flat, fist: real.fist.world };

// a hand as the detector gives it: pose → pose by k, the point between its two fingertips at (x, y) of the picture, `size` = wrist to knuckle in widths of the picture
export function handAt([a, b, k], x, y, { size = 0.13, aspect = 4 / 3, rnd = null, shake = 1, tilt = 0 } = {}) {
  const g = rnd ? () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.283 * rnd()) : () => 0, c = Math.cos(tilt), s = Math.sin(tilt), w = POSES[a].map((p, i) => mix(p, POSES[b][i], k)).map(([X, Y, Z]) => [X * c - Y * s, X * s + Y * c, Z]).map((p) => [p[0] + g() * 0.0016 * shake, p[1] + g() * 0.0016 * shake, p[2] + g() * 0.004 * shake]);
  const m = mean(w[4], w[8]), z = size / Math.hypot(...sub(P[9], P[0]).slice(0, 2)), dx = g() * 0.0012 * shake, dy = g() * 0.0012 * shake;
  return { lm: w.map((p) => ({ x: x + dx + (p[0] - m[0]) * z, y: y + dy + (p[1] - m[1]) * z * aspect, z: p[2] * z })), world: w.map(([X, Y, Z]) => ({ x: X, y: Y, z: Z })) };
}

// how people write the ten digits: strokes of [x, y] in a unit box, as they see it (the camera, opposite them, sees it the other way round)
export const INK = {
  0: [[[0.6, 0.06], [0.32, 0.12], [0.17, 0.42], [0.22, 0.78], [0.48, 0.95], [0.74, 0.8], [0.84, 0.45], [0.72, 0.14], [0.55, 0.06]]],
  1: [[[0.5, 0.05], [0.49, 0.35], [0.48, 0.65], [0.47, 0.96]]],
  2: [[[0.18, 0.26], [0.3, 0.1], [0.56, 0.05], [0.78, 0.18], [0.76, 0.4], [0.5, 0.66], [0.2, 0.94], [0.5, 0.92], [0.84, 0.93]]],
  3: [[[0.2, 0.16], [0.44, 0.05], [0.72, 0.13], [0.72, 0.34], [0.46, 0.47], [0.74, 0.57], [0.78, 0.8], [0.52, 0.95], [0.18, 0.86]]],
  4: [[[0.3, 0.06], [0.24, 0.34], [0.2, 0.55], [0.5, 0.55], [0.84, 0.53]], [[0.68, 0.08], [0.66, 0.5], [0.64, 0.96]]],
  5: [[[0.32, 0.08], [0.28, 0.42], [0.55, 0.4], [0.78, 0.58], [0.72, 0.86], [0.46, 0.96], [0.2, 0.86]], [[0.32, 0.08], [0.55, 0.07], [0.8, 0.07]]],
  6: [[[0.7, 0.05], [0.42, 0.26], [0.24, 0.6], [0.32, 0.88], [0.56, 0.95], [0.75, 0.8], [0.68, 0.58], [0.46, 0.54], [0.28, 0.68]]],
  7: [[[0.14, 0.1], [0.5, 0.08], [0.84, 0.09], [0.62, 0.45], [0.42, 0.95]]],
  8: [[[0.72, 0.18], [0.5, 0.06], [0.28, 0.2], [0.4, 0.42], [0.66, 0.6], [0.72, 0.82], [0.48, 0.95], [0.26, 0.8], [0.36, 0.58], [0.62, 0.4], [0.74, 0.2]]],
  9: [[[0.72, 0.28], [0.52, 0.08], [0.28, 0.2], [0.3, 0.44], [0.54, 0.5], [0.72, 0.28], [0.7, 0.6], [0.62, 0.96]]],
};
const curve = (p, u) => { const f = u * (p.length - 1), i = Math.min(p.length - 2, Math.floor(f)), k = f - i, q = (j) => p[Math.max(0, Math.min(p.length - 1, j))]; return [0, 1].map((n) => { const [a, b, c, d] = [q(i - 1)[n], q(i)[n], q(i + 1)[n], q(i + 2)[n]]; return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k ** 3); }); };
const ease = (u) => u * u * u * (10 - 15 * u + 6 * u * u); // how an arm gets from one place to another

// one person: a list of moments, each with where the fingertips are and what the hand does. at(t) → what is there
export function person({ rnd, x = 0.36, y = 0.3, w = 0.2, size = 0.13, pace = 1, from = [0.45, 1.25], start = 0 }) {
  const acts = []; let t = start, pos = from, pose = 'apart'; const strokes = [];
  const act = (sec, to, b = pose, path = null) => { sec *= pace * (0.85 + 0.3 * rnd()); acts.push({ t, sec, a: pos, b: to, p0: pose, p1: b, path }); t += sec; pos = to; pose = b; return me; };
  const me = {
    acts, strokes, get t() { return t; }, wait: (s) => act(s, pos), go: (to, s = 0.55) => act(s, to), shape: (p, s = 0.14) => act(s, pos, p), leave: () => { act(0.5, from); return me; },
    show(s = 0.5) { act(0.2, from, rnd() < 0.5 ? 'fist' : 'apart'); act(0.6, [0.5, 0.5]); act(0.16, pos, 'open'); act(s, pos); return act(0.16, pos, 'apart'); }, // up from below, however the fingers happen to be, then open
    write(d, hold = 0.6) { for (const s of INK[d]) { const path = s.map(([X, Y]) => [x + (1 - X) * w * 0.8, y + Y * w * (4 / 3)]); act(0.5, path[0]); act(0.13, path[0], 'pinch'); act(0.05, path[0]); let l = 0; for (let i = 1; i < path.length; i++) l += Math.hypot(path[i][0] - path[i - 1][0], (path[i][1] - path[i - 1][1]) * 0.75); const t0 = t; act(0.25 + l / 0.42, path.at(-1), 'pinch', path); strokes.push({ d, path, t0, t1: t }); act(0.05, pos); act(0.14, pos, 'apart'); } act(hold, [pos[0] + 0.03, pos[1] + 0.02]); return me; },
    clear() { act(0.15, pos, 'open'); act(1.3, pos); return act(0.15, pos, 'apart'); },
    at(T) { const a = acts.find((q) => T < q.t + q.sec) || acts.at(-1), u = Math.max(0, Math.min(1, (T - a.t) / a.sec)), e = ease(u), [X, Y] = a.path ? curve(a.path, 0.5 * u + 0.5 * e) : mix(a.a, a.b, e); return T < start || T > t ? null : { pose: [a.p0, a.p1, e], x: X + 0.002 * Math.sin(T * 9.1), y: Y + 0.002 * Math.sin(T * 7.7 + 1), size }; },
  };
  return me;
}
// the camera and the model: which of the hands it reports at time t. shade: what the page asked it not to look at
export function camera(hands, { rnd, drop = 0.02, wild = 0.006, aspect = 4 / 3, shake = 1 } = {}) {
  let on = null; const seen = (h, s) => { const y = h.y + h.size * 0.9; if (h.y > 1.02 || h.x < 0 || h.x > 1 || h.y < 0) return false; if (!s) return true; const d = ([X, Y]) => Math.hypot(h.x - X, (Math.min(y, 1) - Y) / aspect); return !(s.keep && d(s.keep) > s.keep[2]) && !(s.hide || []).some((q) => d(q) < q[2]); };
  return (t, shade = null) => {
    const all = hands.map((h) => h.at(t)); if (on !== null && !(all[on] && seen(all[on], shade))) on = null; // it stays with one until that one is gone
    if (on === null) { const i = all.findIndex((h) => h && seen(h, shade)); if (i < 0) return null; on = i; }
    const h = all[on], r = rnd(); if (r < drop) return null; return handAt(h.pose, h.x + (r < drop + wild ? 0.4 * (rnd() - 0.5) : 0), h.y + (r < drop + wild ? 0.4 * (rnd() - 0.5) : 0), { size: h.size, aspect, rnd, shake });
  };
}
