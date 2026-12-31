// ------------------------------------------------------------------
// The full write-up of a project, in a sheet over the page: numbers, the
// architecture diagram, problem / approach / result, proof, stack and
// links. Built from projects.json when it opens. Linkable: …/#work/<id>
// ------------------------------------------------------------------
import { renderFlow } from './flow.js';
import { drawArt, ARTS } from './art.js';
import { drawer, phone } from './drawer.js';
import gsap from 'gsap';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function initSheet({ projects, site, lenis, reduced, calm = reduced }) {
  const base = import.meta.env.BASE_URL;
  const profile = (site.socials.find((s) => s.short === 'gh') || {}).url;
  const dlg = el('dialog', 'sheet day');
  dlg.setAttribute('aria-labelledby', 'sheet-title');
  document.body.append(dlg);
  const shut = drawer(dlg, { still: reduced });
  let flow = null, art = null, raf = 0, from = null, flying = null, spot = [innerWidth / 2, innerHeight / 2];
  window.addEventListener('pointerdown', (e) => { spot = [e.clientX, e.clientY]; }, { capture: true, passive: true });

  // The cover comes from where you pressed: out of the picture that follows the pointer over the list, or out of the
  // point itself, and lands in the write-up while that opens behind it. Both draw the same moment, so nobody sees the swap.
  function fly(source) {
    const vis = dlg.querySelector('.sheet-art'), box = dlg.querySelector('.sheet-in');
    if (calm || phone.matches || !vis || !HTMLElement.prototype.showPopover) return false;
    dlg.classList.add('flown');
    const to = vis.getBoundingClientRect(), s = source?.width > 20 ? source : { left: spot[0] - 32, top: spot[1] - 20, width: 64, height: 40 }, still = vis.querySelector('img');
    const c = still ? still.cloneNode() : el('canvas'); c.className = 'cover'; c.setAttribute('aria-hidden', 'true'); if (!still) { c.width = 720; c.height = 450; }
    c.popover = 'manual'; document.body.append(c); c.showPopover();
    const paint = () => { if (art && !still) drawArt(c.getContext('2d'), art.kind, performance.now() / 1000, c.width, c.height); };
    vis.style.visibility = 'hidden'; paint();
    const land = () => { flying = null; vis.style.visibility = ''; c.remove(); dlg.classList.remove('flown'); gsap.set([dlg, ...box.querySelectorAll('.sheet-head h2, .sheet-tag, .sheet-nums > div, .sheet-text > section, .sheet-in > section, .sheet-links, .sheet-nav')], { clearProps: 'clipPath,transform,opacity' }); };
    const tl = gsap.timeline({ onUpdate: paint, onComplete: land });
    tl.fromTo(dlg, { clipPath: 'inset(0% 0% 0% 100%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.75, ease: 'power4.inOut' }, 0)
      .fromTo(c, { left: s.left, top: s.top, width: s.width, height: s.height }, { left: to.left, top: to.top, width: to.width, height: to.height, duration: 0.95, ease: 'power3.inOut' }, 0)
      .from(box.querySelectorAll('.sheet-head h2, .sheet-tag'), { y: 70, opacity: 0, duration: 0.8, ease: 'power4.out', stagger: 0.08 }, 0.45)
      .from(box.querySelectorAll('.sheet-nums > div, .sheet-text > section, .sheet-in > section, .sheet-links, .sheet-nav'), { y: 44, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.05 }, 0.62);
    flying = () => { tl.kill(); land(); };
    return true;
  }

  function build(p, i) {
    const kind = ARTS.includes(p.art) ? p.art : ARTS[i % ARTS.length];
    const box = el('div', 'sheet-in'); box.setAttribute('data-lenis-prevent', '');
    const bar = el('div', 'sheet-bar'), close = el('button', 'btn small', 'Close'); close.type = 'button'; close.addEventListener('click', shut);
    bar.append(el('span', null, `${p.org ? `${p.org.replace(' · ', ', ')}, ` : ''}${p.year}`), close);
    const title = el('h2', null, p.short || p.title); title.id = 'sheet-title';
    const head = el('header', 'sheet-head');
    const words = el('div'); words.append(title, el('p', 'sheet-tag', p.tagline));
    const vis = el('div', 'sheet-art');
    art = null;
    if (p.images?.[0]) { const img = el('img'); img.src = base + p.images[0]; img.alt = `${p.title} screenshot`; vis.append(img); }
    else { const c = el('canvas'); c.width = 720; c.height = 450; c.setAttribute('aria-hidden', 'true'); vis.append(c); art = { c, kind }; drawArt(c.getContext('2d'), kind, 1.4, c.width, c.height); }
    head.append(words, vis);
    box.append(bar, head);
    if (p.metrics?.length) { const d = el('dl', 'sheet-nums'); p.metrics.forEach((m) => { const x = el('div'); x.append(el('dd', null, m.v), el('dt', null, m.l)); d.append(x); }); box.append(d); }
    const three = el('div', 'sheet-text');
    [['The problem', p.problem], ['What I built', p.approach], ['What happened', p.results]].forEach(([h, t]) => { if (!t) return; const s = el('section'); s.append(el('h3', null, h), el('p', null, t)); three.append(s); });
    flow = null;
    if (p.flow?.nodes?.length) { flow = renderFlow(p.flow, { reduced, tall: phone.matches }); const s = el('section', 'sheet-flow'); s.append(el('h3', null, 'How it fits together'), flow.el); box.append(three, s); flow.play(true); } else box.append(three);
    if (p.proof?.length) { const s = el('section'); const ul = el('ul', 'sheet-proof'); p.proof.forEach((x) => ul.append(el('li', null, x))); s.append(el('h3', null, 'What backs it up'), ul); box.append(s); }
    if (p.tech?.length) { const s = el('section'); s.append(el('h3', null, 'Built with'), el('p', 'sheet-tech', p.tech.join(', '))); box.append(s); }
    const links = el('div', 'sheet-links');
    const link = (href, label) => { const a = el('a', 'btn'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.append(el('span', null, label)); links.append(a); };
    if (p.live) link(p.live, 'See it live');
    if (p.github && p.github !== profile) link(p.github, 'Read the code'); // a link to the bare profile is not a project link
    if (links.childElementCount) box.append(links);
    const nav = el('nav', 'sheet-nav'); nav.setAttribute('aria-label', 'Other projects');
    [[-1, 'Previous'], [1, 'Next']].forEach(([d, label]) => { const q = projects[(i + d + projects.length) % projects.length]; const b = el('button'); b.type = 'button'; b.append(el('span', null, label), el('b', null, q.short || q.title)); b.addEventListener('click', () => open(q.id)); nav.append(b); });
    box.append(nav);
    dlg.replaceChildren(box);
    return close;
  }
  function loop(now) { raf = 0; if (!dlg.open || !art || reduced) return; drawArt(art.c.getContext('2d'), art.kind, now / 1000, art.c.width, art.c.height); raf = requestAnimationFrame(loop); }

  function open(id, source) {
    flying?.();
    const i = projects.findIndex((p) => p.id === id);
    if (i < 0) return;
    const fresh = !dlg.open;
    if (fresh) from = document.activeElement;
    const close = build(projects[i], i);
    if (fresh) { dlg.showModal(); lenis?.stop(); }
    close.focus({ preventScroll: true });
    dlg.scrollTop = 0; if (fresh) fly(source);
    history.replaceState(null, '', `#work/${id}`);
    if (!raf) raf = requestAnimationFrame(loop);
  }
  dlg.addEventListener('close', () => { flying?.(); flow?.play(false); lenis?.start(); dlg.replaceChildren(); if (location.hash.startsWith('#work/')) history.replaceState(null, '', location.pathname + location.search); from?.focus?.({ preventScroll: true }); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) shut(); });
  const read = () => { const m = location.hash.match(/^#work\/(.+)$/); if (m) open(decodeURIComponent(m[1])); };
  window.addEventListener('hashchange', read);
  return { open, read };
}
