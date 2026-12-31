// ------------------------------------------------------------------
// Ask, seen happening: the question comes apart into its real tokens, they
// fly to the first step and are counted as they land, the steps light up one
// after the other, and the passages it found come in. The work itself is
// done before the first token leaves; the numbers shown are the measured ones.
// ------------------------------------------------------------------
import gsap from 'gsap';
import { pieces } from './tokenizer.js';
import { phone } from './drawer.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function createFlight({ calm }) {
  const form = $('ask-form'), input = $('ask-q'), pipe = $('pipe');
  let tl = null, layer = null;
  const nodes = () => [...pipe.querySelectorAll('.node')], cards = () => [...document.querySelectorAll('.psg')], after = [$('checks'), $('gen-note')]; // what is said about the answer comes after it

  function stop() { // whatever was in the air is where it belongs
    tl?.kill(); tl = null; layer?.remove(); layer = null; form.classList.remove('flying');
    nodes().forEach((n) => n.classList.remove('hold')); gsap.set([...cards(), ...after, $('answer')], { clearProps: 'opacity,transform,clipPath' });
  }
  // before it is seen for the first time: nothing has happened yet
  function arm() { stop(); if (calm || phone.matches) return; nodes().forEach((n) => n.classList.add('hold')); gsap.set(cards(), { opacity: 0 }); { gsap.set($('answer'), { clipPath: 'inset(0 0 100% 0)' }); gsap.set(after, { opacity: 0 }); } }

  // all: the answer is already there too (quoted or declined); otherwise the live model fills in the last two steps
  function play({ all }) {
    stop(); if (calm) return;
    const box = form.getBoundingClientRect(), css = getComputedStyle(input), pen = document.createElement('canvas').getContext('2d'); pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const left = input.getBoundingClientRect().left + parseFloat(css.paddingLeft), wide = input.clientWidth - parseFloat(css.paddingLeft) * 2, list = pieces(input.value.trim());
    layer = el('div', 'flight'); layer.setAttribute('aria-hidden', 'true'); layer.style.font = pen.font; form.append(layer);
    let run = ''; const chips = [];
    list.forEach((p) => { const gap = p.text.length - p.text.trimStart().length, x = pen.measureText(run + p.text.slice(0, gap)).width; run += p.text; if (x > wide - 8 || !p.text.trim()) return; const c = el('span', chips.length % 2 ? 'tk b' : 'tk', p.text.trim()); c.style.left = `${left - box.left + x}px`; layer.append(c); chips.push(c); });
    if (!chips.length) { stop(); return; }
    form.classList.add('flying');
    tl = gsap.timeline({ onComplete: stop });
    const mid = (chips.length - 1) / 2;
    tl.to(chips, { '--on': 1, x: (i) => (i - mid) * 7, y: (i) => (i % 2 ? -5 : 5), duration: 0.4, ease: 'back.out(2.2)', stagger: 0.012 }, 0);

    if (phone.matches || !pipe.offsetParent) { // the steps are not on a phone: up they go, to where the answer comes
      tl.to(chips, { y: (i) => -150 - (i % 3) * 40, opacity: 0, duration: 0.7, ease: 'power2.in', stagger: 0.025 }, 0.5); return;
    }
    const ns = nodes(), held = ns.slice(0, all ? 6 : 4), dot = ns[0].querySelector('i').getBoundingClientRect(), count = ns[0].querySelector('span'), real = count.textContent, each = Math.min(0.05, 0.5 / chips.length);
    const X = dot.left + dot.width / 2 - box.left, Y = dot.top + dot.height / 2 - box.top - box.height / 2;
    held.forEach((n) => n.classList.add('hold')); gsap.set(cards(), { opacity: 0 }); if (all) { gsap.set($('answer'), { clipPath: 'inset(0 0 100% 0)' }); gsap.set(after, { opacity: 0 }); }
    const hit = (n) => { n.classList.remove('hold'); gsap.fromTo(n.querySelector('i'), { scale: 2.1 }, { scale: 1, duration: 0.55, ease: 'power3.out', clearProps: 'transform' }); };
    let landed = 0;
    chips.forEach((c, i) => {
      const at = 0.55 + i * each, to = X - c.offsetLeft - c.offsetWidth / 2;
      tl.to(c, { x: to, duration: 0.62, ease: 'power2.in' }, at).to(c, { keyframes: [{ y: Y - 46 - (i % 4) * 16, duration: 0.36, ease: 'power2.out' }, { y: Y, duration: 0.26, ease: 'power2.in' }] }, at).to(c, { scale: 0.18, duration: 0.3, ease: 'power2.in' }, at + 0.32)
        .add(() => { c.style.visibility = 'hidden'; if (!landed++) hit(ns[0]); count.textContent = landed === chips.length ? real : String(landed); }, at + 0.62);
    });
    let t = 0.55 + (chips.length - 1) * each + 0.62;
    held.slice(1).forEach((n, i) => { t += 0.17; tl.add(() => hit(n), t); if (i === 1) tl.fromTo(cards(), { x: -46, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, ease: 'power3.out', stagger: 0.07 }, t); });
    if (all) tl.to($('answer'), { clipPath: 'inset(0 0 -10% 0)', duration: 0.9, ease: 'power2.out' }, t - 0.2);
    if (all) tl.to(after, { opacity: 1, duration: 0.4 }, t + 0.45);
    tl.add(() => { form.classList.remove('flying'); }, Math.max(1.3, t - 0.4)); tl.to({}, { duration: 0.1 });
  }
  return { arm, play };
}
