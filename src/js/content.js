// ------------------------------------------------------------------
// Fills the static parts of the page from src/data/site.js, so content
// edits never touch layout code: hero text, about tiles, journey,
// contact links, footer.
// ------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const realUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);
const isPlaceholder = (s) => /\[[^\]]*\]/.test(String(s || ''));
const titleCase = (s) => String(s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export function renderContent(site) {
  const base = import.meta.env.BASE_URL;
  const name = `${titleCase(site.firstName)} ${titleCase(site.lastName)}`;
  if (site.accent) {
    document.documentElement.style.setProperty('--red', site.accent);
    document.documentElement.style.setProperty('--accent', site.accent);
  }

  // hero
  const eb = site.eyebrow.split('—');
  $('eyebrow').textContent = eb[0];
  if (eb[1]) { $('eyebrow').append(el('b', null, '—'), eb[1]); }
  $('hero-h1').textContent = `${name}, ${site.title.toLowerCase()}`;
  $('role').textContent = site.title;
  $('tagline').textContent = site.tagline;
  $('status').textContent = site.status;
  if (site.cvUrl) {
    const a = el('a', 'btn');
    a.href = base + site.cvUrl; a.target = '_blank'; a.rel = 'noopener'; a.dataset.hover = '';
    a.append(el('span', null, 'CV ↓'));
    $('hero-ctas').append(a);
  }

  // about
  $('about-loc').textContent = site.location.toLowerCase();
  $('contact-loc').textContent = site.location.toLowerCase();
  (site.capabilities || []).forEach((c, i) => {
    const d = el('div', 'capx');
    d.append(el('span', 'n', `${String(i + 1).padStart(2, '0')} / ${c.tag}`), el('h3', null, c.title), el('p', null, c.text));
    d.addEventListener('pointermove', (e) => { const r = d.getBoundingClientRect(); d.style.setProperty('--mx', e.clientX - r.left + 'px'); d.style.setProperty('--my', e.clientY - r.top + 'px'); });
    $('caps').append(d);
  });
  const core = (site.skillGroups || []).flatMap((g) => g.skills.slice(0, 2)).map((s) => s.split(':')[0]).join(' · ');
  [['model', 'AK-1'], ['stack', core], ['status', site.status], ['inference engine', 'written from scratch']].forEach(([k, v]) => {
    const s = el('span', null, `${k} `); s.append(el('b', null, v)); $('spec').append(s);
  });

  // journey: shown only once the timeline holds real entries (no [placeholders])
  const real = (site.timeline || []).filter((t) => ![t.title, t.place, t.period, t.note].some(isPlaceholder));
  if (real.length) {
    $('journey').hidden = false;
    real.forEach((t) => {
      const li = el('li');
      const mid = el('div');
      mid.append(el('h3', null, t.title), el('p', 'place', `${t.place} · ${t.tag}`));
      li.append(el('span', 'period', t.period), mid, el('p', null, t.note || ''));
      $('journey-list').append(li);
    });
  }

  // contact
  if (site.email) {
    const a = el('a', null, site.email);
    a.href = `mailto:${site.email}`; a.dataset.hover = '';
    const copy = el('button', 'copy', 'copy');
    copy.type = 'button'; copy.dataset.hover = '';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(site.email); copy.textContent = 'copied'; }
      catch { getSelection().selectAllChildren(a); copy.textContent = 'selected'; }
      setTimeout(() => { copy.textContent = 'copy'; }, 1600);
    });
    $('email-line').append(a, copy);
  }
  const row = $('contact-row');
  (site.socials || []).filter((s) => realUrl(s.url)).forEach((s, i) => {
    const a = el('a', i === 0 ? 'btn red' : 'btn');
    a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; a.dataset.hover = '';
    a.append(el('span', null, `${s.label} ↗`));
    row.append(a);
  });
  if (site.cvUrl) {
    const a = el('a', 'btn');
    a.href = base + site.cvUrl; a.target = '_blank'; a.rel = 'noopener'; a.dataset.hover = '';
    a.append(el('span', null, 'Download CV ↓'));
    row.append(a);
  }
  const askBtn = el('a', 'btn');
  askBtn.href = '#ask'; askBtn.dataset.hover = '';
  askBtn.append(el('span', null, 'Ask me first'));
  row.append(askBtn);
  $('foot-l').textContent = `© ${new Date().getFullYear()} ${name} · ${site.footerNote}`;
}
