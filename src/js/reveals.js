// ------------------------------------------------------------------
// Headlines come up line by line from behind an edge, once each, as they are reached.
// ?motion=0 skips it.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initReveals(reduced) {
  if (reduced) return;
  gsap.utils.toArray('.wide').forEach((h) =>
    gsap.fromTo(h.querySelectorAll('.ln'), { yPercent: 70, clipPath: 'inset(-10% -5% 100% -5%)' }, { yPercent: 0, clipPath: 'inset(-10% -5% -25% -5%)', duration: 1.1, ease: 'power4.out', stagger: 0.1, clearProps: 'transform,clipPath', scrollTrigger: { trigger: h, start: 'top 88%', once: true } }),
  );
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
