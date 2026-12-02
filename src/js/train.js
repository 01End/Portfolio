// ------------------------------------------------------------------
// "Train it live": a small MLP (2 → hidden → 1, tanh, sigmoid output)
// trains in the browser on a 2D dataset. Every frame is a real
// full-batch gradient step (backprop by hand, Adam or SGD). The field
// shows the decision function; the chart shows train vs held-out loss,
// so overfitting is visible. Click the field to add your own points.
// ------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const RED = [225, 6, 0], CYAN = [63, 208, 255], BASE = [9, 9, 13];

// ---------------- datasets on [-1, 1]² ----------------
function gauss(rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function makeRng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const DATA = {
  spiral(n, noise, rng) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = i % 2, k = Math.floor(i / 2) / (n / 2);
      const r = 0.08 + k * 0.85, t = k * 3.2 * Math.PI + c * Math.PI;
      pts.push([r * Math.sin(t) + gauss(rng) * noise * 0.18, r * Math.cos(t) + gauss(rng) * noise * 0.18, c]);
    }
    return pts;
  },
  circles(n, noise, rng) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = i % 2, a = rng() * Math.PI * 2;
      const r = c ? rng() * 0.38 : 0.58 + rng() * 0.32;
      pts.push([r * Math.cos(a) + gauss(rng) * noise * 0.15, r * Math.sin(a) + gauss(rng) * noise * 0.15, c]);
    }
    return pts;
  },
  xor(n, noise, rng) {
    const pts = [];
    while (pts.length < n) {
      const x = rng() * 2 - 1, y = rng() * 2 - 1;
      if (Math.abs(x) < 0.06 || Math.abs(y) < 0.06) continue;
      pts.push([x + gauss(rng) * noise * 0.15, y + gauss(rng) * noise * 0.15, x * y > 0 ? 1 : 0]);
    }
    return pts;
  },
  moons(n, noise, rng) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = i % 2, t = rng() * Math.PI;
      const x = c ? 1 - Math.cos(t) : Math.cos(t), y = c ? 0.45 - Math.sin(t) : Math.sin(t);
      pts.push([(x - 0.5) * 0.62 + gauss(rng) * noise * 0.15, (y - 0.22) * 0.75 + gauss(rng) * noise * 0.15, c]);
    }
    return pts;
  },
};

// ---------------- the network ----------------
function makeNet(sizes, rng) {
  return sizes.slice(1).map((out, l) => {
    const inn = sizes[l];
    const W = new Float32Array(inn * out), b = new Float32Array(out);
    const s = Math.sqrt(1 / inn);
    for (let i = 0; i < W.length; i++) W[i] = gauss(rng) * s;
    const z = () => ({ W: new Float32Array(W.length), b: new Float32Array(out) });
    return { inn, out, W, b, m: z(), v: z() };
  });
}
const paramCount = (net) => net.reduce((a, L) => a + L.W.length + L.b.length, 0);

// forward for one point; returns activations per layer (tanh hidden, sigmoid output)
function forward(net, x, y, acts) {
  let a = acts[0]; a[0] = x; a[1] = y;
  for (let l = 0; l < net.length; l++) {
    const { inn, out, W, b } = net[l], o = acts[l + 1];
    for (let j = 0; j < out; j++) { let s = b[j]; for (let i = 0; i < inn; i++) s += a[i] * W[i * out + j]; o[j] = l < net.length - 1 ? Math.tanh(s) : 1 / (1 + Math.exp(-s)); }
    a = o;
  }
  return a[0];
}

function trainStep(net, pts, opt, lr, t, acts, deltas) {
  const grads = net.map((L) => ({ W: new Float32Array(L.W.length), b: new Float32Array(L.b.length) }));
  let loss = 0;
  for (const [x, y, c] of pts) {
    const p = forward(net, x, y, acts);
    loss -= c ? Math.log(Math.max(p, 1e-7)) : Math.log(Math.max(1 - p, 1e-7));
    // output delta for sigmoid + cross-entropy is (p - y)
    deltas[net.length][0] = p - c;
    for (let l = net.length - 1; l >= 0; l--) {
      const { inn, out, W } = net[l], a = acts[l], d = deltas[l + 1], g = grads[l];
      for (let j = 0; j < out; j++) { g.b[j] += d[j]; for (let i = 0; i < inn; i++) g.W[i * out + j] += a[i] * d[j]; }
      if (l > 0) for (let i = 0; i < inn; i++) { let s = 0; for (let j = 0; j < out; j++) s += W[i * out + j] * d[j]; deltas[l][i] = s * (1 - a[i] * a[i]); }
    }
  }
  const n = pts.length || 1, b1 = 0.9, b2 = 0.999;
  net.forEach((L, l) => {
    for (const k of ['W', 'b']) {
      const P = L[k], G = grads[l][k], M = L.m[k], V = L.v[k];
      for (let i = 0; i < P.length; i++) {
        const gi = G[i] / n;
        if (opt === 'sgd') { P[i] -= lr * gi; continue; }
        M[i] = b1 * M[i] + (1 - b1) * gi;
        V[i] = b2 * V[i] + (1 - b2) * gi * gi;
        P[i] -= (lr * (M[i] / (1 - b1 ** t))) / (Math.sqrt(V[i] / (1 - b2 ** t)) + 1e-8);
      }
    }
  });
  return loss / n;
}

function evalLoss(net, pts, acts) {
  let loss = 0, hit = 0;
  for (const [x, y, c] of pts) { const p = forward(net, x, y, acts); loss -= c ? Math.log(Math.max(p, 1e-7)) : Math.log(Math.max(1 - p, 1e-7)); if ((p > 0.5) === !!c) hit++; }
  return { loss: loss / (pts.length || 1), acc: hit / (pts.length || 1) };
}

export function initTrain({ reduced }) {
  const field = $('tr-field'), overlay = $('tr-points');
  const fctx = field.getContext('2d'), octx = overlay.getContext('2d');
  const chart = $('tr-chart'), cctx = chart.getContext('2d');
  const FW = 84, FH = 84; // the field is square: x, y ∈ [-1, 1]
  field.width = FW; field.height = FH;
  const img = fctx.createImageData(FW, FH);

  const state = { data: 'spiral', noise: 0.15, width: 12, depth: 2, lr: 0.03, opt: 'adam', cls: 1, playing: !reduced, step: 0 };
  let net, train = [], test = [], acts, deltas, history = [];
  const rng = makeRng(7);

  function build() {
    const sizes = [2, ...Array(state.depth).fill(state.width), 1];
    net = makeNet(sizes, makeRng(11 + state.width * 7 + state.depth));
    acts = sizes.map((s) => new Float32Array(s));
    deltas = sizes.map((s) => new Float32Array(s));
    state.step = 0;
    history = [];
    $('tr-params').textContent = paramCount(net).toLocaleString('en-US');
    $('tr-arch').textContent = sizes.join(' → ');
  }
  function newData() {
    const all = DATA[state.data](300, state.noise, makeRng(state.data.length * 97 + Math.round(state.noise * 100)));
    train = []; test = [];
    all.forEach((p, i) => (i % 10 < 7 ? train : test).push(p)); // 70 / 30 split
    build();
  }

  // ---------------- drawing ----------------
  function drawField() {
    const d = img.data;
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
      const x = (i / (FW - 1)) * 2 - 1, y = 1 - (j / (FH - 1)) * 2;
      const p = forward(net, x, y, acts);
      const k = Math.min(1, Math.abs(p - 0.5) * 2), c = p > 0.5 ? RED : CYAN, o = (j * FW + i) * 4;
      const edge = Math.abs(p - 0.5) < 0.025 ? 1 : 0;
      for (let ch = 0; ch < 3; ch++) d[o + ch] = edge ? 238 : BASE[ch] + (c[ch] - BASE[ch]) * k * 0.55;
      d[o + 3] = 255;
    }
    fctx.putImageData(img, 0, 0);
  }
  // field space: x ∈ [-1, 1] left → right, y ∈ [-1, 1] bottom → top
  const toPx = (x, y, W, H) => [((x + 1) / 2) * W, ((1 - y) / 2) * H];
  function drawPoints() {
    const W = overlay.width, H = overlay.height, dpr = W / overlay.clientWidth;
    octx.clearRect(0, 0, W, H);
    const dot = (p, hollow) => {
      const [px, py] = toPx(p[0], p[1], W, H);
      octx.beginPath(); octx.arc(px, py, 4.2 * dpr, 0, 7);
      const col = p[2] ? 'rgb(255,59,47)' : 'rgb(63,208,255)';
      if (hollow) { octx.strokeStyle = col; octx.lineWidth = 1.6 * dpr; octx.stroke(); }
      else { octx.fillStyle = col; octx.fill(); octx.strokeStyle = 'rgba(5,5,7,.85)'; octx.lineWidth = 1.2 * dpr; octx.stroke(); }
    };
    train.forEach((p) => dot(p, false));
    test.forEach((p) => dot(p, true));
  }
  function drawChart() {
    const W = chart.width, H = chart.height, dpr = W / chart.clientWidth;
    cctx.clearRect(0, 0, W, H);
    if (history.length < 2) return;
    const lo = Math.log(0.01), hi = Math.log(1.2);
    const Y = (v) => H - ((Math.log(Math.max(v, 0.01)) - lo) / (hi - lo)) * (H - 8 * dpr) - 4 * dpr;
    cctx.strokeStyle = 'rgba(238,235,228,.08)'; cctx.lineWidth = 1;
    [0.01, 0.1, 1].forEach((v) => { cctx.beginPath(); cctx.moveTo(0, Y(v)); cctx.lineTo(W, Y(v)); cctx.stroke(); });
    const line = (key, color, dash) => {
      cctx.setLineDash(dash ? [5 * dpr, 4 * dpr] : []);
      cctx.strokeStyle = color; cctx.lineWidth = 1.8 * dpr; cctx.beginPath();
      history.forEach((h, i) => { const x = (i / (history.length - 1)) * W; if (i) cctx.lineTo(x, Y(h[key])); else cctx.moveTo(x, Y(h[key])); });
      cctx.stroke();
    };
    line('train', 'rgb(255,59,47)', false);
    line('test', 'rgb(63,208,255)', true);
    cctx.setLineDash([]);
  }
  function sizeCanvases() {
    for (const c of [overlay, chart]) { const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = Math.round(c.clientWidth * dpr); c.height = Math.round(c.clientHeight * dpr); }
  }

  // ---------------- loop ----------------
  let visible = false, raf = 0;
  function tick() {
    raf = 0;
    if (state.playing) {
      for (let s = 0; s < 4; s++) { state.step++; trainStep(net, train, state.opt, state.lr, state.step, acts, deltas); }
      const tr = evalLoss(net, train, acts), te = evalLoss(net, test, acts);
      history.push({ train: tr.loss, test: te.loss });
      if (history.length > 400) history = history.filter((_, i) => i % 2 === 0);
      $('tr-epoch').textContent = String(state.step).padStart(5, '0');
      $('tr-loss').textContent = tr.loss.toFixed(3);
      $('tr-test').textContent = te.loss.toFixed(3);
      $('tr-acc').textContent = `${Math.round(te.acc * 100)}%`;
      const gap = te.loss - tr.loss;
      $('tr-gap').textContent = gap > 0.12 && state.step > 400 ? 'overfitting: held-out loss is pulling away' : '';
    }
    drawField(); drawChart();
    if (visible) raf = requestAnimationFrame(tick);
  }
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }, { rootMargin: '120px' }).observe($('train'));

  // ---------------- controls ----------------
  const group = (sel, key, parse, after) => {
    document.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll(sel).forEach((x) => x.classList.toggle('on', x === b));
      state[key] = parse(b.dataset.v);
      after();
    }));
  };
  const redraw = () => { drawPoints(); drawField(); drawChart(); };
  group('[data-tr-data]', 'data', String, () => { newData(); redraw(); });
  group('[data-tr-width]', 'width', Number, () => { build(); redraw(); });
  group('[data-tr-depth]', 'depth', Number, () => { build(); redraw(); });
  group('[data-tr-opt]', 'opt', String, () => { build(); redraw(); });
  const lrIn = $('tr-lr');
  const lrFrom = (v) => 10 ** (-3 + (Number(v) / 100) * 2.5); // 0.001 … ~0.32
  const syncLr = () => { state.lr = lrFrom(lrIn.value); $('tr-lr-v').textContent = state.lr < 0.01 ? state.lr.toFixed(4) : state.lr.toFixed(3); };
  lrIn.addEventListener('input', syncLr);
  const noiseIn = $('tr-noise');
  noiseIn.addEventListener('change', () => { state.noise = Number(noiseIn.value) / 100; $('tr-noise-v').textContent = state.noise.toFixed(2); newData(); redraw(); });
  noiseIn.addEventListener('input', () => { $('tr-noise-v').textContent = (Number(noiseIn.value) / 100).toFixed(2); });
  const playBtn = $('tr-play');
  const syncPlay = () => { playBtn.querySelector('span').textContent = state.playing ? 'Pause' : 'Train'; };
  playBtn.addEventListener('click', () => { state.playing = !state.playing; syncPlay(); kick(); });
  $('tr-reset').addEventListener('click', () => { build(); redraw(); });
  $('tr-cls').addEventListener('click', () => { state.cls = 1 - state.cls; const b = $('tr-cls'); b.querySelector('span').textContent = state.cls ? 'adding red' : 'adding cyan'; b.classList.toggle('cyan', !state.cls); });
  overlay.addEventListener('pointerdown', (e) => {
    const r = overlay.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = 1 - ((e.clientY - r.top) / r.height) * 2;
    train.push([x, y, state.cls]);
    drawPoints();
  });
  new ResizeObserver(() => { sizeCanvases(); redraw(); }).observe(overlay);

  syncLr(); syncPlay();
  newData();
  sizeCanvases();
  redraw();
}
