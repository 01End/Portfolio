// ------------------------------------------------------------------
// "Find the bottom. Blindfolded."
// The visitor is the optimizer: the loss landscape is hidden in fog and
// they only feel the ground where they have stood (the loss, and which
// way is downhill). Ten clicks. Then the fog lifts and SGD, Momentum,
// RMSProp and Adam run from the same start with one fixed set of
// hyperparameters. Who wins depends on the landscape: that's the point.
// ------------------------------------------------------------------
import { LANDSCAPES, OPTIMIZERS, MAX_STEPS, run, rank, globalMin } from './landscapes.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BUDGET = 10, STEP_R = 1.7, SEE_R = 1.05, MAXV = 12;
const fmt = (v) => (v < 0.0005 ? '0.000' : v.toFixed(3));

export async function initDescent({ reduced }) {
  const section = $('descent'), canvas = $('ds-gl');
  let THREE;
  try { THREE = await import('three'); } catch { section.classList.add('no-gl'); return; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { section.classList.add('no-gl'); return; }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

  // ---------------- terrain (heights applied in the shader, so fog can flatten it) ----------------
  const N = 150;
  const geo = new THREE.PlaneGeometry(9, 9, N, N);
  const pos = geo.attributes.position;
  const aH = new Float32Array(pos.count), aXY = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 0.9, y = pos.getY(i) / 0.9;
    aXY[i * 2] = x; aXY[i * 2 + 1] = y;
    pos.setXYZ(i, x * 0.9, 0, -y * 0.9);
  }
  geo.setAttribute('aH', new THREE.BufferAttribute(aH, 1));
  geo.setAttribute('aXY', new THREE.BufferAttribute(aXY, 2));
  geo.computeBoundingSphere();
  const uniforms = {
    uPts: { value: Array.from({ length: MAXV }, () => new THREE.Vector2(99, 99)) },
    uN: { value: 0 }, uReveal: { value: 0 }, uR: { value: SEE_R }, uHmax: { value: 2.0 },
  };
  const terrain = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `attribute float aH; attribute vec2 aXY;
      uniform vec2 uPts[${MAXV}]; uniform int uN; uniform float uReveal; uniform float uR; uniform float uHmax;
      varying float vH; varying float vVis; varying vec2 vXY;
      void main(){
        float vis=0.0;
        for(int i=0;i<${MAXV};i++){ if(i>=uN) break; float d=distance(aXY,uPts[i]); vis=max(vis,1.0-smoothstep(uR*0.4,uR,d)); }
        float k=max(vis,uReveal);
        vec3 p=position; p.y=aH*uHmax*k;
        vH=aH; vVis=k; vXY=aXY;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
      }`,
    fragmentShader: `varying float vH; varying float vVis; varying vec2 vXY;
      void main(){
        float bands=vH*24.0; float w=fwidth(bands);
        float line=1.0-smoothstep(0.0,w*1.4,abs(fract(bands)-0.5)*2.0-(1.0-w*2.0));
        vec3 base=mix(vec3(0.035,0.03,0.045),vec3(0.11,0.03,0.03),vH);
        vec3 lc=mix(vec3(0.88,0.05,0.0),vec3(0.93,0.92,0.89),smoothstep(0.35,1.0,vH));
        vec3 land=base+lc*line*(0.35+0.65*vH);
        vec2 gg=abs(fract(vXY*0.5)-0.5); vec2 fw=fwidth(vXY*0.5);
        float grid=1.0-min(smoothstep(0.0,fw.x*1.3,gg.x-0.49+fw.x),smoothstep(0.0,fw.y*1.3,gg.y-0.49+fw.y));
        vec3 fog=vec3(0.028,0.028,0.036)+vec3(0.07)*grid;
        gl_FragColor=vec4(mix(fog,land,vVis),1.0);
      }`,
    side: THREE.DoubleSide,
  }));
  scene.add(terrain);

  // ---------------- markers ----------------
  const mat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const you = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), mat(0xffffff));
  you.add(new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 14), mat(0xff3b2f, 0.28)));
  const youTrailPos = new Float32Array((BUDGET + 1) * 3);
  const youTrailGeo = new THREE.BufferGeometry(); youTrailGeo.setAttribute('position', new THREE.BufferAttribute(youTrailPos, 3));
  const youTrail = new THREE.Line(youTrailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
  youTrail.frustumCulled = false;
  const reach = new THREE.Mesh(new THREE.RingGeometry(STEP_R * 0.9 - 0.025, STEP_R * 0.9, 96), new THREE.MeshBasicMaterial({ color: 0xeeebe4, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  reach.rotation.x = -Math.PI / 2;
  const aim = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.15, 40), new THREE.MeshBasicMaterial({ color: 0xff3b2f, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false }));
  aim.rotation.x = -Math.PI / 2;
  const aimLineGeo = new THREE.BufferGeometry(); aimLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const aimLine = new THREE.Line(aimLineGeo, new THREE.LineBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.7 }));
  aimLine.frustumCulled = false;
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x3fd0ff, 0.22, 0.13);
  scene.add(you, youTrail, reach, aim, aimLine, arrow);

  const racers = OPTIMIZERS.map((o) => {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), mat(o.color));
    ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), mat(o.color, 0.2)));
    const tp = new Float32Array((MAX_STEPS + 1) * 3);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setDrawRange(0, 0);
    const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: o.color, transparent: true, opacity: 0.95 }));
    trail.frustumCulled = false;
    ball.visible = false; trail.visible = false;
    scene.add(ball, trail);
    return { o, ball, trail, tp, tg, res: null, shown: 0 };
  });

  // ---------------- state ----------------
  let key = 'valleys', L = LANDSCAPES[key], lo = 0, hi = 1, gm = 0;
  let start = [0, 0], cur = [0, 0], visited = [], phase = 'play', revealT = 0, order = [];
  const tally = Object.fromEntries(OPTIMIZERS.map((o) => [o.key, 0]));
  let seed = 20261;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const H = (x, y) => (L.f(x, y) - lo) / (hi - lo);
  const Hn = (x, y) => Math.pow(clamp(H(x, y), 0, 1), 0.55); // display height (0..1)
  const W = (x, y, lift = 0) => new THREE.Vector3(x * 0.9, Hn(x, y) * uniforms.uHmax.value + lift, -y * 0.9);
  const lossAt = (x, y) => L.f(x, y) - gm; // 0 = global minimum

  function setLandscape(k) {
    key = k; L = LANDSCAPES[k];
    gm = globalMin(k);
    lo = Infinity; hi = -Infinity;
    for (let i = 0; i <= 120; i++) for (let j = 0; j <= 120; j++) { const v = L.f(-5 + i / 12, -5 + j / 12); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < pos.count; i++) aH[i] = Hn(aXY[i * 2], aXY[i * 2 + 1]);
    geo.attributes.aH.needsUpdate = true;
    $('ds-name').textContent = L.name;
    $('ds-note').textContent = L.note;
    newRound();
  }
  function newRound() {
    // a start that is high enough to be interesting and away from the global minimum
    for (let tries = 0; tries < 200; tries++) {
      start = [rnd() * 8 - 4, rnd() * 8 - 4];
      const far = L.minima.every(([mx, my]) => Math.hypot(mx - start[0], my - start[1]) > 3);
      if (far && H(...start) > 0.25) break;
    }
    cur = [...start]; visited = [[...start]];
    phase = 'play'; revealT = 0; uniforms.uReveal.value = 0;
    racers.forEach((r) => { r.ball.visible = false; r.trail.visible = false; r.res = run(L, r.o, start); r.shown = 0; r.tg.setDrawRange(0, 0); });
    order = rank(racers.map((r) => ({ key: r.o.key, ...r.res })));
    racers.forEach((r) => { $(`ds-${r.o.key}`).textContent = 'hidden in the fog'; $(`ds-r-${r.o.key}`).classList.remove('won'); });
    $('ds-verdict').textContent = '';
    $('ds-reveal').hidden = false; $('ds-again').hidden = true;
    syncYou();
  }
  function syncYou() {
    uniforms.uN.value = visited.length;
    visited.forEach(([x, y], i) => uniforms.uPts.value[i].set(x, y));
    visited.forEach(([x, y], i) => { const p = W(x, y, 0.04); youTrailPos.set([p.x, p.y, p.z], i * 3); });
    youTrailGeo.setDrawRange(0, visited.length);
    youTrailGeo.attributes.position.needsUpdate = true;
    const p = W(cur[0], cur[1]);
    you.position.set(p.x, p.y + 0.1, p.z);
    reach.position.set(p.x, p.y + 0.02, p.z);
    const [gx, gy] = L.g(cur[0], cur[1]);
    const gmag = Math.hypot(gx, gy) / (hi - lo);
    arrow.position.set(p.x, p.y + 0.06, p.z);
    if (gmag > 1e-6) arrow.setDirection(new THREE.Vector3(-gx, 0, gy).normalize());
    arrow.setLength(clamp(0.45 + gmag * 6, 0.45, 1.6), 0.22, 0.13);
    const best = Math.min(...visited.map(([x, y]) => lossAt(x, y)));
    const used = visited.length - 1;
    $('ds-step').textContent = `${used} / ${BUDGET}`;
    $('ds-here').textContent = fmt(lossAt(cur[0], cur[1]));
    $('ds-best').textContent = fmt(best);
    $('ds-slope').textContent = (Math.hypot(gx, gy) / (hi - lo) * 10).toFixed(2);
    $('ds-you').textContent = `best ${fmt(best)} · ${used} step${used === 1 ? '' : 's'}`;
    const playing = phase === 'play';
    reach.visible = playing; aim.visible = false; aimLine.visible = false; arrow.visible = playing;
    $('ds-hint').textContent = playing ? (used ? 'blue arrow = downhill. click inside the ring to step.' : 'click inside the ring to take your first step') : '';
  }

  // ---------------- input: aim + step ----------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function target(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    plane.constant = -you.position.y + 0.1;
    if (!ray.ray.intersectPlane(plane, hitP)) return null;
    let x = hitP.x / 0.9, y = -hitP.z / 0.9;
    const dx = x - cur[0], dy = y - cur[1], d = Math.hypot(dx, dy);
    if (d > STEP_R) { x = cur[0] + (dx / d) * STEP_R; y = cur[1] + (dy / d) * STEP_R; }
    return [clamp(x, -4.95, 4.95), clamp(y, -4.95, 4.95)];
  }
  canvas.addEventListener('pointermove', (e) => {
    if (phase !== 'play') return;
    const t = target(e); if (!t) return;
    const h = you.position.y - 0.08;
    aim.position.set(t[0] * 0.9, h, -t[1] * 0.9); aim.visible = true;
    aimLineGeo.attributes.position.array.set([cur[0] * 0.9, h, -cur[1] * 0.9, t[0] * 0.9, h, -t[1] * 0.9]);
    aimLineGeo.attributes.position.needsUpdate = true; aimLine.visible = true;
    kick();
  });
  canvas.addEventListener('pointerleave', () => { aim.visible = false; aimLine.visible = false; kick(); });
  canvas.addEventListener('click', (e) => {
    if (phase !== 'play') return;
    const t = target(e); if (!t) return;
    cur = t; visited.push([...t]);
    syncYou();
    if (visited.length - 1 >= BUDGET) reveal();
    kick();
  });
  function reveal() {
    if (phase !== 'play') return;
    phase = 'reveal'; revealT = 0;
    $('ds-reveal').hidden = true;
    syncYou();
    kick();
  }
  function finish() {
    phase = 'done';
    const win = order[0];
    tally[win.key]++;
    $(`ds-r-${win.key}`).classList.add('won');
    const nm = (k) => OPTIMIZERS.find((o) => o.key === k).name;
    const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
    const fin = order.map((r) => ({ name: nm(r.key), v: r.final - gm, settle: r.settle }));
    const deep = fin.filter((r) => r.v < 0.01), stuck = fin.filter((r) => r.v >= 0.01);
    let msg;
    if (!stuck.length) {
      const slow = [...fin].sort((a, b) => b.settle - a.settle)[0];
      msg = `All four reach the bottom. ${fin[0].name} gets there first: ${fin[0].settle} steps, against ${slow.settle} for ${slow.name}.`;
    } else if (!deep.length) {
      msg = `None of the four finds the deepest point: they all settle in a valley at least ${fmt(Math.min(...stuck.map((r) => r.v)))} above it. ${fin[0].name} ranks first.`;
    } else {
      msg = `${list(deep.map((r) => r.name))} ${deep.length === 1 ? 'finds' : 'find'} the deepest point. ${list(stuck.map((r) => r.name))} ${stuck.length === 1 ? 'gets' : 'get'} stuck ${fmt(stuck[0].v)} or more above it.`;
    }
    const best = Math.min(...visited.map(([x, y]) => lossAt(x, y)));
    const beat = fin.filter((r) => best < r.v - 0.0005).map((r) => r.name);
    $('ds-verdict').textContent = `${msg} ${beat.length ? `With your eyes and 10 steps you beat ${list(beat)}.` : 'Switch landscape and the ranking changes.'}`;
    $('ds-tally').textContent = 'wins this visit · ' + OPTIMIZERS.map((o) => `${o.name} ${tally[o.key]}`).join(' · ');
    $('ds-again').hidden = false;
  }

  // ---------------- camera + loop ----------------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  let visible = false, raf = 0, last = 0, mx = 0, my = 0, smx = 0, smy = 0;
  window.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (phase === 'reveal') {
      revealT = Math.min(1, revealT + dt / (reduced ? 0.01 : 1.4));
      uniforms.uReveal.value = revealT * revealT * (3 - 2 * revealT);
      if (revealT >= 1) { phase = 'race'; racers.forEach((r) => { r.ball.visible = true; r.trail.visible = true; }); }
    }
    if (phase === 'race') {
      let running = false;
      racers.forEach((r) => {
        const n = r.res.path.length;
        r.shown = Math.min(n, r.shown + (reduced ? n : 3));
        for (let i = 0; i < r.shown; i++) { const p = W(...r.res.path[i], 0.04); r.tp.set([p.x, p.y, p.z], i * 3); }
        r.tg.setDrawRange(0, r.shown); r.tg.attributes.position.needsUpdate = true;
        const q = W(...r.res.path[r.shown - 1], 0.09); r.ball.position.copy(q);
        const done = r.shown >= n;
        $(`ds-${r.o.key}`).textContent = done ? `${fmt(r.res.final - gm)} · ${r.res.settle} steps` : `${fmt(lossAt(...r.res.path[r.shown - 1]))} · step ${r.shown - 1}`;
        if (!done) running = true;
      });
      if (!running) finish();
    }
    smx += (mx - smx) * 0.05; smy += (my - smy) * 0.05;
    const a = 0.62 + smx * 0.25 + (phase === 'done' && !reduced ? Math.sin(now / 4000) * 0.2 : 0);
    camera.position.set(Math.sin(a) * 10.6, 9.4 - smy * 1.2, Math.cos(a) * 10.6);
    camera.lookAt(0, 0.1, 0.35);
    renderer.render(scene, camera);
    if (visible) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }, { rootMargin: '120px' }).observe(section);

  // ---------------- controls ----------------
  $('ds-reveal').addEventListener('click', reveal);
  $('ds-again').addEventListener('click', () => { newRound(); kick(); });
  document.querySelectorAll('[data-ds-land]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-ds-land]').forEach((x) => x.classList.toggle('on', x === b));
    setLandscape(b.dataset.v); kick();
  }));
  setLandscape('valleys');
}
