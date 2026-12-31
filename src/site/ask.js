// ------------------------------------------------------------------
// The assistant in the bubble. Every step it takes is written down as it
// happens, with the numbers it measured, and it can do things as well as
// say them: open a write-up, take you to a part of the page.
//
// Search always runs in the browser (knowledge.js). The answer comes from
// the function in api/ask.js; where there is none, or it fails, the best
// passage is quoted instead, and with no evidence it says so.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { buildPrompt, excerpt } from '../js/knowledge.js';
import { countTokens, loadTokenizer } from '../js/tokenizer.js';
import { el } from './type.js';

const $ = (id) => document.getElementById(id);
const ms = (v) => (v < 0.1 ? 'under 0.1 ms' : v < 1000 ? `${v.toFixed(v < 10 ? 1 : 0)} ms` : `${(v / 1000).toFixed(1)} s`);
const wait = (t) => new Promise((r) => setTimeout(r, t));
// "show me", "open", "take me to": it should do something, not talk about it
const DO = /^\s*(?:please\s+|can you\s+|could you\s+)*(?:show|open|take|go|see|bring|scroll|jump|run|play|افتح|اعرض|خذني)\b/i;
const PLACES = [[/\blab\b|robot|satellite|neural|network|مختبر/i, 'lab'], [/\btests?\b|\beval/i, 'tests'], [/contact|e-?mail|reach|hire|تواصل/i, 'contact'], [/\babout\b|\bjobs?\b|experience|education|career/i, 'about'], [/basket|\bshop\b/i, 'work'], [/booklet/i, 'book']];
const ALWAYS = ['How does he stop the model from inventing prices?', 'Show me his search work', 'Does he use AI coding agents?', 'Is he looking for a job?', 'Can he fly a helicopter?', 'Take me to the tests'];

export function initAsk({ index, passages, projects, name, endpoint, bubble, calm, isPhone, openSheet, goTo, hint }) {
  const box = $('ask'), btn = $('ask-open'), log = $('ask-log'), chips = $('ask-chips'), form = $('ask-form'), input = $('ask-q'), tip = $('ask-tip');
  const byId = Object.fromEntries(passages.map((p) => [p.id, p])), short = (p) => projects.find((x) => x.id === p.project)?.short || p.title.split(' — ')[0];
  const used = new Set(); let isOpen = false, ctl = null, turn = 0;

  // ---------- the bubble opens ----------
  function open(q) {
    if (!isOpen) {
      isOpen = true; box.inert = false; btn.setAttribute('aria-expanded', 'true'); btn.classList.add('away'); suggest();
      bubble.open(() => { box.classList.add('on'); if (!isPhone()) input.focus({ preventScroll: true }); });
      if (!calm) gsap.fromTo(box.children, { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out', stagger: 0.05, delay: 0.14 });
      loadTokenizer();
    }
    if (q) ask(q);
  }
  function shut() {
    if (!isOpen) return; isOpen = false; box.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); ctl?.abort(); turn++;
    const back = box.contains(document.activeElement) || document.activeElement === document.body;
    bubble.close(() => { btn.classList.remove('away'); if (back && !isOpen) btn.focus({ preventScroll: true }); }); box.inert = true; // it cannot take the focus while it is hidden
  }
  btn.addEventListener('click', () => open()); $('ask-shut').addEventListener('click', shut);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen && !document.querySelector('dialog[open]')) shut(); });
  document.addEventListener('pointerdown', (e) => { if (isOpen && !box.contains(e.target) && !document.querySelector('dialog[open]') && !e.target.closest('[data-ask]')) shut(); });
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-ask]'); if (a) { e.preventDefault(); open(a.dataset.ask || undefined); } });
  btn.addEventListener('pointerenter', () => { tip.textContent = hint(); bubble.wag(true); }); btn.addEventListener('pointerleave', () => bubble.wag(false));

  function suggest() {
    const list = [hint(), ...ALWAYS].filter((q, i, a) => a.indexOf(q) === i && !used.has(q)).slice(0, 3);
    chips.replaceChildren(...list.map((q) => { const b = el('button', 'chip', q); b.type = 'button'; b.addEventListener('click', () => ask(q)); return b; }));
  }

  // ---------- one question ----------
  const down = () => { log.scrollTo({ top: log.scrollHeight, behavior: calm ? 'auto' : 'smooth' }); };
  const pop = (n) => { if (!calm) gsap.from(n, { y: 22, scale: 0.92, opacity: 0, transformOrigin: n.classList.contains('me') ? '100% 100%' : '0 100%', duration: 0.5, ease: 'back.out(1.7)' }); };
  function cite(id, ids) {
    const p = byId[id], ok = p && ids.includes(id), b = el('button', `cite${ok ? '' : ' bad'}`, ok ? short(p) : id); b.type = 'button'; b.title = ok ? 'Where this comes from' : 'This source was not among the ones it was given';
    if (ok) b.addEventListener('click', () => { if (p.project) { openSheet(p.project); return; } const was = b.closest('.turn').querySelector('.source'); was?.remove(); if (was?.dataset.id === id) return; const s = el('p', 'source', p.text); s.dataset.id = id; b.closest('.say').after(s); down(); });
    return b;
  }
  // the same sources however the model writes them: 【a】 and [a, b] become [a][b]
  const tidy = (s) => s.replace(/[[【]\s*([a-z0-9-]+(?:\s*[,;]\s*[a-z0-9-]+)*)\s*[\]】]/g, (_, l) => l.split(/\s*[,;]\s*/).map((id) => `[${id}]`).join('')).replace(/([.!?])\s*((?:\s*\[[a-z0-9-]+\])+)/g, ' $2$1');
  function write(node, text, ids) { const out = [], re = /\[([a-z0-9-]+)\]/g; let at = 0, m; while ((m = re.exec(text))) { out.push(text.slice(at, m.index), cite(m[1], ids)); at = m.index + m[0].length; } out.push(text.slice(at)); node.replaceChildren(...out); }

  async function ask(q) {
    q = String(q || '').trim().slice(0, 300); if (!q) return;
    ctl?.abort(); box.classList.add('talk'); const my = ++turn, mine = () => my === turn; used.add(q); input.value = '';
    const t = el('div', 'turn'), me = el('p', 'say me', q), steps = el('ol', 'steps'), words = el('p', 'say model'); me.dir = 'auto'; t.append(me, steps); log.append(t); pop(me); chips.replaceChildren();
    const step = async (what, got, cls) => { const li = el('li', cls); li.append(el('code', null, what), el('span', null, got)); steps.append(li); down(); if (!calm) { gsap.from(li, { x: -14, opacity: 0, duration: 0.3 }); await wait(150); } return li; };
    const after = (label, fn) => { const b = el('button', 'btn small'); b.type = 'button'; b.append(el('span', null, label)); b.addEventListener('click', fn); t.append(b); pop(b); down(); };
    const answer = (text, ids) => { write(words, text, ids); if (!words.isConnected) { t.append(words); pop(words); } down(); };
    const close = () => { if (mine()) { suggest(); down(); } };

    const r = index.retrieve(q), top = r.top.map((i) => passages[i]), ids = top.map((p) => p.id);
    await step('read', `${countTokens(q)} tokens`); if (!mine()) return;

    if (DO.test(q)) { // it does it
      const said = new Set(q.toLowerCase().match(/[a-z]+/g) || []), fit = (x) => `${x.short || x.title} ${x.tagline}`.toLowerCase().match(/[a-z]{4,}/g).filter((w, i, a) => said.has(w) && a.indexOf(w) === i).length;
      const best = projects.reduce((a, x) => (fit(x) > (a ? fit(a) : 0) ? x : a), null), p = best ? passages.find((x) => x.project === best.id) : r.evidence.ok && top.find((x) => x.project), place = PLACES.find(([re]) => re.test(q))?.[1];
      if (place && !(best && place === 'about')) { await step(`go_to("${place}")`, 'on its way', 'act'); if (!mine()) return; answer(place === 'lab' ? 'The lab is a page of its own. Opening it.' : 'Here you go.', []); await wait(calm ? 0 : 650); if (!mine()) return; if (isPhone() || place === 'lab') shut(); goTo(place); close(); return; }
      if (p) { await step('search', `${passages.length} passages, ${ms(r.ms.search)}`); if (!mine()) return; await step(`open_project("${p.project}")`, 'opened', 'act'); if (!mine()) return; answer(`This is ${short(p)}: ${projects.find((x) => x.id === p.project).tagline}.`, []); await wait(calm ? 0 : 700); if (!mine()) return; openSheet(p.project); close(); return; }
    }

    await step('search', `${passages.length} passages, ${ms(r.ms.search)}`); if (!mine()) return;
    if (!r.evidence.ok) { await step('evidence', 'none: model not asked', 'no'); if (!mine()) return; answer('My portfolio doesn’t cover that, so I won’t guess.', []); close(); return; }
    await step('evidence', `${top.length} passages, best: ${short(top[0])}`); if (!mine()) return;

    const quote = async (why) => { await step('answer', why); if (!mine()) return; answer(`“${excerpt(index, q, top[0])}” [${top[0].id}]`, ids); await step('check', 'quoted word for word'); if (top[0].project) after('Open the write-up', () => openSheet(top[0].project)); close(); };
    if (!endpoint) { await quote('no live model here, so it quotes'); return; }
    const line = await step('answer', `waiting, ${countTokens(buildPrompt(name, q, top))} tokens in`, 'wait'), t0 = performance.now(), told = (s) => { line.lastChild.textContent = s; }; ctl = new AbortController();
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q, ids }), signal: ctl.signal });
      if (!res.ok || !res.body) throw Object.assign(new Error('no answer'), { status: res.status });
      const reader = res.body.getReader(), dec = new TextDecoder(); let text = '', first = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; text += dec.decode(value, { stream: true }); if (!mine()) return; if (!first) { first = performance.now() - t0; told(`first word after ${ms(first)}`); } answer(tidy(text), ids); }
      if (!text.trim()) throw new Error('empty');
      text = tidy(text); answer(text, ids); line.className = ''; told(`${res.headers.get('x-answered-by') || 'live model'}, ${ms(performance.now() - t0)}`);
      const named = [...text.matchAll(/\[([a-z0-9-]+)\]/g)].map((m) => m[1]), bad = named.filter((c) => !ids.includes(c)).length, bare = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 12 && !/\[[a-z0-9-]+\]/.test(s)).length;
      await step('check', bad ? `${bad} source${bad > 1 ? 's' : ''} it was not given` : bare ? `${bare} sentence${bare > 1 ? 's' : ''} without a source` : `${named.length} source${named.length === 1 ? '' : 's'}, all real`, bad || bare ? 'no' : '');
      const p = top.find((x) => x.project && named.includes(x.id)); if (p && mine()) after(`Open ${short(p)}`, () => openSheet(p.project)); close();
    } catch (e) {
      if (e.name === 'AbortError' || !mine()) return; line.className = 'no'; told(e.status === 429 ? 'too many questions just now' : 'the live model did not answer');
      await quote('quoting the best passage instead');
    }
  }
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
  return { open, shut, get isOpen() { return isOpen; } };
}
