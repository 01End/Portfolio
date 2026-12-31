// ------------------------------------------------------------------
// The search on the page: ten made-up products and two ways to look for
// them, joined by rank. Pure (no DOM).
//
// Spelling is real: Arabic is normalised, then everything is compared by
// three-letter pieces, as in the app. Meaning is a stand-in: twelve numbers
// for each product, set by hand, where the app uses learned embeddings in
// pgvector. The page says so.
// ------------------------------------------------------------------
export const AXES = ['cat', 'dog', 'bird', 'fish', 'food', 'litter', 'scratch', 'sleep', 'play', 'walk', 'young', 'clean'];
const G = (id, en, ar, m) => ({ id, en, ar, v: AXES.map((a) => m[a] || 0) });
export const GOODS = [
  G('kf', 'Miro kitten food', 'طعام ميرو للقطط الصغيرة', { cat: 1, food: 1.2, young: 0.7 }),
  G('li', 'Clumping cat litter', 'رمل قطط متكتل', { cat: 0.8, litter: 1.2, clean: 0.5 }),
  G('sp', 'Tall scratching post', 'عمود خدش طويل', { cat: 0.8, scratch: 1.3, play: 0.2 }),
  G('ft', 'Feather toy', 'لعبة ريش', { cat: 0.7, play: 1.2 }),
  G('cb', 'Round cat bed', 'سرير قطط دائري', { cat: 0.8, sleep: 1.2 }),
  G('pf', 'Miro puppy food', 'طعام ميرو للجراء', { dog: 1, food: 1.2, young: 0.7 }),
  G('rt', 'Rope toy', 'لعبة حبل', { dog: 0.8, play: 1.2 }),
  G('lc', 'Lead and collar', 'مقود وطوق', { dog: 0.9, walk: 1.3 }),
  G('sm', 'Seed mix for birds', 'خليط بذور للطيور', { bird: 1.1, food: 1.1 }),
  G('ff', 'Fish flakes', 'رقائق للأسماك', { fish: 1.2, food: 1 }),
];
// the words this little stand-in understands: English, Arabic, and what people say in the Gulf
const KNOWS = [
  [/^(cat|cats|kitty)$|^قط|^سنور|^بس(ه|س)?$/, { cat: 1 }], [/^kittens?$/, { cat: 1, young: 0.8 }], [/^(dog|dogs)$|^كلب|^كلاب/, { dog: 1 }], [/^pupp(y|ies)$|^جرو|^جراء/, { dog: 1, young: 0.8 }],
  [/^(bird|birds|parrot|budgie)$|^طير|^طيور|^ببغاء/, { bird: 1 }], [/^(fish|goldfish)$|^سمك|^اسماك/, { fish: 1 }], [/^(food|eat|eats|eating|hungry|feed|meal|dinner)$|^طعام|^اكل|^جوعان/, { food: 1 }],
  [/^(litter|toilet|smell|smells)$|^رمل/, { litter: 1, clean: 0.4 }], [/^(scratch|scratches|scratching|sofa|couch|furniture|claws|destroying|ruining|curtains)$|^خدش|^يخدش|^كنب|^اثاث|^يخرب/, { scratch: 1, cat: 0.5 }],
  [/^(sleep|sleeps|sleeping|nap|bed|cosy|cozy|tired)$|^نوم|^ينام|^سرير/, { sleep: 1 }], [/^(play|plays|playing|bored|toy|toys|fun)$|^لعب|^يلعب|^العاب|^ملل|^زهقان/, { play: 1 }],
  [/^(walk|walks|walking|outside|park|lead|leash|collar)$|^مشي|^يمشي|^مقود|^طوق/, { walk: 1, dog: 0.4 }], [/^(baby|young|small|little|new)$|^صغير/, { young: 0.6 }],
];
// ا for every alef, ه for ة, ي for ى, no marks: spelling variants of a word become the same word
export const plain = (s) => String(s).toLowerCase().normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const words = (s) => plain(s).match(/[a-z0-9]+|[\u0621-\u064a]+/g) || [];
const pieces = (w) => { const p = ` ${w} `, out = new Set(); for (let i = 0; i + 3 <= p.length; i++) out.add(p.slice(i, i + 3)); return out; };
const like = (a, b) => { let n = 0; a.forEach((x) => { if (b.has(x)) n++; }); return n / (a.size + b.size - n || 1); };
const INDEX = GOODS.map((g) => [g.en, g.ar].map((name) => words(name).map((w) => pieces(w.replace(/^(ال|لل)/, '')))));
const SMALL = new Set(['a', 'an', 'the', 'my', 'he', 'she', 'it', 'is', 'to', 'for', 'of', 'so', 'and', 'keeps', 'something', 'في', 'من', 'على', 'شي', 'عشان']);

export function bySpelling(q) { // how well the letters of each word are met by a word of the name
  const qs = words(q).filter((w) => !SMALL.has(w)).map((w) => pieces(w.replace(/^(ال|لل)/, '')));
  return INDEX.map((names) => (qs.length ? Math.max(...names.map((ws) => qs.reduce((n, p) => n + Math.max(0, ...ws.map((w) => like(p, w))), 0) / qs.length)) : 0));
}
export function byMeaning(q) {
  const v = AXES.map(() => 0);
  words(q).forEach((w) => { const k = KNOWS.find(([re]) => re.test(w)); if (k) AXES.forEach((a, i) => { v[i] += k[1][a] || 0; }); });
  const n = Math.hypot(...v);
  return GOODS.map((g) => (n ? g.v.reduce((s, x, i) => s + x * v[i], 0) / (n * Math.hypot(...g.v)) : 0));
}
const FLOOR = { s: 0.12, m: 0.2 }; // below this a match is noise
const ranked = (score, floor) => score.map((s, i) => [i, s]).filter(([, s]) => s >= floor).sort((a, b) => b[1] - a[1]).map(([i]) => i);
export function search(q) {
  const s = bySpelling(q), m = byMeaning(q), rs = ranked(s, FLOOR.s), rm = ranked(m, FLOOR.m), both = GOODS.map(() => 0);
  [[rs, s], [rm, m]].forEach(([r, score]) => r.forEach((i) => { both[i] += 1 / (60 + 1 + r.filter((j) => score[j] > score[i] + 1e-9).length); })); // reciprocal rank fusion; equal scores share a rank
  return { s, m, rs, rm, both, rb: ranked(both, 1e-9) };
}
