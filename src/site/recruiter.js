// ------------------------------------------------------------------
// The 30-second version: lights on, plain paper, everything a screener
// needs. Built only from site.js and projects.json, so it cannot say more
// than the rest of the page does. Linkable: …/#recruiter
// ------------------------------------------------------------------
import { LINES } from '../data/projects-eyes.js';
import { el, button, link } from './el.js';

export function initRecruiter({ site, projects, open: openProject }) {
  const BASE = import.meta.env.BASE_URL, name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  const work = site.timeline.filter((t) => t.tag === 'work'), edu = site.timeline.filter((t) => t.tag === 'education'), stack = site.skillGroups.map((g) => ({ name: g.name, skills: g.skills.slice(0, 7) })), list = LINES.map((l) => projects.find((p) => p.id === l.id));
  const dlg = el('dialog', 'plain'); dlg.setAttribute('aria-labelledby', 'rv-h'); const box = el('div', 'plain-in'); dlg.append(box);
  const h = el('h2', null, name); h.id = 'rv-h'; const x = button('x', '', () => dlg.close()); x.setAttribute('aria-label', 'Close'); box.append(x, h, el('p', 'lead', `${site.title} in Doha. ${site.status[0].toUpperCase()}${site.status.slice(1)}.`));
  const facts = [['Looking for', site.lookingFor], ['Can work in Qatar', site.workAuth], ['Languages', site.languages]].filter(([, v]) => v), dl = el('dl'); facts.forEach(([k, v]) => dl.append(el('dt', null, k), el('dd', null, v))); box.append(dl);
  const go = el('div', 'do'); if (site.whatsapp) go.append(link('btn', 'WhatsApp', `https://wa.me/${site.whatsapp.replace(/\D/g, '')}`)); go.append(link('btn ink', 'Email me', `mailto:${site.email}`)); if (site.cvUrl) { const a = link('btn', 'My CV', BASE + site.cvUrl); a.target = '_blank'; go.append(a); } site.socials.forEach((s) => go.append(link('btn', s.label, s.url)));
  const copy = button('btn', 'Copy as text', async () => { try { await navigator.clipboard.writeText(asText()); copy.textContent = 'Copied'; } catch { copy.textContent = 'Copy failed'; } setTimeout(() => { copy.textContent = 'Copy as text'; }, 1800); }); go.append(copy); box.append(go);
  const sec = (t) => { const s = el('section'); s.append(el('h3', null, t)); box.append(s); return s; }, row = (s, a, b, c) => { const d = el('div', 'row'); d.append(el('b', null, a), el('span', null, b)); if (c) d.append(el('span', null, c)); s.append(d); };
  const jobs = sec('Jobs'); work.forEach((t) => row(jobs, t.title, `${t.place.replace(' · ', ', ')}. ${t.period.replace(' — ', ' to ')}.`, t.line)); const e = sec('Degree'); edu.forEach((t) => row(e, t.title, `${t.place}. ${t.period.replace(' — ', ' to ')}.`, t.note));
  const pr = sec('Projects'), ul = el('ul'); list.forEach((p) => { const li = el('li'), b = button(null, p.short, () => { dlg.close(); openProject(p.id); }); li.append(b, el('span', null, `${p.tagline}.${p.metrics?.[0] ? ` ${p.metrics[0].v} ${p.metrics[0].k === 'at-risk caught' ? 'of at-risk horses caught' : p.metrics[0].k}.` : ''}`)); ul.append(li); }); pr.append(ul);
  const st = sec('Tools'); stack.forEach((g) => row(st, g.name, `${g.skills.join(', ')}.`)); document.body.append(dlg);

  function asText() {
    const L = [`${name}, ${site.title}`, site.location, '', ...facts.map(([k, v]) => `${k}: ${v}`), `Status: ${site.status}`, '', 'Jobs', ...work.map((t) => `- ${t.title}, ${t.place} (${t.period})`), '', 'Degree', ...edu.map((t) => `- ${t.title}, ${t.place} (${t.period}) ${t.note || ''}`), '', 'Projects', ...list.map((p) => `- ${p.short}: ${p.tagline}`), '', 'Tools', ...stack.map((g) => `- ${g.name}: ${g.skills.join(', ')}`), '', `Email: ${site.email}`, ...site.socials.map((s) => `${s.label}: ${s.url}`), `Portfolio: ${location.origin}${location.pathname}`];
    return L.join('\n');
  }
  const open = () => { if (!dlg.open) dlg.showModal(); box.scrollTop = 0; if (location.hash !== '#recruiter') history.replaceState(null, '', '#recruiter'); };
  dlg.addEventListener('close', () => { if (location.hash === '#recruiter') history.replaceState(null, '', location.pathname + location.search); });
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  document.getElementById('rv-open')?.addEventListener('click', open); addEventListener('hashchange', () => { if (location.hash === '#recruiter') open(); }); if (location.hash === '#recruiter') open();
  return { open, asText };
}
