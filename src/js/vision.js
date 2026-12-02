// ------------------------------------------------------------------
// "What a CNN sees": the camera (opt-in, never uploaded) or a test card
// runs through real convolutions every frame (conv.js), and every
// feature map is drawn as a plane in a 3D layer stack: input → conv 7×7
// + ReLU → max-pool → layer 2. A glowing window slides over the input
// (or follows the cursor) and lines show where that patch lands in
// every map: that is all a convolution is.
// ------------------------------------------------------------------
import { makeFilters, LAYER2, channels, conv, maxpool, layer2, K } from './conv.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const W = 160, H = 120, W2 = W / 2, H2 = H / 2;

// palette: black → deep red → red → hot orange → white
const LUT = (() => {
  const stops = [[0, [6, 6, 9]], [0.25, [70, 4, 2]], [0.5, [225, 6, 0]], [0.78, [255, 120, 60]], [1, [255, 245, 235]]];
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let a = 0; while (a < stops.length - 2 && t > stops[a + 1][0]) a++;
    const [t0, c0] = stops[a], [t1, c1] = stops[a + 1], u = (t - t0) / (t1 - t0);
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = Math.round(c0[c] + (c1[c] - c0[c]) * u);
  }
  return lut;
})();

function drawTestCard(ctx, t) {
  ctx.fillStyle = '#16161c'; ctx.fillRect(0, 0, W, H);
  // stripes at four angles, one per quadrant-ish, slowly rotating
  const patch = (cx, cy, ang, col) => {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 22, 0, 7); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(ang);
    for (let i = -30; i < 30; i += 6) { ctx.fillStyle = col; ctx.fillRect(i, -30, 3, 60); }
    ctx.restore();
  };
  patch(30, 30, t * 0.4, '#e9e6df');
  patch(130, 30, Math.PI / 4 - t * 0.3, '#e9e6df');
  patch(30, 92, Math.PI / 2 + t * 0.25, '#e9e6df');
  // colour blobs
  [['#e10600', 96, 86, 13], ['#2f7dff', 122, 98, 11], ['#f2c400', 140, 76, 9], ['#20c060', 108, 62, 8]].forEach(([c, x, y, r], i) => {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + Math.sin(t * 0.8 + i) * 4, y + Math.cos(t * 0.6 + i) * 3, r, 0, 7); ctx.fill();
  });
  // the monogram: corners and diagonals
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Archivo Black", Arial Black, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('AK', 80, 58 + Math.sin(t * 0.7) * 3);
  // a rotating bar and some dots (centre-surround)
  ctx.save(); ctx.translate(80, 98); ctx.rotate(t * 0.6); ctx.fillStyle = '#d8d4cc'; ctx.fillRect(-18, -2.5, 36, 5); ctx.restore();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(64 + i * 8, 14, 1.6, 0, 7); ctx.fill(); }
}

export async function initVision({ reduced }) {
  const section = $('vision'), canvas = $('vs-gl');
  let THREE;
  try { THREE = await import('three'); } catch { section.classList.add('no-gl'); return; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { section.classList.add('no-gl'); return; }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  const group = new THREE.Group();
  group.position.x = 0.45; // the stack runs from x ≈ -5.5 to 4.1: centre it
  scene.add(group);

  // ---------------- source (test card or camera) ----------------
  const srcC = document.createElement('canvas'); srcC.width = W; srcC.height = H;
  const sctx = srcC.getContext('2d', { willReadFrequently: true });
  const video = document.createElement('video'); video.muted = true; video.playsInline = true;
  let stream = null;

  // ---------------- buffers ----------------
  let filters = makeFilters(0);
  const ch = [new Float32Array(W * H), new Float32Array(W * H), new Float32Array(W * H)];
  const C1 = filters.map(() => new Float32Array(W * H));
  const P1 = filters.map(() => new Float32Array(W2 * H2));
  const L2 = LAYER2.map(() => new Float32Array(W2 * H2));
  const tmp = new Float32Array(W2 * H2);
  const scaleC = new Float32Array(8).fill(0.3), scaleL = new Float32Array(4).fill(0.3);

  // ---------------- planes ----------------
  const planes = [];
  function mkPlane(w, h, tw, th, x, y, info) {
    const data = new Uint8Array(tw * th * 4);
    const tex = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1 }));
    m.position.set(x, y, 0);
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, h)), new THREE.LineBasicMaterial({ color: 0xeeebe4, transparent: true, opacity: 0.18 }));
    m.add(frame);
    group.add(m);
    const p = { m, tex, data, tw, th, w, h, frame, ...info };
    planes.push(p);
    return p;
  }
  const inTex = new THREE.CanvasTexture(srcC);
  inTex.magFilter = THREE.LinearFilter;
  const input = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshBasicMaterial({ map: inTex }));
  input.position.set(-3.9, 0, 0);
  input.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(3.2, 2.4)), new THREE.LineBasicMaterial({ color: 0xeeebe4, transparent: true, opacity: 0.3 })));
  group.add(input);
  const grid = (cols, rows, w, h, gx, gy, cx) => {
    const out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push([cx + (c - (cols - 1) / 2) * (w + gx), ((rows - 1) / 2 - r) * (h + gy)]);
    return out;
  };
  const c1Pos = grid(2, 4, 1.2, 0.9, 0.12, 0.14, -0.7);
  const p1Pos = grid(2, 4, 0.66, 0.495, 0.1, 0.55, 1.55);
  const l2Pos = grid(1, 4, 1.24, 0.93, 0, 0.12, 3.45);
  const c1P = filters.map((f, i) => mkPlane(1.2, 0.9, W, H, ...c1Pos[i], { layer: 'conv', i }));
  const p1P = filters.map((f, i) => mkPlane(0.66, 0.495, W2, H2, ...p1Pos[i], { layer: 'pool', i }));
  const l2P = LAYER2.map((f, i) => mkPlane(1.24, 0.93, W2, H2, ...l2Pos[i], { layer: 'l2', i }));

  // ---------------- the sliding window + its lines ----------------
  const win = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1, -1, 0), new THREE.Vector3(1, -1, 0), new THREE.Vector3(1, 1, 0), new THREE.Vector3(-1, 1, 0)]), new THREE.LineBasicMaterial({ color: 0xffffff }));
  win.scale.set((3.2 * K) / W / 2, (2.4 * K) / H / 2, 1);
  group.add(win);
  const NL = 8 + 8 + 8; // input→conv, conv→pool, pool→layer2(first two links each)
  const linePos = new Float32Array(NL * 2 * 3);
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false;
  group.add(lines);
  const dotGeo = new THREE.BufferGeometry(); const dotPos = new Float32Array(20 * 3); dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
  const dots = new THREE.Points(dotGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 5, sizeAttenuation: false }));
  dots.frustumCulled = false;
  group.add(dots);
  // probe position in [0,1]² (u right, v down)
  let pu = 0.5, pv = 0.5, follow = false;
  const at = (pl, u, v) => [pl.m.position.x + (u - 0.5) * pl.w, pl.m.position.y + (0.5 - v) * pl.h, 0.01];
  function placeProbe() {
    const ix = input.position.x + (pu - 0.5) * 3.2, iy = (0.5 - pv) * 2.4;
    win.position.set(ix, iy, 0.02);
    let k = 0, d = 0;
    const seg = (a, b) => { linePos.set(a, k); linePos.set(b, k + 3); k += 6; };
    const dot = (p) => { dotPos.set(p, d); d += 3; };
    for (let i = 0; i < 8; i++) {
      const a = at(c1P[i], pu, pv), b = at(p1P[i], pu, pv);
      seg([ix, iy, 0.02], a); seg(a, b); dot(a); dot(b);
    }
    for (let i = 0; i < 4; i++) {
      const c = at(l2P[i], pu, pv); dot(c);
      const src = i === 0 ? [0, 2] : i === 1 ? [1, 3] : i === 2 ? [6, 7] : [0, 1];
      src.forEach((s) => seg(at(p1P[s], pu, pv), c));
    }
    lineGeo.setDrawRange(0, k / 3); lineGeo.attributes.position.needsUpdate = true;
    dotGeo.setDrawRange(0, d / 3); dotGeo.attributes.position.needsUpdate = true;
  }

  // ---------------- labels (HTML, projected) ----------------
  const labelBox = $('vs-labels');
  const labels = [
    ['input · 160×120', 'input', input.position.x, 1.45],
    ['conv 7×7 · 8 filters · ReLU', 'conv + relu', -0.7, 2.35],
    ['max-pool 2×2', 'pool', 1.55, 1.75],
    ['layer 2 · combinations', 'layer 2', 3.45, 2.35],
  ].map(([long, short, x, y]) => { const s = document.createElement('span'); s.textContent = long; labelBox.append(s); return { s, long, short, v: new THREE.Vector3(x, y, 0) }; });
  let narrow = false;
  function placeLabels() {
    const r = canvas.getBoundingClientRect();
    labels.forEach(({ s, v }) => {
      const p = v.clone().applyMatrix4(group.matrixWorld).project(camera);
      s.style.transform = `translate(${((p.x + 1) / 2) * r.width}px, ${((1 - p.y) / 2) * r.height}px) translate(-50%, -100%)`;
    });
  }

  // ---------------- kernels in the panel ----------------
  const kbox = $('vs-kernels');
  function drawKernels() {
    kbox.replaceChildren();
    filters.forEach((f, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'kern'; b.dataset.i = i;
      const c = document.createElement('canvas'); c.width = K; c.height = K;
      const g = c.getContext('2d'), im = g.createImageData(K, K);
      let m = 0; for (const v of f.k) m = Math.max(m, Math.abs(v));
      f.k.forEach((v, j) => {
        const t = v / m, o = j * 4;
        const col = f.ch === 1 ? (t > 0 ? [255, 40, 30] : [30, 200, 90]) : f.ch === 2 ? (t > 0 ? [60, 120, 255] : [240, 200, 0]) : (t > 0 ? [255, 255, 255] : [0, 0, 0]);
        const base = f.ch ? [12, 12, 16] : [110, 110, 116];
        const a = f.ch ? Math.abs(t) : Math.abs(t);
        for (let c2 = 0; c2 < 3; c2++) im.data[o + c2] = base[c2] + (col[c2] - base[c2]) * a;
        im.data[o + 3] = 255;
      });
      g.putImageData(im, 0, 0);
      const s = document.createElement('span'); s.textContent = f.name;
      b.append(c, s);
      b.title = `fires on ${f.what}`;
      b.addEventListener('pointerenter', () => focus('conv', i));
      b.addEventListener('pointerleave', () => focus(null));
      b.addEventListener('focus', () => focus('conv', i));
      b.addEventListener('blur', () => focus(null));
      kbox.append(b);
    });
  }
  let focused = null;
  function focus(layer, i) {
    focused = layer ? { layer, i } : null;
    planes.forEach((p) => {
      const on = !focused || (p.i === i && (p.layer === 'conv' || p.layer === 'pool'));
      p.m.material.opacity = on ? 1 : 0.25;
      p.frame.material.opacity = focused && on ? 0.9 : 0.18;
    });
    $('vs-what').textContent = focused ? `${filters[i].name}: fires on ${filters[i].what}` : 'hover a filter, or the input, to follow it';
  }

  // ---------------- compute + upload ----------------
  function upload(pl, src, scale) {
    const { data, tw, th } = pl;
    for (let y = 0; y < th; y++) {
      const row = (th - 1 - y) * tw; // DataTexture rows go bottom-up
      for (let x = 0; x < tw; x++) {
        const v = Math.min(255, Math.round((src[y * tw + x] / scale) * 255)) * 3;
        const o = (row + x) * 4;
        data[o] = LUT[v]; data[o + 1] = LUT[v + 1]; data[o + 2] = LUT[v + 2]; data[o + 3] = 255;
      }
    }
    pl.tex.needsUpdate = true;
  }
  let ms = 0;
  function compute(t) {
    if (stream && video.readyState >= 2) {
      sctx.save(); sctx.translate(W, 0); sctx.scale(-1, 1); // mirror, like a mirror
      const vr = video.videoWidth / video.videoHeight, cr = W / H;
      let sw = video.videoWidth, sh = video.videoHeight, sx = 0, sy = 0;
      if (vr > cr) { sw = sh * cr; sx = (video.videoWidth - sw) / 2; } else { sh = sw / cr; sy = (video.videoHeight - sh) / 2; }
      sctx.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
      sctx.restore();
    } else drawTestCard(sctx, t);
    inTex.needsUpdate = true;
    const t0 = performance.now();
    channels(sctx.getImageData(0, 0, W, H).data, W, H, ch);
    filters.forEach((f, i) => { conv(ch[f.ch], W, H, f.k, C1[i]); maxpool(C1[i], W, H, P1[i]); });
    layer2(P1, W2, H2, L2, tmp);
    ms = ms * 0.9 + (performance.now() - t0) * 0.1;
    const peak = (a) => { let m = 0; for (let i = 0; i < a.length; i += 7) if (a[i] > m) m = a[i]; return m; };
    for (let i = 0; i < 8; i++) { scaleC[i] = Math.max(scaleC[i] * 0.97, peak(C1[i]), 0.05); upload(c1P[i], C1[i], scaleC[i]); upload(p1P[i], P1[i], scaleC[i]); }
    for (let i = 0; i < 4; i++) { scaleL[i] = Math.max(scaleL[i] * 0.97, peak(L2[i]), 0.05); upload(l2P[i], L2[i], scaleL[i]); }
  }

  // ---------------- interaction ----------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let az = 0.32, el = 0.12, dragging = false, moved = 0, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; });
  window.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) { az = clamp(az - (e.clientX - lx) * 0.005, -0.7, 0.8); el = clamp(el + (e.clientY - ly) * 0.004, -0.4, 0.6); moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly); lx = e.clientX; ly = e.clientY; return; }
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([input, ...planes.map((p) => p.m)], false)[0];
    if (hit && hit.uv) {
      follow = true; pu = hit.uv.x; pv = 1 - hit.uv.y;
      const p = planes.find((q) => q.m === hit.object);
      if (p && p.layer !== 'l2') focus(p.layer, p.i);
      else if (p) { focus(null); $('vs-what').textContent = `${LAYER2[p.i].name}: ${LAYER2[p.i].what}`; }
      else { focus(null); $('vs-what').textContent = 'the white square is one 7×7 patch: each filter turns it into one pixel of its map'; }
    } else { follow = false; if (focused) focus(null); }
  });
  canvas.addEventListener('pointerleave', () => { follow = false; focus(null); });

  const camBtn = $('vs-cam');
  async function startCam() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' }, audio: false });
      video.srcObject = stream; await video.play();
      camBtn.querySelector('span').textContent = 'Stop camera';
      $('vs-src').textContent = 'your camera · processed in this tab, never uploaded';
    } catch {
      stream = null;
      $('vs-src').textContent = 'camera unavailable or blocked · using the test card';
    }
  }
  function stopCam() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = null; video.srcObject = null;
    camBtn.querySelector('span').textContent = 'Use my camera';
    $('vs-src').textContent = 'test card · stripes, colour blobs, corners';
  }
  camBtn.addEventListener('click', () => (stream ? stopCam() : startCam()));
  const angIn = $('vs-angle');
  angIn.addEventListener('input', () => {
    const a = (Number(angIn.value) * Math.PI) / 180;
    $('vs-angle-v').textContent = `${angIn.value}°`;
    filters = makeFilters(a).map((f, i) => (i < 4 ? { ...f, name: `edges ${(Math.round(Number(angIn.value) + i * 45) % 180)}°` } : f));
    drawKernels();
  });

  // ---------------- loop ----------------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    narrow = w < 560;
    camera.position.set(0, 0, w / h < 1.2 ? 17.5 : 11.4);
    camera.updateProjectionMatrix();
    labels.forEach((l) => { l.s.textContent = narrow ? l.short : l.long; });
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  let visible = false, raf = 0, lastC = 0, clock = 0, last = 0;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    clock += reduced ? 0 : dt;
    if (now - lastC > 40) { lastC = now; compute(clock); $('vs-ms').textContent = `${ms.toFixed(1)} ms per frame · 7.5M multiply-adds`; }
    if (!follow) { pu = 0.5 + Math.sin(clock * 0.53) * 0.42; pv = 0.5 + Math.sin(clock * 0.37 + 1) * 0.4; }
    placeProbe();
    group.rotation.y = (narrow ? az * 0.25 : az) + (dragging || reduced ? 0 : Math.sin(clock * 0.15) * 0.08);
    group.rotation.x = el;
    group.updateMatrixWorld();
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    placeLabels();
    if (visible) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting; kick();
    if (!visible && stream) stopCam(); // never keep the camera running off-screen
  }, { rootMargin: '60px' }).observe(section);

  drawKernels();
  focus(null);
  stopCam();
}
