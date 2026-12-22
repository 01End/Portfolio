// ------------------------------------------------------------------
// The projects that don't get a chapter: a compact list. Hover shows a
// small generative cover (art.js); click opens the full write-up.
// ------------------------------------------------------------------
import { drawArt, ARTS } from './art.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export function initWork({ projects, featured, openSheet }) {
  const base = import.meta.env.BASE_URL;
  const rest = projects.filter((p) => !featured.includes(p.id));
  const sec = document.getElementById('more');
  if (!rest.length) { sec.hidden = true; return; }
  document.getElementById('more-h').textContent = `${NUM[rest.length] || rest.length} more`;
  const peek = document.getElementById('peek'), cv = document.getElementById('peek-c'), img = document.getElementById('peek-img'), ctx = cv.getContext('2d');
  let kind = null, raf = 0, px = 0, py = 0, x = 0, y = 0;

  rest.forEach((p) => {
    const i = projects.indexOf(p), art = ARTS.includes(p.art) ? p.art : ARTS[i % ARTS.length];
    const cover = p.images?.[0] ? base + p.images[0] : null;
    const li = el('li'), b = el('button', 'row'); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog');
    const m = (p.metrics || [])[0];
    // "F1 0.29 → 0.57" reads label first; a plain count reads value first: "40+ agent specs"
    const kpi = m ? (m.v.includes('→') ? `${m.k} ${m.v}` : `${m.v} ${m.k}`) : '';
    b.append(el('span', 'row-title', p.short || p.title), el('span', 'row-line', p.tagline), el('span', 'row-kpi', kpi), el('span', 'row-org', `${p.org ? `${p.org.replace(' · ', ', ')}, ` : ''}${p.year}`));
    b.addEventListener('click', () => { hide(); openSheet(p.id); });
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      img.hidden = !cover; cv.hidden = !!cover; if (cover) img.src = cover;
      kind = cover ? 'image' : art; if (!raf) { x = px = e.clientX; y = py = e.clientY; raf = requestAnimationFrame(loop); }
      peek.classList.add('on');
    });
    b.addEventListener('pointerleave', hide);
    li.append(b); document.getElementById('rows').append(li);
  });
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
