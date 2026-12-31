// ------------------------------------------------------------------
// Lab 3: your name in Arabic. A small transformer reads the English letters
// and writes the Arabic ones; the arcs are its real cross-attention, from
// the letter it is writing back to the letters it is looking at.
// ------------------------------------------------------------------
import { loadNames, spell } from './names-engine.js';
import { loadTokenizer, countTokens, tokenizerReady } from '../tokenizer.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const HANDS = [
  { id: 'modern', label: 'Modern', font: '"Alexandria Variable"', weight: 800, size: 1 },
  { id: 'kufi', label: 'Kufi', font: '"Reem Kufi Variable"', weight: 700, size: 1.12 },
  { id: 'ruqaa', label: 'Ruqaa', font: '"Aref Ruqaa"', weight: 700, size: 1.12 },
  { id: 'naskh', label: 'Naskh', font: '"Amiri"', weight: 700, size: 1.12 },
];
const EXAMPLES = ['Sarah', 'Omar', 'Christopher', 'Fatima', 'Yuki', 'Daniel'];
const ABD = /^abd(u|e|a|i)?l?$/; // "Abdul Rahman" is written عبد الرحمن
const AFTER_ABD = { rahman: 'رحمن', rehman: 'رحمن', raheem: 'رحيم', rahim: 'رحيم', aziz: 'عزيز', karim: 'كريم', kareem: 'كريم' };
const SMALL = { bin: 'بن', ibn: 'ابن', bint: 'بنت', abu: 'أبو', um: 'أم', umm: 'أم' };

// Names are spelled word by word. The article and a few joining words follow fixed rules.
export function spellName(net, text) {
  const words = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter(Boolean).slice(0, 5);
  const out = []; // { latin, arabic, look (per Arabic letter, weights over latin), alts, p, start }
  words.forEach((w, i) => {
    const more = i < words.length - 1;
    if (more && (w === 'al' || w === 'el')) { out.push({ latin: w, arabic: 'ال', glue: true, rule: true }); return; }
    if (more && ABD.test(w)) { out.push({ latin: w, arabic: 'عبد', rule: true }); if (/l$/.test(w)) { out.push({ latin: '', arabic: 'ال', glue: true, rule: true }); } return; }
    if (more && SMALL[w]) { out.push({ latin: w, arabic: SMALL[w], rule: true }); return; }
    if (AFTER_ABD[w] && ABD.test(words[i - 1] === 'al' || words[i - 1] === 'el' ? words[i - 2] || '' : words[i - 1] || '')) { out.push({ latin: w, arabic: AFTER_ABD[w], rule: true }); return; }
    const beams = spell(net, w);
    if (beams.length) out.push({ latin: w, arabic: beams[0].text, look: beams[0].look, p: beams[0].p, alts: beams.slice(1, 3).filter((b) => b.p > beams[0].p * 0.06).map((b) => b.text) });
  });
  return out;
}
export const joinParts = (parts) => parts.reduce((s, p, i) => s + p.arabic + (i < parts.length - 1 && !p.glue ? ' ' : ''), '');

export function initYourName({ reduced }) {
  const sec = $('your-name'), input = $('yn-in'), latin = $('yn-latin'), ar = $('yn-ar'), cv = $('yn-arcs'), g = cv.getContext('2d');
  let net = null, parts = [], chars = [], text = '', shown = 0, timer = 0, hand = HANDS[0], touched = false, grow = {}, raf = 0, visible = false, exT = 0, exI = 0;
  const base = import.meta.env.BASE_URL;

  // models load when the section comes near
  let loading = null;
  const load = () => (loading ||= (async () => {
    const [meta, buf] = await Promise.all([fetch(`${base}model/names.json`).then((r) => r.json()), fetch(`${base}model/names.dat`).then((r) => r.arrayBuffer())]);
    net = loadNames(meta, buf);
    const pc = (v) => `${Math.round(v * 100)}%`;
    $('yn-how').textContent = `A character-level transformer with ${meta.params.toLocaleString('en-US')} numbers, trained from scratch on ${meta.pairs.toLocaleString('en-US')} name pairs and running in your browser. Arabic leaves out most short vowels, so it cannot copy letter for letter: it has to know how names are written. On ${meta.eval.heldOut} names it had never seen, it wrote ${pc(meta.eval.exact)} exactly as listed and ${pc(meta.eval.withinOne)} within one letter. Many names have more than one accepted spelling. “Al”, “bin” and “Abdul” follow fixed rules. If it gets yours wrong, you are the better judge.`;
    if (!input.value) type(EXAMPLES[0]); else type(input.value);
  })().catch(() => { $('yn-tax').textContent = 'The name model could not be loaded.'; }));

  function type(name) {
    if (!net) return;
    parts = spellName(net, name);
    render(name);
  }
  // Which English letters each Arabic letter looked at, as [arabic index, latin index, weight]
  let links = [];
  function render(name) {
    const before = text;
    text = joinParts(parts);
    latin.replaceChildren(); chars = []; links = [];
    let li = 0, ai = 0;
    parts.forEach((p, i) => {
      const l0 = li;
      if (p.latin) { const w = el('span', 'yn-w'); [...p.latin].forEach((c) => { const s = el('span', 'yn-c', c); w.append(s); chars.push(s); li++; }); latin.append(w); }
      if (p.look) p.look.forEach((row, k) => row.forEach((v, j) => { if (v > 0.12) links.push([ai + k, l0 + j, v]); }));
      else if (p.latin) [...p.arabic].forEach((_, k) => links.push([ai + k, l0 + Math.min(p.latin.length - 1, k), 0.5]));
      ai += p.arabic.length + (i < parts.length - 1 && !p.glue ? 1 : 0);
    });
    let same = 0; while (same < text.length && same < before.length && text[same] === before[same]) same++;
    shown = reduced ? text.length : Math.min(shown, same);
    clearInterval(timer);
    fit(); paint();
    if (!reduced) timer = setInterval(() => { if (shown >= text.length) { clearInterval(timer); return; } shown++; paint(); }, 95);
    alts(); tax(name);
  }
  // the whole word is always laid out, so letters keep their joined shapes; unwritten ones are clear
  function paint() {
    ar.replaceChildren();
    if (!text) { grow = {}; schedule(); return; }
    const done = el('span', null, text.slice(0, shown)), rest = el('span', 'yn-rest', text.slice(shown));
    ar.append(done, rest); ar.setAttribute('aria-label', text);
    schedule();
  }
  function fit() {
    ar.style.fontFamily = hand.font; ar.style.fontWeight = hand.weight;
    ar.textContent = text || 'م';
    const box = $('yn-stage'), maxW = box.clientWidth, maxH = Math.max(120, box.clientHeight * 0.62);
    ar.style.fontSize = '100px';
    const w = ar.scrollWidth || 1; const r = document.createRange(); r.selectNodeContents(ar); const tw = Math.max(1, r.getBoundingClientRect().width || w);
    ar.style.fontSize = `${Math.min((maxW * 0.94 * 100) / tw, maxH / 1.5) * Math.min(1, hand.size)}px`;
    const n = Math.max(3, chars.length); latin.style.fontSize = `${Math.min(84, Math.max(22, (maxW * 0.9) / (n * 1.15)))}px`;
  }
  function letters() { // the horizontal middle of every Arabic letter, from the browser's own layout
    const out = [], box = $('yn-stage').getBoundingClientRect(); let k = 0;
    for (const span of ar.children) { const node = span.firstChild; if (!node) continue; for (let i = 0; i < node.length; i++) { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); const b = r.getBoundingClientRect(); out[k++] = [b.left + b.width / 2 - box.left, b.top - box.top, b.height]; } }
    return out;
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(arcs); };
  function arcs() {
    raf = 0;
    const box = $('yn-stage').getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(box.width * dpr) || cv.height !== Math.round(box.height * dpr)) { cv.width = Math.round(box.width * dpr); cv.height = Math.round(box.height * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, box.width, box.height);
    const at = letters(), top = chars.map((c) => { const b = c.getBoundingClientRect(); return [b.left + b.width / 2 - box.left, b.bottom - box.top]; });
    let busy = false;
    const seen = new Set();
    for (const [a, l, v] of links) {
      const key = a * 100 + l;
      if (a >= shown || !at[a] || !top[l]) { delete grow[key]; continue; }
      grow[key] = reduced ? 1 : Math.min(1, (grow[key] || 0) + 0.075); if (grow[key] < 1) busy = true;
      const [x0, y0] = top[l], [x1, y] = at[a], y1 = y + at[a][2] * 0.2, k = grow[key], my = (y0 + y1) / 2, len = Math.abs(x1 - x0) + Math.abs(y1 - y0);
      const now = a === shown - 1 && shown < text.length;
      g.setLineDash([len * 1.5 * k, 1e4]); g.strokeStyle = `rgba(255,255,255,${Math.min(1, 0.12 + v * (now ? 1 : 0.72))})`; g.lineWidth = 1 + v * 6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, y0 + 6); g.bezierCurveTo(x0, my, x1, my, x1, y1); g.stroke();
      if (now) seen.add(l);
    }
    g.setLineDash([]);
    chars.forEach((c, i) => c.classList.toggle('on', seen.has(i)));
    if (busy) schedule();
  }

  // ---- the other spellings it considered ----
  function alts() {
    const box = $('yn-alts'); box.replaceChildren();
    parts.forEach((p, i) => (p.alts || []).forEach((t) => {
      const b = el('button', 'yn-alt', t); b.type = 'button'; b.lang = 'ar'; b.dir = 'rtl'; b.setAttribute('aria-label', `Use the spelling ${t}`);
      b.addEventListener('click', () => { const old = parts[i].arabic, rest = p.alts.map((x) => (x === t ? old : x)); const r = spell(net, p.latin).find((x) => x.text === t); parts = parts.map((q, j) => (j === i ? { ...q, arabic: t, look: r?.look || q.look, alts: rest } : q)); shown = 0; render(); });
      box.append(b);
    }));
    if (box.childElementCount) box.prepend(el('span', null, 'It also considered'));
  }
  let lastName = '';
  function tax(name) {
    if (name) lastName = name;
    const box = $('yn-tax');
    if (!tokenizerReady() || !text) { box.textContent = ''; loadTokenizer().then(() => { if (tokenizerReady() && text) tax(); }); return; }
    const nice = lastName.trim(), a = countTokens(nice), b = countTokens(text), t = (n) => `${n} token${n === 1 ? '' : 's'}`;
    box.replaceChildren(document.createTextNode(`GPT-4o’s tokenizer charges ${t(a)} for ${nice} and ${t(b)} for `), Object.assign(el('bdi', null, text), { lang: 'ar' }), document.createTextNode(b > a ? '. Arabic usually costs more.' : b === a ? '. This time Arabic costs the same.' : '. This time Arabic is cheaper.'));
  }

  input.addEventListener('input', () => { touched = true; clearTimeout(exT); load().then(() => type(input.value)); });
  $('yn-form').addEventListener('submit', (e) => { e.preventDefault(); touched = true; input.blur(); type(input.value); });
  // until you type, it writes a few names by itself
  function example() { clearTimeout(exT); if (touched || reduced) return; exT = setTimeout(() => { if (touched) return; if (visible && net && !document.hidden) { exI = (exI + 1) % EXAMPLES.length; shown = 0; type(EXAMPLES[exI]); } example(); }, 4200); }

  HANDS.forEach((h, i) => {
    const b = el('button', 'yn-hand', h.label); b.type = 'button'; b.setAttribute('aria-pressed', String(!i));
    b.addEventListener('click', async () => { hand = h; [...$('yn-hands').children].forEach((x) => x.setAttribute('aria-pressed', String(x === b))); await document.fonts.load(`${h.weight} 100px ${h.font}`, text || 'م').catch(() => {}); fit(); paint(); });
    $('yn-hands').append(b);
  });

  // ---- a poster to keep ----
  $('yn-save').addEventListener('click', async () => {
    if (!text) return;
    await document.fonts.load(`${hand.weight} 100px ${hand.font}`, text).catch(() => {});
    const S = 1200, HH = 1500, c = document.createElement('canvas'); c.width = S; c.height = HH; const x = c.getContext('2d');
    x.fillStyle = '#ff5a1f'; x.fillRect(0, 0, S, HH);
    x.font = `${hand.weight} 400px ${hand.font}`; x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    // one word to a line, all at the size where the widest one fits
    const rows = text.split(' ').reduce((r, w) => { if (r.length && r[r.length - 1].length < 4) r[r.length - 1] += ` ${w}`; else r.push(w); return r; }, []);
    const ms = rows.map((t) => x.measureText(t)), up = Math.max(...ms.map((m) => m.actualBoundingBoxAscent)), dn = Math.max(...ms.map((m) => m.actualBoundingBoxDescent));
    const wide = Math.max(...ms.map((m) => m.actualBoundingBoxLeft + m.actualBoundingBoxRight)), step = (up + dn) * 0.94, tall = step * (rows.length - 1) + up + dn;
    const k = Math.min((S * 0.84) / wide, (HH * 0.66) / tall, 2.6);
    rows.forEach((t, i) => { const m = ms[i]; x.save(); x.translate(S / 2 - ((m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2) * k, HH * 0.42 + (-tall / 2 + up + step * i) * k); x.scale(k, k); x.fillText(t, 0, 0); x.restore(); });
    x.direction = 'ltr'; x.fillStyle = '#ffffff'; x.font = '580 64px "Google Sans Flex Variable"'; x.fillText(parts.map((p) => p.latin).filter(Boolean).join(' ').replace(/\b\w/g, (q) => q.toUpperCase()), S / 2, HH - 190);
    x.font = '500 28px "Google Sans Flex Variable"'; x.fillText(`Written by a small transformer at ${location.host || 'my portfolio'}`, S / 2, HH - 110);
    c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${(lastName || 'name').trim().replace(/\s+/g, '-')}-arabic.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
  });
  new IntersectionObserver(([e]) => { if (e.isIntersecting) { load(); example(); } }, { rootMargin: '900px 0px' }).observe(sec);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.3 }).observe(sec);
  new ResizeObserver(() => { if (text) { fit(); paint(); } }).observe($('yn-stage'));
  document.fonts?.ready.then(() => { if (text) { fit(); paint(); } });
  return { state: () => ({ text, shown, links: links.length, alts: parts.flatMap((p) => p.alts || []) }) };
}
