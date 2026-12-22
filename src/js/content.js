// ------------------------------------------------------------------
// Fills the static parts of the page from src/data/site.js, so content
// edits never touch layout code: hero text, about, timeline, contact.
// ------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const realUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);
const isPlaceholder = (s) => /\[[^\]]*\]/.test(String(s || ''));
const titleCase = (s) => String(s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// "Sep 2021 — Jun 2025", "Jul — Dec 2025", "Apr 2026 — now" or "2024" → [first month, last month], counted from year 0
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function readPeriod(s, now = new Date()) {
  const parts = String(s).toLowerCase().split(/\s*[—–-]\s*/).map((p) => {
    if (/now|present/.test(p)) return { y: now.getFullYear(), m: now.getMonth() };
    const y = p.match(/\d{4}/), m = MON.findIndex((x) => p.includes(x));
    return { y: y ? Number(y[0]) : null, m: m < 0 ? null : m };
  });
  const a = parts[0], b = parts[parts.length - 1];
  if (!b?.y) return null;
  return [(a.y ?? b.y) * 12 + (a.m ?? 0), b.y * 12 + (b.m ?? 11)];
}

export function renderContent(site) {
  const base = import.meta.env.BASE_URL;
  const name = `${titleCase(site.firstName)} ${titleCase(site.lastName)}`;
  if (site.accent) document.documentElement.style.setProperty('--red', site.accent);
  const cv = (label) => { const a = el('a', 'btn'); a.href = base + site.cvUrl; a.target = '_blank'; a.rel = 'noopener'; a.append(el('span', null, label)); return a; };

  // hero
  $('role').textContent = site.title;
  $('eyebrow').textContent = site.eyebrow;
  $('hero-h1').textContent = `${name}, ${site.title}`;
  $('tagline').textContent = site.tagline;
  $('status').textContent = cap(site.status);
  if (site.cvUrl) $('hero-ctas').append(cv('Download CV'));

  // about
  (site.capabilities || []).forEach((c) => { const d = el('div', 'capx'); d.append(el('h3', null, c.title), el('p', null, c.text)); $('caps').append(d); });

  // timeline, newest first, each entry on a shared time axis
  const real = (site.timeline || []).filter((t) => ![t.title, t.place, t.period, t.note].some(isPlaceholder));
  if (real.length) {
    $('journey').hidden = false;
    const spans = real.map((t) => readPeriod(t.period)).filter(Boolean);
    const lo = Math.floor(Math.min(...spans.map((s) => s[0])) / 12) * 12, hi = Math.max(...spans.map((s) => s[1])) + 1;
    const list = $('journey-list'), years = el('li', 'axis-years'); years.setAttribute('aria-hidden', 'true');
    const track = el('div', 'axis-track');
    for (let y = lo / 12; y * 12 < hi; y++) { const s = el('span', null, String(y)); s.style.left = `${((y * 12 - lo) / (hi - lo)) * 100}%`; track.append(s); }
    years.append(track); list.append(years);
    real.forEach((t) => {
      const li = el('li', `axis-${t.tag}`), words = el('div', 'axis-text'), bar = el('div', 'axis-track'), s = readPeriod(t.period);
      words.append(el('h3', null, t.title), el('p', 'axis-place', `${t.place.replace(' · ', ', ')}, ${t.period.replace(/\s*—\s*/, ' to ')}`));
      if (t.note) words.append(el('p', 'axis-note', t.note));
      if (s) { const i = el('i'); i.style.left = `${((s[0] - lo) / (hi - lo)) * 100}%`; i.style.width = `${((s[1] + 1 - s[0]) / (hi - lo)) * 100}%`; bar.append(i); }
      li.append(words, bar); list.append(li);
    });
  }

  // contact
  if (site.email) {
    const a = el('a', null, site.email); a.href = `mailto:${site.email}`;
    const copy = el('button', 'btn small'), label = el('span', null, 'Copy'); copy.type = 'button'; copy.append(label);
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(site.email); label.textContent = 'Copied'; } catch { getSelection().selectAllChildren(a); label.textContent = 'Selected'; }
      setTimeout(() => { label.textContent = 'Copy'; }, 1600);
    });
    $('email-line').append(a, copy);
  }
  const row = $('contact-row');
  (site.socials || []).filter((s) => realUrl(s.url)).forEach((s, i) => { const a = el('a', i === 0 ? 'btn red' : 'btn'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener'; a.append(el('span', null, s.label)); row.append(a); });
  if (site.cvUrl) row.append(cv('Download CV'));
  $('foot-l').textContent = `© ${new Date().getFullYear()} ${name}, ${site.location.split('·')[0].trim()}. ${cap(site.footerNote)}.`;
}
