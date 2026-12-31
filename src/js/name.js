// ------------------------------------------------------------------
// The name in the opening is made of letters you can push. They grow wider
// and heavier towards the pointer (the axes of the variable font, nothing is
// scaled), and when you dive into the robot they fly past you: each letter
// hangs at its own depth in front of the camera. On phones the name is
// painted into the picture instead (dune.js), so nothing happens here.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { phone } from './drawer.js';

gsap.registerPlugin(SplitText);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const REST = [560, 104], NEAR = [800, 125], DEPTH = [1, 0.55, 0.8, 0.35, 0.9, 0.6, 0.45, 1, 0.7, 0.4, 0.85, 0.5];

export function initName({ calm }) {
  const h1 = document.getElementById('hero-h1');
  let split = null, letters = [], px = -9999, py = -9999, live = false, flown = 0;
  const on = () => !calm && !phone.matches;

  function build() {
    split?.revert(); split = null; letters = [];
    if (!on()) return;
    split = new SplitText(h1, { type: 'words,chars', charsClass: 'hl' });
    letters = split.chars.map((e, i) => ({ e, k: 0, to: 0, depth: DEPTH[i % DEPTH.length], cx: 0, cy: 0 }));
    measure();
  }
  // where the letters stand when nothing moves them
  function measure() { letters.forEach((l) => { l.e.style.transform = ''; const r = l.e.getBoundingClientRect(); l.cx = r.left + r.width / 2; l.cy = r.top + r.height / 2 + scrollY; l.r = r.height * 1.15; }); }

  function tick() {
    let busy = false;
    letters.forEach((l) => {
      const d = Math.hypot(px - l.cx, (py - l.cy) * 0.8); l.to = flown > 0.02 ? 0 : clamp(1 - d / l.r, 0, 1) ** 1.4;
      l.k += (l.to - l.k) * 0.14; if (Math.abs(l.to - l.k) > 0.002) busy = true; else l.k = l.to;
      l.e.style.fontWeight = String(Math.round(REST[0] + (NEAR[0] - REST[0]) * l.k)); l.e.style.fontStretch = `${(REST[1] + (NEAR[1] - REST[1]) * l.k).toFixed(1)}%`;
    });
    if (!busy) { live = false; gsap.ticker.remove(tick); }
  }
  const wake = () => { if (!live && letters.length) { live = true; gsap.ticker.add(tick); } };
  if (matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (scrollY < innerHeight * 0.4) wake(); }, { passive: true });
    document.addEventListener('pointerleave', () => { px = py = -9999; wake(); });
  }
  phone.addEventListener('change', build);
  let later = 0; window.addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => { if (flown === 0) measure(); }, 200); });
  (document.fonts?.ready || Promise.resolve()).then(build);

  return {
    get active() { return letters.length > 0; },
    // k: 0 standing, 1 all of them behind you
    dive(k) {
      if (k === flown || !letters.length) return; if (flown === 0) { letters.forEach((l) => { l.k = 0; l.e.style.fontWeight = l.e.style.fontStretch = ''; }); measure(); }
      flown = k; const X = innerWidth / 2, Y = innerHeight * 0.32;
      letters.forEach((l) => { const s = 1 + 6.5 * l.depth * k * k * k + 0.9 * l.depth * k; l.e.style.transform = k ? `translate(${((l.cx - X) * (s - 1)).toFixed(1)}px, ${((l.cy - Y) * (s - 1)).toFixed(1)}px) scale(${s.toFixed(3)})` : ''; });
    },
  };
}
