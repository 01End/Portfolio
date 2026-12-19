// ------------------------------------------------------------------
// The 30-second recruiter view: everything a screener needs on one
// sheet, opened from the "open to work" pill or straight from a link
// (…/#recruiter). Built only from site.js and projects.json, so it can
// never say more than the rest of the page does. "Copy as text" puts a
// plain-text version on the clipboard for an ATS note or an email.
// ------------------------------------------------------------------
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function initRecruiter({ site, projects }) {
  const base = import.meta.env.BASE_URL;
  const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  const work = (site.timeline || []).filter((t) => t.tag === 'work');
  const edu = (site.timeline || []).filter((t) => t.tag === 'education');
  // one headline number per project that has one, exactly as projects.json states it
  const numbers = projects.filter((p) => (p.metrics || []).length).map((p) => ({ p, m: p.metrics[0] }));
  const stack = (site.skillGroups || []).slice(0, 3).map((g) => ({ name: g.name, skills: g.skills.slice(0, 6) }));
  const linkedin = (site.socials || []).find((s) => s.short === 'in');
  const github = (site.socials || []).find((s) => s.short === 'gh');

  const dlg = el('dialog', 'rv');
  dlg.setAttribute('aria-labelledby', 'rv-title');
  dlg.innerHTML = '<div class="rv-in" data-lenis-prevent></div>';
  const box = dlg.firstChild;

  const head = el('header', 'rv-head');
  const close = el('button', 'rv-x', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.dataset.hover = '';
  const h = el('h2', null, name); h.id = 'rv-title';
  head.append(el('span', 'label', '// the 30-second version'), h, el('p', 'rv-role', `${site.title} · ${site.location}`), close);
  const facts = el('dl', 'rv-facts');
  [['status', site.status], ['looking for', site.lookingFor], ['work authorisation', site.workAuth], ['languages', site.languages], ['email', site.email]]
    .filter(([, v]) => v).forEach(([k, v]) => {
      const dd = el('dd');
      if (k === 'email') { const a = el('a', null, v); a.href = `mailto:${v}`; dd.append(a); } else dd.textContent = v;
      facts.append(el('dt', null, k), dd);
    });
  head.append(facts);
  box.append(head);

  const sec = (title) => { const s = el('section', 'rv-sec'); s.append(el('h3', null, title)); box.append(s); return s; };

  const now = sec('experience · education');
  work.forEach((t) => { const d = el('div', 'rv-job'); d.append(el('b', null, t.title), el('span', null, `${t.place} · ${t.period}`)); now.append(d); });
  edu.forEach((t) => { const d = el('div', 'rv-job'); d.append(el('b', null, t.title), el('span', null, `${t.place} · ${t.period}${t.note ? ` · ${t.note}` : ''}`)); now.append(d); });

  if (numbers.length) {
    const n = sec('numbers from shipped work');
    const g = el('div', 'rv-nums');
    numbers.forEach(({ p, m }) => { const d = el('div'); d.append(el('b', null, m.v), el('span', null, m.l), el('em', null, p.short || p.title)); g.append(d); });
    n.append(g);
  }

  const pr = sec(`${projects.length} projects`);
  const ul = el('ul', 'rv-projects');
  projects.forEach((p) => {
    const li = el('li');
    const a = el('a', null, p.short || p.title); a.href = '#work'; a.dataset.hover = '';
    a.addEventListener('click', (e) => {
      dlg.close(); // the site's own #-link handler scrolls to the work list
      const row = document.querySelector(`.row[data-id="${p.id}"]`);
      if (row && !row.classList.contains('open')) setTimeout(() => row.querySelector('.row-btn')?.click(), 700);
    });
    li.append(a, el('span', null, p.tagline));
    ul.append(li);
  });
  pr.append(ul);

  const st = sec('stack');
  stack.forEach((g) => { const d = el('div', 'rv-stack'); d.append(el('b', null, g.name), el('span', null, g.skills.join(' · '))); st.append(d); });

  const foot = el('footer', 'rv-foot');
  const btn = (label, cls, href) => { const a = el(href ? 'a' : 'button', `btn small ${cls || ''}`.trim()); a.dataset.hover = ''; if (href) { a.href = href; if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; } } else a.type = 'button'; a.append(el('span', null, label)); foot.append(a); return a; };
  btn('Email me', 'red', `mailto:${site.email}`);
  if (linkedin) btn('LinkedIn ↗', '', linkedin.url);
  if (github) btn('GitHub ↗', '', github.url);
  if (site.cvUrl) btn('CV ↓', '', base + site.cvUrl);
  const copy = btn('Copy as text', '');
  box.append(foot);
  document.body.append(dlg);

  function asText() {
    const L = [`${name} — ${site.title}`, site.location, ''];
    [['Status', site.status], ['Looking for', site.lookingFor], ['Work authorisation', site.workAuth], ['Languages', site.languages]].forEach(([k, v]) => v && L.push(`${k}: ${v}`));
    L.push('', 'Experience & education'); work.forEach((t) => L.push(`- ${t.title}, ${t.place} (${t.period})`));
    edu.forEach((t) => L.push(`- ${t.title}, ${t.place} (${t.period})${t.note ? ` ${t.note}` : ''}`));
    if (numbers.length) { L.push('', 'Numbers'); numbers.forEach(({ p, m }) => L.push(`- ${p.short || p.title}: ${m.v} ${m.l}`)); }
    L.push('', 'Projects'); projects.forEach((p) => L.push(`- ${p.short || p.title}: ${p.tagline}`));
    L.push('', 'Stack'); stack.forEach((g) => L.push(`- ${g.name}: ${g.skills.join(', ')}`));
    L.push('', `Email: ${site.email}`); (site.socials || []).forEach((s) => L.push(`${s.label}: ${s.url}`));
    L.push(`Portfolio: ${location.origin}${location.pathname}`);
    return L.join('\n');
  }
  copy.addEventListener('click', async () => {
    const s = copy.querySelector('span');
    try { await navigator.clipboard.writeText(asText()); s.textContent = 'Copied ✓'; } catch { s.textContent = 'Copy failed'; }
    setTimeout(() => { s.textContent = 'Copy as text'; }, 1800);
  });

  const open = () => { if (!dlg.open) dlg.showModal(); if (location.hash !== '#recruiter') history.replaceState(null, '', '#recruiter'); };
  dlg.addEventListener('close', () => { if (location.hash === '#recruiter') history.replaceState(null, '', location.pathname + location.search); });
  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // the backdrop
  document.getElementById('rv-open')?.addEventListener('click', open);
  window.addEventListener('hashchange', () => { if (location.hash === '#recruiter') open(); });
  if (location.hash === '#recruiter') open();
  return { open, asText };
}
