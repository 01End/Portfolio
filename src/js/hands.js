// ------------------------------------------------------------------
// "Raise your hand": the camera section. MediaPipe's HandLandmarker
// (Google, pretrained: palm detector + 21-point landmark model) finds
// the hand. Everything after that is in handlogic.js and here: the One
// Euro filter, finger states from joint angles, gestures with a frame
// debounce, a pinch with hysteresis that becomes a pen, raising your
// hand to ask a question, and the sketch network reading what you drew
// in the air. Before the camera is on, the same code reads a schematic
// hand cycling through the gestures.
// The camera is opt-in, frames never leave the tab, and it stops when
// the section scrolls out of view.
// ------------------------------------------------------------------
import { FINGERS, GESTURES, POSES, synthHand, classify, curls, fingerStates, pinchState, makeHandFilter } from './handlogic.js';
import { rasterize } from './rasterize.js';
import { loadNet, forward } from './model.js';
import { SKETCH } from '../data/sketch.js';

const $ = (id) => document.getElementById(id);
const CONNECT = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const TIPS = [4, 8, 12, 16, 20];
const HOLD_RAISE = 1200, HOLD_FIST = 500, IDLE_GUESS = 1100, STABLE = 3;

export function initHands({ reduced, scrollToId }) {
  const section = $('hands'), canvas = $('hd-canvas'), video = $('hd-video');
  const ctx = canvas.getContext('2d');
  const base = import.meta.env.BASE_URL;
  let landmarker = null, stream = null, live = false, visible = false, raf = 0;
  let smoothing = true, filter = makeHandFilter(), pinchOn = false;
  let stableG = 'none', candG = 'none', candN = 0, heldSince = 0;
  let strokes = [], penDown = false, lastInk = 0, guessed = true;
  let fpsT = performance.now(), fpsN = 0, fps = 0, detMs = 0, lastVideoTime = -1;
  const rawTrail = [], filtTrail = [];
  let sketchNet = null;

  // ---------------- panel ----------------
  const fbox = $('hd-fingers');
  const fingerRows = FINGERS.map(({ name }) => {
    const row = document.createElement('div'); row.className = 'hd-f';
    const n = document.createElement('span'); n.textContent = name;
    const bar = document.createElement('i'); const fill = document.createElement('b'); bar.append(fill);
    const st = document.createElement('em');
    row.append(n, bar, st); fbox.append(row);
    return { row, fill, st };
  });
  function showFingers(lm) {
    const c = curls(lm), s = fingerStates(lm);
    fingerRows.forEach((r, f) => {
      r.fill.style.width = `${Math.min(100, (c[f] / 180) * 100)}%`;
      r.st.textContent = `${Math.round(c[f])}° ${s[f] ? 'out' : 'in'}`;
      r.row.classList.toggle('on', s[f]);
    });
  }
  function showGesture(g) {
    const G = GESTURES[g] || GESTURES.none;
    $('hd-g-icon').textContent = G.icon;
    $('hd-g-label').textContent = G.label;
  }

  // ---------------- drawing ----------------
  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  // image coordinates → canvas pixels, matching the video's object-fit: cover, mirrored like a mirror
  function mapper() {
    const vw = live && video.videoWidth ? video.videoWidth : 640, vh = live && video.videoHeight ? video.videoHeight : 480;
    const s = Math.max(W / vw, H / vh), ox = (W - vw * s) / 2, oy = (H - vh * s) / 2;
    return (p) => [(ox + (1 - p.x) * vw * s) * dpr, (oy + p.y * vh * s) * dpr];
  }
  function drawHand(lm, L, map, { pinch, d }) {
    const P = lm.map(map);
    ctx.lineWidth = 2.2 * dpr; ctx.strokeStyle = 'rgba(238,235,228,.75)'; ctx.lineCap = 'round';
    ctx.beginPath(); CONNECT.forEach(([a, b]) => { ctx.moveTo(...P[a]); ctx.lineTo(...P[b]); }); ctx.stroke();
    const st = fingerStates(L);
    P.forEach(([x, y], n) => {
      const tip = TIPS.indexOf(n);
      const on = tip >= 0 && st[tip];
      ctx.fillStyle = on ? '#ff3b2f' : n === 0 ? '#fff' : 'rgba(238,235,228,.9)';
      if (on) { ctx.shadowColor = '#ff3b2f'; ctx.shadowBlur = 14 * dpr; }
      ctx.beginPath(); ctx.arc(x, y, (on ? 6 : n % 4 === 0 ? 4.5 : 3.2) * dpr, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    });
    // the pinch: thumb tip ↔ index tip, measured in palm widths
    ctx.setLineDash(pinch ? [] : [5 * dpr, 5 * dpr]);
    ctx.strokeStyle = pinch ? '#ff3b2f' : 'rgba(63,208,255,.8)'; ctx.lineWidth = (pinch ? 3 : 1.5) * dpr;
    ctx.beginPath(); ctx.moveTo(...P[4]); ctx.lineTo(...P[8]); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = `${11 * dpr}px "JetBrains Mono Variable", monospace`; ctx.fillStyle = pinch ? '#ff3b2f' : 'rgba(63,208,255,.95)';
    ctx.fillText(`${d.toFixed(2)} palm`, (P[4][0] + P[8][0]) / 2 + 8 * dpr, (P[4][1] + P[8][1]) / 2);
  }
  function drawStrokes(map) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5 * dpr; ctx.shadowColor = '#ff3b2f'; ctx.shadowBlur = 18 * dpr;
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
    strokes.forEach((s) => { ctx.beginPath(); s.forEach((p, i) => { const [x, y] = map({ x: 1 - p.x / vw, y: p.y / vh }); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); });
    ctx.shadowBlur = 0;
  }
  function drawIdleGrid() {
    ctx.strokeStyle = 'rgba(238,235,228,.05)'; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x * dpr, 0); ctx.lineTo(x * dpr, H * dpr); ctx.stroke(); }
    for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y * dpr); ctx.lineTo(W * dpr, y * dpr); ctx.stroke(); }
  }

  // ---------------- gestures → actions ----------------
  function stabilise(g) { // a gesture has to hold for a few frames before it counts
    if (g === candG) candN++; else { candG = g; candN = 1; }
    if (candN >= STABLE && stableG !== g) { stableG = g; heldSince = performance.now(); }
    return stableG;
  }
  function act(g, now, lm) {
    const held = now - heldSince;
    const ring = $('hd-raise');
    if (live && g === 'raised') {
      ring.hidden = false;
      ring.style.setProperty('--p', Math.min(1, held / HOLD_RAISE));
      if (held >= HOLD_RAISE) { ring.hidden = true; heldSince = Infinity; raiseHand(); }
    } else ring.hidden = true;
    if (live && g === 'fist' && held >= HOLD_FIST && strokes.length) { strokes = []; guessed = true; $('hd-guess').hidden = true; heldSince = Infinity; }
    // the pen: pinch to draw with the index fingertip (mirrored, like the video)
    if (live && g === 'pinch' && lm) {
      // store in video pixels so a 4:3 frame doesn't stretch the drawing
      const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
      const p = { x: (1 - lm[8].x) * vw, y: lm[8].y * vh };
      if (!penDown) { strokes.push([]); penDown = true; }
      const s = strokes[strokes.length - 1];
      const q = s[s.length - 1];
      if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 2.5) s.push(p);
      lastInk = now; guessed = false;
    } else penDown = false;
    if (!guessed && !penDown && strokes.length && now - lastInk > IDLE_GUESS) { guessed = true; guess(); }
  }
  function raiseHand() {
    $('hd-src').textContent = 'hand raised: taking you to the questions';
    stopCam();
    scrollToId('ask');
    setTimeout(() => $('ask-q')?.focus({ preventScroll: true }), 900);
  }
  async function guess() {
    const pts = strokes.flat();
    if (pts.length < 6) return;
    if (!sketchNet) {
      const [m, w] = await Promise.all([fetch(`${base}model/sketch.json`).then((r) => r.json()), fetch(`${base}model/sketch.dat`).then((r) => r.arrayBuffer())]);
      sketchNet = loadNet(m, w);
    }
    const x = rasterize(strokes, 'quickdraw');
    if (!x) return;
    const p = forward(sketchNet, x, new Float32Array(128).fill(1)).p;
    const top = [...p].map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    const box = $('hd-guess'); box.hidden = false;
    // what the network actually saw: your strokes, rasterised to 28×28
    const thumb = $('hd-thumb').getContext('2d'), im = thumb.createImageData(28, 28);
    for (let i = 0; i < 784; i++) { const v = x[i] * 255; im.data.set([v, v, v, 255], i * 4); }
    thumb.putImageData(im, 0, 0);
    const [p0, k0] = top[0];
    $('hd-guess-top').textContent = `${SKETCH[k0].icon} ${SKETCH[k0].name} · ${(p0 * 100).toFixed(0)}%`;
    $('hd-guess-rest').textContent = top.slice(1).map(([v, k]) => `${SKETCH[k].name} ${(v * 100).toFixed(0)}%`).join(' · ');
    const link = $('hd-guess-link');
    link.textContent = p0 < 0.5 ? 'not sure: try a bigger, simpler drawing' : `${SKETCH[k0].line} →`;
    link.href = SKETCH[k0].project ? '#work' : '#about';
    link.dataset.project = SKETCH[k0].project || '';
  }
  $('hd-guess-link').addEventListener('click', () => {
    const id = $('hd-guess-link').dataset.project;
    const row = id && document.querySelector(`.row[data-id="${id}"]`);
    if (row && !row.classList.contains('open')) row.querySelector('.row-btn').click();
  });

  // jitter: frame-to-frame wobble of the index fingertip, raw vs filtered. The
  // second difference p[t] − 2p[t−1] + p[t−2] is ~0 for smooth motion, so this
  // measures noise, not movement. In video pixels.
  function jitter(trail) {
    if (trail.length < 8) return 0;
    let s = 0;
    for (let i = 2; i < trail.length; i++) s += Math.hypot(trail[i].x - 2 * trail[i - 1].x + trail[i - 2].x, trail[i].y - 2 * trail[i - 1].y + trail[i - 2].y);
    return s / (trail.length - 2);
  }
  // Landmarks come normalised to the frame's width and height separately; the
  // geometry needs equal units, so x is scaled by the aspect ratio first.
  const aspect = () => (live && video.videoWidth ? video.videoWidth / video.videoHeight : 640 / 480);
  const toLogic = (lm, A) => lm.map((p) => ({ x: p.x * A, y: p.y, z: (p.z || 0) * A }));
  const fromLogic = (lm, A) => lm.map((p) => ({ x: p.x / A, y: p.y, z: p.z / A }));

  // ---------------- loop ----------------
  let idleT = 0;
  const poseOrder = ['open', 'point', 'peace', 'rock', 'thumbs', 'fist', 'pinch'];
  function idleHand(t) { // the schematic hand: ease between poses, the logic reads it live
    const n = poseOrder.length, u = (t / 1.6) % n, a = Math.floor(u), f = Math.min(1, (u - a) * 2.2);
    const A = POSES[poseOrder[a]], B = POSES[poseOrder[(a + 1) % n]];
    const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
    const flex = A.flex.map((r, i) => r.map((v, k) => v + (B.flex[i][k] - v) * e));
    const pin = e > 0.5 ? !!B.pinch : !!A.pinch;
    return synthHand({ flex, pinch: pin, wrist: { x: (640 / 480) * 0.5 + Math.sin(t * 0.7) * 0.04, y: 0.8 }, scale: 1.45 }); // logic space
  }
  function frame(now) {
    raf = 0;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const map = mapper(), A = aspect();
    let lm = null; // normalised to the frame, for drawing
    if (live && landmarker && video.readyState >= 2) {
      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const t0 = performance.now();
        const res = landmarker.detectForVideo(video, now);
        detMs = detMs * 0.85 + (performance.now() - t0) * 0.15;
        fpsN++;
        const raw = res.landmarks?.[0];
        if (raw) {
          const f = filter(raw, now / 1000);
          lm = smoothing ? f : raw;
          const vw = video.videoWidth, vh = video.videoHeight;
          rawTrail.push({ x: raw[8].x * vw, y: raw[8].y * vh }); filtTrail.push({ x: f[8].x * vw, y: f[8].y * vh });
          if (rawTrail.length > 15) { rawTrail.shift(); filtTrail.shift(); }
          $('hd-hand').textContent = res.handedness?.[0]?.[0]?.categoryName?.toLowerCase() || 'hand';
        } else { rawTrail.length = 0; filtTrail.length = 0; $('hd-hand').textContent = 'no hand'; }
        hand = lm;
      } else lm = hand;
      if (now - fpsT > 1000) { fps = (fpsN * 1000) / (now - fpsT); fpsN = 0; fpsT = now; }
      $('hd-perf').textContent = `${fps.toFixed(0)} fps · ${detMs.toFixed(1)} ms per frame`;
      $('hd-jit').textContent = rawTrail.length >= 8 ? `${jitter(rawTrail).toFixed(2)} px raw → ${jitter(filtTrail).toFixed(2)} px filtered` : '–';
    } else if (!live) {
      drawIdleGrid();
      if (!reduced) idleT += 1 / 60;
      lm = fromLogic(idleHand(idleT), A);
    }
    if (lm) {
      const L = toLogic(lm, A); // equal units for the geometry
      const ps = pinchState(L, pinchOn); pinchOn = ps.on;
      const g = live ? stabilise(classify(L, pinchOn)) : classify(L, pinchOn);
      showGesture(g); showFingers(L);
      act(g, now, lm);
      drawHand(lm, L, map, { pinch: pinchOn, d: ps.d });
    } else if (live) { showGesture('none'); act('none', now, null); }
    if (strokes.length) drawStrokes(map);
    if (visible) raf = requestAnimationFrame(frame);
  }
  let hand = null;
  const kick = () => { if (visible && !raf) raf = requestAnimationFrame(frame); };

  // ---------------- camera ----------------
  const camBtn = $('hd-cam');
  async function startCam() {
    camBtn.disabled = true;
    try {
      if (!landmarker) {
        $('hd-src').textContent = 'loading the hand model (8 MB, once)…';
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const files = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
        const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: `${base}mediapipe/hand_landmarker.task`, delegate }, runningMode: 'VIDEO', numHands: 1 });
        try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
      }
      $('hd-src').textContent = 'starting the camera…';
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
      video.srcObject = stream; await video.play();
      live = true; filter = makeHandFilter(); strokes = []; guessed = true; stableG = candG = 'none';
      section.classList.add('live');
      camBtn.querySelector('span').textContent = 'Stop camera';
      $('hd-src').textContent = 'your camera · processed in this tab, never uploaded';
    } catch (e) {
      stopCam();
      $('hd-src').textContent = /Permission|NotAllowed/i.test(String(e)) ? 'camera blocked: allow it in the address bar and try again' : 'could not start the camera or the hand model on this device';
    } finally { camBtn.disabled = false; kick(); }
  }
  function stopCam() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null; video.srcObject = null; live = false; hand = null;
    section.classList.remove('live');
    $('hd-raise').hidden = true;
    camBtn.querySelector('span').textContent = 'Turn on my camera';
    $('hd-perf').textContent = 'camera off'; $('hd-jit').textContent = '–'; $('hd-hand').textContent = 'schematic';
  }
  camBtn.addEventListener('click', () => (live ? (stopCam(), $('hd-src').textContent = 'camera off') : startCam()));
  $('hd-smooth').addEventListener('click', () => {
    smoothing = !smoothing;
    $('hd-smooth').classList.toggle('on', smoothing);
    $('hd-smooth').setAttribute('aria-pressed', String(smoothing));
    $('hd-smooth').querySelector('span').textContent = smoothing ? 'One Euro filter: on' : 'One Euro filter: off';
  });
  $('hd-clear').addEventListener('click', () => { strokes = []; guessed = true; $('hd-guess').hidden = true; });

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting; kick();
    if (!visible && live) { stopCam(); $('hd-src').textContent = 'camera stopped when you scrolled away'; }
  }, { rootMargin: '40px' }).observe(section);
  stopCam();
  $('hd-src').textContent = 'camera off · the schematic hand is read by the same code';
}
