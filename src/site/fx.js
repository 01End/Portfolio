// ------------------------------------------------------------------
// Everything that flies: a second, see-through canvas in front of the
// eyes and behind the words. Sparks while you fall, the shopping that
// shoots out of the cat's eye, a hundred horses running rings around the
// horse, the embers, and whatever comes loose when you poke an eye.
// ------------------------------------------------------------------
import { clamp, mix, ease } from '../eye/living.js';
import { horse } from '../eye/scenes.js';

const TAU = Math.PI * 2, GOLD = '#f0b21a', BONE = '#f5ecdd', NIGHT = '#0b0a09', HEAD = "'Bricolage Grotesque Variable', sans-serif";
const seg = (a, b, x) => clamp((x - a) / (b - a), 0, 1), backOut = (x, s = 1.9) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2);
const rand = (seed) => { let n = seed; return () => ((n = (n * 9301 + 49297) % 233280) / 233280); };
const sheet = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); return c; };
const grad = (g, x0, y0, x1, y1, ...c) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
const oval = (g, x, y, a, b, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, a, b, rot, 0, TAU); g.fillStyle = fill; g.fill(); };
const path = (g, d, fill) => { g.fillStyle = fill; g.fill(new Path2D(d)); };
const face = (g, x, y, r, c) => { oval(g, x, y, r, r * 0.88, c); path(g, `M${x - r * 0.92} ${y - r * 0.2}L${x - r * 0.8} ${y - r * 1.25}L${x - r * 0.12} ${y - r * 0.78}ZM${x + r * 0.92} ${y - r * 0.2}L${x + r * 0.8} ${y - r * 1.25}L${x + r * 0.12} ${y - r * 0.78}Z`, c); oval(g, x - r * 0.36, y - r * 0.05, r * 0.1, r * 0.15, '#2a1a10'); oval(g, x + r * 0.36, y - r * 0.05, r * 0.1, r * 0.15, '#2a1a10'); oval(g, x, y + r * 0.24, r * 0.1, r * 0.07, '#d4706a'); };

// ---------- the shop: made-up products, 200 units to a side ----------
const SHOP = [
  (g) => { path(g, 'M46 26H154L148 44 160 60 156 184Q100 194 44 184L40 60 52 44Z', grad(g, 40, 0, 160, 0, '#a85a10', '#ffb54a', '#f08f22', '#8a4408')); path(g, 'M46 26H154L150 38H50Z', '#ffd89a'); box(g, 56, 70, 88, 92, 20, '#fff3dd'); face(g, 100, 122, 27, '#e08a26'); },
  (g) => { path(g, 'M30 62Q32 40 54 40H150Q170 40 172 62L176 166Q176 182 160 182H42Q26 182 26 166Z', grad(g, 26, 0, 176, 0, '#1e568c', '#6db8f5', '#3d86c8', '#143c66')); path(g, 'M70 40Q72 14 100 14T130 40H118Q116 26 100 26T82 40Z', '#dcecfa'); oval(g, 100, 116, 48, 42, '#f2f8ff'); for (let i = 0; i < 26; i++) oval(g, 100 + Math.sin(i * 7.3) * 34, 116 + Math.cos(i * 4.1) * 27, 3.4, 2.8, i % 3 ? '#9fb6ca' : '#6b8aa6'); },
  (g) => { g.strokeStyle = '#d9a25a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(28, 184); g.lineTo(104, 96); g.stroke(); [['#ff5d7e', -0.5], ['#ffb02e', 0.02], ['#3ec7b0', 0.52]].forEach(([c, a]) => { g.save(); g.translate(104, 96); g.rotate(0.75 + a); path(g, 'M0 0C-26 -28 -22 -78 0 -104C22 -78 26 -28 0 0Z', grad(g, -20, 0, 20, 0, c, '#fff2e0', c)); g.strokeStyle = 'rgba(60,20,20,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -96); g.stroke(); g.restore(); }); oval(g, 104, 96, 9, 9, '#f5ecdd'); },
  (g) => { box(g, 34, 62, 132, 92, 18, grad(g, 34, 0, 166, 0, '#6b1f2b', '#f26d78', '#c83d4c', '#561420')); oval(g, 100, 62, 66, 20, '#f6dfe0'); oval(g, 100, 62, 52, 14, '#c9a9a8'); path(g, 'M62 116Q92 92 122 116Q92 140 62 116ZM118 116L142 100V132Z', '#fff3dd'); oval(g, 80, 113, 3.4, 3.4, '#3a1014'); },
  (g) => { oval(g, 100, 100, 62, 62, (() => { const q = g.createRadialGradient(78, 74, 6, 100, 100, 66); q.addColorStop(0, '#ffe3f0'); q.addColorStop(0.4, '#ff7fb4'); q.addColorStop(1, '#8d2358'); return q; })()); g.strokeStyle = 'rgba(255,240,248,.75)'; g.lineWidth = 4; [-40, -14, 14, 40].forEach((o) => { g.beginPath(); g.ellipse(100 + o * 0.5, 100, 20 + Math.abs(o) * 0.6, 58, 0.5, 0, 5); g.stroke(); }); },
  (g) => { path(g, 'M22 92H178L160 156Q156 168 142 168H58Q44 168 40 156Z', grad(g, 22, 0, 178, 0, '#1b6b5a', '#67dcc0', '#2fa389', '#0e463a')); oval(g, 100, 92, 78, 19, '#d6f7ee'); oval(g, 100, 92, 64, 14, '#7a4a22'); for (let i = 0; i < 16; i++) oval(g, 100 + Math.sin(i * 5.1) * 52, 88 + Math.cos(i * 3.3) * 8, 9, 6, i % 2 ? '#a8692f' : '#8f5626'); },
  (g) => { g.strokeStyle = '#e7a3a0'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(150, 128); g.bezierCurveTo(186, 128, 158, 78, 186, 66); g.stroke(); path(g, 'M18 128C36 72 118 62 150 104Q166 130 148 142H34Q12 142 18 128Z', grad(g, 0, 70, 0, 146, '#e9e4da', '#8f8a80')); oval(g, 84, 82, 20, 22, '#f0b8b2', 0.3); oval(g, 46, 112, 5, 6, '#1c1712'); oval(g, 18, 130, 6, 5, '#e7837e'); },
  (g) => { g.save(); g.translate(100, 100); g.rotate(-0.6); box(g, -18, -6, 36, 96, 18, grad(g, -18, 0, 18, 0, '#3b2a78', '#9a82f0', '#4e3a9a')); box(g, -52, -86, 104, 62, 26, grad(g, -52, 0, 52, 0, '#4d3b9c', '#b7a4ff', '#5a46ae')); g.strokeStyle = '#efe9ff'; g.lineWidth = 4; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(-40 + i * 10, -84); g.lineTo(-40 + i * 10, -100); g.stroke(); } g.restore(); },
  (g) => { g.lineWidth = 20; g.strokeStyle = grad(g, 30, 0, 170, 0, '#7a1420', '#ff5a62', '#a81f2c'); g.beginPath(); g.ellipse(100, 84, 66, 46, 0, 0, TAU); g.stroke(); oval(g, 100, 146, 23, 23, (() => { const q = g.createRadialGradient(92, 138, 2, 100, 146, 24); q.addColorStop(0, '#fff3c8'); q.addColorStop(0.5, '#f0b21a'); q.addColorStop(1, '#8a5d00'); return q; })()); box(g, 97, 148, 6, 18, 3, '#5a3c00'); oval(g, 100, 149, 6, 6, '#5a3c00'); },
];
const PRICES = [68, 45, 19]; // the three it picks: the same ones as in the reflection

export function createFx({ canvas, v, pupil, hand, watch, coarse }) {
  const g = canvas.getContext('2d'), R = rand(17), many = coarse ? 0.6 : 1; let D = 1, dirty = false; const size = () => Math.min(v.W, v.FH);
  function resize() { D = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2); const w = Math.round(v.W * D), h = Math.round(v.FH * D); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
  const put = (img, x, y, w, rot = 0, a = 1, fx = 1) => { if (a <= 0.004 || w < 0.5) return; const c = Math.cos(rot) * D, s = Math.sin(rot) * D, h = w * img.height / img.width; g.globalAlpha = Math.min(1, a); g.setTransform(c * fx, s * fx, -s, c, x * D, y * D); g.drawImage(img, -w / 2, -h / 2, w, h); };
  const plain = () => { g.setTransform(D, 0, 0, D, 0, 0); g.globalAlpha = 1; };

  // ---------- pictures, painted the first time they are needed ----------
  const made = {}, once = (k, fn) => (made[k] ||= fn());
  const shop = () => once('shop', () => SHOP.map((paint) => sheet(260, 260, (q) => { q.scale(1.3, 1.3); paint(q); q.globalCompositeOperation = 'source-atop'; q.fillStyle = grad(q, 30, 20, 180, 190, 'rgba(255,236,200,.28)', 'rgba(255,236,200,0)', 'rgba(10,6,4,.42)'); q.fillRect(0, 0, 200, 200); })));
  const spark = (c) => once(`s${c}`, () => sheet(64, 64, (q) => { const k = q.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, '#fff8e6'); k.addColorStop(0.16, c); k.addColorStop(0.42, `${c}55`); k.addColorStop(1, `${c}00`); q.fillStyle = k; q.fillRect(0, 0, 64, 64); }));
  const FRAMES = 12, herd = () => once('herd', () => [BONE, GOLD].map((c) => Array.from({ length: FRAMES }, (_, i) => sheet(168, 120, (q) => horse(q, 88, 62, 46, (i / FRAMES) * TAU, c)))));
  const feather = (k) => once(`f${k}`, () => sheet(90, 260, (q) => {
    const c = [['#39424f', '#8793a6', '#c9d0da'], ['#2b2f38', '#5d6675', '#a8b1bf'], ['#8a7456', '#d9c39c', '#fbf1da']][k], r = rand(k * 977 + 5); path(q, 'M44 226C18 206 8 150 14 96C18 52 32 22 52 6C70 34 78 84 72 138C68 184 58 212 46 226Z', grad(q, 12, 0, 76, 0, c[0], c[1], c[2], c[1]));
    q.globalCompositeOperation = 'source-atop'; q.lineWidth = 1.1; for (let y = 0; y < 250; y += 3.2) { q.strokeStyle = r() < 0.5 ? 'rgba(10,12,16,.34)' : 'rgba(255,255,255,.2)'; q.beginPath(); q.moveTo(46, y + 26); q.quadraticCurveTo(26, y + 10, 4, y - 6); q.moveTo(46, y + 26); q.quadraticCurveTo(64, y + 12, 88, y - 2); q.stroke(); }
    for (let i = 0; i < 4; i++) { const y = 46 + i * 40; q.strokeStyle = k === 2 ? 'rgba(96,66,34,.62)' : 'rgba(14,16,22,.5)'; q.lineWidth = 13; q.beginPath(); q.moveTo(2, y - 8); q.quadraticCurveTo(46, y + 22, 88, y - 4); q.stroke(); }
    q.globalCompositeOperation = 'destination-out'; [[4, 120, 26, 8], [90, 84, 22, 7], [90, 168, 24, 7], [6, 178, 22, 6]].forEach(([x, y, w, h]) => { const d = x < 45 ? 1 : -1; path(q, `M${x - 6 * d} ${y - h}L${x + w * d} ${y + 14}L${x - 6 * d} ${y + h}Z`, '#000'); });
    q.globalCompositeOperation = 'source-over'; q.strokeStyle = k === 2 ? '#fff6e2' : '#dfe4ea'; q.lineCap = 'round'; q.lineWidth = 3; q.beginPath(); q.moveTo(43, 256); q.quadraticCurveTo(40, 130, 52, 10); q.stroke(); q.strokeStyle = 'rgba(235,238,242,.5)'; q.lineWidth = 1.2; for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, y = 214 + i * 0.9; q.beginPath(); q.moveTo(44, y); q.quadraticCurveTo(44 + s * 14, y + 4, 44 + s * (16 + r() * 12), y - 8 + r() * 24); q.stroke(); }
  }));
  const pill = (s, big) => once(`p${s}${big}`, () => sheet(big ? 420 : 250, big ? 130 : 84, (q) => { const w = q.canvas.width, h = q.canvas.height; box(q, 2, 2, w - 4, h - 4, h / 2, big ? GOLD : BONE); q.fillStyle = NIGHT; q.font = `800 ${big ? 70 : 44}px ${HEAD}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s, w / 2, h / 2 + 3); }));

  // ---------- falling: sparks that rush past ----------
  const stars = Array.from({ length: Math.round(120 * many) }, () => ({ a: R() * TAU, r: 0.05 + R() * 0.5, z: R(), c: R() < 0.6 ? GOLD : BONE, w: 0.6 + R() * 1.6 }));
  function streaks(dt, speed) {
    const n = Math.min(1, Math.abs(speed) * 1.5); if (n < 0.03) return; plain(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const X = v.W / 2, Y = v.FH / 2, M = Math.max(v.W, v.FH);
    for (const s of stars) { const dz = speed * dt * 1.1; s.z -= dz; if (s.z < 0.06) { s.z += 0.94; s.a = R() * TAU; } else if (s.z > 1) s.z -= 0.94; const p0 = s.r * 0.13 / s.z, p1 = s.r * 0.13 / Math.min(1.05, s.z + 0.05 + Math.abs(speed) * 0.045), c = Math.cos(s.a), q = Math.sin(s.a); g.globalAlpha = n * (1 - s.z) * 0.75; g.strokeStyle = s.c; g.lineWidth = s.w * Math.min(3, 0.16 / s.z); g.beginPath(); g.moveTo(X + c * p0 * M, Y + q * p0 * M); g.lineTo(X + c * p1 * M, Y + q * p1 * M); g.stroke(); }
    g.globalCompositeOperation = 'source-over';
  }

  // ---------- how far along each project's story is ----------
  const since = [0, 0, 0, 0, 0, 0], got = { sum: 0, caught: 44 };
  const stage = (d, gone) => ({ a: d <= 0 ? seg(0.62, 1, 1 + d) : 1, o: Math.max(d > 0 ? seg(0, 0.44, d) : 0, seg(0, 0.45, gone)) });
  // out of the pupil and back into it, on a curve
  const swallow = (E, x, y, o, turn) => { if (o <= 0) return [x, y, 1]; const k = o * o, a = Math.atan2(y - E.y, x - E.x) + turn * k, d = Math.hypot(x - E.x, y - E.y) * (1 - k); return [E.x + Math.cos(a) * d, E.y + Math.sin(a) * d, 1 - 0.95 * k]; };

  // ---------- the cat: nine things fly out, three are picked ----------
  const goods = SHOP.map((_, i) => ({ th: (i * 0.382 * TAU + 0.5) % TAU, rx: 0.86 + R() * 0.28, ry: 0.84 + R() * 0.3, sp: 0.1 + R() * 0.05, tilt: (R() - 0.5) * 0.7, px: 0, py: 0 }));
  function cat(t, dt, d, gone) {
    const { a, o } = stage(d, gone); if (a <= 0 || o >= 1) { since[1] = 0; got.sum = 0; return; } if (a >= 1) since[1] += dt; const T = since[1], E = pupil(1), S = size(), tall = v.tall, rx = tall ? v.W * 0.37 : Math.min(v.W * 0.25, v.H * 0.5), ry = tall ? v.H * 0.205 : v.H * 0.345, w0 = tall ? Math.min(92, S * 0.22) : S * 0.165, art = shop(); got.sum = 0;
    goods.forEach((q, i) => {
      const picked = i < 3, at = 1.15 + i * 0.55, k = picked ? seg(at, at + 0.4, T) : 0, drop = picked ? 0 : seg(2.9 + i * 0.05, 3.8 + i * 0.05, T), born = backOut(seg(i * 0.045, 0.6 + i * 0.045, a), 1.5); if (drop >= 1 || born <= 0) return; if (picked) got.sum += PRICES[i] * ease(k);
      // the three it picked spread out evenly and keep circling
      const join = picked ? ease(seg(2.9, 4.1, T)) : 0, th = mix(q.th + T * q.sp, -2.3 + i * (TAU / 3) + T * q.sp, join), z = (Math.sin(th) + 1) / 2; const side = Math.cos(th); let x = E.x + side * rx * q.rx * (side < 0 && !tall ? 0.72 : 1) * born * (1 + drop * drop * 2.4), y = E.y + Math.sin(th) * ry * q.ry * born * (1 + drop * drop * (tall ? 1 : 2.4)) + Math.sin(t * 1.4 + i) * 7, W = w0 * (0.72 + 0.4 * z) * (1 + 0.2 * backOut(k)) * Math.min(1, born);
      const ex = x - hand.x, ey = y - hand.y, d = Math.hypot(ex, ey) || 1, f = hand.seen && hand.near && d < 170 ? (1 - d / 170) ** 2 * 95 : 0; q.px = mix(q.px, ex / d * f, Math.min(1, dt * 7)); q.py = mix(q.py, ey / d * f, Math.min(1, dt * 7)); x += q.px; y += q.py;
      const [X, Y, m] = swallow(E, x, y, seg(i * 0.03, 0.76 + i * 0.03, o), 2.2); W *= m; const rot = q.tilt * (1 - 0.7 * k) + Math.sin(t * 0.9 + i * 2) * 0.1 + (1 - born) * 3 + o * 2 + drop * 2;
      if (k > 0) { put(spark(GOLD), X, Y, W * 2.5, 0, 0.5 * k * (1 - o)); if (T < at + 0.5) { watch.x = X; watch.y = Y; watch.until = t + 0.25; } }
      put(art[i], X, Y, W, rot, 1 - ease((drop - 0.25) / 0.6)); if (k > 0 && o < 0.5) put(pill(`${PRICES[i]} QAR`), X + W * 0.28, Y + W * 0.5, W * 0.72 * backOut(k, 2.6), -0.06, 1 - o * 2);
    });
    const done = seg(3.1, 3.5, T); if (done > 0) { const y = E.y + ry * (tall ? 1.08 : 1.2), [X, Y, m] = swallow(E, E.x, y, o, 0); put(pill(`${Math.round(got.sum)} QAR`, true), X, Y, (tall ? 128 : Math.min(170, v.H * 0.27)) * backOut(done, 2.4) * m, 0, 1); }
  }

  // ---------- the horse: a hundred of them, and the ones it catches turn gold ----------
  const N = 100, order = Array.from({ length: N }, (_, i) => i).sort((a, b) => Math.sin(a * 91.7) - Math.sin(b * 91.7)), rank = []; order.forEach((n, i) => { rank[n] = i; }); let hop = 9;
  function race(t, dt, d, gone) {
    const { a, o } = stage(d, gone); if (a <= 0 || o >= 1) { since[2] = 0; got.caught = 44; return; } if (a >= 1) since[2] += dt; hop += dt; const T = since[2], E = pupil(2), tall = v.tall, rx = tall ? v.W * 0.44 : Math.min(v.W * 0.265, v.H * 0.6), ry = tall ? v.H * 0.145 : v.H * 0.265, w0 = tall ? 50 : Math.min(v.W, v.H * 1.6) * 0.066, art = herd();
    const n = T < 0.25 ? 0 : T < 1.5 ? Math.round(9 * seg(0.25, 0.8, T)) : Math.round(9 + 35 * ease(seg(1.5, 3.1, T))); got.caught = T < 1.5 ? 9 : n;
    const list = []; for (let i = 0; i < N; i++) { const lane = i % 3, th = (i / N) * TAU - t * (0.17 + lane * 0.012) + lane, sn = Math.sin(th), L = [1.03, 0.8, 1.26][lane]; list.push({ i, th, sn, L }); } list.sort((p, q) => p.sn - q.sn);
    for (const { i, th, sn, L } of list) {
      const born = ease(seg((rank[i] / N) * 0.5, 0.5 + (rank[i] / N) * 0.5, a)), z = (sn + 1) / 2, leap = Math.max(0, 1 - Math.abs(hop * 2.4 - (i % 25) / 25 * 2.2 - 0.4) * 2.2), x0 = E.x + Math.cos(th) * rx * L * (Math.cos(th) < 0 && !tall ? 0.78 : 1) * born, y0 = E.y + (sn * ry * L + ry * 0.28) * born - Math.sin(leap * Math.PI / 2) * 54 * (0.5 + z), [x, y, m] = swallow(E, x0, y0, seg(rank[i] * 0.003, 0.7 + rank[i] * 0.003, o), -2), gold = rank[i] < n, W = w0 * (0.5 + 0.62 * z) * m * born * (gold ? 1.16 : 1), fx = sn >= 0 ? Math.max(0.3, sn) : Math.min(-0.3, sn);
      const fr = Math.floor((t * 15 + i * 2.7) % FRAMES); if (gold) put(spark(GOLD), x, y, W * 1.25, 0, 0.3 * (0.4 + 0.6 * z)); put(art[gold ? 1 : 0][fr], x, y, W, 0, gold ? 0.55 + 0.45 * z : 0.08 + 0.26 * z, fx);
    }
  }

  // ---------- the fire: one bad frame is ignored, then it locks on ----------
  const coals = Array.from({ length: Math.round(110 * many) }, () => ({ x: R(), a: R(), s: 0.05 + R() * 0.11, w: 3 + R() * R() * 20, p: R() * TAU, z: R() }));
  function fire(t, dt, d, gone) {
    const { a, o } = stage(d, gone); if (a <= 0 || o >= 1) { since[3] = 0; return; } if (a >= 1) since[3] += dt; const T = since[3], E = pupil(3), rad = Math.min(E.half * 0.53, v.W * 0.39, v.H * 0.335); g.globalCompositeOperation = 'lighter';
    for (const c of coals) { const k = (c.a + t * c.s * (0.7 + c.z)) % 1, x0 = (c.x * 1.2 - 0.1) * v.W + Math.sin(t * 0.9 + c.p + k * 5) * 34 * (0.4 + c.z), y0 = v.FH * (1.06 - k * 1.2), y1 = mix(E.y, y0, ease(a)), x1 = mix(E.x, x0, ease(a)), [x, y, m] = swallow(E, x1, y1, o, 1.6), W = c.w * (0.6 + c.z) * (0.75 + 0.35 * Math.sin(t * 9 + c.p)) * m * (1 - k * 0.5); put(spark(c.z > 0.55 ? '#ff8a1e' : '#ff4a12'), x, y, W * 2, 0, ease(a) * Math.sin(Math.min(1, k * 1.25) * Math.PI) * 0.95); }
    g.globalCompositeOperation = 'source-over'; if (T <= 0.1 || o > 0.4) return;
    const no = T < 1.25, lock = ease(seg(1.25, 1.9, T)), bx = mix(Math.min(E.x + rad * 1.05, v.W - rad * 0.34 - 22), E.x, lock), by = mix(Math.max(E.y - rad * 1.12, rad * 0.26 + 84), E.y, lock), shake = no ? Math.sin(T * 60) * 7 * seg(0.62, 0.7, T) * (1 - seg(0.95, 1.05, T)) : 0, pop = backOut(seg(0.1, 0.4, T)), hw = mix(rad * 0.34, rad * 1.12, lock) * (1 + (1 - pop) * 0.6), hh = mix(rad * 0.26, rad * 1.12, lock) * (1 + (1 - pop) * 0.6), held = 1 + 0.018 * Math.sin(t * 3.2) * lock, c = Math.min(hw, hh) * 0.42, kick = T > 1.9 ? 1 + 0.16 * Math.exp(-(T - 1.9) * 7) * Math.cos((T - 1.9) * 24) : 1;
    plain(); g.globalAlpha = (no ? 0.9 - 0.6 * seg(0.7, 1.0, T) : 1) * pop * (1 - o * 2.5); g.translate(bx + shake, by); g.scale(held * kick, held * kick); g.strokeStyle = no ? BONE : GOLD; g.lineWidth = mix(3, 6, lock); g.lineCap = g.lineJoin = 'round'; g.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([p, q]) => { g.moveTo(p * (hw - c), q * hh); g.lineTo(p * hw, q * hh); g.lineTo(p * hw, q * (hh - c)); }); g.stroke();
    // five frames in a row have to agree
    const q = Math.min(9, rad * 0.06); for (let i = 0; i < 5; i++) { const on = T > 1.5 + i * 0.16 || (no && i === 0 && T > 0.4 && T < 0.75); g.globalAlpha = (on ? 1 : 0.35) * (1 - o * 2.5) * lock || (no && T > 0.3 ? (on ? 0.9 : 0.25) : 0); g.beginPath(); g.arc((i - 2) * q * 3.4, hh + q * 3, q * (on ? 1.15 : 0.8), 0, TAU); g.fillStyle = on ? GOLD : BONE; g.fill(); }
  }

  // ---------- poke an eye and something comes loose ----------
  const loose = [], rings = [];
  function poke(x, y, kind) {
    rings.push({ x, y, t: 0 }); if (kind === 'horse') hop = 0; const n = Math.round({ falcon: 26, cat: 12, horse: 26, lens: 46 }[kind] * (coarse ? 0.7 : 1)); while (loose.length > 90) loose.shift();
    for (let i = 0; i < n; i++) { const a = R() * TAU, f = (0.35 + R() * 0.75) * size(); loose.push({ kind, x, y, vx: Math.cos(a) * f * 1.25, vy: Math.sin(a) * f - f * 0.5, a: R() * TAU, va: (R() - 0.5) * 11, t: 0, life: kind === 'lens' ? 0.9 + R() : 2.2 + R() * 1.6, w: R(), n: Math.floor(R() * 9), p: R() * TAU }); }
  }
  function debris(dt) {
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / 0.75; if (k >= 1) { rings.splice(i, 1); continue; } plain(); g.globalAlpha = (1 - k) * 0.9; g.lineWidth = 9 * (1 - k) + 0.5; g.strokeStyle = GOLD; g.beginPath(); g.arc(r.x, r.y, (1 - (1 - k) ** 3) * size() * 0.55, 0, TAU); g.stroke(); }
    for (let i = loose.length - 1; i >= 0; i--) { const q = loose[i]; q.t += dt; if (q.t > q.life || q.y > v.FH + 120) { loose.splice(i, 1); continue; } const light = q.kind === 'falcon', drag = Math.exp(-dt * (light ? 2.6 : q.kind === 'lens' ? 1.8 : 1.1)); q.vx *= drag; q.vy = q.vy * drag + (light ? 260 : q.kind === 'lens' ? -60 : 1150) * dt; q.va *= Math.exp(-dt * 1.2); q.x += (q.vx + (light ? Math.sin(q.t * 3 + q.p) * 70 : 0)) * dt; q.y += q.vy * dt; q.a += q.va * dt; const out = Math.min(1, (q.life - q.t) * 2.5), S = size();
      if (light) put(feather(q.n % 3), q.x, q.y, S * (0.034 + q.w * 0.04), q.a + Math.sin(q.t * 3 + q.p) * 0.5, out); else if (q.kind === 'cat') put(shop()[q.n], q.x, q.y, S * (0.06 + q.w * 0.06), q.a, out); else { g.globalCompositeOperation = 'lighter'; put(spark(q.kind === 'lens' ? '#ff7a1a' : '#d9a05a'), q.x, q.y, S * (0.02 + q.w * 0.05), 0, out); g.globalCompositeOperation = 'source-over'; } }
  }

  // speed: how fast you are falling, in screens a second (below 0 on the way back)
  // past(j): how far past place j you are
  function frame(t, dt, past, { speed = 0, gone = 0, quiet = false } = {}) {
    const busy = Math.abs(speed) > 0.02 || loose.length || rings.length || (!quiet && gone < 1 && [1, 2, 3].some((j) => past(j) > -0.6 && past(j) < 0.6)); if (!busy) { if (dirty) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); dirty = false; } if (quiet || gone >= 1) since.fill(0); return; }
    dirty = true; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); if (!quiet) { cat(t, dt, past(1), gone); race(t, dt, past(2), gone); fire(t, dt, past(3), gone); } streaks(dt, speed); debris(dt); plain();
  }
  const warm = [shop, herd, () => [spark(GOLD), spark('#ff8a1e'), spark('#ff4a12')], () => [0, 1, 2].map(feather)];
  return { frame, resize, poke, got, since, warm };
}
