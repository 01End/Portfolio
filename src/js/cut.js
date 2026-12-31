// ------------------------------------------------------------------
// The way into About. One question fills the screen; a red blade comes down
// through the middle of it, the two halves slip apart, and red opens from
// the cut to the right. What is left is the page About is laid out on:
// paper for the model, red for code. Tied to the scroll, both ways.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(SplitText);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function initCut({ question, calm }) {
  const sec = document.getElementById('cut');
  if (calm || !question) { sec.hidden = true; return; }
  // the same words three times, each seen through its own window: left, right, and white on the red that opens
  const view = el('div', 'cut-view'), parts = ['l', 'r', 'w'].map((k) => { const h = el('div', `cut-half ${k}`), p = el('p', null, question); h.append(p); view.append(h); return p; }), blade = el('i', 'cut-blade');
  view.append(blade); sec.append(view);
  const [l, r, w] = parts, H = () => innerHeight;

  gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } })
    .fromTo(blade, { scaleY: 0 }, { scaleY: 1, duration: 0.3, ease: 'power2.in' }, 0)
    .to(l, { y: () => H() * -0.1, rotation: -2.2, duration: 0.14, ease: 'power4.out' }, 0.3)
    .to([r, w], { y: () => H() * 0.1, rotation: -2.2, duration: 0.14, ease: 'power4.out' }, 0.3)
    .fromTo(w.parentNode, { '--shut': '50%' }, { '--shut': '0%', duration: 0.36, ease: 'power2.inOut' }, 0.4)
    .to(blade, { opacity: 0, duration: 0.05 }, 0.44)
    .to(l, { y: () => H() * -0.2, duration: 0.5 }, 0.5)
    .to([r, w], { y: () => H() * 0.2, duration: 0.5 }, 0.5);

  // the letters come up out of the floor once, the three copies in step
  (document.fonts?.ready || Promise.resolve()).then(() => {
    const cuts = parts.map((p) => new SplitText(p, { type: 'words,chars', aria: 'none' }));
    gsap.timeline({ scrollTrigger: { trigger: sec, start: 'top 62%', once: true }, onComplete: () => cuts.forEach((c) => c.revert()) })
      .fromTo(cuts.map((c) => c.chars).flat(), { yPercent: 130, opacity: 0, rotation: 9 }, { yPercent: 0, opacity: 1, rotation: 0, duration: 0.95, ease: 'power4.out', stagger: (i) => (i % cuts[0].chars.length) * 0.035 }, 0);
  });
}
