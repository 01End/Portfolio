// ------------------------------------------------------------------
// The small eye in the corner. Ask it something and it searches the site
// in the browser (js/knowledge.js), then hands the best passages to the
// function in api/ask.js for an answer with sources. Where there is no
// function, or it fails, it quotes the best passage; with no evidence it
// says so. It can also do things: open a project, go to a place.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { excerpt } from '../js/knowledge.js';
import { LINES } from '../data/projects-eyes.js';
import { el, button } from './el.js';

const $ = (id) => document.getElementById(id);
const ms = (v) => (v < 1 ? 'under a millisecond' : v < 1000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(1)} s`);
const wait = (t) => new Promise((r) => setTimeout(r, t));
// "show me", "open", "take me to": it should do something, not talk about it
const DO = /^\s*(?:please\s+|can you\s+|could you\s+)*(?:show|open|take|go|see|bring|scroll|jump|run|play|افتح|اعرض|خذني)\b/i;
const PLACES = [[/\blab\b|star(?:e|ing)|falcon|blink|مختبر/i, 'lab'], [/contact|e-?mail|reach|hire|تواصل/i, 'contact'], [/\bprojects\b|\ball\b|\bwall\b|مشاريع/i, 'wall']];
const ALWAYS = ['How does he stop the model from inventing prices?', 'Show me the fire project', 'Has he built search in Arabic?', 'Is he looking for a job?', 'Can he fly a helicopter?'];

export function initAsk({ index, passages, projects, endpoint, calm, hand, openProject, goTo, hint }) {
  const box = $('ask'), btn = $('ask-open'), log = $('ask-log'), chips = $('ask-chips'), form = $('ask-form'), input = $('ask-q'), iris = btn.querySelector('.i');
  const known = Object.fromEntries(passages.map((p) => [p.id, p])), short = (p) => projects.find((x) => x.id === p.project)?.short || p.title;
  const used = new Set(); let isOpen = false, ctl = null, turn = 0;

  // it watches too
  if (!calm) { let q = 0; addEventListener('pointermove', () => { if (q) return; q = requestAnimationFrame(() => { q = 0; const r = btn.getBoundingClientRect(), dx = hand.x - r.left - r.width / 2, dy = hand.y - r.top - r.height / 2, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) * 11; iris.style.transform = `translate(${(dx / d * k).toFixed(1)}px, ${(dy / d * k).toFixed(1)}px)`; }); }, { passive: true }); }

  function open(q) { if (!isOpen) { isOpen = true; box.inert = false; box.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); btn.classList.add('away'); suggest(); if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true }); } if (q) ask(q); }
  function shut() { if (!isOpen) return; isOpen = false; const back = box.contains(document.activeElement); box.classList.remove('on'); box.inert = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('away'); ctl?.abort(); turn++; if (back) btn.focus({ preventScroll: true }); }
  btn.addEventListener('click', () => open()); $('ask-shut').addEventListener('click', shut);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen && !document.querySelector('dialog[open]')) shut(); });
  document.addEventListener('pointerdown', (e) => { if (isOpen && !box.contains(e.target)) shut(); });
  function suggest() { const list = [hint(), ...ALWAYS].filter((q, i, a) => a.indexOf(q) === i && !used.has(q)).slice(0, 2); chips.replaceChildren(...list.map((q) => button(null, q, () => ask(q)))); }

  // ---------- one question ----------
  const down = () => log.scrollTo({ top: log.scrollHeight, behavior: calm ? 'auto' : 'smooth' });
  const pop = (n) => { if (!calm) gsap.from(n, { y: 14, opacity: 0, duration: 0.35, ease: 'power3.out' }); };
  function cite(id, ids) {
    const p = known[id], ok = p && ids.includes(id), b = button(`cite${ok ? '' : ' bad'}`, ok ? short(p) : id); b.title = ok ? 'Where this comes from' : 'This source was not among the ones it was given';
    if (ok) b.addEventListener('click', () => { if (p.project) { shut(); openProject(p.project); return; } const was = b.closest('.turn').querySelector('.source'); was?.remove(); if (was?.dataset.id === id) return; const s = el('p', 'source', p.text); s.dataset.id = id; b.closest('.it').after(s); down(); });
    return b;
  }
  // the same sources however the model writes them: 【a】 and [a, b] become [a][b]
  const tidy = (s) => s.replace(/[[【]\s*([a-z0-9-]+(?:\s*[,;]\s*[a-z0-9-]+)*)\s*[\]】]/g, (_, l) => l.split(/\s*[,;]\s*/).map((id) => `[${id}]`).join('')).replace(/([.!?])\s*((?:\s*\[[a-z0-9-]+\])+)/g, ' $2$1');
  function write(node, text, ids) { const out = [], re = /\[([a-z0-9-]+)\]/g; let at = 0, m; while ((m = re.exec(text))) { out.push(text.slice(at, m.index), cite(m[1], ids)); at = m.index + m[0].length; } out.push(text.slice(at)); node.replaceChildren(...out); }

  async function ask(q) {
    q = String(q || '').trim().slice(0, 300); if (!q) return;
    ctl?.abort(); const my = ++turn, mine = () => my === turn; used.add(q); input.value = '';
    const t = el('div', 'turn'), me = el('p', 'me', q), words = el('p', 'it'); me.dir = 'auto'; t.append(me); log.append(t); pop(me); chips.replaceChildren(); down();
    const how = []; // what it did, for anyone who wants to look
    const answer = (text, ids) => { write(words, text, ids); if (!words.isConnected) { t.append(words); pop(words); } down(); };
    const close = () => { if (!mine()) return; words.classList.remove('wait'); if (how.length) { const d = el('details'); d.append(el('summary', null, 'How it found this'), el('p', null, `${how.join('. ')}.`)); t.append(d); } suggest(); down(); };

    const r = index.retrieve(q), top = r.top.map((i) => passages[i]), ids = top.map((p) => p.id);
    if (DO.test(q)) { // it does it
      const said = new Set(q.toLowerCase().match(/[a-z]+/g) || []), fit = (l) => { const x = projects.find((p) => p.id === l.id); return `${l.label} ${l.line} ${x.short} ${x.title} ${x.tagline}`.toLowerCase().match(/[a-z]{4,}/g).filter((w, i, a) => said.has(w) && a.indexOf(w) === i && !/^(with|that|from|every)$/.test(w)).length; };
      const best = LINES.reduce((a, l) => (fit(l) > (a ? fit(a) : 0) ? l : a), null), place = PLACES.find(([re]) => re.test(q))?.[1];
      if (best || place) { answer(best ? `Opening ${projects.find((p) => p.id === best.id).short}.` : 'On the way.', []); close(); await wait(calm ? 0 : 600); if (!mine()) return; shut(); if (best) openProject(best.id); else if (place === 'lab') location.href = './lab.html'; else goTo(place); return; }
    }
    how.push(`Searched ${passages.length} passages in ${ms(r.ms.search)}`);
    if (!r.evidence.ok) { how.push('Found nothing that matches, so the model was not asked'); answer('This site doesn’t cover that, so I won’t guess.', []); close(); return; }
    how.push(`Best match: ${short(top[0])}`);
    const quote = (why) => { how.push(why); answer(`“${excerpt(index, q, top[0])}” [${top[0].id}]`, ids); close(); };
    if (!endpoint) { quote('No live model here, so it quotes the site'); return; }
    words.classList.add('wait'); answer('Looking…', []); const t0 = performance.now(); ctl = new AbortController();
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q, ids }), signal: ctl.signal });
      if (!res.ok || !res.body) throw Object.assign(new Error('no answer'), { status: res.status });
      const reader = res.body.getReader(), dec = new TextDecoder(); let text = '';
      for (;;) { const { done, value } = await reader.read(); if (done) break; text += dec.decode(value, { stream: true }); if (!mine()) return; if (text.trim()) { words.classList.remove('wait'); answer(tidy(text), ids); } }
      if (!text.trim()) throw new Error('empty'); text = tidy(text); answer(text, ids);
      how.push(`${res.headers.get('x-answered-by') || 'A live model'} answered in ${ms(performance.now() - t0)}`);
      const named = [...text.matchAll(/\[([a-z0-9-]+)\]/g)].map((m) => m[1]), bad = named.filter((c) => !ids.includes(c)).length; how.push(bad ? `Checked its sources: ${bad} it was not given, marked in red` : named.length ? 'Checked its sources: all real' : 'It gave no source, so take it with care'); close();
    } catch (e) { if (e.name === 'AbortError' || !mine()) return; quote(e.status === 429 ? 'The live model is busy, so this is a quote' : 'The live model did not answer, so this is a quote'); }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
  return { open, shut, get isOpen() { return isOpen; } };
}
