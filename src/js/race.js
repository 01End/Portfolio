// ------------------------------------------------------------------
// "Optimizer race": SGD, Momentum, RMSProp and Adam descend the same
// loss surface (Himmelblau's function, four minima) from the same
// start. Same gradients, different update rules → different paths,
// sometimes different minima. Click the surface to set the start.
// three.js is shared with the network stage (lazy chunk).
// ------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// loss = Himmelblau / 100, on x, y ∈ [-5, 5]
const loss = (x, y) => ((x * x + y - 11) ** 2 + (x + y * y - 7) ** 2) / 100;
const grad = (x, y) => [(4 * x * (x * x + y - 11) + 2 * (x + y * y - 7)) / 100, (2 * (x * x + y - 11) + 4 * y * (x + y * y - 7)) / 100];
const MINIMA = [[3, 2], [-2.805, 3.131], [-3.779, -3.283], [3.584, -1.848]];
const LMAX = Math.log1p(loss(5, 5));
const height = (x, y) => (2.1 * Math.log1p(loss(x, y))) / LMAX; // log scale so the valleys read
const W = (x, y) => [x * 0.9, height(x, y), -y * 0.9]; // world coordinates

const OPTS = [
  { key: 'sgd', name: 'SGD', color: 0xeeebe4, css: '#EEEBE4', lr: 0.012 },
  { key: 'mom', name: 'Momentum', color: 0x3fd0ff, css: '#3FD0FF', lr: 0.004 },
  { key: 'rms', name: 'RMSProp', color: 0xf0b44c, css: '#F0B44C', lr: 0.02 },
  { key: 'adam', name: 'Adam', color: 0xff3b2f, css: '#FF3B2F', lr: 0.06 },
];
const MAX_STEPS = 900;

function stepper(kind, lr) {
  let m = [0, 0], v = [0, 0], t = 0;
  return (x, y) => {
    const [gx, gy] = grad(x, y);
    t++;
    if (kind === 'sgd') return [x - lr * gx, y - lr * gy];
    if (kind === 'mom') { m = [0.9 * m[0] + gx, 0.9 * m[1] + gy]; return [x - lr * m[0], y - lr * m[1]]; }
    if (kind === 'rms') { v = [0.9 * v[0] + 0.1 * gx * gx, 0.9 * v[1] + 0.1 * gy * gy]; return [x - (lr * gx) / (Math.sqrt(v[0]) + 1e-8), y - (lr * gy) / (Math.sqrt(v[1]) + 1e-8)]; }
    m = [0.9 * m[0] + 0.1 * gx, 0.9 * m[1] + 0.1 * gy];
    v = [0.999 * v[0] + 0.001 * gx * gx, 0.999 * v[1] + 0.001 * gy * gy];
    const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t;
    return [x - (lr * m[0] / c1) / (Math.sqrt(v[0] / c2) + 1e-8), y - (lr * m[1] / c1) / (Math.sqrt(v[1] / c2) + 1e-8)];
  };
}

export async function initRace({ reduced }) {
  const canvas = $('race-gl');
  let THREE;
  try { THREE = await import('three'); } catch { $('race').classList.add('no-gl'); return; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch { $('race').classList.add('no-gl'); return; }
  renderer.setClearColor(0x050507, 1);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

  // ---- the surface: dark terrain with glowing contour lines ----
  const N = 140;
  const geo = new THREE.PlaneGeometry(9, 9, N, N);
  const pos = geo.attributes.position;
  const hAttr = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 0.9, y = pos.getY(i) / 0.9;
    const h = height(x, y);
    pos.setXYZ(i, x * 0.9, h, -y * 0.9);
    hAttr[i] = h / 2.1;
  }
  geo.setAttribute('aH', new THREE.BufferAttribute(hAttr, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere(); // needed for picking after moving the vertices
  const surface = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader: 'attribute float aH; varying float vH; varying vec3 vP; void main(){ vH=aH; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying float vH; varying vec3 vP;
      void main(){
        float bands = vH * 26.0;
        float w = fwidth(bands);
        float line = 1.0 - smoothstep(0.0, w * 1.4, abs(fract(bands) - 0.5) * 2.0 - (1.0 - w * 2.0));
        vec3 base = mix(vec3(0.035, 0.03, 0.045), vec3(0.10, 0.03, 0.03), vH);
        vec3 lc = mix(vec3(0.88, 0.05, 0.0), vec3(0.93, 0.92, 0.89), smoothstep(0.35, 1.0, vH));
        float grid = max(1.0 - smoothstep(0.0, fwidth(vP.x) * 1.2, abs(fract(vP.x * 1.1) - 0.5) * 2.0 - 0.96), 1.0 - smoothstep(0.0, fwidth(vP.z) * 1.2, abs(fract(vP.z * 1.1) - 0.5) * 2.0 - 0.96));
        gl_FragColor = vec4(base + lc * line * (0.35 + 0.65 * vH) + vec3(0.06) * grid, 1.0);
      }`,
    side: THREE.DoubleSide,
  }));
  scene.add(surface);

  // minima markers
  MINIMA.forEach(([x, y]) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.15, 32), new THREE.MeshBasicMaterial({ color: 0xeeebe4, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
    const [wx, wy, wz] = W(x, y);
    ring.position.set(wx, wy + 0.02, wz);
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
  });

  // racers: a glowing ball + a trail each
  const racers = OPTS.map((o) => {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), new THREE.MeshBasicMaterial({ color: o.color }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 14), new THREE.MeshBasicMaterial({ color: o.color, transparent: true, opacity: 0.18, depthWrite: false }));
    ball.add(halo);
    const tp = new Float32Array((MAX_STEPS + 1) * 3);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
    tg.setDrawRange(0, 0);
    const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: o.color, transparent: true, opacity: 0.95 }));
    trail.frustumCulled = false;
    scene.add(ball, trail);
    return { ...o, ball, trail, tp, tg, x: 0, y: 0, n: 0, done: false, step: null, minIdx: -1 };
  });

  // ---- panel rows ----
  const rows = Object.fromEntries(OPTS.map((o) => [o.key, { loss: $(`rc-${o.key}-loss`), steps: $(`rc-${o.key}-steps`), end: $(`rc-${o.key}-end`), row: $(`rc-${o.key}`) }]));
  let start = [-4.6, 0.4];
  function reset() {
    racers.forEach((r) => {
      r.x = start[0]; r.y = start[1]; r.n = 0; r.done = false; r.minIdx = -1;
      r.step = stepper(r.key, r.lr);
      const [wx, wy, wz] = W(r.x, r.y);
      r.tp.set([wx, wy + 0.03, wz], 0);
      r.tg.setDrawRange(0, 1);
      r.tg.attributes.position.needsUpdate = true;
      rows[r.key].row.classList.remove('won');
      rows[r.key].end.textContent = 'descending…';
    });
    $('rc-start').textContent = `start (${start[0].toFixed(2)}, ${start[1].toFixed(2)})`;
    finishOrder = 0;
  }
  let finishOrder = 0;
  function advance(r) {
    if (r.done) return;
    [r.x, r.y] = r.step(r.x, r.y);
    r.x = clamp(r.x, -5, 5); r.y = clamp(r.y, -5, 5);
    r.n++;
    const [wx, wy, wz] = W(r.x, r.y);
    r.tp.set([wx, wy + 0.03, wz], r.n * 3);
    r.tg.setDrawRange(0, r.n + 1);
    r.tg.attributes.position.needsUpdate = true;
    const [gx, gy] = grad(r.x, r.y);
    if (Math.hypot(gx, gy) < 1e-3 || r.n >= MAX_STEPS) {
      r.done = true;
      const near = MINIMA.map((p, i) => [Math.hypot(p[0] - r.x, p[1] - r.y), i]).sort((a, b) => a[0] - b[0])[0];
      const reached = near[0] < 0.05;
      r.minIdx = reached ? near[1] : -1;
      if (reached && finishOrder++ === 0) rows[r.key].row.classList.add('won');
      rows[r.key].end.textContent = reached ? `minimum (${MINIMA[near[1]][0].toFixed(1)}, ${MINIMA[near[1]][1].toFixed(1)}) · ${r.n} steps` : `still crawling after ${r.n} steps`;
    }
  }

  // ---- camera, picking, loop ----
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(surface)[0];
    if (!hit) return;
    start = [clamp(hit.point.x / 0.9, -4.9, 4.9), clamp(-hit.point.z / 0.9, -4.9, 4.9)];
    reset();
  });
  $('rc-restart').addEventListener('click', reset);
  $('rc-random').addEventListener('click', () => { start = [Math.random() * 9.4 - 4.7, Math.random() * 9.4 - 4.7]; reset(); });

  let visible = false, raf = 0, last = 0, mx = 0, my = 0, smx = 0, smy = 0;
  window.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  function frame(now) {
    raf = 0;
    const t = now / 1000;
    if (now - last > 16) {
      last = now;
      for (let s = 0; s < 2; s++) racers.forEach(advance);
      racers.forEach((r) => {
        const [wx, wy, wz] = W(r.x, r.y);
        r.ball.position.set(wx, wy + 0.09, wz);
        rows[r.key].loss.textContent = loss(r.x, r.y).toExponential(2);
        rows[r.key].steps.textContent = r.n;
      });
    }
    smx += (mx - smx) * 0.05; smy += (my - smy) * 0.05;
    const a = (reduced ? 0.6 : 0.6 + Math.sin(t * 0.12) * 0.35) + smx * 0.6;
    camera.position.set(Math.sin(a) * 9.2, 7.2 - smy * 2, Math.cos(a) * 9.2);
    camera.lookAt(0, 0.4, 0);
    renderer.render(scene, camera);
    if (visible) raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); }, { rootMargin: '120px' }).observe($('race'));
  reset();
}
