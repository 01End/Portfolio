// ------------------------------------------------------------------
// The front page. Six screens and one canvas behind them: the place you
// have scrolled to decides which eye is open, and scrolling on closes it.
// Words come from index.html and src/data; the drawing is in src/eye.
// ------------------------------------------------------------------
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import '@fontsource-variable/alexandria/index.css'; // Arabic
import './styles/site.css';
import gsap from 'gsap';

import { site } from './data/site.js';
import { projects } from './data/projects.js';
import { LINES, byId } from './data/projects-eyes.js';
import { buildIndex, buildKnowledge, nameWords } from './js/knowledge.js';
import { createStage } from './eye/stage.js';
import { EYES } from './eye/eyes.js';
import { living, clamp, mix, ease } from './eye/living.js';
import { place, tilePlace, mirrored, scenePlace, FADE } from './eye/layout.js';
import { initInside } from './site/inside.js';
import { initRecruiter } from './site/recruiter.js';
import { initAsk } from './site/ask.js';
import { initEnd } from './site/end.js';

const $ = (id) => document.getElementById(id), root = document.documentElement, q = new URLSearchParams(location.search);
// ?motion=0 gives the still version, and so does a system that asks for less motion
const calm = q.get('motion') === '0' || matchMedia('(prefers-reduced-motion: reduce)').matches;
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
const secs = [...document.querySelectorAll('.s')], tiles = [...document.querySelectorAll('[data-tile]')];
let W = 1, H = 1, FH = 1, tall = false, tops = [], boxes = [], quality = 1; // H: the part always on screen on a phone; FH: with the bars away
const maxDpr = () => Math.min(devicePixelRatio || 1, 2) * quality;
function measure() {
  W = root.clientWidth; H = secs[0].offsetHeight; FH = Math.max(H, canvas.clientHeight || innerHeight); tall = W < H * 1.02; root.classList.toggle('tall', tall);
  tops = secs.map((s) => s.offsetTop); const wall = secs[4].getBoundingClientRect(); boxes = tiles.map((t) => { const r = t.getBoundingClientRect(); return { x: r.left - wall.left, y: r.top - wall.top, w: r.width, h: r.height }; });
  stage?.resize(W, FH, maxDpr()); dirty = true;
}
let dirty = true;
addEventListener('resize', measure);
const spot = () => { const y = scrollY; let i = 0; while (i < tops.length - 2 && y >= tops[i + 1]) i++; return clamp(i + (y - tops[i]) / Math.max(1, tops[i + 1] - tops[i]), 0, tops.length - 1); };

// ---------- what the eyes look at ----------
const hand = { x: 0, y: 0, at: -99, seen: false }; const now = () => performance.now() / 1000;
const touch = (e) => { hand.x = e.clientX; hand.y = e.clientY; hand.at = now(); hand.seen = true; };
addEventListener('pointermove', touch, { passive: true }); addEventListener('pointerdown', touch, { passive: true });
addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) touch(t); }, { passive: true });
document.addEventListener('mouseleave', () => { hand.seen = false; });
let glance = { el: null, until: 0, next: 5 };
function look(t, cx, cy, el) {
  const fresh = hand.seen && t - hand.at < (coarse ? 1.3 : 2.8);
  if (fresh) { glance.next = t + 1.2; return [(hand.x - cx) / Math.max(W, FH) * 1.5, -(hand.y - cy) / Math.max(W, FH) * 1.5]; }
  if (el && t > glance.next) { glance.el = el; glance.until = t + 0.85; glance.next = t + 6.5; } // people look where eyes look
  if (glance.el && glance.el === el && t < glance.until) { const r = el.getBoundingClientRect(); return [(r.left + r.width / 2 - cx) / Math.max(W, FH) * 1.9, -(r.top + r.height / 2 - cy) / Math.max(W, FH) * 1.9]; }
  if (hand.seen && !coarse) return [(hand.x - cx) / Math.max(W, FH) * 1.5, -(hand.y - cy) / Math.max(W, FH) * 1.5];
  return [0, 0]; // at you
}
const eyes = {}; Object.keys(EYES).forEach((n, i) => { eyes[n] = living(n, { calm, seed: i }); }); eyes.yours = living('falcon', { calm, seed: 11 });
const light = [1, 1], par = [0, 0];

// ---------- drawing ----------
const full = () => ({ x: 0, y: 0, w: W, h: FH }), lerpRect = (a, b, k) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k) });
function opts(e, L, extra) { return { cx: L.cx, cy: L.cy, half: L.half, gaze: e.gaze, lid: e.lid, pupil: e.pupil, gain: EYES[e.name].expo || 1, light: EYES[e.name].lamp ? [light[0], light[1] * e.lamp] : light, par: [par[0] + e.gaze[0] * 0.03, par[1] + e.gaze[1] * 0.03], expo: 1.16, sceneWidth: 640, spin: !calm, ...extra }; }
// between two screens the animal blinks first, then the screen itself, for a moment
const lidAt = (t) => (t < 0.5 ? ease((t - 0.1) / 0.28) : 1 - ease((t - 0.6) / 0.28)), shutAt = (t) => (t < 0.5 ? ease((t - 0.3) / 0.17) : 1 - ease((t - 0.53) / 0.17));

const jump = { k: 0 }, dive = { k: 0, id: null, from: null, rect: null, next: 0, dim: 1 };
const intro = { on: true, expo: 0, lid: 1, cam: 0, gx: 0, gy: 0, pupil: 1.6 };

function drawIntro(t, dt) {
  const e = eyes.falcon, r = ring(), L0 = { cx: W / 2, cy: innerHeight / 2, half: r / 0.3255 }, L1 = place('falcon', W, H, tall), k = intro.cam, L = { cx: mix(L0.cx, L1.cx, k), cy: mix(L0.cy, L1.cy, k), half: L0.half * Math.pow(L1.half / L0.half, k) }, f = FADE[tall ? 'tall' : 'wide'];
  e.held = intro.lid; e.want = intro.pupil; e.update(dt, t, [intro.gx, intro.gy], { sleepy: 99 });
  stage.eye('falcon', full(), opts(e, L, { fade: [f[0], f[1], mix(f[2] - 1.1, f[2], k), mix(f[3] - 1.1, f[3], k)], expo: 1.16 * intro.expo, shut: jump.k, lid: Math.max(intro.lid, e.lid) }), t);
}
const ring = () => Math.min(W * 0.3, innerHeight * 0.24, 210);

function drawEye(i, t, dt, shut, lid, push) { // one of the four big ones
  const name = secs[i].dataset.eye, e = eyes[name], L = place(name, W, H, tall), sec = secs[i]; e.held = calm ? 0 : lid; e.want = 1;
  const cta = sec.querySelector('[data-look]'); e.update(dt, t, look(t, L.cx, L.cy, cta)); if (hand.seen && Math.hypot(hand.x - L.cx, hand.y - L.cy) < L.half * 0.45) e.want = 1.32;
  stage.eye(name, full(), opts(e, { ...L, half: L.half * push }, { fade: FADE[tall ? 'tall' : 'wide'], shut: Math.max(calm ? 0 : shut, jump.k), expo: calm ? 1.16 * (1 - shut) : 1.16 }), t);
}
let ending = null;
const ORDER = [3, 0, 6, 1, 7, 4, 2, 5]; // the order they wake up in, and go to sleep in
function drawWall(t, dt, wake, sleep, shut) {
  boxes.forEach((b, j) => {
    const last = j === 8, name = last ? 'falcon' : tiles[j].dataset.tile, e = last ? eyes.yours : eyes[name], n = last ? 8 : ORDER[j], L = tilePlace(name, b), hot = tiles[j].matches(':hover, :focus-visible');
    const open = last ? 0 : ease((wake - n * 0.06) / 0.4) * (1 - ease((sleep - n * 0.045) / 0.16)); e.held = calm ? 0 : 1 - open; if (last) e.held = 1; e.want = hot ? 1.4 : 1;
    e.update(dt, t + j * 0.02, look(t, L.cx, L.cy, null)); if (dive.k > 0 && dive.id && byId[dive.id].eye === name && !last) return;
    const zoom = 1 + (e.zoom = mix(e.zoom || 0, hot ? 0.1 : 0, Math.min(1, dt * 9))); stage.eye(name, b, opts(e, { ...L, half: L.half * zoom }, { fade: [0, 1, -0.55, 0.42], shut: Math.max(shut, jump.k), expo: (last ? 0.75 : 1.16) * mix(calm ? 1 : 0.22, 1, last ? 1 : open) * dive.dim, sceneWidth: 256, sceneFps: coarse ? 7 : 12, sceneTime: calm ? 3.2 : t + j * 1.7, lid: last ? 1 : e.lid }), t);
  });
}
function drawEnd(t, dt, k) { // the ninth eye opens and comes to you
  const e = eyes.yours; e.mine = mix(e.mine || 0, ending?.film ? 1 : 0, Math.min(1, dt * 3)); const b = boxes[8], L0 = tilePlace('falcon', b), L1 = place('falcon', W, H, tall), g = ease((k - 0.42) / 0.5), r = lerpRect(b, full(), g), f = FADE[tall ? 'end' : 'wide'], o = ease((k - 0.3) / 0.28);
  e.held = 1 - o; e.want = mix(1, 1.62, ease((k - 0.7) / 0.3)); const L = { cx: mix(L0.cx, L1.cx, g), cy: mix(L0.cy, L1.cy, g), half: L0.half * Math.pow(L1.half / L0.half, g) }; const cta = secs[5].querySelector('[data-look]'); e.update(dt, t, k > 0.98 ? look(t, L.cx, L.cy, cta) : [0, 0]);
  stage.eye('falcon', r, opts(e, L, { fade: [mix(0, f[0], g), mix(1, f[1], g), mix(-0.55, f[2], g), mix(0.42, f[3], g)], shut: jump.k, expo: mix(0.75, 1.16, o) * (1 - e.mine) }), t);
}

// going in through the pupil: the reflection grows until it is the room you are in
function drawDive(t, dt) {
  const l = byId[dive.id], name = l.eye, e = eyes[name], k = dive.k, F = scenePlace(W, H, tall), m = mirrored(name), h1 = F.w / m.w, h = dive.from.half * Math.pow(h1 / dive.from.half, k), p = ease(k), rx = mix(dive.from.cx + m.x * dive.from.half, F.cx, p), ry = mix(dive.from.cy - m.y * dive.from.half, F.cy, p), a = ease((k - 0.42) / 0.34);
  const r = dive.rect ? lerpRect(dive.rect, full(), ease(k / 0.45)) : full(), f0 = FADE[tall ? 'tall' : 'wide'], f1 = FADE[tall ? 'tallScene' : 'wideScene'];
  if (a < 1) { e.held = 0; e.want = 1 + 0.5 * p; e.update(dt, t, [0, 0], { sleepy: 99 }); stage.eye(name, r, opts(e, { cx: rx - m.x * h, cy: ry + m.y * h, half: h }, { gaze: [e.gaze[0] * (1 - p), e.gaze[1] * (1 - p)], fade: dive.rect ? [f0[0], f0[1], f0[2] - 1.1 * (1 - ease(k / 0.45)), f0[3] - 1.1 * (1 - ease(k / 0.45))] : f0, sceneTime: t - dive.t0, sceneWidth: 640, expo: 1.16 }), t); }
  if (a > 0) stage.flat(EYES[name].scene, r, { cx: rx + par[0] * 260 * a, cy: ry - par[1] * 260 * a - dive.up, w: m.w * h * (1 + 0.012 * Math.sin(t * 0.4)), alpha: a, fade: [f1[0], f1[1], mix(-1, f1[2], a), mix(-0.6, f1[3], a)], expo: 1.25 * dive.shade, shut: dive.next, sceneTime: calm ? 5.4 : t - dive.t0, sceneWidth: Math.min(1200, Math.round(F.w * stage.dpr / 300) * 300) }, t);
}

let last = now(), slow = 0, frames = 0, idle = 0, lastS = -1;
function frame() {
  requestAnimationFrame(frame); if (!stage || document.hidden) return; const t = now(), dt = Math.min(0.05, t - last); if (calm && !dirty && lastS === scrollY && !gsap.globalTimeline.getChildren(false).some((x) => x.isActive())) return;
  if (!calm && t - hand.at > 6 && lastS === scrollY && dive.k === 0 && !intro.on && (idle ^= 1)) return; // half the pace while nobody moves
  dirty = false; lastS = scrollY; const real = t - last; last = t; tune(real);
  const hx = hand.seen ? clamp(hand.x / W * 2 - 1, -1, 1) : 0, hy = hand.seen ? clamp(1 - hand.y / FH * 2, -1, 1) : 0, w = Math.min(1, dt * 3.5); light[0] += (1 - hx * 0.42 - light[0]) * w; light[1] += (1 + hx * 0.42 - light[1]) * w; par[0] += (hx * 0.022 - par[0]) * w; par[1] += (hy * 0.018 - par[1]) * w; if (calm) { light[0] = light[1] = 1; par[0] = par[1] = 0; }
  const s = spot(), i = Math.min(4, Math.floor(s)), k = s - i; stage.clear();
  if (intro.on) drawIntro(t, dt);
  else if (dive.k >= 1) drawDive(t, dt);
  else {
    if (i < 3) { const u = shutAt(k), l = lidAt(k); if (k < 0.5) drawEye(i, t, dt, u, l, 1 + 0.16 * ease(k * 2)); else drawEye(i + 1, t, dt, u, l, 1.16 - 0.16 * ease(k * 2 - 1)); } else if (i === 3) { const u = shutAt(k); if (k < 0.5) drawEye(3, t, dt, u, lidAt(k), 1 + 0.16 * ease(k * 2)); else drawWall(t, dt, (k - 0.52) / 0.48 * 1.0, 0, calm ? 0 : u); } else if (k <= 0) drawWall(t, dt, 1, 0, 0); else { if (k < 0.97) drawWall(t, dt, 1, k / 0.9, 0); drawEnd(t, dt, k); }
    if (dive.k > 0) drawDive(t, dt);
  }
  for (let j = 0; j < secs.length; j++) { const d = Math.abs(s - j), o = intro.on ? 1 : 1 - ease((d - 0.03) / 0.2); if (secs[j].o !== o) { secs[j].o = o; secs[j].style.setProperty('--o', o.toFixed(3)); } }
}
// a slow phone gets fewer pixels, not fewer frames
function tune(real) { if (intro.on || real > 0.3) return; frames++; if (real > 0.026) slow++; if (frames === 50) { if (slow > 30 && quality > 0.45) { quality *= 0.78; stage.resize(W, FH, maxDpr()); } frames = slow = 0; } }

// ---------- moving about ----------
function blinkTo(fn) { // every jump on this page is a blink
  if (calm || !stage) { fn(); dirty = true; return; } gsap.killTweensOf(jump); gsap.timeline().to(jump, { k: 1, duration: 0.13, ease: 'power2.in' }).add(fn).to(jump, { k: 0, duration: 0.34, ease: 'power2.out' }, '+=0.05');
}
const jumpTo = (y) => { root.style.scrollBehavior = 'auto'; scrollTo(0, y); };
function goTo(id) { const n = id === 'top' ? secs[0] : document.getElementById(id); if (!n) return; const y = n.classList.contains('s') ? n.offsetTop : 0; if (Math.abs(y - scrollY) < 4) return; blinkTo(() => jumpTo(y)); }
document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a || a.getAttribute('href').length < 2) return; e.preventDefault(); goTo(a.getAttribute('href').slice(1)); });
// one notch of a wheel, one flick on a trackpad or one key is one screen. The page moves there slowly enough to see the blink.
const ride = { on: false, y: 0 };
function step(d) {
  const i = clamp(Math.round(spot()) + d, 0, secs.length - 1); if (ride.on || jump.k > 0.02 || Math.abs(tops[i] - scrollY) < 4) return; if (calm) { jumpTo(tops[i]); return; }
  ride.on = true; ride.y = scrollY; root.style.scrollSnapType = 'none'; gsap.to(ride, { y: tops[i], duration: 1.15, ease: 'sine.inOut', onUpdate: () => jumpTo(ride.y), onComplete: () => { root.style.scrollSnapType = ''; ride.on = false; } });
}
let pull = 0, wheelAt = -9, wheelSize = 0, spent = false;
addEventListener('wheel', (e) => {
  if (e.ctrlKey || e.target.closest?.('dialog, .ask') || root.classList.contains('inside')) return; e.preventDefault(); if (intro.on) return;
  const t = e.timeStamp / 1000, v = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * H : e.deltaY, size = Math.abs(v);
  if (t - wheelAt > 0.6 || (t - wheelAt > 0.2 && size >= wheelSize) || (spent && !ride.on && (size > wheelSize * 1.6 + 6 || (size >= wheelSize && size > 60)))) { pull = 0; spent = false; } wheelAt = t; wheelSize = size; if (spent) return; // the tail of a flick is not a new flick
  pull += v; if (Math.abs(pull) > 30) { step(Math.sign(pull)); spent = true; }
}, { passive: false });
addEventListener('keydown', (e) => { if (e.target.closest('input, textarea, dialog, .ask') || e.altKey || e.ctrlKey || e.metaKey) return; const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key] || (e.key === ' ' && !e.target.closest('button, a') ? (e.shiftKey ? -1 : 1) : 0); if (!d) return; e.preventDefault(); step(d); });

// ---------- inside a project ----------
dive.t0 = 0; dive.up = 0; dive.shade = 1;
const inside = initInside({ projects, site, calm, root, blinkTo, dive,
  enter(id, done) {
    const l = byId[id], tile = tiles.find((x) => x.dataset.tile === l.eye), i = Math.round(spot()), here = secs[i].dataset.eye === l.eye && i < 4; dive.id = id; dive.t0 = now() - (calm ? 0 : 0.2); dive.up = 0; dive.shade = 1; dirty = true;
    if (here || i !== 4) { dive.from = place(l.eye, W, H, tall); dive.rect = null; } else { const b = boxes[tiles.indexOf(tile)]; dive.from = tilePlace(l.eye, b); dive.rect = b; }
    stage?.load(l.eye, tall || coarse ? 'mid' : 'big').catch(() => {}); if (calm || !stage) { dive.k = 1; done(); return; } gsap.killTweensOf(dive); gsap.to(dive, { k: 1, duration: 1.15, ease: 'power2.inOut' }); if (dive.rect) gsap.to(dive, { dim: 0.12, duration: 0.5 }); gsap.delayedCall(0.62, done);
  },
  leave(done) { dive.up = 0; if (calm || !stage) { dive.k = 0; done(); dirty = true; return; } gsap.killTweensOf(dive); gsap.to(dive, { shade: 1, duration: 0.2 }); gsap.to(dive, { k: 0, duration: 0.75, ease: 'power2.inOut', onComplete: done }); gsap.to(dive, { dim: 1, duration: 0.5, delay: 0.25 }); },
  swap(id) { dive.id = id; dive.t0 = now(); dive.up = 0; dive.shade = 1; const l = byId[id], j = tiles.findIndex((x) => x.dataset.tile === l.eye); if (Math.round(spot()) === 4) { dive.rect = boxes[j]; dive.from = tilePlace(l.eye, boxes[j]); } else { dive.rect = null; dive.from = place(l.eye, W, H, tall); } stage?.load(l.eye, tall || coarse ? 'mid' : 'big').catch(() => {}); dirty = true; },
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) inside.open(b.dataset.open); });
initRecruiter({ site, projects, open: (id) => inside.open(id) });
ending = initEnd({ site });
const passages = buildKnowledge(site, projects), index = buildIndex(passages, { ignore: nameWords(site) });
// on Vercel the function sits next to the page; GitHub Pages asks the Vercel one; a dev server has none and quotes instead
const endpoint = !site.askEndpoint || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? null : (location.hostname.endsWith('.github.io') ? site.askHome : '') + site.askEndpoint;
const HINTS = ['Is he looking for a job?', 'How does he stop the model from inventing prices?', 'How did it get from 9 to 44?', 'How does it know which floor?', 'Which project should I look at first?', 'Where does he work now?'];
const ask = initAsk({ index, passages, projects, endpoint, calm, hand, openProject: (id) => inside.open(id), goTo, hint: () => HINTS[Math.round(spot())] });

// ---------- the opening ----------
const boot = $('boot'), arc = boot.querySelectorAll('circle')[1], big = coarse || Math.min(innerWidth, innerHeight) < 700 ? 'mid' : 'big', rest = big === 'big' ? 'mid' : 'small';
let met = false; try { met = sessionStorage.getItem('met') === '1'; sessionStorage.setItem('met', '1'); } catch { /* private window */ }
const deep = /^#(work\/.+|recruiter|contact|wall|ask|ask-tailix|endurance-recovery|fire-smoke)$/.test(location.hash);
function arrive() { // wherever the link pointed
  const h = location.hash; root.classList.add('up'); if (!deep) return; const m = h.match(/^#work\/(.+)$/); if (m) { inside.open(decodeURIComponent(m[1])); return; } if (h === '#ask') { ask.open(); return; } const n = document.getElementById(h.slice(1)); if (n?.classList.contains('s')) jumpTo(n.offsetTop);
}
function later() { if (!stage) return; (async () => { for (const n of ['cat', 'horse', 'lens']) await stage.load(n, big).catch(() => {}); for (const n of ['headlight', 'siren', 'camel', 'button', 'dog']) await stage.load(n, rest).catch(() => {}); dirty = true; })(); ['eye', 'lens', 'thing', 'scene'].forEach((p, i) => setTimeout(() => { try { stage.warm(p); } catch { /* shown when used */ } }, 300 + i * 160)); }
const rise = (d = 0) => { if (calm) return; gsap.fromTo('.hero h1 span', { yPercent: 70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.75, ease: 'power3.out', stagger: 0.075, delay: d, clearProps: 'all' }); gsap.fromTo('.hero .say > p, .hero .do, .hero .cue, header.top > *, .ask-open', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', stagger: 0.06, delay: d + 0.28, clearProps: 'all' }); };

async function open() {
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 900))]); measure();
  const quick = met || deep || calm, end = () => { boot.remove(); intro.on = false; };
  if (!stage) { arrive(); end(); return; }
  let got = 0, ok = false, skip = false; const t0 = now(), least = quick ? 0.25 : 1.25; stage.load('falcon', big, (p) => { got = p; }).then(() => { ok = true; }).catch(() => { ok = true; });
  const tip = boot.querySelector('p'), hurry = () => { skip = true; }; ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach((n) => addEventListener(n, hurry, { once: true, passive: true }));
  await new Promise((done) => { let v = 0; const tick = () => { const a = (now() - t0) / least, goal = Math.min(ease(Math.min(1, a)), ok ? 1 : 0.12 + got * 0.8); v = Math.max(v, mix(v, goal, 0.22)); if (ok && (skip || (a >= 1 && v > 0.995))) v = 1; arc.setAttribute('stroke-dasharray', `${v * 100} 100`); if (v >= 1) done(); else requestAnimationFrame(tick); }; tick(); });
  requestAnimationFrame(frame); later();
  const land = () => { Object.assign(intro, { cam: 1, lid: 0, expo: 1, gx: 0, gy: 0, pupil: 1 }); eyes.falcon.held = 0; };
  if (calm) { land(); arrive(); end(); dirty = true; return; }
  if (skip || quick) { jump.k = 1; land(); arrive(); end(); rise(0.1); gsap.to(jump, { k: 0, duration: 0.42, ease: 'power2.out' }); return; }
  // the circle was the ring around an eye
  const r = ring(), svg = boot.querySelector('svg'), dark = boot.querySelector('circle'); boot.style.background = 'none'; tip.style.animation = 'none'; tip.style.opacity = 1;
  const tl = gsap.timeline({ onComplete: end }); dark.style.opacity = 0;
  tl.to(arc, { attr: { 'stroke-width': r * 0.2 }, duration: 0.62, ease: 'power3.inOut' }, 0).to(svg, { scaleX: 1.04, scaleY: 0.96, y: r * 0.047, transformOrigin: '0 0', duration: 0.62, ease: 'power3.inOut' }, 0).to(intro, { expo: 1, duration: 1.0, ease: 'power1.in' }, 0.38).to(svg, { opacity: 0, duration: 0.55, ease: 'power1.inOut' }, 0.62)
    .to(intro, { lid: 0.62, duration: 0.42, ease: 'power2.out' }, 1.52).to(intro, { lid: 0.72, duration: 0.18 }, 1.98).to(intro, { lid: 0, duration: 0.3, ease: 'power3.out' }, 2.18).to(intro, { pupil: 1, duration: 0.7 }, 2.2)
    .set(intro, { gx: -0.42, gy: 0.05 }, 2.62).set(intro, { gx: 0.36, gy: 0.02 }, 3.02).set(intro, { gx: 0, gy: 0 }, 3.4).add(() => eyes.falcon.blink(now()), 3.62).to(tip, { opacity: 0, duration: 0.3 }, 3.4)
    .to(intro, { cam: 1, duration: 1.0, ease: 'power3.inOut' }, 3.72).add(() => { root.classList.add('up'); rise(0.1); }, 4.05);
  const cut = () => { if (!intro.on) return; tl.kill(); tip.style.opacity = 0; svg.style.opacity = 0; gsap.timeline().to(jump, { k: 1, duration: 0.1 }).add(() => { land(); const was = root.classList.contains('up'); root.classList.add('up'); end(); if (!was) rise(0); }).to(jump, { k: 0, duration: 0.36, ease: 'power2.out' }, '+=0.04'); };
  ['pointerdown', 'keydown', 'wheel'].forEach((n) => addEventListener(n, cut, { once: true, passive: true })); if (skip) cut();
}
open();
if (import.meta.env.DEV || q.has('debug')) window.__site = { stage, intro, dive, jump, eyes, spot, goTo, inside, ask, get quality() { return quality; } };
