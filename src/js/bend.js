// ------------------------------------------------------------------
// "It doesn't draw a line. It bends space."
// A 2 → 10 → 10 → 3 → 1 tanh network trains live on a 2D dataset no
// straight line can split. The input plane is drawn as a sheet; the
// slider (or the autoplay) morphs every point of the sheet from where
// it starts (x, y, 0) to where the last hidden layer puts it (h1, h2, h3).
// In that 3D space the output neuron is a flat plane, and it separates
// the classes. Everything is recomputed from the live weights each frame.
// ------------------------------------------------------------------
import { DATA, makeNet, makeRng, trainStep, evaluate, forward, paramCount } from './mlp2d.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const SIZES = [2, 10, 10, 3, 1];
const BOT = 3; // index of the 3-neuron layer in net.acts
const G = 64, SPAN = 1.2, S = 1.25; // sheet resolution, input half-width, world scale
const LR = 0.008; // slow enough to watch the fold form

export async function initBend({ reduced }) {
  const section = $('bend'), canvas = $('bend-gl');
  let THREE;
  try { THREE = await import('three'); } catch { section.classList.add('no-gl'); return; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { section.classList.add('no-gl'); return; }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

  // ---------------- the sheet ----------------
  const NV = G * G;
  const sheetPos = new Float32Array(NV * 3), sheetP = new Float32Array(NV), uv = new Float32Array(NV * 2);
  const src = new Float32Array(NV * 2);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i;
    src[k * 2] = -SPAN + (2 * SPAN * i) / (G - 1);
    src[k * 2 + 1] = -SPAN + (2 * SPAN * j) / (G - 1);
    uv[k * 2] = i / (G - 1); uv[k * 2 + 1] = j / (G - 1);
  }
  const index = [];
  for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) { const a = j * G + i, b = a + 1, c = a + G, d = c + 1; index.push(a, c, b, b, c, d); }
  const sheetGeo = new THREE.BufferGeometry();
  sheetGeo.setAttribute('position', new THREE.BufferAttribute(sheetPos, 3));
  sheetGeo.setAttribute('aP', new THREE.BufferAttribute(sheetP, 1));
  sheetGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  sheetGeo.setIndex(index);
  const sheet = new THREE.Mesh(sheetGeo, new THREE.ShaderMaterial({
    uniforms: { uFlat: { value: 1 } },
    vertexShader: `attribute float aP; varying float vP; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
      void main(){ vP=aP; vUv=uv; vN=normalize(normalMatrix*normal); vec4 w=modelViewMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*w; }`,
    fragmentShader: `varying float vP; varying vec2 vUv; varying vec3 vN; varying vec3 vW; uniform float uFlat;
      void main(){
        vec3 red=vec3(0.88,0.06,0.02), cyan=vec3(0.16,0.62,0.86);
        float k=abs(vP-0.5)*2.0;
        vec3 c=mix(cyan,red,step(0.5,vP))*(0.22+0.78*k);
        vec2 g=abs(fract(vUv*16.0)-0.5); vec2 fw=fwidth(vUv*16.0);
        float grid=1.0-min(smoothstep(0.0,fw.x*1.5,g.x-0.48+fw.x),smoothstep(0.0,fw.y*1.5,g.y-0.48+fw.y));
        float edge=1.0-smoothstep(0.0,0.035,abs(vP-0.5));
        vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
        float lit=mix(0.55+0.45*abs(dot(n,normalize(vec3(0.3,0.7,0.6)))),1.0,uFlat);
        vec3 col=c*lit+vec3(0.9)*grid*0.16+vec3(1.0,0.96,0.9)*edge*0.9;
        gl_FragColor=vec4(col,0.86);
      }`,
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
  }));
  scene.add(sheet);

  // ---------------- the data points ----------------
  const MAXP = 400;
  const ptPos = new Float32Array(MAXP * 3), ptCls = new Float32Array(MAXP);
  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3));
  ptGeo.setAttribute('aC', new THREE.BufferAttribute(ptCls, 1));
  const pts = new THREE.Points(ptGeo, new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 7 } },
    vertexShader: 'attribute float aC; varying float vC; uniform float uPx; void main(){ vC=aC; vec4 w=modelViewMatrix*vec4(position,1.0); gl_PointSize=uPx*(5.0/-w.z); gl_Position=projectionMatrix*w; }',
    fragmentShader: `varying float vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard;
      vec3 c=vC>0.5?vec3(1.0,0.23,0.18):vec3(0.25,0.82,1.0); float rim=smoothstep(0.32,0.42,d);
      gl_FragColor=vec4(mix(c,vec3(0.02),rim*0.85),1.0); }`,
    depthTest: false, transparent: true,
  }));
  pts.renderOrder = 2;
  scene.add(pts);

  // ---------------- the representation cube + the output neuron's plane ----------------
  const cube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * S, 2 * S, 2 * S)), new THREE.LineBasicMaterial({ color: 0xeeebe4, transparent: true, opacity: 0 }));
  scene.add(cube);
  const planePos = new Float32Array(8 * 3);
  const planeGeo = new THREE.BufferGeometry();
  planeGeo.setAttribute('position', new THREE.BufferAttribute(planePos, 3));
  const plane = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  const edgeGeo = new THREE.BufferGeometry(); // same vertices, no index: drawn in order as a loop
  edgeGeo.setAttribute('position', planeGeo.attributes.position);
  const planeEdge = new THREE.LineLoop(edgeGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
  planeEdge.frustumCulled = false;
  plane.renderOrder = 1; planeEdge.renderOrder = 1;
  scene.add(plane, planeEdge);
  const CORNERS = [];
  for (let i = 0; i < 8; i++) CORNERS.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
  const EDGES = [];
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { const d = CORNERS[a].reduce((s, v, k) => s + (v !== CORNERS[b][k] ? 1 : 0), 0); if (d === 1) EDGES.push([a, b]); }
  // w·h + b = 0 clipped to the cube [-1, 1]³ → a convex polygon (3–6 vertices)
  function updatePlane(L) {
    const w = [L.W[0], L.W[1], L.W[2]], b = L.b[0];
    const f = (p) => w[0] * p[0] + w[1] * p[1] + w[2] * p[2] + b;
    const hits = [];
    for (const [a, c] of EDGES) {
      const A = CORNERS[a], C = CORNERS[c], fa = f(A), fc = f(C);
      if ((fa > 0) === (fc > 0)) continue;
      const t = fa / (fa - fc);
      hits.push([A[0] + (C[0] - A[0]) * t, A[1] + (C[1] - A[1]) * t, A[2] + (C[2] - A[2]) * t]);
    }
    if (hits.length < 3) { planeGeo.setDrawRange(0, 0); edgeGeo.setDrawRange(0, 0); return; }
    const cen = hits.reduce((s, p) => [s[0] + p[0] / hits.length, s[1] + p[1] / hits.length, s[2] + p[2] / hits.length], [0, 0, 0]);
    const n = new THREE.Vector3(...w).normalize();
    const u = new THREE.Vector3(...hits[0]).sub(new THREE.Vector3(...cen)).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    hits.sort((p, q) => {
      const P = new THREE.Vector3(...p).sub(new THREE.Vector3(...cen)), Q = new THREE.Vector3(...q).sub(new THREE.Vector3(...cen));
      return Math.atan2(P.dot(v), P.dot(u)) - Math.atan2(Q.dot(v), Q.dot(u));
    });
    hits.forEach((p, i) => { planePos[i * 3] = p[0] * S; planePos[i * 3 + 1] = p[2] * S; planePos[i * 3 + 2] = -p[1] * S; });
    const idx = [];
    for (let i = 1; i < hits.length - 1; i++) idx.push(0, i, i + 1);
    planeGeo.setIndex(idx);
    planeGeo.setDrawRange(0, Infinity);
    edgeGeo.setDrawRange(0, hits.length);
    planeGeo.attributes.position.needsUpdate = true;
    planeGeo.computeBoundingSphere();
  }

  // ---------------- state ----------------
  const state = { data: 'spiral', playing: !reduced, t: 0, auto: !reduced, converged: false };
  let net, data = [];
  function build() {
    data = DATA[state.data](240, 0.1, makeRng(state.data.length * 97));
    net = makeNet(SIZES, makeRng(11));
    state.converged = false;
    for (let i = 0; i < data.length; i++) ptCls[i] = data[i][2];
    ptGeo.setDrawRange(0, data.length);
    ptGeo.attributes.aC.needsUpdate = true;
    $('bd-params').textContent = paramCount(net).toLocaleString('en-US');
    $('bd-arch').textContent = SIZES.join(' → ');
  }

  // world coords: input plane is (x, 0, -y) [flat, horizontal]; representation is (h1, h3, -h2)
  function place(out, o, x, y, h, t) {
    const ax = x * S, ay = 0, az = -y * S;
    const bx = h[0] * S, by = h[2] * S, bz = -h[1] * S;
    out[o] = ax + (bx - ax) * t; out[o + 1] = ay + (by - ay) * t; out[o + 2] = az + (bz - az) * t;
  }
  function updateGeometry() {
    const t = state.t;
    for (let k = 0; k < NV; k++) {
      const x = src[k * 2], y = src[k * 2 + 1];
      sheetP[k] = forward(net, x, y);
      place(sheetPos, k * 3, x, y, net.acts[BOT], t);
    }
    sheetGeo.attributes.position.needsUpdate = true;
    sheetGeo.attributes.aP.needsUpdate = true;
    sheetGeo.computeVertexNormals();
    sheetGeo.computeBoundingSphere();
    for (let i = 0; i < data.length; i++) { const [x, y] = data[i]; forward(net, x, y); place(ptPos, i * 3, x, y, net.acts[BOT], t); }
    ptGeo.attributes.position.needsUpdate = true;
    sheet.material.uniforms.uFlat.value = 1 - t;
    cube.material.opacity = 0.28 * t;
    const cut = clamp((t - 0.8) / 0.2, 0, 1);
    plane.material.opacity = 0.13 * cut;
    planeEdge.material.opacity = 0.85 * cut;
    if (cut > 0) updatePlane(net.layers[net.layers.length - 1]);
  }

  // ---------------- story steps + readouts ----------------
  const steps = [...document.querySelectorAll('.bend-steps li')];
  const slider = $('bd-t');
  function syncText() {
    const t = state.t, k = t < 0.15 ? 0 : t < 0.85 ? 1 : 2;
    steps.forEach((li, i) => li.classList.toggle('on', i === k));
    if (document.activeElement !== slider) slider.value = String(Math.round(t * 100));
    $('bd-where').textContent = t < 0.15 ? 'input space: the flat plane' : t < 0.85 ? `bending… ${Math.round(t * 100)}%` : 'last hidden layer: 3 neurons = 3D';
  }
  function syncStats() {
    const r = evaluate(net, data);
    $('bd-step').textContent = String(net.t).padStart(5, '0');
    $('bd-loss').textContent = r.loss.toFixed(3);
    $('bd-acc').textContent = `${Math.round(r.acc * 100)}%`;
    if (!state.converged && r.loss < 0.03) state.converged = true;
    $('bd-state').textContent = state.converged ? `separated after ${net.t} steps` : state.playing ? 'training…' : 'paused';
  }

  // ---------------- camera: slow orbit + drag ----------------
  let az = -0.75, el = 0.5, dragging = false, lx = 0, ly = 0, idle = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!dragging) return; az -= (e.clientX - lx) * 0.008; el = clamp(el + (e.clientY - ly) * 0.006, -0.2, 1.35); lx = e.clientX; ly = e.clientY; idle = 0; });
  const stopDrag = () => { dragging = false; };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    pts.material.uniforms.uPx.value = 7 * Math.min(window.devicePixelRatio || 1, 2) * (h / 560);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---------------- loop ----------------
  let visible = false, raf = 0, last = 0, clock = 0, statT = 0;
  const CYCLE = 12; // s: hold flat, bend, hold bent (plane), unbend
  function autoT(c) {
    const u = c % CYCLE;
    if (u < 1.6) return 0;
    if (u < 4.6) return ease((u - 1.6) / 3);
    if (u < 9.8) return 1;
    return 1 - ease((u - 9.8) / 2.2);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (state.playing && !state.converged) trainStep(net, data, LR);
    if (state.auto) { clock += dt; state.t = autoT(clock); }
    updateGeometry();
    syncText();
    if (now - statT > 120) { statT = now; syncStats(); }
    if (!dragging) { idle += dt; if (!reduced) az += dt * 0.06; }
    const dist = 7.3;
    camera.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(0, -0.15 + state.t * 0.1, 0);
    renderer.render(scene, camera);
    if (visible) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }, { rootMargin: '100px' }).observe(section);

  // ---------------- controls ----------------
  slider.addEventListener('input', () => { state.auto = false; state.t = Number(slider.value) / 100; $('bd-auto').classList.remove('on'); kick(); });
  $('bd-auto').addEventListener('click', () => { state.auto = !state.auto; $('bd-auto').classList.toggle('on', state.auto); clock = state.t > 0.5 ? 4.6 : 0; });
  document.querySelectorAll('[data-bd-data]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-bd-data]').forEach((x) => x.classList.toggle('on', x === b));
    state.data = b.dataset.v; build(); clock = 0; syncStats(); kick();
  }));
  const play = $('bd-play');
  const syncPlay = () => { play.querySelector('span').textContent = state.playing ? 'Pause' : 'Train'; };
  play.addEventListener('click', () => { state.playing = !state.playing; syncPlay(); kick(); });
  $('bd-reset').addEventListener('click', () => { build(); clock = 0; syncStats(); kick(); });

  build();
  if (reduced) { for (let s = 0; s < 600; s++) trainStep(net, data, LR); state.t = 1; }
  $('bd-auto').classList.toggle('on', state.auto);
  syncPlay();
  updateGeometry(); syncText(); syncStats();
  renderer.render(scene, camera);
}
