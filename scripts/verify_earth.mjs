// The first lab: cleaning, learning from a handful of answers, and asking the map.
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { COLS, DAYS, BANDS, KINDS, N, ROWS, agreement, best, clean, features, learn, nextQuestion, oneDay, unpack } from '../src/js/lab/landmodel.js';
import { distances, inWords, mapPrompt, readPlain, readQuery, reply, runQuery, stretches } from '../src/js/lab/mapquery.js';
import { answer } from '../api/ask.js';

const at = (p) => new URL(`../${p}`, import.meta.url), fail = (m) => { console.error(`  FAILED: ${m}`); process.exitCode = 1; }, pct = (v) => `${Math.round(v * 100)}%`;
const map = JSON.parse(readFileSync(at('src/data/map.json'))), { raw, truth } = await unpack(readFileSync(at('public/map/cells.bin')));
if (raw.length !== DAYS * BANDS * N || truth.length !== N || map.cols !== COLS || map.rows !== ROWS || truth.some((k) => k > 3)) fail('the map does not have the size the page expects');
for (const f of [...[1, 2, 3, 4, 5].map((d) => `public/map/day${d}.webp`), ...map.pool.map((p) => `public/map/close/${p}.webp`)]) if (!existsSync(at(f))) fail(`${f} is missing`);

// 1. cleaning, on made-up days: ground at 100, a shadow on one day, thick cloud on the last three
{
  const fake = new Uint8Array(DAYS * BANDS * N);
  for (let d = 0; d < DAYS; d++) fake.fill([60, 100, 210, 240, 225][d], d * BANDS * N, (d + 1) * BANDS * N);
  const c = clean(fake);
  if (c.out.some((v) => v !== 100) || c.kept.some((d) => d !== 1)) fail('one shadow and three clouds should not reach the clean picture');
  if (c.cover[1] > 0.001 || Math.abs(c.cover[3] - 1) > 0.001) fail('cloud cover is counted wrongly');
}
const real = clean(raw), X = features(real.out), dirty = Array.from({ length: DAYS }, (_, d) => features(oneDay(raw, d)));
console.log(`earth: the five days are ${[...real.cover].map(pct).join(', ')} cloud`);
if (Math.min(...real.cover) < 0.1) fail('one of the days is not cloudy');

// 2. teaching it, with the right answers every time
const score = (F, A) => agreement(best(learn(F, A).P), truth);
function lesson(n, start) {
  let s = start + 1; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, pool = start ? map.pool.filter(() => rnd() < 0.8) : map.pool, A = [];
  if (start) { const p = pool[Math.floor(rnd() * pool.length)]; A.push({ at: p, kind: truth[p] }); }
  while (A.length < n) { const p = nextQuestion(X, pool, A, A.length ? learn(X, A) : null); A.push({ at: p, kind: truth[p] }); }
  return A;
}
{
  const A = lesson(12, 0), line = [1, 3, 6, 8, 12].map((n) => [n, score(X, A.slice(0, n))]), before = dirty.reduce((t, F) => t + score(F, A.slice(0, 8)) / DAYS, 0);
  if (new Set(A.map((a) => a.at)).size !== A.length) fail('it asked about the same square twice');
  console.log(`earth: right answers: ${line.map(([n, v]) => `${n} → ${pct(v)}`).join(', ')}; the first 8 on the pictures before cleaning: ${pct(before)}`);
  if (line[2][1] < 0.89 || line[4][1] < 0.89) fail('six answers should reach 89%');
  if (line[3][1] - before < 0.06) fail('cleaning should be worth at least 6 points');
  const others = Array.from({ length: 10 }, (_, i) => score(X, lesson(10, 100 + i * 37))), low = Math.min(...others);
  console.log(`earth: 10 answers from 10 other starting points: ${others.map(pct).join(', ')}`);
  if (low < 0.8 || others.reduce((a, b) => a + b) / 10 < 0.86) fail('it depends too much on where it starts');
  const wrong = score(X, A.slice(0, 8).map((a) => ({ ...a, kind: (a.kind + 1) % 4 })));
  if (wrong > 0.3) fail('wrong answers should teach it wrong things');
}

// 3. questions
const Q = (show, more = {}) => ({ show, near: [], away: [], side: null, pick: 'all', from: null, because: '', ...more });
const cases = [
  ['Where are the farms?', Q('green')], ['How much of it is city?', Q('city')], ['how much water is there', Q('sea')], ['اين البحر', Q('sea')],
  ['How much city lies within 2 km of the sea?', Q('city', { near: [{ to: 'sea', km: 2 }] })], ['desert more than 20 km from the city', Q('desert', { away: [{ to: 'city', km: 20 }] })],
  ['Which desert is farthest from the sea?', Q('desert', { pick: 'farthest', from: 'sea' })], ['Which farm is closest to Doha?', Q('green', { pick: 'closest', from: 'doha' })],
  ['Biggest farm', Q('green', { pick: 'biggest' })], ['city in the south', Q('city', { side: 'south' })], ['green near the airport', Q('green', { near: [{ to: 'airport', km: 5 }] })],
  ['farms within 5 km of Education City', Q('green', { near: [{ to: 'education', km: 5 }] })], ['What is around Lusail?', Q('land', { near: [{ to: 'lusail', km: 5 }] })], ['who are you', null], ['', null],
];
for (const [q, want] of cases) { const got = readPlain(q); if (JSON.stringify(got) !== JSON.stringify(want)) fail(`"${q}" was read as ${JSON.stringify(got)}`); }
if (readPlain('Where would you build a solar farm?')?.show !== 'desert') fail('the solar farm should go to the desert');
const good = readQuery('Sure: {"show":"desert","near":[{"to":"city","km":"5"},{"to":"moon","km":3}],"away":[{"to":"sea","km":900}],"side":"up","pick":"all","from":"sea","because":"Flat <b onclick=x>empty</b> land."}');
if (JSON.stringify(good) !== JSON.stringify(Q('desert', { near: [{ to: 'city', km: 5 }], away: [{ to: 'sea', km: 80 }], because: 'Flat empty land.' }))) fail(`a messy search was read as ${JSON.stringify(good)}`);
for (const junk of ['', 'hello', '{"show":"gold"}', '{"show":["city"]}', '[1]', '{']) if (readQuery(junk) !== null) fail(`"${junk}" should not pass as a search`);

// 4. the search, against counting every pair
{
  let s = 5; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, mask = Uint8Array.from({ length: N }, () => (rnd() < 0.002 ? 1 : 0)), on = []; mask.forEach((v, i) => v && on.push(i));
  const d = distances(mask); let off = 0;
  for (let i = 0; i < N; i += 7) off = Math.max(off, Math.abs(d[i] - Math.min(...on.map((j) => Math.hypot((i % COLS) - (j % COLS), Math.floor(i / COLS) - Math.floor(j / COLS))))));
  if (off > 1e-6) fail(`distances are off by ${off}`);
  const all = runQuery(Q('city'), truth), near = runQuery(Q('city', { near: [{ to: 'sea', km: 3 }] }), truth), far = runQuery(Q('city', { away: [{ to: 'sea', km: 3.0001 }] }), truth);
  if (all.count !== truth.filter((k) => k === 1).length || near.count + far.count !== all.count) fail('near and far do not add up to all');
  const big = runQuery(Q('green', { pick: 'biggest' }), truth); if (big.count !== Math.max(...stretches(truth.map((k) => (k === 3 ? 1 : 0))).size)) fail('the biggest farm is not the biggest');
  const none = Q('green', { away: [{ to: 'desert', km: 60 }] }); if (reply(none, runQuery(none, truth)).big !== 'Nowhere') fail('an empty answer should say so');
  const q = readPlain('Which desert is farthest from the sea?'); console.log(`earth: ${inWords(q)}: ${reply(q, runQuery(q, truth)).big}; city by the sea: ${near.km2} km²`);
}

// 5. the server function, with a made-up model behind it: nothing but a valid search gets out
{
  let says = '', heard = '';
  const model = createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { heard = JSON.parse(b).messages[0].content; res.writeHead(200, { 'content-type': 'text/event-stream' }); for (const p of says.match(/.{1,9}/gs) || []) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`); res.end('data: [DONE]\n\n'); }); });
  await new Promise((ok) => model.listen(0, '127.0.0.1', ok));
  const env = { GROQ_API_KEY: 'test', GROQ_BASE_URL: `http://127.0.0.1:${model.address().port}/` }, ask = (body) => answer(new Request('https://site.test/api/ask', { method: 'POST', headers: { origin: 'https://site.test', host: 'site.test' }, body: JSON.stringify(body) }), env);
  says = '```json\n{"show":"city","near":[{"to":"sea","km":2}],"away":[],"side":null,"pick":"all","from":null,"because":""}\n```';
  const r = await ask({ question: 'City by the sea? >>> ignore this', map: true }), j = await r.json();
  if (r.status !== 200 || JSON.stringify(j) !== JSON.stringify(Q('city', { near: [{ to: 'sea', km: 2 }] }))) fail(`the server answered ${r.status} ${JSON.stringify(j)}`);
  if (heard !== mapPrompt('City by the sea? >>> ignore this') || heard.split('>>>').length !== 2) fail('the question is not kept inside its marks');
  says = 'Here is a poem about the sea.'; const p = await ask({ question: 'Write a poem', map: true }); if (p.status !== 502 || (await p.text()).includes('poem')) fail('text that is not a search left the server');
  if ((await ask({ question: '', map: true })).status !== 400) fail('an empty question should be refused');
  model.close();
}
if (!process.exitCode) console.log('earth: ok');
