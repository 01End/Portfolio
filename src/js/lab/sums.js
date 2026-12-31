// ------------------------------------------------------------------
// Lab 2: write the answer in the air. Sums with one-digit answers, written
// across the whole screen with a mouse, a finger on the glass or, through the
// camera, a hand in the air: thumb and finger together is ink, apart is not. The judge
// is the digit network from the top of the page: it sees the same 28 × 28 picture it was
// trained on, so a badly written 7 really can cost you a point.
// ------------------------------------------------------------------
import { cam } from '../camera.js';
import { AirPen, HandLock, handPose, palmCenter } from '../visionlogic.js';
import { drawFigure, lesson, ring } from './airhand.js';
import { digitNet } from '../digitnet.js';
import { strokesToInput, toImageData, extent } from '../digits.js';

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
  let strokes = [], cur = null, lifted = 0, read = null, settled = false, burst = null, fade = null, waiting = 0, next = null, running = false, paused = false;
  const pad = document.createElement('canvas'); pad.width = pad.height = PAD;
  const history = [];

  const odds = $('sum-odds');
  const bars = Array.from({ length: 10 }, (_, d) => { const s = document.createElement('span'), i = document.createElement('i'), b = document.createElement('b'); b.textContent = d; s.append(i, b); odds.append(s); return { s, i }; });

  // on phones the demo sits between the buttons and the odds, wherever those land
  let demoTop = 0, demoH = 0, demoS = 0; const upright = () => W < 760 || (W <= 860 && H > W * 0.77), tight = () => demoH < 84 && (upright() || H < 600); // no room for it: then only the words
  function resize() { demoTop = head.offsetTop + head.offsetHeight + 34; demoH = odds.offsetTop - demoTop - 54; dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; demoS = Math.min(Math.min(W, H) * 0.5, odds.offsetTop - H * 0.29 - 44); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }

  function look() { // let the network read what is on the canvas
    if (!net || !strokes.length) { read = null; paintOdds(); return; }
    const x = strokesToInput(strokes, pad); if (!x) return;
    const p = net.read(x);
    let top = 0; for (let d = 1; d < 10; d++) if (p[d] > p[top]) top = d;
    read = { top, p, x };
    paintOdds();
  }
  function paintOdds() { bars.forEach(({ s, i }, d) => { const v = read ? read.p[d] : 0; i.style.transform = `scaleY(${Math.max(0.02, v)})`; s.classList.toggle('top', !!read && d === read.top); }); }

  // ---- the pen ----
  const down = (x, y) => { if (settled && next) next(); if (settled) return; waiting = 0; if (mode === 'play' && !running) { running = true; say(''); } cur = [[x, y]]; strokes.push(cur); look(); };
  const move = (x, y) => { if (!cur) return; const [a, b] = cur[cur.length - 1]; if (Math.hypot(x - a, y - b) < 3) return; cur.push([x, y]); look(); };
  const up = () => { if (!cur) return; cur = null; lifted = clock; };
  const wipe = () => { strokes = []; cur = null; read = null; settled = false; waiting = 0; paintOdds(); };
  const clear = () => { if (settled) return; if (strokes.length) fade = { strokes, t: 0 }; wipe(); if (mode === 'learn' && step === 2) teach(3); };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && mode !== 'play') return; if (mode === 'demo') { mode = 'free'; wipe(); say('That works. Press Start when you are ready.'); } if (mode === 'over') return; cv.setPointerCapture(e.pointerId); down(...at(e)); });
  cv.addEventListener('pointermove', (e) => move(...at(e)));
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  const say = (t) => { note.textContent = t; };
  const ask = (t) => { task = t; q.textContent = `${t[0]} =`; };

  // ---- judging: only after the pen has rested. A right answer counts at once; anything else gets time for another stroke,
  // and a ring around what it reads shows how much ----
  function judge() {
    if (settled || cur || !strokes.length || !read) { waiting = 0; return; }
    const air = !!lock.owner, p = read.p[read.top]; if (air && pen.close > 0.55) lifted = Math.max(lifted, clock - 0.4); // about to write on
    const rest = clock - lifted, sure = air ? 1.9 : 1.15, lost = air ? 2.6 : 1.8;
    if (mode === 'learn') { if (rest > (step === 1 ? 0.9 : 1.9)) { if (p < 0.5) { say('It can’t read that one. Write it bigger.'); wipe(); } else { if (say.last !== strokes) say(`It reads ${read.top}, ${(p * 100).toFixed(0)}% sure.`); say.last = strokes; if (step === 1) teach(2); else if (step === 3) wipe(); } } return; }
    if (mode === 'free') { if (rest > 1.3) { say(`The network reads ${read.top}, ${(p * 100).toFixed(0)}% sure.`); wipe(); } return; }
    if (read.top === task[1] && p > 0.4) { if (rest > (p > 0.6 ? 0.36 : 0.9)) settle(true); return; }
    if (air && pen.palm > 0) { waiting = 0; return; } // about to clear it
    waiting = clamp((rest - 0.4) / (sure - 0.4), 0, 1);
    if (p > 0.75 && rest > sure) settle(false);
    else if (p <= 0.75) { waiting = 0; if (rest > lost) { say('It can’t read that one. Write it again.'); fade = { strokes, t: 0 }; wipe(); } }
  }
  function settle(right) {
    settled = true; waiting = 0;
    burst = { right, t: 0, top: read.top, strokes }; strokes = [];
    history.push({ x: read.x, top: read.top, right });
    if (right) { score++; streak++; say(streak > 2 ? `${streak} in a row.` : ''); } else { streak = 0; misread++; say(`It read a ${read.top}. Write it again.`); }
    $('sum-score').textContent = score;
    const timer = setTimeout(() => next?.(), right ? 330 : 620); // or as soon as the next stroke starts
    next = () => { clearTimeout(timer); next = null; strokes = []; read = null; settled = false; paintOdds(); if (mode === 'play' && right) ask(sum(score)); };
  }

  function start() {
    next = null; mode = 'play'; score = 0; streak = 0; misread = 0; running = false; left = onAir() ? GAME_AIR : GAME; history.length = 0; wipe(); say('The clock starts with your first stroke.');
    head.hidden = true; coach.hidden = true; play.hidden = false; airGo.hidden = true; $('sum-score').textContent = '0'; $('sum-time').textContent = left;
    sec.classList.add('playing'); ask(sum(0));
    cv.style.touchAction = 'none';
  }
  function over() {
    next = null; mode = 'over'; wipe();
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
    say(''); if (onAir()) { airGo.textContent = 'Play again'; airGo.hidden = false; }
  }
  $('sum-go').addEventListener('click', start);
  $('sum-clear').addEventListener('click', clear);
  $('sum-again').addEventListener('click', start);
  $('sum-end').addEventListener('click', over);
  addEventListener('keydown', (e) => { if (mode === 'play' && visible && here() && (e.key === 'Backspace' || e.key === 'Delete') && !/^(input|textarea)$/i.test(document.activeElement?.tagName || '')) { e.preventDefault(); clear(); } });

  // ---- the camera: a hand in the air is the pen ----
  const camBtn = $('sum-cam'), pen = new AirPen(), lock = new HandLock(), coach = $('sum-coach'), airGo = $('air-go'), cc = $('coach-c'), cg = cc.getContext('2d');
  let hand = null, cand = null, step = 0, stepT = 0, knows = false, aim = null, target = null, aimed = -9, pressed = null, aspect = 4 / 3, pointing = 0, lostAt = 0, tipWas = '', tipAt = 0;
  try { knows = localStorage.getItem('air-knows') === '1'; } catch { /* no storage */ }
  const onAir = () => cam.state === 'on' && cam.handsReady;
  camBtn.addEventListener('click', () => { if (cam.state === 'on') cam.stop(); else cam.start(); });
  $('coach-stop').addEventListener('click', () => cam.stop());
  $('coach-skip').addEventListener('click', () => { if (step < 3) { knows = true; teach(3); } else { knows = false; teach(lock.owner ? 1 : 0); } });
  airGo.addEventListener('click', start);
  const camText = () => { camBtn.querySelector('span').textContent = cam.state === 'on' ? 'Stop the camera' : cam.state === 'loading' ? 'Starting…' : 'Use my camera'; };
  const here = () => { const r = sec.getBoundingClientRect(); return r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.55; };

  // the lesson: three things to do, each shown by a drawn hand, and each done by doing it
  const STEPS = [
    ['Hold up your open hand.', 'That hand gets the pen. Any other hand in the picture is ignored.'],
    ['Put thumb and finger together to write.', 'Write any digit, big. Open them and you can move without writing.'],
    ['To clear, hold your open hand still.', 'A ring closes around your palm. When it is full, the page is clean.'],
    ['You have it.', 'Move to Start and put your fingers together, or go on practising.'],
  ];
  function teach(n) {
    if (mode !== 'learn') { mode = 'learn'; wipe(); } if (n === 3) { knows = true; try { localStorage.setItem('air-knows', '1'); } catch { /* no storage */ } }
    step = n; stepT = clock; head.hidden = true; play.hidden = true; coach.hidden = false; airGo.hidden = n !== 3; airGo.textContent = 'Start';
    $('coach-n').textContent = n < 3 && !knows ? `${n + 1} of 3` : ''; $('coach-t').textContent = STEPS[n][0]; $('coach-p').textContent = STEPS[n][1]; $('coach-skip').querySelector('span').textContent = n < 3 ? (knows ? 'Skip' : 'Skip the lesson') : 'Show me again'; cc.hidden = n === 3;
    say(''); pen.flat = null; pen.palm = 0;
  }
  function plain() { // back to the page without a camera
    coach.hidden = true; airGo.hidden = true; if (mode !== 'learn') return; mode = 'demo'; demoT = 0; wipe(); task = DEMO[demoI]; head.hidden = false; say('');
  }

  // where the camera picture sits on the canvas: mirrored, never stretched, and the ink goes exactly where your fingertips are in it
  function picture() {
    const v = cam.video, vw = v?.videoWidth || 640, vh = v?.videoHeight || 480;
    const k = Math.min(Math.max(W / vw, H / vh), Math.min(W / vw, H / vh) * 1.25), w = vw * k, h = vh * k, x = upright() ? (W - w) / 2 : clamp(W * 0.6 - w / 2, (W - w) / 2, Math.max(0, W - w));
    return { x, y: (H - h) / 2, w, h, k };
  }
  const place = (p, m) => [m.x + (1 - p.x) * m.w, m.y + p.y * m.h];
  function letGo() { if (cur) up(); pen.reset(); lock.reset(); hand = cand = null; setAim(null); pressed?.classList.remove('pressed'); pressed = null; paused = false; }
  const setAim = (el) => { if (el === aim) return; aim?.classList.remove('aimed'); aim = el; aim?.classList.add('aimed'); };
  const targets = [airGo, $('sum-clear'), $('sum-again'), $('coach-skip')]; // what a hand in the air can press; nothing that ends the game or stops the camera by accident
  function under(x, y) { const o = cv.getBoundingClientRect(); return targets.find((el) => { if (!el.offsetParent || (upright() && el !== airGo)) return false; const r = el.getBoundingClientRect(), m = 16; return x > r.left - o.left - m && x < r.right - o.left + m && y > r.top - o.top - m && y < r.bottom - o.top + m; }) || null; }
  const TIPS = { far: 'Come a little closer.', edge: 'Move your hand into the picture.', down: 'Point your fingers up.', closed: 'Open your hand to take the pen.' };
  cam.shade = (t) => lock.shade(t);
  function ready() { if (!here()) return; if (mode === 'demo' || mode === 'free') teach(0); else if (mode === 'over') { airGo.textContent = 'Play again'; airGo.hidden = false; } else if (mode === 'play') say('Hold up your open hand.'); }

  cam.on((type, data) => {
    if (type === 'state') { camText(); if (cam.state === 'on' && here()) { if (cam.handsReady) ready(); else say('Loading the hand model…'); } if (cam.state === 'error' && here()) say(cam.message); if (cam.state !== 'on') { letGo(); plain(); } sec.classList.toggle('on-air', cam.state === 'on'); return; }
    if (type === 'hands-ready') { ready(); return; }
    if (type !== 'frame') return;
    cam.quiet = visible && here(); // while you write here, waving does nothing else
    if (!cam.quiet || !cam.handsReady) { if (hand || lock.owner) letGo(); return; }
    if (mode === 'demo' || mode === 'free') teach(0);
    const t = data.t / 1000, seen = data.hands[0] || null, m = picture(); aspect = data.vw / data.vh;
    const had = !!lock.owner, h = lock.push(seen, t, aspect), did = pen.push(h, t, aspect), learning = mode === 'learn' && step === 2; if (mode === 'learn' && step < 2) { pen.flat = null; pen.palm = 0; } lock.busy = pen.close > 0.35 || pen.speed > 0.12;
    cand = !lock.owner && seen && lock.state === 'seen' ? { lm: seen.lm, tip: lock.tip } : null;
    if (h) hand = { lm: h.lm, seen: data.t }; else if (hand && data.t - hand.seen > 300) hand = null;
    if (lock.owner && !had) { if (mode === 'learn' && step === 0) teach(knows ? 3 : 1); else if (mode === 'play' && running) say(''); }
    // no hand: say so, and the clock waits for it
    if (hand) lostAt = clock; const gone = clock - lostAt > 0.7;
    if (gone && !lock.owner) { if (cand?.tip) { if (cand.tip !== tipWas) { tipWas = cand.tip; tipAt = clock; } if (clock - tipAt > 0.9) say(TIPS[cand.tip]); } else if (mode !== 'learn' || step) say(cand ? 'Hold it still.' : 'Hold up your open hand to go on.'); say.lost = true; if (!cand?.tip) tipWas = ''; } else if (say.lost && hand) { say.lost = false; say(''); }
    paused = mode === 'play' && gone;
    // somebody who writes with a pointing finger, as in the air games they know
    pointing = h && !pen.down && handPose(h.world).pose === 'point' && pen.speed > 0.12 ? pointing + 1 : h && pen.down ? 0 : pointing; if (pointing > 25 && !strokes.length) { pointing = 0; say('Put thumb and finger together to write.'); }
    // a button can be pressed from out here: go to it, fingers together, fingers apart. Fingers that move meanwhile are writing
    const [px, py] = place(pen, m); if (h && !pen.down) { const el = under(px, py); setAim(el); if (el) { aimed = t; target = el; } } else if (!h && t - aimed > 0.3) setAim(null);
    if (did === 'down') { lock.used = true; pressed = target && t - aimed < 0.4 ? target : null; pressed?.classList.add('pressed'); setAim(null); if (mode === 'over') return; const [x, y] = place({ x: pen.path[0][0], y: pen.path[0][1] }, m); down(x, y); }
    else if (did === 'move') move(px, py);
    else if (did === 'up') {
      const path = pen.path.map(([x, y]) => place({ x, y }, m)), [x0, y0, x1, y1] = extent([path]), long = Math.hypot(x1 - x0, y1 - y0), el = pressed; if (cur && path.length > 1) { cur.length = 0; cur.push(...path); } // the pen knows better than the live ink where the stroke ended
      pressed?.classList.remove('pressed'); pressed = null;
      if (long < Math.min(W, H) * (el ? 0.08 : 0.035)) { if (cur) { strokes.pop(); cur = null; read = null; look(); lifted = clock; } el?.click(); return; } // fingers that only touched
      if (cur) { look(); up(); }
    } else if (did === 'clear' && (strokes.length || learning)) { const was = read; clear(); if (mode === 'play') say(was && was.p[was.top] > 0.6 ? `That looked like a ${was.top}. Cleared, write it again.` : 'Cleared, write it again.'); }
  });

  // ---- the demo: it plays by itself until you join in ----
  let demoI = 0, demoT = 0;
  function demo(dt) {
    demoT += dt;
    const [, ans] = task, path = INK[ans]?.[0]; if (!path) return;
    const s = upright() ? clamp(demoH, 90, W * 0.5) : demoS, ox = upright() ? W * 0.56 : W * 0.64, oy = upright() ? demoTop + (demoH - s) / 2 : H * 0.29; if (tight()) return;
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
    const words = !head.hidden || !coach.hidden, m = picture(), cols = upright() ? 48 : 88, rows = Math.round((cols * m.h) / m.w); if (vs.width !== cols || vs.height !== rows) { vs.width = cols; vs.height = rows; }
    vg.save(); vg.translate(cols, 0); vg.scale(-1, 1); vg.drawImage(v, 0, 0, cols, rows); vg.restore();
    const d = vg.getImageData(0, 0, cols, rows).data, c = m.w / cols;
    g.fillStyle = 'rgba(234,243,255,.24)'; g.beginPath();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const o = (y * cols + x) * 4, l = (0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2]) / 255, X = m.x + (x + 0.5) * c, Y = m.y + (y + 0.5) * c;
      const e = Math.min(1, Math.min(x, cols - 1 - x) / 9) * (words ? clamp((X / W - 0.4) / 0.14, 0, 1) : 1), r = l * l * c * 0.46 * (upright() ? (words ? 0.55 : 1) : e); // the picture fades out at its sides and under the text
      if (r < 0.5 || Y < -c || Y > H + c) continue; g.moveTo(X + r, Y); g.arc(X, Y, r, 0, 7);
    }
    g.fill();
  }
  // the hand that holds the pen, drawn over your own: a ring between the two fingertips that closes as they do
  const BONES = [[0, 5, 9, 13, 17, 0], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20], [0, 1, 2, 3, 4], [5, 6, 7, 8]];
  const heart = (lm, m) => place(palmCenter(lm), m);
  function drawHand() {
    const m = picture(), palmSize = (lm) => { const [a, b] = [place(lm[0], m), place(lm[9], m)]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    if (!hand) { if (cand) { const s = clamp(palmSize(cand.lm) * 0.42, 22, 90); ring(g, ...heart(cand.lm, m), s, cand.tip ? 0 : lock.progress, '#fff', 4); } return; }
    const P = hand.lm.map((p) => place(p, m)), size = palmSize(hand.lm), writing = pen.down;
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = clamp(size * 0.024, 1.5, 4);
    BONES.forEach((f, n) => { g.strokeStyle = n > 3 ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.3)'; g.beginPath(); f.forEach((k, i) => (i ? g.lineTo(...P[k]) : g.moveTo(...P[k]))); g.stroke(); });
    g.fillStyle = writing ? '#ff5a1f' : '#fff'; for (const k of [4, 8]) { g.beginPath(); g.arc(...P[k], clamp(size * 0.05, 3, 9), 0, 7); g.fill(); }
    if (pen.palm > 0 && (strokes.length || (mode === 'learn' && step === 2))) { ring(g, ...heart(hand.lm, m), clamp(size * 0.42, 22, 90), pen.palm, '#ff5a1f', 5); return; }
    const [x, y] = place(pen, m); g.strokeStyle = g.fillStyle = writing ? '#ff5a1f' : '#fff'; g.lineWidth = 3;
    g.beginPath(); g.arc(x, y, writing ? 8 : 9 + 17 * (1 - pen.close), 0, 7); if (writing) g.fill(); else g.stroke();
  }
  // what it reads and is about to take, next to the ink
  function drawReading() {
    if (!waiting || !read || !strokes.length) return;
    const [, y0, x1] = extent(strokes), r = upright() ? 24 : 32, x = Math.min(W - r - 14, x1 + r + 26), y = Math.max(r + 14, y0 + r * 0.3);
    ring(g, x, y, r, waiting, '#fff', 4); g.fillStyle = '#fff'; g.font = `600 ${Math.round(r * 1.05)}px "Google Sans Flex Variable"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(read.top, x, y + 2);
  }
  function drawLesson() {
    if (mode !== 'learn' || step > 2) return;
    const w = cc.clientWidth, h = cc.clientHeight; if (!w) return; if (cc.width !== Math.round(w * dpr) || cc.height !== Math.round(h * dpr)) { cc.width = Math.round(w * dpr); cc.height = Math.round(h * dpr); }
    cg.setTransform(dpr, 0, 0, dpr, 0, 0); lesson(cg, step, clock - stepT, w, h, reduced);
  }
  const icons = [...sec.querySelectorAll('[data-hand]')];
  function drawIcons() { for (const c of icons) { const k = Math.min(2, devicePixelRatio || 1), n = c.clientWidth || 46; c.width = c.height = n * k; const q = c.getContext('2d'); q.setTransform(k, 0, 0, k, 0, 0); const a = c.dataset.hand; drawFigure(q, a, a, 0, n * (a === 'open' ? 0.36 : 0.34), n * (a === 'pinch' ? 0.48 : 0.42), n * 0.46, { writing: a === 'pinch' }); } }
  function ink(list, color, width, glow, k = 0, cx = 0, cy = 0) {
    g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.lineWidth = width; g.shadowColor = '#ff5a1f'; g.shadowBlur = glow;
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
    if (mode === 'demo' && !tight()) { g.fillStyle = 'rgba(234,243,255,.9)'; g.font = `580 ${upright() ? 44 : clamp(W * 0.06, 50, 104)}px "Google Sans Flex Variable"`; g.textAlign = 'right'; g.textBaseline = 'middle'; if (!upright()) g.fillText(`${task[0]} =`, W * 0.62, H * 0.29 + demoS / 2); else { g.textAlign = 'left'; g.fillText(`${task[0]} =`, 20, demoTop + demoH / 2); } }
    if (strokes.length) { ink(strokes, '#ff5a1f', w * 1.5, 46); ink(strokes, '#fff4ef', w * 0.55, 0); }
    if (fade) { fade.t += dt * 3.2; g.globalAlpha = Math.max(0, 1 - fade.t) * 0.7; ink(fade.strokes, '#8797c4', w * 0.55, 0); g.globalAlpha = 1; if (fade.t >= 1) fade = null; }
    if (burst) { // the answer flies apart: red when right, grey when wrong
      burst.t += dt * (reduced ? 4 : 1.9);
      const k = 1 - (1 - Math.min(1, burst.t)) ** 3; let cx = 0, cy = 0, n = 0; for (const s of burst.strokes) for (const [x, y] of s) { cx += x; cy += y; n++; } cx /= n || 1; cy /= n || 1;
      g.globalAlpha = 1 - k; ink(burst.strokes, burst.right ? '#ff5a1f' : '#8797c4', w * (0.55 + k * 1.6), 0, k * (burst.right ? 0.55 : -0.25), cx, cy); g.globalAlpha = 1;
      if (burst.t >= 1) burst = null;
    }
    drawReading(); drawHand(); drawLesson();
  }
  function frame(now) {
    raf = 0; if (!visible) return;
    const real = Math.min(0.5, (now - last) / 1000 || 0.016), dt = Math.min(0.05, real); last = now; clock += real; // the timers keep time even when frames are slow
    if (mode === 'demo') { if (reduced) { demoT = 2; } demo(reduced ? 0 : dt); }
    if (mode === 'play') { if (running && !paused) left -= real; $('sum-time').textContent = Math.max(0, Math.ceil(left)); if (left <= 0 && !cur) over(); }
    if (mode !== 'demo') judge();
    draw(dt);
    raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  resize(); drawIcons();
  new ResizeObserver(() => { resize(); drawIcons(); }).observe(cv);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (!visible) cam.quiet = false; kick(); }).observe(sec);
  document.addEventListener('visibilitychange', kick);
  return { state: () => ({ mode, step, paused, held: !!lock.owner, score, misread, task, read: read?.top, writing: pen.down, hand: !!hand, strokes: strokes.length, left }), start };
}
