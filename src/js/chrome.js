// ------------------------------------------------------------------
// Navigation: the bar takes its colours from whatever section is under it
// and marks the current one, with a line that is drawn as you read. On phones a second bar sits at the bottom of
// the screen, and a red line glides along it as you scroll.
// ------------------------------------------------------------------
import { look } from './look.js';

const LINKS = { work: ['work', 'more'], about: ['cut', 'about', 'road'], ask: ['ask'], lab: ['lab', 'earth', 'sums', 'your-name'], contact: ['contact'] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initNav({ story }) {
  const nav = document.getElementById('nav'), tabs = document.getElementById('tabs'), theme = document.querySelector('meta[name="theme-color"]');
  const secs = [...document.querySelectorAll('[data-tone]')].filter((n) => n !== nav);
  const links = [...nav.querySelectorAll('.nav-links a'), ...tabs.querySelectorAll('a')], stops = Object.keys(LINKS).map((id) => document.getElementById(id)), stage = document.getElementById('stage');
  let tone = '', foot = '', here = null, solid = null;
  const at = (y) => secs.reduce((u, s) => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom > y ? s : u; }, null);
  const toneOf = (s) => { const t = s.dataset.tone; return t === 'scene' ? (story.state.light > 0.5 ? 'light' : 'dark') : t === 'day' ? (look() === 'light' ? 'light' : 'dark') : t; };
  function update() {
    const under = at(34); if (!under) return;
    const next = toneOf(under);
    if (next !== tone) { nav.dataset.tone = tone = next; theme.content = getComputedStyle(nav).getPropertyValue('--bg').trim(); } // the phone's own status bar goes along
    const s = under.dataset.tone !== 'scene' && under.id !== 'sums';
    if (s !== solid) nav.classList.toggle('solid', (solid = s));
    // the page ends before the last section reaches the bar
    const end = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
    const cur = end ? 'contact' : Object.keys(LINKS).find((k) => LINKS[k].includes(under.id)) || '';
    if (cur !== here) { here = cur; links.forEach((a) => { if (a.hash === `#${cur}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); }
    if (cur) { const r = LINKS[cur].map((id) => document.getElementById(id)).filter((n) => !n.hidden).map((n) => n.getBoundingClientRect()), top = r[0].top; nav.style.setProperty('--read', (end ? 1 : clamp((34 - top) / Math.max(1, Math.max(...r.map((q) => q.bottom)) - top), 0, 1)).toFixed(3)); }
    const beside = at(innerHeight * clamp(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), 0.03, 0.97)); // the section the scrollbar's thumb is over
    document.documentElement.classList.toggle('over-red', ['cut', 'about'].includes(beside?.id) || beside?.dataset.tone === 'red');
    if (tabs.offsetParent !== null || tabs.offsetHeight) line(end);
  }
  // the red line grows while you are on the way to the work, stays under the section you are in, and
  // glides on during the last screen before the next one
  function line(end) {
    const low = at(innerHeight - 20) || at(innerHeight - 90); if (low && toneOf(low) !== foot) tabs.dataset.tone = foot = toneOf(low);
    const vh = innerHeight, tops = stops.map((n) => n.getBoundingClientRect().top), i = tops.reduce((a, t, k) => (t <= 1 ? k : a), -1);
    const k = i + 1 < tops.length ? clamp(1 - tops[i + 1] / (vh * 0.8), 0, 1) : 0, e = k * k * (3 - 2 * k);
    tabs.style.setProperty('--at', (end ? stops.length - 1 : Math.max(0, i + e)).toFixed(3));
    tabs.style.setProperty('--on', (i < 0 ? clamp(-stage.getBoundingClientRect().top / Math.max(1, stage.offsetHeight), 0, 1) : 1).toFixed(3));
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('lookchange', () => { tone = foot = ''; update(); });
  window.addEventListener('roomchange', update);
  setInterval(update, 400); // the stage fades its background after the scroll has settled
  update();
}
