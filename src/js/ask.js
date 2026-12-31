// ------------------------------------------------------------------
// "Ask me" — retrieval-augmented answers with every step visible:
// tokenize → search → rank → prompt → generate → verify citations.
// Retrieval always runs in the browser. Generation runs on the optional
// answer function (api/ask.js); without it, the assistant quotes the
// best passage, and it abstains when nothing in the portfolio matches.
// ------------------------------------------------------------------
import { phone } from './drawer.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createFlight } from './flight.js';
import { buildIndex, runEval, buildPrompt, excerpt, MIN_COS } from './knowledge.js';
import { countTokens, loadTokenizer } from './tokenizer.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pct = (v) => `${Math.round(v * 100)}%`;
const fmtMs = (ms) => (ms < 0.1 ? '<0.1\u00a0ms' : ms < 1000 ? ms.toFixed(ms < 10 ? 1 : 0) + '\u00a0ms' : (ms / 1000).toFixed(2) + '\u00a0s');
const STEPS = [['tok', 'Tokenize'], ['search', 'Search'], ['rank', 'Rank'], ['prompt', 'Prompt'], ['gen', 'Answer'], ['verify', 'Verify']];

export function initAsk({ passages, evalSet, name, endpoint, reduced, calm = reduced, ignore = [] }) {
  const flight = createFlight({ calm });
  const index = buildIndex(passages, { ignore });
  const pipe = $('pipe');
  STEPS.forEach(([k, label]) => { const n = el('div', 'node'); n.dataset.k = k; n.append(el('i'), el('b', null, label), el('span', null, '')); pipe.append(n); });
  const node = (k) => pipe.querySelector(`.node[data-k="${k}"]`);
  const setNode = (k, state, text) => { const n = node(k); n.className = 'node ' + (state || ''); if (text != null) n.querySelector('span').textContent = text; };

  function renderPassages(r) {
    const box = $('passages');
    box.replaceChildren();
    const maxB = Math.max(...r.bs, 1e-9), maxC = Math.max(...r.cs, 1e-9);
    r.rh.slice(0, 4).forEach((i, rank) => {
      const d = passages[i];
      const card = el('article', 'psg');
      card.id = 'psg-' + d.id;
      const top = el('div', 'psg-top');
      top.append(el('b', null, d.title), el('span', null, `RRF ${r.rrf[i].toFixed(4)}`));
      const bars = el('div', 'bars');
      const bar = (label, v, max, cls) => {
        const tr = el('span', 'tr ' + (cls || '')); const fill = el('i'); tr.append(fill);
        bars.append(el('span', null, label), tr, el('span', 'v', v.toFixed(label === 'Words' ? 2 : 3)));
        requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = (v / max) * 100 + '%'; }));
      };
      bar('Words', r.bs[i], maxB);
      bar('Meaning', r.cs[i], maxC, 'c');
      card.append(top, bars);
      box.append(card);
      if (!calm && phone.matches) gsap.from(card, { y: 30, opacity: 0, duration: 0.6, delay: rank * 0.08, ease: 'power3.out' });
    });
  }
  // the same citations however the model writes them: 【a】 and [a, b] become [a][b], and one that follows the full stop moves in front of it
  const tidy = (s) => s
    .replace(/[[【]\s*([a-z0-9-]+(?:\s*[,;]\s*[a-z0-9-]+)*)\s*[\]】]/g, (_, l) => l.split(/\s*[,;]\s*/).map((id) => `[${id}]`).join(''))
    .replace(/([.!?])\s*((?:\s*\[[a-z0-9-]+\])+)/g, ' $2$1');
  function renderAnswer(text, ids) {
    const box = $('answer');
    box.replaceChildren();
    const re = /\[([a-z0-9-]+)\]/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      box.append(document.createTextNode(text.slice(last, m.index)));
      const id = m[1];
      const ok = ids.includes(id);
      const b = el('button', 'cite' + (ok ? '' : ' bad'), id);
      b.type = 'button';
      b.title = ok ? 'Show the source passage' : 'This citation is not one of the retrieved passages';
      const card = () => $('psg-' + id);
      b.addEventListener('click', () => { const c = card(); if (c) { if (phone.matches) c.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center', inline: 'center' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1600); } });
      b.addEventListener('pointerenter', () => card()?.classList.add('flash'));
      b.addEventListener('pointerleave', () => card()?.classList.remove('flash'));
      box.append(b);
      last = m.index + m[0].length;
    }
    box.append(document.createTextNode(text.slice(last)));
  }
  function checks(text, ids) {
    const cites = [...text.matchAll(/\[([a-z0-9-]+)\]/g)].map((m) => m[1]);
    const bad = cites.filter((c) => !ids.includes(c));
    const uncited = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 12 && !/\[[a-z0-9-]+\]/.test(s));
    const box = $('checks');
    box.replaceChildren(
      el('span', 'check ' + (cites.length ? 'ok' : 'bad'), `${cites.length} citation${cites.length === 1 ? '' : 's'}`),
      el('span', 'check ' + (bad.length ? 'bad' : 'ok'), bad.length ? `${bad.length} cite unretrieved passages` : 'Citations checked'),
      el('span', 'check ' + (uncited.length ? 'bad' : 'ok'), uncited.length ? `${uncited.length} uncited sentence${uncited.length === 1 ? '' : 's'}` : 'Every claim cited'),
    );
    return { cites, bad, uncited };
  }

  let lastPrompt = '', lastQ = '';
  function prepare(q) {
    STEPS.forEach(([k]) => setNode(k, '', ''));
    const t0 = performance.now();
    const qTok = countTokens(q);
    setNode('tok', 'on', `${qTok} tokens`);
    const r = index.retrieve(q);
    setNode('search', 'on', `${passages.length} passages, ${fmtMs(r.ms.search)}`);
    setNode('rank', 'on', r.evidence.ok ? `Top ${r.top.length}` : 'Weak evidence');
    const top = r.top.map((i) => passages[i]);
    const prompt = buildPrompt(name, q, top);
    lastPrompt = prompt; lastQ = q;
    setNode('prompt', 'on', `${countTokens(prompt)} tokens`);
    $('prompt-pre').textContent = prompt;
    $('prompt-sum').textContent = `The exact prompt, about ${countTokens(prompt)} tokens`;
    renderPassages(r);
    return { q, r, ids: top.map((p) => p.id) };
  }
  function extractive(a, note) {
    if (!a.r.evidence.ok) {
      $('answer').replaceChildren(document.createTextNode(`My portfolio doesn't cover that. No passage shares a word with the question and the closest match scores ${a.r.evidence.cs.toFixed(2)}, under the ${MIN_COS.toFixed(2)} evidence bar, so the assistant says so instead of guessing.`));
      $('checks').replaceChildren(el('span', 'check ok', 'Declined to guess'));
      setNode('gen', 'skip', 'Declined');
      setNode('verify', 'on', 'Nothing to cite');
    } else {
      const best = passages[a.r.top[0]];
      renderAnswer(`“${excerpt(index, a.q, best)}” [${best.id}]`, a.ids);
      $('checks').replaceChildren(el('span', 'check ok', 'Quoted word for word'), el('span', 'check ok', 'Source checked'));
      setNode('gen', 'on', 'Quoted');
      setNode('verify', 'on', 'Source checked');
    }
    $('ans-label').textContent = 'Answer';
    $('gen-note').textContent = note;
  }

  let ctl = null;
  async function ask(q) {
    q = (q || '').trim().slice(0, 300);
    if (!q) return;
    ctl?.abort();
    const a = prepare(q);
    $('checks').replaceChildren();
    if (!endpoint) { extractive(a, 'These are the best-matching sentences, word for word. No language model wrote them, so nothing here is invented.'); flight.play({ all: true }); return; }
    if (!a.r.evidence.ok) { extractive(a, 'Nothing in the portfolio matches, so no model call was made.'); flight.play({ all: true }); return; }
    flight.play({ all: false });
    const my = (ctl = new AbortController());
    pipe.classList.add('run');
    $('ask-go').disabled = true;
    $('answer').replaceChildren(el('span', 'wait', 'Thinking…'));
    $('ans-label').textContent = 'Answer';
    $('gen-note').textContent = '';
    setNode('gen', 'wait', 'Waiting');
    const tg = performance.now();
    let ttft = null, text = '';
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q, ids: a.ids }), signal: my.signal });
      if (!res.ok || !res.body) throw Object.assign(new Error('bad status'), { status: res.status });
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        if (ttft == null) { ttft = performance.now() - tg; setNode('gen', 'wait', `First token ${fmtMs(ttft)}`); }
        renderAnswer(tidy(text), a.ids);
      }
      if (!text.trim()) throw new Error('empty');
      const total = performance.now() - tg;
      text = tidy(text);
      renderAnswer(text, a.ids);
      setNode('gen', 'on', `${fmtMs(total)}, ${countTokens(text)} tokens`);
      const c = checks(text, a.ids);
      setNode('verify', c.bad.length ? 'skip' : 'on', `${c.cites.length} cited, ${c.bad.length} bad`);
      const via = res.headers.get('x-answered-by');
      $('gen-note').textContent = `Written${via ? ` by ${via}` : ''} from the passages ${phone.matches ? 'below. Tap a citation' : 'on the right. Hover a citation'} to see its source.`;
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.status === 429) { setNode('gen', 'skip', 'Rate limited'); $('answer').replaceChildren(el('span', 'wait', 'Too many questions right now. Try again in a minute.')); return; }
      extractive(a, 'The live model did not answer, so the best passage is quoted instead.');
    } finally {
      if (ctl === my) { $('ask-go').disabled = false; pipe.classList.remove('run'); }
    }
  }
  // on a phone the question is asked at the bottom of the screen: the answer comes up to the top, and the keyboard goes away
  const show = () => { if (!phone.matches) return; $('ask-q').blur(); document.querySelector('.answer-card').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); document.querySelector('.passages').scrollLeft = 0; };
  $('ask-form').addEventListener('submit', (e) => { e.preventDefault(); ask($('ask-q').value); show(); });
  document.querySelectorAll('[data-aq]').forEach((b) => b.addEventListener('click', () => { $('ask-q').value = b.dataset.aq; ask(b.dataset.aq); show(); }));

  // resting state: retrieval already ran for the default question
  prepare($('ask-q').value);
  if (endpoint) {
    setNode('gen', '', 'Press the arrow');
    $('answer').replaceChildren(el('span', 'wait', 'The search already ran for this question. Press the arrow to get the answer, with citations you can check.'));
  } else ask($('ask-q').value);
  // it plays when it is first seen, not while nobody is looking
  if (!calm) { flight.arm(); let asked = false; $('ask-form').addEventListener('submit', () => { asked = true; }, { capture: true }); ScrollTrigger.create({ trigger: '#ask-form', start: 'top 66%', once: true, onEnter: () => { if (!asked) flight.play({ all: true }); } }); }

  // the assistant's own test set, run on every page load
  const ev = runEval(index, evalSet);
  const box = $('evals');
  Object.entries(ev.res).forEach(([nm, r]) => { const d = el('div', nm === 'Hybrid' ? 'best' : ''); d.append(el('b', null, pct(r.h3)), el('span', null, `${nm}: right passage in the top 3 (MRR ${r.mrr.toFixed(2)})`)); box.append(d); });
  $('eval-sum').textContent = `Tested on ${ev.n} questions just now: ${pct(ev.res.Hybrid.h3)} found in the top 3`;
  ev.fails.forEach((f) => { const li = el('li', null, f.q); li.append(el('small', null, `Wanted ${f.gold.join(' or ')}, got ${f.got.join(', ')}`)); $('fails').append(li); });

  loadTokenizer().then(() => {
    if (!lastPrompt) return;
    node('tok').querySelector('span').textContent = `${countTokens(lastQ)} tokens`;
    $('prompt-sum').textContent = `The exact prompt, about ${countTokens(lastPrompt)} tokens`;
    node('prompt').querySelector('span').textContent = `${countTokens(lastPrompt)} tokens`;
  });
}
