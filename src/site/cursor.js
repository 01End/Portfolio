// A gold ring that follows the mouse a little late, and opens up over anything you can press. Mouse only.
import gsap from 'gsap';
import { el } from './el.js';

export function createCursor({ overEye }) {
  const ring = el('div', 'cur'), word = el('b', null, 'poke'); ring.setAttribute('aria-hidden', 'true'); ring.append(word); document.body.append(ring);
  const x = gsap.quickTo(ring, 'x', { duration: 0.42, ease: 'power3' }), y = gsap.quickTo(ring, 'y', { duration: 0.42, ease: 'power3' }); let mode = '', seen = false;
  const set = (m) => { if (m === mode) return; mode = m; gsap.to(ring, { scale: m === 'link' ? 1.7 : m === 'eye' ? 2.3 : 1, duration: 0.5, ease: 'elastic.out(1, 0.55)', overwrite: 'auto' }); gsap.to(word, { opacity: m === 'eye' ? 1 : 0, duration: 0.2 }); ring.classList.toggle('full', m === 'link'); };
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; if (!seen) { seen = true; gsap.set(ring, { x: e.clientX, y: e.clientY }); } x(e.clientX); y(e.clientY); const a = e.target.closest?.('a, button, input, summary, [role=button]'); set(a ? 'link' : !e.target.closest?.('dialog, .ask') && overEye(e.clientX, e.clientY) ? 'eye' : ''); ring.style.opacity = e.target.closest?.('dialog[open]') ? 0 : 1; }, { passive: true });
  document.addEventListener('mouseleave', () => { ring.style.opacity = 0; }); addEventListener('pointerdown', () => gsap.fromTo(ring, { borderWidth: 9 }, { borderWidth: 2, duration: 0.5, ease: 'power3.out' }), { passive: true });
}
