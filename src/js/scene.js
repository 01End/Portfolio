// ------------------------------------------------------------------
// One WebGL canvas behind the whole page (three.js, loaded lazily).
// First it is the network: 784 input pixels, 128 + 64 hidden neurons and
// 10 outputs as glowing points; a faint static web of each neuron's
// strongest weights; and, for the current input, the paths that actually
// carry the signal, with pulses travelling along them. Red = positive
// weight, cyan = negative. A new input lights up layer by layer.
// Then the lines let go, and the same 986 points draw the projects
// (shapes.js), as light on black or as ink on paper.
// ------------------------------------------------------------------
import * as THREE from 'three';
import { createShapes } from './shapes.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const argmax = (v) => { let b = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[b]) b = i; return b; };
const OFF = { l1: 784, l2: 912, out: 976 };
const NT = 986;
const MAXL = 460;

// ink colours for the shapes, by look: [faint, mid, ink, red]
const INKS = {
  dark: [[0.27, 0.26, 0.31], [0.6, 0.59, 0.63], [0.93, 0.92, 0.89], [1, 0.17, 0.1]],
  light: [[0.7, 0.72, 0.76], [0.4, 0.42, 0.47], [0.055, 0.06, 0.08], [0.88, 0.02, 0]],
};
const DARK = new THREE.Color(0.0196, 0.0196, 0.0275), PAPER = new THREE.Color(0.914, 0.922, 0.933);

export function createScene({ canvas, net, labelsBox, projects }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x050507, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are authored for direct output
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  const group = new THREE.Group();
  scene.add(group);

  // node layout: one plane per layer, the network reads left → right along x
  const P = new Float32Array(NT * 3);
  for (let i = 0; i < 784; i++) { const r = (i / 28) | 0, c = i % 28; P.set([-7.2, (13.5 - r) * 0.2, (c - 13.5) * 0.2], i * 3); }
  for (let j = 0; j < 128; j++) { const r = (j / 16) | 0, c = j % 16; P.set([-2.4, (3.5 - r) * 0.5, (c - 7.5) * 0.4], (OFF.l1 + j) * 3); }
  for (let j = 0; j < 64; j++) { const r = (j / 8) | 0, c = j % 8; P.set([2.4, (3.5 - r) * 0.52, (c - 3.5) * 0.52], (OFF.l2 + j) * 3); }
  for (let d = 0; d < 10; d++) P.set([7.2, (4.5 - d) * 0.62, 0], (OFF.out + d) * 3);
  const pos = (n) => [P[n * 3], P[n * 3 + 1], P[n * 3 + 2]];
  const live = Float32Array.from(P); // where the points are drawn; P stays the network's layout

  // nodes: eased toward target colour/size every frame
  const clear = new THREE.Color();
  const col = new Float32Array(NT * 3), netCol = new Float32Array(NT * 3), size = new Float32Array(NT), size1 = new Float32Array(NT), tCol = new Float32Array(NT * 3), tSize = new Float32Array(NT);
  for (let n = 0; n < NT; n++) { netCol.set([0.12, 0.12, 0.14], n * 3); tCol.set([0.12, 0.12, 0.14], n * 3); size[n] = tSize[n] = n < 784 ? 0.05 : 0.14; }
  const ng = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(live, 3);
  ng.setAttribute('position', posAttr);
  const colAttr = new THREE.BufferAttribute(col, 3), sizeAttr = new THREE.BufferAttribute(size1, 1);
  ng.setAttribute('aColor', colAttr);
  ng.setAttribute('aSize', sizeAttr);
  const uScale = { value: 1 }, uInk = { value: 0 };
  const nodes = new THREE.Points(ng, new THREE.ShaderMaterial({
    uniforms: { uScale, uInk },
    vertexShader: 'attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vC; void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/(-mv.z); gl_Position=projectionMatrix*mv; }',
    // uInk 0: soft light that adds up. uInk 1: a crisp disc that covers what is behind it.
    fragmentShader: 'uniform float uInk; varying vec3 vC; void main(){ float r=length(gl_PointCoord-0.5); if(r>0.5) discard; float g=smoothstep(0.5,0.05,r); float d=smoothstep(0.47,0.38,r); float a=mix(g*g,d,uInk); gl_FragColor=vec4(vC*a, a*uInk); }',
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  nodes.frustumCulled = false;
  group.add(nodes);

  const lineMats = [];
  // static web: each neuron's strongest weights, faint
  let web;
  {
    const segs = [], cols = [];
    const add = (a, b, w, mx, s) => {
      const k = Math.min(1, Math.abs(w) / mx) * s;
      segs.push(...pos(a), ...pos(b));
      const c = w > 0 ? [0.75 * k, 0.05 * k, 0.03 * k] : [0.03 * k, 0.28 * k, 0.38 * k];
      cols.push(...c, ...c);
    };
    const topK = (n, get, k) => { const arr = []; for (let i = 0; i < n; i++) arr.push([Math.abs(get(i)), i]); arr.sort((a, b) => b[0] - a[0]); return arr.slice(0, k).map(([, i]) => i); };
    const maxAbs = (W) => { let m = 0; for (let i = 0; i < W.length; i++) m = Math.max(m, Math.abs(W[i])); return m; };
    let mx = maxAbs(net.W1);
    for (let j = 0; j < 128; j++) topK(784, (i) => net.W1[i * 128 + j], 9).forEach((i) => add(i, OFF.l1 + j, net.W1[i * 128 + j], mx, 0.32));
    mx = maxAbs(net.W2);
    for (let k = 0; k < 64; k++) topK(128, (j) => net.W2[j * 64 + k], 9).forEach((j) => add(OFF.l1 + j, OFF.l2 + k, net.W2[j * 64 + k], mx, 0.32));
    mx = maxAbs(net.W3);
    for (let d = 0; d < 10; d++) topK(64, (k) => net.W3[k * 10 + d], 14).forEach((k) => add(OFF.l2 + k, OFF.out + d, net.W3[k * 10 + d], mx, 0.4));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    web = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    lineMats.push(web.material);
    web.frustumCulled = false;
    group.add(web);
  }

  // active paths for the current input
  const aPos = new Float32Array(MAXL * 6), aCol = new Float32Array(MAXL * 6);
  const ag = new THREE.BufferGeometry();
  const aPosAttr = new THREE.BufferAttribute(aPos, 3), aColAttr = new THREE.BufferAttribute(aCol, 3);
  ag.setAttribute('position', aPosAttr);
  ag.setAttribute('color', aColAttr);
  ag.setDrawRange(0, 0);
  const active = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  active.frustumCulled = false;
  lineMats.push(active.material);
  group.add(active);

  // pulses travelling along them (positions computed in the vertex shader)
  const MAXP = MAXL * 2;
  const pA = new Float32Array(MAXP * 3), pB = new Float32Array(MAXP * 3), pPh = new Float32Array(MAXP), pI = new Float32Array(MAXP);
  const pg = new THREE.BufferGeometry();
  const pAAttr = new THREE.BufferAttribute(pA, 3), pBAttr = new THREE.BufferAttribute(pB, 3), pPhAttr = new THREE.BufferAttribute(pPh, 1), pIAttr = new THREE.BufferAttribute(pI, 1);
  pg.setAttribute('position', pAAttr);
  pg.setAttribute('aB', pBAttr);
  pg.setAttribute('aPh', pPhAttr);
  pg.setAttribute('aI', pIAttr);
  pg.setDrawRange(0, 0);
  const uTime = { value: 0 }, uFade = { value: 1 };
  const pulses = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { uTime, uScale, uFade },
    vertexShader: 'attribute vec3 aB; attribute float aPh; attribute float aI; uniform float uTime; uniform float uScale; varying float vI; varying float vT; void main(){ float t=fract(uTime*0.5+aPh); vec3 p=mix(position,aB,t); vT=t; vI=aI; vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=(0.07+0.13*aI)*uScale/(-mv.z); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float uFade; varying float vI; varying float vT; void main(){ float r=length(gl_PointCoord-0.5); if(r>0.5) discard; float a=smoothstep(0.5,0.0,r); a*=a; float f=sin(3.14159*vT); vec3 c=mix(vec3(1.0,0.12,0.05), vec3(1.0,0.9,0.8), vI*vI); gl_FragColor=vec4(c, uFade*a*f*(0.45+0.55*vI)); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  pulses.frustumCulled = false;
  group.add(pulses);

  // how strongly each neuron fired last, for the grid of all 986
  const act = new Float32Array(NT);
  const shapes = createShapes({ projects, activity: () => act });

  let winner = -1, wave = 1e9, segs01 = [0, 0, 0];
  const layerOf = (n) => (n < OFF.l1 ? 0 : n < OFF.l2 ? 1 : n < OFF.out ? 2 : 3);
  function update(f, x, mask, { instant = false } = {}) {
    wave = instant ? 1e9 : 0;
    for (let i = 0; i < 784; i++) { const v = x[i]; tCol.set(v > 0.02 ? [0.35 + 0.65 * v, 0.2 + 0.7 * v, 0.18 + 0.65 * v] : [0.09, 0.09, 0.11], i * 3); tSize[i] = 0.055 + 0.15 * v; }
    let m1 = 1e-9; for (let j = 0; j < 128; j++) m1 = Math.max(m1, f.a1[j]);
    for (let j = 0; j < 128; j++) {
      const n = OFF.l1 + j;
      if (!mask[j]) { tCol.set([0.3, 0, 0], n * 3); tSize[n] = 0.1; continue; }
      const a = f.a1[j] / m1;
      tCol.set(a > 0.02 ? [0.25 + 0.75 * a, 0.06 + 0.7 * a * a, 0.05 + 0.6 * a * a] : [0.14, 0.14, 0.17], n * 3);
      tSize[n] = 0.13 + 0.26 * a;
    }
    let m2 = 1e-9; for (let k = 0; k < 64; k++) m2 = Math.max(m2, f.a2[k]);
    for (let k = 0; k < 64; k++) {
      const n = OFF.l2 + k; const a = f.a2[k] / m2;
      tCol.set(a > 0.02 ? [0.25 + 0.75 * a, 0.06 + 0.7 * a * a, 0.05 + 0.6 * a * a] : [0.14, 0.14, 0.17], n * 3);
      tSize[n] = 0.14 + 0.28 * a;
    }
    const top = argmax(f.p);
    for (let d = 0; d < 10; d++) { const n = OFF.out + d; const p = f.p[d]; tCol.set(d === top ? [1, 0.75 + 0.2 * p, 0.7] : [0.2 + 0.8 * p, 0.12 + 0.2 * p, 0.14 + 0.1 * p], n * 3); tSize[n] = 0.2 + 0.55 * p; }

    // the paths that carry this input: strongest positive contributions into the most active neurons
    const lines = [];
    const l1 = [...f.a1].map((v, j) => [v, j]).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0]).slice(0, 34);
    for (const [a, j] of l1) {
      const cs = [];
      for (let i = 0; i < 784; i++) { if (!x[i]) continue; const c = x[i] * net.W1[i * 128 + j]; if (c > 0) cs.push([c, i]); }
      cs.sort((u, v) => v[0] - u[0]);
      cs.slice(0, 5).forEach(([, i], r) => lines.push({ a: i, b: OFF.l1 + j, w: (a / m1) * (1 - r * 0.12), L: 0 }));
    }
    const l2 = [...f.a2].map((v, k) => [v, k]).filter(([v]) => v > 0).sort((a, b) => b[0] - a[0]).slice(0, 24);
    for (const [a, k] of l2) {
      const cs = [];
      for (let j = 0; j < 128; j++) { const c = f.a1[j] * net.W2[j * 64 + k]; if (c > 0) cs.push([c, j]); }
      cs.sort((u, v) => v[0] - u[0]);
      cs.slice(0, 5).forEach(([, j], r) => lines.push({ a: OFF.l1 + j, b: OFF.l2 + k, w: (a / m2) * (1 - r * 0.12), L: 1 }));
    }
    [...f.p].map((p, d) => [p, d]).sort((a, b) => b[0] - a[0]).slice(0, 2).forEach(([p, d], oi) => {
      const cs = [];
      for (let k = 0; k < 64; k++) { const c = f.a2[k] * net.W3[k * 10 + d]; if (c > 0) cs.push([c, k]); }
      cs.sort((u, v) => v[0] - u[0]);
      cs.slice(0, oi ? 5 : 14).forEach(([, k], r) => lines.push({ a: OFF.l2 + k, b: OFF.out + d, w: Math.max(0.15, p) * (1 - r * 0.05), L: 2 }));
    });
    const n = Math.min(MAXL, lines.length);
    segs01 = [0, 1, 2].map((L) => Math.min(n, lines.filter((l) => l.L <= L).length)); // lines come layer by layer
    for (let i = 0; i < 784; i++) act[i] = x[i];
    for (let j = 0; j < 128; j++) act[OFF.l1 + j] = mask[j] ? f.a1[j] / m1 : 0;
    for (let k = 0; k < 64; k++) act[OFF.l2 + k] = f.a2[k] / m2;
    for (let d = 0; d < 10; d++) act[OFF.out + d] = f.p[d];
    for (let s = 0; s < n; s++) {
      const { a, b, w, L } = lines[s];
      const A = pos(a), B = pos(b);
      aPos.set(A, s * 6); aPos.set(B, s * 6 + 3);
      const k = clamp(w, 0, 1);
      const c = [0.55 * k + 0.1, 0.05 + 0.35 * k * k, 0.04 + 0.3 * k * k];
      aCol.set(c, s * 6); aCol.set(c, s * 6 + 3);
      for (let q = 0; q < 2; q++) { const pi = s * 2 + q; pA.set(A, pi * 3); pB.set(B, pi * 3); pPh[pi] = -L * 0.33 + q * 0.5 + Math.random() * 0.12; pI[pi] = k; }
    }
    aPosAttr.needsUpdate = aColAttr.needsUpdate = pAAttr.needsUpdate = pBAttr.needsUpdate = pPhAttr.needsUpdate = pIAttr.needsUpdate = true;
    winner = top;
  }

  // HTML labels projected from 3D
  const outLabels = [];
  for (let d = 0; d < 10; d++) { const s = document.createElement('span'); s.className = 'olab'; s.textContent = String(d); labelsBox.append(s); outLabels.push(s); }
  const caps = [['Input', '784 pixels', [-7.2, -3.25, 0]], ['Layer 1', '128 neurons', [-2.4, -2.45, 0]], ['Layer 2', '64 neurons', [2.4, -2.45, 0]], ['Output', '10 digits', [7.2, -3.45, 0]]].map(([a, b, p]) => {
    const s = document.createElement('span'); s.className = 'cap';
    const bb = document.createElement('b'); bb.textContent = b;
    s.append(`${a} `, bb); labelsBox.append(s);
    return { s, p: new THREE.Vector3(...p) };
  });
  const v3 = new THREE.Vector3();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    uScale.value = (h * dpr) / (2 * Math.tan((camera.fov * Math.PI) / 360)); fitted = null;
  }
  // on a phone the network has the band between the headline and the controls: as large as fits in it.
  // The flatter the band, the more it is seen from the side.
  let fitted = null;
  function fitTo(top, bottom, room, W, H) { // room: how much of the width
    const key = [top, bottom, room, W, H].join(); if (fitted?.key === key) return fitted;
    const turn = lerp(0.4, 1.12, clamp(((bottom - top) / room - 0.45) / 0.6, 0, 1)), dir = [-Math.sin(turn), 0.24, Math.cos(turn)], p = new THREE.Vector3(); let D = 30, box = null;
    camera.clearViewOffset(); group.rotation.set(0, 0, 0); group.updateMatrixWorld();
    for (let i = 0; i < 6; i++) {
      camera.position.set(dir[0] * D, dir[1] * D, dir[2] * D); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); box = [9, -9, 9, -9];
      for (let n = 0; n < NT; n++) { p.set(P[n * 3], P[n * 3 + 1], P[n * 3 + 2]).project(camera); box = [Math.min(box[0], p.x), Math.max(box[1], p.x), Math.min(box[2], p.y), Math.max(box[3], p.y)]; }
      D *= Math.max(((box[1] - box[0]) / 1.74) * (W / room), (box[3] - box[2]) / ((2 * (bottom - top) * 0.94) / H));
    }
    return (fitted = { key, pos: dir.map((v) => v * D), x: ((box[0] + box[1]) / 4) * W + 13 + (W - room) / 2, /* the digits stand to the right of it */ y: H / 2 - ((box[2] + box[3]) / 4) * H - (top + bottom) / 2 });
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  let smx = 0, smy = 0;
  // pose 0 = face on, as seen through the light, 1 = inside the network
  // head: { x, y } in [-1, 1] (right / up positive) from the camera service, or null
  // story: { f, a, b, k, ua, ub, box, look, light }: f 0 → 1 lets go of the network;
  // then shape a (at its scroll position ua) blends into shape b by k
  const from = new THREE.Vector3(), jitter = Float32Array.from({ length: NT }, (_, i) => ((i * 7919) % 997) / 997);
  let lastF = -1;
  function drawStory(st, t) {
    const { f, box } = st;
    const Wc = canvas.clientWidth, Hc = canvas.clientHeight;
    const a = shapes[st.a], b = st.k > 0 && st.b !== st.a ? shapes[st.b] : null;
    a.update(st.ua, t); b?.update(st.ub, t);
    const worldH = 2 * STORY_D * Math.tan((camera.fov * Math.PI) / 360), unit = worldH / Hc; // world units per CSS pixel at z = 0
    const sc = box.s * unit, ox = (box.x - Wc / 2) * unit, oy = (Hc / 2 - box.y) * unit;
    const tilt = smx * 0.22, ct = Math.cos(tilt), sn = Math.sin(tilt), lift = smy * 0.12;
    const pal = INKS[st.look];
    const px = (st.px - Wc / 2) * unit, py = (Hc / 2 - st.py) * unit, R = 74 * unit;
    for (let i = 0; i < NT; i++) {
      let x = a.x[i], y = a.y[i], z = a.z[i], s = a.s[i];
      const ca = pal[a.c[i]];
      let r = ca[0], g = ca[1], bl = ca[2];
      const j = jitter[i];
      if (b) {
        const e0 = clamp((st.k * 1.5 - j * 0.5), 0, 1), e = e0 * e0 * (3 - 2 * e0), arc = Math.sin(e * Math.PI), cb = pal[b.c[i]];
        x = lerp(x, b.x[i], e) + arc * Math.sin(j * 40) * 1.5; y = lerp(y, b.y[i], e) + arc * Math.cos(j * 33) * 1.1; z = lerp(z, b.z[i], e) + arc * (j - 0.5) * 6;
        s = lerp(s, b.s[i], e); r = lerp(r, cb[0], e); g = lerp(g, cb[1], e); bl = lerp(bl, cb[2], e);
      }
      let wx = (x * ct + z * sn) * sc + ox, wy = (y + z * lift) * sc + oy, wz = (-x * sn + z * ct) * sc;
      if (st.px > -999) { const dx = wx - px, dy = wy - py, d2 = dx * dx + dy * dy; if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-3, push = (1 - d / R) ** 2 * R * 0.75; wx += (dx / d) * push; wy += (dy / d) * push; } }
      const big = s * box.dot * unit;
      if (f < 1) {
        const e0 = clamp(f * 1.6 - j * 0.6, 0, 1), e = e0 * e0 * (3 - 2 * e0), arc = Math.sin(e * Math.PI);
        from.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        live[i * 3] = lerp(from.x, wx, e) + arc * (j - 0.5) * 5; live[i * 3 + 1] = lerp(from.y, wy, e) + arc * Math.sin(j * 50) * 2.2; live[i * 3 + 2] = lerp(from.z, wz, e) + arc * Math.cos(j * 50) * 3;
        const ce = clamp((f - 0.2) / 0.32, 0, 1); // the colour is there when the paper is
        col[i * 3] = lerp(netCol[i * 3], r, ce); col[i * 3 + 1] = lerp(netCol[i * 3 + 1], g, ce); col[i * 3 + 2] = lerp(netCol[i * 3 + 2], bl, ce);
        size1[i] = lerp(size[i], big, e);
      } else { live[i * 3] = wx; live[i * 3 + 1] = wy; live[i * 3 + 2] = wz; col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = bl; size1[i] = big; }
    }
  }
  const STORY_D = 30;
  function render({ t, dt, pose, netIn, mx, my, head, story, band }) {
    const Wc = canvas.clientWidth, Hc = canvas.clientHeight;
    const narrow = Wc / Hc < 0.9 || !!band;
    const fitD = narrow ? 40 : 24;
    const hp = [-0.16 * fitD, 0.07 * fitD, 0.985 * fitD], ht = [0, 0, 0];
    const np = narrow ? [-25, 2.2, 1.8] : [-19.1, 3.74, 17.2], nt = narrow ? [0, -0.8, 0] : [-2.6, 0.4, 0];
    const fit = narrow && band ? fitTo(...band, Wc, Hc) : null; if (fit) { np.splice(0, 3, ...fit.pos); nt.fill(0); }
    const useHead = !!head;
    // both inputs in the mouse's convention: x right, y down, ±0.5
    const tx = useHead ? head.x * 0.5 : mx, ty = useHead ? -head.y * 0.5 : my;
    smx = lerp(smx, tx, useHead ? 0.3 : 0.05); smy = lerp(smy, ty, useHead ? 0.3 : 0.05);
    const orbit = useHead ? 2.6 : 1; // the head orbits harder than the mouse
    camPos.set(lerp(hp[0], np[0], pose) + smx * 1.6 * orbit, lerp(hp[1], np[1], pose) - smy * 1.2 * orbit, lerp(hp[2], np[2], pose));
    camTgt.set(lerp(ht[0], nt[0], pose), lerp(ht[1], nt[1], pose), lerp(ht[2], nt[2], pose));
    const f = story ? story.f : 0;
    if (f > 0) { const e = f * f * (3 - 2 * f); camPos.lerp(from.set(0, 0, STORY_D), e); camTgt.multiplyScalar(1 - e); }
    if (fit) { const e = pose * (1 - f * f * (3 - 2 * f)); if (e > 0.001) camera.setViewOffset(Wc, Hc, fit.x * e, fit.y * e, Wc, Hc); else if (camera.view?.enabled) camera.clearViewOffset(); } else if (camera.view?.enabled) camera.clearViewOffset();
    camera.position.copy(camPos);
    camera.lookAt(camTgt);
    group.rotation.y = lerp(Math.sin(t * 0.25) * 0.14, 0, pose);
    group.rotation.x = lerp(Math.sin(t * 0.19) * 0.06, 0, pose);
    const k = 1 - Math.pow(0.0015, dt);
    wave += dt;
    const reach = wave / 0.16; // the signal crosses one layer every 0.16 s
    for (let n = 0; n < NT; n++) {
      if (layerOf(n) > reach) continue;
      for (let c = n * 3; c < n * 3 + 3; c++) netCol[c] += (tCol[c] - netCol[c]) * k;
      size[n] += (tSize[n] - size[n]) * k;
    }
    const L = Math.min(2, Math.floor(reach - 0.4)), seen = L < 0 ? 0 : segs01[L] * 2;
    ag.setDrawRange(0, seen); pg.setDrawRange(0, seen);
    if (f > 0) drawStory(story, t);
    else {
      if (lastF !== 0) live.set(P);
      col.set(netCol); size1.set(size);
      if (hot >= 0) { size1[hot] = Math.max(size1[hot], 0.8); col.set([1, 1, 1], hot * 3); } // the hovered neuron
    }
    lastF = f;
    const lines = clamp(1 - f / 0.32, 0, 1);
    web.visible = active.visible = pulses.visible = lines > 0;
    lineMats.forEach((m) => { m.opacity = lines; }); uFade.value = lines;
    uInk.value = clamp((f - 0.2) / 0.32, 0, 1);
    renderer.setClearColor(clear.copy(DARK).lerp(PAPER, story ? story.light : 0), 1);
    posAttr.needsUpdate = colAttr.needsUpdate = sizeAttr.needsUpdate = true;
    uTime.value = t;
    renderer.render(scene, camera);
    for (let d = 0; d < 10; d++) {
      v3.set(P[(OFF.out + d) * 3] + 0.75, P[(OFF.out + d) * 3 + 1], P[(OFF.out + d) * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
      const s = outLabels[d];
      s.style.transform = `translate(${(v3.x * 0.5 + 0.5) * Wc}px, ${(-v3.y * 0.5 + 0.5) * Hc}px) translate(-50%,-50%)`;
      s.classList.toggle('win', d === winner);
      s.style.opacity = String(netIn * lines * (d === winner ? 1 : 0.8));
    }
    caps.forEach(({ s, p }) => {
      v3.copy(p).applyMatrix4(group.matrixWorld).project(camera);
      s.style.transform = `translate(${(v3.x * 0.5 + 0.5) * Wc}px, ${(-v3.y * 0.5 + 0.5) * Hc}px) translate(-50%,0)`;
      s.style.opacity = String(narrow ? 0 : netIn * lines);
    });
  }

  // ---- picking: which neuron is under the pointer (screen-space nearest node) ----
  const pv = new THREE.Vector3();
  let hot = -1;
  function pick(clientX, clientY, radius = 16) {
    const r = canvas.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    let best = -1, bestD = radius * radius;
    for (let n = 784; n < NT; n++) { // hidden + output neurons (the 784 inputs are just pixels)
      pv.set(P[n * 3], P[n * 3 + 1], P[n * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
      if (pv.z > 1) continue;
      const sx = (pv.x * 0.5 + 0.5) * r.width, sy = (-pv.y * 0.5 + 0.5) * r.height;
      const d = (sx - x) ** 2 + (sy - y) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    if (best < 0) return null;
    if (best < OFF.l2) return { layer: 1, i: best - OFF.l1 };
    if (best < OFF.out) return { layer: 2, i: best - OFF.l2 };
    return { layer: 3, i: best - OFF.out };
  }
  // make one neuron glow bigger (or none with n = null)
  function highlight(sel) {
    hot = sel ? (sel.layer === 1 ? OFF.l1 : sel.layer === 2 ? OFF.l2 : OFF.out) + sel.i : -1;
  }

  return { update, render, pick, highlight };
}
