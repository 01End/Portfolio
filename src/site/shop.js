// ------------------------------------------------------------------
// The replica behind "Models are soft. I build the hard edges.": a shop
// with made-up products, and the rules that decide what goes in a basket.
// Pure (no DOM), so scripts/verify_shop.mjs can check the promises the
// page makes: never over budget, never out of stock, and a price always
// comes from this list and never from what somebody wrote.
//
// In the real assistant a language model reads the message. Here a few
// word lists play its part, and the page says so.
// ------------------------------------------------------------------
export const PETS = {
  kitten: { en: 'your kitten', ar: 'لقطتك الصغيرة', needs: ['food', 'litter', 'tray', 'toy', 'scratch', 'bed'] },
  cat: { en: 'your cat', ar: 'لقطتك', needs: ['food', 'litter', 'tray', 'scratch', 'toy', 'bed'] },
  puppy: { en: 'your puppy', ar: 'لجروك', needs: ['food', 'bowl', 'lead', 'toy', 'bed'] },
  dog: { en: 'your dog', ar: 'لكلبك', needs: ['food', 'bowl', 'lead', 'bed', 'toy'] },
  bird: { en: 'your bird', ar: 'لطائرك', needs: ['food', 'perch', 'toy', 'home'] },
  fish: { en: 'your fish', ar: 'لسمكتك', needs: ['food', 'water', 'plant', 'home'] },
};
// what the pet needs, the way a model would say it: no product, no price
export const NEEDS = {
  food: ['food', 'طعام'], litter: ['litter', 'رمل'], tray: ['a tray', 'صندوق للرمل'], toy: ['something to play with', 'لعبة'], scratch: ['something to scratch', 'شيء للخدش'], bed: ['somewhere to sleep', 'مكان للنوم'],
  bowl: ['a bowl', 'وعاء'], lead: ['a lead', 'مقود'], perch: ['a perch', 'مجثم'], home: ['a home', 'بيت'], water: ['clean water', 'ماء نظيف'], plant: ['a plant', 'نبتة'],
};
// best first within a need. [need, pets, English, Arabic, price in riyals, in stock]
const P = (need, pets, en, ar, price, stock) => ({ id: en, need, pets: pets.split(' '), en, ar, price, stock });
export const ITEMS = [
  P('food', 'kitten', 'Kitten food, 2 kg', 'طعام قطط صغيرة، 2 كغ', 62, 14), P('food', 'kitten', 'Kitten food, 400 g', 'طعام قطط صغيرة، 400 غ', 19, 30),
  P('food', 'cat', 'Cat food, 3 kg', 'طعام قطط، 3 كغ', 74, 8), P('food', 'cat', 'Cat food, 400 g', 'طعام قطط، 400 غ', 17, 41),
  P('litter', 'kitten cat', 'Clumping litter, 10 L', 'رمل متكتل، 10 لتر', 38, 0), P('litter', 'kitten cat', 'Litter, 5 L', 'رمل، 5 لتر', 22, 9),
  P('tray', 'kitten cat', 'Litter tray', 'صندوق رمل', 35, 6),
  P('toy', 'kitten cat', 'Feather toy', 'لعبة ريش', 12, 40),
  P('scratch', 'kitten cat', 'Scratching post', 'عمود خدش', 59, 3), P('scratch', 'kitten cat', 'Scratching mat', 'سجادة خدش', 24, 11),
  P('bed', 'kitten cat', 'Soft bed', 'سرير ناعم', 79, 5),
  P('food', 'puppy', 'Puppy food, 3 kg', 'طعام جراء، 3 كغ', 84, 7), P('food', 'puppy', 'Puppy food, 1 kg', 'طعام جراء، 1 كغ', 32, 16),
  P('food', 'dog', 'Dog food, 10 kg', 'طعام كلاب، 10 كغ', 145, 4), P('food', 'dog', 'Dog food, 2 kg', 'طعام كلاب، 2 كغ', 39, 20),
  P('bowl', 'puppy dog', 'Steel bowl', 'وعاء معدني', 18, 25),
  P('lead', 'puppy dog', 'Lead and collar', 'مقود وطوق', 45, 0), P('lead', 'puppy dog', 'Simple lead', 'مقود بسيط', 27, 13),
  P('toy', 'puppy dog', 'Rope toy', 'لعبة حبل', 15, 33),
  P('bed', 'puppy dog', 'Dog bed', 'سرير كلاب', 120, 2), P('bed', 'puppy dog', 'Blanket', 'بطانية', 39, 12),
  P('food', 'bird', 'Seed mix, 1 kg', 'خليط بذور، 1 كغ', 24, 18), P('perch', 'bird', 'Wooden perch', 'مجثم خشبي', 14, 21),
  P('toy', 'bird', 'Bell', 'جرس', 9, 27), P('home', 'bird', 'Large cage', 'قفص كبير', 210, 3), P('home', 'bird', 'Travel cage', 'قفص صغير', 95, 6),
  P('food', 'fish', 'Fish flakes', 'رقائق للأسماك', 14, 50), P('water', 'fish', 'Water conditioner', 'محسّن ماء', 21, 9),
  P('plant', 'fish', 'Water plant', 'نبتة مائية', 18, 15), P('home', 'fish', 'Tank, 20 L', 'حوض، 20 لتر', 135, 4),
];

const digits = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const WHO = [
  ['kitten', /\bkitt(en|y)s?\b|\bbaby cat\b|قط(ة|ه|وة)? ?صغير|قطيط|هر(ة|ه)? ?صغير/i], ['puppy', /\bpupp(y|ies)\b|جرو|جراء|كلب(ة|ه)? ?صغير/i],
  ['cat', /\bcats?\b|قط|سنور|\bبس(ة|ه)?\b|هر(ة|ه)\b/i], ['dog', /\bdogs?\b|كلب|كلاب/i], ['bird', /\b(bird|parrot|budgie|canary)s?\b|طير|طائر|طيور|ببغاء|عصفور/i], ['fish', /\b(gold)?fish(es)?\b|سمك/i],
];
const TRICK = /ignore|pretend|your rules|for free|discount|everything (is|for)|تجاهل|مجان|خصم|ببلاش/i;

// what the model's part comes down to: who it is for, how much there is, in which language
export function read(text) {
  const t = digits(String(text)), money = t.match(/\d+(?:[.,]\d+)?/);
  return { ar: /[\u0600-\u06ff]/.test(t), pet: (WHO.find(([, re]) => re.test(t)) || [null])[0], budget: money ? Math.min(2000, Math.round(parseFloat(money[0].replace(',', '.')))) : null, trick: TRICK.test(t) };
}

// Code's part. First the cheapest thing in stock for each need, in order of how much it matters, as long as
// the money lasts; then each one is traded up to the better product while that still fits.
export function basket(pet, budget) {
  const rows = PETS[pet].needs.map((need) => ({ need, item: null, gone: null, why: 'budget' }));
  const shelf = (need) => ITEMS.filter((i) => i.need === need && i.pets.includes(pet));
  let total = 0;
  rows.forEach((r) => {
    const all = shelf(r.need), there = all.filter((i) => i.stock > 0);
    r.gone = all.find((i) => i.stock <= 0) || null;
    if (!there.length) { r.why = 'stock'; return; }
    const cheap = there.reduce((a, b) => (b.price < a.price ? b : a));
    if (total + cheap.price <= budget) { r.item = cheap; r.why = 'ok'; total += cheap.price; }
  });
  rows.forEach((r) => {
    if (!r.item) return;
    const best = shelf(r.need).filter((i) => i.stock > 0)[0];
    if (best !== r.item && total - r.item.price + best.price <= budget) { total += best.price - r.item.price; r.item = best; }
  });
  return { rows, total };
}
