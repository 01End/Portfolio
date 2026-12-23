// ------------------------------------------------------------------
// The hand in the drawings of the air-writing lesson. Its shapes come from hands the
// model tracked in real photos: wrist at 0,0, one palm length = 100, seen the way you see
// your own right hand in a mirror.
// ------------------------------------------------------------------
const POSE = {
  pinch: [0, 0, 23, -21, 38, -40, 51, -63, 62, -82, 22, -89, 37, -98, 48, -94, 59, -77, 0, -87, -2, -125, -7, -146, -6, -167, -17, -79, -29, -109, -34, -130, -35, -150, -31, -59, -45, -79, -58, -94, -65, -104],
  apart: [0, 0, 23, -21, 38, -40, 66, -69, 86, -94, 22, -89, 31, -116, 35, -131, 40, -161, 0, -87, -2, -125, -7, -146, -6, -167, -17, -79, -29, -109, -34, -130, -35, -150, -31, -59, -45, -79, -58, -94, -65, -104],
  open: [0, 0, 23, -21, 38, -40, 66, -69, 86, -94, 22, -89, 31, -116, 35, -131, 40, -161, 0, -87, 2, -123, 3, -145, 4, -170, -17, -79, -21, -107, -23, -127, -26, -150, -31, -59, -39, -78, -46, -94, -51, -108],
  fist: [0, 0, 13, -41, 13, -69, -3, -91, -26, -94, 10, -94, -4, -101, -9, -99, -1, -97, 0, -85, -10, -96, -20, -93, -9, -93, -7, -74, -23, -82, -28, -78, -17, -73, -24, -57, -33, -68, -33, -62, -27, -53],
};
const RED = '#ff3b2f', clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };

// from pose a to pose b by k, the middle between thumb and index fingertip at (x, y); `size` is one palm length
export function drawFigure(g, a, b, k, x, y, size, { writing = false, alpha = 1 } = {}) {
  const s = size / 100, at = (i) => [0, 1].map((n) => POSE[a][i * 2 + n] + (POSE[b][i * 2 + n] - POSE[a][i * 2 + n]) * k), tip = [0, 1].map((n) => (at(4)[n] + at(8)[n]) / 2);
  const P = Array.from({ length: 21 }, (_, i) => { const [X, Y] = at(i); return [x - (X - tip[0]) * s, y + (Y - tip[1]) * s]; });
  g.save(); g.globalAlpha = alpha; g.lineCap = g.lineJoin = 'round';
  const limb = (w) => { g.lineWidth = w; for (const f of [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]]) { g.beginPath(); f.forEach((i, j) => (j ? g.lineTo(...P[i]) : g.moveTo(...P[i]))); g.stroke(); } g.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, j) => (j ? g.lineTo(...P[i]) : g.moveTo(...P[i]))); g.closePath(); g.stroke(); g.fill(); };
  g.strokeStyle = g.fillStyle = '#eeebe4'; limb(size * 0.2); g.strokeStyle = g.fillStyle = '#0c0c10'; limb(size * 0.2 - Math.max(3, size * 0.045)); // an outline: the same shape twice
  g.fillStyle = writing ? RED : '#eeebe4'; for (const i of [4, 8]) { g.beginPath(); g.arc(P[i][0], P[i][1], size * 0.055, 0, 7); g.fill(); }
  g.restore();
  return { palm: [0, 1].map((n) => (P[0][n] + P[5][n] + P[17][n]) / 3) };
}

const SEVEN = [[0.14, 0.1], [0.5, 0.08], [0.84, 0.09], [0.62, 0.45], [0.42, 0.95]];
export function ring(g, x, y, r, k, color = RED, width = 4) { g.lineCap = 'round'; g.lineWidth = width; g.strokeStyle = 'rgba(238,235,228,.25)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); if (k > 0) { g.strokeStyle = color; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + 6.2832 * Math.min(1, k)); g.stroke(); } }

// what to do, shown over and over. step 0: hold up a hand, 1: pinch and write, 2: clear. t in seconds, W × H the picture
export function lesson(g, step, t, W, H, still = false) {
  g.clearRect(0, 0, W, H); const size = H * 0.3;
  if (step === 0) { const u = still ? 1.8 : t % 3.2, up = ease(u / 0.7), open = ease((u - 0.6) / 0.35), hold = clamp((u - 1.1) / 0.9, 0, 1), out = ease((u - 2.8) / 0.4), f = drawFigure(g, 'fist', 'open', open, W * 0.46, H * (1.25 - 0.95 * up), size, { alpha: 1 - out }); if (u > 0.95) { g.globalAlpha = 1 - out; ring(g, ...f.palm, size * 0.3, hold); g.globalAlpha = 1; } return; }
  const box = [W * 0.2, H * 0.1, W * 0.34, H * 0.5], pt = ([X, Y]) => [box[0] + X * box[2], box[1] + Y * box[3]], ink = (n) => { g.strokeStyle = RED; g.lineWidth = size * 0.13; g.lineCap = g.lineJoin = 'round'; g.beginPath(); let end = pt(SEVEN[0]); g.moveTo(...end); const f = n * (SEVEN.length - 1); for (let i = 1; i < SEVEN.length; i++) { const k = clamp(f - i + 1, 0, 1); if (!k) break; end = pt([0, 1].map((m) => SEVEN[i - 1][m] + (SEVEN[i][m] - SEVEN[i - 1][m]) * k)); g.lineTo(...end); } g.stroke(); return end; };
  if (step === 1) { const u = still ? 2 : t % 4.4, shut = ease((u - 0.5) / 0.25) * (1 - ease((u - 2.7) / 0.25)), n = ease((u - 0.9) / 1.6), away = ease((u - 3) / 0.6), a = [pt([0.4, 0.5]), pt(SEVEN[0])], go = ease(u / 0.5); let p = u < 0.9 ? [0, 1].map((m) => a[0][m] + (a[1][m] - a[0][m]) * go) : null; g.globalAlpha = 1 - ease((u - 4.1) / 0.3); if (u >= 0.9) p = ink(n); g.globalAlpha = 1; drawFigure(g, 'apart', 'pinch', shut, p[0] + away * W * 0.16, p[1] - away * H * 0.12, size, { writing: shut > 0.9 }); return; }
  const u = still ? 1.4 : t % 3.4, open = ease((u - 0.3) / 0.3), hold = clamp((u - 0.8) / 1, 0, 1), gone = ease((u - 1.85) / 0.35); g.globalAlpha = 1 - gone; ink(1); g.globalAlpha = 1; const f = drawFigure(g, 'pinch', 'open', open, W * 0.6, H * 0.36, size); if (open > 0.9 && !gone) ring(g, ...f.palm, size * 0.3, hold);
}
