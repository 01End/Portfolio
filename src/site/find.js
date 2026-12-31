// ------------------------------------------------------------------
// Hybrid search you can watch. One question, two lists: the letters (code,
// square) and the meaning (a model, round). Each misses things the other
// finds; joined by rank they do not. The same ten products are in all three
// lists, so when the order changes you see them move.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { GOODS, search } from './products.js';
import { el } from './type.js';

gsap.registerPlugin(Flip);
const $ = (id) => document.getElementById(id), SHOW = 4;

export function initFind({ calm, openSheet }) {
  const form = $('find-form'), input = $('find-q'), lists = { rs: $('find-s'), rb: $('find-b'), rm: $('find-m') }, why = $('find-why');
  $('find-more').addEventListener('click', () => openSheet('tailix-search'));
  const cards = {}; let ar = false;
  Object.entries(lists).forEach(([key, ul]) => { cards[key] = GOODS.map((g) => { const li = el('li', 'good'); li.dataset.flipId = `${key}-${g.id}`; li.append(el('span', 'nm'), el('span', 'sc')); ul.append(li); return li; }); ul.append(el('li', 'nope')); });

  function run(q, still = calm) {
    const r = search(q); ar = /[\u0600-\u06ff]/.test(q); input.value = q; input.dir = 'auto';
    const all = Object.values(cards).flat(), before = still ? null : Flip.getState(all, { props: 'opacity' });
    Object.entries(lists).forEach(([key, ul]) => {
      const order = r[key].slice(0, key === 'rb' ? 3 : SHOW), none = ul.querySelector('.nope'), score = { rs: r.s, rm: r.m, rb: r.both }[key];
      cards[key].forEach((li, i) => { const at = order.indexOf(i); li.hidden = at < 0; li.style.order = String(at < 0 ? 99 : at); if (at < 0) return; const n = li.firstChild; n.textContent = ar ? GOODS[i].ar : GOODS[i].en; n.lang = ar ? 'ar' : 'en'; li.dir = ar ? 'rtl' : 'ltr'; li.lastChild.textContent = key === 'rb' ? score[i].toFixed(4) : score[i].toFixed(2); li.style.setProperty('--w', String(key === 'rb' ? score[i] * 30.5 : score[i])); });
      none.hidden = order.length > 0; none.textContent = key === 'rs' ? 'No letters in common.' : key === 'rm' ? 'Doesn’t know that word.' : 'Nothing found.';
    });
    const top = r.rb[0], a = r.rs[0] === top, b = r.rm[0] === top;
    why.textContent = top == null ? 'Neither one finds anything, so it says so.' : a && b ? 'Both agree on the first one.' : a ? (r.rm.length ? 'The spelling got it first.' : 'Only the spelling got it.') : b ? (r.rs.length ? 'The meaning got it first.' : 'Only the meaning got it.') : 'Neither had it first. Together they do.';
    if (still) return;
    Flip.from(before, { duration: 0.75, ease: 'power3.inOut', stagger: 0.02, absolute: true, nested: true, onEnter: (e) => gsap.fromTo(e, { opacity: 0, y: 40, scale: 0.7 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: 'back.out(1.7)', stagger: 0.05, delay: 0.25 }), onLeave: (e) => gsap.to(e, { opacity: 0, scale: 0.6, duration: 0.25 }) });
    // the question goes both ways
    [['rs', 0], ['rm', 1]].forEach(([key, side]) => { const f = form.getBoundingClientRect(), t = lists[key].getBoundingClientRect(), c = el('i', side ? 'half soft' : 'half hard'); form.append(c); gsap.fromTo(c, { x: side ? f.width * 0.5 : 0, y: 0, width: f.width / 2, height: f.height, opacity: 1 }, { x: t.left - f.left, y: t.top - f.top - 20, width: t.width, height: 8, opacity: 0.0, duration: 0.7, ease: 'power3.inOut', onComplete: () => c.remove() }); });
    gsap.fromTo(why, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, delay: 0.8 });
  }
  const chips = [...document.querySelectorAll('[data-find]')], mark = (q) => chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.find === q)));
  let show = null; const stop = () => { show?.kill(); show = null; };
  form.addEventListener('submit', (e) => { e.preventDefault(); const q = input.value.trim(); if (q) { stop(); input.blur(); mark(q); run(q); } });
  input.addEventListener('focus', stop); chips.forEach((b) => b.addEventListener('click', () => { stop(); mark(b.dataset.find); run(b.dataset.find); }));
  run('kiten fod', true); mark('kiten fod');
  if (!calm) ScrollTrigger.create({ trigger: form, start: 'top 70%', once: true, onEnter: () => { // three questions, unless you ask one first
    show = gsap.timeline(); ['kiten fod', 'أكل قطو', 'he keeps ruining my sofa'].forEach((q, i) => show.add(() => { mark(q); run(q); }, i * 3));
  } });
}
