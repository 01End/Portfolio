// ------------------------------------------------------------------
// Strokes → 28×28 model input, matching how each training set framed
// its images. Strokes are arrays of {x, y} points in any coordinate
// space (pad pixels, normalised camera coordinates…); only their shape
// matters, so a drawing made in the air with a fingertip and one made
// on the pad get the same treatment.
//
//  'quickdraw': longest side scaled to 26 px, bounding box centred, a
//               fixed ~2 px line (Quick, Draw! renders vector strokes)
//  'mnist':     longest side scaled to 20 px, then the centre of mass
//               moved to the middle, a thicker line (MNIST digits)
// ------------------------------------------------------------------
const S = 4; // supersampling factor for anti-aliasing

export function rasterize(strokes, style = 'quickdraw') {
  const pts = strokes.flat();
  if (!pts.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const side = Math.max(maxX - minX, maxY - minY);
  if (!(side > 0)) return null;
  const target = style === 'mnist' ? 20 : 26;
  const lw = style === 'mnist' ? 2.6 : 2.1;
  const k = (target - lw) / side; // keep the line's own width inside the box
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;

  const big = document.createElement('canvas'); big.width = big.height = 28 * S;
  const g = big.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, big.width, big.height);
  g.strokeStyle = '#fff'; g.lineWidth = lw * S; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of strokes) {
    if (!s.length) continue;
    g.beginPath();
    s.forEach((p, i) => { const x = (14 + (p.x - cx) * k) * S, y = (14 + (p.y - cy) * k) * S; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (s.length === 1) g.lineTo((14 + (s[0].x - cx) * k) * S + 0.01, (14 + (s[0].y - cy) * k) * S);
    g.stroke();
  }
  // downsample in two halvings so every output pixel averages its 4×4 block
  const mid = document.createElement('canvas'); mid.width = mid.height = 56;
  const gm = mid.getContext('2d'); gm.imageSmoothingQuality = 'high'; gm.drawImage(big, 0, 0, 56, 56);
  const out = document.createElement('canvas'); out.width = out.height = 28;
  const go = out.getContext('2d', { willReadFrequently: true }); go.imageSmoothingQuality = 'high'; go.drawImage(mid, 0, 0, 28, 28);
  let d = go.getImageData(0, 0, 28, 28).data;

  if (style === 'mnist') { // shift the centre of mass to the middle, like MNIST
    let s = 0, sx = 0, sy = 0;
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const v = d[(y * 28 + x) * 4]; s += v; sx += x * v; sy += y * v; }
    const dx = Math.round(13.5 - sx / s), dy = Math.round(13.5 - sy / s);
    if (dx || dy) { const im = go.getImageData(0, 0, 28, 28); go.fillStyle = '#000'; go.fillRect(0, 0, 28, 28); go.putImageData(im, dx, dy); d = go.getImageData(0, 0, 28, 28).data; }
  }
  const x = new Float32Array(784);
  for (let i = 0; i < 784; i++) x[i] = d[i * 4] / 255;
  return x;
}
