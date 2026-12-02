// ------------------------------------------------------------------
// The stage: a 300vh section with a sticky viewport. Scroll progress
// p (0 → 1) fades the hero out, dives through the name into the
// network, and brings up the interactive controls: draw a digit,
// load a held-out test digit, break the network (switch neurons off),
// or fool it (PGD adversarial attack).
// ------------------------------------------------------------------
import { loadNet, forward, pgd, argmax, loadProbe, probeImage, cacheLayer1, evaluateProbe } from './model.js';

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
  const toPad = (e) => { const r = pad.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * PADN, y: ((e.clientY - r.top) / r.height) * PADN }; };
  function stroke(a, b) {
    pctx.strokeStyle = '#fff'; pctx.lineWidth = 20; pctx.lineCap = 'round'; pctx.lineJoin = 'round';
    pctx.beginPath(); pctx.moveTo(a.x, a.y); pctx.lineTo(b.x, b.y); pctx.stroke();
    padDirty = true;
    if (!padRaf) padRaf = requestAnimationFrame(() => { padRaf = 0; readPad(); });
  }
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); autoplay = false; if (!padDirty) clearPad(); drawing = true; lastPt = toPad(e); stroke(lastPt, lastPt); });
  pad.addEventListener('pointermove', (e) => { if (!drawing) return; const p = toPad(e); stroke(lastPt, p); lastPt = p; });
  pad.addEventListener('pointerup', () => { drawing = false; });
  pad.addEventListener('pointercancel', () => { drawing = false; });
  function readPad() {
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
  }

  // ---------------- readouts ----------------
  const hist = $('hist');
  const cols = [];
  for (let d = 0; d < 10; d++) { const c = document.createElement('div'); const i = document.createElement('i'); const s = document.createElement('span'); s.textContent = d; c.append(i, s); hist.append(c); cols.push({ c, i }); }

  function setInput(x, opts = {}) {
    if (!net) return;
    X = x; source = opts.source || ''; srcIdx = opts.idx ?? -1;
    if (!opts.keepFooled) { fooled = false; X0 = null; }
    const t0 = performance.now();
    const f = forward(net, X, mask);
    const ms = performance.now() - t0;
    current = f;
    const top = argmax(f.p);
    $('pred').textContent = String(top);
    $('pred-conf').textContent = pct(f.p[top]);
    cols.forEach(({ c, i }, d) => { i.style.height = Math.max(2, f.p[d] * 100) + '%'; c.classList.toggle('top', d === top); });
    $('hud-l').textContent = source === 'test' ? `live inference · test digit #${String(srcIdx).padStart(4, '0')}` : source === 'adv' ? 'live inference · adversarial input' : 'live inference · your drawing';
    $('hud-m').textContent = `pred ${top} · ${pct(f.p[top])} · ${ms.toFixed(2)} ms`;
    if (opts.showPad !== false && source !== 'drawn') showOnPad(X);
    scene?.update(f, X, mask);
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

  $('pad-clear').addEventListener('click', () => { autoplay = false; clearPad(); padDirty = false; });
  $('pad-sample').addEventListener('click', () => { autoplay = false; if (probe) randomTest(); });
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
    glitch(`${r.y} → ${after}`);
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

  // ---------------- load weights + held-out digits, then the 3D scene ----------------
  const base = import.meta.env.BASE_URL;
  (async () => {
    try {
      const [manifest, wbuf, pbuf] = await Promise.all([
        fetch(`${base}model/digits.json`).then((r) => r.json()),
        fetch(`${base}model/digits.dat`).then((r) => r.arrayBuffer()),
        fetch(`${base}model/probe.dat`).then((r) => r.arrayBuffer()),
      ]);
      net = loadNet(manifest, wbuf);
      $('param-count').textContent = net.params.toLocaleString('en-US');
      probe = loadProbe(pbuf);
      A1 = cacheLayer1(net, probe);
      const r = evaluateProbe(net, probe, A1, mask);
      baseAcc = r.acc;
      good = [];
      for (let k = 0; k < probe.n; k++) if (r.correct[k]) good.push(k);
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
