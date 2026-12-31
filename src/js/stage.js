// ------------------------------------------------------------------
// The stage: a tall section with a sticky viewport. Scroll progress
// p (0 → 1) fades the hero out, flies past the name on a robot's chest and into its red
// eye, which opens onto the network, and brings up the interactive controls: draw a digit,
// load a held-out test digit, ask it why (input-gradient saliency),
// slide the input into a real digit of another class and mark where
// the prediction flips, break the network (switch neurons off), or
// fool it (PGD adversarial attack). It also runs the frame loop of the
// canvas behind the page, which hands over to story.js after the stage.
// ------------------------------------------------------------------
import { phone, sideways } from './drawer.js';
import { forward, pgd, argmax, loadProbe, probeImage, cacheLayer1, evaluateProbe, inputGradient } from './model.js';
import { cam } from './camera.js';
import { digitNet } from './digitnet.js';
import { toInput } from './digits.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const pct = (v, d = 1) => (Number.isFinite(v) ? (v * 100).toFixed(d) + '%' : '–');
const $ = (id) => document.getElementById(id);

const DIVE = 0.47; // the share of the stage spent flying into the robot's eye

export function initStage({ dune, reduced, story, projects, letters }) {
  const stage = $('stage'), view = $('stage-view'), canvas = $('gl');
  // on a phone: the part of the screen that is left for the network, from the headline down to the controls
  let band = null; const clearBand = () => { const h = $('network'), p = document.querySelector('.net-panel'); band = !phone.matches ? null : sideways() ? [h.offsetTop + h.offsetHeight + 4, p.offsetTop + p.offsetHeight - 8, p.offsetLeft] : [h.offsetTop + h.offsetHeight + 6, p.offsetTop - 6, innerWidth]; }; new ResizeObserver(clearBand).observe($('net-ui')); new ResizeObserver(clearBand).observe(document.querySelector('.net-panel')); document.fonts?.ready.then(clearBand);
  const heroUI = $('hero-ui'), duneC = $('dune'), netUI = $('net-ui'), cue = $('scroll-cue'), hudEl = view.querySelector('.hud');
  // the canvas shows through the stage, the story and the contact section
  let visible = true, stageOn = true;
  const showing = new Set([stage]);
  const watch = new IntersectionObserver((es) => {
    es.forEach((e) => (e.isIntersecting ? showing.add(e.target) : showing.delete(e.target)));
    stageOn = showing.has(stage); visible = showing.size > 0; canvas.style.visibility = visible ? '' : 'hidden';
    if (visible) kick();
  }, { rootMargin: '60px' });
  [stage, ...story.nodes].forEach((n) => watch.observe(n));

  const progress = () => {
    const r = stage.getBoundingClientRect();
    const span = stage.offsetHeight - view.offsetHeight;
    return span > 0 ? clamp(-r.top / span, 0, 1) : 0;
  };
  function applyUI(p) {
    const heroOut = smooth(0.01, 0.13, p), netIn = smooth(DIVE + 0.01, 0.57, p);
    const flying = letters?.active; // the name goes past the camera letter by letter; without letters it all slides away
    heroUI.style.opacity = String(1 - (flying ? smooth(0.1, 0.16, p) : heroOut)); if (dune) dune.M.out = 1 - heroOut;
    heroUI.style.transform = flying ? '' : `translateY(${heroOut * 60}px)`; if (flying) { letters.dive(clamp(p / 0.16, 0, 1)); heroUI.style.setProperty('--rest', (1 - smooth(0.015, 0.085, p)).toFixed(3)); }
    heroUI.classList.toggle('off', heroOut > 0.4);
    heroUI.style.visibility = p > 0.165 ? 'hidden' : '';
    cue.style.opacity = String(1 - heroOut);
    // the controls bow out before the neurons leave and the background turns
    const leave = smooth(0.84, 0.91, p), on = netIn * (1 - leave);
    netUI.style.opacity = String(on);
    netUI.style.visibility = on < 0.01 && p > 0.5 ? 'hidden' : '';
    netUI.classList.toggle('live', on > 0.6);
    $('vignette').style.opacity = hudEl.style.opacity = String(on);
    return { heroOut, netIn: on };
  }

  // ---------------- model state ----------------
  let net = null, probe = null, A1 = null, baseAcc = null, scene = null, good = [];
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
  const sctx = small.getContext('2d');
  let drawing = false, lastPt = null, padDirty = false, padRaf = 0;
  const toPad = (e) => { const r = pad.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * PADN, y: ((e.clientY - r.top) / r.height) * PADN }; };
  function stroke(a, b) {
    pctx.strokeStyle = '#fff'; pctx.lineWidth = 20; pctx.lineCap = 'round'; pctx.lineJoin = 'round';
    pctx.beginPath(); pctx.moveTo(a.x, a.y); pctx.lineTo(b.x, b.y); pctx.stroke();
    padDirty = true;
    if (!padRaf) padRaf = requestAnimationFrame(() => { padRaf = 0; readPad(); });
  }
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); autoplay = false; endCross(); if (!padDirty) clearPad(); drawing = true; lastPt = toPad(e); stroke(lastPt, lastPt); });
  function endCross() { crossing++; $('cross').hidden = true; }
  pad.addEventListener('pointermove', (e) => { if (!drawing) return; const p = toPad(e); stroke(lastPt, p); lastPt = p; });
  pad.addEventListener('pointerup', () => { drawing = false; });
  pad.addEventListener('pointercancel', () => { drawing = false; });
  function readPad() { const x = toInput(pad); if (x) setInput(x, { source: 'drawn' }); }
  function showOnPad(x) {
    const g = sctx.createImageData(28, 28);
    for (let i = 0; i < 784; i++) { const v = x[i] * 255; g.data[i * 4] = v; g.data[i * 4 + 1] = v; g.data[i * 4 + 2] = v; g.data[i * 4 + 3] = 255; }
    sctx.putImageData(g, 0, 0);
    clearPad();
    pctx.imageSmoothingEnabled = false;
    pctx.drawImage(small, 0, 0, PADN, PADN);
    pctx.imageSmoothingEnabled = true;
    padDirty = false;
  }

  // ---------------- readouts ----------------
  const hist = $('hist');
  const cols = [];
  for (let d = 0; d < 10; d++) {
    const c = document.createElement('button');
    c.type = 'button'; c.setAttribute('aria-label', `Slide the input into a real ${d}`);
    const i = document.createElement('i'); const s = document.createElement('span'); s.textContent = d;
    c.append(i, s); hist.append(c); cols.push({ c, i });
    c.addEventListener('click', () => crossTo(d));
  }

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
    $('why-d').textContent = `more sure it’s a ${top}`;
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
  // ---------------- hover any neuron in 3D: what it looks for ----------------
  const tip = document.createElement('div');
  tip.className = 'probe-tip'; tip.setAttribute('aria-hidden', 'true');
  const tipC = document.createElement('canvas'); tipC.width = tipC.height = 28;
  const tipBox = document.createElement('div'), tipB = document.createElement('b'), tipS = document.createElement('span');
  tipBox.append(tipB, tipS); tip.append(tipC, tipBox); document.body.append(tip);
  const tipCtx = tipC.getContext('2d');
  const patterns = new Map();
  const toImage = (v) => { // red = pixels that push the neuron up, cyan = down
    let m = 0; for (const x of v) m = Math.max(m, Math.abs(x));
    const im = new ImageData(28, 28);
    for (let i = 0; i < 784; i++) { const t = v[i] / (m || 1), o = i * 4, k = Math.min(1, Math.abs(t) * 1.6), c = t > 0 ? [255, 50, 30] : [63, 208, 255]; im.data[o] = 6 + c[0] * k; im.data[o + 1] = 6 + c[1] * k; im.data[o + 2] = 9 + c[2] * k; im.data[o + 3] = 255; }
    return im;
  };
  // Layer-1 neurons look at pixels directly. Deeper neurons are shown through
  // the weights below them, ignoring the ReLUs: a linearised picture of what they respond to.
  function pattern(sel) {
    if (sel.layer === 1) return neuronImgs[sel.i];
    const key = `${sel.layer}-${sel.i}`;
    if (patterns.has(key)) return patterns.get(key);
    const u = new Float32Array(128); // weight of each layer-1 neuron on this neuron
    if (sel.layer === 2) for (let j = 0; j < 128; j++) u[j] = net.W2[j * 64 + sel.i];
    else for (let j = 0; j < 128; j++) { let s = 0; for (let k = 0; k < 64; k++) s += net.W2[j * 64 + k] * net.W3[k * 10 + sel.i]; u[j] = s; }
    const v = new Float32Array(784);
    for (let i = 0; i < 784; i++) { let s = 0; for (let j = 0; j < 128; j++) s += net.W1[i * 128 + j] * u[j]; v[i] = s; }
    const im = toImage(v);
    patterns.set(key, im);
    return im;
  }
  function probeAt(e) {
    const sel = scene && netUI.classList.contains('live') && current ? scene.pick(e.clientX, e.clientY) : null;
    scene?.highlight(sel);
    if (!sel) { tip.classList.remove('on'); return; }
    tipCtx.putImageData(pattern(sel), 0, 0);
    if (sel.layer === 1) {
      tipB.textContent = `Layer 1, neuron ${sel.i}`;
      tipS.textContent = mask[sel.i] ? `Fires ${current.a1[sel.i].toFixed(1)} on this digit. Red pixels excite it, blue ones hold it back.` : 'Switched off by “Break it”.';
    } else if (sel.layer === 2) {
      tipB.textContent = `Layer 2, neuron ${sel.i}`;
      tipS.textContent = `Fires ${current.a2[sel.i].toFixed(1)}. It combines layer-1 neurons; this is roughly the pattern it responds to.`;
    } else {
      tipB.textContent = `Output ${sel.i}: ${pct(current.p[sel.i])}`;
      tipS.textContent = `The network's idea of a ${sel.i}, traced back to the pixels.`;
    }
    const x = Math.min(e.clientX + 18, innerWidth - 300), y = Math.min(e.clientY + 18, innerHeight - 120);
    tip.style.left = `${x}px`; tip.style.top = `${y}px`;
    tip.classList.add('on');
  }
  // the canvas sits behind the page, so the stage listens for it
  const free = (e) => (e.target.closest('.card, a, button') ? null : e);
  const hover = (e) => { if (free(e)) probeAt(e); else { tip.classList.remove('on'); scene?.highlight(null); } };
  view.addEventListener('pointermove', hover);
  view.addEventListener('pointerdown', hover);
  view.addEventListener('pointerleave', () => { tip.classList.remove('on'); scene?.highlight(null); });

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

  const marked = () => netUI.classList.toggle('changed', fooled || mask.some((v) => !v)); // broken or fooled: only then is there something to restore
  function setInput(x, opts = {}) {
    if (!net) return;
    X = x; source = opts.source || ''; srcIdx = opts.idx ?? -1;
    if (source !== 'cross' && !$('cross').hidden) endCross();
    if (!opts.keepFooled) { fooled = false; X0 = null; }
    const t0 = performance.now();
    marked(); const f = forward(net, X, mask);
    const ms = performance.now() - t0;
    current = f;
    const top = argmax(f.p);
    $('pred').textContent = String(top);
    $('pred-conf').textContent = pct(f.p[top]);
    cols.forEach(({ c, i }, d) => { i.style.height = Math.max(2, f.p[d] * 100) + '%'; c.classList.toggle('top', d === top); });
    $('hud-l').textContent = source === 'test' ? `Reading test digit ${srcIdx}` : source === 'adv' ? 'Reading a sabotaged digit' : source === 'cross' ? 'Sliding between digits' : 'Reading your drawing';
    $('hud-m').textContent = `Read in ${ms.toFixed(2)} ms`;
    if (opts.showPad !== false && source !== 'drawn') showOnPad(X);
    if (dune) dune.M.pulse = 1; // the light brightens every time the network reads something
    scene?.update(f, X, mask, { instant: source === 'cross' || source === 'drawn' || reduced });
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
    $('cross-t').textContent = from === k ? `Already a ${k}. Sliding into a real one.` : flip >= 0 ? `Flips to ${k} at ${Math.round(flip * 100)}% of the way` : `Turning into a ${k}`;
  }
  function maskChanged() {
    const off = 128 - mask.reduce((a, b) => a + b, 0);
    const r = evaluateProbe(net, probe, A1, mask);
    const acc = $('acc');
    acc.textContent = off ? `${pct(baseAcc)} → ${pct(r.acc)}` : pct(r.acc);
    acc.classList.toggle('down', off > 0);
    $('mode-l').textContent = 'Neurons off';
    $('mode-v').textContent = `${off} / 128`;
    if (current) setInput(X, { source, idx: srcIdx, keepFooled: fooled, showPad: false });
  }
  const loadTest = (k) => setInput(probeImage(probe, k), { source: 'test', idx: k });
  const randomTest = () => loadTest(good[Math.floor(Math.random() * good.length)]);

  function flash() { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  function glitch(text, soft) { const g = $('glitch'); $('glitch-t').textContent = text; g.classList.remove('on'); void g.offsetWidth; g.classList.add('on'); if (!soft) flash(); }

  $('pad-clear').addEventListener('click', () => { autoplay = false; endCross(); clearPad(); padDirty = false; });
  $('pad-sample').addEventListener('click', () => { autoplay = false; endCross(); if (probe) randomTest(); });
  const opened = (on) => netUI.classList.toggle('opened', on); // the slider, the counts and Restore: only once something was tried
  $('ko').addEventListener('click', () => {
    if (!current) return;
    autoplay = false; opened(true);
    // switch off the 10 neurons that fire hardest on this input
    [...current.z1].map((v, j) => [v, j]).filter(([, j]) => mask[j]).sort((a, b) => b[0] - a[0]).slice(0, 10).forEach(([, j]) => { mask[j] = 0; });
    maskChanged();
    flash();
  });
  $('restore').addEventListener('click', () => {
    if (!net) return;
    autoplay = false; opened(false);
    mask.fill(1);
    const orig = fooled && X0 ? X0 : X;
    fooled = false; X0 = null;
    maskChanged();
    setInput(orig, { source: source === 'adv' ? 'test' : source, idx: srcIdx });
  });
  $('eps').addEventListener('input', (e) => { $('eps-v').textContent = Number(e.target.value).toFixed(2); });
  $('fool').addEventListener('click', () => {
    if (!current) return;
    autoplay = false; opened(true);
    const eps = Number($('eps').value);
    const base = X0 || X;
    const r = pgd(net, base, mask, eps);
    const after = argmax(forward(net, r.x, mask).p);
    if (after === r.y) { glitch('Not fooled', true); return; }
    let changed = 0;
    for (let i = 0; i < 784; i++) if (Math.abs(r.x[i] - base[i]) > 1e-3) changed++;
    X0 = base; fooled = true; marked();
    setInput(r.x, { source: 'adv', keepFooled: true, idx: srcIdx });
    $('mode-l').textContent = `Fooled in ${r.flippedAt} steps`;
    $('mode-v').textContent = `${changed} pixels nudged`;
    glitch(`${r.y} → ${after}`);
  });

  // ---------------- frame loop ----------------
  let running = false, last = 0, was = -1, mx = 0, my = 0;
  window.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  function frame(now) {
    if (!visible) { running = false; return; }
    running = true; requestAnimationFrame(frame); // first, so that nothing that goes wrong below can stop the page
    const t = now / 1000;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const p = progress();
    const { netIn } = applyUI(p);
    const dive = clamp(p / DIVE, 0, 1), closed = dune && dune.ready && dive < dune.OPENS;
    view.classList.toggle('on-sand', !!dune && dune.ready && dive < 0.12);
    if (dive !== was) view.style.setProperty('--dive', (was = dive).toFixed(3));
    $('labels').style.visibility = scene && !closed ? '' : 'hidden';
    if (dune) { duneC.style.visibility = dive < 1 && stageOn ? '' : 'hidden'; if (dive < 1 && stageOn) dune.frame(t, dt, dive, cam.head ? { x: cam.head.x, y: -cam.head.y * 0.6 } : { x: mx, y: my }); }
    const told = story.read(p); // the numbers and colours of the work follow the scroll even without WebGL
    // until the light opens, nothing behind it can be seen, so nothing is drawn
    if (!closed) scene?.render({ t: reduced ? 1.7 : t, dt, pose: smooth(0.32, 0.6, p), netIn, mx, my, head: cam.head, story: told, band });
  }
  // a click on the sand drops a robot there; the others follow the pointer
  const onSand = (e) => view.classList.contains('on-sand') && !e.target.closest('a, button');
  view.addEventListener('click', (e) => { if (!onSand(e)) return; const r = view.getBoundingClientRect(); dune.call(e.clientX - r.left, e.clientY - r.top, performance.now() / 1000); if (reduced) kick(); });
  view.addEventListener('mousedown', (e) => { if (e.detail > 1 && onSand(e)) e.preventDefault(); }); // clicking fast should not select the words
  view.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !onSand(e)) return; const r = view.getBoundingClientRect(); dune.beckon(e.clientX - r.left, e.clientY - r.top, performance.now() / 1000); });
  function kick() { if (!running) requestAnimationFrame(frame); }
  kick();

  // ---------------- load weights + held-out digits, then the 3D scene ----------------
  const base = import.meta.env.BASE_URL;
  (async () => {
    try {
      const [d, pbuf] = await Promise.all([digitNet, fetch(`${base}model/probe.dat`).then((r) => r.arrayBuffer())]);
      net = d.net;
      $('param-count').textContent = net.params.toLocaleString('en-US');
      buildNeuronImgs();
      probe = loadProbe(pbuf);
      A1 = cacheLayer1(net, probe);
      const r = evaluateProbe(net, probe, A1, mask);
      baseAcc = r.acc;
      good = [];
      for (let k = 0; k < probe.n; k++) if (r.correct[k]) good.push(k);
      try {
        const { createScene } = await import('./scene.js');
        scene = createScene({ canvas, net, labelsBox: $('labels'), projects });
      } catch {
        document.documentElement.classList.add('no-gl');
      }
      maskChanged();
      loadTest(good[3]);
      if (!reduced) setInterval(() => { if (autoplay && stageOn && !document.hidden) randomTest(); }, 2600);
    } catch {
      $('hud-l').textContent = 'The model files could not be loaded';
    }
  })();
  return { progress };
}
