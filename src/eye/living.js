// ------------------------------------------------------------------
// What makes an eye look alive: it jumps to what it looks at rather than
// gliding, never holds perfectly still, blinks when it feels like it, and
// its pupil opens a little when something interests it.
// ------------------------------------------------------------------
import { EYES } from './eyes.js';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const far = { falcon: [0.2, 0.17], cat: [0.3, 0.17], horse: [0.24, 0.13], camel: [0.24, 0.13], dog: [0.28, 0.17], lens: [0.34, 0.26], headlight: [0.3, 0.24], siren: [0.2, 0.2], button: [0.26, 0.22] };

export function living(name, { calm = false, seed = 0 } = {}) {
  const E = EYES[name], [mx, my] = far[name]; let r = (seed * 7919 + 13) % 233280; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const e = { name, gaze: [0, 0], lid: 0, held: 0, pupil: 1, want: 1, lamp: 1, light: [1, 1] };
  let vx = 0, vy = 0, jx = 0, jy = 0, nextJ = 0, nextB = 1.6 + rnd() * 4 + seed * 0.4, blinkAt = -9, twice = false, ax = 0, ay = 0, seen = 0;

  e.blink = (t) => { if (!calm) blinkAt = t; };
  // sleepy: how long between blinks; above 50 it holds them back altogether (it is staring)
  // aim: how far the thing it looks at is from the middle of the eye, as a share of the screen (y up)
  e.update = (dt, t, aim, { sleepy = 1 } = {}) => {
    if (calm) { e.gaze = [0, 0]; e.lid = e.held; return; }
    let tx = clamp(aim[0] * 0.62, -mx, mx), ty = clamp(aim[1] * 0.55, -my, my);
    const d = Math.hypot(tx - ax, ty - ay); // small moves are followed, big ones are a jump that starts a moment late
    if (d > 0.012 && t > seen) { ax = tx; ay = ty; seen = t + (d > 0.12 ? 0.05 : 0.012); if (d > 0.26 && sleepy < 50 && rnd() < 0.35) blinkAt = t; }
    if (t > nextJ) { nextJ = t + 0.35 + rnd() * 1.5; jx = (rnd() - 0.5) * 0.014; jy = (rnd() - 0.5) * 0.010; }
    const w = 24, k = Math.min(dt, 0.033); const fx = (ax + jx - e.gaze[0]) * w * w - 2 * 0.92 * w * vx, fy = (ay + jy - e.gaze[1]) * w * w - 2 * 0.92 * w * vy; vx += fx * k; vy += fy * k; e.gaze = [e.gaze[0] + vx * k, e.gaze[1] + vy * k];
    if (sleepy > 50) nextB = Math.max(nextB, t + 1); else if (t > nextB) { blinkAt = t; twice = rnd() < 0.18; nextB = t + (2.6 + rnd() * 5.5) * sleepy; if (twice) nextB = t + 0.42; }
    const b = t - blinkAt, shut = b < 0 ? 0 : b < 0.085 ? ease(b / 0.085) : b < 0.12 ? 1 : 1 - ease((b - 0.12) / 0.2);
    const droop = E.skin === 1 ? clamp(-e.gaze[1], 0, 0.2) * 0.9 + 0.03 : 0; e.lid = Math.max(shut, e.held, droop * (1 - e.held));
    if (E.lamp) { const on = 1 - shut * 0.85; e.lamp = on * (1 - e.held * 0.94); }
    e.pupil += (e.want * (1 + 0.035 * Math.sin(t * 1.3 + seed) + 0.02 * Math.sin(t * 3.7)) - e.pupil) * Math.min(1, dt * 5);
  };
  return e;
}
