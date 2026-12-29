// ------------------------------------------------------------------
// Headlines and blocks rise into place once, as they are reached.
// ?motion=0 skips it.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { phone } from './drawer.js';

export function initReveals(reduced) {
  if (reduced) return;
  // on phones the cards and panels have a movement of their own
  gsap.utils.toArray(phone.matches ? '.wide, .rows, .job, .past, .email-line, .contact-row' : '.wide, .rows li, .capx, .job, .past, .answer-card, .email-line, .contact-row').forEach((n) =>
    gsap.from(n, { y: 36, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: n, start: 'top 94%', once: true } }),
  );
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
