// ------------------------------------------------------------------
// Headlines come up line by line from behind an edge, blocks rise into place.
// Once each, as they are reached.
// ?motion=0 skips it.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { phone } from './drawer.js';

export function initReveals(reduced) {
  if (reduced) return;
  // on phones the cards and panels have a movement of their own
  gsap.utils.toArray(phone.matches ? '.rows, .job, .past, .email-line, .contact-row' : '.rows li, .capx, .job, .past, .answer-card, .email-line, .contact-row').forEach((n) =>
    gsap.from(n, { y: 36, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: n, start: 'top 94%', once: true } }),
  );
  gsap.utils.toArray('.wide').forEach((h) =>
    gsap.fromTo(h.querySelectorAll('.ln'), { yPercent: 70, clipPath: 'inset(-10% -5% 100% -5%)' }, { yPercent: 0, clipPath: 'inset(-10% -5% -25% -5%)', duration: 1.1, ease: 'power4.out', stagger: 0.1, clearProps: 'transform,clipPath', scrollTrigger: { trigger: h, start: 'top 88%', once: true } }),
  );
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
