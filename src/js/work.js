// ------------------------------------------------------------------
// Work: a giant editorial list. Hovering a row turns it red and a
// preview follows the cursor; clicking opens problem / approach /
// result / stack. Each project has a small generative cover that hints
// at what it does (set `art` in projects.json, or upload screenshots
// in the admin page — the first image replaces the cover).
// ------------------------------------------------------------------
import { fitDisplay } from './name.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = '225,6,0';
const ARTS = ['curves', 'hourglass', 'chunks', 'grid', 'clusters', 'wave', 'calendar'];
const CAT = { ml: 'ml / ai', fullstack: 'full-stack', other: 'product' };

export function drawArt(ctx, kind, t, W, H) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(238,235,228,.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += W / 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += H / 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  if (kind === 'curves') { // recovery curves settling after each loop
    for (let k = 0; k < 7; k++) {
      ctx.strokeStyle = `rgba(${k === 3 ? '255,255,255' : R},${0.35 + k * 0.08})`;
      ctx.lineWidth = k === 3 ? 2.5 : 1.5;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) { const u = x / W; const y = H * (0.18 + (0.12 * k) / 6) + H * 0.55 * (1 - Math.exp(-u * (2.2 + k * 0.5 + 0.3 * Math.sin(t + k)))); if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
    }
  } else if (kind === 'hourglass') { // autoencoder: wide → bottleneck → wide
    const cols = [10, 7, 4, 2, 4, 7, 10];
    cols.forEach((n, ci) => {
      const x = W * (0.1 + (0.8 * ci) / 6);
      for (let j = 0; j < n; j++) {
        const y = H / 2 + (j - (n - 1) / 2) * H * 0.075;
        if (ci < 6) { const n2 = cols[ci + 1]; for (let k = 0; k < n2; k++) { const y2 = H / 2 + (k - (n2 - 1) / 2) * H * 0.075; ctx.strokeStyle = `rgba(${R},.1)`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(W * (0.1 + (0.8 * (ci + 1)) / 6), y2); ctx.stroke(); } }
        const a = 0.4 + 0.6 * Math.max(0, Math.sin(t * 2.2 - ci * 0.7 + j));
        ctx.fillStyle = ci === 3 ? `rgba(255,255,255,${a})` : `rgba(${R},${a})`;
        ctx.beginPath(); ctx.arc(x, y, ci === 3 ? 7 : 5, 0, 7); ctx.fill();
      }
    });
  } else if (kind === 'chunks') { // documents in chunks, a query picks a few
    const pick = [3, 9, 14].map((v) => (v + Math.floor(t * 0.6)) % 20);
    for (let i = 0; i < 20; i++) {
      const cx = W * (0.08 + 0.18 * (i % 5)), cy = H * (0.1 + 0.2 * Math.floor(i / 5));
      const on = pick.includes(i);
      if (on) { ctx.strokeStyle = `rgba(${R},.6)`; ctx.beginPath(); ctx.moveTo(W * 0.5, H); ctx.lineTo(cx + W * 0.07, cy + H * 0.14); ctx.stroke(); }
      ctx.fillStyle = on ? `rgba(${R},.9)` : 'rgba(238,235,228,.08)';
      ctx.fillRect(cx, cy, W * 0.14, H * 0.14);
      ctx.fillStyle = on ? 'rgba(255,255,255,.85)' : 'rgba(238,235,228,.2)';
      for (let l = 0; l < 3; l++) ctx.fillRect(cx + 6, cy + 8 + l * 9, W * 0.14 * (0.45 + (0.4 * ((i * 7 + l * 3) % 5)) / 5), 3);
    }
  } else if (kind === 'grid') { // operations dashboard, live status cells
    for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) {
      const v = Math.sin(i * 1.7 + j * 2.3 + Math.floor(t * 2) * 0.9);
      ctx.fillStyle = v > 0.75 ? `rgba(${R},.9)` : v > 0.2 ? 'rgba(238,235,228,.22)' : 'rgba(238,235,228,.07)';
      ctx.fillRect(W * (0.05 + 0.075 * i), H * (0.1 + 0.115 * j), W * 0.06, H * 0.09);
    }
  } else if (kind === 'clusters') { // patient groups around their centroids
    [[0.3, 0.4], [0.68, 0.32], [0.55, 0.72]].forEach(([cx, cy], k) => {
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4 + t * (0.2 + k * 0.1), r = 0.03 + (0.09 * ((i * 37) % 11)) / 11;
        ctx.fillStyle = k === 0 ? `rgba(${R},.85)` : k === 1 ? 'rgba(238,235,228,.75)' : 'rgba(63,208,255,.7)';
        ctx.beginPath(); ctx.arc(W * (cx + r * Math.cos(a)), H * (cy + r * 1.4 * Math.sin(a)), 3.5, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(W * cx, H * cy, 8, 0, 7); ctx.stroke();
    });
  } else if (kind === 'wave') { // audio bars
    const n = 48;
    for (let i = 0; i < n; i++) {
      const v = Math.abs(Math.sin(i * 0.45 + t * 3) * Math.cos(i * 0.13 - t)) * 0.8 + 0.05;
      const h = H * 0.8 * v;
      ctx.fillStyle = v > 0.6 ? `rgba(${R},.95)` : 'rgba(238,235,228,.35)';
      ctx.fillRect(W * (0.04 + (0.92 * i) / n), H / 2 - h / 2, ((W * 0.92) / n) * 0.6, h);
    }
  } else { // 'calendar': a streak filling in
    const filled = Math.floor((t * 6) % 120);
    for (let i = 0; i < 112; i++) {
      const c = i % 16, r = Math.floor(i / 16);
      ctx.fillStyle = i < filled ? (i % 9 === 4 ? 'rgba(238,235,228,.2)' : `rgba(${R},${0.45 + (0.5 * ((i * 13) % 7)) / 7})`) : 'rgba(238,235,228,.06)';
      ctx.fillRect(W * (0.05 + 0.056 * c), H * (0.12 + 0.11 * r), W * 0.046, H * 0.085);
    }
  }
}

export function initWork(projects, site) {
  const base = import.meta.env.BASE_URL;
  const rows = document.getElementById('rows');
  const peek = document.getElementById('peek');
  const peekC = document.getElementById('peek-c');
  const peekImg = document.getElementById('peek-img');
  const peekCtx = peekC.getContext('2d');
  const profile = (site.socials.find((s) => s.short === 'gh') || {}).url;
  let peekKind = null;
  const live = [];
  document.getElementById('work-n').textContent = `${projects.length} builds · click to open`;

  projects.forEach((p, i) => {
    const kind = ARTS.includes(p.art) ? p.art : ARTS[i % ARTS.length];
    const cover = p.images && p.images[0] ? base + p.images[0] : null;
    const li = document.createElement('li');
    li.className = 'row';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'row-btn';
    b.dataset.hover = '';
    b.setAttribute('aria-expanded', 'false');
    const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
    b.append(span('row-idx', String(i + 1).padStart(2, '0')), span('row-title', p.short || p.title), span('row-meta', `${p.year} · ${CAT[p.category] || p.category}`), span('row-plus', '+'));
    const body = document.createElement('div');
    body.className = 'row-body';
    const inner = document.createElement('div');
    const grid = document.createElement('div');
    grid.className = 'row-in';
    [['problem', p.problem], ['approach', p.approach], ['result', p.results]].forEach(([h, t]) => {
      const d = document.createElement('div');
      const hh = document.createElement('h4'); hh.textContent = h;
      const pp = document.createElement('p'); pp.textContent = t || '';
      d.append(hh, pp);
      grid.append(d);
    });
    const vis = document.createElement('div');
    let canvas = null;
    if (cover) { const img = document.createElement('img'); img.src = cover; img.alt = `${p.title} screenshot`; img.loading = 'lazy'; vis.append(img); }
    else { canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 375; canvas.setAttribute('aria-hidden', 'true'); vis.append(canvas); }
    const chips = document.createElement('div');
    chips.className = 'chips';
    (p.tech || []).forEach((t) => { const s = document.createElement('span'); s.textContent = t; chips.append(s); });
    vis.append(chips);
    const links = document.createElement('div');
    links.className = 'row-links';
    const link = (href, label) => { const a = document.createElement('a'); a.className = 'btn small'; a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.dataset.hover = ''; const s = document.createElement('span'); s.textContent = label; a.append(s); links.append(a); };
    if (p.live) link(p.live, 'Live ↗');
    if (p.github && p.github !== profile) link(p.github, 'Code ↗'); // a link to the bare profile is not a project link
    if (links.childElementCount) vis.append(links);
    grid.append(vis);
    inner.append(grid);
    body.append(inner);
    li.append(b, body);
    rows.append(li);
    if (canvas) live.push({ canvas, kind, li });

    b.addEventListener('click', () => {
      peek.classList.remove('on'); peekKind = null; document.body.classList.remove('peeking');
      const open = !li.classList.contains('open');
      li.classList.toggle('open', open);
      b.setAttribute('aria-expanded', String(open));
    });
    b.addEventListener('pointerenter', () => {
      if (li.classList.contains('open')) return;
      peekImg.hidden = !cover; peekC.hidden = !!cover;
      if (cover) peekImg.src = cover;
      peekKind = cover ? 'image' : kind;
      document.getElementById('peek-p').textContent = p.tagline;
      peek.classList.add('on');
      document.body.classList.add('peeking'); // the preview card is the cursor while it is shown
    });
    b.addEventListener('pointerleave', () => { peek.classList.remove('on'); peekKind = null; document.body.classList.remove('peeking'); });
  });
  fitDisplay();

  let px = 0, py = 0, ppx = 0, ppy = 0;
  window.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; }, { passive: true });
  (function loop(now) {
    const t = now / 1000;
    if (peekKind) {
      ppx = lerp(ppx, px, 0.16); ppy = lerp(ppy, py, 0.16);
      peek.style.left = Math.min(ppx + 28, innerWidth - 340) + 'px';
      peek.style.top = clamp(ppy - 100, 80, innerHeight - 260) + 'px';
      if (peekKind !== 'image') drawArt(peekCtx, peekKind, t, peekC.width, peekC.height);
    }
    live.forEach(({ canvas, kind, li }) => { if (li.classList.contains('open')) drawArt(canvas.getContext('2d'), kind, t, canvas.width, canvas.height); });
    requestAnimationFrame(loop);
  })(0);
}
