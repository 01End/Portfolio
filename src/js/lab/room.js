// ------------------------------------------------------------------
// The lab is one room with three things to try. One is out at a time; the
// others are not laid out at all, so they load nothing and draw nothing
// until they are picked. The room takes the colours of the one that is out.
// ------------------------------------------------------------------
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function initRoom({ reduced }) {
  const room = document.getElementById('lab'), tabs = [...document.querySelectorAll('#lab-bar [role="tab"]')];
  const panel = (t) => document.getElementById(t.getAttribute('aria-controls'));

  function pick(tab) {
    if (tab.getAttribute('aria-selected') === 'true') return;
    const y = scrollY;
    tabs.forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; panel(t).hidden = !on; });
    room.dataset.tone = panel(tab).dataset.tone; room.classList.toggle('day', room.dataset.tone === 'day');
    if (!reduced) panel(tab).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    window.scrollTo(0, y); // they are not equally tall: the bar stays under your finger
    ScrollTrigger.refresh();
    window.dispatchEvent(new Event('roomchange'));
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t));
    t.addEventListener('keydown', (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (to == null) return;
      e.preventDefault(); const next = tabs[(to + tabs.length) % tabs.length]; next.focus({ preventScroll: true }); pick(next);
    });
  });
}
