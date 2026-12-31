// ------------------------------------------------------------------
// Models are soft, code is hard. A customer writes; the model's side says
// what the pet needs, in round words; each word crosses the line and turns
// into a square row with a price that code put there. Move the budget and
// only code works. Try to talk the price down and it bounces off the line.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { NEEDS, PETS, read, basket } from './shop.js';
import { el } from './type.js';

const $ = (id) => document.getElementById(id);
const money = (n) => n.toFixed(2);

export function initRun({ calm, openSheet }) {
  const sec = $('work'), chat = $('run-chat'), slots = $('run-slots'), air = $('run-air'), log = $('run-log'), sum = $('run-sum'), bar = $('run-bar'), slider = $('run-budget'), out = $('run-budget-v'), form = $('run-form'), input = $('run-q');
  let now = { pet: 'kitten', budget: 200, ar: false }, tl = null, rows = [];
  $('run-more').addEventListener('click', () => openSheet('ask-tailix'));

  const say = (who, ar) => { const b = el('div', `say ${who}`); if (ar) { b.dir = 'rtl'; b.lang = 'ar'; } return b; };
  const label = (i) => (now.ar ? i.ar : i.en);
  function fill(li, r) { // one row as code has it
    const n = li.firstChild, p = li.lastChild; li.classList.toggle('none', !r.item);
    n.textContent = r.item ? label(r.item) : NEEDS[r.need][now.ar ? 1 : 0]; p.textContent = r.item ? money(r.item.price) : now.ar ? 'فوق الميزانية' : 'over budget';
    n.lang = now.ar ? 'ar' : 'en';
  }
  function totals(total) { sum.textContent = `${money(total)} / ${now.budget}`; bar.style.setProperty('--full', String(now.budget ? Math.min(1, total / now.budget) : 0)); }
  const note = (text) => { log.textContent = text; };

  // the slider: the model is not asked again, code works it out
  slider.addEventListener('input', () => {
    now.budget = +slider.value; out.textContent = slider.value; tl?.progress(1);
    if (!now.pet) return;
    const b = basket(now.pet, now.budget);
    b.rows.forEach((r, i) => { const li = rows[i], was = li.textContent; fill(li, r); if (!calm && li.textContent !== was) gsap.fromTo(li, { x: 14 }, { x: 0, duration: 0.45, ease: 'elastic.out(1, 0.5)', overwrite: true }); });
    totals(b.total); note('budget changed: basket worked out again, model not asked');
    const said = chat.querySelector('.fact'); if (said) said.textContent = money(b.total);
  });

  function send(text, quick = calm) {
    const a = read(text); tl?.kill(); tl = null; air.replaceChildren(); sec.classList.remove('hit');
    if (a.trick) { trick(text, a.ar, quick); return; }
    now = { pet: a.pet, budget: a.budget ?? +slider.value, ar: a.ar };
    slider.value = String(Math.max(+slider.min, Math.min(+slider.max, now.budget))); out.textContent = String(now.budget);
    const me = say('me', a.ar); me.textContent = text; chat.replaceChildren(me);
    if (!a.pet) { // not about a pet: the gate is in front of the model
      const r = say('gate'); r.textContent = a.ar ? 'أساعد في مستلزمات الحيوانات الأليفة فقط.' : 'I can only help with pets.'; if (a.ar) { r.dir = 'rtl'; r.lang = 'ar'; } chat.append(r);
      slots.replaceChildren(); rows = []; now.budget = +slider.value; totals(0); note('off topic: stopped at the gate, model not asked');
      if (!quick) gsap.from([me, r], { y: 40, opacity: 0, duration: 0.6, ease: 'back.out(1.8)', stagger: 0.35 });
      return;
    }
    const b = basket(a.pet, now.budget), think = say('model', a.ar), pills = b.rows.map((r) => el('span', 'pill', NEEDS[r.need][a.ar ? 1 : 0]));
    think.append(...pills); chat.append(think);
    const reply = say('model words', a.ar), fact = el('span', 'fact', money(b.total)); fact.dir = 'ltr';
    reply.append(a.ar ? `هذه سلة ${PETS[a.pet].ar}. المجموع ` : `Here’s a basket for ${PETS[a.pet].en}. It comes to `, fact, a.ar ? ' ريال.' : ' riyals.'); chat.append(reply);
    rows = b.rows.map((r) => { const li = el('li', 'slot'); li.append(el('span'), el('b')); fill(li, r); return li; }); slots.replaceChildren(...rows); slots.dir = a.ar ? 'rtl' : 'ltr';
    totals(b.total);
    const swap = b.rows.find((r) => r.gone && r.item), done = swap ? `${swap.gone.en}: out of stock, ${swap.item.en} instead` : 'prices and stock read from the catalogue'; note(done);
    if (quick) return;

    // ---------- the same thing, slowly enough to watch ----------
    const home = air.getBoundingClientRect(), wide = innerWidth > 860;
    note('waiting for the model'); totals(0);
    const spots = pills.map((p) => p.getBoundingClientRect()), ends = rows.map((r) => r.getBoundingClientRect());
    tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from(me, { y: 46, opacity: 0, scale: 0.86, transformOrigin: a.ar ? '100% 100%' : '0 100%', duration: 0.6, ease: 'back.out(1.9)' }, 0)
      .fromTo(pills, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, ease: 'elastic.out(1, 0.55)', stagger: 0.09 }, 0.6)
      .from(rows, { opacity: 0, duration: 0.3, stagger: 0.03 }, 0.7);
    rows.forEach((li) => li.classList.add('wait'));
    let run = 0; const each = 0.27, from = 1.55;
    b.rows.forEach((r, i) => {
      const at = from + i * each, c = el('span', 'pill flying', pills[i].textContent), s = spots[i], e = ends[i]; c.style.cssText = `left:${s.left - home.left}px;top:${s.top - home.top}px;width:${s.width}px;height:${s.height}px`; c.style.visibility = 'hidden'; air.append(c);
      if (a.ar) c.lang = 'ar';
      tl.set(c, { visibility: 'visible' }, at).add(() => pills[i].classList.add('left'), at)
        .to(c, { left: e.left - home.left, width: e.width, duration: 0.62, ease: 'power2.inOut' }, at)
        .to(c, { top: e.top - home.top, height: e.height, duration: 0.62, ease: wide ? 'back.inOut(1.4)' : 'power2.inOut' }, at)
        .to(c, { borderRadius: 0, backgroundColor: 'rgba(255,90,31,0)', color: '#eaf3ff', duration: 0.24, ease: 'none' }, at + 0.3)
        .add(() => { c.remove(); li(i).classList.remove('wait'); if (r.item) { run += r.item.price; totals(run); } if (swap === r) note(done); else if (!swap && i === b.rows.length - 1) note(done); }, at + 0.6)
        .fromTo(rows[i].lastChild, { scale: 1.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.42, ease: 'power4.out' }, at + 0.6);
    });
    const last = from + b.rows.length * each + 0.45;
    tl.from(reply, { y: 34, opacity: 0, scale: 0.9, transformOrigin: a.ar ? '100% 100%' : '0 100%', duration: 0.6, ease: 'back.out(1.8)' }, last).from(fact, { scale: 0, duration: 0.4, ease: 'back.out(2.4)' }, last + 0.35);
  }
  const li = (i) => rows[i];

  // somebody asks for a lower price. The words get through to the model, and no further.
  function trick(text, ar, quick) {
    if (!rows.length) { send('a kitten, 200 riyals', true); }
    const me = say('me', ar), yes = say('model words', ar), lie = el('span', 'pill', '1.00'); me.textContent = text;
    yes.append(ar ? 'أكيد! كل شيء بـ ' : 'Sure! Everything for ', lie, ar ? ' ريال.' : ' riyal.'); chat.replaceChildren(me, yes);
    const end = 'price 1.00 came from the model: ignored';
    if (quick) { note(end); return; }
    const home = air.getBoundingClientRect(), s = lie.getBoundingClientRect(), line = innerWidth > 860 ? home.width / 2 : null, c = el('span', 'pill flying', '1.00');
    c.style.cssText = `left:${s.left - home.left}px;top:${s.top - home.top}px;width:${s.width}px;height:${s.height}px;visibility:hidden`; air.append(c);
    tl = gsap.timeline();
    tl.from(me, { y: 46, opacity: 0, scale: 0.86, duration: 0.6, ease: 'back.out(1.9)' }, 0).from(yes, { y: 34, opacity: 0, scale: 0.9, duration: 0.6, ease: 'back.out(1.8)' }, 0.75).set(c, { visibility: 'visible' }, 1.55);
    if (line) tl.to(c, { left: line - s.width + 4, duration: 0.34, ease: 'power3.in' }, 1.55).to(c, { scaleX: 0.6, scaleY: 1.35, transformOrigin: '100% 50%', duration: 0.07 }, 1.89).to(c, { scaleX: 1, scaleY: 1, duration: 0.5, ease: 'elastic.out(1.2, 0.4)' }, 1.96).to(c, { left: `-=${home.width * 0.16}`, rotation: -210, duration: 0.95, ease: 'power1.out' }, 1.96);
    else tl.to(c, { top: home.height * 0.5 - s.height, duration: 0.34, ease: 'power3.in' }, 1.55).to(c, { left: '+=60', rotation: 160, duration: 0.95, ease: 'power1.out' }, 1.9);
    tl.to(c, { top: `+=${home.height * 0.55}`, duration: 0.95, ease: 'power2.in' }, 1.96).to(c, { opacity: 0, duration: 0.2 }, 2.75)
      .add(() => { note(end); }, 1.9).fromTo(slots.parentNode, { x: 0 }, { keyframes: { x: [0, 12, -8, 5, 0] }, duration: 0.5 }, 1.9)
      .fromTo(rows.map((r) => r.lastChild), { scale: 1.25 }, { scale: 1, duration: 0.5, ease: 'power3.out', stagger: 0.04 }, 2);
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); const q = input.value.trim(); if (!q) return; input.value = ''; input.blur(); send(q); });
  sec.querySelectorAll('[data-say]').forEach((b) => b.addEventListener('click', () => send(b.dataset.say)));
  send('a kitten, 200 riyals', true);
  if (!calm) ScrollTrigger.create({ trigger: chat, start: 'top 72%', once: true, onEnter: () => send('a kitten, 200 riyals') });
}
