// ------------------------------------------------------------------
// Lab 1: horses that learn to run. A herd runs on a champion's brain over
// ground you can drag into hills. Change the ground and a worker trains the
// herd on it at once; wipe the brain and it evolves a new one from nothing.
// Either way the herd runs on the latest attempt. The sun stands for how well
// they do: it sinks when they are beaten and rises as they learn.
// ------------------------------------------------------------------
import { createHorse, stepHorse, createLearner, N_IN, N_HID, N_OUT, N_W } from './horse-sim.js';
import { pathHorse, strokeHair } from './horse-figure.js';
import { groundFrom, settle, STEEP } from './ground.js';
import champion from '../../data/horse.json';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const N = 180; // ground samples

export function initRun({ reduced }) {
  const sec = $('lab'), cv = $('run-c'), g = cv.getContext('2d'), say = $('run-say');
  const champ = Float64Array.from(champion.w);
  let W = 0, Hh = 0, headB = 0, dpr = 1, ppm = 90, LEN = 20, baseY = 0;
  const heights = new Float32Array(N);
  let ground = groundFrom(heights, LEN);
  let mode = 'champ', brain = champ, gen = champion.gen, best = 0, clear = 1, training = false, before = 0, curve = [], noise = 0;
  const lanes = []; // back to front
  let crew = []; // the workers that train
  const dust = [];
  let sun = 1, sunTo = 1, tries = 0, said = '', visible = false, raf = 0, last = 0, acc = 0, colors = {}, asked = false;

  const rolling = () => { for (let i = 0; i < N; i++) { const u = (i / N) * 2 * Math.PI; heights[i] = 0.16 * Math.sin(2 * u + 0.6) + 0.07 * Math.sin(5 * u); } };
  rolling();

  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; Hh = cv.clientHeight;
    if (!W || !Hh) return;
    cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
    ppm = clamp(Math.min(W / 13, Hh / 7.6), 46, 118);
    const old = LEN; LEN = W / ppm + 5; // 5 m off screen, so a horse leaves before it comes back
    ground = groundFrom(heights, LEN); if (old !== LEN && crew.length) tell({ heights, length: LEN });
    lanes.forEach((l) => { l.h.q[0] *= LEN / old; });
    headB = sec.querySelector('.run-head').offsetHeight + 18; // the sun never rises into the text on a phone
    baseY = Hh - $('run-bar').offsetHeight - ppm * 0.42;
    readColors();
  }
  function readColors() { const c = getComputedStyle(sec); for (const k of ['sky', 'sun', 'near', 'mid', 'far', 'leg', 'soil', 'soil2', 'soil3']) colors[k] = c.getPropertyValue(`--run-${k}`).trim(); }

  // each runner gets its own copy of the brain with a little noise, so no two run alike
  function brainFor(i) {
    const w = Float64Array.from(brain), s = noise * (i ? 1 : 0);
    if (s) for (let k = 0; k < N_W; k++) w[k] += s * (Math.random() + Math.random() + Math.random() - 1.5) * 1.6;
    return w;
  }
  const COUNT = () => (W < 700 ? 3 : 5);
  function spawn(l, i, x) {
    l.h = createHorse(x, ground, mode === 'champ' ? 2.4 : 0); l.w = brainFor(i); l.age = 0; l.down = 0; l.mark = undefined; l.markT = 0; l.h.phase = i * 1.3; l.born = performance.now();
  }
  function herd() {
    lanes.length = 0;
    const n = COUNT();
    for (let i = n - 1; i >= 0; i--) { const l = { i, depth: i ? ((i + 1) >> 1) / Math.ceil(n / 2) : 0 }; spawn(l, i, mode === 'champ' ? (LEN * (0.62 - i * 0.17) + LEN) % LEN : 1.6 + ((i * 2.1) % (LEN * 0.45))); lanes.push(l); }
    lanes.sort((a, b) => b.depth - a.depth);
  }

  function stepAll() {
    for (const l of lanes) {
      const { h } = l;
      if (l.down) { l.down += 1 / 60; if (l.down > (mode === 'learn' || training ? 0.9 : 1.6)) spawn(l, l.i, mode === 'learn' ? 1.4 + Math.random() * LEN * 0.4 : training ? h.q[0] - 3.2 : -2); else { stepLimp(l); } continue; }
      const was = [h.contact[0], h.contact[1], h.contact[2], h.contact[3]];
      stepHorse(h, l.w, ground);
      l.age += 1 / 60;
      for (let k = 0; k < 4; k++) if (h.contact[k] > 0.5 && !was[k] && h.v[0] > 2 && dust.length < 160) {
        const A = h.q[3 + k * 2], B = h.q[4 + k * 2], x = h.q[0] + (k < 2 ? 0.53 : -0.53) + 0.6 * Math.sin(A) + 0.72 * Math.sin(B);
        for (let d = 0; d < 3; d++) dust.push({ x, y: ground(x), vx: -0.6 - Math.random() * 1.4, vy: 0.5 + Math.random() * 1.5, t: 0, r: 0.018 + Math.random() * 0.03, l });
      }
      if (h.fallen) l.down = 0.001;
      if (mode === 'champ') { // a horse that cannot get up a hill backs off and tries again, with whatever the herd has learned since
        if (l.age - (l.markT ?? 0) > 2.2) { if (l.mark !== undefined && Math.abs(h.dist - l.mark) < 1.2) spawn(l, l.i, h.q[0] - 3.2); l.mark = h.dist; l.markT = l.age; }
      }
      if (h.q[0] > LEN - 2.4) { h.q[0] -= LEN; h.x0 -= LEN; if (mode === 'learn') l.w = brainFor(l.i); }
      if (mode === 'learn' && l.age > 9) spawn(l, l.i, 1.4 + Math.random() * LEN * 0.35); // try again with what has been learned since
    }
    for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.t += 1 / 60; d.vy -= 5 / 60; d.x += d.vx / 60; d.y = Math.max(ground(d.x), d.y + d.vy / 60); if (d.t > 0.7) dust.splice(i, 1); }
  }
  const still = new Float64Array(N_W);
  function stepLimp(l) { const f = l.h.fallen; stepHorse(l.h, still, ground); l.h.fallen = f; }

  // ---- drawing ----
  const Y = (y, depth) => baseY - y * ppm - depth * ppm * 0.62;
  function drawGround(depth, fill) {
    g.fillStyle = fill; g.beginPath(); g.moveTo(-2, Hh + 2);
    for (let px = -2; px <= W + 6; px += 6) g.lineTo(px, Y(ground(px / ppm), depth) + 1);
    g.lineTo(W + 6, Hh + 2); g.fill();
  }
  function drawHorse(l, t) {
    const { h } = l, front = l.depth === 0, tone = front ? colors.near : l.depth < 0.7 ? colors.mid : colors.far;
    g.save();
    g.globalAlpha = l.down ? clamp(1.6 - l.down * 1.4, 0, 1) : clamp((performance.now() - l.born) / 260, 0, 1);
    g.translate(0, Y(0, l.depth)); g.scale(ppm, -ppm);
    g.fillStyle = front ? colors.leg : tone; if (!front) g.globalAlpha *= 0.72; pathHorse(g, h.q, 'far'); g.fill(); if (!front) g.globalAlpha /= 0.72;
    g.strokeStyle = g.fillStyle = tone; strokeHair(g, h.q, t + l.i, h.v[0]);
    pathHorse(g, h.q); g.fill();
    g.restore();
  }
  // the leader's brain, live: 33 inputs, 16 neurons for each side of the body, 8 muscles
  function drawBrain(l, x, y, w, hh) {
    if (!l) return;
    const px = [x, x + w * 0.52, x + w], n = [N_IN, N_HID * 2, N_OUT * 2], v = [l.h.obs[0], [...l.h.hid[0], ...l.h.hid[1]], [...l.h.out[0], ...l.h.out[1]]];
    const at = (L, i) => y + (hh * (i + 0.5)) / n[L];
    g.lineWidth = 1;
    for (let s = 0; s < 2; s++) for (let j = 0; j < N_HID; j++) for (let i = 0; i < N_IN; i++) { const q = l.w[j * N_IN + i] * l.h.obs[s][i], a = Math.abs(q); if (a < 0.24) continue; g.globalAlpha = Math.min(0.5, a * 0.34); g.strokeStyle = q > 0 ? colors.sun : colors.mid; g.beginPath(); g.moveTo(px[0], at(0, i)); g.lineTo(px[1], at(1, s * N_HID + j)); g.stroke(); }
    const o = N_IN * N_HID + N_HID;
    for (let s = 0; s < 2; s++) for (let j = 0; j < N_OUT; j++) for (let i = 0; i < N_HID; i++) { const q = l.w[o + j * N_HID + i] * l.h.hid[s][i], a = Math.abs(q); if (a < 0.1) continue; g.globalAlpha = Math.min(0.7, a * 0.55); g.strokeStyle = q > 0 ? colors.sun : colors.mid; g.beginPath(); g.moveTo(px[1], at(1, s * N_HID + i)); g.lineTo(px[2], at(2, s * N_OUT + j)); g.stroke(); }
    g.globalAlpha = 1;
    for (let L = 0; L < 3; L++) for (let i = 0; i < n[L]; i++) { const a = clamp(Math.abs(v[L][i]), 0, 1); g.fillStyle = v[L][i] > 0 ? colors.sun : colors.near; g.globalAlpha = 0.3 + 0.7 * a; g.beginPath(); g.arc(px[L], at(L, i), [1.4, 1.7, 2.8][L] + 1.7 * a, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  function draw(t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, Hh);
    const horizon = Y(0.1, 1.1), narrow = W < 760, R = narrow ? clamp((horizon - headB) / 1.72, 60, W * 0.36) : Math.min(W * 0.19, Hh * 0.38);
    g.fillStyle = colors.sun; g.beginPath(); g.arc(narrow ? W * 0.62 : W * 0.655, lerp(horizon + R * 0.72, horizon - R * 0.72, sun), R, 0, 7); g.fill();
    drawGround(1, colors.soil3); // a far ridge, then each lane with the ground it runs on
    [...new Set(lanes.map((l) => l.depth))].forEach((d) => {
      drawGround(d, d === 0 ? colors.soil : d < 0.5 ? colors.soil2 : colors.soil3);
      lanes.forEach((l) => { if (l.depth === d) drawHorse(l, t); });
    });
    g.fillStyle = colors.near;
    for (const d of dust) { g.globalAlpha = (1 - d.t / 0.7) * 0.5; g.beginPath(); g.arc(d.x * ppm, Y(d.y, d.l.depth), d.r * ppm, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (!narrow) {
      const lead = lanes.find((l) => l.i === 0), bw = Math.min(190, W * 0.11), bh = Math.min(230, Hh * 0.27), bx = W - bw - Math.max(24, Math.min(60, W * 0.04)), by = Hh * 0.125;
      drawBrain(lead, bx, by, bw, bh);
      if (curve.length > 1) { // distance of every generation so far
        const cy = by + bh + 54, ch = 34, mx = Math.max(20, ...curve);
        g.strokeStyle = colors.near; g.lineWidth = 2; g.beginPath();
        curve.forEach((v, i) => { const X = bx + (bw * i) / Math.max(40, curve.length - 1), YY = cy - (ch * v) / mx; if (i) g.lineTo(X, YY); else g.moveTo(X, YY); });
        g.stroke();
      }
    }
  }
  function frame(now) {
    raf = 0; if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    if (!reduced || asked) { acc += dt * 60; let n = 0; while (acc >= 1 && n++ < 4) { stepAll(); acc--; } if (acc > 4) acc = 0; }
    sun += (sunTo - sun) * Math.min(1, dt * 0.9);
    draw(now / 1000);
    raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  // ---- what is on the scoreboard ----
  const stat = () => {
    $('run-gen').textContent = String(gen);
    $('run-tries').textContent = (mode === 'learn' ? tries : champion.gen * champion.perGen + before + tries).toLocaleString('en-US');
    $('run-best-l').textContent = mode === 'learn' ? 'Best 8-second run' : 'Make it round';
    $('run-best').textContent = mode === 'learn' ? `${best.toFixed(0)} m` : `${Math.round(clear * 8)} of 8`;
  };
  const speak = (t) => { if (t !== said) { said = t; say.textContent = t; } };
  const verdict = (d) => (d < 2.5 ? 'It falls over.' : d < 6 ? 'It found out that legs move.' : d < 13 ? 'It lurches forward.' : d < 24 ? 'It runs, badly.' : d < 36 ? 'It runs.' : 'It runs well. Try drawing hills.');

  // ---- training, in workers ----
  const dismiss = () => { crew.forEach((w) => w.terminate()); crew = []; };
  const hire = (n, hear) => { dismiss(); crew = Array.from({ length: n }, (_, i) => { const w = new Worker(new URL('./run-worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => hear(data, i); return w; }); };
  const tell = (m) => crew.forEach((w) => w.postMessage(m));
  let learned = 0; // generations spent on grounds you have made
  // The ground has changed: see whether they can still get round it, and if not, train on it until they
  // can. With processor cores to spare a few trainers search from different random seeds and the best one leads.
  function changed() {
    if (mode === 'learn') { tell({ heights, length: LEN }); return; }
    before += tries; tries = 0;
    const cores = navigator.hardwareConcurrency || 4, n = cores >= 8 ? 3 : cores >= 4 ? 2 : 1, at = [], done0 = learned; let heard = false, over = false;
    hire(n, (d, i) => {
      if (mode !== 'champ' || !d.tuning || over) return;
      at[i] = d; const lead = at.filter(Boolean).reduce((a, b) => (b.done || b.clear > a.clear ? b : a)), gens = Math.max(...at.filter(Boolean).map((q) => q.gen));
      learned = done0 + gens; gen = champion.gen + learned; clear = lead.clear; tries = at.reduce((t, q) => t + (q?.tries || 0), 0); training = !lead.done; sunTo = 0.2 + 0.8 * clear;
      if (lead === d && d.w.some((v, k) => v !== brain[k])) { brain = Float64Array.from(d.w); lanes.forEach((l) => { l.w = brainFor(l.i); }); }
      const c = Math.round(clear * 8);
      speak(lead.done ? (gens ? `Learned it in ${gens} generation${gens > 1 ? 's' : ''}. All 8 test runs make it round.` : 'They can already run this. Make it harder.') : !heard ? `New ground. ${c} of 8 test runs make it round, so they are training on it now.` : `Training on your ground. ${c} of 8 make it round.`);
      heard = true; $('run-champ').disabled = !learned; stat();
      if (lead.done) { over = true; dismiss(); }
    });
    crew.forEach((w) => w.postMessage({ type: 'tune', seed: 1 + ((Math.random() * 1e6) | 0), brains: [Array.from(brain), Array.from(champ)], heights, length: LEN }));
  }

  function wipe() {
    asked = true; training = false; before = 0; mode = 'learn'; gen = 0; best = 0; tries = 0; curve = []; noise = 0.05; sunTo = 0;
    heights.fill(0);
    brain = Float64Array.from(createLearner({ seed: Date.now() & 0xffff }).w);
    // the runners keep their speed and lose the brain that kept them up
    lanes.forEach((l) => { l.w = brainFor(l.i); l.age = 0; });
    speak(`Wiped. ${N_W} random numbers.`);
    hire(1, (data) => {
      if (mode !== 'learn') return;
      gen = data.gen; best = data.best; tries = data.tries; brain = data.w; curve.push(data.dist); if (curve.length > 400) curve.splice(0, 100);
      sunTo = clamp(best / 40, 0, 1);
      speak(verdict(data.dist)); stat();
    });
    setTimeout(() => mode === 'learn' && tell({ type: 'start', seed: 1 + ((Math.random() * 1e6) | 0), heights, length: LEN }), 1500);
    $('run-champ').disabled = false;
    stat();
  }
  function restore() {
    dismiss();
    mode = 'champ'; brain = champ; gen = champion.gen; best = 0; tries = 0; before = 0; learned = 0; clear = 1; training = false; curve = []; noise = 0.02; sunTo = 1; rolling(); ground = groundFrom(heights, LEN);
    herd(); $('run-champ').disabled = true;
    speak(''); stat();
  }
  function shove(l, dir = Math.random() < 0.5 ? -1 : 1) { asked = true; l.h.bump = dir * (520 + Math.random() * 260); }

  $('run-wipe').addEventListener('click', wipe);
  $('run-champ').addEventListener('click', restore);
  $('run-shove').addEventListener('click', () => lanes.forEach((l) => shove(l, -1)));
  $('run-flat').addEventListener('click', () => { asked = true; heights.fill(0); changed(); });

  // ---- drag the ground, or click a horse ----
  let drag = null;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / ppm, y: (baseY - (e.clientY - r.top)) / ppm }; };
  function mould(p, q) {
    const s0 = Math.floor((Math.min(p.x, q.x) / LEN) * N), s1 = Math.ceil((Math.max(p.x, q.x) / LEN) * N), R = Math.round((1.1 / LEN) * N);
    for (let i = s0 - R; i <= s1 + R; i++) {
      const x = (i / N) * LEN, u = q.x === p.x ? 1 : clamp((x - p.x) / (q.x - p.x), 0, 1), y = clamp(lerp(p.y, q.y, u), -0.35, 1.25);
      const d = Math.max(0, Math.max(Math.min(p.x, q.x) - x, x - Math.max(p.x, q.x))), k = Math.exp(-((d / 0.55) ** 2)) * 0.5, j = ((i % N) + N) % N;
      heights[j] += (y - heights[j]) * k;
    }
    settle(heights, LEN, STEEP, 6, 4);
  }
  cv.addEventListener('pointerdown', (e) => {
    const p = pt(e);
    const hit = lanes.filter((l) => !l.down && Math.abs(l.h.q[0] + 0.2 - p.x) < 1.15 && Math.abs(l.h.q[1] + l.depth * 0.62 - p.y) < 0.75).sort((a, b) => a.depth - b.depth)[0];
    if (hit) { shove(hit, p.x < hit.h.q[0] ? 1 : -1); return; }
    if (p.y > 2.4) return;
    asked = true; drag = p; cv.setPointerCapture(e.pointerId); mould(p, p);
  });
  cv.addEventListener('pointermove', (e) => { if (!drag) { const p = pt(e); cv.style.cursor = p.y < 1.4 ? 'ns-resize' : ''; return; } const p = pt(e); mould(drag, p); drag = p; });
  const drop = () => { if (!drag) return; drag = null; settle(heights, LEN); changed(); };
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);

  $('run-how').textContent = `Each brain is a network of ${N_W} numbers: ${N_IN} inputs (balance, joints, hooves, the ground ahead), ${N_HID} neurons and ${N_OUT} muscles. It drives the near legs, then the far legs a fraction of a stride later, and that delay is learned too. The learner adds random noise to the brain, runs 48 variations through the physics, and steps toward the ones that got further. That is an evolution strategy, and nothing in the code describes a gait. The herd you met first trained the same way for ${champion.gen} generations. When you change the ground it carries on from there, on your ground, until all 8 test runs get round.`;
  resize(); noise = 0.02; herd(); stat();
  new ResizeObserver(() => { resize(); if (lanes.length !== COUNT()) herd(); }).observe(sec);
  window.addEventListener('lookchange', readColors);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe(sec);
  document.addEventListener('visibilitychange', kick);
  return { state: () => ({ mode, gen, best, tries, fallen: lanes.filter((l) => l.down).length, n: lanes.length, training, clear, said }), wipe, restore, changed, heights };
}
