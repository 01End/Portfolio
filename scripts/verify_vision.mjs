// Unit tests for the geometry between the MediaPipe detectors and the page
// (src/js/visionlogic.js). Pure functions, no DOM, no camera.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OneEuro, headFromFace, mainFace, palmCenter, isRaised, GestureGate, Hold, AirPen, handPose } from '../src/js/visionlogic.js';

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

console.log('AirPen (two real hands, as MediaPipe tracked them)');
const real = JSON.parse(readFileSync(new URL('./hands.json', import.meta.url)));
const pts = (L) => L.map(([x, y, z]) => ({ x, y, z }));
// the same hand with its fingertip somewhere else, turned towards the camera by `turn` radians
const at = (pose, x, y, turn = 0) => {
  const lm = pts(real[pose].lm), t = lm[8], c = Math.cos(turn), s = Math.sin(turn);
  return { lm: lm.map((p) => ({ x: p.x - t.x + x, y: p.y - t.y + y, z: p.z })), world: pts(real[pose].world).map((p) => ({ x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c })) };
};
// plays [pose, from, to, seconds] moves at `fps`; returns the strokes written
function write(moves, fps = 30, turn = 0) {
  const pen = new AirPen(), out = []; let t = 1, open = false;
  for (const [pose, a, b, sec] of moves) for (let i = 0; i < sec * fps; i++) {
    const u = i / (sec * fps), e = u * u * (3 - 2 * u), ev = pen.push(pose ? at(pose, a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, turn) : null, t += 1 / fps);
    if (ev === 'down') open = true; if (ev === 'up' && open) { out.push(pen.path.slice()); open = false; }
  }
  return out;
}
const A = [0.3, 0.3], B = [0.6, 0.7], C = [0.7, 0.3];
test('it tells a pointing hand from an open one, even tilted 40° towards the camera', () => {
  for (const turn of [0, 0.35, 0.7, -0.35]) { assert.equal(handPose(at('point', 0, 0, turn).world).pose, 'point'); assert.equal(handPose(at('open', 0, 0, turn).world).pose, 'open'); }
});
test('point, move, open: one stroke from start to end', () => {
  for (const fps of [30, 12]) { const s = write([['open', C, A, 0.5], ['point', A, A, 0.2], ['point', A, B, 0.9], ['open', B, B, 0.4]], fps); assert.equal(s.length, 1, `${fps} fps`); near(s[0][0][0], A[0], 0.03); near(s[0].at(-1)[0], B[0], 0.03); }
});
test('an open hand never writes', () => { assert.equal(write([['open', A, B, 1], ['open', B, C, 1]]).length, 0); });
test('without opening the hand: a pause ends the stroke, and the way to the next one is not drawn', () => {
  const s = write([['point', C, A, 0.5], ['point', A, A, 0.2], ['point', A, B, 0.8], ['point', B, B, 0.7], ['point', B, C, 0.5], ['point', C, C, 0.3], ['point', C, A, 0.8], ['point', A, A, 0.7]]);
  assert.equal(s.length, 2); near(s[0][0][0], A[0], 0.04); near(s[0].at(-1)[0], B[0], 0.04); near(s[1][0][0], C[0], 0.04); near(s[1].at(-1)[0], A[0], 0.04);
});
test('a hand that suddenly turns up elsewhere ends the stroke, and the way from there to the next start is not drawn', () => {
  for (const fps of [30, 12]) { const s = write([['point', C, A, 0.5], ['point', A, A, 0.2], ['point', A, B, 0.8], ['point', B, B, 0.7], ['point', [0.9, 0.8], C, 0.5], ['point', C, C, 0.3], ['point', C, A, 0.8], ['point', A, A, 0.7]], fps); assert.equal(s.length, 2, `${fps} fps`); near(s[1][0][0], C[0], 0.04, `${fps} fps`); near(s[1][0][1], C[1], 0.04, `${fps} fps`); }
});
test('losing the hand for two frames does not break a stroke; losing it for longer ends it', () => {
  assert.equal(write([['open', C, A, 0.4], ['point', A, B, 0.6], [null, A, A, 0.07], ['point', B, C, 0.6], ['open', C, C, 0.4]]).length, 1);
  assert.equal(write([['open', C, A, 0.4], ['point', A, B, 0.6], [null, A, A, 0.6]]).length, 1);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) { console.error('VISION TESTS FAILED'); process.exit(1); }
console.log('VISION TESTS PASSED');
