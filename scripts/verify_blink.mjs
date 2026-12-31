// The staring contest's referee against made-up faces: does it call every blink, and nothing else?
import { BlinkWatch } from '../src/eye/stare.js';
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const FPS = 30, dt = 1 / FPS; let bad = 0; const check = (name, ok, extra = '') => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${extra ? `: ${extra}` : ''}`); if (!ok) bad++; };
// a visitor: how shut their open eyes look, how much that wobbles, how high a blink goes and for how many frames
function play({ open, noise, peak, frames = 4, blinkAt = null, fps = FPS, seconds = 20, countBlink = false, wink = false, droop = 0, gone = null }) {
  const w = new BlinkWatch(); let t = 0; const step = 1 / fps; for (; t < 2.5; t += step) { const b = countBlink && t > 1 && t < 1.15; const s = (b ? peak : open) + rnd() * noise; w.learn(s, s, t); } w.ready(); const t0 = t;
  for (; t - t0 < seconds; t += step) { const e = t - t0, k = blinkAt != null ? Math.floor((e - blinkAt) * fps + 1e-6) : -1, on = k >= 0 && k < frames, shape = on ? Math.sin(((k + 0.5) / frames) * Math.PI) : 0, base = open + droop * Math.min(1, e / seconds); if (gone != null && e > gone) { const r = w.feed(null, null, t); if (r !== 'open') return { r, at: e }; continue; } const l = base + (peak - base) * shape + rnd() * noise, r2 = wink ? base + rnd() * noise : base + (peak - base) * shape + rnd() * noise, r = w.feed(l, r2, t); if (r !== 'open') return { r, at: e }; } return { r: 'open', at: seconds };
}
const people = { 'wide eyes': { open: 0.05, noise: 0.05, peak: 0.85 }, 'narrow eyes': { open: 0.32, noise: 0.08, peak: 0.88 }, glasses: { open: 0.2, noise: 0.14, peak: 0.75 }, 'poor light': { open: 0.28, noise: 0.18, peak: 0.8 } };
for (const [n, p] of Object.entries(people)) {
  let hit = 0, late = 0; for (let i = 0; i < 200; i++) { const g = play({ ...p, blinkAt: 5 + i / 97 }); if (g.r === 'blink' && g.at >= 5 && g.at < 5 + i / 97 + 0.25) hit++; late = Math.max(late, g.at - 5 - i / 97); } check(`${n}: blinks caught`, hit >= 198, `${hit} of 200`);
  let calm = 0; for (let i = 0; i < 100; i++) if (play({ ...p, seconds: 30 }).r === 'open') calm++; check(`${n}: 30 seconds without a blink`, calm >= 99, `${calm} of 100 left alone`);
}
check('blinking during the countdown does not spoil it', play({ ...people['narrow eyes'], countBlink: true, blinkAt: 6 }).r === 'blink'); check('a wink is not a blink', play({ ...people['wide eyes'], wink: true, blinkAt: 4 }).r === 'open'); check('tired eyes that sink a little are left alone', play({ ...people['wide eyes'], droop: 0.2, seconds: 40 }).r === 'open'); check('a quick blink on a slow camera', play({ ...people['wide eyes'], fps: 15, frames: 2, blinkAt: 5 }).r === 'blink'); check('leaving the picture ends it', play({ ...people['wide eyes'], gone: 4 }).r === 'gone');
if (bad) { console.log('BLINK FAILED'); process.exit(1); } console.log('BLINK PASSED');
