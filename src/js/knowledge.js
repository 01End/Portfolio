// ------------------------------------------------------------------
// Knowledge base + retrieval for "Ask me". Pure (no DOM), so the
// browser and the answer function (api/ask.js) build the same passages.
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

export const nameWords = (site) => [site.firstName, site.lastName].map((w) => String(w).toLowerCase());

export function buildKnowledge(site, projects) {
  const name = `${titleCase(site.firstName)} ${titleCase(site.lastName)}`;
  const first = titleCase(site.firstName);
  const P = [];
  const add = (id, type, title, text, extra = {}) => P.push({ id, type, title, text: text.replace(/\s+/g, ' ').trim(), ...extra });

  const role = site.title.toLowerCase();
  add('profile', 'profile', 'Profile', `${name} is ${/^[aeiou]/.test(role) ? 'an' : 'a'} ${role} based in ${site.location}. Current status: ${site.status}.${site.lookingFor ? ` He is looking for ${site.lookingFor}.` : ''}`);
  // about entries are strings or { title, text }
  (site.about || []).forEach((a, i) => add(`about-${i + 1}`, 'profile', a.title || (i === 0 ? 'About' : 'About'), a.text || a));

  const links = [];
  if (site.email) links.push(`email at ${site.email}`);
  (site.socials || []).filter((s) => realUrl(s.url)).forEach((s) => links.push(`${s.label} at ${s.url.replace(/^https?:\/\//, '')}`));
  add('contact', 'profile', 'Contact', `To contact ${first} or hire him, reach him by ${links.join(', or ')}. ${site.cvUrl ? 'His CV can be downloaded from the site.' : ''}`);

  (site.skillGroups || []).forEach((g) => add(`s-${slug(g.name)}`, 'skill', `${g.name} skills`, `${g.name} skills and tools: ${g.skills.join(', ')}.`));

  const timeline = site.timeline || [];
  const real = timeline.filter((t) => ![t.title, t.place, t.period, t.note].some(isPlaceholder));
  if (real.length) {
    const verb = { education: 'Studied for a', work: 'Works as', cert: 'Completed' };
    real.forEach((t, i) => add(`t-${i + 1}`, t.tag === 'work' ? 'experience' : 'education', `${t.title}, ${t.place}`, `${verb[t.tag] || ''} ${t.title} at ${t.place} (${t.period}, ${t.tag}). ${t.note || ''}`));
  } else {
    add('experience', 'placeholder', 'Work history', 'Work history, education and certificates have not been published on the portfolio yet.');
  }

  projects.forEach((p) => add(`p-${p.id}`, 'project', p.title, [
    `${p.title} (${p.org ? `${p.org}, ` : ''}${p.year}): ${p.tagline}.`, p.description, p.problem, p.approach, p.results,
    (p.metrics || []).length ? `Metrics: ${p.metrics.map((m) => `${m.l}: ${m.v}`).join('; ')}.` : '',
    (p.proof || []).length ? `${p.proof.join('. ')}.` : '',
    `Built with ${(p.tech || []).join(', ')}.`,
  ].filter(Boolean).join(' '), { project: p.id }));

  add('m-digits', 'model', 'The digit model in the lab', `The handwritten digit model on the site's lab page is a multilayer perceptron, 784 to 128 to 64 to 10, with ${MODEL_FACTS.params.toLocaleString('en-US')} parameters and ReLU activations, trained with Keras on MNIST with plus or minus 2 pixel shift augmentation. It reaches ${MODEL_FACTS.testAccuracy} accuracy on the 10,000 MNIST test images and runs on an inference engine ${first} wrote from scratch in JavaScript, verified to match the Python logits.`);
  add('m-robot', 'model', 'The walking robots in the lab', `The humanoid robots that fall into the desert on the site's lab page teach themselves to walk in the browser. A blank neural network of 806 weights controls ten motors in a physics simulation of a Unitree G1, and an evolution strategy keeps the variations that walk further. Landing and getting up after a fall were animated beforehand, and the arms swing by reflex. Every click drops one more, and all of them share the same brain. They carry the name AK Industries and ${first}'s logo, and scrolling goes in through the eye of one of them, where the digit network is.`);
  add('m-words', 'model', 'The words you fly through in the lab', `On the lab page, pressing a link in the top bar travels through a space of 972 real words in English and Arabic, placed by their word embeddings (ConceptNet Numberbatch, 300 numbers a word), so that words with similar meanings lie close together. The word for the section lights up with its nearest neighbours and their cosine similarity: lab and مختبر score 0.92.`);
  add('m-earth', 'model', 'The satellite map in the lab', `The lab teaches a model to read Doha from space, from data cleaning to a language model. Five Sentinel-2 satellite pictures spoiled by clouds are cleaned by keeping the second darkest day at every spot. A classifier that starts with no knowledge picks the squares it is least sure about and asks the visitor what they are, which is active learning. After about six answers it agrees with the European Space Agency's land cover map on 90% of 18,816 squares. A language model then turns a question into a search over that map.`);
  add('m-names', 'model', 'The Arabic name speller in the lab', `The lab spells any name in Arabic with a character-level transformer of 380,064 parameters, trained in JAX and run by an engine written in JavaScript. On 249 names it had never seen it spells 45% exactly as listed and 76% within one letter.`);
  add('m-assistant', 'model', 'How this assistant works', `The assistant in the corner of this site shows every step it takes. Its search is hybrid retrieval: BM25 over stemmed words plus cosine similarity over character-trigram TF-IDF vectors, fused with reciprocal rank fusion (k = 60). The top four passages go to the language model with instructions to cite passage ids and to say when the portfolio does not cover a question. When nothing in the portfolio looks like the question, the model is not asked. It can also open a project or go to a section when told to.`);
  return P;
}

// ---------- text processing ----------
const STOP = new Set('a an the and or of to in on for with by is are was were be been being it its this that these those as at from into what which who whom how does do did has have had he his him i im me my you your can could would should about any there their them they than then also not no yes so if but all more most such only own same very will just'.split(' '));
function stem(w) {
  if (w.length <= 3) return w;
  if (w.endsWith('sses')) return w.slice(0, -2);
  if (/(ies|ied)$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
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
  const score = (q) => {
    const qs = [...new Set(q)];
    return tfs.map((tf, i) => {
      let s = 0; const dl = docs[i].length;
      for (const t of qs) { const f = tf.get(t) || 0; if (f) s += idf(t) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * dl / avg)); }
      return s;
    });
  };
  // how much of the question one passage covers: rare words count for more, and a word found nowhere counts the most
  score.cover = (q, i) => { const qs = [...new Set(q)]; let all = 0, got = 0; for (const t of qs) { const w = idf(t); all += w; if (tfs[i].get(t)) got += w; } return all ? got / all : 0; };
  return score;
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
// Sharing one word is not enough ("fly a helicopter" and "scrolling flies"): the question also has to look like
// the passage, or most of it has to be there. scripts/verify_ask.mjs measures this on both kinds of question.
const ALIKE = 0.105, MOST = 0.5;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ignore: words to drop from queries. Every passage is about the same
// person, so his name carries no information about which passage answers
// a question; left in, it pulls the passages that happen to repeat it.
export function buildIndex(passages, { ignore = [] } = {}) {
  const skip = new Set(ignore.map((w) => stem(w.toLowerCase())));
  const ignoreRe = ignore.length ? new RegExp(`\\b(${ignore.join('|')})('s)?\\b`, 'gi') : null;
  const bm25 = buildBM25(passages.map((d) => terms(d.title + ' ' + d.text)));
  const tri = buildTrigram(passages.map((d) => d.title + ' ' + d.text));
  function retrieve(q, k = 4) {
    const t0 = now(); const words = terms(q).filter((w) => !skip.has(w)); const bs = bm25(words); const t1 = now();
    const qv = tri.embed(ignoreRe ? q.replace(ignoreRe, ' ') : q); const cs = tri.docs.map((d) => dot(qv, d)); const t2 = now();
    const rb = rankOf(bs, 0), rc = rankOf(cs, 0.02);
    const rrf = new Array(passages.length).fill(0);
    rb.forEach((i, r) => { rrf[i] += 1 / (60 + r + 1); });
    rc.forEach((i, r) => { rrf[i] += 1 / (60 + r + 1); });
    const rh = rankOf(rrf, 0);
    // Abstain unless there is evidence: a strong character-level match, or a shared word that is not a coincidence.
    const bm = Math.max(...bs), cmax = Math.max(...cs), cover = Math.max(0, ...rh.slice(0, k).map((i) => bm25.cover(words, i)));
    return { bs, cs, rrf, rb, rc, rh, top: rh.slice(0, k), evidence: { ok: cmax >= MIN_COS || (bm > 0 && (cmax >= ALIKE || cover >= MOST)), bm, cs: cmax, cover }, ms: { search: t2 - t0, rank: now() - t2 } };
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

// The part of a passage that answers the question: the sentence sharing the
// most question words (rare words count more), with the one after it.
export function excerpt(index, question, { title, text }) {
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z0-9“"])/);
  if (parts.length < 3) return text;
  const seen = (w) => index.passages.reduce((n, p) => n + (terms(p.text).includes(w) ? 1 : 0), 0);
  const known = new Set(terms(title)); // words from the title say nothing about which sentence to pick
  const want = [...new Set(terms(question))].filter((w) => !/^(buil[dt]|use|work|make|made)$/.test(w)).map((w) => [w, ((known.has(w) ? 0.1 : 1) * (/\d/.test(w) ? 4 : 1)) / (1 + seen(w))]);
  const score = parts.map((s) => { const t = new Set(terms(s)); return want.reduce((n, [w, v]) => n + (t.has(w) ? v : 0), 0) * (s.startsWith(title) ? 0.4 : 1); });
  let best = 0; score.forEach((s, i) => { if (s > score[best]) best = i; });
  const from = Math.min(best, parts.length - 2);
  return parts.slice(from, from + 2).join(' ').replace(/^Metrics: /, '');
}

// The exact prompt the answer step sees. api/ask.js rebuilds the same text from
// its own copy of the passages, so it never trusts what a client sends.
export function buildPrompt(name, question, passages) {
  const block = passages.map((p) => `[${p.id}] ${p.title}: ${p.text}`).join('\n\n');
  return `You answer questions on ${name}'s portfolio website.\nUse ONLY the passages below. End EVERY sentence with the id of the passage it comes from, in square brackets before the full stop, like this: He is based in Doha [${passages[0]?.id || 'profile'}]. Never save the ids for the last sentence, and leave out any sentence you cannot cite.\nIf the passages do not answer the question, say plainly that the portfolio does not cover it.\nDo not invent employers, dates, numbers or skills. Refer to ${name.split(' ')[0]} in the third person. Answer in at most 70 words.\n\nPassages:\n${block}\n\nQuestion: ${question}`;
}
