// ------------------------------------------------------------------
// Fills the static parts of the page from src/data/site.js, so content
// edits never touch layout code: hero text, about, contact. The timeline is
// road.js.
// ------------------------------------------------------------------
import { realTimeline, isNow } from './road.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const realUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);
const titleCase = (s) => String(s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function renderContent(site) {
  const base = import.meta.env.BASE_URL;
  const name = `${titleCase(site.firstName)} ${titleCase(site.lastName)}`;
  if (site.accent) document.documentElement.style.setProperty('--red', site.accent);
  const cv = (label) => { const a = el('a', 'btn'); a.href = base + site.cvUrl; a.target = '_blank'; a.rel = 'noopener'; a.append(el('span', null, label)); return a; };

  // hero
  $('hero-h1').textContent = name;
  $('tagline').textContent = site.tagline;
  const now = realTimeline(site).filter((t) => t.tag === 'work' && isNow(t)).map((t) => t.place.split(' · ')[0]);
  $('hero-now').textContent = now.length ? `Now at ${now.join(' and ')}.` : '';
  $('hero-now').hidden = !now.length;
  $('status').textContent = cap(site.status);
  if (site.cvUrl) $('hero-ctas').append(cv('Download CV'));

  // about
  (site.capabilities || []).forEach((c) => { const d = el('div', 'capx'); const say = el('div'); say.append(el('p', null, c.text)); if (c.tools) say.append(el('p', 'capx-tools', c.tools)); d.append(el('h3', null, c.title), say); $('caps').append(d); });

  // contact
  $('contact-line').textContent = site.contactLine || '';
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
