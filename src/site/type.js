// ------------------------------------------------------------------
// Type that moves. Headlines come up out of the line below them; letters
// can go from round (a model's voice) to sharp (code's), which is one axis
// of the typeface, not a trick.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initType({ calm }) {
  if (calm) return;
  (document.fonts?.ready || Promise.resolve()).then(() => {
    document.querySelectorAll('[data-rise]').forEach((h) => {
      const split = new SplitText(h, { type: 'lines', mask: 'lines', linesClass: 'ln' }); split.masks.forEach((m) => m.classList.add('lm'));
      gsap.from(split.lines, { yPercent: 115, rotation: 4, transformOrigin: '0 100%', duration: 1.05, ease: 'power4.out', stagger: 0.09, scrollTrigger: { trigger: h, start: 'top 88%', once: true }, onComplete: () => split.revert() });
    });
    // these set as they come up the page: soft at the bottom, exact at the top
    document.querySelectorAll('[data-set]').forEach((h) => gsap.fromTo(h, { '--rond': 100 }, { '--rond': 0, ease: 'none', scrollTrigger: { trigger: h, start: 'top 75%', end: 'top 30%', scrub: true } }));
    // a paragraph you read with the scroll: each word goes from soft and faint to sharp and there
    document.querySelectorAll('[data-read]').forEach((p) => {
      const split = new SplitText(p, { type: 'words' });
      gsap.fromTo(split.words, { opacity: 0.16, '--rond': 100 }, { opacity: 1, '--rond': 0, ease: 'none', stagger: 0.12, duration: 0.5, scrollTrigger: { trigger: p, start: 'top 78%', end: 'bottom 52%', scrub: true } });
    });
    ScrollTrigger.refresh();
  });
}

// the name: under the pointer the letters lose their softness and lean away
export function initName({ calm, h1 }) {
  if (calm) return { rise() {} };
  const split = new SplitText(h1, { type: 'words,chars', charsClass: 'hl' }), letters = split.chars.map((e) => ({ e, k: 0, x: 0, y: 0, r: 1 }));
  let live = false, px = -9999, py = -9999;
  const measure = () => letters.forEach((l) => { const r = l.e.getBoundingClientRect(); l.x = r.left + r.width / 2; l.y = r.top + r.height / 2; l.r = r.height * 0.95; });
  function tick() {
    let busy = false;
    letters.forEach((l) => {
      const dx = l.x - px, dy = l.y - py, far = Math.hypot(dx, dy), to = clamp(1 - far / l.r, 0, 1) ** 1.3;
      l.k += (to - l.k) * 0.16; if (Math.abs(to - l.k) > 0.003) busy = true; else l.k = to;
      l.e.style.setProperty('--rond', (100 - 100 * l.k).toFixed(0)); l.e.style.fontWeight = String(Math.round(640 + 230 * l.k)); l.e.style.transform = l.k ? `translate(${((dx / (far || 1)) * l.k * 12).toFixed(1)}px,${((dy / (far || 1)) * l.k * 12).toFixed(1)}px)` : '';
    });
    if (!busy) { live = false; gsap.ticker.remove(tick); }
  }
  const wake = () => { if (!live) { live = true; gsap.ticker.add(tick); } };
  return {
    rise(slow) {
      gsap.fromTo(split.chars, { yPercent: 60, opacity: 0, scale: 0.4 }, { yPercent: 0, opacity: 1, scale: 1, duration: slow ? 0.95 : 0.4, ease: 'elastic.out(1, 0.62)', stagger: 0.035, clearProps: 'transform,opacity', onComplete: () => {
        if (!matchMedia('(pointer: fine)').matches) return;
        measure(); window.addEventListener('resize', measure);
        window.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (scrollY < 8) wake(); else if (letters.some((l) => l.k)) { px = -9999; wake(); } }, { passive: true });
      } });
    },
  };
}
