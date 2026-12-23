// ------------------------------------------------------------------
// From a drawing to the 784 numbers the digit network expects, the same
// way MNIST was made: crop to the ink, longest side to 20 px, centre in
// 28 × 28, then shift the centre of mass to the middle. Shared by the
// stage's pad and the lab's sums.
// ------------------------------------------------------------------
const small = document.createElement('canvas');
small.width = small.height = 28;
const sctx = small.getContext('2d', { willReadFrequently: true });

// `src` holds light ink on black. Returns null when there is no ink.
export function toInput(src) {
  const W = src.width, H = src.height;
  const img = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  let minX = W, minY = H, maxX = 0, maxY = 0, found = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (img[(y * W + x) * 4] > 20) { found = true; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  if (!found) return null;
  const bw = maxX - minX + 1, bh = maxY - minY + 1, sc = 20 / Math.max(bw, bh);
  const dw = Math.max(1, Math.round(bw * sc)), dh = Math.max(1, Math.round(bh * sc));
  sctx.fillStyle = '#000'; sctx.fillRect(0, 0, 28, 28);
  sctx.drawImage(src, minX, minY, bw, bh, (28 - dw) / 2, (28 - dh) / 2, dw, dh);
  let d = sctx.getImageData(0, 0, 28, 28).data;
  let s = 0, sx = 0, sy = 0;
  for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const v = d[(y * 28 + x) * 4]; s += v; sx += x * v; sy += y * v; }
  if (!s) return null;
  const dx = Math.round(13.5 - sx / s), dy = Math.round(13.5 - sy / s);
  if (dx || dy) { const sh = sctx.getImageData(0, 0, 28, 28); sctx.fillStyle = '#000'; sctx.fillRect(0, 0, 28, 28); sctx.putImageData(sh, dx, dy); d = sctx.getImageData(0, 0, 28, 28).data; }
  const x = new Float32Array(784);
  for (let i = 0; i < 784; i++) x[i] = d[i * 4] / 255;
  return x;
}

export const extent = (strokes) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
// strokes ([x, y] points, any scale) drawn with a round pen on a square canvas, then as above
export function strokesToInput(strokes, pad) {
  const N = pad.width, g = pad.getContext('2d', { willReadFrequently: true }), [x0, y0, x1, y1] = extent(strokes), size = Math.max(x1 - x0, y1 - y0, 1e-6), k = (N * 0.8) / size, ox = (N - (x1 - x0) * k) / 2, oy = (N - (y1 - y0) * k) / 2;
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.strokeStyle = '#fff'; g.lineWidth = N * 0.085; g.lineCap = g.lineJoin = 'round';
  for (const s of strokes) { g.beginPath(); s.forEach(([x, y], i) => { const X = (x - x0) * k + ox, Y = (y - y0) * k + oy; if (!i) { g.moveTo(X, Y); g.lineTo(X + 0.1, Y); } else { const A = (s[i - 1][0] - x0) * k + ox, B = (s[i - 1][1] - y0) * k + oy; g.quadraticCurveTo(A, B, (A + X) / 2, (B + Y) / 2); if (i === s.length - 1) g.lineTo(X, Y); } }); g.stroke(); }
  return toInput(pad);
}

// the 28 × 28 picture the network saw, as an image
export function toImageData(x, [r, g, b] = [255, 255, 255]) {
  const im = new ImageData(28, 28);
  for (let i = 0; i < 784; i++) { const v = x[i], o = i * 4; im.data[o] = r * v; im.data[o + 1] = g * v; im.data[o + 2] = b * v; im.data[o + 3] = 255; }
  return im;
}
