// ------------------------------------------------------------------
// How the robots learn, shown while they do. Copies of the brain that are being tried
// in this very round (robot-worker.js) set off side by side in the same physics, and
// you see who falls and who gets away. Under the opening it is a small strip; "How it
// learns" opens the same thing large, with the steps, the progress and the brain itself.
// Every number here is read from the training, none is written down.
// ------------------------------------------------------------------
import { drawer, phone } from './drawer.js';
import { createRobot, flat, N_HID, N_IN, N_W, stepRobot } from './lab/robot-sim.js';
import { PAIRS } from './lab/robot-worker.js';
import skills from '../data/robot-brains.json';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), many = (n) => Math.round(n).toLocaleString('en-US'), metres = (v) => `${v.toFixed(1)} m`, COPIES = PAIRS * 2;

// ---- the race: several brains, one start ----
function createRace(canvas, { ruler = false } = {}) {
  const c = canvas.getContext('2d'); let W = 0, H = 0, runs = [], t = 0, rest = 0, left = 0, seen = 0, lead = null, best = 0, ink = '#eeebe4', red = '#e10600', paper = '#050507';
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; if (!W) return false; if (canvas.width !== Math.round(W * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); } c.setTransform(d, 0, 0, d, 0, 0); return true; };
  const look = () => { const s = getComputedStyle(canvas); ink = s.color; red = s.getPropertyValue('--red').trim() || red; paper = s.getPropertyValue('--bg').trim() || paper; };
  function start(brains) { look(); runs = brains.map((w) => ({ w, r: createRobot(0, flat), far: 0, down: 0 })); t = rest = left = seen = 0; best = 0; lead = runs[0]; }
  function step() {
    t += 1 / 60; let up = 0;
    for (const o of runs) { if (!o.down) { stepRobot(o.r, o.w, flat, 1.35); o.far = Math.max(o.far, o.r.q[0]); if (o.r.fallen) o.down = t; else up++; } else if (t - o.down < 1.1) { o.r.soft = Math.max(0.12, o.r.soft - 0.05); stepRobot(o.r, null, flat); } } // it folds, and stays where it fell
    const top = runs.reduce((a, b) => (b.far > a.far + (b === lead ? 0 : 0.08) ? b : a), lead); lead = top; best = Math.max(best, top.far); if (!up || t > 7) rest += 1 / 60; return rest > 1.1;
  }
  // seen from the side, as plates with gaps at the joints: the same machine as the one in the desert
  function body(r, X, Y, k, alpha, first) {
    const f = r.face, q = r.q, at = (i) => [X(f[i * 2]), Y(f[i * 2 + 1])], on = (i, a, b) => { const s = Math.sin(q[2 + i]), o = Math.cos(q[2 + i]); return [X(f[i * 2] + o * a - s * b), Y(f[i * 2 + 1] + s * a + o * b)]; };
    const shape = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
    const plate = ([x0, y0], [x1, y1], w0, w1, belly = 0) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, u = (x1 - x0) / l, v = (y1 - y0) / l, g = 0.026 * k, p = (t, w) => [x0 + u * (g + (l - 2 * g) * t) - v * w * k, y0 + v * (g + (l - 2 * g) * t) + u * w * k]; shape([p(0, w0 * 0.7), p(0.08, w0), p(0.4, w0 + belly), p(0.95, w1), p(1, w1 * 0.6), p(1, -w1 * 0.6), p(0.95, -w1), p(0.4, -w0 - belly * 0.4), p(0.08, -w0), p(0, -w0 * 0.7)]); };
    const leg = ([h, n, a]) => { plate(at(h), at(n), 0.052, 0.036, 0.006); plate(at(n), at(a), 0.036, 0.022, 0.010); shape([[-0.050, 0.012], [-0.012, 0.028], [0.030, 0.010], [0.118, -0.024], [0.122, -0.042], [-0.056, -0.042]].map(([x, y]) => on(a, x, y))); }, arm = ([s, e]) => { plate(at(s), at(e), 0.034, 0.024); plate(at(e), on(e, 0.20, 0), 0.026, 0.016); shape([[0.205, 0.018], [0.265, 0.012], [0.265, -0.014], [0.205, -0.018]].map(([x, y]) => on(e, x, y))); };
    c.fillStyle = ink; c.globalAlpha = alpha * 0.5; leg([4, 5, 6]); arm([9, 10]); c.globalAlpha = alpha;
    shape([[-0.055, -0.085], [0.050, -0.085], [0.062, -0.02], [0.040, 0.030], [-0.045, 0.030]].map(([x, y]) => on(0, x, y))); shape([[-0.030, 0.045], [0.030, 0.045], [0.030, 0.085], [-0.030, 0.085]].map(([x, y]) => on(0, x, y)));
    shape([[-0.050, 0.10], [0.058, 0.10], [0.098, 0.19], [0.100, 0.27], [0.060, 0.325], [-0.052, 0.325], [-0.088, 0.26], [-0.078, 0.17]].map(([x, y]) => on(0, x, y))); shape([[-0.022, 0.335], [0.028, 0.335], [0.030, 0.375], [-0.022, 0.375]].map(([x, y]) => on(0, x, y)));
    shape([[-0.030, 0.383], [0.052, 0.380], [0.080, 0.400], [0.088, 0.455], [0.078, 0.505], [0.040, 0.535], [-0.020, 0.535], [-0.058, 0.500], [-0.062, 0.440]].map(([x, y]) => on(0, x, y))); leg([1, 2, 3]);
    if (first) { c.fillStyle = paper; c.globalAlpha = 1; c.beginPath(); c.arc(...at(7), 0.047 * k, 0, 7); c.fill(); c.fillStyle = ink; } arm([7, 8]);
    if (first) { c.fillStyle = red; for (const i of [1, 2, 3, 7, 8]) { c.beginPath(); c.arc(...at(i), Math.max(1.3, 0.017 * k), 0, 7); c.fill(); } c.beginPath(); c.arc(...on(0, 0.066, 0.462), Math.max(1.4, 0.017 * k), 0, 7); c.fill(); }
  }
  function draw() {
    if (!size()) return; c.clearRect(0, 0, W, H); if (!runs.length) return; const foot = ruler ? 30 : 7, k = (H - foot) / 1.42, wide = W / k; left += (Math.max(-0.5, lead.r.q[0] - wide * 0.62) - left) * 0.12; const X = (x) => (x - left) * k, Y = (y) => H - foot - y * k;
    c.globalAlpha = 0.45; c.strokeStyle = ink; c.lineWidth = 1; c.beginPath(); c.moveTo(0, H - foot + 0.5); c.lineTo(W, H - foot + 0.5); c.stroke();
    for (let m = Math.max(0, Math.ceil(left)); m < left + wide; m++) { c.globalAlpha = 0.45; c.beginPath(); c.moveTo(X(m), H - foot); c.lineTo(X(m), H - foot + (m % 5 ? 3 : 6)); c.stroke(); if (ruler) { c.globalAlpha = 0.8; c.fillStyle = ink; c.font = '13px "Instrument Sans Variable", system-ui, sans-serif'; c.textAlign = 'center'; if (X(m) > 18 && X(m) < W - 18) c.fillText(`${m} m`, X(m), H - 7); } }
    for (const o of runs) if (o !== lead) body(o.r, X, Y, k, o.down ? 0.15 : 0.28); body(lead.r, X, Y, k, 1, true); c.globalAlpha = 1;
  }
  return { start, draw, get lead() { return lead; }, get best() { return best; }, get on() { return runs.length > 0; }, get resting() { return rest > 0; },
    tick(dt) { seen = Math.min(seen + dt * 60, 4); let over = false; while (seen >= 1) { seen--; over = step() || over; } draw(); return over; },
    finish() { for (let i = 0; i < 60 * 9; i++) if (step()) break; left = 0; for (let i = 0; i < 60; i++) draw(); } };
}

// ---- its brain, with what goes through it right now ----
const SENSES = [['Rhythm', 0, 4], ['Balance and speed', 4, 10], ['This leg', 10, 16], ['The other leg', 16, 22], ['Soles', 22, 26], ['Arms', 26, 29], ['The ground ahead', 29, 31]], MOTORS = ['Hip', 'Knee', 'Ankle', 'Shoulder', 'Elbow'];
function drawBrain(canvas, run) {
  const d = Math.min(2, devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight; if (!W) return; if (canvas.width !== Math.round(W * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
  const c = canvas.getContext('2d'), s = getComputedStyle(canvas), ink = s.color, red = s.getPropertyValue('--red').trim(), { obs, hid, out } = run?.r || {}, w = run?.w; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
  const small = W < 520, xi = small ? 128 : 150, xh = xi + (W - xi - (small ? 74 : 92)) * 0.55, xo = W - (small ? 74 : 92), n = 31, gap = 7, step = (H - 12 - gap * (SENSES.length - 1)) / n; let y = 6 + step / 2; const yi = [];
  c.font = `${small ? 13 : 14.5}px "Instrument Sans Variable", system-ui, sans-serif`; c.textBaseline = 'middle';
  for (const [name, a, b] of SENSES) { const y0 = y; for (let i = a; i < b; i++) { yi.push(y); y += step; } c.fillStyle = ink; c.globalAlpha = 0.85; c.textAlign = 'right'; c.fillText(name, xi - 14, (y0 + y - step) / 2); y += gap; }
  const yh = Array.from({ length: N_HID }, (_, j) => 10 + ((H - 20) * (j + 0.5)) / N_HID), yo = MOTORS.map((_, j) => H * (0.14 + 0.18 * j)), act = (v) => clamp(Math.abs(v || 0), 0, 1);
  if (w && obs) { // only the connections that carry something at this moment
    const layer = (na, nb, xa, ya, xb, yb, at) => { let top = 1e-6; for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) top = Math.max(top, Math.abs(at(i, j)));
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const v = at(i, j), a = Math.abs(v) / top; if (a < 0.12) continue; c.globalAlpha = 0.08 + 0.72 * a; c.strokeStyle = v > 0 ? red : ink; c.lineWidth = 0.5 + 1.5 * a; c.beginPath(); c.moveTo(xa, ya[i]); c.lineTo(xb, yb[j]); c.stroke(); } };
    const o0 = N_IN * N_HID + N_HID; layer(n, N_HID, xi, yi, xh, yh, (i, j) => w[j * N_IN + i] * obs[i]); layer(N_HID, 5, xh, yh, xo, yo, (i, j) => w[o0 + j * N_HID + i] * hid[i]);
  }
  const dot = (x, y0, r, v) => { c.globalAlpha = 1; c.fillStyle = s.getPropertyValue('--bg').trim(); c.beginPath(); c.arc(x, y0, r + 1.5, 0, 7); c.fill(); c.globalAlpha = 0.28 + 0.72 * act(v); c.fillStyle = v > 0 ? red : ink; c.beginPath(); c.arc(x, y0, r, 0, 7); c.fill(); };
  yi.forEach((v, i) => dot(xi, v, Math.min(3, step * 0.36), obs?.[i])); yh.forEach((v, j) => dot(xh, v, Math.min(5.5, H / N_HID / 3), hid?.[j]));
  yo.forEach((v, j) => { dot(xo, v, 7, Math.tanh(out?.[j] || 0)); c.globalAlpha = 0.9; c.fillStyle = ink; c.textAlign = 'left'; c.fillText(MOTORS[j], xo + 16, v); }); c.globalAlpha = 1;
}

// ---- how far it walks, round by round ----
function createCurve(box) {
  const NS = 'http://www.w3.org/2000/svg', make = (tag, at = {}) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; }, svg = make('svg', { role: 'img' }), tip = el('div', 'hl-tip'); tip.hidden = true; box.append(svg, tip); let data = [], X = () => 0, Y = () => 0;
  const cross = make('line', { class: 'hl-cross' }), knob = make('circle', { class: 'hl-dot', r: 5 });
  function draw(d) {
    data = d; const W = box.clientWidth, H = box.clientHeight; if (!W) return; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.replaceChildren(); const l = 38, r = 58, t = 12, b = 28, n = Math.max(20, d.length), top = Math.max(4, Math.ceil(Math.max(0, ...d) / 4) * 4); X = (i) => l + ((W - l - r) * i) / (n - 1); Y = (v) => H - b - ((H - t - b) * v) / top;
    const text = (x, y, s, a = 'middle', cls = '') => { const e = make('text', { x, y, 'text-anchor': a, class: cls }); e.textContent = s; svg.append(e); };
    for (let v = 0; v <= top; v += top / 4) { svg.append(make('line', { x1: l, x2: W - r, y1: Y(v), y2: Y(v), class: 'hl-grid' })); if (v % (top / 2) === 0) text(l - 8, Y(v) + 4.5, `${v} m`, 'end'); }
    text(l, H - 7, 'Round 1', 'start'); text(X(n - 1), H - 7, `${n}`, 'middle'); if (!d.length) return;
    svg.append(make('path', { class: 'hl-line', d: d.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('') })); const e = d.length - 1; svg.append(make('circle', { class: 'hl-dot', cx: X(e), cy: Y(d[e]), r: 5 })); text(X(e) + 11, Y(d[e]) + 5, metres(d[e]), 'start', 'hl-now');
    svg.setAttribute('aria-label', `Metres walked in eight seconds, by round. Now at round ${d.length}: ${metres(d[e])}.`);
  }
  box.addEventListener('pointermove', (ev) => { if (!data.length) return; const b = box.getBoundingClientRect(), i = clamp(Math.round(((ev.clientX - b.left - X(0)) / Math.max(1e-6, X(1) - X(0)))), 0, data.length - 1); tip.hidden = false; tip.textContent = `Round ${i + 1}: ${metres(data[i])}`; tip.style.left = `${clamp(X(i), 60, b.width - 60)}px`; for (const [k, v] of [['x1', X(i)], ['x2', X(i)], ['y1', 8], ['y2', b.height - 28]]) cross.setAttribute(k, v); knob.setAttribute('cx', X(i)); knob.setAttribute('cy', Y(data[i])); svg.append(cross, knob); });
  box.addEventListener('pointerleave', () => { tip.hidden = true; cross.remove(); knob.remove(); }); return { draw };
}

export function initLearning({ reduced, lenis, tap }) {
  const note = document.getElementById('dune-note'), strip = document.getElementById('learn-strip'), nums = document.getElementById('learn-nums'), open = document.getElementById('learn-open'), here = tap === 'Tap' ? 'phone' : 'computer'; let stats = { tries: 0, gen: 0, walked: 0, live: !reduced, copies: null, curve: [] }, count = reduced ? 3 : 1, story = '';
  const ready = Float64Array.from(skills.walk);
  // the brains to watch: the newest one as it is, and copies that are being tried in this round
  const brains = () => { const l = []; if (stats.copies?.length) { for (let i = 0; i < stats.copies.length / N_W; i++) l.push(Float64Array.from(stats.copies.subarray(i * N_W, (i + 1) * N_W))); } else if (stats.live) { for (let i = 0; i < 6; i++) l.push(Float64Array.from({ length: N_W }, () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.17)); } else { l.push(ready); for (let i = 0; i < 7; i++) l.push(ready.map((v) => v + (Math.random() + Math.random() + Math.random() - 1.5) * 0.12 * (1 + i * 0.5))); } return l; };
  const stat = (v, label) => { const d = el('div'); d.append(el('b', null, v), el('span', null, label)); return d; }, now = () => stats.curve[stats.curve.length - 1] || 0;
  function say() {
    const { live, walked, tries, gen } = stats, many1 = count > 1, s = phone.matches ? (!live ? `${many1 ? 'They' : 'It'} learned to walk by falling. ${tap} the sand to drop another.` : !walked ? `${many1 ? 'They have' : 'It has'} never walked. ${many1 ? 'They are' : 'It is'} learning now, while you watch.` : `${many1 ? 'They' : 'It'} learned to walk in ${many(walked)} tries. ${tap} the sand to drop another.`) : !live ? `Nobody animated ${count > 1 ? 'their' : 'its'} walk. ${count > 1 ? 'They' : 'It'} learned it by trying, falling and trying again. ${tap} the sand to drop another.`
      : !walked ? `${count > 1 ? 'These robots have' : 'This robot has'} never walked. ${count > 1 ? 'They are' : 'It is'} learning right now, on your ${here}. These are copies of ${count > 1 ? 'their' : 'its'} brain, trying.`
        : count > 1 ? `They taught themselves to walk in ${many(walked)} tries, on your ${here}. All of them share one brain.` : `It taught itself to walk in ${many(walked)} tries, just now, on your ${here}. ${tap} the sand to drop another.`;
    if (s !== story) { if (walked) note.setAttribute('aria-live', 'polite'); note.textContent = story = s; }
    nums.hidden = !live || !gen; if (!nums.hidden) nums.replaceChildren(stat(many(gen), gen === 1 ? 'round' : 'rounds'), stat(many(tries), 'tries'), stat(metres(now()), 'in 8 seconds'));
  }
  // ---- the large view ----
  const dlg = el('dialog', 'rv hl'); dlg.setAttribute('aria-labelledby', 'hl-title'); dlg.innerHTML = '<div class="rv-in" data-lenis-prevent></div>'; const box = dlg.firstChild, head = el('header', 'rv-head'), shut = el('button', 'btn small rv-x', 'Close'), h = el('h2', null, 'How it learns to walk'); shut.type = 'button'; h.id = 'hl-title';
  head.append(h, el('p', 'rv-role', `No recorded movements and no examples. A small neural network, the laws of physics and a lot of falling, on your ${here}, right now.`), shut); box.append(head);
  const sec = (title, text) => { const s = el('section', 'rv-sec'); s.append(el('h3', null, title)); if (text) s.append(el('p', 'hl-p', text)); box.append(s); return s; };
  const s1 = sec('This round', null), big = el('canvas', 'hl-race'), under = el('p', 'hl-cap'), big3 = el('div', 'hl-nums'); big.setAttribute('role', 'img'); big.setAttribute('aria-label', 'Copies of the brain walking side by side in the simulation. Most fall. The bright one gets furthest.'); s1.append(big, under, big3);
  const s2 = sec('One round is three steps'), ol = el('ol', 'hl-steps'); [['Change', `Take the brain as it is, make ${COPIES} copies, and nudge all ${N_W} numbers in every copy a little, at random.`], ['Try', 'Let every copy walk in the simulation. It earns points for staying up and keeping the pace. It loses points for a rocking body, dragging feet and wasted power.'], ['Keep', 'Move the brain a small step towards the copies that did well and away from those that did not. Then start again.']].forEach(([a, b]) => { const li = el('li'); li.append(el('b', null, a), el('span', null, b)); ol.append(li); }); s2.append(ol, el('p', 'hl-p', 'Nobody tells it how to move a leg. It only finds out how well it did. This is called an evolution strategy.'));
  const s3 = sec('Its progress', 'How far the brain walks in eight seconds on level ground, after each round.'), chart = el('div', 'hl-curve'); s3.append(chart); const curve = createCurve(chart);
  const s4 = sec('Its brain, live', 'This is the bright one, while it walks. On the left is what it feels, on the right are the motors of one side of its body. The other side runs the same brain half a stride later. Red pushes a joint forward, white pulls it back.'), net = el('canvas', 'hl-net'); net.setAttribute('role', 'img'); net.setAttribute('aria-label', 'A network with 31 signals coming in, 20 neurons, and 5 motors.'); s4.append(net);
  const s5 = sec('What is real and what is staged'), dl = el('dl', 'rv-facts'); [['The body', 'Masses, joints and motor limits of a real robot, the Unitree G1, calculated 480 times a second.'], ['Learned', 'Every step it takes. When one of them falls on a dune, the next rounds practise on that very piece of ground.'], ['Staged', 'The landing, the way it gets up, and the reflex that swings each arm with the opposite leg.']].forEach(([a, b]) => dl.append(el('dt', null, a), el('dd', null, b))); s5.append(dl); document.body.append(dlg);
  const race = createRace(big, { ruler: true }), mini = createRace(strip); let raf = 0, last = 0, shown = -1, beat = 0;
  function figures() { if (shown === stats.gen && big3.childElementCount) return; shown = stats.gen; const { live, gen, tries } = stats; big3.replaceChildren(...(live ? [stat(many(gen), 'rounds so far'), stat(many(tries), 'tries so far'), stat(metres(now()), 'walked in 8 seconds')] : [stat(many(N_W), 'numbers in the brain'), stat('480', 'physics steps a second')])); s3.hidden = !stats.curve.length; curve.draw(stats.curve); }
  function loop(ms) {
    if (!dlg.open) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (ms - last) / 1000); last = ms; if (race.tick(dt)) race.start(brains()); if (beat++ % 2) drawBrain(net, race.lead); figures();
    const say1 = !stats.live ? 'The finished brain and copies of it with random changes. The bright one is getting furthest.' : `${stats.copies ? `${stats.copies.length / N_W} of the ${COPIES} copies of a round, on level ground.` : 'Blank brains, before the first round.'} The bright one is getting furthest: ${metres(Math.max(0, race.best))}.`; if (under.textContent !== say1) under.textContent = say1;
  }
  open.addEventListener('click', () => { dlg.showModal(); lenis?.stop(); shown = -1; race.start(brains()); figures(); if (reduced) { race.finish(); drawBrain(net, race.lead); under.textContent = 'The finished brain and copies of it with random changes. The bright one got furthest.'; } else { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); } });
  const away = drawer(dlg, { still: reduced }); shut.addEventListener('click', away); dlg.addEventListener('click', (e) => { if (e.target === dlg) away(); }); dlg.addEventListener('close', () => { cancelAnimationFrame(raf); lenis?.start(); });
  addEventListener('resize', () => { if (dlg.open) { curve.draw(stats.curve); if (reduced) { race.draw(); drawBrain(net, race.lead); } } });
  // ---- the strip under the opening, only while it can be seen ----
  if (reduced) strip.hidden = true; else { let vis = true, prev = 0, id = 0; const go = (ms) => { id = 0; if (!vis || dlg.open || document.hidden) return; id = requestAnimationFrame(go); const dt = Math.min(0.05, (ms - prev) / 1000); prev = ms; if (!mini.on || mini.tick(dt)) mini.start(brains().slice(0, 8)); }, wake = () => { if (!id && vis && !dlg.open && !document.hidden) { prev = performance.now(); id = requestAnimationFrame(go); } }; new IntersectionObserver(([e]) => { vis = e.isIntersecting; wake(); }).observe(strip); document.addEventListener('visibilitychange', wake); dlg.addEventListener('close', wake); }
  say(); return { tell(type, s, n) { stats = s; count = n; say(); }, quiet() { note.textContent = ''; strip.hidden = nums.hidden = true; } };
}
