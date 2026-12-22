// ------------------------------------------------------------------
// Lab 2: write the answer in the air. Sums with one-digit answers, written
// across the whole screen with a mouse, a finger on the glass or, through the
// camera, a finger in the air. The judge is the digit network from the top of the page:
// it sees the same 28 × 28 picture it was trained on, so a badly written 7
// really can cost you a point.
// ------------------------------------------------------------------
import { cam } from '../camera.js';
import { AirPen } from '../visionlogic.js';
import { digitNet } from '../digitnet.js';
import { toInput, toImageData } from '../digits.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GAME = 45, GAME_AIR = 75, PAD = 320; // writing in the air is slower, so it gets longer

// how a person might write each digit, for the demo: strokes of [x, y] in a unit box
const INK = {
  2: [[[0.18, 0.26], [0.3, 0.1], [0.56, 0.05], [0.78, 0.18], [0.76, 0.4], [0.5, 0.66], [0.2, 0.94], [0.5, 0.92], [0.84, 0.93]]],
  3: [[[0.2, 0.16], [0.44, 0.05], [0.72, 0.13], [0.72, 0.34], [0.46, 0.47], [0.74, 0.57], [0.78, 0.8], [0.52, 0.95], [0.18, 0.86]]],
  7: [[[0.14, 0.1], [0.5, 0.08], [0.84, 0.09], [0.62, 0.45], [0.42, 0.95]]],
  6: [[[0.7, 0.05], [0.42, 0.26], [0.24, 0.6], [0.32, 0.88], [0.56, 0.95], [0.75, 0.8], [0.68, 0.58], [0.46, 0.54], [0.28, 0.68]]],
};
const DEMO = [['3 + 4', 7], ['8 − 5', 3], ['9 − 3', 6], ['1 + 1', 2]];

function sum(level) { // harder as the score climbs; the answer is always 0–9
  const r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const kind = level < 4 ? r(0, 1) : level < 9 ? r(0, 2) : r(0, 4);
  if (kind === 0) { const n = r(1, 9), a = r(0, n); return [`${a} + ${n - a}`, n]; }
  if (kind === 1) { const a = level < 4 ? r(2, 9) : r(8, 17), n = r(Math.max(0, a - 9), Math.min(9, a - 1)); return [`${a} − ${a - n}`, n]; }
  if (kind === 2) { const [a, b] = [[2, 2], [2, 3], [2, 4], [3, 3], [1, 7], [1, 5], [4, 2], [3, 2], [6, 0]][r(0, 8)]; return [`${a} × ${b}`, a * b]; }
  if (kind === 3) { const b = r(2, 9), n = r(1, 9); return [`${b * n} ÷ ${b}`, n]; }
  const n = r(2, 9); return [`√${n * n}`, n];
}

export function initSums({ reduced }) {
  const sec = $('sums'), cv = $('sum-c'), g = cv.getContext('2d');
  const q = $('sum-q'), play = $('sum-play'), note = $('sum-note'), head = sec.querySelector('.sums-head');
  let W = 0, H = 0, dpr = 1, visible = false, raf = 0, last = 0, clock = 0;
  let net = null, mode = 'demo', score = 0, streak = 0, left = GAME, task = DEMO[0], best = 0, misread = 0;
  try { best = Number(localStorage.getItem('sums-best')) || 0; } catch { /* no storage */ }
  digitNet.then((d) => { net = d; }).catch(() => say('The digit network could not be loaded.'));

  // the ink: strokes in canvas pixels, and the same strokes on a square the network reads
  let strokes = [], cur = null, lifted = 0, read = null, settled = false, burst = null;
  const pad = document.createElement('canvas'); pad.width = pad.height = PAD;
  const pg = pad.getContext('2d', { willReadFrequently: true });
  const small = document.createElement('canvas'); small.width = small.height = 28;
  const history = [];

  const odds = $('sum-odds');
  const bars = Array.from({ length: 10 }, (_, d) => { const s = document.createElement('span'), i = document.createElement('i'), b = document.createElement('b'); b.textContent = d; s.append(i, b); odds.append(s); return { s, i }; });

  // on phones the demo sits between the buttons and the odds, wherever those land
  let demoTop = 0, demoH = 0;
  function resize() { demoTop = head.offsetTop + head.offsetHeight + 34; demoH = odds.offsetTop - demoTop - 54; dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }

  function look() { // let the network read what is on the canvas
    if (!net || !strokes.length) { read = null; paintOdds(); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const size = Math.max(x1 - x0, y1 - y0, 24), k = (PAD * 0.8) / size, ox = (PAD - (x1 - x0) * k) / 2, oy = (PAD - (y1 - y0) * k) / 2;
    pg.fillStyle = '#000'; pg.fillRect(0, 0, PAD, PAD);
    pg.strokeStyle = '#fff'; pg.lineWidth = PAD * 0.085; pg.lineCap = pg.lineJoin = 'round';
    for (const s of strokes) { pg.beginPath(); s.forEach(([x, y], i) => { const X = (x - x0) * k + ox, Y = (y - y0) * k + oy; if (!i) { pg.moveTo(X, Y); pg.lineTo(X + 0.1, Y); } else { const A = (s[i - 1][0] - x0) * k + ox, B = (s[i - 1][1] - y0) * k + oy; pg.quadraticCurveTo(A, B, (A + X) / 2, (B + Y) / 2); if (i === s.length - 1) pg.lineTo(X, Y); } }); pg.stroke(); }
    const x = toInput(pad);
    if (!x) return;
    const p = net.read(x);
    let top = 0; for (let d = 1; d < 10; d++) if (p[d] > p[top]) top = d;
    read = { top, p, x };
    paintOdds();
  }
  function paintOdds() { bars.forEach(({ s, i }, d) => { const v = read ? read.p[d] : 0; i.style.transform = `scaleY(${Math.max(0.02, v)})`; s.classList.toggle('top', !!read && d === read.top); }); }

  // ---- the pen ----
  const down = (x, y) => { if (settled) return; cur = [[x, y]]; strokes.push(cur); look(); };
  const move = (x, y) => { if (!cur) return; const [a, b] = cur[cur.length - 1]; if (Math.hypot(x - a, y - b) < 3) return; cur.push([x, y]); look(); };
  const up = () => { if (!cur) return; cur = null; lifted = clock; };
  const wipe = () => { strokes = []; cur = null; read = null; settled = false; paintOdds(); };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && mode !== 'play') return; if (mode === 'demo') { mode = 'free'; wipe(); say('That works. Press Start when you are ready.'); } if (mode === 'over') return; cv.setPointerCapture(e.pointerId); down(...at(e)); });
  cv.addEventListener('pointermove', (e) => move(...at(e)));
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  const say = (t) => { note.textContent = t; };
  const ask = (t) => { task = t; q.textContent = `${t[0]} =`; };

  // ---- judging: only after the pen has rested ----
  function judge() {
    if (settled || cur || !strokes.length || !read) return;
    const rest = clock - lifted, p = read.p[read.top];
    if (mode === 'free') { if (rest > 1.3) { say(`The network reads ${read.top}, ${(p * 100).toFixed(0)}% sure.`); wipe(); } return; }
    if (read.top === task[1] && p > 0.6 && rest > 0.42) settle(true);
    else if (p > 0.75 && rest > (hand ? 1.7 : 1.05)) settle(false);
    else if (rest > (hand ? 2.4 : 1.7)) { say('It can’t read that one. Write it again.'); wipe(); }
  }
  function settle(right) {
    settled = true;
    burst = { right, t: 0, top: read.top, strokes }; strokes = [];
    history.push({ x: read.x, top: read.top, right });
    if (right) { score++; streak++; say(streak > 2 ? `${streak} in a row.` : ''); } else { streak = 0; misread++; say(`It read a ${read.top}.`); }
    $('sum-score').textContent = score;
    setTimeout(() => { strokes = []; read = null; settled = false; paintOdds(); if (mode === 'play' && right) ask(sum(score)); }, right ? 330 : 620);
  }

  function start() {
    mode = 'play'; score = 0; streak = 0; misread = 0; left = cam.state === 'on' ? GAME_AIR : GAME; history.length = 0; wipe(); say('');
    head.hidden = true; play.hidden = false; $('sum-score').textContent = '0';
    sec.classList.add('playing'); ask(sum(0));
    cv.style.touchAction = 'none';
  }
  function over() {
    mode = 'over'; wipe();
    const record = score > best; best = Math.max(best, score);
    try { localStorage.setItem('sums-best', String(best)); } catch { /* no storage */ }
    sec.classList.remove('playing'); play.hidden = true; head.hidden = false; cv.style.touchAction = '';
    head.querySelector('h2').innerHTML = '';
    const a = document.createElement('span'); a.className = 'ln'; a.textContent = `${score} right`; head.querySelector('h2').append(a);
    $('sum-lede').textContent = `${misread ? `The network read ${misread} of your answers as something else. ` : ''}${record && score ? 'Your best so far. ' : best ? `Your best is ${best}. ` : ''}${history.length ? 'Below is what it actually saw.' : 'Write big, and lift your pen between answers.'}`;
    $('sum-go').querySelector('span').textContent = 'Play again';
    const strip = document.createElement('div'); strip.className = 'sums-saw'; strip.setAttribute('aria-hidden', 'true');
    history.slice(-24).forEach((h) => { const c = document.createElement('canvas'); c.width = c.height = 28; c.getContext('2d').putImageData(toImageData(h.x, h.right ? undefined : [255, 60, 40]), 0, 0); strip.append(c); });
    head.querySelector('.sums-saw')?.remove(); head.querySelector('.sums-btns').before(strip);
    say('');
  }
  $('sum-go').addEventListener('click', start);

  // ---- the camera: a finger in the air is the pen ----
  const camBtn = $('sum-cam'), pen = new AirPen(), HOW = 'Point with one finger and write. Open your hand to lift the pen.';
  let hand = null, helped = false;
  camBtn.addEventListener('click', () => { if (cam.state === 'on') cam.stop(); else cam.start(); });
  const camText = () => { camBtn.querySelector('span').textContent = cam.state === 'on' ? 'Stop the camera' : cam.state === 'loading' ? 'Starting…' : 'Use my camera'; };
  const here = () => { const r = sec.getBoundingClientRect(); return r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.55; };
  // where the camera picture sits on the canvas: mirrored, never stretched, and the ink goes exactly where your fingertip is in it
  function picture() {
    const v = cam.video, vw = v?.videoWidth || 640, vh = v?.videoHeight || 480;
    const k = Math.min(Math.max(W / vw, H / vh), Math.min(W / vw, H / vh) * 1.25), w = vw * k, h = vh * k, x = W < 760 ? (W - w) / 2 : clamp(W * 0.6 - w / 2, (W - w) / 2, Math.max(0, W - w));
    return { x, y: (H - h) / 2, w, h, k };
  }
  const place = (p, m) => [m.x + (1 - p.x) * m.w, m.y + p.y * m.h];
  function letGo() { if (cur) up(); pen.reset(); hand = null; }
  cam.on((type, data) => {
    if (type === 'state') { camText(); if (cam.state === 'on' && here()) say(cam.handsReady ? HOW : 'Loading the hand model…'); if (cam.state === 'error' && here()) say(cam.message); if (cam.state !== 'on') letGo(); sec.classList.toggle('on-air', cam.state === 'on'); return; }
    if (type === 'hands-ready') { if (here()) say(HOW); return; }
    if (type !== 'frame') return;
    cam.quiet = visible && here(); // while you write here, waving does nothing else
    if (!cam.quiet || !cam.handsReady) { if (hand) letGo(); return; }
    const h = data.hands[0], did = pen.push(h || null, data.t / 1000, data.vw / data.vh), m = picture();
    if (h) hand = { lm: h.lm, seen: data.t }; else if (hand && data.t - hand.seen > 300) hand = null;
    if (hand && mode === 'demo') { mode = 'free'; wipe(); }
    if (mode === 'over' || !did) return;
    if (did === 'down') { if (!helped) helped = true; const [x, y] = place({ x: pen.path[0][0], y: pen.path[0][1] }, m); down(x, y); }
    else if (did === 'move') move(...place(pen, m));
    else if (cur) { // the pen knows better than the live ink where the stroke ended
      if (pen.path.length > 1) { cur.length = 0; pen.path.forEach(([x, y]) => cur.push(place({ x, y }, m))); look(); }
      up();
    }
  });

  // ---- the demo: it plays by itself until you join in ----
  let demoI = 0, demoT = 0;
  function demo(dt) {
    demoT += dt;
    const [, ans] = task, path = INK[ans]?.[0]; if (!path) return;
    const s = W < 760 ? clamp(demoH, 90, W * 0.5) : Math.min(W, H) * 0.5, ox = W < 760 ? W * 0.56 : W * 0.64, oy = W < 760 ? demoTop + (demoH - s) / 2 : H * 0.29;
    const pt = (u) => { const f = u * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), k = f - i; const P = (j) => path[clamp(j, 0, path.length - 1)]; const c = (n) => { const [a, b, c2, d] = [P(i - 1)[n], P(i)[n], P(i + 1)[n], P(i + 2)[n]]; return 0.5 * (2 * b + (c2 - a) * k + (2 * a - 5 * b + 4 * c2 - d) * k * k + (3 * b - a - 3 * c2 + d) * k * k * k); }; return [ox + c(0) * s * 0.74, oy + c(1) * s]; };
    const u = clamp((demoT - 0.7) / 1.25, 0, 1), e = u * u * (3 - 2 * u);
    if (demoT > 0.7 && !settled) { const n = Math.max(2, Math.round(e * 60)); strokes = [Array.from({ length: n }, (_, i) => pt((i / 60)))]; look(); }
    if (demoT > 2.35 && !settled && read) { settled = true; burst = { right: read.top === ans, t: 0, top: read.top, strokes }; strokes = []; }
    if (demoT > 3.4) { demoT = 0; demoI = (demoI + 1) % DEMO.length; wipe(); task = DEMO[demoI]; }
  }

  // ---- drawing ----
  const vs = document.createElement('canvas'); vs.width = 96; vs.height = 60;
  const vg = vs.getContext('2d', { willReadFrequently: true });
  function mirror() { // the camera picture as a dim grid of dots, mirrored like a mirror
    const v = cam.video; if (cam.state !== 'on' || !v || v.readyState < 2) return;
    const words = !head.hidden, m = picture(), cols = W < 760 ? 48 : 88, rows = Math.round((cols * m.h) / m.w); if (vs.width !== cols || vs.height !== rows) { vs.width = cols; vs.height = rows; }
    vg.save(); vg.translate(cols, 0); vg.scale(-1, 1); vg.drawImage(v, 0, 0, cols, rows); vg.restore();
    const d = vg.getImageData(0, 0, cols, rows).data, c = m.w / cols;
    g.fillStyle = 'rgba(238,235,228,.24)'; g.beginPath();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const o = (y * cols + x) * 4, l = (0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2]) / 255, X = m.x + (x + 0.5) * c, Y = m.y + (y + 0.5) * c;
      const e = Math.min(1, Math.min(x, cols - 1 - x) / 9) * (words ? clamp((X / W - 0.4) / 0.14, 0, 1) : 1), r = l * l * c * 0.46 * (W < 760 ? (words ? 0.55 : 1) : e); // the picture fades out at its sides and under the text
      if (r < 0.5 || Y < -c || Y > H + c) continue; g.moveTo(X + r, Y); g.arc(X, Y, r, 0, 7);
    }
    g.fill();
  }
  // the hand it is tracking, drawn over your own, with the pen at your fingertip
  const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
  function drawHand() {
    if (!hand) return;
    const m = picture(), P = hand.lm.map((p) => place(p, m)), size = Math.hypot(P[0][0] - P[9][0], P[0][1] - P[9][1]), writing = pen.down;
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = clamp(size * 0.028, 1.5, 5); g.strokeStyle = 'rgba(255,255,255,.62)';
    for (const f of BONES) { g.beginPath(); f.forEach((k, i) => (i ? g.lineTo(...P[k]) : g.moveTo(...P[k]))); g.stroke(); }
    g.fillStyle = '#fff'; for (const p of P) { g.beginPath(); g.arc(p[0], p[1], clamp(size * 0.026, 1.6, 5), 0, 7); g.fill(); }
    const [x, y] = place(pen, m), r = writing ? 7 : 15;
    g.strokeStyle = g.fillStyle = writing ? '#ff3b2f' : '#fff'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(x, y, r, 0, 7); if (writing) g.fill(); else g.stroke();
  }
  function ink(list, color, width, glow, k = 0, cx = 0, cy = 0) {
    g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.lineWidth = width; g.shadowColor = '#ff2a14'; g.shadowBlur = glow;
    for (const s of list) {
      g.beginPath();
      s.forEach(([x, y], i) => { const X = x + (x - cx) * k, Y = y + (y - cy) * k; if (!i) { g.moveTo(X, Y); g.lineTo(X + 0.1, Y); } else { const [a, b] = s[i - 1], A = a + (a - cx) * k, B = b + (b - cy) * k; g.quadraticCurveTo(A, B, (A + X) / 2, (B + Y) / 2); if (i === s.length - 1) g.lineTo(X, Y); } });
      g.stroke();
    }
    g.shadowBlur = 0;
  }
  function draw(dt) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    mirror();
    const w = clamp(Math.min(W, H) * 0.05, 18, 46);
    if (mode === 'demo') { g.fillStyle = 'rgba(238,235,228,.9)'; g.font = `580 ${W < 760 ? 44 : clamp(W * 0.06, 50, 104)}px "Archivo Variable"`; g.textAlign = 'right'; g.textBaseline = 'middle'; if (W >= 760) g.fillText(`${task[0]} =`, W * 0.62, H * 0.29 + Math.min(W, H) * 0.25); else { g.textAlign = 'left'; g.fillText(`${task[0]} =`, 20, demoTop + demoH / 2); } }
    if (strokes.length) { ink(strokes, '#e10600', w * 1.5, 46); ink(strokes, '#fff4ef', w * 0.55, 0); }
    if (burst) { // the answer flies apart: red when right, grey when wrong
      burst.t += dt * (reduced ? 4 : 1.9);
      const k = 1 - (1 - Math.min(1, burst.t)) ** 3; let cx = 0, cy = 0, n = 0; for (const s of burst.strokes) for (const [x, y] of s) { cx += x; cy += y; n++; } cx /= n || 1; cy /= n || 1;
      g.globalAlpha = 1 - k; ink(burst.strokes, burst.right ? '#ff3b2f' : '#8b8894', w * (0.55 + k * 1.6), 0, k * (burst.right ? 0.55 : -0.25), cx, cy); g.globalAlpha = 1;
      if (burst.t >= 1) burst = null;
    }
    drawHand();
  }
  function frame(now) {
    raf = 0; if (!visible) return;
    const real = Math.min(0.5, (now - last) / 1000 || 0.016), dt = Math.min(0.05, real); last = now; clock += real; // the timers keep time even when frames are slow
    if (mode === 'demo') { if (reduced) { demoT = 2; } demo(reduced ? 0 : dt); }
    if (mode === 'play') { left -= real; $('sum-time').textContent = Math.max(0, Math.ceil(left)); if (left <= 0 && !cur) over(); }
    if (mode !== 'demo') judge();
    draw(dt);
    raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  resize();
  new ResizeObserver(resize).observe(cv);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (!visible) cam.quiet = false; kick(); }).observe(sec);
  document.addEventListener('visibilitychange', kick);
  return { state: () => ({ mode, score, misread, task, read: read?.top, writing: pen.down, hand: !!hand, strokes: strokes.length, left }), start };
}
