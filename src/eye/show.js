// ------------------------------------------------------------------
// What the canvas shows for every place on the page. The page is one
// long fall: into a pupil, through the picture that was reflected in
// it, and out towards the next eye. s is where you are: 0 the falcon,
// 1 to 3 the projects, 4 the wall, 5 the end; anything between two
// whole numbers is the fall from one to the other.
// ------------------------------------------------------------------
import { EYES } from './eyes.js';
import { living, clamp, mix, ease } from './living.js';
import { place, tilePlace, mirrored, scenePlace, FADE } from './layout.js';

const seg = (a, b, x) => clamp((x - a) / (b - a), 0, 1), TAU = Math.PI * 2;
const lerpRect = (a, b, k) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k) });
const backOut = (x, s = 1.3) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
export const WARP = ['falcon', 'cat', 'siren', 'horse', 'lens', 'camel', 'headlight', 'dog', 'button', 'falcon']; // the order the opening flies through them
const ORDER = [3, 0, 6, 1, 7, 4, 2, 5];

// v: { W, H, FH, tall, boxes } sizes; hand: the pointer; watch: something on the screen an eye is following
export function createShow({ stage, secs, tiles, byId, v, hand, watch, intro, jump, dive, calm, coarse, film }) {
  const eyes = {}; Object.keys(EYES).forEach((n, i) => { eyes[n] = living(n, { calm, seed: i }); }); eyes.yours = living('falcon', { calm, seed: 11 });
  const light = [1, 1], par = [0, 0], FW = coarse ? 480 : 640, falling = { sceneWidth: FW, sceneFps: coarse ? 9 : 20 }, // one drawing for the eye and for the room behind it; while it rushes past, a few a second will do
    full = () => ({ x: 0, y: 0, w: v.W, h: v.FH });
  const filled = () => ({ cx: v.W / 2, cy: v.FH / 2, w: Math.max(v.W * 1.08, v.FH * 1.44) }); // a scene that covers the whole screen
  const fade0 = () => FADE[v.tall ? 'tall' : 'wide'], lift = (f, k) => [f[0], f[1], f[2] - 1.1 * k, f[3] - 1.1 * k]; // k = 1: the dark side for the words is gone

  // ---------- what the eyes look at ----------
  let glance = { el: null, until: 0, next: 5 };
  function look(t, cx, cy, el) {
    const big = Math.max(v.W, v.FH), to = (x, y, f = 1.5) => [(x - cx) / big * f, -(y - cy) / big * f];
    if (watch.until > t) return to(watch.x, watch.y, 2.6);
    if (hand.seen && t - hand.at < (coarse ? 1.3 : 2.8)) { glance.next = t + 1.2; return to(hand.x, hand.y); }
    if (el && t > glance.next) { glance = { el, until: t + 0.85, next: t + 6.5 }; } // people look where eyes look
    if (glance.el && glance.el === el && t < glance.until) { const r = el.getBoundingClientRect(); return to(r.left + r.width / 2, r.top + r.height / 2, 1.9); }
    return hand.seen && !coarse ? to(hand.x, hand.y) : [0, 0]; // at you
  }
  function opts(e, L, extra) { return { cx: L.cx, cy: L.cy, half: L.half, gaze: e.gaze, lid: e.lid, pupil: e.pupil, gain: EYES[e.name].expo || 1, light: EYES[e.name].lamp ? [light[0], light[1] * e.lamp] : light, par: [par[0] + e.gaze[0] * 0.03, par[1] + e.gaze[1] * 0.03], expo: 1.16, sceneWidth: FW, sceneFps: coarse ? 20 : 30, spin: !calm, ...extra }; }

  // ---------- one big eye, at rest ----------
  function drawEye(i, t, dt, expo = 1) {
    const name = secs[i].dataset.eye, e = eyes[name], L = place(name, v.W, v.H, v.tall), cta = secs[i].querySelector('[data-look]'); e.held = 0; e.want = hand.seen && Math.hypot(hand.x - L.cx, hand.y - L.cy) < L.half * 0.45 ? 1.32 : 1; e.update(dt, t, look(t, L.cx, L.cy, cta));
    stage.eye(name, full(), opts(e, L, { fade: fade0(), shut: jump.k, expo: 1.16 * expo }), t);
  }

  // ---------- the fall ----------
  // into the pupil of eye i, and on through its scene
  function into(i, t, dt, k) {
    const name = secs[i].dataset.eye, e = eyes[name], L = place(name, v.W, v.H, v.tall), F = filled(), m = mirrored(name), h1 = F.w / m.w, a = seg(0, 0.54, k), p = ease(a), h = L.half * Math.pow(h1 / L.half, a), x = mix(L.cx + m.x * L.half, F.cx, p), y = mix(L.cy - m.y * L.half, F.cy, p), on = ease((a - 0.40) / 0.36), past = seg(0.54, 1, k);
    if (on < 1) { e.held = 0; e.want = 1; e.update(dt, t, [0, 0], { sleepy: 99 }); stage.eye(name, full(), opts(e, { cx: x - m.x * h, cy: y + m.y * h, half: h }, { gaze: [e.gaze[0] * (1 - p), e.gaze[1] * (1 - p)], pupil: mix(e.pupil, 1.75, p), fade: lift(fade0(), p), shut: jump.k, ...falling }), t); }
    if (on > 0) stage.flat(EYES[name].scene, full(), { cx: x, cy: y, w: m.w * h * Math.pow(6, past), alpha: on, expo: 1.3 * (1 - ease((past - 0.06) / 0.56)), rush: 0.5 * ease((k - 0.26) / 0.34), taps: coarse ? 8 : 14, shut: jump.k, ...falling }, t);
  }
  // and out of it: the next eye comes at you, and opens on the way
  function outOf(i, t, dt, k) {
    const b = seg(0.40, 1, k); if (b <= 0) return; const name = secs[i].dataset.eye, e = i === 5 ? eyes.yours : eyes[name], E = EYES[name], f = i === 5 && v.tall ? FADE.end : fade0(), L = place(name, v.W, v.H, v.tall), z = Math.pow(20, b - 1), cx = v.W / 2, cy = v.FH / 2, wide = ease((b - 0.46) / 0.46), r1 = mix(E.size * 1.42, 2.3, wide);
    e.held = 1 - ease((b - 0.45) / 0.36); e.want = mix(1.7, 1, b); e.update(dt, t, b > 0.9 ? look(t, L.cx, L.cy, null) : [0, 0], { sleepy: 99 });
    stage.eye(name, full(), opts(e, { cx: mix(cx, L.cx, z), cy: mix(cy, L.cy, z), half: L.half * z }, { mask: wide < 1 ? [r1 * 0.72, r1] : null, alpha: ease(b / 0.1), fade: lift(f, 1 - ease((b - 0.62) / 0.38)), shut: jump.k, ...(b < 0.9 ? falling : null) }), t);
  }

  // ---------- the wall ----------
  function tile(j, t, dt, r, { open = 1, mask = null, alpha = 1, dim = 1 } = {}) {
    const last = j === 8, name = last ? 'falcon' : tiles[j].dataset.tile, e = last ? eyes.yours : eyes[name], L = tilePlace(name, r), hot = mask ? false : tiles[j].matches(':hover, :focus-visible'); e.held = last ? 1 : calm ? 0 : 1 - open; e.want = hot ? 1.4 : 1;
    e.update(dt, t + j * 0.02, look(t, L.cx, L.cy, null)); if (dive.k > 0 && dive.id && byId[dive.id].eye === name && !last) return;
    const zoom = 1 + (e.zoom = mix(e.zoom || 0, hot ? 0.1 : 0, Math.min(1, dt * 9))), m = mask ? mask / L.half : 0;
    stage.eye(name, r, opts(e, { ...L, half: L.half * zoom }, { mask: mask ? [m * 0.9, m] : null, alpha, fade: [0, 1, -0.55, 0.42], shut: jump.k, expo: (last ? 0.75 : 1.16) * dim * dive.dim, sceneWidth: 256, sceneFps: coarse ? (mask ? 2 : 7) : 12, sceneTime: calm ? 3.2 : t + j * 1.7, lid: last ? 1 : e.lid }), t);
  }
  const disc = (cx, cy, r) => ({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }), corner = (b) => Math.hypot(b.w, b.h) / 2 * 1.12;
  // every few seconds a blink runs across the wall, from one corner to the other
  const wave = { next: 0, start: 0, i: 99, seen: -9 };
  function drawWall(t, dt) {
    if (!calm) { if (t - wave.seen > 0.5) { wave.next = t + 0.9; wave.i = 99; } wave.seen = t; if (t > wave.next) { wave.start = t; wave.i = 0; wave.next = t + 6.5; } const cols = v.tall ? 2 : 3, at = (j) => j % cols + Math.floor(j / cols), line = [0, 1, 2, 3, 4, 5, 6, 7].sort((a, b) => at(a) - at(b)); while (wave.i < 8 && t > wave.start + at(line[wave.i]) * 0.13) eyes[tiles[line[wave.i++]].dataset.tile].blink(t); }
    v.boxes.forEach((b, j) => tile(j, t, dt, b));
  }
  // nine eyes fly out of the fire, circle once, and take their places
  function swarm(t, dt, k) {
    const s = seg(0.42, 1, k); if (s <= 0) return; const m = Math.min(v.W, v.FH), cx = v.W / 2, cy = v.FH * 0.47;
    [8, 0, 1, 2, 3, 4, 5, 6, 7].forEach((j) => { const b = v.boxes[j], q = seg(j * 0.012, 0.46 + j * 0.012, s), g = seg(0.44 + j * 0.028, 0.76 + j * 0.028, s), go = g <= 0 ? 0 : g >= 1 ? 1 : backOut(ease(g), 0.9), th = j / 9 * TAU - 1.2 + s * 3.4, rad = m * (v.tall ? 0.34 : 0.33) * backOut(q), r0 = m * 0.125 * ease(q * 1.3) * (1 + 0.14 * Math.sin(s * 9 + j)), D = disc(cx + Math.cos(th) * rad * (v.tall ? 1 : 1.5), cy + Math.sin(th) * rad * (v.tall ? 1.35 : 0.95), Math.max(1, r0)), r = lerpRect(D, b, go); if (r.w < 2 || r.h < 2) return;
      tile(j, t, dt, r, { open: ease((s - 0.2 - j * 0.03) / 0.3), mask: g >= 1 ? null : mix(Math.max(1, r0), corner(b), ease(g)), alpha: ease(q * 3) }); });
  }
  // they shut, and the last one takes them all in
  function drawEnd(t, dt, k) {
    const e = eyes.yours, b = v.boxes[8]; e.mine = mix(e.mine || 0, film()?.film ? 1 : 0, Math.min(1, dt * 3)); const L0 = tilePlace('falcon', b), L1 = place('falcon', v.W, v.H, v.tall), c = ease(k / 0.36), g = ease((k - 0.30) / 0.64), f = FADE[v.tall ? 'end' : 'wide'], o = ease((k - 0.12) / 0.26), L = { cx: mix(L0.cx, L1.cx, g), cy: mix(L0.cy, L1.cy, g), half: L0.half * Math.pow(L1.half / L0.half, g) };
    // its tile turns round first, and then the circle grows until it is the screen
    const r0 = Math.min(b.w, b.h) * 0.5, r = g > 0 ? full() : lerpRect(b, disc(L0.cx, L0.cy, r0 * 1.02), c), R = g > 0 ? mix(corner(b), r0, c) * Math.pow(Math.hypot(v.W, v.FH) * 1.25 / r0, g) : mix(corner(b), r0, c), dim = g;
    const mine = () => { e.held = 1 - o; e.want = k < 0.95 ? mix(1, 1.9, ease((k - 0.2) / 0.3)) : 1.25; e.update(dt, t, k > 0.98 ? look(t, L.cx, L.cy, secs[5].querySelector('[data-look]')) : [0, 0], { sleepy: k < 0.98 ? 99 : 1 }); stage.eye('falcon', r, opts(e, L, { mask: k < 0.999 ? [R / L.half * 0.86, R / L.half] : null, fade: [mix(0, f[0], dim), mix(1, f[1], dim), mix(-0.55, f[2], dim), mix(0.42, f[3], dim)], shut: jump.k, expo: mix(0.75, 1.16, o) * (1 - e.mine) }), t); };
    mine(); if (k < 0.8) ORDER.forEach((n, j) => { const B = v.boxes[j], q = seg(0.10 + n * 0.035, 0.50 + n * 0.035, k); if (q >= 1) return; const th = Math.atan2(B.y + B.h / 2 - L.cy, B.x + B.w / 2 - L.cx) + 2.4 * q * q, d = Math.hypot(B.y + B.h / 2 - L.cy, B.x + B.w / 2 - L.cx) * (1 - q * q), r0 = Math.min(B.w, B.h) * 0.5 * (1 - 0.94 * q * q), c = ease(q / 0.35), D = disc(L.cx + Math.cos(th) * d, L.cy + Math.sin(th) * d, Math.max(1, r0)); tile(j, t, dt, lerpRect(B, D, c), { open: 1 - ease(q / 0.3) * 0.55, mask: q > 0 ? mix(corner(B), Math.max(1, r0), c) : null, alpha: 1 - ease((q - 0.86) / 0.14) }); });
  }

  // ---------- in through the pupil of a project, and staying there ----------
  function drawDive(t, dt) {
    const name = byId[dive.id].eye, e = eyes[name], k = dive.k, F = scenePlace(v.W, v.H, v.tall), m = mirrored(name), h1 = F.w / m.w, D = dive.from, h = D.half * Math.pow(h1 / D.half, k), p = ease(k), x = mix(D.cx + m.x * D.half, F.cx, p), y = mix(D.cy - m.y * D.half, F.cy, p), a = ease((k - 0.42) / 0.34), r = dive.rect ? lerpRect(dive.rect, full(), ease(k / 0.45)) : full(), f0 = fade0(), f1 = FADE[v.tall ? 'tallScene' : 'wideScene'], out = dive.rect ? 1 - ease(k / 0.45) : 0;
    if (a < 1) { e.held = 0; e.want = 1 + 0.5 * p; e.update(dt, t, [0, 0], { sleepy: 99 }); stage.eye(name, r, opts(e, { cx: x - m.x * h, cy: y + m.y * h, half: h }, { gaze: [e.gaze[0] * (1 - p), e.gaze[1] * (1 - p)], fade: lift(f0, out), sceneTime: t - dive.t0, sceneWidth: 640 }), t); }
    if (a > 0) stage.flat(EYES[name].scene, r, { cx: x + par[0] * 260 * a, cy: y - par[1] * 260 * a - dive.up, w: m.w * h * (1 + 0.012 * Math.sin(t * 0.4)), alpha: a, fade: [f1[0], f1[1], mix(-1, f1[2], a), mix(-0.6, f1[3], a)], expo: 1.25 * dive.shade, shut: dive.next, rush: 0.4 * Math.sin(Math.PI * k), sceneTime: calm ? 5.4 : t - dive.t0, sceneWidth: Math.min(1200, Math.round(F.w * stage.dpr / 300) * 300) }, t);
  }

  // ---------- the opening ----------
  const ring = () => Math.min(v.W * 0.3, innerHeight * 0.24, 210);
  let route = null; // the eyes that had arrived when the flight began
  function drawIntro(t, dt) {
    const L0 = { cx: v.W / 2, cy: innerHeight / 2, half: ring() / 0.3255 }, L1 = place('falcon', v.W, v.H, v.tall), e = eyes.falcon; e.held = intro.lid; e.want = intro.pupil; e.update(dt, t, [intro.gx, intro.gy], { sleepy: 99 });
    if (intro.warp <= 0) { stage.eye('falcon', full(), opts(e, L0, { fade: null, expo: 1.16 * intro.expo, shut: jump.k, lid: Math.max(intro.lid, e.lid) }), t); return; }
    route ||= WARP.filter((n, i) => i === 0 || i === WARP.length - 1 || stage.best(n)); // an eye inside an eye inside an eye
    const n = route.length - 1, z = Math.min(0.9999, intro.warp) * n, i = Math.floor(z), f = z - i, Z = 6.5, size = (q) => (q === n ? L1.half : q === 0 ? L0.half : ring() * 1.02 / (EYES[route[q]].size * 0.88)), c = i + 1 === n ? { cx: mix(L0.cx, L1.cx, Math.pow(Z, f - 1)), cy: mix(L0.cy, L1.cy, Math.pow(Z, f - 1)) } : L0;
    const near = (q) => { const g = eyes[route[q]]; if (g !== e) { g.held = 0; g.want = 1.5; g.update(dt, t, [0, 0], { sleepy: 99 }); } return g; }, A = near(i), B = near(i + 1), zoom = Math.pow(Z, f), E = EYES[route[i + 1]], wide = ease((f - 0.42) / 0.5), r1 = mix(E.size * 1.42, 2.3, wide);
    if (zoom < Z * 0.93) stage.eye(route[i], full(), opts(A, { cx: L0.cx, cy: L0.cy, half: size(i) * zoom }, { fade: null, gaze: [0, 0], lid: 0, pupil: 1.75, glint: 1 - f, shut: jump.k, sceneWidth: 256 }), t);
    stage.eye(route[i + 1], full(), opts(B, { ...c, half: size(i + 1) * Math.pow(Z, f - 1) }, { mask: wide < 1 ? [r1 * 0.72, r1] : null, alpha: ease(f / 0.16), gaze: [0, 0], lid: 1 - ease((f - 0.1) / 0.4), pupil: i + 1 === n ? 1 : 1.75, fade: i + 1 === n ? lift(fade0(), 1 - ease((f - 0.55) / 0.45)) : null, shut: jump.k, sceneWidth: i + 1 === n ? (coarse ? 480 : 640) : 256 }), t);
  }

  // leap: [from, to, how far], a fall between two places that are not neighbours
  function frame(t, dt, s, leap) {
    const hx = hand.seen ? clamp(hand.x / v.W * 2 - 1, -1, 1) : 0, hy = hand.seen ? clamp(1 - hand.y / v.FH * 2, -1, 1) : 0, w = Math.min(1, dt * 3.5); light[0] += (1 - hx * 0.42 - light[0]) * w; light[1] += (1 + hx * 0.42 - light[1]) * w; par[0] += (hx * 0.03 - par[0]) * w; par[1] += (hy * 0.024 - par[1]) * w; if (calm) { light[0] = light[1] = 1; par[0] = par[1] = 0; }
    stage.clear(); s = clamp(s, 0, 5);
    if (intro.on) { drawIntro(t, dt); return; } if (dive.k >= 1) { drawDive(t, dt); return; }
    if (calm) { const j = Math.round(s), on = 1 - ease(Math.abs(s - j) * 2.2); if (j < 4) drawEye(j, t, dt, on); else if (j === 4) drawWall(t, dt); else drawEnd(t, dt, 1); }
    else if (leap) { const [a, b, k] = leap; into(a, t, dt, k); if (b === 4) swarm(t, dt, k); else outOf(b, t, dt, k); }
    else { const i = Math.min(4, Math.floor(s)), k = s - i; if (k < 0.0005 && i < 4) drawEye(i, t, dt); else if (i < 4) { into(i, t, dt, k); if (i < 3) outOf(i + 1, t, dt, k); else swarm(t, dt, k); } else if (k < 0.0005) drawWall(t, dt); else drawEnd(t, dt, k); }
    if (dive.k > 0) drawDive(t, dt);
  }
  const warm = () => [...['doha', 'basket', 'race', 'tower'].map((n) => () => stage.prime(n, FW, 0.01)), ...Object.values(EYES).map((E) => () => stage.prime(E.scene, 256, 0.01))]; // drawn ahead of time, so the first fall does not stutter
  return { eyes, frame, look, ring, warm, light, par, disc };
}
