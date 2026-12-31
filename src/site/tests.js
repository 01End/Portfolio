// ------------------------------------------------------------------
// The assistant's own exam, on the page: thirty questions with a known
// answer, asked of its search right here. A question is a bubble until it
// is proven; then it has corners. The misses stay on show.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { el } from './type.js';

const $ = (id) => document.getElementById(id);
const MODES = [['rh', 'Both together'], ['rb', 'Words only'], ['rc', 'Letters only']];
const nth = (n) => ['first', 'second', 'third'][n];

export function initTests({ calm, index, evalSet, passages }) {
  const grid = $('tests-grid'), big = $('tests-n'), say = $('tests-say'), what = $('tests-what'), bar = $('tests-modes');
  const hit = (id, gold) => gold.some((g) => (g.endsWith('*') ? id.startsWith(g.slice(0, -1)) : id === g)), title = (id) => passages.find((p) => p.id === id)?.title.split(' — ')[0] || id;
  let mode = 'rh', res = [], tl = null;
  const cells = evalSet.map(([q], i) => { const b = el('button', 'cell'); b.type = 'button'; b.append(el('span', null, String(i + 1))); b.setAttribute('aria-label', q); grid.append(b); const show = () => tell(i); b.addEventListener('pointerenter', show); b.addEventListener('focus', show); b.addEventListener('click', show); return b; });
  const buttons = MODES.map(([k, name]) => { const b = el('button', 'chip', name); b.type = 'button'; b.setAttribute('aria-pressed', String(k === mode)); b.addEventListener('click', () => { mode = k; buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); run(); }); bar.append(b); return b; });

  function ask() { // for real, every time
    const t0 = performance.now();
    res = evalSet.map(([q, gold]) => { const ranked = index.retrieve(q)[mode].map((i) => passages[i].id), at = ranked.findIndex((id) => hit(id, gold)); return { q, gold, at, ok: at >= 0 && at < 3, got: ranked.slice(0, 3) }; });
    return performance.now() - t0;
  }
  function tell(i) {
    const r = res[i]; if (!r) return;
    cells.forEach((c, j) => c.classList.toggle('sel', j === i));
    what.replaceChildren(el('b', null, r.q), el('span', null, r.ok ? `${title(r.got[r.at])} came ${nth(r.at)}.` : `Missed. It wanted ${title(r.gold[0].replace('*', ''))} and found ${r.got.length ? r.got.map(title).join(', ') : 'nothing'}.`));
  }
  function run(quick = calm) {
    const ms = ask(), good = res.filter((r) => r.ok).length, miss = res.findIndex((r) => !r.ok); tl?.kill();
    const end = () => { big.textContent = String(good); say.textContent = `of ${res.length} found the right passage in the top three. It took your browser ${ms < 1 ? 'under a millisecond' : `${ms.toFixed(0)} ms`}.`; tell(miss >= 0 ? miss : 0); };
    if (quick) { cells.forEach((c, i) => { c.className = `cell ${res[i].ok ? 'pass' : 'fail'}`; }); end(); return; }
    cells.forEach((c) => { c.className = 'cell'; }); say.textContent = `of ${res.length}`; let n = 0; big.textContent = '0';
    tl = gsap.timeline({ onComplete: end });
    cells.forEach((c, i) => tl.add(() => { c.classList.add(res[i].ok ? 'pass' : 'fail'); if (res[i].ok) big.textContent = String(++n); tell(i); }, 0.25 + i * 0.075).fromTo(c, { scale: 1.32 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)' }, 0.25 + i * 0.075));
  }
  run(true);
  if (!calm) { cells.forEach((c) => { c.className = 'cell'; }); big.textContent = '0'; ScrollTrigger.create({ trigger: grid, start: 'top 74%', once: true, onEnter: () => run() }); }
}
