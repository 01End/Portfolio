// ------------------------------------------------------------------
// A small generative cover per project that hints at what it does. Set
// `art` in projects.json; an uploaded screenshot replaces it.
// ------------------------------------------------------------------
const R = '255,90,31';
export const ARTS = ['curves', 'hourglass', 'chunks', 'grid', 'clusters', 'wave', 'calendar', 'chat', 'fusion', 'photo', 'fields', 'boxes', 'stream', 'fit'];
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };

export function drawArt(ctx, kind, t, W, H) {
  ctx.fillStyle = '#0b1230';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(234,243,255,.06)';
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
      ctx.fillStyle = on ? `rgba(${R},.9)` : 'rgba(234,243,255,.08)';
      ctx.fillRect(cx, cy, W * 0.14, H * 0.14);
      ctx.fillStyle = on ? 'rgba(255,255,255,.85)' : 'rgba(234,243,255,.2)';
      for (let l = 0; l < 3; l++) ctx.fillRect(cx + 6, cy + 8 + l * 9, W * 0.14 * (0.45 + (0.4 * ((i * 7 + l * 3) % 5)) / 5), 3);
    }
  } else if (kind === 'grid') { // operations dashboard, live status cells
    for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) {
      const v = Math.sin(i * 1.7 + j * 2.3 + Math.floor(t * 2) * 0.9);
      ctx.fillStyle = v > 0.75 ? `rgba(${R},.9)` : v > 0.2 ? 'rgba(234,243,255,.22)' : 'rgba(234,243,255,.07)';
      ctx.fillRect(W * (0.05 + 0.075 * i), H * (0.1 + 0.115 * j), W * 0.06, H * 0.09);
    }
  } else if (kind === 'clusters') { // patient groups around their centroids
    [[0.3, 0.4], [0.68, 0.32], [0.55, 0.72]].forEach(([cx, cy], k) => {
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4 + t * (0.2 + k * 0.1), r = 0.03 + (0.09 * ((i * 37) % 11)) / 11;
        ctx.fillStyle = k === 0 ? `rgba(${R},.85)` : k === 1 ? 'rgba(234,243,255,.75)' : 'rgba(63,208,255,.7)';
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
      ctx.fillStyle = v > 0.6 ? `rgba(${R},.95)` : 'rgba(234,243,255,.35)';
      ctx.fillRect(W * (0.04 + (0.92 * i) / n), H / 2 - h / 2, ((W * 0.92) / n) * 0.6, h);
    }
  } else if (kind === 'chat') { // assistant: the model plans the basket, code prices it
    const c = t % 7;
    rr(ctx, W * 0.42, H * 0.07, W * 0.52, H * 0.15, 12); ctx.fillStyle = `rgba(${R},.92)`; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `${Math.round(H * 0.058)}px "Google Sans Code Variable", monospace`; ctx.textBaseline = 'middle';
    ctx.fillText('a kitten, 200 QAR', W * 0.46, H * 0.145);
    const k = Math.min(1, c / 1.6);
    rr(ctx, W * 0.06, H * 0.28, W * 0.6 * Math.max(0.15, k), H * 0.14, 12); ctx.fillStyle = 'rgba(234,243,255,.12)'; ctx.fill();
    for (let l = 0; l < 2; l++) { ctx.fillStyle = 'rgba(234,243,255,.55)'; ctx.fillRect(W * 0.09, H * (0.315 + l * 0.05), W * 0.5 * k * (l ? 0.6 : 1), 4); }
    for (let i = 0; i < 4; i++) {
      const on = c > 2 + i * 0.7, y = H * (0.5 + i * 0.115);
      ctx.globalAlpha = on ? 1 : 0.18;
      rr(ctx, W * 0.06, y, W * 0.6, H * 0.085, 8); ctx.fillStyle = 'rgba(234,243,255,.07)'; ctx.fill();
      ctx.fillStyle = 'rgba(234,243,255,.6)'; ctx.fillRect(W * 0.09, y + H * 0.035, W * (0.18 + 0.08 * ((i * 5) % 3)), 4);
      rr(ctx, W * 0.7, y, W * 0.24, H * 0.085, 8); ctx.strokeStyle = `rgba(${R},.9)`; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = `rgba(${R},1)`; ctx.fillText('QAR ✓', W * 0.73, y + H * 0.045);
      ctx.globalAlpha = 1;
    }
  } else if (kind === 'fusion') { // two rankings fused by reciprocal rank
    const L = [2, 0, 5, 1, 7, 3], V = [0, 4, 2, 6, 1, 5];
    const sc = new Map();
    L.forEach((d, r) => sc.set(d, (sc.get(d) || 0) + 1 / (61 + r)));
    V.forEach((d, r) => sc.set(d, (sc.get(d) || 0) + 1 / (61 + r)));
    const F = [...sc.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]).slice(0, 6);
    const col = (d, a) => (d === 0 ? `rgba(${R},${a})` : d === 2 ? `rgba(255,255,255,${a})` : `rgba(234,243,255,${a * 0.35})`);
    const rowY = (r) => H * (0.16 + r * 0.13);
    const xs = { L: W * 0.06, F: W * 0.4, V: W * 0.74 }, bw = W * 0.2;
    const pulse = (t * 0.8) % 6;
    [[L, 'L'], [V, 'V']].forEach(([list, key]) => list.forEach((d, r) => {
      const fr = F.indexOf(d); if (fr < 0) return;
      const a = Math.abs(fr - pulse) < 0.8 ? 0.9 : 0.18;
      ctx.strokeStyle = col(d, a); ctx.lineWidth = 1.5; ctx.beginPath();
      const x0 = key === 'L' ? xs.L + bw : xs.V, x1 = key === 'L' ? xs.F : xs.F + bw;
      ctx.moveTo(x0, rowY(r) + 8); ctx.bezierCurveTo((x0 + x1) / 2, rowY(r) + 8, (x0 + x1) / 2, rowY(fr) + 8, x1, rowY(fr) + 8); ctx.stroke();
    }));
    [[L, xs.L], [F, xs.F], [V, xs.V]].forEach(([list, x]) => list.forEach((d, r) => { rr(ctx, x, rowY(r), bw, 16, 4); ctx.fillStyle = col(d, x === xs.F ? 0.95 : 0.7); ctx.fill(); }));
    ctx.fillStyle = 'rgba(234,243,255,.5)'; ctx.font = `${Math.round(H * 0.045)}px "Google Sans Code Variable", monospace`; ctx.textBaseline = 'alphabetic';
    ctx.fillText('trigram', xs.L, H * 0.1); ctx.fillText('rrf', xs.F, H * 0.1); ctx.fillText('vector', xs.V, H * 0.1);
  } else if (kind === 'photo') { // a photo finds its product; the label breaks ties
    const bag = (x, y, w, h, a) => { rr(ctx, x, y + h * 0.12, w, h * 0.88, 6); ctx.fillStyle = `rgba(234,243,255,${a})`; ctx.fill(); ctx.fillStyle = `rgba(${R},${a})`; ctx.fillRect(x + w * 0.18, y + h * 0.42, w * 0.64, h * 0.22); ctx.fillStyle = `rgba(234,243,255,${a})`; ctx.fillRect(x + w * 0.05, y, w * 0.9, h * 0.1); };
    ctx.strokeStyle = 'rgba(234,243,255,.6)'; ctx.lineWidth = 2;
    const fx = W * 0.06, fy = H * 0.18, fw = W * 0.3, fh = H * 0.64;
    [[fx, fy, 1, 1], [fx + fw, fy, -1, 1], [fx, fy + fh, 1, -1], [fx + fw, fy + fh, -1, -1]].forEach(([x, y, dx, dy]) => { ctx.beginPath(); ctx.moveTo(x, y + dy * 16); ctx.lineTo(x, y); ctx.lineTo(x + dx * 16, y); ctx.stroke(); });
    bag(fx + fw * 0.22, fy + fh * 0.12, fw * 0.56, fh * 0.76, 0.85);
    const c = t % 5;
    const best = [1, 4];
    for (let i = 0; i < 6; i++) {
      const x = W * (0.48 + (i % 3) * 0.16), y = H * (0.16 + Math.floor(i / 3) * 0.38), on = best.includes(i);
      rr(ctx, x, y, W * 0.13, H * 0.3, 8); ctx.fillStyle = on && c > 1 ? `rgba(${R},.18)` : 'rgba(234,243,255,.05)'; ctx.fill();
      if (on && c > 1) { ctx.strokeStyle = `rgba(${R},.9)`; ctx.lineWidth = 1.5; ctx.stroke(); }
      bag(x + W * 0.03, y + H * 0.04, W * (0.05 + (i % 2) * 0.02), H * (0.16 + ((i * 3) % 4) * 0.02), on ? 0.7 : 0.25);
    }
    if (c > 2.6) { const sy = fy + fh * (0.42 + 0.22 * ((c - 2.6) / 2.4)); ctx.fillStyle = 'rgba(63,208,255,.85)'; ctx.fillRect(fx + fw * 0.15, sy, fw * 0.7, 2); }
  } else if (kind === 'fields') { // a booklet read into a validated record
    const px = W * 0.06, py = H * 0.1, pw = W * 0.36, ph = H * 0.8;
    rr(ctx, px, py, pw, ph, 8); ctx.fillStyle = 'rgba(234,243,255,.1)'; ctx.fill();
    for (let l = 0; l < 9; l++) { ctx.fillStyle = 'rgba(234,243,255,.35)'; ctx.fillRect(px + 14, py + 22 + l * ph * 0.095, pw * (0.35 + 0.45 * ((l * 7) % 5) / 5), 4); }
    ctx.strokeStyle = `rgba(${R},.7)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px + pw * 0.75, py + ph * 0.78, 18, 0, 7); ctx.stroke();
    const c = (t * 0.6) % 1.3, sy = py + ph * Math.min(1, c);
    ctx.fillStyle = 'rgba(63,208,255,.8)'; ctx.fillRect(px, sy, pw, 2);
    for (let f = 0; f < 5; f++) {
      const y = H * (0.16 + f * 0.15), done = c > (f + 1) * 0.2;
      ctx.fillStyle = 'rgba(234,243,255,.3)'; ctx.fillRect(W * 0.5, y, W * 0.1, 5);
      rr(ctx, W * 0.63, y - 9, W * 0.3, 24, 5); ctx.fillStyle = done ? `rgba(${R},.85)` : 'rgba(234,243,255,.07)'; ctx.fill();
      if (done) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W * 0.895, y + 2); ctx.lineTo(W * 0.905, y + 9); ctx.lineTo(W * 0.922, y - 5); ctx.stroke(); }
    }
  } else if (kind === 'boxes') { // fire found, mapped to a floor, alarm after N of M frames
    const bx = W * 0.08, by = H * 0.08, bw = W * 0.5, bh = H * 0.84, floors = 4, fh = bh / floors, hot = 2;
    ctx.strokeStyle = 'rgba(234,243,255,.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(bx, by, bw, bh);
    for (let f = 1; f < floors; f++) { ctx.beginPath(); ctx.moveTo(bx, by + f * fh); ctx.lineTo(bx + bw, by + f * fh); ctx.stroke(); }
    const n = Math.floor(t * 2) % 8, alarm = n >= 5;
    ctx.fillStyle = alarm ? `rgba(${R},.22)` : 'rgba(255,90,31,.08)'; ctx.fillRect(bx, by + hot * fh, bw, fh);
    const cx = bx + bw * 0.62, cy = by + hot * fh + fh * 0.62;
    for (let i = 0; i < 7; i++) { const r = fh * (0.12 + 0.05 * Math.sin(t * 9 + i * 1.7)); ctx.fillStyle = i % 2 ? 'rgba(255,150,40,.55)' : `rgba(${R},.6)`; ctx.beginPath(); ctx.arc(cx + Math.sin(i * 2.1) * fh * 0.12, cy - i * fh * 0.06, Math.max(2, r), 0, 7); ctx.fill(); }
    const qx = cx - fh * 0.36, qy = cy - fh * 0.62, qw = fh * 0.72, qh = fh * 0.78;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(qx, qy, qw, qh);
    ctx.font = `${Math.round(H * 0.045)}px "Google Sans Code Variable", monospace`; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff'; ctx.fillText('fire 0.8', qx, qy - 6);
    ctx.fillStyle = alarm ? `rgba(${R},1)` : 'rgba(234,243,255,.55)'; ctx.fillText(alarm ? 'ALARM · FLOOR 2' : 'confirming…', W * 0.64, H * 0.2);
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i < Math.min(n, 6) ? `rgba(${R},.9)` : 'rgba(234,243,255,.12)'; ctx.fillRect(W * 0.64 + i * W * 0.05, H * 0.27, W * 0.035, H * 0.05); }
    ctx.fillStyle = 'rgba(234,243,255,.4)'; ctx.fillText('frames', W * 0.64, H * 0.4);
  } else if (kind === 'stream') { // alarms flow in, a model sorts them, rules catch the unsure
    const gate = W * 0.42, lanes = [H * 0.24, H * 0.5, H * 0.76], cols = [`rgba(${R},.95)`, 'rgba(240,180,76,.95)', 'rgba(234,243,255,.4)'];
    ctx.strokeStyle = 'rgba(234,243,255,.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W * 0.04, H * 0.5); ctx.lineTo(gate, H * 0.5); ctx.stroke();
    lanes.forEach((y, i) => { ctx.beginPath(); ctx.moveTo(gate, H * 0.5); ctx.bezierCurveTo(gate + W * 0.1, H * 0.5, gate + W * 0.1, y, gate + W * 0.2, y); ctx.lineTo(W * 0.96, y); ctx.strokeStyle = cols[i].replace(/[\d.]+\)$/, '.3)'); ctx.stroke(); });
    rr(ctx, gate - 14, H * 0.38, 28, H * 0.24, 6); ctx.fillStyle = 'rgba(234,243,255,.15)'; ctx.fill();
    for (let k = 0; k < 16; k++) {
      const u = ((t * 0.18 + k / 16) % 1), lane = (k * 7) % 10 < 2 ? 0 : (k * 7) % 10 < 4 ? 1 : 2;
      let x, y;
      if (u < 0.42) { x = W * 0.04 + (u / 0.42) * (gate - W * 0.04); y = H * 0.5; }
      else { const v = (u - 0.42) / 0.58; x = gate + v * (W * 0.96 - gate); y = H * 0.5 + (lanes[lane] - H * 0.5) * Math.min(1, v * 3.4); }
      ctx.fillStyle = u < 0.42 ? 'rgba(234,243,255,.8)' : cols[lane];
      ctx.beginPath(); ctx.arc(x, y, lane === 0 && u >= 0.42 ? 6 : 4.5, 0, 7); ctx.fill();
    }
    ctx.font = `${Math.round(H * 0.042)}px "Google Sans Code Variable", monospace`; ctx.textBaseline = 'alphabetic';
    ['real', 'suspicious', 'false'].forEach((w, i) => { ctx.fillStyle = cols[i]; ctx.fillText(w, Math.min(W * 0.8, W - ctx.measureText(w).width - 14), lanes[i] - 10); });
  } else if (kind === 'fit') { // battery readings with outliers: least squares vs Theil-Sen
    const pts = [];
    for (let i = 0; i < 34; i++) { const x = i / 33; const out = i % 9 === 4; pts.push([x, 0.9 - 0.62 * x + (out ? 0.42 : 0.05 * Math.sin(i * 12.9898))]); }
    const ls = (() => { const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n; let num = 0, den = 0; pts.forEach(([x, y]) => { num += (x - mx) * (y - my); den += (x - mx) ** 2; }); const m = num / den; return [m, my - m * mx]; })();
    const slopes = []; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) slopes.push((pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0]));
    slopes.sort((a, b) => a - b); const tsM = slopes[slopes.length >> 1];
    const ints = pts.map(([x, y]) => y - tsM * x).sort((a, b) => a - b); const tsB = ints[ints.length >> 1];
    const X = (x) => W * (0.08 + 0.84 * x), Y = (y) => H * (0.92 - 0.82 * y);
    const reveal = Math.min(1, ((t * 0.5) % 2.2));
    pts.forEach(([x, y], i) => { ctx.fillStyle = i % 9 === 4 ? 'rgba(240,180,76,.9)' : 'rgba(234,243,255,.7)'; ctx.beginPath(); ctx.arc(X(x), Y(y), 3.5, 0, 7); ctx.fill(); });
    ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(234,243,255,.45)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(X(0), Y(ls[1])); ctx.lineTo(X(reveal), Y(ls[1] + ls[0] * reveal)); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(${R},1)`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(X(0), Y(tsB)); ctx.lineTo(X(reveal), Y(tsB + tsM * reveal)); ctx.stroke();
    ctx.font = `${Math.round(H * 0.045)}px "Google Sans Code Variable", monospace`; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = `rgba(${R},1)`; ctx.fillText('theil-sen', W * 0.62, H * 0.14); ctx.fillStyle = 'rgba(234,243,255,.55)'; ctx.fillText('least squares', W * 0.62, H * 0.22);
  } else { // 'calendar': a streak filling in
    const filled = Math.floor((t * 6) % 120);
    for (let i = 0; i < 112; i++) {
      const c = i % 16, r = Math.floor(i / 16);
      ctx.fillStyle = i < filled ? (i % 9 === 4 ? 'rgba(234,243,255,.2)' : `rgba(${R},${0.45 + (0.5 * ((i * 13) % 7)) / 7})`) : 'rgba(234,243,255,.06)';
      ctx.fillRect(W * (0.05 + 0.056 * c), H * (0.12 + 0.11 * r), W * 0.046, H * 0.085);
    }
  }
}
