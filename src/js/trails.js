// ------------------------------------------------------------------
// The way across the dunes. For a place somebody wants to reach, how far is it
// from everywhere else, if steep ground counts as a long way round? (Dijkstra's
// algorithm on a coarse grid.) A robot then only has to head where the number
// falls fastest, and it finds the passes between the dunes by itself.
// ------------------------------------------------------------------
// what a metre costs at a given slope, in metres of flat ground. High on purpose: like people they
// take a dune at an angle, along its side, and never straight up.
export const toll = (grade) => 1 + (grade > 0 ? 55 : 28) * grade ** 2 + 110 * grade ** 4;

export function createTrails(land, size, step = 0.8) {
  const n = Math.round(size / step), N = n * n, h = new Float32Array(N), to = (i) => (i + 0.5) * step - size / 2, clamp = (v) => Math.max(0, Math.min(n - 1.001, v));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = land(to(i), to(j));
  const moves = []; // neighbours, and the knight's moves for smoother headings
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (Math.abs(a) + Math.abs(b) === 3 || Math.max(Math.abs(a), Math.abs(b)) === 1) moves.push([a, b, Math.hypot(a, b) * step]);

  // the ground people can see, from a list of points on it. The rest costs three times as much, and so does
  // ground that is awkward to be on for some other reason (room: 0 is fine), so they stay in the picture.
  let extra = new Float32Array(N).fill(1);
  function show(points, room = () => 0) {
    extra = new Float32Array(N).fill(3); const r = Math.ceil(1.2 / step);
    for (const [x, z] of points) { const i = Math.round((x + size / 2) / step - 0.5), j = Math.round((z + size / 2) / step - 0.5); for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (i + a >= 0 && j + b >= 0 && i + a < n && j + b < n) extra[(j + b) * n + i + a] = 1; }
    for (let k = 0; k < N; k++) extra[k] *= 1 + Math.min(12, 2 * room(to(k % n), to((k / n) | 0)));
  }

  function field([x, z]) {
    const d = new Float32Array(N).fill(1e6), heap = []; // a binary heap of [cost, node]
    const push = (c, k) => { let i = heap.push([c, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= c) break; heap[i] = heap[p]; i = p; } heap[i] = [c, k]; };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    const s = Math.round(clamp((z + size / 2) / step - 0.5)) * n + Math.round(clamp((x + size / 2) / step - 0.5)); d[s] = 0; push(0, s);
    while (heap.length) {
      const [c, k] = pop(); if (c > d[k]) continue; const i = k % n, j = (k / n) | 0;
      for (const [a, b, l] of moves) { const I = i + a, J = j + b; if (I < 1 || J < 1 || I >= n - 1 || J >= n - 1) continue; const q = J * n + I, v = c + l * extra[q] * toll((h[k] - h[q]) / l); /* it goes from q to k */ if (v < d[q]) { d[q] = v; push(v, q); } }
    }
    return d;
  }
  // the distance at any point, between the grid's
  function at(d, x, z) {
    const X = clamp((x + size / 2) / step - 0.5), Z = clamp((z + size / 2) / step - 0.5), i = X | 0, j = Z | 0, a = X - i, b = Z - j, k = j * n + i;
    return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + n] * (1 - a) + d[k + n + 1] * a) * b;
  }
  return { field, at, show };
}
