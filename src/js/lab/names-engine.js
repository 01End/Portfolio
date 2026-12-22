// ------------------------------------------------------------------
// A character-level transformer, written by hand: 2 encoder and 2 decoder
// layers, 4 attention heads, width 96. It reads a name in English letters
// and writes it in Arabic, one letter at a time. Trained in JAX by
// scripts/train_names.py; the weights arrive as 8-bit integers. No DOM, so
// scripts/verify_names.mjs runs the same file in Node.
// ------------------------------------------------------------------
const BOS = 1, EOS = 2;

export function loadNames(meta, buf) {
  const T = {};
  let o = 0;
  for (const [name, rows, cols] of meta.tensors) { // one scale per row, then int8 values
    const scale = new Float32Array(buf.slice(o, o + rows * 4)); o += rows * 4;
    const q = new Int8Array(buf, o, rows * cols); o += Math.ceil((rows * cols) / 4) * 4;
    const w = new Float32Array(rows * cols);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) w[r * cols + c] = q[r * cols + c] * scale[r];
    T[name] = { w, rows, cols };
  }
  return { ...meta, T };
}

// x (n rows) @ M
function mul(x, n, M, bias) {
  const { w, rows, cols } = M, out = new Float32Array(n * cols);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < rows; k++) { const v = x[i * rows + k]; if (v === 0) continue; const b = k * cols, c0 = i * cols; for (let j = 0; j < cols; j++) out[c0 + j] += v * w[b + j]; }
    if (bias) for (let j = 0; j < cols; j++) out[i * cols + j] += bias.w[j];
  }
  return out;
}
function rms(x, n, g) {
  const d = g.w.length, out = new Float32Array(x.length);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < d; j++) s += x[i * d + j] ** 2; const k = 1 / Math.sqrt(s / d + 1e-6); for (let j = 0; j < d; j++) out[i * d + j] = x[i * d + j] * g.w[j] * k; }
  return out;
}
const add = (a, b) => { for (let i = 0; i < a.length; i++) a[i] += b[i]; return a; };
function relu(x) { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x; }

// attention of nq queries over nk keys; returns the output and the weights averaged over heads
function attend(net, name, q, nq, K, V, nk) {
  const { T, d: D, heads: H } = net, dh = D / H, Q = mul(q, nq, T[`${name}q`]);
  const out = new Float32Array(nq * D), avg = new Float32Array(nq * nk), s = new Float32Array(nk), z = 1 / Math.sqrt(dh);
  for (let i = 0; i < nq; i++) for (let h = 0; h < H; h++) {
    let mx = -Infinity;
    for (let k = 0; k < nk; k++) { let v = 0; for (let j = h * dh; j < (h + 1) * dh; j++) v += Q[i * D + j] * K[k * D + j]; s[k] = v * z; if (s[k] > mx) mx = s[k]; }
    let t = 0; for (let k = 0; k < nk; k++) { s[k] = Math.exp(s[k] - mx); t += s[k]; }
    for (let k = 0; k < nk; k++) { const a = s[k] / t; avg[i * nk + k] += a / H; for (let j = h * dh; j < (h + 1) * dh; j++) out[i * D + j] += a * V[k * D + j]; }
  }
  return { y: mul(out, nq, T[`${name}o`]), avg };
}

function encode(net, word) {
  const { T, d: D } = net, w = word.slice(0, net.maxIn), n = w.length, h = new Float32Array(n * D);
  for (let i = 0; i < n; i++) { const c = w.charCodeAt(i) - 96; for (let j = 0; j < D; j++) h[i * D + j] = T.ei.w[c * D + j] + T.pi.w[i * D + j]; }
  for (let l = 0; l < net.enc; l++) {
    const x = rms(h, n, T[`e${l}sg`]);
    add(h, attend(net, `e${l}s`, x, n, mul(x, n, T[`e${l}sk`]), mul(x, n, T[`e${l}sv`]), n).y);
    add(h, mul(relu(mul(rms(h, n, T[`e${l}fg`]), n, T[`e${l}f1`], T[`e${l}fb`])), n, T[`e${l}f2`]));
  }
  const m = rms(h, n, T.eg);
  return { n, cross: Array.from({ length: net.dec }, (_, l) => ({ K: mul(m, n, T[`d${l}xk`]), V: mul(m, n, T[`d${l}xv`]) })) };
}

// one decoder step with cached keys and values; returns log-probabilities and where it looked
function step(net, mem, cache, token, pos) {
  const { T, d: D } = net, y = new Float32Array(D), next = [];
  for (let j = 0; j < D; j++) y[j] = T.eo.w[token * D + j] + T.po.w[pos * D + j];
  let look = null;
  for (let l = 0; l < net.dec; l++) {
    const x = rms(y, 1, T[`d${l}sg`]), old = cache[l];
    const K = new Float32Array((pos + 1) * D), V = new Float32Array((pos + 1) * D);
    if (old) { K.set(old.K); V.set(old.V); }
    K.set(mul(x, 1, T[`d${l}sk`]), pos * D); V.set(mul(x, 1, T[`d${l}sv`]), pos * D);
    next.push({ K, V });
    add(y, attend(net, `d${l}s`, x, 1, K, V, pos + 1).y);
    const c = attend(net, `d${l}x`, rms(y, 1, T[`d${l}xg`]), 1, mem.cross[l].K, mem.cross[l].V, mem.n);
    add(y, c.y); look = c.avg;
    add(y, mul(relu(mul(rms(y, 1, T[`d${l}fg`]), 1, T[`d${l}f1`], T[`d${l}fb`])), 1, T[`d${l}f2`]));
  }
  const f = rms(y, 1, T.dg), V = T.eo.rows, lp = new Float32Array(V);
  let mx = -Infinity;
  for (let v = 0; v < V; v++) { let s = 0; for (let j = 0; j < D; j++) s += f[j] * T.eo.w[v * D + j]; lp[v] = s; if (s > mx) mx = s; }
  let t = 0; for (let v = 0; v < V; v++) t += Math.exp(lp[v] - mx);
  t = Math.log(t) + mx; for (let v = 0; v < V; v++) lp[v] -= t;
  return { lp, look, cache: next };
}

// Beam search: the most likely spelling first, then its runners-up.
// Each result: { text, p, look: [weights over the input letters, one row per Arabic letter] }
export function spell(net, word, width = 4) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '').slice(0, net.maxIn);
  if (!w) return [];
  const mem = encode(net, w);
  let beams = [{ ids: [BOS], lp: 0, cache: [], look: [] }];
  const done = [];
  for (let t = 0; t < net.maxOut - 1 && beams.length; t++) {
    const cand = [];
    for (const b of beams) {
      const r = step(net, mem, b.cache, b.ids[t], t);
      [...r.lp.keys()].sort((x, y) => r.lp[y] - r.lp[x]).slice(0, width).forEach((v) => {
        if (v === 0 || v === BOS) return;
        cand.push({ ids: [...b.ids, v], lp: b.lp + r.lp[v], cache: r.cache, look: v === EOS ? b.look : [...b.look, r.look], end: v === EOS });
      });
    }
    cand.sort((x, y) => y.lp - x.lp);
    beams = [];
    for (const c of cand.slice(0, width)) (c.end ? done : beams).push(c);
    if (width === 1 && done.length) break;
  }
  return (done.length ? done : beams).sort((x, y) => y.lp - x.lp).map((b) => ({ text: b.ids.filter((i) => i > 2).map((i) => net.chars[i - 3]).join(''), p: Math.exp(b.lp), look: b.look })).filter((b) => b.text);
}
