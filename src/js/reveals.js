// ------------------------------------------------------------------
// Two scroll effects, both tied to reading. Big headlines set in a
// variable-width face stretch open as they arrive; blocks rise into place
// once. ?motion=0 skips both.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initReveals(reduced) {
  const lines = [...document.querySelectorAll('.wide')];
  if (reduced) return;
  const seen = new Set();
  const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))); update(); }, { rootMargin: '10% 0px' });
  lines.forEach((h) => io.observe(h));
  function update() {
    const vh = innerHeight;
    seen.forEach((h) => {
      const r = h.getBoundingClientRect(), k = Math.min(1, Math.max(0, (vh * 0.98 - r.top) / (vh * 0.62))), e = 1 - (1 - k) ** 2;
      h.style.setProperty('--w', `${(62 + 63 * e).toFixed(1)}%`);
    });
  }
  window.addEventListener('scroll', update, { passive: true });
  gsap.utils.toArray('.rows li, .capx, .axis li, .answer-card, .psg, .yn-foot, .email-line, .contact-row').forEach((n) =>
    gsap.from(n, { y: 36, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: n, start: 'top 94%', once: true } }),
  );
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
