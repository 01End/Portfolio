// ------------------------------------------------------------------
// The front page: six places, and between them you fall. Into a pupil,
// through what that eye was looking at, and out towards the next one.
// pos.s is where you are (0 to 5); one swipe, one notch or one key is
// one fall. What the canvas shows for it is in src/eye/show.js, the
// letters are in src/site/text.js, and what flies about in src/site/fx.js.
// ------------------------------------------------------------------
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import '@fontsource-variable/alexandria/index.css'; // Arabic
import './styles/site.css';
import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';

import { site } from './data/site.js';
import { projects } from './data/projects.js';
import { LINES, byId } from './data/projects-eyes.js';
import { buildIndex, buildKnowledge, nameWords } from './js/knowledge.js';
import { createStage } from './eye/stage.js';
import { createShow, WARP } from './eye/show.js';
import { clamp, mix, ease } from './eye/living.js';
import { createPace } from './eye/pace.js';
import { place, tilePlace } from './eye/layout.js';
import { createText } from './site/text.js';
import { createFx } from './site/fx.js';
import { createCursor } from './site/cursor.js';
import { initInside } from './site/inside.js';
import { initRecruiter } from './site/recruiter.js';
import { initAsk } from './site/ask.js';
import { initEnd } from './site/end.js';

const $ = (id) => document.getElementById(id), root = document.documentElement, q = new URLSearchParams(location.search);
gsap.registerPlugin(CustomEase); CustomEase.create('fall', 'M0,0 C0.34,0 0.38,0.3 0.5,0.52 0.62,0.76 0.66,1 1,1');
// ?motion=0 gives the still version. A system that asks for less motion is asked what it wants (see open), and the answer is kept
let wish = null; try { wish = localStorage.getItem('motion'); } catch { /* private window */ }
const less = matchMedia('(prefers-reduced-motion: reduce)').matches, calm = q.get('motion') === '0' || (q.get('motion') !== '1' && (wish === '0' || (less && wish !== '1')));
const choose = (on) => { const u = new URL(location.href); u.hash = ''; u.searchParams.delete('motion'); try { localStorage.setItem('motion', on ? '1' : '0'); } catch { u.searchParams.set('motion', on ? '1' : '0'); } history.replaceState(null, '', u); location.reload(); };
root.classList.toggle('calm', calm);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const canvas = $('stage'), coarse = matchMedia('(pointer: coarse)').matches;
let stage = null; try { stage = createStage(canvas, { onLost: () => root.classList.add('flat') }); } catch { /* no WebGL */ }
if (!stage) root.classList.add('flat'); // pictures instead (site.css)

// ---------- the wall ----------
const NINTH = { eye: 'falcon', label: 'Yours?' };
LINES.forEach((l) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.dataset.open = l.id; b.dataset.tile = l.eye; b.append(Object.assign(document.createElement('span'), { textContent: l.label })); b.setAttribute('aria-label', `${l.label}: ${l.line}`); li.append(b); $('tiles').append(li); });
{ const li = document.createElement('li'), a = document.createElement('a'); a.href = '#contact'; a.dataset.tile = 'yours'; a.append(Object.assign(document.createElement('span'), { textContent: 'This one is waiting for your project' })); li.append(a); $('tiles').append(li); }

// ---------- sizes ----------
const secs = [...document.querySelectorAll('.s')], tiles = [...document.querySelectorAll('[data-tile]')], LAST = secs.length - 1;
const v = { W: 1, H: 1, FH: 1, tall: false, boxes: [] }; // H: the part always on screen on a phone; FH: behind the bars as well
let sharp = 0; const pace = createPace(() => { sharp = 0; }), maxDpr = () => Math.min(devicePixelRatio || 1, 2) * pace.quality;
// a fall draws up to three pictures on top of each other, so a fine screen gets fewer pixels while everything rushes past anyway
const sharpen = (moving) => { const d = maxDpr(), want = moving && d > 1.25 ? Math.max(1.1, d * 0.72) : d; if (want !== sharp) { sharp = want; stage?.resize(v.W, v.FH, want); } };
let dirty = true, text = null, fx = null, sized = '';
function measure() {
  v.W = root.clientWidth; v.H = secs[0].offsetHeight; v.FH = Math.max(v.H, canvas.clientHeight || innerHeight); v.tall = v.W < v.H * 1.02; root.classList.toggle('tall', v.tall);
  v.boxes = tiles.map((t) => { const r = t.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }); sharp = 0; sharpen(false); fx?.resize(); dirty = true; const key = `${v.W} ${v.H}`; if (key !== sized) { sized = key; text?.build(); }
}
addEventListener('resize', () => { clearTimeout(measure.t); measure(); measure.t = setTimeout(measure, 250); });

// ---------- where you are ----------
const pos = { s: 0 }, spot = () => pos.s, fly = { tween: null, leap: null, next: 0, then: null };
// how far past place j you are: below 0 it is still coming, 0 is there, above 0 it is behind you. A leap (from the first
// screen to the last, say) is one fall as well: it goes straight from one to the other and not past everything in between
const past = (j) => { const l = fly.leap; if (!l) return pos.s - j; const k = (pos.s - l[0]) / (l[1] - l[0]); return j === l[0] ? k : j === l[1] ? k - 1 : j < l[0] ? 9 : -9; };
const hand = { x: 0, y: 0, at: -99, seen: false, near: false }, watch = { x: 0, y: 0, until: -9 }, now = () => performance.now() / 1000;
const touch = (e) => { hand.x = e.clientX; hand.y = e.clientY; hand.at = now(); hand.seen = hand.near = true; };
addEventListener('pointermove', touch, { passive: true }); addEventListener('pointerdown', touch, { passive: true }); addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') hand.near = false; }, { passive: true }); addEventListener('pointercancel', () => { hand.near = false; }, { passive: true });
document.addEventListener('mouseleave', () => { hand.seen = hand.near = false; });

const jump = { k: 0 }, dive = { k: 0, id: null, from: null, rect: null, next: 0, dim: 1, t0: 0, up: 0, shade: 1 };
const intro = { on: true, expo: 0, lid: 1, gx: 0, gy: 0, pupil: 1.6, warp: 0, hello: calm ? 1 : 0 }; let ending = null;
const pupil = (j) => (j === 4 ? { x: v.W / 2, y: v.FH * 0.47, half: 1 } : (({ cx, cy, half }) => ({ x: cx, y: cy, half }))(place(secs[j].dataset.eye, v.W, v.H, v.tall)));
const show = stage && createShow({ stage, secs, tiles, byId, v, hand, watch, intro, jump, dive, calm, coarse, film: () => ending }), eyes = show?.eyes || {};

// ---------- one frame ----------
let last = now(), idle = 0, lastS = -1, lastWarp = 0, lastDive = 0, speed = 0;
function frame() {
  requestAnimationFrame(frame); if (document.hidden) return; const t = now(), dt = Math.min(0.05, t - last); if (calm && !dirty && lastS === pos.s && !gsap.globalTimeline.getChildren(false).some((x) => x.isActive())) return;
  const resting = !calm && t - hand.at > 6 && lastS === pos.s && dive.k === 0 && !intro.on && (pos.s === 0 || pos.s > 3.99); if (resting && !dirty && (idle ^= 1)) return; // half the pace while nobody moves
  const real = t - last; last = t; if (dt <= 0) return; const v1 = (pos.s - Math.max(0, lastS)) / dt / (fly.leap ? fly.leap[1] - fly.leap[0] : 1) + (intro.warp - lastWarp) * 7 / dt + (dive.k - lastDive) / dt; speed = calm ? 0 : mix(speed, clamp(v1, -3, 3), Math.min(1, dt * 14)); dirty = false; lastS = pos.s; lastWarp = intro.warp; lastDive = dive.k; if (resting || intro.on) pace.pause(); else if (stage) pace.tick(real);
  sharpen(!!fly.tween || (intro.warp > 0 && intro.on) || (dive.k > 0 && dive.k < 1)); show?.frame(t, dt, pos.s, fly.leap && [fly.leap[0], fly.leap[1], past(fly.leap[0])]); text?.at(past, { gone: dive.k, hello: intro.hello }); text?.spring(dt, pos.s); fx?.frame(t, dt, past, { speed, gone: dive.k, quiet: intro.on }); count();
}
let caught = null, said = 44; // "Now it catches 44." counts with the horses
function count() { if (calm || !fx) return; caught ||= [...document.querySelectorAll('#endurance-recovery .wd')].find((n) => /^44/.test(n.textContent)) || {}; if (fx.got.caught !== said && caught.style) { caught.style.minWidth ||= `${caught.offsetWidth}px`; said = fx.got.caught; caught.textContent = `${said}.`; } }

// ---------- falling ----------
function blinkTo(fn) { // from one project straight to another: a blink
  if (calm || !stage) { fn(); dirty = true; return; } gsap.killTweensOf(jump); gsap.timeline().to(jump, { k: 1, duration: 0.13, ease: 'power2.in' }).add(fn).to(jump, { k: 0, duration: 0.34, ease: 'power2.out' }, '+=0.05');
}
const near = () => clamp(Math.round(pos.s), 0, LAST);
function flyTo(n, from = pos.s) { // from: where the gesture started, when a finger has already pulled you part of the way
  n = clamp(n, 0, LAST); if (fly.leap) { fly.then = n; return; } fly.tween?.kill(); fly.tween = null; const d = Math.abs(n - pos.s); if (d < 1e-4) { pos.s = n; return; } nudge.kill(); if (calm) { pos.s = n; dirty = true; return; }
  const far = d > 1.001, whole = d > 0.97; if (far) { const a = clamp(Math.round(from), 0, LAST); pos.s = a; fly.leap = [Math.min(a, n), Math.max(a, n)]; } watch.until = -9;
  fly.tween = gsap.to(pos, { s: n, duration: whole ? 2.05 : Math.max(0.35, 1.95 * Math.pow(d, 0.75)), ease: whole ? 'fall' : d < 0.45 ? 'power3.out' : 'power2.out', onComplete() { pos.s = n; fly.tween = fly.leap = null; dirty = true; if (fly.then != null) { const q = fly.then; fly.then = null; fly.next = 0; flyTo(q); } else if (fly.next) { const q = fly.next; fly.next = 0; step(q); } } });
}
const jumpTo = (n) => { nudge.kill(); fly.tween?.kill(); fly.tween = fly.leap = fly.then = null; pos.s = n; dirty = true; };
function goTo(id) { const n = id === 'top' ? 0 : secs.findIndex((x) => x.id === id); if (n >= 0 && Math.abs(n - pos.s) > 1e-4) flyTo(n); }
document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (!a || a.getAttribute('href').length < 2) return; e.preventDefault(); goTo(a.getAttribute('href').slice(1)); });
document.getElementById('main').addEventListener('focusin', (e) => { const j = secs.indexOf(e.target.closest('.s')); if (j >= 0 && j !== near() && !fly.tween && !finger.on && e.target.matches(':focus-visible')) flyTo(j); }); // the Tab key travels too
// one notch of a wheel, one flick on a trackpad, one swipe or one key is one fall
function step(d) { if (fly.tween) { const left = Math.abs(fly.tween.vars.s - pos.s); if (left < 0.35) fly.next = d; return; } const n = near() + d; if (n < 0 || n > LAST) { bump(d); return; } flyTo(n); }
const bump = (d) => { if (!calm && text) text.blow(v.W / 2, d > 0 ? v.H * 1.1 : -v.H * 0.1, 900); };
const blocked = (e) => intro.on || root.classList.contains('inside') || e.target.closest?.('dialog, .ask');
let pull = 0, wheelAt = -9, wheelSize = 0, spent = false;
addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.target.closest?.('dialog, .ask') || root.classList.contains('inside')) return; e.preventDefault(); if (intro.on) return;
  const t = e.timeStamp / 1000, w = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * v.H : e.deltaY, size = Math.abs(w);
  if (t - wheelAt > 0.6 || (t - wheelAt > 0.2 && size >= wheelSize) || (spent && !fly.tween && (size > wheelSize * 1.6 + 6 || (size >= wheelSize && size > 60)))) { pull = 0; spent = false; } wheelAt = t; wheelSize = size; if (spent) return; // the tail of a flick is not a new flick
  pull += w; if (Math.abs(pull) > 30) { if (!fly.tween) step(Math.sign(pull)); spent = true; }
}, { passive: false });
addEventListener('keydown', (e) => { if (intro.on || e.target.closest?.('input, textarea, dialog, .ask') || e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'Home') { flyTo(0); return; } if (e.key === 'End') { flyTo(LAST); return; } const d = { ArrowDown: 1, PageDown: 1, ArrowRight: 1, ArrowUp: -1, PageUp: -1, ArrowLeft: -1 }[e.key] || (e.key === ' ' && !e.target.closest?.('button, a') ? (e.shiftKey ? -1 : 1) : 0); if (!d) return; e.preventDefault(); step(d); });
// a finger pulls you in: the letters are already on their way while it moves, and letting go decides
const finger = { on: false, y: 0, x: 0, t: 0, base: 0, moved: false, dy: 0 };
addEventListener('touchstart', (e) => { finger.on = false; if (blocked(e) || e.touches.length > 1 || fly.tween) { return; } const p = e.touches[0]; Object.assign(finger, { on: true, moved: false, x: p.clientX, y: p.clientY, t: e.timeStamp, base: near(), dy: 0 }); nudge.kill(); }, { passive: true });
addEventListener('touchmove', (e) => {
  const p = e.touches[0]; if (p) { hand.x = p.clientX; hand.y = p.clientY; hand.at = now(); hand.seen = true; } if (blocked(e)) return; if (e.cancelable) e.preventDefault(); if (!finger.on) return; const dy = finger.y - p.clientY; if (!finger.moved && Math.abs(dy) < 9) return; finger.moved = true; finger.dy = dy; if (calm) return;
  const d = Math.sign(dy), k = 0.36 * (1 - Math.exp(-Math.abs(dy) / (v.H * 0.42))); pos.s = clamp(finger.base + d * (finger.base + d < 0 || finger.base + d > LAST ? 0 : k), 0, LAST);
}, { passive: false });
const release = (e) => { if (!finger.on) return; finger.on = false; if (!finger.moved) return; const quick = e.timeStamp - finger.t < 320, far = Math.abs(finger.dy) > (quick ? 24 : v.H * 0.11), d = Math.sign(finger.dy); if (far && finger.base + d >= 0 && finger.base + d <= LAST) flyTo(finger.base + d, finger.base); else { if (far) bump(d); flyTo(finger.base); } };
addEventListener('touchend', release); addEventListener('touchcancel', (e) => { finger.dy = 0; release(e); });
// if you do nothing, the page shows you which way is in
const nudge = { tween: null, call: null, left: 3, kill() { this.left = 0; this.call?.kill(); if (this.tween) { this.tween.kill(); this.tween = null; if (!fly.tween && pos.s < 0.14) pos.s = 0; } },
  start() { if (calm || !stage || this.left < 1) return; this.call = gsap.delayedCall(this.left === 3 ? 4 : 6, () => { if (pos.s !== 0 || fly.tween || dive.k > 0 || document.querySelector('dialog[open], .ask.on')) return; this.left--; this.tween = gsap.timeline({ onComplete: () => { this.tween = null; pos.s = 0; this.start(); } }).to(pos, { s: 0.135, duration: 0.85, ease: 'power2.inOut' }).to(pos, { s: 0, duration: 0.9, ease: 'back.out(2.4)', onUpdate: () => { pos.s = Math.max(0, pos.s); } }); }); } };

// ---------- poking an eye ----------
const overEye = (x, y) => { const j = near(); if (Math.abs(pos.s - j) > 0.001 || j === 4 || intro.on || dive.k > 0) return false; const E = pupil(j); return Math.hypot(x - E.x, y - E.y) < E.half * 0.36; };
addEventListener('click', (e) => {
  if (calm || blocked(e) || e.target.closest?.('a, button, .ask') || (finger.moved && e.pointerType !== 'mouse') || !overEye(e.clientX, e.clientY)) return; const j = near(), name = secs[j].dataset.eye, eye = j === 5 ? eyes.yours : eyes[name], t = now(); eye.blink(t); setTimeout(() => eye.blink(now()), 260); fx?.poke(e.clientX, e.clientY, name); text?.blow(e.clientX, e.clientY, 620);
});

// ---------- inside a project ----------
const inside = initInside({ projects, site, calm, root, blinkTo, dive,
  enter(id, done) {
    const l = byId[id], tile = tiles.find((x) => x.dataset.tile === l.eye), i = near(), here = secs[i].dataset.eye === l.eye && i < 4; dive.id = id; dive.t0 = now() - (calm ? 0 : 0.2); dive.up = 0; dive.shade = 1; dirty = true;
    if (here || i !== 4) { dive.from = place(l.eye, v.W, v.H, v.tall); dive.rect = null; } else { const b = v.boxes[tiles.indexOf(tile)]; dive.from = tilePlace(l.eye, b); dive.rect = b; }
    stage?.load(l.eye, v.tall || coarse ? 'mid' : 'big').catch(() => {}); if (calm || !stage) { dive.k = 1; done(); return; } gsap.killTweensOf(dive); gsap.to(dive, { k: 1, duration: 1.15, ease: 'power2.inOut' }); if (dive.rect) gsap.to(dive, { dim: 0.12, duration: 0.5 }); gsap.delayedCall(0.62, done);
  },
  leave(done) { dive.up = 0; if (calm || !stage) { dive.k = 0; done(); dirty = true; return; } gsap.killTweensOf(dive); gsap.to(dive, { shade: 1, duration: 0.2 }); gsap.to(dive, { k: 0, duration: 0.75, ease: 'power2.inOut', onComplete: done }); gsap.to(dive, { dim: 1, duration: 0.5, delay: 0.25 }); },
  swap(id) { dive.id = id; dive.t0 = now(); dive.up = 0; dive.shade = 1; const l = byId[id], j = tiles.findIndex((x) => x.dataset.tile === l.eye); if (near() === 4) { dive.rect = v.boxes[j]; dive.from = tilePlace(l.eye, v.boxes[j]); } else { dive.rect = null; dive.from = place(l.eye, v.W, v.H, v.tall); } stage?.load(l.eye, v.tall || coarse ? 'mid' : 'big').catch(() => {}); dirty = true; },
});
document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-open]'); if (b) inside.open(b.dataset.open); });
initRecruiter({ site, projects, open: (id) => inside.open(id) });
ending = initEnd({ site, motion: { on: !calm, toggle: () => choose(calm) } });
const passages = buildKnowledge(site, projects), index = buildIndex(passages, { ignore: nameWords(site) });
// on Vercel the function sits next to the page; GitHub Pages asks the Vercel one; a dev server has none and quotes instead
const endpoint = !site.askEndpoint || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? null : (location.hostname.endsWith('.github.io') ? site.askHome : '') + site.askEndpoint;
const HINTS = ['Is he looking for a job?', 'How does he stop the model from inventing prices?', 'How did it get from 9 to 44?', 'How does it know which floor?', 'Which project should I look at first?', 'Where does he work now?'];
const ask = initAsk({ index, passages, projects, endpoint, calm, hand, openProject: (id) => inside.open(id), goTo, hint: () => HINTS[near()] });

// ---------- the opening ----------
const boot = $('boot'), arc = boot.querySelectorAll('circle')[1], big = coarse || Math.min(innerWidth, innerHeight) < 700 ? 'mid' : 'big', rest = big === 'big' ? 'mid' : 'small', OTHERS = WARP.slice(1, -1);
let met = false; try { met = sessionStorage.getItem('met') === '1'; sessionStorage.setItem('met', '1'); } catch { /* private window */ }
const deep = /^#(work\/.+|recruiter|contact|wall|ask|ask-tailix|endurance-recovery|fire-smoke)$/.test(location.hash);
function arrive() { // wherever the link pointed
  const h = location.hash; root.classList.add('up'); if (!deep) return; const m = h.match(/^#work\/(.+)$/); if (m) { inside.open(decodeURIComponent(m[1])); return; } if (h === '#ask') { ask.open(); return; } const n = secs.findIndex((x) => x.id === h.slice(1)); if (n >= 0) jumpTo(n);
}
function later() { // the sharper pictures, the shaders and the first drawing of everything that flies, one at a time while nobody waits for them
  if (!stage) return; (async () => { for (const n of ['cat', 'horse', 'lens', 'headlight', 'siren', 'camel', 'button', 'dog']) { await stage.load(n, n in { cat: 1, horse: 1, lens: 1 } ? big : rest).catch(() => {}); dirty = true; } })();
  if (calm) return; const jobs = [...['eye', 'lens', 'thing', 'scene'].map((p) => () => stage.warm(p)), ...show.warm(), ...fx.warm], idleTime = window.requestIdleCallback || ((f) => setTimeout(f, 60)); const next = () => { const j = jobs.shift(); if (!j) return; try { j(); } catch { /* made when it is needed */ } idleTime(next, { timeout: 400 }); }; next();
}
// the headline comes out of the eye, and then the rest of the page
const greet = (d = 0) => { root.classList.add('up'); if (calm) { intro.hello = 1; return; } gsap.to(intro, { hello: 1, duration: 1.7, ease: 'none', delay: d }); gsap.set('.ask-open', { transition: 'none' }); gsap.fromTo('header.top > *', { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.08, delay: d + 0.7, clearProps: 'all' }); gsap.fromTo('.ask-open', { scale: 0 }, { scale: 1, duration: 1.1, ease: 'elastic.out(1, 0.5)', delay: d + 1.1, clearProps: 'all' }); if (!deep) nudge.start(); };

async function open() {
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 900))]); measure();
  text = createText({ secs, v, pupil, calm, flat: () => root.classList.contains('flat'), hand }); text.build(); if (!calm) { fx = createFx({ canvas: $('fx'), v, pupil, hand, watch, coarse }); fx.resize(); if (!coarse) createCursor({ overEye }); }
  const tip = boot.querySelector('p'), quick = met || deep || calm, end = () => { boot.remove(); intro.on = false; dirty = true; };
  if (!stage) { requestAnimationFrame(frame); end(); arrive(); greet(0.1); return; }
  let got = 0, small = 0, ok = false, skip = false; const t0 = now(), least = quick ? 0.25 : 1.3; stage.load('falcon', big, (p) => { got = p; }).then(() => { ok = true; }).catch(() => { ok = true; });
  if (!quick) OTHERS.forEach((n) => stage.load(n, 'small').catch(() => {}).then(() => { small++; }));
  const ready = () => ok && (quick || skip || small >= OTHERS.length || now() - t0 > 4.5), hurry = () => { skip = true; }; ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach((n) => addEventListener(n, hurry, { once: true, passive: true }));
  await new Promise((done) => { let w = 0; const tick = () => { const a = (now() - t0) / least, goal = Math.min(ease(Math.min(1, a)), ready() ? 1 : 0.1 + got * 0.5 + (small / OTHERS.length) * 0.35); w = Math.max(w, mix(w, goal, 0.2)); if (ready() && (skip || (a >= 1 && w > 0.995))) w = 1; arc.setAttribute('stroke-dasharray', `${w * 100} 100`); if (w >= 1) done(); else requestAnimationFrame(tick); }; tick(); });
  if (calm && less && !wish && !q.has('motion') && !deep) await new Promise((done) => { // the device asks for less motion, and this page is made of it: ask, once
    const a = document.createElement('div'); a.className = 'asks'; a.innerHTML = '<p>Your device asks for less motion. This site is made of it.</p>'; const yes = Object.assign(document.createElement('button'), { type: 'button', className: 'btn gold', textContent: 'Show me everything' }), no = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: 'Keep it still' }); yes.addEventListener('click', () => choose(true)); no.addEventListener('click', () => { try { localStorage.setItem('motion', '0'); } catch { /* private window */ } done(); }); const d = document.createElement('div'); d.className = 'do'; d.append(yes, no); a.append(d); tip.remove(); boot.querySelector('svg').style.opacity = 0; boot.append(a); yes.focus({ preventScroll: true });
  });
  const land = () => { Object.assign(intro, { lid: 0, expo: 1, gx: 0, gy: 0, pupil: 1 }); eyes.falcon.held = 0; };
  if (calm) { land(); requestAnimationFrame(frame); later(); end(); arrive(); greet(); return; }
  if (skip || quick) { jump.k = 1; land(); requestAnimationFrame(frame); later(); end(); arrive(); if (pos.s > 0 || dive.id) intro.hello = 1; greet(0.05); gsap.to(jump, { k: 0, duration: 0.42, ease: 'power2.out' }); return; }
  last = now() - 0.016; frame();
  // the circle was the ring around an eye; it looks at you, and then you fall through all nine of them
  const r = show.ring(), svg = boot.querySelector('svg'); boot.style.background = 'none'; tip.style.animation = 'none'; tip.style.opacity = 1; boot.querySelector('circle').style.opacity = 0;
  const tl = gsap.timeline({ onComplete() { end(); later(); } });
  tl.to(arc, { strokeWidth: r * 0.2, duration: 0.55, ease: 'power3.inOut' }, 0).to(svg, { scaleX: 1.04, scaleY: 0.96, y: r * 0.047, transformOrigin: '0 0', duration: 0.55, ease: 'power3.inOut' }, 0).to(intro, { expo: 1, duration: 0.85, ease: 'power1.in' }, 0.3).to(svg, { opacity: 0, duration: 0.45, ease: 'power1.inOut' }, 0.55)
    .to(intro, { lid: 0.62, duration: 0.3, ease: 'power2.out' }, 1.2).to(intro, { lid: 0, duration: 0.24, ease: 'power3.out' }, 1.58).to(intro, { pupil: 0.9, duration: 0.4 }, 1.6)
    .set(intro, { gx: -0.4, gy: 0.05 }, 1.85).set(intro, { gx: 0.34, gy: 0.02 }, 2.08).set(intro, { gx: 0, gy: 0 }, 2.32).to(intro, { pupil: 1.75, duration: 0.4, ease: 'power2.in' }, 2.3)
    .to(intro, { warp: 1, duration: 3.3, ease: 'sine.inOut' }, 2.4).to(tip, { opacity: 0, duration: 0.3 }, 4.4).add(() => greet(0), 5.15);
  const cut = () => { if (!intro.on) return; tl.kill(); boot.style.pointerEvents = 'none'; tip.style.opacity = 0; svg.style.opacity = 0; gsap.timeline().to(jump, { k: 1, duration: 0.1 }).add(() => { land(); const was = root.classList.contains('up'); end(); later(); if (!was) greet(0); }).to(jump, { k: 0, duration: 0.36, ease: 'power2.out' }, '+=0.04'); };
  ['pointerdown', 'keydown', 'wheel'].forEach((n) => addEventListener(n, cut, { once: true, passive: true })); if (skip) cut();
}
open();
if (import.meta.env.DEV || q.has('debug')) window.__site = { stage, intro, dive, jump, eyes, spot, goTo, inside, ask, pos, fly, step, jumpTo, get fx() { return fx; }, get text() { return text; }, get quality() { return pace.quality; } };
