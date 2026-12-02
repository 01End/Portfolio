// ------------------------------------------------------------------
// The hero name, drawn in SVG over the WebGL stage:
//   - the first name is solid,
//   - the last name is cut out of a dark veil, so the live network
//     shows through its letters (and around the cursor, a "lamp"),
//   - tokenizer brackets annotate the name with its real o200k ids.
// Scrolling dives through one letter of the last name into the network.
// Also: fitDisplay() keeps very wide Syne headings inside their column.
// ------------------------------------------------------------------
import nameTokens from '../data/name-tokens.json';

const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs, text) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  return e;
};
const meas = document.createElement('canvas').getContext('2d');
const displayFamily = () => getComputedStyle(document.documentElement).getPropertyValue('--f-display').trim();
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export function createHeroName(site, { finePointer }) {
  const W1 = site.firstName.toUpperCase();
  const W2 = site.lastName.toUpperCase();
  const heroUI = document.getElementById('hero-ui');
  const slot = document.getElementById('name-slot');
  const $ = (id) => document.getElementById(id);
  $('kh-m').textContent = W2;
  $('kh-o').textContent = W2;
  $('ah-t').textContent = W1;

  // Map each token onto the uppercase words (leading space belongs to the next word).
  const spans = [];
  let off = 0;
  for (const t of nameTokens.tokens) {
    const lead = t.text.length - t.text.trimStart().length;
    const s = off + lead, e = off + t.text.length;
    off = e;
    if (s >= e) continue;
    if (s < W1.length) spans.push({ line: 1, a: s, b: Math.min(e, W1.length), t });
    else spans.push({ line: 2, a: s - W1.length - 1, b: e - W1.length - 1, t });
  }

  const N = { ready: false, fs: 0, x: 0, b1: 0, b2: 0, cap: 0, w1: 0, w2: 0, cx: 0, cy: 0, fx: 0, fy: 0 };

  function layout() {
    const fam = displayFamily();
    const font = (fs) => `800 ${fs}px ${fam}`;
    const w = (txt, fs) => { meas.font = font(fs); return meas.measureText(txt).width - 0.01 * fs * txt.length; };
    const cs = getComputedStyle(heroUI);
    const avail = heroUI.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const widest = Math.max(w(W1, 100), w(W2, 100));
    const byW = (avail / widest) * 100 * 0.98;
    const freeH = heroUI.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - ($('eyebrow')?.offsetHeight || 0) - ($('hero-bottom')?.offsetHeight || 0) - 64 - 36;
    const fs = Math.max(44, Math.min(byW, freeH / 1.68, 240));
    document.documentElement.style.setProperty('--ns', fs + 'px');
    meas.font = font(fs);
    const cap = meas.measureText(W2).actualBoundingBoxAscent || fs * 0.7;
    const x = slot.offsetLeft, top = slot.offsetTop + 30, L = fs * 0.84;
    const b1 = top + (L + cap) / 2, b2 = top + L + (L + cap) / 2;
    const w1 = w(W1, fs), w2 = w(W2, fs);
    // dive focus: inside the stem of the middle-ish letter of the last name (the L of KHALED)
    const k = Math.max(1, Math.floor(W2.length / 2));
    meas.font = font(fs);
    const glyph = meas.measureText(W2[k]).width;
    Object.assign(N, { ready: true, fs, x, b1, b2, cap, w1, w2, cx: x + w2 / 2, cy: b2 - cap / 2, fx: x + w(W2.slice(0, k), fs) + glyph * 0.2, fy: b2 - cap * 0.5 });
    for (const id of ['kh-m', 'kh-o']) { const t = $(id); t.setAttribute('x', x); t.setAttribute('y', b2); t.setAttribute('font-size', fs); }
    const a = $('ah-t'); a.setAttribute('x', x); a.setAttribute('y', b1); a.setAttribute('font-size', fs);

    // tokenizer brackets drawn onto the name itself
    const g = $('brk');
    g.replaceChildren();
    const gap = fs * 0.02;
    let lastBelowEnd = x;
    spans.forEach((sp) => {
      const word = sp.line === 1 ? W1 : W2;
      const x0 = x + w(word.slice(0, sp.a), fs) + (sp.a ? gap : 0);
      const x1 = x + w(word.slice(0, sp.b), fs) - (sp.b < word.length ? gap : 0);
      const above = sp.line === 1;
      const y = above ? b1 - cap - 14 : b2 + 14;
      const tick = above ? 7 : -7;
      g.append(svgEl('path', { class: 'br', d: `M${x0} ${y + tick} V${y} H${x1} V${y + tick}` }));
      const label = svgEl('text', { x: x0, y: above ? y - 8 : y + 18 });
      label.append(svgEl('tspan', { class: 'br-tx' }, sp.t.text.replace(/^\s+/, '␣') + ' '), svgEl('tspan', { class: 'br-id' }, String(sp.t.id)));
      g.append(label);
      if (!above) lastBelowEnd = Math.max(lastBelowEnd, x0);
    });
    const noteX = lastBelowEnd + 86;
    const room = x + heroUI.clientWidth - noteX;
    if (room > 300) g.append(svgEl('text', { class: 'br-note', x: noteX, y: b2 + 32 }, '← how an LLM reads my name · o200k'));
    else g.append(svgEl('text', { class: 'br-note', x, y: b2 + 54 }, 'how an LLM reads my name · o200k'));
  }

  // per-frame: dive through the letter, fade the name, move the lamp
  let lampX = -999, lampY = -999, ptrX = -999, ptrY = -999;
  window.addEventListener('pointermove', (e) => { ptrX = e.clientX; ptrY = e.clientY; }, { passive: true });
  function apply(p, heroOut, zoom) {
    const d = Math.max(smooth(0, 0.3, p), zoom);
    const sc = 1 + d * d * d * 140;
    const tf = `translate(${N.fx} ${N.fy}) scale(${sc}) translate(${-N.fx} ${-N.fy})`;
    $('dive-a').setAttribute('transform', tf);
    $('dive-b').setAttribute('transform', tf);
    $('veil-r').style.opacity = String(1 - smooth(0.2, 0.32, p));
    $('name-g').style.opacity = String((1 - smooth(0.01, 0.12, p)) * (1 - smooth(0.05, 0.3, zoom)));
    $('ah-t').setAttribute('transform', `translate(0 ${-heroOut * 120})`);
    $('brk').setAttribute('transform', `translate(0 ${-heroOut * 120})`);
    $('dive-b').style.opacity = String(1 - smooth(0.01, 0.06, p));
    if (ptrX > -999) {
      lampX = lampX < -900 ? ptrX : lerp(lampX, ptrX, 0.12);
      lampY = lampY < -900 ? ptrY : lerp(lampY, ptrY, 0.12);
    }
    const lamp = $('lamp');
    lamp.setAttribute('cx', lampX);
    lamp.setAttribute('cy', lampY);
    lamp.setAttribute('r', finePointer ? String(190 * (1 - heroOut) * (1 - zoom)) : '0');
  }

  return { N, layout, apply };
}

// Syne is very wide: shrink any display heading whose longest word would not fit its column.
export function fitDisplay() {
  const fam = displayFamily();
  document.querySelectorAll('.big, .row-title, .net-head h2, .tax-num, .journey h3').forEach((h) => {
    h.style.fontSize = '';
    const cs = getComputedStyle(h);
    const fs = parseFloat(cs.fontSize);
    const avail = h.clientWidth;
    if (!avail) return;
    meas.font = `${cs.fontWeight} ${fs}px ${fam}`;
    const ls = parseFloat(cs.letterSpacing) || 0;
    const widest = Math.max(...h.textContent.trim().split(/\s+/).map((wd) => meas.measureText(wd.toUpperCase()).width + ls * wd.length));
    if (widest > avail) h.style.fontSize = (fs * avail) / widest * 0.97 + 'px';
  });
}
