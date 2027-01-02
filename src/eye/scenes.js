// ------------------------------------------------------------------
// What each eye is looking at. Every scene is drawn in code on a small
// canvas, a few times a second, and the shader bends it over the cornea.
// Go through the pupil and the same drawing fills the screen. They are
// illustrations with made-up products, not screenshots.
//
// The canvas holds light rather than colour: K() leaves headroom, so the
// sun and the fire can be brighter than white paper.
// ------------------------------------------------------------------
const AR = "'Alexandria Variable', sans-serif", EN = "'Hanken Grotesk Variable', sans-serif";
export const W = 1200, H = 900;
const K = (hex, boost = 1, a = 1) => { const n = parseInt(hex.slice(1), 16), k = 0.5325 * Math.pow(boost, 0.4545), f = (v) => Math.min(255, Math.round(v * k)); return `rgba(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)},${a})`; };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const back = (x) => { x = Math.min(1, Math.max(0, x)); return x === 0 ? 0 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; };
const rnd = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); };
const poly = (g, pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
const smooth = (g, pts, fill) => { g.beginPath(); const n = pts.length, m = (i) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2]; g.moveTo(...m(0)); for (let i = 1; i <= n; i++) g.quadraticCurveTo(...pts[i % n], ...m(i)); g.closePath(); g.fillStyle = fill; g.fill(); };
const text = (g, s, x, y, size, fill, { font = EN, w = 700, align = 'left', rtl = false } = {}) => { g.font = `${w} ${size}px ${font}`; g.textAlign = align; g.direction = rtl ? 'rtl' : 'ltr'; g.textBaseline = 'middle'; g.fillStyle = fill; g.fillText(s, x, y); };
const glow = (g, x, y, r, hex, boost, a = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, K(hex, boost, a)); q.addColorStop(0.4, K(hex, boost, a * 0.34)); q.addColorStop(1, K(hex, boost, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
const grad = (g, x0, y0, x1, y1, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([a, c]) => q.addColorStop(a, c)); return q; };
const room = (g, hex = '#4a4238') => { g.fillStyle = K('#050506'); g.fillRect(0, 0, W, H); glow(g, 600, 430, 760, hex, 1, 0.9); };
// the parts that never move are drawn once for each size
const kept = new Map();
// the same glow from a picture drawn once, for flames and smoke: a hundred gradients a frame is too much for a phone
const puffs = new Map();
function puff(g, x, y, r, key, paint, a) {
  let c = puffs.get(key); if (!c) { c = document.createElement('canvas'); c.width = c.height = 128; const h = c.getContext('2d'); h.scale(0.64, 0.64); paint(h); puffs.set(key, c); }
  const was = g.globalAlpha; g.globalAlpha = was * a; g.drawImage(c, x - r, y - r, r * 2, r * 2); g.globalAlpha = was;
}
function still(g, key, draw) { const w = g.canvas.width, id = key + w; let c = kept.get(id); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = g.canvas.height; const h = c.getContext('2d'); h.setTransform(w / W, 0, 0, w / W, 0, 0); draw(h); kept.set(id, c); } g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore(); }
export const forget = (w) => [...kept.keys()].forEach((k) => { if (k.endsWith(String(w))) kept.delete(k); });

// ---------- Doha, after sunset ----------
const BASE = 720, TOWERS = [[0, 90, 90], [110, 60, 150], [186, 72, 210], [400, 70, 250], [486, 54, 160], [688, 74, 190], [772, 56, 120], [990, 74, 240], [1080, 54, 150], [1144, 60, 100]];
const SHAPES = [[272, [[0, 0], [0, 250], [14, 300], [32, 335], [38, 392], [44, 335], [62, 300], [76, 250], [76, 0]]], [536, [[0, 0], [30, 150], [4, 330], [104, 330], [78, 150], [108, 0]]], [846, [[0, 0], [30, 55], [0, 110], [30, 165], [0, 220], [30, 275], [0, 330], [62, 330], [92, 275], [62, 220], [92, 165], [62, 110], [92, 55], [62, 0]]]];
let WINDOWS = null;
function city(g, fill) { TOWERS.forEach(([x, w, h]) => { g.fillStyle = fill; g.fillRect(x, BASE - h * 1.55, w, h * 1.55 + 2); }); SHAPES.forEach(([x, p]) => poly(g, p.map(([a, b]) => [x + a * 1.4, BASE + 2 - b * 1.55]), fill)); }
function doha(g, t) {
  still(g, 'doha', (q) => {
    q.fillStyle = grad(q, 0, 0, 0, BASE, [[0, K('#263a73')], [0.38, K('#7e6fae')], [0.62, K('#e08d72', 1.4)], [0.84, K('#ffb46a', 2.6)], [1, K('#ffd9a0', 3.8)]]); q.fillRect(0, 0, W, BASE); glow(q, 640, BASE, 620, '#ffcf8f', 3, 0.55);
    city(q, K('#141327'));
    // only windows that lie on a building
    const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d', { willReadFrequently: true }); city(mg, '#fff'); const px = mg.getImageData(0, 0, W, H).data, r = rnd(4); WINDOWS = [];
    for (let y = 120; y < BASE - 12; y += 22) for (let x = 6; x < W; x += 20) if ([[0, 0], [11, 0], [0, 12], [11, 12]].every(([a, b]) => px[((y + b) * W + x + a) * 4 + 3] > 200) && r() < 0.46) WINDOWS.push([x, y, r()]);
    WINDOWS.forEach(([x, y, a]) => { q.fillStyle = K('#ffd08a', 0.9 + a * 1.6); q.fillRect(x, y, 11, 12); });
    q.fillStyle = grad(q, 0, BASE, 0, H, [[0, K('#c88a68', 1.1)], [0.35, K('#4b3c5c')], [1, K('#0c0d1c')]]); q.fillRect(0, BASE, W, H - BASE);
  });
  WINDOWS.forEach(([x, y, a], i) => { if (i % 6) return; const on = Math.sin(t * (0.25 + a * 0.5) + a * 40) > 0.1; if (!on) { g.fillStyle = K('#141327'); g.fillRect(x - 1, y - 1, 13, 14); } });
  for (let i = 0; i < 26; i++) { const y = BASE + 8 + i * 6.4, w = 60 + 220 * Math.abs(Math.sin(i * 12.9)), x = ((Math.sin(i * 78.2) * 0.5 + 0.5) * W + Math.sin(t * 0.7 + i) * 26); g.fillStyle = K('#ffc98f', 1.8, 0.30 * (1 - i / 27)); g.fillRect(x - w / 2, y, w, 2.4); }
  const p = (t * 26) % 1500 - 120, py = 210 - p * 0.05; if (Math.sin(t * 5) > 0.2) glow(g, p, py, 26, '#ff5a4a', 3); g.fillStyle = K('#ffffff', 2); g.fillRect(p - 2, py - 2, 5, 4);
}

// ---------- the shopping chat ----------
const ASKS = [['a kitten, 200 riyals', false], ['قطة صغيرة، ٢٠٠ ريال', true]];
const PICKS = [['Kitten food', 68, '#e2963c'], ['Litter, 5 kg', 45, '#4a8fd0'], ['Feather toy', 19, '#c8506a']];
function basket(g, t) {
  room(g); const T = 9, [ask, rtl] = ASKS[Math.floor(t / T) % 2]; t %= T; const x = 385, y = 30, w = 430, h = 840, out = 1 - sm(8.5, 9, t);
  glow(g, 600, 450, 560, '#efe3d0', 0.8, 0.5); box(g, x - 12, y - 12, w + 24, h + 24, 66, K('#1a1815')); box(g, x, y, w, h, 54, K('#f4ecdf')); g.save(); g.globalAlpha = out;
  const n = Math.min(ask.length, Math.floor(t / 0.055)), sent = t > 1.45;
  if (sent) { const k = back((t - 1.45) / 0.35); g.save(); g.translate(x + w - 26, y + 128); g.scale(k, k); box(g, -330, -44, 330, 88, 34, K('#1f7a57')); text(g, ask, -165, 2, 33, K('#ffffff'), { font: rtl ? AR : EN, align: 'center', rtl, w: 600 }); g.restore(); }
  let sum = 0; PICKS.forEach(([name, price, c], i) => { const k = back((t - 2.5 - i * 0.62) / 0.4); if (k <= 0) return; sum += price * sm(2.5 + i * 0.62, 2.9 + i * 0.62, t); g.save(); g.translate(x + 24, y + 214 + i * 142); g.scale(1, Math.max(0.01, k)); g.globalAlpha = out * Math.min(1, k); box(g, 0, 0, w - 48, 126, 28, K('#ffffff', 1.1)); box(g, 16, 16, 94, 94, 20, K(c)); g.fillStyle = K('#ffffff', 1, 0.85); if (i === 0) box(g, 44, 34, 38, 58, 10, K('#fff3dd')); else if (i === 1) box(g, 38, 42, 50, 44, 8, K('#e9f3ff')); else { g.beginPath(); g.ellipse(63, 58, 14, 30, 0.5, 0, 7); g.fill(); } text(g, name, 130, 48, 31, K('#2a241d')); text(g, `${price} QAR`, 130, 86, 27, K('#8a7f70'), { w: 500 }); g.restore(); });
  if (t > 2.5) { const done = t > 4.8; box(g, x + 24, y + 650, w - 48, 92, 30, K(done ? '#f0b21a' : '#e6dccb', done ? 1.5 : 1)); text(g, done ? 'Basket ready' : 'Adding up', x + 50, y + 697, 30, K('#1b1408')); text(g, `${Math.round(sum)} QAR`, x + w - 50, y + 697, 34, K('#1b1408'), { align: 'right', w: 800 }); }
  box(g, x + 24, y + 758, w - 48, 58, 29, K('#e3d9c8')); if (!sent) { const s = ask.slice(0, n); text(g, s, rtl ? x + w - 50 : x + 50, y + 788, 27, K('#2a241d'), { font: rtl ? AR : EN, align: rtl ? 'right' : 'left', rtl, w: 500 }); }
  g.restore();
}

// ---------- the race ----------
export function horse(g, x, y, s, ph, fill) {
  const hop = Math.sin(ph) * 0.07, P = (a) => a.map(([px, py]) => [x + px * s, y + (py + hop) * s]);
  g.strokeStyle = fill; g.lineCap = 'round'; g.lineJoin = 'round';
  const leg = (hx, hy, p, front) => { const a = Math.sin(p) * 0.95 + (front ? 0.22 : -0.12), lift = Math.max(0, Math.cos(p)), k = a + (front ? -1 : 1) * (0.25 + lift * 1.15) * (front ? 1 : -1) * (front ? 1 : 1), x0 = x + hx * s, y0 = y + (hy + hop) * s, x1 = x0 + Math.sin(a) * 0.50 * s, y1 = y0 + Math.cos(a) * 0.50 * s, x2 = x1 + Math.sin(k) * 0.50 * s, y2 = y1 + Math.cos(k) * 0.50 * s; g.lineWidth = 0.17 * s; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.lineWidth = 0.085 * s; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x2 + 0.09 * s, y2 + 0.03 * s); g.stroke(); };
  leg(0.62, 0.04, ph + 0.5, true); leg(-0.72, 0.02, ph + 3.3, false); leg(0.52, 0.06, ph, true); leg(-0.62, 0.04, ph + 2.7, false);
  smooth(g, P([[-0.98, -0.12], [-0.86, -0.34], [-0.45, -0.32], [-0.1, -0.28], [0.35, -0.34], [0.62, -0.52], [0.86, -0.86], [0.98, -1.02], [1.06, -0.9], [1.24, -0.76], [1.44, -0.6], [1.40, -0.49], [1.20, -0.52], [1.02, -0.58], [0.92, -0.36], [0.84, -0.02], [0.66, 0.16], [0.2, 0.15], [-0.3, 0.08], [-0.66, 0.16], [-0.94, 0.1]]), fill);
  const f = Math.sin(ph * 1 + 1) * 0.08; smooth(g, P([[-0.94, -0.22], [-1.2, -0.36], [-1.55, -0.3 + f], [-1.86, -0.12 + f], [-1.5, -0.12 + f], [-1.14, -0.14], [-0.92, -0.04]]), fill); // tail
  smooth(g, P([[0.5, -0.52], [0.66, -0.8], [0.92, -1.04], [0.8, -0.72], [0.62, -0.46]]), fill); // mane
  smooth(g, P([[-0.16, -0.26], [-0.12, -0.52], [0.0, -0.82], [0.24, -0.98], [0.40, -0.86], [0.62, -0.62], [0.58, -0.56], [0.34, -0.66], [0.26, -0.44], [0.36, -0.12], [0.24, -0.06], [0.1, -0.26]]), fill); g.beginPath(); g.ellipse(x + 0.40 * s, y + (-1.08 + hop) * s, 0.125 * s, 0.14 * s, 0.3, 0, 7); g.fillStyle = fill; g.fill();
}
function race(g, t) {
  still(g, 'race', (q) => { q.fillStyle = grad(q, 0, 0, 0, 600, [[0, K('#5a6fa8')], [0.4, K('#c79a86', 1.2)], [0.72, K('#ffae5e', 2.2)], [1, K('#ffd08a', 3.6)]]); q.fillRect(0, 0, W, 620); glow(q, 780, 470, 420, '#ffd79a', 4, 0.8); q.beginPath(); q.arc(780, 470, 66, 0, 7); q.fillStyle = K('#fff4d8', 4); q.fill(); smooth(q, [[-200, 1000], [-200, 520], [100, 478], [360, 530], [640, 560], [900, 512], [1120, 470], [1400, 540], [1400, 1000]], K('#a8683f', 1.1)); });
  const go = t * 230, far = K('#6e3f29'), dust = (x, y, s, a) => glow(g, x, y, s, '#e9a869', 1.3, a);
  g.fillStyle = K('#6b3a22'); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 24) g.lineTo(x, 590 + 12 * Math.sin((x + go * 0.4) / 150) + 6 * Math.sin((x + go * 0.4) / 47)); g.lineTo(W, H); g.closePath(); g.fill();
  [[300, 486, 118, 0], [640, 510, 104, 1.9], [965, 474, 84, 4.1]].forEach(([x, y, s, p], i) => { const X = x + Math.sin(t * 0.5 + p) * 34, ph = t * 9.5 + p; for (let d = 0; d < 5; d++) { const a = (t * 1.4 + d * 0.2 + p) % 1; dust(X - s * (0.8 + a * 2.1), y + s * (0.95 - a * 0.35), s * (0.25 + a * 0.75), 0.30 * (1 - a)); } horse(g, X, y, s, ph, K(i === 2 ? '#3a1f18' : '#160b0a'));
    if (i === 0) { const k = 1 + 0.04 * Math.sin(t * 4), on = sm(0.4, 1.1, t % 9) * (1 - sm(8.3, 9, t % 9)); g.globalAlpha = on; g.lineWidth = 9; g.strokeStyle = K('#ffc022', 3); g.beginPath(); g.ellipse(X, y - 8, s * 1.75 * k, s * 1.5 * k, 0, 0, 7); g.stroke(); g.globalAlpha = 1; } });
  g.fillStyle = grad(g, 0, 640, 0, H, [[0, K('#4a2616')], [1, K('#140806')]]); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 24) g.lineTo(x, 660 + 16 * Math.sin((x + go) / 210) + 7 * Math.sin((x + go) / 60)); g.lineTo(W, H); g.closePath(); g.fill();
}

// ---------- the building: seven floors, and the fourth is on fire ----------
function tower(g, t) {
  const fh = 112, top = 60, fy = top + 3 * fh; // fourth from the ground, and fourth from the top
  still(g, 'tower', (q) => { q.fillStyle = grad(q, 0, 0, 0, H, [[0, K('#26345c')], [1, K('#0d1122')]]); q.fillRect(0, 0, W, H); const r = rnd(6); for (let i = 0; i < 60; i++) { q.fillStyle = K('#ffffff', 1, 0.2 + r() * 0.5); q.fillRect(r() * W, r() * 420, 2.4, 2.4); } q.fillStyle = K('#1c1e2a'); q.fillRect(250, 24, 700, H); for (let f = 0; f < 7; f++) { for (let c = 0; c < 6; c++) { const lit = r() < 0.38; box(q, 290 + c * 107, top + 12 + f * fh, 80, 70, 5, lit && f !== 3 ? K('#ffd07e', 1.5) : K('#343b57')); } q.fillStyle = K('#3a3f55'); q.fillRect(250, top - 2 + f * fh, 700, 5); } });
  g.save(); g.globalCompositeOperation = 'lighter'; glow(g, 600, fy + 40, 520, '#ff7a22', 2, 0.55 + 0.10 * Math.sin(t * 9) * Math.sin(t * 4.3));
  for (let i = 0; i < 96; i++) { const a = (t * (0.62 + (i % 7) * 0.08) + i * 0.618) % 1, c = i % 13, tall = 150 + 130 * Math.sin(i * 5.1) ** 2, x = 300 + (c / 12) * 600 + Math.sin(t * 2.6 + i * 1.7) * 16 * (1 + a), y = fy + 84 - a * tall, r = (66 + 26 * Math.sin(i * 3.3)) * (1 - a * 0.78); const hex = a < 0.34 ? '#ffd86a' : a < 0.62 ? '#ff9226' : '#e8380f'; puff(g, x, y, r, hex, (h) => glow(h, 100, 100, 100, hex, 4), 0.92 * (1 - a) ** 0.7); }
  g.restore();
  for (let i = 0; i < 12; i++) { const a = (t * 0.14 + i / 12) % 1, x = 400 + (i % 5) * 100 + Math.sin(t * 0.6 + i) * 34, y = fy - 60 - a * 330, r = 90 + a * 130; puff(g, x, y, r, 'smoke', (h) => { const q = h.createRadialGradient(100, 100, 0, 100, 100, 100); q.addColorStop(0, K('#101018')); q.addColorStop(1, K('#101018', 1, 0)); h.fillStyle = q; h.fillRect(0, 0, 200, 200); }, 0.42 * Math.sin(a * Math.PI)); }
  const on = sm(0.8, 1.3, t % 8) * (1 - sm(7.5, 8, t % 8)), k = 1 + 0.5 * (1 - sm(0.8, 1.2, t % 8)); if (on > 0) { g.save(); g.globalAlpha = on; g.translate(600, fy + 46); g.scale(k, k); g.lineWidth = 9; g.strokeStyle = K('#ffc93a', 3.4); g.strokeRect(-372, -76, 744, 148); box(g, 372, -76, 92, 92, 0, K('#ffc93a', 3.4)); text(g, '4', 418, -28, 74, K('#1a1002'), { align: 'center', w: 800 }); g.restore(); }
}

// ---------- the impounded car, at home ----------
function villa(g, t) {
  still(g, 'villa', (q) => {
    q.fillStyle = grad(q, 0, 0, 0, 560, [[0, K('#1c2c5a')], [1, K('#5a659a')]]); q.fillRect(0, 0, W, 560); const r = rnd(9); for (let i = 0; i < 80; i++) { q.fillStyle = K('#ffffff', 1.4, 0.2 + r() * 0.6); q.fillRect(r() * W, r() * 330, 2.4, 2.4); }
    q.fillStyle = grad(q, 0, 230, 0, 540, [[0, K('#d8c7a6')], [1, K('#a08a6a')]]); q.fillRect(150, 250, 900, 300); q.fillRect(330, 170, 420, 90); q.fillStyle = K('#efe3c8'); q.fillRect(138, 236, 924, 22); q.fillRect(318, 156, 444, 20);
    [[210, 320], [330, 320], [830, 320], [950, 320], [390, 190], [500, 190], [610, 190]].forEach(([x, y]) => { glow(q, x + 32, y + 30, 90, '#ffc56a', 2, 0.35); box(q, x, y, 64, y < 200 ? 52 : 92, 30, K('#ffd48a', 2.4)); }); box(q, 520, 330, 150, 220, 74, K('#5a3a22')); q.fillStyle = K('#e0a64a', 1.6); q.fillRect(652, 440, 6, 34);
    q.fillStyle = grad(q, 0, 545, 0, H, [[0, K('#3c3a44')], [1, K('#0c0c12')]]); q.fillRect(0, 545, W, H - 545);
    [[90, 560, 1], [1110, 560, -1]].forEach(([x, y, s]) => { q.strokeStyle = K('#15131a'); q.lineWidth = 20; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + 8 * s, y - 180, x + 22 * s, y - 330); q.stroke(); q.lineWidth = 11; for (let a = 0; a < 9; a++) { const an = -Math.PI * (0.02 + a / 8.3); q.beginPath(); q.moveTo(x + 22 * s, y - 330); q.quadraticCurveTo(x + 22 * s + Math.cos(an) * 90, y - 330 + Math.sin(an) * 90, x + 22 * s + Math.cos(an) * 150, y - 296 + Math.sin(an) * 66); q.stroke(); } });
    smooth(q, [[285, 700], [292, 622], [380, 602], [470, 590], [560, 522], [720, 516], [800, 536], [872, 598], [930, 612], [948, 690], [900, 716], [320, 716]], K('#c9d2df', 1.05)); smooth(q, [[490, 594], [572, 534], [650, 528], [652, 594]], K('#33435c')); smooth(q, [[668, 594], [668, 528], [730, 530], [790, 552], [836, 596]], K('#33435c')); q.fillStyle = K('#8e98a8'); q.fillRect(330, 660, 560, 5);
    [410, 806].forEach((x) => { q.beginPath(); q.arc(x, 706, 62, 0, 7); q.fillStyle = K('#111116'); q.fill(); q.beginPath(); q.arc(x, 706, 34, 0, 7); q.fillStyle = K('#7a818e'); q.fill(); });
  });
  for (let i = 0; i < 3; i++) { const a = (t * 0.42 + i / 3) % 1; g.lineWidth = 7 * (1 - a) + 1; g.strokeStyle = K('#ffc022', 3, 0.85 * (1 - a)); g.beginPath(); g.arc(806, 706, 70 + a * 230, 0, 7); g.stroke(); }
  g.lineWidth = 24; g.strokeStyle = K('#ffb300', 2.4); g.beginPath(); g.arc(806, 706, 58, 0, 7); g.stroke(); g.save(); g.translate(806, 706); g.lineWidth = 9; g.strokeStyle = K('#fff0c8', 2.4); g.beginPath(); g.arc(0, -10, 15, Math.PI, 0); g.stroke(); box(g, -24, -8, 48, 38, 8, K('#fff0c8', 2.4)); g.restore();
}

// ---------- hundreds of alarms, one of them real ----------
function alarms(g, t) {
  g.fillStyle = K('#08080b'); g.fillRect(0, 0, W, H); glow(g, 760, 440, 700, '#5a1612', 1, 0.7); const T = 7, u = t % T, find = sm(2.4, 3.2, u) * (1 - sm(6.4, 7, u)), C = 13, R = 9, pick = [8, 4][0] + 4 * C;
  for (let i = 0; i < C * R; i++) { const x = 84 + (i % C) * 86, y = 92 + Math.floor(i / C) * 90, s = Math.sin(i * 127.1) * 43758.5, f = s - Math.floor(s), b = 0.25 + 0.75 * sm(0.55, 1, Math.sin(t * (1.6 + f * 3) + f * 44)); if (i === pick) continue; box(g, x - 25, y - 25, 50, 50, 14, K('#c9b9a4', 0.5 + b, (0.20 + 0.5 * b) * (1 - 0.72 * find))); }
  const x = 84 + (pick % C) * 86, y = 92 + 4 * 90, k = 1 + 0.9 * back(find); glow(g, x, y, 190 * (0.4 + find), '#ff2a17', 4, 0.75 * (0.35 + 0.65 * find)); box(g, x - 25 * k, y - 25 * k, 50 * k, 50 * k, 14 * k, K('#ff3a22', 1.4 + 2.4 * find)); if (find > 0.02) { g.globalAlpha = find; text(g, 'real', x + 78, y + 2, 64, K('#ffffff', 2.2), { w: 800 }); g.globalAlpha = 1; }
}

// ---------- the search box that speaks Gulf Arabic ----------
const FINDS = [['اكل قطاوه', true], ['kiten fod', false], ['للقطوة اللي تكت شعر', true]];
function thing(g, i, x, y, w, h, c) { box(g, x, y, w, h, 34, K('#fff6e8')); const m = x + w / 2; if (i === 0) { box(g, m - 58, y + 40, 116, 158, 16, K(c)); box(g, m - 58, y + 40, 116, 26, 10, K('#ffffff', 1, 0.35)); g.beginPath(); g.arc(m, y + 128, 32, 0, 7); g.fillStyle = K('#fff3dd'); g.fill(); poly(g, [[m - 26, y + 112], [m - 24, y + 84], [m - 6, y + 100]], K('#fff3dd')); poly(g, [[m + 26, y + 112], [m + 24, y + 84], [m + 6, y + 100]], K('#fff3dd')); } else if (i === 1) { box(g, m - 62, y + 74, 124, 100, 20, K(c)); g.beginPath(); g.ellipse(m, y + 76, 62, 16, 0, 0, 7); g.fillStyle = K('#d8e6dd'); g.fill(); } else { g.beginPath(); g.ellipse(m - 8, y + 122, 52, 28, 0, 0, 7); g.fillStyle = K(c); g.fill(); poly(g, [[m + 34, y + 122], [m + 72, y + 92], [m + 72, y + 152]], K(c)); g.beginPath(); g.arc(m - 34, y + 114, 6, 0, 7); g.fillStyle = K('#ffffff'); g.fill(); } }
function search(g, t) {
  room(g); const T = 6, [q, rtl] = FINDS[Math.floor(t / T) % 3]; t %= T; const n = Math.floor(Math.max(0, t - 0.2) / 0.09), s = q.slice(0, n), out = 1 - sm(5.5, 6, t), long = q.length > 12;
  glow(g, 600, 360, 620, '#efe3d0', 0.8, 0.4); box(g, 150, 180, 900, 210, 105, K('#fff7ea', 1.25)); g.save(); g.globalAlpha = out; text(g, s, rtl ? 970 : 230, 292, long ? 68 : 112, K('#15110c'), { font: rtl ? AR : EN, align: rtl ? 'right' : 'left', rtl, w: 800 });
  ['#e08a26', '#3f8f6b', '#c24b3c'].forEach((c, i) => { const k = back((t - 1.5 - i * 0.16) / 0.45); if (k <= 0) return; g.save(); g.translate(0, 60 * (1 - k)); g.globalAlpha = out * Math.min(1, k); thing(g, i, 150 + i * 310, 440, 280, 236, c); if (i === 0) { g.lineWidth = 10; g.strokeStyle = K('#f0b21a', 2.4); g.beginPath(); g.roundRect(145, 435, 290, 246, 38); g.stroke(); } g.restore(); });
  g.restore();
}

// ---------- a photo instead of a name ----------
function photo(g, t) {
  room(g, '#6b5d4a'); t %= 7; const lock = back((t - 0.9) / 0.5), snap = t > 1.7 ? Math.exp(-(t - 1.7) * 7) : 0, found = sm(2.3, 2.9, t) * (1 - sm(6.5, 7, t)); g.save(); g.translate(600, 440); g.rotate(Math.sin(t * 1.3) * 0.035 * (1 - lock)); g.scale(1 - 0.12 * found, 1 - 0.12 * found); g.translate(-170 * found, 0);
  const c = grad(g, -190, 0, 190, 0, [[0, K('#8c1a1e')], [0.36, K('#f0564a', 1.4)], [0.6, K('#c22c2c')], [1, K('#7c1418')]]); poly(g, [[-160, -290], [160, -290], [148, -252], [184, -196], [172, 280], [-172, 280], [-184, -196], [-148, -252]], c); g.beginPath(); g.ellipse(0, -290, 160, 20, 0, 0, 7); g.fillStyle = K('#e8d9d0', 1.2); g.fill(); g.beginPath(); g.ellipse(0, 10, 128, 112, 0, 0, 7); g.fillStyle = K('#fff3dc', 1.2); g.fill(); text(g, 'MEOW', 0, 14, 74, K('#a52024'), { align: 'center', w: 800 });
  const d = 60 * (1 - lock); g.lineWidth = 16; g.lineCap = 'round'; g.strokeStyle = K(t > 1.2 ? '#ffc22e' : '#ffffff', 2.6); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const x = a * (250 + d), y = b * (352 + d); g.beginPath(); g.moveTo(x - a * 96, y); g.lineTo(x, y); g.lineTo(x, y - b * 96); g.stroke(); }); g.restore();
  if (found > 0) [0, 1, 2].forEach((i) => { const k = back((t - 2.5 - i * 0.18) / 0.45); g.save(); g.globalAlpha = Math.min(1, k) * found; box(g, 800, 150 + i * 214, 210, 190, 30, K(i ? '#d9cdbb' : '#fff6e8', i ? 0.7 : 1.3)); const s = 0.26; g.translate(905, 245 + i * 214); poly(g, [[-160, -290], [160, -290], [184, -196], [172, 280], [-172, 280], [-184, -196]].map(([a, b]) => [a * s, b * s]), K(['#c62f30', '#b9762c', '#3d7d8f'][i])); g.beginPath(); g.ellipse(0, 4, 30, 26, 0, 0, 7); g.fillStyle = K('#fff3dc'); g.fill(); g.restore(); if (!i) { g.lineWidth = 10; g.strokeStyle = K('#f0b21a', 2.6); g.beginPath(); g.roundRect(795, 145, 220, 200, 34); g.stroke(); } });
  if (snap > 0.02) { g.fillStyle = K('#ffffff', 3, snap * 0.9); g.fillRect(0, 0, W, H); }
}

// ---------- the vaccine booklet ----------
const ROWS = [['Name', 'Luna'], ['لقاح', 'Rabies'], ['Date', '12 Mar 2026'], ['Next', '12 Mar 2027']];
function booklet(g, t) {
  room(g); t %= 8; g.save(); g.translate(400, 440); g.rotate(-0.045); box(g, -230, -340, 460, 680, 18, K('#fbf0dc', 1.15)); text(g, 'سجل التطعيم', 185, -278, 46, K('#2a3b4e'), { font: AR, align: 'right', rtl: true, w: 800 });
  const r = rnd(2); for (let i = 0; i < 7; i++) { const y = -196 + i * 62; g.strokeStyle = K('#3a5a9a', 1, 0.9); g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); let x = -180; g.moveTo(x, y); const end = 20 + r() * 150; while (x < end) { x += 13; g.lineTo(x, y + (r() - 0.5) * 24); } g.stroke(); g.fillStyle = K('#b8ab95'); g.fillRect(-184, y + 24, 368, 3); }
  [['#2a64b8', 110, 190, -0.3], ['#c13a3a', 40, 262, 0.2]].forEach(([c, x, y, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = 9; g.strokeStyle = K(c, 1, 0.85); g.beginPath(); g.arc(0, 0, 54, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 38, 0, 7); g.lineWidth = 4; g.stroke(); g.restore(); });
  const sc = sm(0.4, 2.6, t); if (sc > 0 && sc < 1) { const y = -340 + sc * 680; g.fillStyle = grad(g, 0, y - 90, 0, y, [[0, K('#ffc022', 2, 0)], [1, K('#ffc022', 2.4, 0.55)]]); g.fillRect(-250, y - 90, 500, 90); g.fillStyle = K('#ffe9b0', 4); g.fillRect(-256, y - 3, 512, 7); } g.restore();
  const out = 1 - sm(7.5, 8, t); ROWS.forEach(([a, b], i) => { const k = back((t - 1.1 - i * 0.5) / 0.42); if (k <= 0) return; g.save(); g.globalAlpha = Math.min(1, k) * out; g.translate(690 + 50 * (1 - k), 150 + i * 156); box(g, 0, 0, 400, 130, 28, K('#fff9ee', 1.2)); const ar = /[؀-ۿ]/.test(a); text(g, a, 30, 40, 27, K('#8a7f70'), { w: 600, font: ar ? AR : EN }); text(g, b, 30, 86, 46, K('#1d1811'), { w: 800 }); const ok = back((t - 1.6 - i * 0.5) / 0.35); if (ok > 0) { g.beginPath(); g.arc(340, 65, 30 * ok, 0, 7); g.fillStyle = K('#f0b21a', 1.7); g.fill(); g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = K('#1b1408'); g.beginPath(); g.moveTo(327, 66); g.lineTo(337, 76); g.lineTo(355, 54); g.stroke(); } g.restore(); });
}

export const SCENES = { doha, basket, race, tower, villa, alarms, search, photo, booklet };
export function draw(name, g, t) { const k = g.canvas.width / W; g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; SCENES[name](g, t); }
