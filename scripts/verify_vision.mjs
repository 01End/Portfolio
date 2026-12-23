// Unit tests for the geometry between the MediaPipe detectors and the page
// (src/js/visionlogic.js). Pure functions, no DOM, no camera.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OneEuro, headFromFace, mainFace, palmCenter, isRaised, GestureGate, Hold, AirPen, HandLock, handPose } from '../src/js/visionlogic.js';
import { person, camera, handAt, random } from './people.mjs';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failed++; console.error(`  FAIL ${name}\n       ${e.message}`); }
}
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} expected ${b} ± ${eps}, got ${a}`);
const box = (cx, cy, w, h = w) => ({ originX: cx - w / 2, originY: cy - h / 2, width: w, height: h });
// a hand whose 21 landmarks all sit at (x, y): enough for palmCenter
const hand = (x, y) => Array.from({ length: 21 }, () => ({ x, y, z: 0 }));

console.log('headFromFace');
test('centred face → x = y = 0', () => {
  const h = headFromFace(box(320, 240, 160), 640, 480);
  near(h.x, 0, 1e-9); near(h.y, 0, 1e-9); near(h.xCm, 0, 1e-9); near(h.yCm, 0, 1e-9);
});
test('pinhole distance: z = f·W/w with f = (W/2)/tan(fov/2)', () => {
  const f = 320 / Math.tan(Math.PI / 6); // 60° fov, 640 px wide
  near(headFromFace(box(320, 240, 160), 640, 480).zCm, (f * 15) / 160, 1e-9);
});
test('half the box width → twice the distance', () => {
  const a = headFromFace(box(320, 240, 200), 640, 480).zCm, b = headFromFace(box(320, 240, 100), 640, 480).zCm;
  near(b / a, 2, 1e-9);
});
test('face on the image left = the visitor\'s right → x > 0 (unmirrored frame)', () => {
  const h = headFromFace(box(100, 240, 120), 640, 480);
  assert.ok(h.x > 0 && h.xCm > 0, `x=${h.x} xCm=${h.xCm}`);
});
test('face near the top of the frame → y > 0 (up positive)', () => {
  assert.ok(headFromFace(box(320, 60, 120), 640, 480).y > 0);
});
test('x and y clamp to [-1, 1]; zero-width box does not divide by zero', () => {
  const h = headFromFace({ originX: -400, originY: -400, width: 0, height: 0 }, 640, 480);
  assert.ok(h.x <= 1 && h.x >= -1 && h.y <= 1 && h.y >= -1 && Number.isFinite(h.zCm));
});
test('fov and face size options are honoured', () => {
  const a = headFromFace(box(320, 240, 160), 640, 480, { faceCm: 30 }).zCm, b = headFromFace(box(320, 240, 160), 640, 480).zCm;
  near(a / b, 2, 1e-9);
});

console.log('mainFace');
test('picks the largest face above the score threshold', () => {
  const d = [
    { boundingBox: box(100, 100, 300), categories: [{ score: 0.5 }] }, // big but unsure
    { boundingBox: box(300, 200, 120), categories: [{ score: 0.9 }] },
    { boundingBox: box(500, 200, 60), categories: [{ score: 0.95 }] },
  ];
  assert.equal(mainFace(d), d[1]);
});
test('no faces / none confident → null', () => {
  assert.equal(mainFace([]), null); assert.equal(mainFace(undefined), null);
  assert.equal(mainFace([{ boundingBox: box(0, 0, 10), categories: [{ score: 0.2 }] }]), null);
});

console.log('isRaised');
test('palm centre averages wrist + four knuckles', () => {
  const lm = hand(0, 0); [0, 5, 9, 13, 17].forEach((i, k) => { lm[i] = { x: k * 0.1, y: 0.5, z: 0 }; });
  const p = palmCenter(lm); near(p.x, 0.2, 1e-9); near(p.y, 0.5, 1e-9);
});
const face = { x: 0.4, y: 0.4, w: 0.2, h: 0.25 }; // top at y = 0.4, normalised, y down
test('palm above the top of the face → raised', () => assert.equal(isRaised(hand(0.5, 0.2), face), true));
test('palm at chin height → not raised', () => assert.equal(isRaised(hand(0.5, 0.6), face), false));
test('palm just at the face top is inside the 10% margin → not raised', () => assert.equal(isRaised(hand(0.5, 0.39), face), false));
test('no face: top quarter of the frame counts', () => {
  assert.equal(isRaised(hand(0.5, 0.1), null), true);
  assert.equal(isRaised(hand(0.5, 0.4), null), false);
});

console.log('GestureGate');
test('fires once after N stable frames, not before', () => {
  const g = new GestureGate({ frames: 3, minScore: 0.6 });
  assert.equal(g.push('Thumb_Up', 0.9), null);
  assert.equal(g.push('Thumb_Up', 0.9), null);
  assert.equal(g.push('Thumb_Up', 0.9), 'Thumb_Up');
  for (let i = 0; i < 10; i++) assert.equal(g.push('Thumb_Up', 0.9), null);
});
test('low scores and "None" never fire', () => {
  const g = new GestureGate({ frames: 2, minScore: 0.6 });
  for (let i = 0; i < 5; i++) { assert.equal(g.push('Victory', 0.4), null); assert.equal(g.push('None', 0.99), null); }
});
test('a flicker resets the count', () => {
  const g = new GestureGate({ frames: 3 });
  g.push('Victory', 0.9); g.push('Victory', 0.9); g.push('Thumb_Up', 0.9);
  assert.equal(g.push('Victory', 0.9), null);
});
test('the same gesture fires again after the hand relaxes', () => {
  const g = new GestureGate({ frames: 2 });
  g.push('Thumb_Up', 0.9); assert.equal(g.push('Thumb_Up', 0.9), 'Thumb_Up');
  g.push(null, 0); g.push(null, 0);
  g.push('Thumb_Up', 0.9); assert.equal(g.push('Thumb_Up', 0.9), 'Thumb_Up');
});

console.log('Hold');
test('progress rises with time and fires exactly once', () => {
  const h = new Hold(700);
  assert.deepEqual(h.update(true, 1000), { progress: 0, fire: false });
  near(h.update(true, 1350).progress, 0.5, 1e-9);
  assert.deepEqual(h.update(true, 1700), { progress: 1, fire: true });
  assert.deepEqual(h.update(true, 2500), { progress: 1, fire: false });
});
test('letting go resets it', () => {
  const h = new Hold(700);
  h.update(true, 0); h.update(true, 800);
  assert.deepEqual(h.update(false, 900), { progress: 0, fire: false });
  assert.equal(h.update(true, 1000).progress, 0);
  assert.equal(h.update(true, 1700).fire, true);
});

console.log('OneEuro');
test('first sample passes straight through', () => assert.equal(new OneEuro().filter(5, 0), 5));
test('a constant signal stays constant', () => {
  const f = new OneEuro(); let v; for (let i = 0; i < 50; i++) v = f.filter(3, i / 30); near(v, 3, 1e-12);
});
test('smooths jitter on a still signal', () => {
  const f = new OneEuro({ minCutoff: 0.8, beta: 4 });
  let s = 7; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5) * 0.1;
  let rawVar = 0, outVar = 0;
  for (let i = 0; i < 300; i++) { const r = rnd(), o = f.filter(r, i / 30); if (i > 30) { rawVar += r * r; outVar += o * o; } }
  assert.ok(outVar < rawVar * 0.5, `output variance ${outVar} vs raw ${rawVar}`);
});
test('a fast move is followed closely (higher beta → less lag)', () => {
  const lagged = (beta) => { const f = new OneEuro({ minCutoff: 0.8, beta }); let v = 0; for (let i = 0; i < 15; i++) v = f.filter(i < 1 ? 0 : i / 15, i / 30); return 14 / 15 - v; };
  assert.ok(lagged(4) < lagged(0), `lag beta=4 ${lagged(4)} vs beta=0 ${lagged(0)}`);
});
test('reset forgets the past', () => {
  const f = new OneEuro(); f.filter(0, 0); f.filter(0, 0.1); f.reset(); assert.equal(f.filter(9, 0.2), 9);
});

console.log('Hands (real ones, as MediaPipe tracked them)');
const real = JSON.parse(readFileSync(new URL('./hands.json', import.meta.url)));
const pts = (L) => L.map(([x, y, z]) => ({ x, y, z }));
const turned = (pose, turn) => { const c = Math.cos(turn), s = Math.sin(turn); return pts(real[pose].world).map((p) => ({ x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c })); };
test('it tells a pointing hand from an open one, even tilted 40° towards the camera', () => {
  for (const turn of [0, 0.35, 0.7, -0.35]) { assert.equal(handPose(turned('point', turn)).pose, 'point'); assert.equal(handPose(turned('open', turn)).pose, 'open'); }
});
test('a fist is not a pinch, although its thumb and finger are just as close', () => {
  for (const f of ['fist', 'fist2']) { const p = handPose(pts(real[f].world)); assert.equal(p.pose, 'fist', f); assert.ok(p.grip < 0.45, `grip ${p.grip}`); }
  for (const f of ['pinch', 'claw']) assert.equal(handPose(pts(real[f].world)).pose, 'pinch', f);
});

console.log('AirPen (thumb and finger together is ink)');
// plays [pose → pose, from, to, seconds] at `fps`; returns what the pen did
function write(moves, { fps = 30, from = 0 } = {}) {
  const pen = new AirPen(), out = { strokes: [], clears: 0 }; let t = 1;
  for (const [pose, a, b, sec] of moves) for (let i = 0; i < Math.round(sec * fps); i++) {
    const u = (i + 1) / Math.round(sec * fps), e = u * u * (3 - 2 * u), [p, q] = pose ? pose.split('>') : [], ev = pen.push(pose ? handAt([p, q || p, q ? e : 0], a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e) : null, t += 1 / fps);
    if (ev === 'up') out.strokes.push(pen.path.slice()); if (ev === 'clear') out.clears++;
  }
  return out;
}
const A = [0.3, 0.3], B = [0.6, 0.7], C = [0.7, 0.3], LOW = [0.4, 1.1];
test('pinch, move, let go: one stroke, from where the fingers met to where they parted', () => {
  for (const fps of [30, 20, 12]) { const s = write([['apart', C, A, 0.5], ['apart>pinch', A, A, 0.15], ['pinch', A, A, 0.1], ['pinch', A, B, 0.9], ['pinch', B, B, 0.1], ['pinch>apart', B, B, 0.15], ['apart', B, C, 0.6]], { fps }).strokes; assert.equal(s.length, 1, `${fps} fps`); near(s[0][0][0], A[0], 0.01); near(s[0][0][1], A[1], 0.015); near(s[0].at(-1)[0], B[0], 0.01); near(s[0].at(-1)[1], B[1], 0.015); }
});
test('raising a hand from below never writes: open, relaxed, as a fist, or with the fingers already together', () => {
  for (const p of ['open', 'apart', 'fist', 'pinch']) assert.equal(write([[p, LOW, A, 0.6], [p, A, B, 0.6], [p, B, C, 0.6]]).strokes.length, 0, p);
});
test('lowering it does not either', () => { assert.equal(write([['apart', A, A, 0.4], ['apart', A, LOW, 0.5], [null, A, A, 0.5]]).strokes.length, 0); });
test('two strokes with a move between them: the move is not drawn', () => {
  const s = write([['apart', C, A, 0.5], ['apart>pinch', A, A, 0.15], ['pinch', A, B, 0.8], ['pinch>apart', B, B, 0.15], ['apart', B, C, 0.4], ['apart>pinch', C, C, 0.15], ['pinch', C, A, 0.8], ['pinch>apart', A, A, 0.15], ['apart', A, A, 0.3]]).strokes;
  assert.equal(s.length, 2); near(s[0].at(-1)[0], B[0], 0.015); near(s[1][0][0], C[0], 0.015); near(s[1].at(-1)[0], A[0], 0.015);
});
test('an open hand held still clears once; a moving one does not', () => {
  assert.equal(write([['open', A, A, 3]]).clears, 1); assert.equal(write([['open', A, B, 0.5], ['open', B, C, 0.5], ['open', C, A, 0.5], ['open', A, C, 0.5]]).clears, 0);
});
test('losing the hand for two frames does not break a stroke; losing it for longer ends it', () => {
  const start = [['apart', C, A, 0.4], ['apart>pinch', A, A, 0.15], ['pinch', A, B, 0.6]];
  assert.equal(write([...start, [null, A, A, 0.07], ['pinch', B, C, 0.6], ['pinch>apart', C, C, 0.15], ['apart', C, C, 0.3]]).strokes.length, 1);
  assert.equal(write([...start, [null, A, A, 0.6]]).strokes.length, 1);
});

console.log('People (a simulated camera: trembling, dropped frames, other hands)');
// a person writes six digits; returns how many of their strokes arrived as they were written
function people(n, { fps = 25, others = false, ...o }) {
  let good = 0, all = 0, extra = 0;
  const far = (path, q) => Math.min(...path.map((p) => Math.hypot(p[0] - q[0], (p[1] - q[1]) * 0.75))), dense = (p) => p.flatMap((a, i) => (i ? Array.from({ length: 12 }, (_, k) => [0, 1].map((j) => p[i - 1][j] + ((a[j] - p[i - 1][j]) * k) / 12)) : [a]));
  for (let k = 0; k < n; k++) {
    const rnd = random(k * 97 + 3), me = person({ rnd, start: others ? 1.5 : 0.2, ...o }).show(others ? 1.4 : 0.5); for (let i = 0; i < 6; i++) me.write(Math.floor(rnd() * 10)); me.leave();
    const cam = camera([...(others ? [person({ rnd, from: [0.2, 0.93] }).shape('fist').wait(60), person({ rnd, size: 0.06, from: [0.9, 0.9] }).go([0.8, 0.5], 1).wait(60)] : []), me], { rnd, ...o }), lock = new HandLock(), pen = new AirPen(), out = [];
    for (let t = 0; t < me.t + 0.6;) { t += (0.7 + 0.6 * rnd()) / fps; const h = lock.push(cam(t, lock.shade(t)), t), e = pen.push(h, t); lock.busy = pen.close > 0.35 || pen.speed > 0.12; if (e === 'down') lock.used = true; if (e === 'up') out.push(pen.path.slice()); }
    all += me.strokes.length; const used = new Set(); for (const s of me.strokes) { const d = dense(s.path), i = out.findIndex((p, j) => !used.has(j) && p.length > 2 && far(p, s.path[0]) < 0.03 && far(p, s.path.at(-1)) < 0.03 && p.every((q) => far(d, q) < 0.035)); if (i >= 0) { used.add(i); good++; } } extra += out.length - used.size;
  }
  return { good: good / all, extra: extra / all, text: `${good}/${all} strokes as written, ${extra} that were not` };
}
for (const [name, o, least] of [['30 fps', { fps: 30 }, 0.98], ['12 fps', { fps: 12 }, 0.93], ['shaky hands', { shake: 2.2, drop: 0.05 }, 0.93], ['in a hurry', { pace: 0.65 }, 0.95], ['far from the camera', { size: 0.07, w: 0.16 }, 0.92], ['with a hand on the keyboard and somebody behind', { others: true }, 0.93]])
  test(name, () => { const r = people(12, o); assert.ok(r.good >= least && r.extra <= 1.05 - least, r.text); });
test('nobody holds up a hand: a typing hand and one far away never get the pen', () => {
  const rnd = random(5), cam = camera([person({ rnd, from: [0.2, 0.93] }).shape('fist').wait(20), person({ rnd, size: 0.03, from: [0.9, 0.9] }).go([0.8, 0.5], 1).wait(20)], { rnd }), lock = new HandLock(); let n = 0;
  for (let t = 0; t < 20; t += 0.04) if (lock.push(cam(t, lock.shade(t)), t)) n++; assert.equal(n, 0);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) { console.error('VISION TESTS FAILED'); process.exit(1); }
console.log('VISION TESTS PASSED');
