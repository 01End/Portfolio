// ------------------------------------------------------------------
// Knowledge base + retrieval for "Ask my AI". Pure (no DOM), so the
// same code builds the index in the browser and writes
// public/knowledge.json at build time for the optional answer worker.
//
// Retrieval is hybrid: BM25 over stemmed words, cosine over
// character-trigram TF-IDF vectors, fused with reciprocal rank fusion.
// ------------------------------------------------------------------

const titleCase = (s) => String(s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const isPlaceholder = (s) => /\[[^\]]*\]/.test(String(s || ''));
const realUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);

// Facts about the model on the page. Keep in sync with public/model/digits.json
// (scripts/train_digits.py prints them) if the network is retrained.
const MODEL_FACTS = {
  params: 109386,
  testAccuracy: '97.29%',
};

export function buildKnowledge(site, projects) {
  const name = `${titleCase(site.firstName)} ${titleCase(site.lastName)}`;
  const first = titleCase(site.firstName);
  const P = [];
  const add = (id, type, title, text, extra = {}) => P.push({ id, type, title, text: text.replace(/\s+/g, ' ').trim(), ...extra });

  add('profile', 'profile', 'Profile', `${name} is a ${site.title.toLowerCase()} based in ${site.location}. Current status: ${site.status}.`);
  (site.about || []).forEach((t, i) => add(`about-${i + 1}`, 'profile', i === 0 ? 'About' : i === 1 ? 'Range of work' : 'How he ships models', t));

  const links = [];
  if (site.email) links.push(`email at ${site.email}`);
  (site.socials || []).filter((s) => realUrl(s.url)).forEach((s) => links.push(`${s.label} at ${s.url.replace(/^https?:\/\//, '')}`));
  add('contact', 'profile', 'Contact', `To contact ${first} or hire him, reach him by ${links.join(', or ')}. ${site.cvUrl ? 'His CV can be downloaded from the site.' : ''}`);

  (site.skillGroups || []).forEach((g) => add(`s-${slug(g.name)}`, 'skill', `${g.name} skills`, `${g.name} skills and tools: ${g.skills.join(', ')}.`));

  const timeline = site.timeline || [];
  const real = timeline.filter((t) => ![t.title, t.place, t.period, t.note].some(isPlaceholder));
  if (real.length) {
    real.forEach((t, i) => add(`t-${i + 1}`, t.tag === 'work' ? 'experience' : 'education', `${t.title}, ${t.place}`, `${t.title} at ${t.place} (${t.period}, ${t.tag}). ${t.note || ''}`));
  } else {
    add('experience', 'placeholder', 'Work history', 'Work history, education and certificates have not been published on the portfolio yet.');
  }

  projects.forEach((p) => add(`p-${p.id}`, 'project', p.title, [
    `${p.title} (${p.year}): ${p.tagline}.`, p.description, p.problem, p.approach, p.results, `Built with ${(p.tech || []).join(', ')}.`,
  ].filter(Boolean).join(' '), { project: p.id }));

  add('m-digits', 'model', 'The digit model on this page', `The handwritten digit model on this page is a multilayer perceptron, 784 to 128 to 64 to 10, with ${MODEL_FACTS.params.toLocaleString('en-US')} parameters and ReLU activations, trained with Keras on MNIST with plus or minus 2 pixel shift augmentation. It reaches ${MODEL_FACTS.testAccuracy} accuracy on the 10,000 MNIST test images and runs on an inference engine ${first} wrote from scratch in JavaScript, verified to match the Python logits.`);
  add('m-assistant', 'model', 'How this assistant works', `This portfolio assistant uses hybrid retrieval: BM25 over stemmed words plus cosine similarity over character-trigram TF-IDF vectors, fused with reciprocal rank fusion (k = 60). The top four passages go to the language model with instructions to cite passage ids and to say when the portfolio does not cover a question.`);
  return P;
}

// ---------- text processing ----------
const STOP = new Set('a an the and or of to in on for with by is are was were be been being it its this that these those as at from into what which who whom how does do did has have had he his him i im me my you your can could would should about any there their them they than then also not no yes so if but all more most such only own same very will just'.split(' '));
function stem(w) {
  if (w.length <= 3) return w;
  if (w.endsWith('sses')) return w.slice(0, -2);
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(s|x|z|ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
  if (w.endsWith('ed') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}
const rawWords = (t) => (t.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w));
const terms = (t) => rawWords(t).filter((w) => w.length > 1).map(stem);

function buildBM25(docs, k1 = 1.2, b = 0.75) {
  const N = docs.length; const df = new Map(); let avg = 0;
  const tfs = docs.map((d) => {
    avg += d.length; const m = new Map();
    d.forEach((t) => m.set(t, (m.get(t) || 0) + 1));
    m.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1));
    return m;
  });
  avg /= N;
  const idf = (t) => { const n = df.get(t) || 0; return Math.log(1 + (N - n + 0.5) / (n + 0.5)); };
  return (q) => {
    const qs = [...new Set(q)];
    return tfs.map((tf, i) => {
      let s = 0; const dl = docs[i].length;
      for (const t of qs) { const f = tf.get(t) || 0; if (f) s += idf(t) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * dl / avg)); }
      return s;
    });
  };
}

function grams(t) {
  const m = new Map();
  for (const w of rawWords(t)) { const p = '#' + w + '#'; for (let i = 0; i + 3 <= p.length; i++) { const g = p.slice(i, i + 3); m.set(g, (m.get(g) || 0) + 1); } }
  return m;
}
function buildTrigram(texts) {
  const N = texts.length; const df = new Map();
  const raw = texts.map((t) => { const m = grams(t); m.forEach((_, g) => df.set(g, (df.get(g) || 0) + 1)); return m; });
  const idf = (g) => Math.log((N + 1) / ((df.get(g) || 0) + 1)) + 1;
  const vec = (m) => {
    const v = new Map(); let n = 0;
    m.forEach((c, g) => { const w = (1 + Math.log(c)) * idf(g); v.set(g, w); n += w * w; });
    n = Math.sqrt(n) || 1; v.forEach((w, g) => v.set(g, w / n));
    return v;
  };
  return { docs: raw.map(vec), embed: (t) => vec(grams(t)) };
}
const dot = (a, b) => { let s = 0; const [x, y] = a.size < b.size ? [a, b] : [b, a]; x.forEach((w, g) => { const o = y.get(g); if (o) s += w * o; }); return s; };
const rankOf = (scores, min) => scores.map((s, i) => [i, s]).filter(([, s]) => s > min).sort((a, b) => b[1] - a[1]).map(([i]) => i);

export const MIN_COS = 0.25;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function buildIndex(passages) {
  const bm25 = buildBM25(passages.map((d) => terms(d.title + ' ' + d.text)));
  const tri = buildTrigram(passages.map((d) => d.title + ' ' + d.text));
  function retrieve(q, k = 4) {
    const t0 = now(); const bs = bm25(terms(q)); const t1 = now();
    const qv = tri.embed(q); const cs = tri.docs.map((d) => dot(qv, d)); const t2 = now();
    const rb = rankOf(bs, 0), rc = rankOf(cs, 0.02);
    const rrf = new Array(passages.length).fill(0);
    rb.forEach((i, r) => { rrf[i] += 1 / (60 + r + 1); });
    rc.forEach((i, r) => { rrf[i] += 1 / (60 + r + 1); });
    const rh = rankOf(rrf, 0);
    // Abstain unless there is lexical evidence: a shared (stemmed) word or a strong character-level match.
    const bm = Math.max(...bs), cmax = Math.max(...cs);
    return { bs, cs, rrf, rb, rc, rh, top: rh.slice(0, k), evidence: { ok: bm > 0 || cmax >= MIN_COS, bm, cs: cmax }, ms: { search: t2 - t0, rank: now() - t2 } };
  }
  return { passages, retrieve };
}

// Hit@1, Hit@3 and MRR for each retriever. Gold ids may end in '*' (prefix match).
export function runEval(index, evalSet) {
  const matches = (id, gold) => gold.some((g) => (g.endsWith('*') ? id.startsWith(g.slice(0, -1)) : id === g));
  const res = {}; const fails = [];
  for (const [name, key] of [['BM25', 'rb'], ['Trigram', 'rc'], ['Hybrid', 'rh']]) {
    let h1 = 0, h3 = 0, mrr = 0;
    for (const [q, gold] of evalSet) {
      const ranked = index.retrieve(q)[key];
      const pos = ranked.findIndex((i) => matches(index.passages[i].id, gold));
      if (pos === 0) h1++;
      if (pos >= 0 && pos < 3) h3++;
      if (pos >= 0 && pos < 10) mrr += 1 / (pos + 1);
      if (key === 'rh' && !(pos >= 0 && pos < 3)) fails.push({ q, gold, got: ranked.slice(0, 3).map((i) => index.passages[i].id), pos });
    }
    res[name] = { h1: h1 / evalSet.length, h3: h3 / evalSet.length, mrr: mrr / evalSet.length };
  }
  return { res, fails, n: evalSet.length };
}

// The exact prompt the answer step sees. The worker rebuilds the same text
// server-side from public/knowledge.json, so it never trusts client passages.
export function buildPrompt(name, question, passages) {
  const block = passages.map((p) => `[${p.id}] ${p.title}: ${p.text}`).join('\n\n');
  return `You answer questions on ${name}'s portfolio website.\nUse ONLY the passages below. After each claim, cite the passage id in square brackets, like [${passages[0]?.id || 'profile'}].\nIf the passages do not answer the question, say plainly that the portfolio does not cover it.\nDo not invent employers, dates, numbers or skills. Refer to ${name.split(' ')[0]} in the third person. Answer in at most 70 words.\n\nPassages:\n${block}\n\nQuestion: ${question}`;
}
