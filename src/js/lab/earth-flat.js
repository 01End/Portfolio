// The first lab without WebGL: the same map seen straight from above, painted square by square.
import { COLS, ROWS, N } from './landmodel.js';

const LN = Math.log1p(20000 / 300), tone = (v) => 255 * Math.max(0, Math.min(1, Math.log1p((300 * Math.expm1((v / 255) * LN)) / 900) / Math.log1p(0.62 / 0.09)));

export function createFlat(canvas, { raw, clean }) {
  const g = canvas.getContext('2d'), small = document.createElement('canvas'), s = small.getContext('2d'), im = s.createImageData(COLS, ROWS), d = im.data;
  small.width = COLS; small.height = ROWS;
  return {
    pictures() {}, heights() {}, colours() {}, mask() {}, camera() {},
    draw({ h, tint, look, mask, V, step }) {
      for (let i = 0; i < N; i++) {
        const p = i * 4, m = mask[i] / 255, x = i % COLS, seen = Math.max(look[p] / 255, m * (look[p + 2] / 255)), a = tint[p + 3] / 255, red = look[p + 1] / 255;
        const lit = 1 + Math.max(-0.35, Math.min(0.2, (h[i] - (x ? h[i - 1] : h[i])) * 5));
        for (let b = 0; b < 3; b++) {
          let v = 236 + (tone(clean[b * N + i]) - 236) * seen;
          if (step === 1) { const c = tone(raw[b * N + i]); v = c + (v - c) * m; } // the cloudiest day lies on top until it is wiped
          v += (tint[p + b] - v) * a; v += ([255, 90, 31][b] - v) * red; d[p + b] = v * lit;
        }
        d[p + 3] = 255;
      }
      s.putImageData(im, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
      const a = V.to([-0.75, 0, -0.5]), b = V.to([0.75, 0, 0.5]), W = canvas.width, H = canvas.height; g.imageSmoothingEnabled = false; g.drawImage(small, a[0] * W, a[1] * H, (b[0] - a[0]) * W, (b[1] - a[1]) * H);
    },
  };
}
