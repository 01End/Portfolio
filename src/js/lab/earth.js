// ------------------------------------------------------------------
// Lab 1: teach a model to read Qatar from space. Three steps on one table, and each needs the one before it.
//   Clean: five real satellite pictures, all spoiled by clouds. Move over them and the second darkest day stays.
//   Teach: the map knows nothing. It lifts the piece it understands least and asks what that is; every answer
//          trains the model again and the map changes in a wave.
//   Ask:   a language model turns a question into a search, and the taught map answers it.
// landmodel.js cleans and learns, mapquery.js reads questions and searches, earth-gl.js draws.
// ------------------------------------------------------------------
import { phone } from '../drawer.js';
import { COLS, ROWS, N, DAYS, KINDS, unpack, clean, oneDay, features, learn, nextQuestion, best, agreement } from './landmodel.js';
import { PLACES, readPlain, readQuery, runQuery, inWords, reply } from './mapquery.js';
import { createEarth, view, CELL, WIDE, BASE } from './earth-gl.js';
import { createFlat } from './earth-flat.js';
import info from '../../data/map.json';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = (t) => t * t * (3 - 2 * t);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NAMES = ['Sea', 'City', 'Desert', 'Green land'], CALLED = ['sea', 'city', 'desert', 'green land'];
const TINT = [[22, 86, 104], [206, 201, 194], [226, 201, 160], [58, 118, 62]], CHIP = [[22, 86, 104], [150, 146, 142], [226, 201, 160], [58, 118, 62]], ENOUGH = 6;
const base = `${import.meta.env.BASE_URL}map/`;
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const hash = (i) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const pct = (v) => `${Math.round(v * 100)}%`;
const ASKS = ['Where are the farms?', 'How much city lies within 2 km of the sea?', 'Where would you build a solar farm?', 'Which desert is farthest from the sea?'];

export function initEarth({ reduced, endpoint }) {
  const sec = $('earth'), stage = $('earth-stage'), over = $('earth-o'), g = over.getContext('2d'), say = $('earth-teach-say');
  let cv = $('earth-c'), gl = null, flat = false, W = 0, H = 0, dpr = 1, quality = 1, visible = false, raf = 0, last = 0, ready = false, loading = null, dirty = true;
  let step = 0, V = null, look = { x: 0, y: 0 }, slow = 0;

  // the map: measurements, what it learned, what is on the table now and where that is going
  let raw = null, truth = null, X = null, cover = null, rawX = [], answers = [], model = null, kinds = null, asking = -1, score = 0, busy = false, auto = 0, result = null, thinking = null;
  const h = new Float32Array(N), h0 = new Float32Array(N), h1 = new Float32Array(N), t0 = new Float32Array(N);
  const c = new Float32Array(N * 7), c0 = new Float32Array(N * 7), c1 = new Float32Array(N * 7); // tint red, green, blue, amount; how much photograph, how red, whether wiping reveals it
  const tint = new Uint8Array(N * 4), lookA = new Uint8Array(N * 4), mask = new Float32Array(N), maskTo = new Float32Array(N), maskA = new Uint8Array(N);
  let still = reduced, crawl = 0, ran = false, held = false; // still: straight to every result, without the movement
  let moving = 0, clock = 0, top = 0.01, wiped = 0, finishing = false, fall = 0, fallTo = 0, lift = reduced ? 1 : 0, pointer = null, ghost = 0, touched = false;

  // ---- loading ----
  const picture = async (n) => { const im = new Image(); im.src = `${base}day${n}.webp`; await im.decode(); return im; }, breath = () => new Promise((ok) => setTimeout(ok, 24)); // between two heavy parts the page can scroll
  function load() {
    return (loading ??= (async () => {
      const [cells, ...images] = await Promise.all([fetch(`${base}cells.bin`).then((r) => { if (!r.ok) throw new Error('cells'); return r.arrayBuffer(); }), ...[1, 2, 3, 4, 5].map(picture)]);
      ({ raw, truth } = await unpack(cells)); await breath();
      const k = clean(raw); await breath(); X = features(k.out); cover = k.cover; kept = k; await breath();
      try { gl = createEarth(cv, { small: innerWidth < 760 }); } catch (e) { if (import.meta.env.DEV) console.error(e); gl = null; }
      if (!gl) { const n = cv.cloneNode(true); cv.replaceWith(n); cv = n; gl = createFlat(cv, { raw, clean: k.out }); flat = true; }
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; }); cv.addEventListener('webglcontextrestored', () => { gl = createEarth(cv, { small: innerWidth < 760 }); gl.pictures(images); dirty = ready = true; kick(); });
      gl.pictures(images); ready = true; resize(); enter(1); kick();
    })().catch((e) => { if (import.meta.env.DEV) console.error(e); loading = null; $('earth-clean-say').textContent = 'The pictures did not arrive. Reload the page to try again.'; }));
  }
  let kept = null;

  // ---- moving every square from what it is to what it should be ----
  const target = (i, height, r, gr, b, amount, photo, red, wipe) => { h1[i] = height; const o = i * 7; c1[o] = r; c1[o + 1] = gr; c1[o + 2] = b; c1[o + 3] = amount; c1[o + 4] = photo; c1[o + 5] = red; c1[o + 6] = wipe; };
  function go(from = -1, speed = 0.011, time = 0.75) { // a wave that starts at one square
    h0.set(h); c0.set(c); const x = from % COLS, y = (from / COLS) | 0; let end = 0;
    for (let i = 0; i < N; i++) { t0[i] = clock + (from < 0 ? 0 : Math.hypot((i % COLS) - x, ((i / COLS) | 0) - y) * speed); if (t0[i] > end) end = t0[i]; }
    span = time; moving = end + time;
    if (still) { h.set(h1); c.set(c1); moving = 0; paint(); }
  }
  let span = 0.75;
  function paint() {
    top = 0.004;
    for (let i = 0; i < N; i++) { if (h[i] > top) top = h[i]; const o = i * 7, p = i * 4; tint[p] = c[o]; tint[p + 1] = c[o + 1]; tint[p + 2] = c[o + 2]; tint[p + 3] = c[o + 3] * 255; lookA[p] = c[o + 4] * 255; lookA[p + 1] = c[o + 5] * 255; lookA[p + 2] = c[o + 6] * 255; }
    gl.heights(h); gl.colours(tint, lookA); dirty = true;
  }
  function advance() {
    for (let i = 0; i < N; i++) {
      const q = clamp((clock - t0[i]) / span, 0, 1), k = ease(q), o = i * 7; if (q <= 0) continue;
      h[i] = mix(h0[i], h1[i], k) + Math.sin(q * Math.PI) * 0.012 * (span < 0.8 ? 1 : 0.4) * (h0[i] !== h1[i] ? 1 : 0.25); for (let j = 0; j < 7; j++) c[o + j] = mix(c0[o + j], c1[o + j], k);
    }
    if (clock >= moving) { h.set(h1); c.set(c1); moving = 0; }
    paint();
  }
  const relief = (i, n) => 0.0004 + 0.0013 * hash(i + n); // the table is never perfectly flat, so its squares can be seen

  // what it thinks is where, as land: the surer it is, the more of it stands there
  let crowd = null;
  function land() {
    const P = model.P, near = new Float32Array(N);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { let s = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= COLS || b >= ROWS) continue; n++; if (kinds[b * COLS + a] === 1) s++; } near[y * COLS + x] = s / n; }
    crowd = near;
    for (let i = 0; i < N; i++) {
      const k = kinds[i], sure = ease(clamp((P[i * 4 + k] - 0.42) / 0.5, 0, 1)), r = hash(i);
      const tall = k === 0 ? -0.017 : k === 1 ? 0.008 + near[i] ** 1.8 * (0.018 + 0.1 * r ** 3.2) : k === 2 ? relief(i, 0) + 0.003 : 0.022 + 0.018 * r;
      const t = TINT[k], a = [0.5, 0.5, 0.22, 0.5][k];
      target(i, mix(relief(i, 9), tall, sure), t[0], t[1], t[2], a * sure, 0.2 + 0.8 * sure, 0, 0);
    }
  }
  const blank = () => { for (let i = 0; i < N; i++) target(i, relief(i, 9), 200, 200, 200, 0, 0, 0, 0); };
  const around = (i, r, use) => { const x = i % COLS, y = (i / COLS) | 0; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (x + dx >= 0 && x + dx < COLS && y + dy >= 0 && y + dy < ROWS) use(i + dy * COLS + dx, Math.max(Math.abs(dx), Math.abs(dy))); };
  function raise(i) { around(i, 1, (j) => { const o = j * 7; h1[j] = 0.15; c1[o + 3] = 0; c1[o + 4] = 1; c1[o + 5] = 0; }); }

  // ---- step 1: clean ----
  const days = $('earth-days'), chips = [];
  for (let i = 0; i < DAYS; i++) { const li = el('li'), b = el('b'), s = el('span'); li.append(b, s); days.append(li); chips.push([li, b, s]); }
  const LN = Math.log1p(20000 / 300), shade = (v) => { const a = 300 * Math.expm1((v / 255) * LN); return Math.round(255 * clamp(Math.log1p(a / 900) / Math.log1p(0.62 / 0.09), 0, 1)); }; // the same curve as the pictures
  const at = (d, i) => [0, 1, 2].map((b) => shade(raw[(d * 6 + b) * N + i]));
  function lineUp(i) {
    const o = [0, 1, 2, 3, 4].map((d) => [d, at(d, i)]).sort((a, b) => a[1][0] + a[1][1] + a[1][2] - b[1][0] - b[1][1] - b[1][2]);
    o.forEach(([d, rgb], n) => { const [li, b, s] = chips[n]; b.style.background = `rgb(${rgb})`; s.textContent = day(info.days[d]); li.classList.toggle('keep', n === 1); });
    return o[1][0];
  }
  let trail = null;
  function wipe(u, v, r = 9) {
    if (step !== 1 || finishing) return;
    if (trail) { const far = Math.hypot((u - trail[0]) * COLS, (v - trail[1]) * ROWS), n = far < 60 ? Math.floor(far / (r * 0.4)) : 0, [a, b] = trail; for (let k = 1; k < n; k++) brush(mix(a, u, k / n), mix(b, v, k / n), r); }
    trail = [u, v]; brush(u, v, r);
    wiped = 0; for (let i = 0; i < N; i++) wiped += maskTo[i] > 0.5 ? 1 / N : 0;
    if (touched) $('earth-clean-say').textContent = `${pct(wiped)} clean`;
    if (wiped > 0.42) finish();
  }
  function brush(u, v, r) {
    const x = u * COLS, y = v * ROWS;
    for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(ROWS, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(COLS, x + r); i++) { const k = clamp(1.35 * (1 - Math.hypot(i + 0.5 - x, j + 0.5 - y) / r), 0, 1), n = j * COLS + i; if (k > maskTo[n]) maskTo[n] = k; }
  }
  let nextStep = 2;
  function finish(then = 2) { // the pictures come down one by one, and their clouds evaporate on the way
    if (finishing || step !== 1) return;
    finishing = true; nextStep = then; fallTo = 1; pointer = null; $('earth-clean').disabled = true; $('earth-clean-say').textContent = '100% clean'; kick();
    if (still) { maskTo.fill(1); mask.fill(1); fall = fallTo = 1; settle(); }
  }
  function settle() { // the pictures have come down; what is left on the table is the clean one
    if (step === 1) enter(nextStep);
  }

  // ---- step 2: teach ----
  const buttons = NAMES.map((n, k) => { const b = el('button', 'btn'); b.type = 'button'; b.append(el('i'), el('span', null, n)); b.firstChild.style.background = `rgb(${CHIP[k]})`; b.addEventListener('click', () => { stopAuto(); answer(k); }); $('earth-kinds').append(b); return b; });
  function ask(i) { // hold up a piece of the map
    asking = i; const im = $('earth-close'); im.src = `${base}close/${i}.webp`; im.alt = 'A close-up of the raised piece of the map, two kilometres wide';
    raise(i); buttons.forEach((b) => { b.disabled = false; });
  }
  function answer(k) {
    if (step !== 2 || asking < 0 || busy) return;
    const was = asking, before = kinds, old = score, wrong = truth[was] !== k;
    answers.push({ at: was, kind: k }); study(); land();
    const next = nextQuestion(X, info.pool, answers, model), n = answers.length;
    let moved = 0; if (before) for (let i = 0; i < N; i++) if (before[i] !== kinds[i]) moved++;
    const met = [...new Set(answers.map((a) => a.kind))], gain = Math.round(score * 100) - Math.round(old * 100);
    say.textContent = wrong ? `ESA calls that ${CALLED[truth[was]]}. It believes you anyway, and the score will tell.`
      : n === 1 ? `Now it thinks all of Qatar is ${CALLED[k]}. It has only heard one word.`
        : met.length === 1 ? `Still the only word it knows is ${CALLED[k]}.`
          : met.length === 2 && n < 4 ? `Two words now, so everything has to be ${CALLED[met[0]]} or ${CALLED[met[1]]}.`
            : gain > 0 ? `That one answer changed its mind about ${moved.toLocaleString('en-US')} squares, ${gain} ${gain === 1 ? 'point' : 'points'} better.`
              : gain < 0 ? `That confused it a little. ${moved.toLocaleString('en-US')} squares changed sides. Keep going.` : `${moved.toLocaleString('en-US')} squares changed sides. What about this one?`;
    if (next >= 0) ask(next); go(was); tell(); kick();
  }
  function study() { model = learn(X, answers); kinds = best(model.P); score = agreement(kinds, truth); compare(); }
  // the same answers, on the pictures as they came: what step 1 was worth
  let compareT = 0, dirtyScore = 0;
  function compare() {
    clearTimeout(compareT); dirtyScore = 0; if (answers.length < 3) return;
    const mine = answers.slice(); let d = 0, sum = 0;
    const one = () => { rawX[d] ??= features(oneDay(raw, d)); sum += agreement(best(learn(rawX[d], mine).P), truth); if (++d < DAYS) compareT = setTimeout(one, 60); else { dirtyScore = sum / DAYS; tell(); } };
    compareT = setTimeout(one, 900);
  }
  function tell() {
    const n = answers.length; $('earth-score').textContent = n ? pct(score) : '0%';
    $('earth-score-say').textContent = n ? `the same as ${phone.matches ? 'ESA’s' : 'the European Space Agency’s'} own map, after ${n} ${n === 1 ? 'answer' : 'answers'}.${dirtyScore ? ` Without cleaning, the same answers get ${pct(dirtyScore)}.` : ''}` : 'It has no idea yet.';
    $('earth-next').hidden = n < ENOUGH; $('earth-forget').hidden = !n; $('earth-auto').querySelector('span').textContent = auto ? 'Stop' : 'Answer for me';
  }
  function first() { say.textContent = phone.matches ? 'To a model this map is only numbers. Tell it what is in the white square.' : 'The picture is clean, but to a model it is only numbers. It holds up the piece it knows least about. What is in the square?'; ask(nextQuestion(X, info.pool, answers, model)); }
  function stopAuto() { clearTimeout(auto); auto = 0; }
  function autoplay(until, pause) { // someone else does the answering: the space agency's own map
    if (answers.length >= until || step !== 2) { stopAuto(); tell(); return; }
    auto = setTimeout(() => { buttons.forEach((b, k) => b.classList.toggle('pick', k === truth[asking])); auto = setTimeout(() => { buttons.forEach((b) => b.classList.remove('pick')); if (step !== 2) return stopAuto(); answer(truth[asking]); autoplay(until, pause); tell(); }, pause * 0.45); }, pause * 0.55);
  }

  // ---- step 3: ask ----
  function show(q, who) {
    if (q.no) { result = null; land(); go(); $('earth-answer').replaceChildren(el('p', 'earth-read', q.no)); kick(); return; }
    const r = runQuery(q, kinds, info.cellKm), e = runQuery(q, truth, info.cellKm), a = reply(q, r), ea = reply(q, e); result = { q, r };
    land();
    for (let i = 0; i < N; i++) { const o = i * 7; if (r.hit[i]) { h1[i] = 0.035 + 0.05 * hash(i) + (q.from ? 0.05 : 0); c1[o + 5] = 1; } else { h1[i] = kinds[i] === 0 ? -0.012 : relief(i, 9) + Math.max(0, h1[i]) * 0.16; c1[o + 3] *= 0.3; c1[o + 4] *= kinds[i] === 0 ? 0.3 : 0.16; } }
    go(r.spot >= 0 ? r.spot : -1, 0.012, 0.7);
    const box = $('earth-answer'); box.replaceChildren(el('b', null, a.big), el('p', null, [a.rest, q.because].filter(Boolean).join(' ')), el('p', 'earth-read', `${who} read it as: ${inWords(q)}.${r.count || e.count ? ` ESA’s own map says ${ea.big.toLowerCase()}.` : ''}`));
    kick();
  }
  async function question(text) {
    text = text.trim().slice(0, 160); if (!text || step !== 3) return;
    $('earth-in').value = text; thinking?.abort(); const my = (thinking = new AbortController()), stop = setTimeout(() => my.abort('late'), 7000);
    let q = null, who = 'A language model';
    if (endpoint) {
      $('earth-answer').replaceChildren(el('p', 'earth-read', 'Reading your question…'));
      try { const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: text, map: true }), signal: my.signal }); if (res.ok) q = readQuery(await res.text()); } catch { /* the small reader takes over */ }
    }
    clearTimeout(stop); if (thinking !== my || step !== 3) return;
    if (!q) { q = readPlain(text); who = 'A small reader in your browser'; }
    if (!q) { $('earth-answer').replaceChildren(el('p', 'earth-read', 'The language model is not reachable, and the small reader in your browser only knows sea, city, desert, green land, distances and a few places around Doha.')); return; }
    show(q, who);
  }
  $('earth-form').addEventListener('submit', (e) => { e.preventDefault(); question($('earth-in').value || $('earth-in').placeholder); });
  for (const t of ASKS) { const b = el('button', null, t); b.type = 'button'; b.addEventListener('click', () => question(t)); $('earth-chips').append(b); }

  // ---- moving between the steps ----
  const stepBtns = [...$('earth-steps').querySelectorAll('button')], panels = [...sec.querySelectorAll('.earth-step')];
  function enter(n) {
    stopAuto(); step = n; result = null; asking = -1;
    stepBtns.forEach((b) => { const k = +b.dataset.step; b.toggleAttribute('aria-current', k === n); if (k === n) b.setAttribute('aria-current', 'step'); });
    panels.forEach((p) => { p.hidden = +p.dataset.step !== n; });
    if (n === 1) {
      finishing = false; wiped = 0; mask.fill(0); maskTo.fill(0); maskA.fill(0); gl.mask(maskA); fall = fallTo = 0; if (!still) lift = 0; ghost = 0; touched = false;
      for (let i = 0; i < N; i++) target(i, relief(i, 9), 200, 200, 200, 0, 0, 0, 1); go(-1, 0, 0.4); $('earth-clean').disabled = false; $('earth-clean-say').textContent = ''; lineUp((30 * COLS) + 96);
    } else {
      fall = fallTo = 1; mask.fill(1); maskTo.fill(1);
      if (n === 2) {
        // the clean picture stays for a moment, then everything it does not understand turns to plaster
        for (let i = 0; i < N; i++) if (c[i * 7 + 6] > 0.5) { c[i * 7 + 4] = 1; c[i * 7 + 6] = 0; }
        if (model) land(); else blank();
        if (answers.length) { ask(nextQuestion(X, info.pool, answers, model)); say.textContent = 'What is in this one?'; } else first();
        go(asking >= 0 ? asking : 0, 0.013, 0.9);
      } else {
        if (answers.length < ENOUGH) { for (let k = answers.length; k < 8; k++) { const i = nextQuestion(X, info.pool, answers, model); answers.push({ at: i, kind: truth[i] }); model = learn(X, answers); } study(); $('earth-answer').replaceChildren(el('p', 'earth-read', 'You skipped the lesson, so ESA’s map gave it eight answers for you.')); } else $('earth-answer').replaceChildren();
        for (let i = 0; i < N; i++) c[i * 7 + 6] = 0;
        land(); go(36 * COLS + 101, 0.012, 0.8);
      }
      tell();
    }
    dirty = true; kick();
  }
  // on a phone the steps, the map and what you do with it are exactly one screen: using any of it puts it in place
  const steps = $('earth-steps');
  const inPlace = () => { if (!phone.matches) return; const y = stage.getBoundingClientRect().top - parseFloat(getComputedStyle(steps).top) - steps.offsetHeight; if (Math.abs(y) > 6 && Math.abs(y) < innerHeight) window.scrollBy({ top: y, behavior: still ? 'auto' : 'smooth' }); };
  steps.addEventListener('click', inPlace); document.querySelector('.earth-panel').addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest('details')) inPlace(); });
  stepBtns.forEach((b) => b.addEventListener('click', () => { const n = +b.dataset.step; if (!ready || n === step) return; if (step === 1 && !finishing) finish(n); else if (step !== 1) enter(n); }));
  $('earth-clean').addEventListener('click', () => { touched = true; finish(); });
  $('earth-next').addEventListener('click', () => enter(3));
  $('earth-auto').addEventListener('click', () => { if (auto) { stopAuto(); buttons.forEach((b) => b.classList.remove('pick')); } else if (step === 2) autoplay(Math.max(8, answers.length + 4), still ? 700 : 2100); tell(); });
  $('earth-forget').addEventListener('click', () => { stopAuto(); answers = []; model = kinds = null; score = dirtyScore = 0; clearTimeout(compareT); blank(); first(); go(asking); tell(); kick(); });

  // ---- the pointer ----
  const LEVEL = [0.2, 0.42, 0.64, 0.86, 1.08], hang = (i) => { const k = ease(clamp(fall * 1.9 - (i * 0.9) / 4, 0, 1)); return [mix(LEVEL[i] + (1 - lift) * (0.25 + i * 0.12), 0.012 + i * 0.002, k), (1 - ease(clamp((k - 0.62) / 0.38, 0, 1))) * clamp(lift * 2.2 - i * 0.24, 0, 1), 0.06, ease(clamp(fall * 2.5 - i * 0.36, 0, 1))]; };
  const inside = (p) => p && Math.abs(p[0]) <= WIDE / 2 && Math.abs(p[1]) <= 0.5;
  function under(px, py) { // what the pointer is over: the top picture first, then those below it
    if (!V) return null;
    if (step === 1 && !finishing) for (let i = 4; i >= 0; i--) { const s = hang(i), p = V.from(px, py, s[0]); if (s[1] > 0.3 && inside(p)) return p; }
    const p = V.from(px, py, 0.004); return inside(p) ? p : null;
  }
  const cellAt = (p) => clamp(Math.floor((p[1] + 0.5) / CELL), 0, ROWS - 1) * COLS + clamp(Math.floor((p[0] + WIDE / 2) / CELL), 0, COLS - 1);
  function move(e) {
    const r = stage.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    if (e.pointerType === 'mouse') { look.x = px - 0.5; look.y = py - 0.5; }
    pointer = ready ? under(px, py) : null; dirty = true;
    if (!pointer) trail = null; else if (step === 1 && !finishing) { if (!touched) { touched = true; trail = null; } lineUp(cellAt(pointer)); wipe(pointer[0] / WIDE + 0.5, pointer[1] + 0.5, e.pointerType === 'mouse' ? 9 : 13); }
    kick();
  }
  stage.addEventListener('pointermove', move); stage.addEventListener('pointerleave', () => { pointer = trail = null; dirty = true; kick(); });
  stage.addEventListener('pointerdown', (e) => { move(e); if (pointer && step === 1) wipe(pointer[0] / WIDE + 0.5, pointer[1] + 0.5, 20); });
  stage.addEventListener('click', (e) => { // any place can be the next question: the close-up nearest to it is held up
    if (step !== 2 || !ready) return; const r = stage.getBoundingClientRect(), p = under((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); if (!p) return;
    const at0 = cellAt(p), used = new Set(answers.map((a) => a.at)), d = (i) => Math.hypot((i % COLS) - (at0 % COLS), ((i / COLS) | 0) - ((at0 / COLS) | 0));
    const n = info.pool.filter((i) => !used.has(i) && i !== asking).sort((a, b) => d(a) - d(b))[0]; if (n === undefined || d(n) > 14) return;
    stopAuto(); if (model) land(); else blank(); ask(n); go(n, 0.004, 0.45); say.textContent = 'You picked this one. What is in the square?'; tell(); kick();
  });

  // ---- drawing ----
  let fx = null;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return;
    dpr = Math.min(devicePixelRatio || 1, W < 760 ? 2 : 1.75); const q = dpr * quality;
    cv.width = Math.round(W * q); cv.height = Math.round(H * q); over.width = Math.round(W * dpr); over.height = Math.round(H * dpr);
    const s = getComputedStyle(sec); fx = { ink: s.getPropertyValue('--ink').trim(), soft: s.getPropertyValue('--ink-2').trim(), red: s.getPropertyValue('--red').trim(), font: s.getPropertyValue('--f-body').trim() || 'sans-serif', paper: s.getPropertyValue('--bg').trim() };
    dirty = true;
  }
  const cam = { yaw: -0.5, pitch: 0.5, k: 0, lx: 0, ly: 0 };
  function aim(dt) {
    const f = 1 - clamp((hang(4)[0] - 0.02) / 1.06, 0, 1), wide = W >= 1000, k = 1 - Math.exp(-dt * 3); cam.lx += (look.x - cam.lx) * k; cam.ly += (look.y - cam.ly) * k;
    const settled = Math.abs(look.x - cam.lx) + Math.abs(look.y - cam.ly) < 0.001; if (!settled) dirty = true;
    const edge = (Math.max(18, Math.min(60, W * 0.04)) + 420) / W; // where the words end
    const rect = wide ? [mix(Math.min(0.5, edge + 100 / W), edge - 0.004, f), mix(0.1, 0.11, f), mix(0.975, 1.035, f), 0.93] : [mix(0.03, 0.005, f), 0.04, mix(0.97, 0.995, f), 0.97];
    V = view({ yaw: mix(-0.55, -0.42, f) + cam.lx * 0.22, pitch: mix(0.5, wide ? 0.8 : 0.86, f) + cam.ly * 0.12, fov: 0.5, aspect: W / H, rect, box: { lo: -BASE, hi: mix(1.16, 0.1, f) }, flat });
  }
  const P = (x, y, z) => { const p = V.to([x, y, z]); return [p[0] * W, p[1] * H]; };
  const spot = (i, y) => P(((i % COLS) + 0.5) * CELL - WIDE / 2, y, (((i / COLS) | 0) + 0.5) * CELL - 0.5);
  const DARK = '#0b0c10'; // the map is light in both looks, so what points at it is dark in both
  function label(text, x, y, { align = 'left', size = 14, weight = 600, color = fx.ink, plate = 0 } = {}) {
    g.font = `${weight} ${size}px ${fx.font}`; g.textAlign = align; g.textBaseline = 'middle';
    if (plate) { const w = g.measureText(text).width; if (align === 'center') x = clamp(x, w / 2 + 11, W - w / 2 - 11); const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; g.fillStyle = plate === 2 ? fx.red : DARK; g.fillRect(x0 - 9, y - size * 0.95, w + 18, size * 1.9); g.fillStyle = '#fff'; } else { g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = fx.paper; g.strokeText(text, x, y); g.fillStyle = color; }
    g.fillText(text, x, y);
  }
  const path = (pts, close) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (close) g.closePath(); };
  function overlay() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (flat && step === 1) return;
    const phone = W < 760, small = phone ? 12 : 14;
    if (step === 1 && fall < 0.05) for (let i = 0; i < 5; i++) { // the day and how much of it is cloud
      const s = hang(i); if (s[1] < 0.9) continue; const p = P(-WIDE / 2, s[0], 0.5); g.globalAlpha = clamp((s[1] - 0.9) * 10, 0, 1);
      if (W < 1120) label(day(info.days[i]), p[0] + 2, p[1] + 13, { size: 12 }); else { label(day(info.days[i]), p[0] - 14, p[1] - 4, { align: 'right' }); label(`${pct(cover[i])} cloud`, p[0] - 14, p[1] + 14, { align: 'right', size: 13, weight: 450, color: fx.soft }); }
      g.globalAlpha = 1;
    }
    if (step === 1 && !finishing && pointer && fall < 0.02) { // the needle through all five
      const i = cellAt(pointer), x = pointer[0], z = pointer[1], keep = kept.kept[i], r = CELL * 2.2;
      const y1 = hang(4)[0], a = P(x, y1 + 0.07, z), b = P(x, 0.004, z); g.lineWidth = 1.5; g.strokeStyle = fx.ink; path([a, b]); g.stroke();
      for (let d = 0; d < 5; d++) { const y = hang(d)[0]; path([P(x - r, y, z - r), P(x + r, y, z - r), P(x + r, y, z + r), P(x - r, y, z + r)], true); g.fillStyle = `rgb(${at(d, i)})`; g.fill(); g.lineWidth = d === keep ? 3 : 1.5; g.strokeStyle = d === keep ? fx.red : fx.ink; g.stroke(); }
      const y = hang(keep)[0]; g.strokeStyle = fx.red; g.lineWidth = 2.5; path([P(x, y, z), b]); g.stroke(); g.beginPath(); g.arc(b[0], b[1], 4, 0, 7); g.fillStyle = fx.red; g.fill();
    }
    if (step === 2 && asking >= 0 && fall > 0.98) {
      const y = h[asking] + 0.004, a = spot(asking, y), b = spot(asking, y + 0.13); g.strokeStyle = fx.red; g.lineWidth = 2; path([a, b]); g.stroke();
      label('What is this?', b[0], b[1] - 12, { align: 'center', size: phone ? 14 : 16, plate: 2 });
    }
    let taken = null; // where a plate already stands
    if (step === 2 && asking >= 0) taken = spot(asking, h[asking] + 0.134); if (step === 3 && result?.r.spot >= 0 && result.q.pick !== 'all') taken = spot(result.r.spot, 0.21);
    if (step >= 2 && fall > 0.98 && !pointer && !(step === 3 && result)) for (const k of phone ? ['doha', 'wakrah'] : ['doha', 'pearl', 'airport', 'wakrah', 'mesaieed']) {
      const [n, cx, cy] = PLACES[k], i = Math.floor(cy) * COLS + Math.floor(cx); if (step === 2 && Math.hypot((asking % COLS) - cx, ((asking / COLS) | 0) - cy) < 22) continue;
      const a = spot(i, h[i]), b = spot(i, 0.19); g.strokeStyle = fx.ink; g.globalAlpha = 0.6; g.lineWidth = 1; path([a, b]); g.stroke(); g.globalAlpha = 1; label(n === 'the airport' ? 'Airport' : n, b[0], b[1] - 9, { align: 'center', size: small });
    }
    if (step === 3 && result?.r.spot >= 0 && result.q.pick !== 'all') { // one place is the answer
      const i = result.r.spot, a = spot(i, h[i]), b = spot(i, 0.21); g.strokeStyle = DARK; g.lineWidth = 2; path([a, b]); g.stroke(); label(reply(result.q, result.r).big, b[0], b[1] - 12, { align: 'center', size: phone ? 15 : 18, plate: 1 });
    }
    if (step >= 2 && pointer && !moving && kinds) {
      const i = cellAt(pointer), k = kinds[i], a = spot(i, h[i]), low = taken && Math.abs(taken[0] - a[0]) < 170 && Math.abs(taken[1] - a[1] + 46) < 40, b = [a[0], a[1] + (low ? 40 : -46)]; g.strokeStyle = DARK; g.lineWidth = 1.5; path([a, b]); g.stroke(); label(`${NAMES[k]}, ${pct(Math.min(0.99, model.P[i * 4 + k]))} sure`, clamp(b[0], 90, W - 90), b[1] + (low ? 10 : -10), { align: 'center', size: small, plate: 1 });
    }
  }
  function calm() { // no graphics card worth the name: movement would only be in the way
    still = true; quality = 0.5; resize(); lift = 1; pointer = null;
    if (moving) { h.set(h1); c.set(c1); moving = 0; paint(); }
    if (fallTo > fall) { maskTo.fill(1); mask.fill(1); fall = fallTo; settle(); }
  }
  function frame(now) {
    raf = 0; if (!visible || !ready) return;
    const dt = Math.min(0.12, (now - last) / 1000 || 0.016), took = now - last; last = now; clock += dt; let busyNow = false;
    if (!still && !held && ran) { crawl = took > 260 && took < 4000 ? crawl + 1 : 0; if (crawl > 4) calm(); }
    if (lift < 1) { lift = Math.min(1, lift + dt / 1.7); busyNow = true; }
    if (step === 1 && !finishing && !touched && lift >= 1 && !still && ghost < 60) { // nobody has touched it yet: a slow hand shows how
      ghost += dt; const u = 0.5 + 0.34 * Math.sin(ghost * 0.55 + 0.6), v = 0.5 + 0.3 * Math.sin(ghost * 0.83 + 2.4); pointer = [(u - 0.5) * WIDE, v - 0.5]; if (wiped < 0.2) wipe(u, v, 7); if ((ghost * 60) % 6 < 1.2) lineUp(cellAt(pointer)); busyNow = true;
    }
        let wiping = false; for (let i = 0; i < N; i++) if (mask[i] !== maskTo[i]) { mask[i] += (maskTo[i] - mask[i]) * Math.min(1, dt * 7); if (Math.abs(maskTo[i] - mask[i]) < 0.01) mask[i] = maskTo[i]; maskA[i] = mask[i] * 255; wiping = true; }
    if (wiping) { gl.mask(maskA); busyNow = true; }
    if (fall < fallTo) { fall = Math.min(fallTo, fall + dt / 2.6); busyNow = true; if (fall >= 1 && step === 1) settle(); }
    if (moving) { advance(); busyNow = true; }
    if (busyNow) dirty = true;
    aim(dt);
    if (dirty) {
      dirty = false; gl.camera(V.M, V.eye);
      gl.draw({ sheets: [0, 1, 2, 3, 4].map((i) => (step === 1 ? hang(i) : [0, 0, 0, 0])), landed: step === 1 ? clamp(fall * 6 - 2.9, 0, 1) : 0, top, t: clock, h, tint, look: lookA, mask: maskA, V, step }); overlay();
      // a slow machine gets a coarser picture instead of a slower one
      if (busyNow && took < 400) { slow = slow * 0.9 + took * 0.1; if (slow > 42 && quality > 0.5) { quality = Math.max(0.5, quality * 0.8); slow = 20; resize(); } }
      if (Math.abs(look.x - cam.lx) + Math.abs(look.y - cam.ly) >= 0.001) dirty = true;
    }
    ran = dirty || busyNow || moving > 0; if (ran) kick();
  }
  const kick = () => { if (visible && ready && !raf && !document.hidden) { if (performance.now() - last > 100) last = performance.now(); raf = requestAnimationFrame(frame); } };

  const T = (n) => n.toLocaleString('en-US');
  $('earth-how').textContent = `The five pictures are real passes of the Sentinel-2 satellites between November 2023 and March 2024. The land is cut into ${T(N)} squares, each half a kilometre wide. For every square the model sees red, green, blue, two kinds of infrared and how rough the ground is, for the square and for its neighbours. It is a softmax classifier that trains from zero in your browser after every answer, and it picks its next question where it is least sure, which is called active learning. Trained on every square of the official map, the same kind of model reaches about 94%. The heights show what it thinks is there and how sure it is, not how tall anything is. Contains modified Copernicus Sentinel data 2023 and 2024. Official map: ESA WorldCover 2021, CC BY 4.0.`;
  new ResizeObserver(() => { resize(); kick(); }).observe(stage);
  window.addEventListener('lookchange', () => { resize(); kick(); });
  new IntersectionObserver(([e]) => { if (e.isIntersecting) load(); }, { rootMargin: '1400px 0px' }).observe(sec);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (!visible) { stopAuto(); if (step === 2) tell(); } kick(); }, { threshold: 0.02 }).observe(sec);
  document.addEventListener('visibilitychange', kick);
  return { load, enter, finish, answer, question, wipe, show, state: () => ({ step, ready, flat, wiped, fall, lift, moving, score, dirtyScore, asking, answers: answers.length, quality, still, truth: asking >= 0 ? truth[asking] : -1, result }), sharp(q = 1) { held = true; quality = q; slow = -1e9; resize(); kick(); } };
}
