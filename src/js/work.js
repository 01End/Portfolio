// ------------------------------------------------------------------
// The projects that don't get a chapter: a compact list. Hover shows a
// small generative cover (art.js); click opens the full write-up. On
// phones they are cards to swipe through, and the covers are on the cards.
// ------------------------------------------------------------------
import { drawArt, ARTS } from './art.js';
import { phone } from './drawer.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export function initWork({ projects, featured, openSheet, reduced }) {
  const base = import.meta.env.BASE_URL;
  const rest = projects.filter((p) => !featured.includes(p.id));
  const sec = document.getElementById('more');
  if (!rest.length) { sec.hidden = true; return; }
  document.getElementById('more-h').textContent = `${NUM[rest.length] || rest.length} more`;
  const peek = document.getElementById('peek'), cv = document.getElementById('peek-c'), img = document.getElementById('peek-img'), ctx = cv.getContext('2d');
  let kind = null, raf = 0, px = 0, py = 0, x = 0, y = 0;

  const rows = document.getElementById('rows'), covers = [];
  rest.forEach((p) => {
    const i = projects.indexOf(p), art = ARTS.includes(p.art) ? p.art : ARTS[i % ARTS.length];
    const cover = p.images?.[0] ? base + p.images[0] : null;
    const li = el('li'), b = el('button', 'row'); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog');
    const m = (p.metrics || [])[0];
    // "F1 0.29 → 0.57" reads label first; a plain count reads value first: "40+ agent specs"
    const kpi = m ? (m.v.includes('→') ? `${m.k} ${m.v}` : `${m.v} ${m.k}`) : '';
    const pic = el('span', 'row-pic'); pic.setAttribute('aria-hidden', 'true');
    if (cover) { const im = el('img'); im.loading = 'lazy'; im.alt = ''; im.src = cover; pic.append(im); } else { const c = el('canvas'); c.width = 640; c.height = 560; pic.append(c); covers.push({ c, art, li, near: false, drawn: false }); }
    b.append(pic, el('span', 'row-title', p.short || p.title), el('span', 'row-line', p.tagline), el('span', 'row-kpi', kpi), el('span', 'row-org', `${p.org ? `${p.org.replace(' · ', ', ')}, ` : ''}${p.year}`));
    b.addEventListener('click', () => { const seen = peek.classList.contains('on') ? peek.getBoundingClientRect() : null; hide(); openSheet(p.id, seen); });
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      img.hidden = !cover; cv.hidden = !!cover; if (cover) img.src = cover;
      kind = cover ? 'image' : art; if (!raf) { x = px = e.clientX; y = py = e.clientY; raf = requestAnimationFrame(loop); }
      peek.classList.add('on');
    });
    b.addEventListener('pointerleave', hide);
    li.append(b); rows.append(li);
  });
  // the covers move while their card is on the screen
  let run = 0, tick = 0;
  function paint(now) {
    run = 0; const on = covers.filter((k) => k.near); if (!on.length || !phone.matches || document.hidden) return;
    if (reduced) { on.forEach((k) => { if (!k.drawn) { k.drawn = true; drawArt(k.c.getContext('2d'), k.art, 1.4, k.c.width, k.c.height); } }); return; }
    if (tick++ % 2 === 0) on.forEach((k) => drawArt(k.c.getContext('2d'), k.art, now / 1000, k.c.width, k.c.height));
    run = requestAnimationFrame(paint);
  }
  const wake = () => { if (!run) run = requestAnimationFrame(paint); };
  const io = new IntersectionObserver((l) => { l.forEach((e) => { const k = covers.find((q) => q.li === e.target); if (k) k.near = e.isIntersecting; }); wake(); }, { rootMargin: '20% 0px' });
  covers.forEach((k) => io.observe(k.li)); phone.addEventListener('change', wake); document.addEventListener('visibilitychange', wake);
  // how far along the cards you are
  const along = el('i', 'rows-at'); along.setAttribute('aria-hidden', 'true'); rows.after(along);
  const measure = () => { const all = rows.scrollWidth, seen = rows.clientWidth || 1; along.style.setProperty('--w', String(Math.min(1, seen / Math.max(1, all)))); along.style.setProperty('--x', String(all > seen ? rows.scrollLeft / (all - seen) : 0)); };
  rows.addEventListener('scroll', measure, { passive: true }); new ResizeObserver(measure).observe(rows); measure();

  function hide() { peek.classList.remove('on'); kind = null; }
  window.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; }, { passive: true });
  function loop(now) {
    raf = 0; if (!kind) return;
    x = lerp(x, px, 0.16); y = lerp(y, py, 0.16);
    peek.style.left = `${Math.min(x + 28, innerWidth - 350)}px`; peek.style.top = `${clamp(y - 110, 80, innerHeight - 230)}px`;
    if (kind !== 'image') drawArt(ctx, kind, now / 1000, cv.width, cv.height);
    raf = requestAnimationFrame(loop);
  }
}
