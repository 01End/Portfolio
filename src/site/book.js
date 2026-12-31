// ------------------------------------------------------------------
// A vaccine booklet, read with the scroll. A soft ring goes down the page;
// what somebody wrote by hand lifts off, crosses over and becomes a field.
// Code looks at every field before it is stored, and one of them is a day
// that does not exist.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { el } from './type.js';

const $ = (id) => document.getElementById(id);
const REAL = (iso) => { const [y, m, d] = iso.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const KINDS = ['cat', 'dog', 'bird', 'rabbit'], SHOTS = ['rabies', 'fvrcp', 'felv'];
// what is printed, what is written, and what the model makes of it
const LINES = [
  { print: 'Name', arab: 'الاسم', hand: 'لولو', ar: true, key: 'name', value: 'Lulu', check: (v) => v.length > 0 && 'text' },
  { print: 'Kind', arab: 'النوع', hand: 'قطة', ar: true, key: 'species', value: 'cat', check: (v) => KINDS.includes(v) && 'on the list' },
  { print: 'Vaccine', arab: 'اللقاح', hand: 'Rabies', key: 'vaccine', value: 'rabies', check: (v) => SHOTS.includes(v) && 'on the list' },
  { print: 'Given', arab: 'التاريخ', hand: '14 March 2026', key: 'given', value: '2026-03-14', check: (v) => REAL(v) && 'a real date' },
  { print: 'Next', arab: 'القادم', hand: '31 Feb 2027', key: 'next_due', value: '2027-02-31', check: (v) => REAL(v) && 'a real date' },
];

export function initBook({ calm, openSheet }) {
  const sec = $('book'), page = $('book-page'), form = $('book-fields'), air = $('book-air'), ring = $('book-ring');
  $('book-more').addEventListener('click', () => openSheet('tailix-extraction'));
  const items = LINES.map((l) => {
    const row = el('div', 'ink-row'), hand = el('span', `hand${l.ar ? ' ar' : ''}`, l.hand); if (l.ar) { hand.lang = 'ar'; hand.dir = 'rtl'; }
    const p = el('span', 'print', l.print), a = el('span', 'print', l.arab); a.lang = 'ar'; row.append(p, hand, a); page.append(row);
    const good = l.check(l.value), li = el('li', `field${good ? '' : ' no'}`), v = el('b', null, l.value), c = el('em', null, good || 'no such day'); if (!good) c.append(el('span', 'why-not', ': not stored')); li.append(el('span', null, l.key), v, c); form.append(li);
    return { row, hand, li, v, c, l, good };
  });
  if (calm) return;
  let tl = null;
  const build = () => {
    tl?.scrollTrigger?.kill(); tl?.kill(); air.replaceChildren(); gsap.set([ring, ...items.flatMap((i) => [i.v, i.c, i.li, i.hand])], { clearProps: 'all' });
    const home = air.getBoundingClientRect(), at = (e) => { const r = e.getBoundingClientRect(); return { x: r.left - home.left, y: r.top - home.top, w: r.width, h: r.height }; };
    tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom bottom', scrub: 0.4 } });
    const first = at(items[0].row); gsap.set(ring, { x: first.x - 10, y: first.y - 4, width: first.w + 20, height: first.h + 8 });
    tl.fromTo(ring, { scale: 0 }, { scale: 1, duration: 0.5, ease: 'back.out(1.6)' }, 0);
    items.forEach((it, i) => {
      const t = 0.5 + i * 1.5, r = at(it.row), s = at(it.hand), e = at(it.v), c = el('span', 'pill flying', it.l.value); c.style.cssText = `left:0;top:0;width:auto;height:auto;visibility:hidden`; air.append(c);
      const w = c.offsetWidth, h = c.offsetHeight, x0 = s.x + s.w / 2 - w / 2, y0 = s.y + s.h / 2 - h / 2;
      if (i) tl.to(ring, { x: r.x - 10, y: r.y - 4, height: r.h + 8, duration: 0.5, ease: 'power2.inOut' }, t - 0.5);
      tl.set(c, { visibility: 'visible' }, t).fromTo(c, { x: x0, y: y0, scale: 0.4 }, { x: x0, y: y0 - 8, scale: 1.12, duration: 0.3, ease: 'back.out(2)' }, t)
        .to(c, { x: e.x - 2, y: e.y + e.h / 2 - h / 2, scale: 1, duration: 0.6, ease: 'power2.inOut' }, t + 0.3).to(c, { borderRadius: 0, duration: 0.25 }, t + 0.6)
        .to(c, { opacity: 0, duration: 0.08 }, t + 0.9).fromTo(it.v, { opacity: 0 }, { opacity: 1, duration: 0.05 }, t + 0.88)
        .fromTo(it.c, { opacity: 0, x: 18 }, { opacity: 1, x: 0, duration: 0.25, ease: 'power2.out' }, t + 1).fromTo(it.li, { '--ok': 0 }, { '--ok': 1, duration: 0.2 }, t + 1);
      if (!it.good) tl.to(it.li, { keyframes: { x: [0, 16, -12, 8, -4, 0] }, duration: 0.35 }, t + 1);
    });
    tl.to(ring, { scale: 0, duration: 0.4, ease: 'power2.in' }, '>-0.1').to({}, { duration: 0.5 });
  };
  (document.fonts?.ready || Promise.resolve()).then(() => { build(); ScrollTrigger.refresh(); });
  let later = 0, was = innerWidth; window.addEventListener('resize', () => { if (innerWidth === was) return; was = innerWidth; clearTimeout(later); later = setTimeout(() => { build(); ScrollTrigger.refresh(); }, 220); });
}
