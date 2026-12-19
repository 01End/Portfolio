// ------------------------------------------------------------------
// The network in 3D (three.js, loaded lazily). 784 input pixels,
// 128 + 64 hidden neurons and 10 outputs as glowing points; a faint
// static web of each neuron's strongest weights; and, for the current
// input, the paths that actually carry the signal, with pulses
// travelling along them. Colours: red = positive weight, cyan = negative.
// ------------------------------------------------------------------
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const argmax = (v) => { let b = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[b]) b = i; return b; };
const OFF = { l1: 784, l2: 912, out: 976 };
const NT = 986;
const MAXL = 460;

export function createScene({ canvas, net, labelsBox }) {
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

  // nodes: eased toward target colour/size every frame
  const col = new Float32Array(NT * 3), size = new Float32Array(NT), tCol = new Float32Array(NT * 3), tSize = new Float32Array(NT);
  for (let n = 0; n < NT; n++) { col.set([0.12, 0.12, 0.14], n * 3); tCol.set([0.12, 0.12, 0.14], n * 3); size[n] = tSize[n] = n < 784 ? 0.05 : 0.14; }
  const ng = new THREE.BufferGeometry();
  ng.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const colAttr = new THREE.BufferAttribute(col, 3), sizeAttr = new THREE.BufferAttribute(size, 1);
  ng.setAttribute('aColor', colAttr);
  ng.setAttribute('aSize', sizeAttr);
  const uScale = { value: 1 };
  const nodes = new THREE.Points(ng, new THREE.ShaderMaterial({
    uniforms: { uScale },
    vertexShader: 'attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vC; void main(){ vC=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/(-mv.z); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vC; void main(){ float r=length(gl_PointCoord-0.5); if(r>0.5) discard; float a=smoothstep(0.5,0.05,r); gl_FragColor=vec4(vC, a*a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  nodes.frustumCulled = false;
  group.add(nodes);

  // static web: each neuron's strongest weights, faint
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
    const web = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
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
  const uTime = { value: 0 };
  const pulses = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { uTime, uScale },
    vertexShader: 'attribute vec3 aB; attribute float aPh; attribute float aI; uniform float uTime; uniform float uScale; varying float vI; varying float vT; void main(){ float t=fract(uTime*0.5+aPh); vec3 p=mix(position,aB,t); vT=t; vI=aI; vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=(0.07+0.13*aI)*uScale/(-mv.z); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying float vI; varying float vT; void main(){ float r=length(gl_PointCoord-0.5); if(r>0.5) discard; float a=smoothstep(0.5,0.0,r); a*=a; float f=sin(3.14159*vT); vec3 c=mix(vec3(1.0,0.12,0.05), vec3(1.0,0.9,0.8), vI*vI); gl_FragColor=vec4(c, a*f*(0.45+0.55*vI)); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  pulses.frustumCulled = false;
  group.add(pulses);

  let winner = -1;
  function update(f, x, mask) {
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
    for (let s = 0; s < n; s++) {
      const { a, b, w, L } = lines[s];
      const A = pos(a), B = pos(b);
      aPos.set(A, s * 6); aPos.set(B, s * 6 + 3);
      const k = clamp(w, 0, 1);
      const c = [0.55 * k + 0.1, 0.05 + 0.35 * k * k, 0.04 + 0.3 * k * k];
      aCol.set(c, s * 6); aCol.set(c, s * 6 + 3);
      for (let q = 0; q < 2; q++) { const pi = s * 2 + q; pA.set(A, pi * 3); pB.set(B, pi * 3); pPh[pi] = -L * 0.33 + q * 0.5 + Math.random() * 0.12; pI[pi] = k; }
    }
    ag.setDrawRange(0, n * 2);
    pg.setDrawRange(0, n * 2);
    aPosAttr.needsUpdate = aColAttr.needsUpdate = pAAttr.needsUpdate = pBAttr.needsUpdate = pPhAttr.needsUpdate = pIAttr.needsUpdate = true;
    winner = top;
  }

  // HTML labels projected from 3D
  const outLabels = [];
  for (let d = 0; d < 10; d++) { const s = document.createElement('span'); s.className = 'olab'; s.textContent = String(d); labelsBox.append(s); outLabels.push(s); }
  const caps = [['input', '784 pixels', [-7.2, 3.3, 0]], ['layer 1', '128 neurons', [-2.4, 2.4, 0]], ['layer 2', '64 neurons', [2.4, 2.4, 0]], ['output', '10 classes', [7.2, 3.6, 0]]].map(([a, b, p]) => {
    const s = document.createElement('span'); s.className = 'cap';
    const bb = document.createElement('b'); bb.textContent = b;
    s.append(`${a} · `, bb); labelsBox.append(s);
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
    uScale.value = (h * dpr) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  let smx = 0, smy = 0;
  // pose 0 = hero (looking straight through the name window), 1 = inside the network
  const right = new THREE.Vector3(), upv = new THREE.Vector3();
  // head: { x, y } in [-1, 1] (right / up positive) from the camera service, or null
  function render({ t, dt, pose, netIn, name, mx, my, head }) {
    const Wc = canvas.clientWidth, Hc = canvas.clientHeight;
    const narrow = Wc / Hc < 0.9;
    const fitD = name.ready ? (11.2 / (2 * Math.tan((camera.fov * Math.PI) / 360) * (Wc / Hc))) * (Wc / name.w2) : 18;
    const hp = [-0.16 * fitD, 0.07 * fitD, 0.985 * fitD], ht = [0, 0, 0];
    const np = narrow ? [-25, 2.2, 1.8] : [-19.1, 3.74, 17.2], nt = narrow ? [0, -0.8, 0] : [-2.6, 0.4, 0];
    const useHead = !!head;
    // both inputs in the mouse's convention: x right, y down, ±0.5
    const tx = useHead ? head.x * 0.5 : mx, ty = useHead ? -head.y * 0.5 : my;
    smx = lerp(smx, tx, useHead ? 0.3 : 0.05); smy = lerp(smy, ty, useHead ? 0.3 : 0.05);
    const orbit = useHead ? 2.6 * pose : 1; // inside the network the head orbits harder than the mouse; in the hero it drives the window instead
    camPos.set(lerp(hp[0], np[0], pose) + smx * 1.6 * orbit, lerp(hp[1], np[1], pose) - smy * 1.2 * orbit, lerp(hp[2], np[2], pose));
    camTgt.set(lerp(ht[0], nt[0], pose), lerp(ht[1], nt[1], pose), lerp(ht[2], nt[2], pose));
    camera.position.copy(camPos);
    camera.lookAt(camTgt);
    const off = 1 - pose;
    let vx = 0, vy = 0;
    if (useHead && off > 0.001) {
      // Head-coupled perspective: the name is a real window. Move the eye with
      // the head (no re-aim), then shift the projection so the window plane
      // stays put on screen: everything behind it slides like a view through glass.
      camera.updateMatrixWorld();
      const zw = Math.max(4, fitD - 3.5); // the window sits just in front of the network
      const f = Hc / (2 * Math.tan((camera.fov * Math.PI) / 360));
      const dx = smx * 2 * zw * 0.42 * off, dy = -smy * 2 * zw * 0.3 * off;
      right.setFromMatrixColumn(camera.matrixWorld, 0); upv.setFromMatrixColumn(camera.matrixWorld, 1);
      camera.position.addScaledVector(right, dx).addScaledVector(upv, dy);
      vx = (-dx * f) / zw; vy = (dy * f) / zw;
    }
    if (name.ready && off > 0.001) camera.setViewOffset(Wc, Hc, -(name.cx - Wc / 2) * off + vx, -(name.cy - Hc / 2) * off + vy, Wc, Hc);
    else camera.clearViewOffset();
    group.rotation.y = lerp(Math.sin(t * 0.25) * 0.14, 0, pose);
    group.rotation.x = lerp(Math.sin(t * 0.19) * 0.06, 0, pose);
    const k = 1 - Math.pow(0.0015, dt);
    for (let i = 0; i < col.length; i++) col[i] += (tCol[i] - col[i]) * k;
    for (let i = 0; i < size.length; i++) size[i] += (tSize[i] - size[i]) * k;
    if (hot >= 0) { size[hot] = Math.max(size[hot], 0.8); col.set([1, 1, 1], hot * 3); } // the hovered neuron
    colAttr.needsUpdate = sizeAttr.needsUpdate = true;
    uTime.value = t;
    renderer.render(scene, camera);
    for (let d = 0; d < 10; d++) {
      v3.set(P[(OFF.out + d) * 3] + 0.75, P[(OFF.out + d) * 3 + 1], P[(OFF.out + d) * 3 + 2]).applyMatrix4(group.matrixWorld).project(camera);
      const s = outLabels[d];
      s.style.transform = `translate(${(v3.x * 0.5 + 0.5) * Wc}px, ${(-v3.y * 0.5 + 0.5) * Hc}px) translate(-50%,-50%)`;
      s.classList.toggle('win', d === winner);
      s.style.opacity = String(netIn * (d === winner ? 1 : 0.8));
    }
    caps.forEach(({ s, p }) => {
      v3.copy(p).applyMatrix4(group.matrixWorld).project(camera);
      s.style.transform = `translate(${(v3.x * 0.5 + 0.5) * Wc}px, ${(-v3.y * 0.5 + 0.5) * Hc}px) translate(-50%,-100%)`;
      s.style.opacity = String(narrow ? 0 : netIn);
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
