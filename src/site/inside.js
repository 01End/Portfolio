// ------------------------------------------------------------------
// Inside a project: the page falls through the pupil (main.js does the
// falling) and the write-up opens next to the scene. Everything in it is
// from projects.json. Linkable: …/#work/<id>, and the phone's back
// button brings you out again.
// ------------------------------------------------------------------
import { LINES, byId } from '../data/projects-eyes.js';
import { el, button, link } from './el.js';

const BASE = import.meta.env.BASE_URL;

export function initInside({ projects, site, calm, root, blinkTo, dive, enter, leave, swap }) {
  const dlg = document.getElementById('in'), box = document.getElementById('in-scroll'), profile = site.socials.find((s) => s.short === 'gh')?.url;
  let at = null, busy = false, from = null;

  function build(id) {
    const l = byId[id], p = projects.find((x) => x.id === id), next = LINES[(LINES.findIndex((x) => x.id === id) + 1) % LINES.length], a = el('article');
    const h = el('h2'); h.id = 'in-h'; l.cut.forEach((s, i) => { if (i) h.append(' '); h.append(el('span', null, s)); });
    a.append(el('p', 'who', `${p.short}, ${p.org === 'Mekdam project' ? 'at Mekdam' : `at ${p.org}`}, ${p.year}`), h);
    if (p.metrics?.length) { const d = el('dl', 'nums'); p.metrics.slice(0, 3).forEach((m) => { const x = el('div'); x.append(el('dd', null, m.v), el('dt', null, m.l)); d.append(x); }); a.append(d); }
    [['The problem', p.problem], ['What I built', p.approach], ['What happened', p.results]].forEach(([t, s]) => { if (s) a.append(el('h3', null, t), el('p', null, s)); });
    if (p.images?.length) { const g = el('div', 'shots'); p.images.forEach((src) => { const i = el('img'); i.src = BASE + src; i.alt = `${p.short} screenshot`; i.loading = 'lazy'; g.append(i); }); a.append(g); }
    if (p.tech?.length) a.append(el('h3', null, 'Built with'), el('p', null, `${p.tech.join(', ')}.`));
    const go = el('div', 'do'); if (p.live) go.append(link('btn', 'See it live', p.live)); if (p.github && p.github !== profile) go.append(link('btn', 'Read the code', p.github)); go.append(button('btn gold', `Next: ${next.label.toLowerCase()}`, () => turn(next.id))); a.append(go);
    a.append(el('p', 'small', 'The moving picture is a drawing made for this page, with made-up products.'));
    box.replaceChildren(a); box.scrollTop = 0; dlg.setAttribute('aria-label', p.short);
  }
  const x = button('x', '', () => close()); x.setAttribute('aria-label', 'Back out'); dlg.append(x);
  box.addEventListener('scroll', () => { const k = Math.min(1, box.scrollTop / (box.clientHeight * 0.55)); if (root.classList.contains('tall')) { dive.up = box.scrollTop * 0.35; dive.shade = 1 - 0.86 * k; } }, { passive: true });

  function open(id, { push = true } = {}) {
    if (busy || !byId[id]) return; if (at) { if (at !== id) turn(id); return; }
    busy = true; at = id; from = document.activeElement; root.classList.add('inside'); if (push) history.pushState({ in: id }, '', `#work/${id}`);
    enter(id, () => { build(id); dlg.showModal(); dlg.classList.add('on'); box.focus?.({ preventScroll: true }); busy = false; });
  }
  function turn(id) { if (busy) return; busy = true; at = id; history.replaceState(history.state, '', `#work/${id}`); dlg.classList.remove('on'); blinkTo(() => { swap(id); build(id); dlg.classList.add('on'); busy = false; }); }
  function out() { if (!at || busy) return; busy = true; dlg.classList.remove('on'); const end = () => { if (dlg.open) dlg.close(); }; if (calm) end(); else setTimeout(end, 180); leave(() => { at = null; busy = false; root.classList.remove('inside'); from?.focus?.({ preventScroll: true }); }); }
  function close() { if (busy) return; if (history.state?.in) history.back(); else { history.replaceState(null, '', location.pathname + location.search); out(); } }
  addEventListener('popstate', () => { const m = location.hash.match(/^#work\/(.+)$/); if (m && byId[m[1]]) { if (!at) open(m[1], { push: false }); } else if (at) out(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  return { open, close, get at() { return at; } };
}
