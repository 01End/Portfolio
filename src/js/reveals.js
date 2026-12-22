// ------------------------------------------------------------------
// Headlines and blocks rise into place once, as they are reached.
// ?motion=0 skips it.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initReveals(reduced) {
  if (reduced) return;
  gsap.utils.toArray('.wide, .rows li, .capx, .axis li, .answer-card, .psg, .yn-foot, .email-line, .contact-row').forEach((n) =>
    gsap.from(n, { y: 36, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: n, start: 'top 94%', once: true } }),
  );
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
