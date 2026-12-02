import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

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
    if (hash === '#network') return stage.offsetTop + (stage.offsetHeight - innerHeight) * 0.66;
    const el = document.querySelector(hash);
    return el ? window.scrollY + el.getBoundingClientRect().top : null;
  }
  function scrollToHash(hash) {
    const y = targetY(hash);
    if (y == null) return;
    if (lenis) lenis.scrollTo(y, { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    e.preventDefault();
    scrollToHash(a.getAttribute('href'));
  });
  return { lenis, scrollToHash };
}
