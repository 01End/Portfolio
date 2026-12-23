import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createCrossing } from './crossing.js';

gsap.registerPlugin(ScrollTrigger);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Lenis drives scrolling through GSAP's ticker so ScrollTrigger, the WebGL
// stage and the scroll position never fight each other.
export function initSmoothScroll(reduced) {
  const lenis = reduced ? null : new Lenis({ lerp: 0.09, smoothWheel: true });
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const stage = document.getElementById('stage');
  function targetY(hash) {
    if (hash === '#top') return 0;
    // "#network" is a point inside the sticky stage, where the camera has flown into the model
    if (hash === '#network') return stage.offsetTop + (stage.offsetHeight - innerHeight) * 0.68;
    const el = document.querySelector(hash);
    return el ? window.scrollY + el.getBoundingClientRect().top : null;
  }
  // A link that leads somewhere else on the page takes the crossing (crossing.js). Next door, the way down to the
  // network, which is a flight of its own, and anything pressed before the words are ready are a smooth scroll.
  const order = ['top', 'work', 'about', 'ask', 'lab', 'contact'], crossing = reduced ? null : createCrossing({ url: `${import.meta.env.BASE_URL}model/words.json` });
  const glide = (y, duration = 1.6) => { if (lenis) lenis.scrollTo(y, { duration, force: true }); else window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' }); };
  function scrollToHash(hash, origin) {
    const y = targetY(hash);
    if (y == null) return;
    const dir = y > window.scrollY ? 1 : -1, id = hash.slice(1);
    // the page moves while the words cover it, then settles into place as you come out
    const arrive = () => { const to = targetY(hash), from = clamp(to - dir * innerHeight * 0.22, 0, document.documentElement.scrollHeight - innerHeight); lenis.scrollTo(from, { immediate: true, force: true }); ScrollTrigger.update(); return () => lenis.scrollTo(targetY(hash), { duration: 1.25, easing: (k) => 1 - (1 - k) ** 4, force: true }); };
    if (crossing?.busy) { crossing.divert({ to: id, arrive }, () => scrollToHash(hash)); return; }
    if (hash === '#network' || Math.abs(y - window.scrollY) < innerHeight * 0.9) { glide(y, hash === '#network' ? 3.4 : 1.2); return; }
    const tops = order.map((o) => targetY(`#${o}`)), here = tops.reduce((a, t, i) => (t <= window.scrollY + innerHeight * 0.4 ? i : a), 0);
    if (!crossing?.go({ from: order[here], to: id, dir, origin, arrive })) glide(y);
  }
  if (crossing) {
    setTimeout(crossing.prepare, 5000); // after the opening has had the machine to itself
    document.getElementById('nav').addEventListener('pointerenter', crossing.prepare, { once: true });
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    e.preventDefault();
    const r = a.getBoundingClientRect(); scrollToHash(a.getAttribute('href'), [r.left + r.width / 2, r.top + r.height / 2]);
  });
  return { lenis, scrollToHash, crossing };
}
