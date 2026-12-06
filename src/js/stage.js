// ------------------------------------------------------------------
// The stage: a 300vh section with a sticky viewport. Scroll progress
// p (0 → 1) fades the hero out, dives through the name into the
// network, and brings up the interactive controls. Two networks share
// the same shape: one reads digits (MNIST), the other ten things from
// my work (Quick, Draw!). Draw, load a held-out test example, ask it
// why (input-gradient saliency),
// slide the input into a real digit of another class and mark where
// the prediction flips, break the network (switch neurons off), or
// fool it (PGD adversarial attack).
// ------------------------------------------------------------------
import { loadNet, forward, pgd, argmax, loadProbe, probeImage, cacheLayer1, evaluateProbe, inputGradient } from './model.js';
import { rasterize } from './rasterize.js';
import { SKETCH } from '../data/sketch.js';

const DIGITS = Array.from({ length: 10 }, (_, d) => String(d));
const FILES = {
  digits: ['digits.json', 'digits.dat', 'probe.dat'],
  sketch: ['sketch.json', 'sketch.dat', 'sketch_probe.dat'],
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + '%' : '–');
const $ = (id) => document.getElementById(id);

export function initStage({ heroName, zoom, reduced }) {
  const stage = $('stage');
  const heroUI = $('hero-ui'), netUI = $('net-ui'), cue = $('scroll-cue');
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }, { rootMargin: '100px' }).observe(stage);

  const progress = () => {
    const r = stage.getBoundingClientRect();
    const span = stage.offsetHeight - innerHeight;
    return span > 0 ? clamp(-r.top / span, 0, 1) : 0;
  };
  function applyUI(p) {
    const heroOut = smooth(0.02, 0.26, p), netIn = smooth(0.3, 0.55, p);
    heroUI.style.opacity = String(1 - heroOut);
    heroUI.style.transform = `translateY(${-heroOut * 90}px)`;
    heroUI.classList.toggle('off', heroOut > 0.4);
    heroUI.style.visibility = heroOut > 0.98 ? 'hidden' : '';
    cue.style.opacity = String(1 - heroOut);
    netUI.style.opacity = String(netIn);
    netUI.classList.toggle('live', netIn > 0.6);
    heroName.apply(p, heroOut, zoom.v);
    return { heroOut, netIn };
  }

  // ---------------- model state ----------------
  let net = null, probe = null, A1 = null, baseAcc = null, scene = null, good = [];
  let mode = 'digits', labels = DIGITS;
  const models = {};
  const isSketch = () => mode === 'sketch';
  const mask = new Float32Array(128).fill(1);
  let X = new Float32Array(784), X0 = null, fooled = false, current = null, source = '', srcIdx = -1;
  let autoplay = true;

  // ---------------- drawing pad (MNIST-style preprocessing) ----------------
  const PADN = 280;
  const pad = $('pad');
  const pctx = pad.getContext('2d', { willReadFrequently: true });
  const clearPad = () => { pctx.fillStyle = '#000'; pctx.fillRect(0, 0, PADN, PADN); };
  clearPad();
  const small = document.createElement('canvas');
  small.width = 28; small.height = 28;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  let drawing = false, lastPt = null, padDirty = false, padRaf = 0;
  let strokes = []; // the drawing as vectors, for the sketch network's preprocessing
  const toPad = (e) => { const r = pad.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * PADN, y: ((e.clientY - r.top) / r.height) * PADN }; };
  function stroke(a, b) {
    pctx.strokeStyle = '#fff'; pctx.lineWidth = isSketch() ? 9 : 20; pctx.lineCap = 'round'; pctx.lineJoin = 'round';
    pctx.beginPath(); pctx.moveTo(a.x, a.y); pctx.lineTo(b.x, b.y); pctx.stroke();
    padDirty = true;
    if (!padRaf) padRaf = requestAnimationFrame(() => { padRaf = 0; readPad(); });
  }
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault(); pad.setPointerCapture(e.pointerId); autoplay = false; endCross();
    if (!padDirty) { clearPad(); strokes = []; }
    drawing = true; lastPt = toPad(e); strokes.push([lastPt]); stroke(lastPt, lastPt);
  });
  function endCross() { crossing++; $('cross').hidden = true; }
  pad.addEventListener('pointermove', (e) => { if (!drawing) return; const p = toPad(e); strokes[strokes.length - 1].push(p); stroke(lastPt, p); lastPt = p; });
  pad.addEventListener('pointerup', () => { drawing = false; });
  pad.addEventListener('pointercancel', () => { drawing = false; });
  function readPad() {
    if (isSketch()) { const x = rasterize(strokes, 'quickdraw'); if (x) setInput(x, { source: 'drawn' }); return; }
    const img = pctx.getImageData(0, 0, PADN, PADN).data;
    let minX = PADN, minY = PADN, maxX = 0, maxY = 0, found = false;
    for (let y = 0; y < PADN; y++) for (let x = 0; x < PADN; x++) if (img[(y * PADN + x) * 4] > 20) { found = true; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    if (!found) return;
    // crop → longest side to 20px → centre in 28×28 → shift centre of mass to the middle
    const bw = maxX - minX + 1, bh = maxY - minY + 1, sc = 20 / Math.max(bw, bh);
    const dw = Math.max(1, Math.round(bw * sc)), dh = Math.max(1, Math.round(bh * sc));
    sctx.fillStyle = '#000'; sctx.fillRect(0, 0, 28, 28);
    sctx.drawImage(pad, minX, minY, bw, bh, (28 - dw) / 2, (28 - dh) / 2, dw, dh);
    let d = sctx.getImageData(0, 0, 28, 28).data;
    let s = 0, sx = 0, sy = 0;
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) { const v = d[(y * 28 + x) * 4]; s += v; sx += x * v; sy += y * v; }
    const dx = Math.round(13.5 - sx / s), dy = Math.round(13.5 - sy / s);
    if (dx || dy) { const sh = sctx.getImageData(0, 0, 28, 28); sctx.fillStyle = '#000'; sctx.fillRect(0, 0, 28, 28); sctx.putImageData(sh, dx, dy); d = sctx.getImageData(0, 0, 28, 28).data; }
    const x = new Float32Array(784);
    for (let i = 0; i < 784; i++) x[i] = d[i * 4] / 255;
    setInput(x, { source: 'drawn' });
  }
  function showOnPad(x) {
    const g = sctx.createImageData(28, 28);
    for (let i = 0; i < 784; i++) { const v = x[i] * 255; g.data[i * 4] = v; g.data[i * 4 + 1] = v; g.data[i * 4 + 2] = v; g.data[i * 4 + 3] = 255; }
    sctx.putImageData(g, 0, 0);
    clearPad();
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(small, 0, 0, PADN, PADN);
    pctx.imageSmoothingEnabled = true;
    padDirty = false;
    strokes = [];
  }

  // ---------------- readouts ----------------
  const hist = $('hist');
  const cols = [];
  for (let d = 0; d < 10; d++) {
    const c = document.createElement('button');
    c.type = 'button'; c.dataset.hover = '';
    const i = document.createElement('i'); const s = document.createElement('span');
    c.append(i, s); hist.append(c); cols.push({ c, i, s });
    c.addEventListener('click', () => crossTo(d));
  }
  function setLabels() {
    cols.forEach(({ c, s }, d) => {
      s.textContent = isSketch() ? SKETCH[d].icon : labels[d];
      c.title = labels[d];
      c.setAttribute('aria-label', `Slide the input into a real ${labels[d]}`);
    });
    hist.classList.toggle('icons', isSketch());
  }
  setLabels();

  // ---------------- why? (saliency) ----------------
  // d log p(top) / d pixels: where extra ink would raise (red) or lower (cyan)
  // the network's confidence in its own answer.
  const whyC = $('pad-why'), whyCtx = whyC.getContext('2d'), whyImg = whyCtx.createImageData(28, 28);
  let whyOn = false;
  // SmoothGrad (Smilkov et al., 2017): average the gradient over noisy copies
  // of the input, then blur lightly, so the map shows regions, not pixel noise.
  let seed = 1;
  const noise = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  function drawWhy(top) {
    if (!whyOn || !net) return;
    const acc = new Float32Array(784), xn = new Float32Array(784), N = 8;
    for (let n = 0; n < N; n++) {
      for (let i = 0; i < 784; i++) xn[i] = Math.min(1, Math.max(0, X[i] + noise() * 0.5));
      const g = inputGradient(net, xn, mask, top);
      for (let i = 0; i < 784; i++) acc[i] -= g[i] / N; // minus: direction that raises log p(top)
    }
    const sm = new Float32Array(784);
    let scale = 0;
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
      let t = 0, w = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const yy = y + j, xx = x + i; if (yy < 0 || yy > 27 || xx < 0 || xx > 27) continue; const k = i || j ? 1 : 2; t += acc[yy * 28 + xx] * k; w += k; }
      sm[y * 28 + x] = t / w;
      scale = Math.max(scale, Math.abs(t / w));
    }
    const d = whyImg.data;
    for (let i = 0; i < 784; i++) {
      const v = sm[i] / (scale || 1), o = i * 4;
      if (v > 0) { d[o] = 255; d[o + 1] = 40; d[o + 2] = 20; } else { d[o] = 63; d[o + 1] = 208; d[o + 2] = 255; }
      d[o + 3] = Math.round(Math.min(1, Math.abs(v) ** 1.3 * 1.4) * 215);
    }
    whyCtx.putImageData(whyImg, 0, 0);
    $('why-d').textContent = `more sure it's a ${labels[top]}`;
  }
  $('why-btn').addEventListener('click', () => {
    whyOn = !whyOn;
    $('why-btn').setAttribute('aria-pressed', String(whyOn));
    $('pad-why').parentElement.parentElement.classList.toggle('why-on', whyOn);
    if (current) drawWhy(argmax(current.p));
  });

  // ---------------- layer-1 neurons: what each one looks for ----------------
  const nrow = $('nrow');
  const tiles = Array.from({ length: 5 }, () => {
    const t = document.createElement('div'); t.className = 'ntile';
    const c = document.createElement('canvas'); c.width = 28; c.height = 28;
    const b = document.createElement('b');
    t.append(c, b); nrow.append(t);
    return { t, ctx: c.getContext('2d'), b };
  });
  let neuronImgs = null;
  function buildNeuronImgs() {
    neuronImgs = [];
    for (let j = 0; j < 128; j++) {
      let m = 0;
      for (let i = 0; i < 784; i++) m = Math.max(m, Math.abs(net.W1[i * 128 + j]));
      const im = new ImageData(28, 28);
      for (let i = 0; i < 784; i++) {
        const v = net.W1[i * 128 + j] / (m || 1), o = i * 4, k = Math.min(1, Math.abs(v) * 1.6);
        const c = v > 0 ? [255, 50, 30] : [63, 208, 255];
        im.data[o] = 6 + c[0] * k; im.data[o + 1] = 6 + c[1] * k; im.data[o + 2] = 9 + c[2] * k; im.data[o + 3] = 255;
      }
      neuronImgs.push(im);
    }
  }
  function drawNeurons(f) {
    if (!neuronImgs) return;
    const top = [...f.a1].map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, tiles.length);
    tiles.forEach((tl, n) => {
      const [v, j] = top[n];
      tl.ctx.putImageData(neuronImgs[j], 0, 0);
      tl.b.textContent = v.toFixed(1);
      tl.t.title = `neuron ${j} fires ${v.toFixed(2)}. Red pixels excite it, cyan inhibit it.`;
      tl.t.classList.toggle('dead', v <= 0);
    });
  }

  function setInput(x, opts = {}) {
    if (!net) return;
    X = x; source = opts.source || ''; srcIdx = opts.idx ?? -1;
    if (source !== 'cross' && !$('cross').hidden) endCross();
    if (!opts.keepFooled) { fooled = false; X0 = null; }
    const t0 = performance.now();
    const f = forward(net, X, mask);
    const ms = performance.now() - t0;
    current = f;
    const top = argmax(f.p);
    $('pred').textContent = labels[top];
    $('pred').classList.toggle('word', isSketch());
    $('pred-conf').textContent = pct(f.p[top]);
    cols.forEach(({ c, i }, d) => { i.style.height = Math.max(2, f.p[d] * 100) + '%'; c.classList.toggle('top', d === top); });
    const unit = isSketch() ? 'sketch' : 'digit';
    $('hud-l').textContent = source === 'test' ? `live inference · test ${unit} #${String(srcIdx).padStart(4, '0')}` : source === 'adv' ? 'live inference · adversarial input' : source === 'cross' ? 'live inference · crossing the decision boundary' : 'live inference · your drawing';
    $('hud-m').textContent = `pred ${labels[top]} · ${pct(f.p[top])} · ${ms.toFixed(2)} ms`;
    // in "my world" mode every class points at the work it stands for
    const link = $('pred-link');
    link.hidden = !isSketch();
    if (isSketch()) {
      const c = SKETCH[top];
      link.textContent = f.p[top] < 0.5 ? 'not sure yet: keep drawing' : `${c.icon} ${c.line} →`;
      link.href = c.project ? `#work` : '#about';
      link.dataset.project = c.project || '';
    }
    if (opts.showPad !== false && source !== 'drawn') showOnPad(X);
    scene?.update(f, X, mask);
    drawWhy(top);
    drawNeurons(f);
  }

  // ---------------- cross the boundary ----------------
  // Slide the current input, pixel by pixel, into the most similar real test
  // digit of class k, and mark the point where the prediction flips.
  const cross = $('cross'), crossC = $('cross-c'), crossCtx = crossC.getContext('2d');
  let crossing = 0;
  function crossTo(k) {
    if (!net || !current) return;
    autoplay = false;
    const from = argmax(current.p);
    const base = Float32Array.from(X);
    let nb = 0; for (let i = 0; i < 784; i++) nb += base[i] * base[i];
    let best = -1, bestS = -Infinity;
    for (const idx of good) {
      if (probe.y[idx] !== k) continue;
      let dot = 0, nt = 0;
      for (let i = 0; i < 784; i++) { const v = probe.img[idx * 784 + i] / 255; dot += v * base[i]; nt += v * v; }
      const sim = nb > 0 ? dot / Math.sqrt(nb * nt) : Math.random();
      if (sim > bestS) { bestS = sim; best = idx; }
    }
    if (best < 0) return;
    const target = probeImage(probe, best);
    const curve = [];
    let flip = -1;
    const run = ++crossing, t0 = performance.now(), dur = reduced ? 0 : 1900;
    cross.hidden = false;
    const x = new Float32Array(784);
    const step = (now) => {
      if (run !== crossing) return;
      const u = dur ? Math.min(1, (now - t0) / dur) : 1;
      const t = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2; // ease in-out
      for (let i = 0; i < 784; i++) x[i] = base[i] * (1 - t) + target[i] * t;
      setInput(Float32Array.from(x), { source: 'cross', idx: best });
      const p = current.p;
      curve.push([t, p[from], p[k]]);
      if (flip < 0 && argmax(p) === k) flip = t;
      drawCross(curve, flip, from, k);
      if (u < 1) requestAnimationFrame(step);
      else if (from !== k) flash();
    };
    requestAnimationFrame(step);
  }
  function drawCross(curve, flip, from, k) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(crossC.clientWidth * dpr), H = Math.round(crossC.clientHeight * dpr);
    if (crossC.width !== W || crossC.height !== H) { crossC.width = W; crossC.height = H; }
    crossCtx.clearRect(0, 0, W, H);
    const line = (idx, color) => {
      crossCtx.strokeStyle = color; crossCtx.lineWidth = 1.6 * dpr; crossCtx.beginPath();
      curve.forEach((c, i) => { const px = c[0] * W, py = H - 2 * dpr - c[idx] * (H - 4 * dpr); if (i) crossCtx.lineTo(px, py); else crossCtx.moveTo(px, py); });
      crossCtx.stroke();
    };
    if (from !== k) line(1, 'rgba(238,235,228,.75)');
    line(2, '#ff3b2f');
    if (flip >= 0) {
      crossCtx.fillStyle = '#ff3b2f';
      crossCtx.fillRect(flip * W - dpr, 0, 2 * dpr, H);
    }
    const A = labels[from], B = labels[k];
    $('cross-t').textContent = from === k ? `already a ${B}: sliding into a real one` : flip >= 0 ? `${A} → ${B} at ${Math.round(flip * 100)}% of the way` : `p(${B}) climbing…`;
  }
  function maskChanged() {
    const off = 128 - mask.reduce((a, b) => a + b, 0);
    const r = evaluateProbe(net, probe, A1, mask);
    const acc = $('acc');
    acc.textContent = off ? `${pct(baseAcc)} → ${pct(r.acc)}` : pct(r.acc);
    acc.classList.toggle('down', off > 0);
    $('mode-l').textContent = 'neurons off';
    $('mode-v').textContent = `${off} / 128`;
    if (current) setInput(X, { source, idx: srcIdx, keepFooled: fooled, showPad: false });
  }
  const loadTest = (k) => setInput(probeImage(probe, k), { source: 'test', idx: k });
  const randomTest = () => loadTest(good[Math.floor(Math.random() * good.length)]);

  function flash() { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  function glitch(text, soft) { const g = $('glitch'); $('glitch-t').textContent = text; g.classList.remove('on'); void g.offsetWidth; g.classList.add('on'); if (!soft) flash(); }

  $('pad-clear').addEventListener('click', () => { autoplay = false; endCross(); clearPad(); padDirty = false; });
  $('pad-sample').addEventListener('click', () => { autoplay = false; endCross(); if (probe) randomTest(); });
  $('ko').addEventListener('click', () => {
    if (!current) return;
    autoplay = false;
    // switch off the 10 neurons that fire hardest on this input
    [...current.z1].map((v, j) => [v, j]).filter(([, j]) => mask[j]).sort((a, b) => b[0] - a[0]).slice(0, 10).forEach(([, j]) => { mask[j] = 0; });
    maskChanged();
    flash();
  });
  $('restore').addEventListener('click', () => {
    if (!net) return;
    autoplay = false;
    mask.fill(1);
    const orig = fooled && X0 ? X0 : X;
    fooled = false; X0 = null;
    maskChanged();
    setInput(orig, { source: source === 'adv' ? 'test' : source, idx: srcIdx });
  });
  $('eps').addEventListener('input', (e) => { $('eps-v').textContent = Number(e.target.value).toFixed(2); });
  $('fool').addEventListener('click', () => {
    if (!current) return;
    autoplay = false;
    const eps = Number($('eps').value);
    const base = X0 || X;
    const r = pgd(net, base, mask, eps);
    const after = argmax(forward(net, r.x, mask).p);
    if (after === r.y) { glitch(`held at ε ${eps.toFixed(2)}`, true); return; }
    let changed = 0;
    for (let i = 0; i < 784; i++) if (Math.abs(r.x[i] - base[i]) > 1e-3) changed++;
    X0 = base; fooled = true;
    setInput(r.x, { source: 'adv', keepFooled: true, idx: srcIdx });
    $('mode-l').textContent = `ε ${eps.toFixed(2)} · ${r.flippedAt} steps`;
    $('mode-v').textContent = `${changed} px nudged`;
    glitch(isSketch() ? `${SKETCH[r.y].icon} → ${SKETCH[after].icon}` : `${r.y} → ${after}`);
  });

  // ---------------- frame loop ----------------
  let running = false, last = 0, mx = 0, my = 0;
  window.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  function frame(now) {
    if (!visible) { running = false; return; }
    running = true;
    const t = now / 1000;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const p = progress();
    const { netIn } = applyUI(p);
    scene?.render({ t, dt, pose: smooth(0.04, 0.55, p), netIn, name: heroName.N, mx, my });
    requestAnimationFrame(frame);
  }
  function kick() { if (!running) requestAnimationFrame(frame); }
  kick();

  // ---------------- models: weights + held-out probe set, loaded on demand ----------------
  const base = import.meta.env.BASE_URL;
  async function loadModel(name) {
    if (models[name]) return models[name];
    const [jf, wf, pf] = FILES[name];
    const [manifest, wbuf, pbuf] = await Promise.all([
      fetch(`${base}model/${jf}`).then((r) => r.json()),
      fetch(`${base}model/${wf}`).then((r) => r.arrayBuffer()),
      fetch(`${base}model/${pf}`).then((r) => r.arrayBuffer()),
    ]);
    const m = { manifest, net: loadNet(manifest, wbuf) };
    m.probe = loadProbe(pbuf);
    m.A1 = cacheLayer1(m.net, m.probe);
    const r = evaluateProbe(m.net, m.probe, m.A1, new Float32Array(128).fill(1));
    m.baseAcc = r.acc;
    m.good = [];
    for (let k = 0; k < m.probe.n; k++) if (r.correct[k]) m.good.push(k);
    models[name] = m;
    return m;
  }
  function useModel(name) {
    const m = models[name];
    mode = name; labels = name === 'sketch' ? SKETCH.map((c) => c.name) : DIGITS;
    ({ net, probe, A1, baseAcc, good } = m);
    mask.fill(1); fooled = false; X0 = null;
    buildNeuronImgs();
    setLabels();
    scene?.setNet(net, labels);
    $('pad-sample').querySelector('span').textContent = name === 'sketch' ? 'Test sketch' : 'Test digit';
    $('hist-h').textContent = name === 'sketch' ? 'click one: your drawing slides into a real one' : 'click a digit: your input slides into a real one';
    pad.setAttribute('aria-label', name === 'sketch' ? `Drawing pad. Draw one of: ${labels.join(', ')}.` : 'Drawing pad. Draw a digit from 0 to 9.');
    const hint = $('sk-hint');
    hint.hidden = name !== 'sketch';
    hint.textContent = SKETCH.map((c) => c.icon).join(' ');
    hint.title = labels.join(', ');
    document.querySelectorAll('.mode-seg button').forEach((b) => { const on = b.dataset.mode === name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  document.querySelectorAll('.mode-seg button').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.mode === mode) return;
    autoplay = false; endCross();
    b.classList.add('busy');
    try { await loadModel(b.dataset.mode); } catch { b.classList.remove('busy'); $('hud-l').textContent = 'model files unavailable'; return; }
    b.classList.remove('busy');
    useModel(b.dataset.mode);
    clearPad(); padDirty = false; strokes = [];
    maskChanged();
    randomTest();
  }));
  // the prediction link opens the matching project in the work list
  $('pred-link').addEventListener('click', () => {
    const id = $('pred-link').dataset.project;
    if (!id) return;
    const row = document.querySelector(`.row[data-id="${id}"]`);
    if (row && !row.classList.contains('open')) row.querySelector('.row-btn').click();
  });

  (async () => {
    try {
      await loadModel('digits');
      useModel('digits');
      $('param-count').textContent = net.params.toLocaleString('en-US');
      try {
        const { createScene } = await import('./scene.js');
        scene = createScene({ canvas: $('gl'), net, labelsBox: $('labels') });
      } catch {
        stage.classList.add('no-gl');
      }
      maskChanged();
      loadTest(good[3]);
      if (!reduced) setInterval(() => { if (autoplay && visible && !document.hidden) randomTest(); }, 2600);
    } catch {
      $('hud-l').textContent = 'model files unavailable';
    }
  })();
}
