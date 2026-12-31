// ------------------------------------------------------------------
// The work, told by the network's own neurons. The text scrolls as normal
// HTML; this file turns the scroll position into instructions for the
// canvas behind it (which shape, how far along, where on screen) and keeps
// each chapter's big number in step with its picture.
// ------------------------------------------------------------------
import { chapters } from '../data/chapters.js';
import { readRange, HELLO_W, WORD_W } from './shapes.js';
import { look } from './look.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const featuredIds = chapters.map((c) => c.id);

export function initStory({ projects, openSheet }) {
  const story = document.getElementById('story'), contact = document.getElementById('contact'), stage = document.getElementById('stage');
  const items = [{ node: document.getElementById('story-intro'), shape: 'word' }];

  chapters.forEach((c) => {
    const p = projects.find((q) => q.id === c.id);
    if (!p) return;
    const m = (p.metrics || []).find((x) => x.k === c.metric), range = readRange(m?.v);
    const pctUnit = m && m.v.includes('%'), places = range && !pctUnit ? 2 : 1;
    const art = el('article', 'chap'); art.id = `work-${c.id}`;
    const box = el('div', 'chap-in'), text = el('div', 'chap-text');
    const h = el('h3', null, p.short || p.title);
    const big = el('p', 'chap-big'), num = el('span', range ? 'num' : 'step');
    const steps = c.steps || [p.tagline];
    const fmt = (v) => (pctUnit ? `${(v * 100).toFixed(places).replace(/\.0$/, '')}%` : v.toFixed(places));
    // the text a screen reader gets does not count up
    if (range) { num.setAttribute('aria-hidden', 'true'); big.append(num, el('span', 'sr-only', `${fmt(range[0])} to ${fmt(range[1])}`)); }
    else big.append(num);
    const more = el('button', 'btn'); more.type = 'button'; more.append(el('span', null, 'Read the full write-up'));
    more.addEventListener('click', () => openSheet(p.id));
    text.append(el('p', 'chap-org', `${p.org.replace(' · ', ', ')}, ${p.year}`), h, el('p', 'chap-lede', c.text), big, el('p', 'chap-label', c.label), el('p', 'chap-key', c.key), more);
    box.append(text); art.append(box); story.append(art);
    let shown = '';
    items.push({ node: art, shape: c.shape, paint(u) {
      let v;
      if (range) v = fmt(range[0] + (range[1] - range[0]) * ease(0.3, 0.72, u));
      else v = steps[c.shape === 'search' ? (u < 0.42 ? 0 : u < 0.74 ? 1 : 2) : u < 0.4 ? 0 : u < 0.66 ? 1 : 2] || steps[0];
      if (v !== shown) { num.textContent = v; shown = v; }
    } });
  });
  items.forEach((it) => it.paint?.(0));

  let px = -9999, py = -9999;
  if (matchMedia('(pointer: fine)').matches) {
    window.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; }, { passive: true });
    document.addEventListener('pointerleave', () => { px = -9999; });
  }

  // where the drawing sits: right of the text on wide screens, above it on narrow ones
  const SIZE = { grid: [-4.5, 4.5, -3.8, 3.8], horse: [-4.5, 3.9, -2.8, 3.8], building: [-3.1, 3.1, -3.6, 4.6], search: [-4.2, 4.2, -3.8, 4], basket: [-3.6, 3.6, -4, 3.5] }; // left, right, bottom, top
  const frame = (shape) => {
    const W = innerWidth, H = document.documentElement.clientHeight, narrow = W < 900 && W < H * 1.3, z = SIZE[shape];
    if (narrow && z) { // on a phone: as large as fits between the bar and the first of its words
      const top = 74, end = items.find((i) => i.shape === shape).node.querySelector('.chap-text').offsetTop - 16, s = Math.min((W * 0.92) / (z[1] - z[0]), Math.max(120, end - top) / (z[3] - z[2]));
      return { x: W / 2 - ((z[0] + z[1]) / 2) * s, y: (top + end) / 2 + ((z[2] + z[3]) / 2) * s, s, dot: s * 0.128 };
    }
    const s = Math.min((W * 0.52) / 9.6, (H * 0.8) / 9.4);
    const o = { x: W * 0.7, y: H * 0.52, s, dot: s * 0.128 };
    if (shape === 'word') { // from edge to edge
      o.s = (narrow ? W * 0.9 : Math.min(W * 0.9, H * 2.1)) / WORD_W; o.dot = o.s * (narrow ? 0.17 : 0.118); o.x = W / 2; o.y = H * (narrow ? 0.37 : 0.44);
    }
    if (shape === 'hello') { // the greeting: right-aligned above "Say hello.", clear of the nav
      o.s = (narrow ? W * 0.86 : Math.min(W * 0.52, H * 0.86)) / HELLO_W; o.dot = o.s * 0.115;
      o.x = narrow ? W * 0.5 : W * 0.955 - (HELLO_W * o.s) / 2; o.y = narrow ? H * 0.29 : H * 0.34;
    }
    return o;
  };

  const state = { f: 0, a: 'grid', b: 'grid', k: 0, ua: 0, ub: 0, box: null, look: 'light', light: 0, px, py };


  // called once per frame; returns null while the network is still the network
  function read(p) {
    const vh = document.documentElement.clientHeight;
    state.px = px; state.py = py;
    const c = contact.getBoundingClientRect();
    if (c.top < vh && c.bottom > 0) {
      const u = clamp((vh - c.top) / Math.min(vh, c.height), 0, 1);
      Object.assign(state, { f: 1, a: 'hello', b: 'hello', k: 0, ua: u, box: frame('hello'), look: 'dark', light: 0 });
      if (innerWidth < 900 || vh < 480) state.box.y += Math.min(0, c.top); // on a phone the section is longer than the screen: the greeting goes up with it
      return state;
    }
    const s = story.getBoundingClientRect();
    if (p < 0.88 || s.bottom < 0) { state.light = p < 0.88 ? 0 : look() === 'light' ? 1 : 0; return null; }
    const lk = look();
    // letting go: from the last stretch of the stage until the first text is up
    const past = clamp((vh - s.top) / (vh * 0.75), 0, 1);
    state.f = p < 1 ? 0.55 * ease(0.88, 1, p) : 0.55 + 0.45 * past;
    state.light = lk === 'light' ? ease(0.915, 0.995, p) : 0;
    state.look = lk;
    let i = 0;
    items.forEach((it, j) => { if (it.node.getBoundingClientRect().top < vh * 0.85) i = j; });
    const uOf = (j) => { const r = items[j].node.getBoundingClientRect(); return clamp((vh * 0.3 - r.top) / Math.max(1, r.height - vh * 0.72), 0, 1); };
    const top = items[i].node.getBoundingClientRect().top;
    // on a phone the words sit under the drawing: they are gone before they would slide over it
    const small = innerWidth < 900 && innerWidth < vh * 1.3;
    if (small) items.forEach((it) => { it.node.querySelector('.chap-text').style.opacity = String(clamp(1 - (vh - it.node.getBoundingClientRect().bottom) / (vh * 0.12), 0, 1)); });
    const k = i ? clamp((vh * 0.85 - top) / (vh * 0.75), 0, 1) : 1;
    const from = k < 1 ? i - 1 : i;
    state.a = items[from].shape; state.ua = uOf(from);
    state.b = items[i].shape; state.ub = uOf(i); state.k = k < 1 ? k : 0;
    const A = frame(state.a), B = frame(state.b), e = k * k * (3 - 2 * k);
    state.box = k < 1 ? { x: A.x + (B.x - A.x) * e, y: A.y + (B.y - A.y) * e, s: A.s + (B.s - A.s) * e, dot: A.dot + (B.dot - A.dot) * e } : B;
    if (small && k < 1) { // between two projects a phone has the whole screen for the drawing
      const g = Math.sin(Math.PI * k) ** 1.4, H = document.documentElement.clientHeight, grow = 1 + 0.3 * g * Math.min(1, (innerWidth * 0.98) / (state.box.s * 9.6 * 1.3));
      state.box = { x: state.box.x, y: state.box.y + (H * 0.45 - state.box.y) * g, s: state.box.s * grow, dot: state.box.dot * grow };
    }
    if (small && past < 1) { const g = 1 - past * past * (3 - 2 * past), H = vh, b = state.box; state.box = { x: b.x, y: b.y + (H * 0.45 - b.y) * g, s: b.s * (1 + 0.12 * g), dot: b.dot * (1 + 0.3 * g) }; } // nor are there any yet when it arrives from the network
    items[i].paint?.(state.ub); if (from !== i) items[from].paint?.(state.ua);
    return state;
  }

  return { read, state, nodes: [story, contact] };
}
