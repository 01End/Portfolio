// ------------------------------------------------------------------
// The quiet parts of the front page, filled from site.js and
// projects.json: the bar, the list of other projects, the jobs, contact.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { realTimeline, isNow } from '../js/road.js';
import { el } from './type.js';

const $ = (id) => document.getElementById(id);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const when = (s) => { const [a, b] = String(s).split(/\s*[—–]\s*/); return !b ? a : /now|present/i.test(b) ? `since ${a}` : `${a} to ${b}`; };
const first = (s) => String(s || '').split(' ')[0].toLowerCase();
// the three shown at work above come out of the list; the rest go by how much there is of a language model in them
const ORDER = ['tailix-photo-search', 'vehicle-impound', 'alarm-intelligence', 'fire-smoke', 'endurance-recovery', 'customer-value'];
const SHOWN = ['ask-tailix', 'tailix-search', 'tailix-extraction'];

export function renderParts({ site, projects, openSheet, nudge }) {
  const base = import.meta.env.BASE_URL, link = (href, text, cls = 'btn') => { const a = el('a', cls); a.href = href; if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; } a.append(el('span', null, text)); return a; };
  $('tagline').textContent = site.tagline; $('status').textContent = cap(site.status);
  const jobs = realTimeline(site).filter((t) => t.tag === 'work'), past = realTimeline(site).filter((t) => t.tag !== 'work');
  const at = jobs.filter(isNow).map((t) => t.place.split(' · ')[0]); $('hero-now').textContent = at.length ? `Now at ${at.join(' and ')}.` : '';

  const rest = projects.filter((p) => !SHOWN.includes(p.id)).sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));
  $('rows').append(...rest.map((p) => { const li = el('li'), b = el('button', 'row'); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog'); b.append(el('b', null, p.short || p.title), el('span', 'row-tag', p.tagline), el('span', 'row-org', `${p.org.replace(' · ', ', ')}, ${p.year}`)); b.addEventListener('click', () => openSheet(p.id)); li.append(b); return li; }));

  $('jobs').append(...jobs.map((t) => {
    const [, title, aside] = t.title.match(/^(.*?)(?:\s*\((.+)\))?$/), li = el('li', 'job'), built = projects.filter((p) => first(p.org) === first(t.place)), list = el('ul', 'job-built');
    li.append(el('h3', null, t.place.split(' · ')[0]), el('p', 'job-role', title), el('p', 'job-when', cap([aside, when(t.period)].filter(Boolean).join(', '))), el('p', 'job-line', t.line || t.note));
    built.forEach((p) => { const x = el('li'), b = el('button', 'chip', p.short || p.title); b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog'); b.addEventListener('click', () => openSheet(p.id)); x.append(b); list.append(x); }); if (built.length) li.append(list);
    return li;
  }));
  $('past').append(...past.map((t) => { const li = el('li'); li.append(el('b', null, t.title), el('span', null, `${t.place}. ${t.note || ''}`.trim()), el('span', 'past-when', when(t.period))); return li; }));
  if (site.tools) { const li = el('li'); li.append(el('b', null, 'Tools'), el('span', 'past-wide', `${site.tools}.`)); $('past').append(li); }

  $('contact-line').textContent = site.contactLine;
  const mail = el('a', 'mail', site.email); mail.href = `mailto:${site.email}`; $('email-line').append(mail);
  const copy = el('button', 'btn'), label = el('span', null, 'Copy email'); copy.type = 'button'; copy.append(label);
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(site.email); label.textContent = 'Copied'; } catch { getSelection().selectAllChildren(mail); label.textContent = 'Selected'; } setTimeout(() => { label.textContent = 'Copy email'; }, 1600); });
  $('contact-row').append(copy, ...site.socials.map((s) => link(s.url, s.label))); if (site.cvUrl) { $('contact-row').append(link(base + site.cvUrl, 'CV')); $('hero-ctas').append(link(base + site.cvUrl, 'CV')); }
  // the last message is yours: it leaves as an email
  const write = $('write'), text = $('write-t'); const fit = () => { text.style.height = 'auto'; text.style.height = `${text.scrollHeight}px`; };
  text.addEventListener('input', () => { fit(); nudge?.(); }); write.addEventListener('submit', (e) => { e.preventDefault(); location.href = `mailto:${site.email}?subject=${encodeURIComponent('Hello Ahmed')}&body=${encodeURIComponent(text.value.trim())}`; });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) write.requestSubmit(); });
  $('foot-l').textContent = `© ${new Date().getFullYear()} Ahmed Khaled, Doha. ${cap(site.footerNote)}.`;
}

// the bar gets out of the way when you go down and comes back when you go up
export function initBar({ calm, mark = true }) {
  const nav = $('nav'), links = [...nav.querySelectorAll('.links a[href^="#"]')], secs = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  const cards = [document.getElementById('more'), document.getElementById('about')].filter(Boolean); // white: the bar turns sky there
  let last = 0, away = false, here = -2, on = false;
  const update = () => {
    const y = scrollY, go = !calm && y > innerHeight * 0.6 && y > last + 2 ? true : y < last - 2 || y < innerHeight * 0.6 ? false : away; last = y;
    if (go !== away) { away = go; nav.classList.toggle('away', away); }
    const over = cards.some((s) => { const r = s.getBoundingClientRect(); return r.top < 40 && r.bottom > 40; }); if (over !== on) { on = over; nav.classList.toggle('over', on); }
    if (!mark) return;
    const i = secs.reduce((n, s, k) => (s.getBoundingClientRect().top < innerHeight * 0.4 ? k : n), -1);
    if (i !== here) { here = i; links.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))); }
  };
  gsap.ticker.add(update); nav.addEventListener('focusin', () => nav.classList.remove('away'));
}
