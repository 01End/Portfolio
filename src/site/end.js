// The last screen. Anything not filled in yet in src/data/site.js (CV, WhatsApp) simply is not there.
import { el, link, button } from './el.js';

export function initEnd({ site, motion }) {
  const state = { film: false }; // true while your own eye is on screen
  const $ = (id) => document.getElementById(id), BASE = import.meta.env.BASE_URL, go = $('end-do');
  $('end-line').textContent = 'I’m open to AI engineer roles. Based in Doha, with a Qatari Iqama.';
  if (site.whatsapp) go.append(link('btn gold', 'WhatsApp me', `https://wa.me/${site.whatsapp.replace(/\D/g, '')}`));
  go.append(link(site.whatsapp ? 'btn' : 'btn gold', 'Email me', `mailto:${site.email}`)); go.firstChild.dataset.look = '';
  if (site.cvUrl) { const a = link('btn', 'My CV', BASE + site.cvUrl); a.target = '_blank'; go.append(a); }
  site.socials.forEach((s) => go.append(link('btn', s.label, s.url)));
  const mail = button('mail', site.email, async () => { try { await navigator.clipboard.writeText(site.email); mail.textContent = 'Copied'; } catch { mail.textContent = site.email; } setTimeout(() => { mail.textContent = site.email; }, 1600); }); mail.title = 'Copy the address';
  $('end-small').append(mail, link(null, 'Outstare the falcon', './lab.html'), button('mail', motion.on ? 'Motion off' : 'Motion on', motion.toggle));
  if (site.eyeVideo) film(BASE + site.eyeVideo, state);
  return state;
}

// your own eye (site.eyeVideo): the falcon's pupil opens, and it is you looking out of it
function film(src, state) {
  const sec = document.getElementById('contact'), v = el('video', 'mine'); Object.assign(v, { muted: true, playsInline: true, preload: 'none', src }); v.setAttribute('aria-hidden', 'true'); sec.prepend(v); let on = false;
  new MutationObserver(() => { const now = sec.classList.contains('here'); if (now === on) return; on = now; if (on) { v.currentTime = 0; v.play().then(() => { if (on) { v.classList.add('on'); state.film = true; } }).catch(() => {}); } else { v.classList.remove('on'); state.film = false; v.pause(); } }).observe(sec, { attributes: true, attributeFilter: ['class'] });
}
