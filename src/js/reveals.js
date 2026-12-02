// ------------------------------------------------------------------
// Scroll reveals: display headings rise word by word out of a mask;
// tiles, rows and panels slide up once as they enter the viewport.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initReveals(reduced) {
  if (reduced) return;
  document.querySelectorAll('.split').forEach((h) => {
    const walk = (n) => {
      [...n.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((w) => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.append(w); return; }
            const o = document.createElement('span'); o.className = 'w';
            const i = document.createElement('span'); i.textContent = w;
            o.append(i); frag.append(o);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
      });
    };
    walk(h);
    gsap.from(h.querySelectorAll('.w > span'), { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.06, scrollTrigger: { trigger: h, start: 'top 88%', once: true } });
  });
  gsap.utils.toArray('.capx, .row, .tok-row, .try, .contact-row, .email-line, .spec, .tax-copy, .journey li').forEach((n) =>
    gsap.from(n, { y: 50, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: n, start: 'top 92%', once: true } }),
  );
  gsap.from('#tax-x', { scale: 0.6, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: '#tax-x', start: 'top 85%', once: true } });
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
