// ------------------------------------------------------------------
// Experience: the jobs next to each other, with what was built there one
// click away, then study, training and tools as a short list. Hidden while the timeline in
// site.js still holds [placeholders].
// ------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const isPlaceholder = (s) => /\[[^\]]*\]/.test(String(s || ''));
const first = (s) => String(s || '').split(' ')[0].toLowerCase();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// "Nov 2026 — now" → "since Nov 2026", "Jul — Dec 2025" → "Jul to Dec 2025"
const when = (s) => { const [a, b] = String(s).split(/\s*[—–]\s*/); return !b ? a : /now|present/i.test(b) ? `since ${a}` : `${a} to ${b}`; };

export const realTimeline = (site) => (site.timeline || []).filter((t) => ![t.title, t.place, t.period, t.note].some(isPlaceholder));
export const isNow = (t) => /now|present/i.test(t.period);

export function initRoad({ site, projects, openSheet }) {
  const all = realTimeline(site), jobs = all.filter((t) => t.tag === 'work'), past = all.filter((t) => t.tag !== 'work');
  $('road').hidden = !all.length;
  $('road-h').textContent = jobs.length && jobs.every(isNow) ? 'Right now' : 'The road so far';

  jobs.forEach((t) => {
    const [, title, aside] = t.title.match(/^(.*?)(?:\s*\((.+)\))?$/);
    const li = el('li', 'job'), role = el('div', 'job-role'), did = el('div', 'job-did');
    const time = [aside, when(t.period)].filter(Boolean).join(', ');
    role.append(el('h3', null, title), el('p', 'job-place', `${t.place.replace(' · ', ', ')}. ${cap(time)}.`));
    if (isNow(t)) li.classList.add('now');
    if (t.line || t.note) did.append(el('p', 'job-note', t.line || t.note));
    const built = projects.filter((p) => p.org && first(p.org) === first(t.place));
    if (built.length) {
      const list = el('ul', 'job-built'); list.setAttribute('aria-label', `Projects at ${t.place.split(' · ')[0]}`);
      built.forEach((p) => {
        const item = el('li'), b = el('button', 'chip-btn', p.short || p.title); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog');
        b.addEventListener('click', () => openSheet(p.id)); item.append(b); list.append(item);
      });
      did.append(list);
    }
    li.append(role, did); $('jobs').append(li);
  });

  past.forEach((t) => {
    const li = el('li');
    li.append(el('h3', null, t.title), el('p', null, [t.place, t.note].filter(Boolean).join('. ').replace(/\.$/, '')), el('span', null, when(t.period)));
    $('past').append(li);
  });
  if (site.tools) { const li = el('li'); li.append(el('h3', null, 'Tools'), el('p', 'wide-p', `${site.tools}.`)); $('past').append(li); }
}
