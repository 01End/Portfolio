// ------------------------------------------------------------------
// "Look around. Raise your hand." — the computer vision section.
// The room: an off-axis projection of a box behind the screen, with my
// projects floating at different depths. The eye is your head when the
// camera is on, the mouse when it isn't, so the effect works for anyone.
// The picture-in-picture shows what the models see; the panel shows the
// numbers: head position, distance, the classifier's live scores.
// ------------------------------------------------------------------
import { cam } from './camera.js';

const $ = (id) => document.getElementById(id);
const CLASSES = ['Open_Palm', 'Closed_Fist', 'Pointing_Up', 'Thumb_Up', 'Thumb_Down', 'Victory', 'ILoveYou', 'None'];
const ICON = { Open_Palm: '✋', Closed_Fist: '✊', Pointing_Up: '☝️', Thumb_Up: '👍', Thumb_Down: '👎', Victory: '✌️', ILoveYou: '🤟', None: '·' };
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

export function initSee({ projects, reduced }) {
  const section = $('see'), room = $('see-room'), pip = $('see-pip');
  const rctx = room.getContext('2d'), pctx = pip.getContext('2d');
  let visible = false, raf = 0, W = 0, H = 0, dpr = 1;
  let mx = 0, my = 0, emx = 0, emy = 0, ez = 1;

  // ---- floating targets: my projects on a loose grid, each at its own depth ----
  // columns × rows spread them across the room; alternating depths keep
  // neighbours apart, a little seeded jitter keeps it from looking ruled
  let s = 11; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cols = 3, rows = Math.ceil(projects.length / cols);
  const targets = projects.map((p, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    return {
      label: (p.short || p.title).toUpperCase(),
      fx: ((c + 0.5) / cols - 0.5) * 0.84 + (rnd() - 0.5) * 0.04,
      fy: ((r + 0.5) / rows - 0.5) * 0.72 + (rnd() - 0.5) * 0.04,
      fz: 0.15 + (((i * 5) % projects.length) / projects.length) * 0.7,
    };
  });

  // ---- gesture bars ----
  const bars = Object.fromEntries(CLASSES.filter((c) => c !== 'None').map((c) => {
    const row = document.createElement('div'); row.className = 'see-bar';
    const n = document.createElement('span'); n.textContent = `${ICON[c]} ${c.replace('_', ' ').toLowerCase()}`;
    const t = document.createElement('i'); const f = document.createElement('b'); t.append(f);
    const v = document.createElement('em'); v.textContent = '–';
    row.append(n, t, v); $('see-bars').append(row);
    return [c, { row, f, v }];
  }));

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = room.clientWidth; H = room.clientHeight;
    room.width = Math.round(W * dpr); room.height = Math.round(H * dpr);
    pip.width = Math.round(pip.clientWidth * dpr); pip.height = Math.round(pip.clientHeight * dpr);
  }
  new ResizeObserver(resize).observe(room);
  resize();
  room.addEventListener('pointermove', (e) => { const r = room.getBoundingClientRect(); mx = ((e.clientX - r.left) / r.width) * 2 - 1; my = -(((e.clientY - r.top) / r.height) * 2 - 1); });
  room.addEventListener('pointerleave', () => { mx = 0; my = 0; });

  // ---- the room: off-axis projection onto the screen plane (z = 0) ----
  function drawRoom(t) {
    const g = rctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const head = cam.state === 'on' ? cam.head : null;
    const tx = head ? head.x : mx, ty = head ? head.y : my;
    const tz = head ? Math.max(0.6, Math.min(1.7, head.zCm / 55)) : 1;
    const k = head ? 0.35 : 0.08; // the head arrives already smoothed
    emx += (tx - emx) * k; emy += (ty - emy) * k; ez += (tz - ez) * 0.15;
    const ex = emx * W * 0.55, ey = -emy * H * 0.55, eZ = W * 0.95 * ez; // the eye, in screen pixels
    const D = W * 1.1; // depth of the room
    const P = (X, Y, Z) => { const q = eZ / (eZ - Z); return [W / 2 + ex + (X - ex) * q, H / 2 + ey + (Y - ey) * q, q]; };
    const hw = W / 2, hh = H / 2;
    // depth rings: rectangles at fixed depths, fainter as they recede
    for (let i = 1; i <= 10; i++) {
      const Z = -D * (i / 10) ** 1.15;
      const a = P(-hw, -hh, Z), b = P(hw, hh, Z);
      g.strokeStyle = `rgba(225,6,0,${0.42 - i * 0.03})`; g.lineWidth = 1;
      g.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    }
    // lines running into the room along the four walls
    g.strokeStyle = 'rgba(238,235,228,.09)';
    for (let i = 0; i <= 12; i++) {
      const X = -hw + (W * i) / 12, Y = -hh + (H * i) / 12;
      for (const [x0, y0] of [[X, hh], [X, -hh], [-hw, Y], [hw, Y]]) { const a = P(x0, y0, 0), b = P(x0, y0, -D); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    }
    // the back wall grid
    g.strokeStyle = 'rgba(238,235,228,.06)';
    for (let i = 0; i <= 12; i++) {
      const a = P(-hw + (W * i) / 12, -hh, -D), b = P(-hw + (W * i) / 12, hh, -D); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      const c = P(-hw, -hh + (H * i) / 12, -D), d = P(hw, -hh + (H * i) / 12, -D); g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.stroke();
    }
    // floating projects, far to near, each with a stem down to the floor
    const order = [...targets].sort((a, b) => b.fz - a.fz);
    for (const o of order) {
      const X = o.fx * W, Y = o.fy * H + Math.sin(t * 0.8 + o.fz * 9) * (reduced ? 0 : 6), Z = -D * o.fz;
      const [x, y, q] = P(X, Y, Z), [fx, fy] = P(X, hh, Z);
      g.strokeStyle = 'rgba(238,235,228,.18)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(x, y); g.lineTo(fx, fy); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(225,6,0,.35)'; g.beginPath(); g.ellipse(fx, fy, 10 * q, 3 * q, 0, 0, 7); g.fill();
      const fs = Math.max(8, Math.min(24, W / 40) * q);
      g.font = `400 ${fs}px "Archivo Black", "Arial Black", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillStyle = `rgba(238,235,228,${0.35 + 0.65 * Math.min(1, q)})`;
      g.fillText(o.label, x, y - 8 * q);
      g.fillStyle = '#ff3b2f'; g.shadowColor = '#ff3b2f'; g.shadowBlur = 12 * q;
      g.beginPath(); g.arc(x, y, 5 * q, 0, 7); g.fill(); g.shadowBlur = 0;
    }
  }

  // ---- what the models see ----
  function drawPip(f) {
    const g = pctx, w = pip.width, h = pip.height, v = cam.video;
    g.clearRect(0, 0, w, h);
    if (cam.state !== 'on' || !v || !f) return;
    g.save(); g.translate(w, 0); g.scale(-1, 1); // a mirror
    g.filter = 'grayscale(0.6) brightness(0.7)';
    g.drawImage(v, 0, 0, w, h);
    g.restore(); g.filter = 'none';
    const X = (nx) => (1 - nx) * w, Y = (ny) => ny * h;
    if (f.faceNorm) {
      const b = f.faceNorm;
      g.strokeStyle = '#3fd0ff'; g.lineWidth = 2 * dpr;
      g.strokeRect(X(b.x + b.w), Y(b.y), b.w * w, b.h * h);
      (f.face.kp || []).forEach((p) => { g.fillStyle = '#3fd0ff'; g.beginPath(); g.arc(X(p.x), Y(p.y), 2.5 * dpr, 0, 7); g.fill(); });
      if (f.headRaw) { g.font = `${11 * dpr}px "JetBrains Mono Variable", monospace`; g.fillStyle = '#3fd0ff'; g.fillText(`~${Math.round(f.headRaw.zCm)} cm`, X(b.x + b.w), Y(b.y) - 6 * dpr); }
    }
    for (const hd of f.hands) {
      g.strokeStyle = hd.raised ? '#ff3b2f' : 'rgba(238,235,228,.9)'; g.lineWidth = 2 * dpr;
      g.beginPath(); BONES.forEach(([a, b]) => { g.moveTo(X(hd.lm[a].x), Y(hd.lm[a].y)); g.lineTo(X(hd.lm[b].x), Y(hd.lm[b].y)); }); g.stroke();
      hd.lm.forEach((p) => { g.fillStyle = hd.raised ? '#ff3b2f' : '#fff'; g.beginPath(); g.arc(X(p.x), Y(p.y), 2.2 * dpr, 0, 7); g.fill(); });
      g.font = `${12 * dpr}px "JetBrains Mono Variable", monospace`; g.fillStyle = hd.raised ? '#ff3b2f' : '#fff';
      g.fillText(hd.raised ? '🙋 raised' : `${ICON[hd.top.name] || ''} ${Math.round(hd.top.score * 100)}%`, X(hd.lm[0].x) - 20 * dpr, Y(hd.lm[0].y) + 18 * dpr);
    }
  }

  function readouts(f) {
    const on = cam.state === 'on';
    $('see-head').textContent = on && f?.headRaw ? `${f.headRaw.xCm >= 0 ? '+' : ''}${f.headRaw.xCm.toFixed(0)} · ${f.headRaw.yCm >= 0 ? '+' : ''}${f.headRaw.yCm.toFixed(0)} cm` : '–';
    $('see-dist').textContent = on && cam.head ? `~${Math.round(cam.head.zCm)} cm` : '–';
    $('see-hands').textContent = on ? (f?.hands.length ? `${f.hands.length}${f.hands.some((h) => h.raised) ? ' · raised' : ''}` : '0') : '–';
    $('see-perf').textContent = on && f ? `${Math.round(f.fps || 0)} fps · face ${(f.ms.face || 0).toFixed(1)} ms · hands ${f.ms.hands ? f.ms.hands.toFixed(1) + ' ms' : 'loading'}` : 'camera off';
    const hd = f?.hands?.[0];
    for (const c of Object.keys(bars)) {
      const sc = hd ? (hd.gestures.find((g) => g.name === c)?.score || 0) : 0;
      bars[c].f.style.width = `${sc * 100}%`;
      bars[c].v.textContent = hd ? `${Math.round(sc * 100)}%` : '–';
      bars[c].row.classList.toggle('on', !!hd && hd.top.name === c && sc >= 0.6);
    }
  }

  function frame(now) {
    raf = 0;
    drawRoom(now / 1000);
    drawPip(cam.frame);
    readouts(cam.frame);
    if (visible) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (visible && !raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }, { rootMargin: '60px' }).observe(section);

  // ---- controls ----
  const btn = $('see-cam');
  const sync = () => {
    btn.querySelector('span').textContent = cam.state === 'on' ? 'Stop camera' : cam.state === 'loading' ? 'Starting…' : 'Turn on my camera';
    btn.disabled = cam.state === 'loading';
    section.classList.toggle('live', cam.state === 'on');
    $('see-src').textContent = cam.state === 'on' ? 'your camera · processed in this tab, never uploaded' : cam.state === 'loading' ? cam.message : cam.state === 'error' ? cam.message : 'camera off · the room follows your mouse';
    $('see-hint').textContent = cam.state === 'on' ? 'move your head · lean in · raise your hand' : 'move your mouse over the room · or turn on the camera';
  };
  cam.on((type) => { if (type === 'state' || type === 'hands-ready') sync(); if (type === 'hands-ready') $('see-src').textContent = 'hands ready · try 👍 or raise your hand'; });
  btn.addEventListener('click', () => (cam.state === 'on' ? cam.stop() : cam.start()));
  const sm = $('see-smooth');
  sm.addEventListener('click', () => {
    cam.smoothing = !cam.smoothing;
    sm.classList.toggle('on', cam.smoothing); sm.setAttribute('aria-pressed', String(cam.smoothing));
    sm.querySelector('span').textContent = cam.smoothing ? 'One Euro filter: on' : 'One Euro filter: off';
  });
  sync();
}
