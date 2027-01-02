// Where an eye goes on the screen. Sizes are in css pixels; "half" is half the side of the square picture.
import { EYES } from './eyes.js';

// which side goes dark for the words: direction, where it is black, where it is fully lit (0 to 1 along that direction, y up)
export const FADE = { wide: [1, 0, 0.0, 0.56], tall: [0, 1, 0.3, 0.6], end: [0, 1, 0.4, 0.74], wideScene: [1, 0, 0.42, 0.66], tallScene: [0, 1, 0.36, 0.62] };

export function place(name, W, H, tall) {
  const E = EYES[name];
  if (tall) { const w = Math.min(W * 0.88, H * 0.5); return { cx: W * 0.5, cy: H * 0.31, half: w / (2 * E.size) }; }
  const w = Math.min(W * 0.42, H * 0.74); return { cx: W * (E.at ?? 0.665), cy: H * 0.5, half: w / (2 * E.size) };
}
export function tilePlace(name, b) { const E = EYES[name], w = Math.min(b.w * 0.74, b.h * 0.98); return { cx: b.x + b.w / 2, cy: b.y + b.h * 0.49, half: w / (2 * (E.tile ?? E.size)) }; }
export function scenePlace(W, H, tall) { if (tall) { const w = Math.max(W * 1.16, H * 0.62); return { cx: W * 0.5, cy: H * 0.28, w }; } const w = Math.max(W * 0.66, H * 1.24); return { cx: W * 0.7, cy: H * 0.5, w }; }

// where the scene shows up in the eye, in picture units: the point on the curved glass that mirrors a spot in front of it to the camera
const DOME = { lens: [-1.38, 1.55], headlight: [-0.8, 0.74], button: [-0.551, 1.231] };
const known = {};
export const mirrored = (name) => (known[name] ||= reflect(name));
function reflect(name) {
  const E = EYES[name]; let cz, R; if (E.geo) { const [r, s] = E.geo, zl = Math.sqrt(1 - r * r); R = (r * r + s * s) / (2 * s); cz = zl + s - R; } else if (DOME[name]) [cz, R] = DOME[name]; else return { x: 0, y: 0, w: 0.5 };
  const cam = [E.cam[0], E.cam[1], 13], norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const at = (hx, hy) => { let n = [0, 0, 1], p; for (let i = 0; i < 16; i++) { p = [n[0] * R, n[1] * R, cz + n[2] * R]; const a = norm(cam.map((c, k) => c - p[k])), b = norm([hx, hy, 7.5].map((c, k) => c - p[k])); n = norm(a.map((x, k) => x + b[k])); } return [(p[0] - cam[0]) / (13 - p[2]) / E.cam[2], (p[1] - cam[1]) / (13 - p[2]) / E.cam[2]]; };
  const [x, y, w] = E.card, a = at(x - w / 2, y), b = at(x + w / 2, y); return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: b[0] - a[0] };
}
