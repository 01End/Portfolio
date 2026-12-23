// ------------------------------------------------------------------
// Navigation: the bar takes its colours from whatever section is under it,
// marks the current one, and becomes a full-screen menu on phones.
// ------------------------------------------------------------------
import { look } from './look.js';

const LINKS = { work: ['work', 'more'], about: ['about'], ask: ['ask'], lab: ['lab', 'sums', 'your-name'], contact: ['contact'] };

export function initNav({ lenis, story }) {
  const nav = document.getElementById('nav'), menu = document.getElementById('menu'), btn = document.getElementById('menu-btn');
  const secs = [...document.querySelectorAll('[data-tone]')].filter((n) => n !== nav);
  const links = [...nav.querySelectorAll('.nav-links a')];
  let tone = '', here = '', solid = null;
  function update() {
    const y = 34; let under = null;
    for (const s of secs) { const r = s.getBoundingClientRect(); if (r.top <= y && r.bottom > y) under = s; }
    if (!under) return;
    const t = under.dataset.tone;
    const next = t === 'scene' ? (story.state.light > 0.5 ? 'light' : 'dark') : t === 'day' ? (look() === 'light' ? 'light' : 'dark') : t;
    if (next !== tone) nav.dataset.tone = tone = next;
    const s = t !== 'scene' && under.id !== 'sums' && !(under.id === 'lab' && under.getBoundingClientRect().top > -16); // clear over the lab's opening view, solid once its words slide under
    if (s !== solid) nav.classList.toggle('solid', (solid = s));
    // the page ends before the last section reaches the bar
    const end = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
    const cur = end ? 'contact' : Object.keys(LINKS).find((k) => LINKS[k].includes(under.id)) || '';
    if (cur !== here) { here = cur; links.forEach((a) => { if (a.hash === `#${cur}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); }
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('lookchange', update);
  setInterval(update, 400); // the stage fades its background after the scroll has settled
  update();

  btn.addEventListener('click', () => { menu.showModal(); lenis?.stop(); });
  document.getElementById('menu-x').addEventListener('click', () => menu.close());
  menu.addEventListener('close', () => lenis?.start());
  menu.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', () => { menu.close(); lenis?.start(); }));
}
