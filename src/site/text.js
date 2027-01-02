// ------------------------------------------------------------------
// The words. Every letter is its own little object: a pupil swallows
// them when you leave and the next one throws them out when you arrive.
// Where they are follows from where you are on the page, so a finger
// can pull them halfway in and let go again. At rest they get out of
// the way of your pointer and spring back.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { clamp, ease } from '../eye/living.js';

gsap.registerPlugin(SplitText);
const seg = (a, b, x) => clamp((x - a) / (b - a), 0, 1);

export function createText({ secs, v, pupil, calm, flat, hand }) {
  const parts = secs.map((sec, j) => {
    const h = sec.querySelector('h1, h2:not(.sr-only)'), p = { sec, j, tl: null, time: 1, shown: null, chars: [], words: [], rest: [...sec.querySelectorAll('.do > *, .cue, .end .small, .wall span')], tiles: j === 4 };
    if (h && !calm) p.chars = new SplitText(h, { type: 'words,chars', charsClass: 'ch' }).chars;
    if (!calm) sec.querySelectorAll('.say > p:not(.small)').forEach((n) => p.words.push(...new SplitText(n, { type: 'words', aria: 'none', wordsClass: 'wd' }).words));
    p.springs = [...p.chars.map((el) => ({ el, give: 1, r: 1 })), ...sec.querySelectorAll('.do > .btn')].map((o) => (o.el ? o : { el: o, magnet: true })).map((o) => ({ x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, still: true, ...o })); return p;
  });

  // once the sizes are known: where every letter lives, and how it gets there
  function build() {
    if (calm) return; parts.forEach((p) => {
      const all = [...p.chars, ...p.words, ...p.rest]; p.tl?.kill(); gsap.set(all, { clearProps: 'transform,opacity,visibility' }); p.springs.forEach((o) => { o.el.style.translate = o.el.style.rotate = ''; o.x = o.y = o.a = o.vx = o.vy = o.va = 0; });
      const E = pupil(p.j), spot = new Map(all.map((n) => { const r = n.getBoundingClientRect(); return [n, { x: r.left + r.width / 2, y: r.top + r.height / 2, s: Math.hypot(r.width, r.height) }]; })), dx = (i, n) => E.x - spot.get(n).x, dy = (i, n) => E.y - spot.get(n).y, near = (list) => [...list].sort((a, b) => Math.hypot(dx(0, a), dy(0, a)) - Math.hypot(dx(0, b), dy(0, b)));
      p.springs.forEach((o) => { const q = spot.get(o.el); o.cx = q.x; o.cy = q.y; o.size = q.s; }); let n = 7 + p.j * 31; const r = () => ((n = (n * 9301 + 49297) % 233280) / 233280) - 0.5;
      const tl = (p.tl = gsap.timeline({ paused: true })), C = near(p.chars), spin = new Map(C.map((c) => [c, [r() * 520, r() * 420]]));
      if (C.length) {
        const s = { amount: 0.36 }; tl.fromTo(C, { x: dx }, { x: 0, duration: 0.6, ease: 'power3.out', stagger: s }, 0.02).fromTo(C, { y: dy, scale: 0, rotation: (i, c) => spin.get(c)[0] }, { y: 0, scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(1.35)', stagger: s }, 0.02).fromTo(C, { opacity: 0 }, { opacity: 1, duration: 0.1, ease: 'none', stagger: s }, 0.02);
        const o = { amount: 0.34 }; tl.fromTo(C, { x: 0 }, { x: dx, duration: 0.62, ease: 'power2.in', stagger: o, immediateRender: false }, 1).fromTo(C, { y: 0, scale: 1, rotation: 0 }, { y: dy, scale: 0.02, rotation: (i, c) => spin.get(c)[1], duration: 0.62, ease: 'power3.in', stagger: o, immediateRender: false }, 1);
      }
      if (p.words.length) { const w = near(p.words); tl.fromTo(p.words, { y: 46, opacity: 0, rotation: 7 }, { y: 0, opacity: 1, rotation: 0, duration: 0.36, ease: 'back.out(1.7)', stagger: { amount: 0.24 } }, 0.38).fromTo(w, { x: 0, y: 0, scale: 1, opacity: 1, rotation: 0 }, { x: dx, y: dy, scale: 0.05, opacity: 0.6, rotation: () => r() * 200, duration: 0.5, ease: 'power3.in', stagger: { amount: 0.26 }, immediateRender: false }, 1.0); }
      if (p.tiles) tl.fromTo(p.rest, { y: 54, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'back.out(1.8)', stagger: { amount: 0.34, from: 'random' } }, 0.36).fromTo(p.rest, { opacity: 1, y: 0 }, { opacity: 0, y: 24, duration: 0.3, ease: 'power2.in', stagger: { amount: 0.3 }, immediateRender: false }, 1);
      else if (p.rest.length) tl.fromTo(p.rest, { y: 40, scale: 0.4, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.34, ease: 'back.out(2.2)', stagger: { amount: 0.12 } }, 0.54).fromTo(p.rest, { x: 0, y: 0, scale: 1, opacity: 1 }, { x: dx, y: dy, scale: 0.05, opacity: 0.4, duration: 0.5, ease: 'power3.in', stagger: { amount: 0.16 }, immediateRender: false }, 1.04);
      tl.set({}, {}, 2); tl.time(1); p.time = 1;
    });
  }

  const show = (p, on, o = 1) => { const key = `${on}${o}`; if (p.shown === key) return; p.shown = key; p.sec.style.opacity = on ? o : 0; p.sec.style.pointerEvents = on && o > 0.9 ? 'auto' : 'none'; p.sec.classList.toggle('here', on && o > 0.9); };
  // s: where you are; ends: where this flight started and where it is going; gone: 0 to 1, falling into a project; hello: 0 to 1, the first time
  function at(s, { ends = null, gone = 0, hello = 1 } = {}) {
    parts.forEach((p) => {
      const d = s - p.j, mid = ends && p.j !== ends[0] && p.j !== ends[1]; if (calm || flat()) { const o = 1 - ease(Math.abs(d) * 2.4); show(p, o > 0 && hello > 0 && !mid, o); if (calm) return; }
      else show(p, (d <= 0 ? d > -0.4 : d < 0.47) && hello > 0 && !mid && gone < 0.5);
      if (Math.abs(d) >= 1 || mid) return; let T = d < 0 ? seg(0.60, 1, 1 + d) : d > 0 ? 1 + seg(0, 0.46, d) : 1; if (gone > 0) T = 1 + seg(0, 0.5, gone); if (d === 0 && hello < 1) T = hello;
      if (T !== p.time && p.tl) { p.time = T; p.tl.time(T); }
    });
  }

  // ---------- getting out of the way of your hand ----------
  const blow = { x: 0, y: 0, f: 0 };
  function spring(dt, s) {
    if (calm) return; const j = Math.round(s), p = parts[j], rest = Math.abs(s - j) < 0.001 && p.time === 1, R = Math.min(190, v.W * 0.2); dt = Math.min(dt, 0.033);
    for (const o of p.springs) {
      let fx = 0, fy = 0, fa = 0; if (rest && hand.seen && hand.near) {
        const ex = o.cx - hand.x, ey = o.cy - hand.y, d = Math.hypot(ex, ey) || 1;
        if (o.magnet) { const reach = o.size * 0.62 + 26; if (d < reach) { fx = -ex * 0.34; fy = -ey * 0.42; } } else if (d < R) { const f = (1 - d / R) ** 2; fx = (ex / d) * f * 78; fy = (ey / d) * f * 78; fa = (ex / d) * f * 34; }
      }
      if (blow.f && !o.magnet) { const ex = o.cx - blow.x, ey = o.cy - blow.y, d = Math.hypot(ex, ey) || 1, f = blow.f * Math.exp(-d / 520); o.vx += (ex / d) * f; o.vy += (ey / d) * f - f * 0.35; o.va += ((ex > 0 ? 1 : -1) * f) / 5; o.still = false; }
      if (o.still && !fx && !fy) continue; const K = o.magnet ? 190 : 150, D = o.magnet ? 17 : 10.5; o.vx += ((fx - o.x) * K - o.vx * D) * dt; o.vy += ((fy - o.y) * K - o.vy * D) * dt; o.va += ((fa - o.a) * K - o.va * D) * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
      if (!fx && !fy && Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.a) < 0.06 && Math.abs(o.vx) + Math.abs(o.vy) + Math.abs(o.va) < 0.5) { o.x = o.y = o.a = o.vx = o.vy = o.va = 0; o.still = true; o.el.style.translate = ''; o.el.style.rotate = ''; continue; }
      o.still = false; o.el.style.translate = `${o.x.toFixed(1)}px ${o.y.toFixed(1)}px`; if (!o.magnet) o.el.style.rotate = `${o.a.toFixed(1)}deg`;
    } blow.f = 0;
  }
  return { build, at, spring, parts, blow(x, y, f) { Object.assign(blow, { x, y, f }); } };
}
