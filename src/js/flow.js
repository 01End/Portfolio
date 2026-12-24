// ------------------------------------------------------------------
// The architecture diagram inside each project row. The data is the
// project's "flow" in projects.json: nodes on a small grid (c = column,
// r = row) and edges between them. Every word in it is checked against
// the project's own write-up by scripts/verify_projects.mjs.
//
// Edges are SVG; nodes are HTML on top, so text wraps and stays crisp.
// One pulse walks the graph column by column: a packet runs along each
// edge in turn and the node it reaches lights up as it arrives.
// ------------------------------------------------------------------
const NS = 'http://www.w3.org/2000/svg';
const VW = 1000, ROW = 112, HALF_H = 28; // viewBox units; HALF_H ≈ half a node's height
const STEP = 0.75; // seconds per column

const KIND = { in: 'input', model: 'model', code: 'code', guard: 'guardrail', out: 'output', cut: 'removed' };

export function renderFlow(flow, { reduced = false, tall = false } = {}) { // tall: from top to bottom, for a narrow screen
  const nodes = flow.nodes || [], edges = flow.edges || [];
  const cols = Math.max(...nodes.map((n) => n.c)) + 1, rows = Math.max(...nodes.map((n) => n.r)) + 1;
  const colW = VW / (tall ? rows : cols), nodeW = colW * (tall ? 0.86 : 0.68), row = tall ? 330 : ROW, half = tall ? 98 : HALF_H, VH = (tall ? cols : rows) * row;
  const at = Object.fromEntries(nodes.map((n) => [n.id, { x: ((tall ? n.r : n.c) + 0.5) * colW, y: ((tall ? n.c : n.r) + 0.5) * row, n }]));
  const T = cols * STEP + 1.2; // one full cycle

  const wrap = document.createElement('div');
  wrap.className = tall ? 'flow tall' : 'flow';
  const stage = document.createElement('div');
  stage.className = 'flow-stage';
  stage.style.aspectRatio = `${VW} / ${VH}`;
  stage.style.setProperty('--T', `${T}s`);

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
  svg.setAttribute('aria-hidden', 'true');
  const el = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  const defs = el('defs', {});
  const mk = el('marker', { id: `fa-${Math.random().toString(36).slice(2, 8)}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: tall ? 9 : 7, markerHeight: tall ? 9 : 7, orient: 'auto-start-reverse' }, defs);
  el('path', { d: 'M0,1 L9,5 L0,9 z', class: 'flow-head' }, mk);

  const labels = []; // HTML, so they keep their size when the diagram scales
  edges.forEach((e) => {
    const a = at[e.from], b = at[e.to];
    if (!a || !b) return;
    let d, mx, my;
    if (tall) { // down to the next row, or straight across
      const s = Math.sign(b.x - a.x);
      if (a.y === b.y) { d = `M${a.x + (s * nodeW) / 2},${a.y} L${b.x - s * (nodeW / 2 + 10)},${b.y}`; mx = (a.x + b.x) / 2; my = a.y; }
      else { const v = Math.sign(b.y - a.y), y1 = a.y + v * half, y2 = b.y - v * (half + 12), k = (y2 - y1) * 0.5; d = `M${a.x},${y1} C${a.x},${y1 + k} ${b.x},${y2 - k} ${b.x},${y2}`; mx = (a.x + b.x) / 2; my = (y1 + y2) / 2 + 22; }
    } else if (a.n.c === b.n.c) { // same column: straight up or down
      const s = Math.sign(b.y - a.y) || 1;
      const y1 = a.y + s * HALF_H, y2 = b.y - s * (HALF_H + 4);
      d = `M${a.x},${y1} L${b.x},${y2}`; mx = a.x + 8; my = (y1 + y2) / 2;
    } else {
      const s = Math.sign(b.x - a.x);
      const x1 = a.x + s * nodeW / 2, x2 = b.x - s * (nodeW / 2 + 4), k = (x2 - x1) * 0.5;
      d = `M${x1},${a.y} C${x1 + k},${a.y} ${x2 - k},${b.y} ${x2},${b.y}`; mx = (x1 + x2) / 2; my = (a.y + b.y) / 2;
    }
    el('path', { d, class: `flow-edge${e.kind === 'dash' ? ' dash' : ''}`, 'marker-end': `url(#${mk.id})` });
    if (e.label) labels.push({ text: e.label, x: mx, y: my, side: !tall && a.n.c === b.n.c });
    if (!reduced) {
      // a packet that travels this edge during its column's slot of the cycle
      const t0 = Math.min(a.n.c, b.n.c) * STEP, t1 = t0 + STEP;
      const k0 = +(t0 / T).toFixed(4), k1 = +(t1 / T).toFixed(4), eps = 0.002;
      const dot = el('circle', { r: tall ? 13 : 5, class: 'flow-packet', opacity: 0 });
      el('animateMotion', { dur: `${T}s`, repeatCount: 'indefinite', path: d, keyPoints: '0;0;1;1', keyTimes: `0;${k0};${k1};1`, calcMode: 'linear' }, dot);
      el('animate', { attributeName: 'opacity', dur: `${T}s`, repeatCount: 'indefinite', values: '0;0;1;1;0;0', keyTimes: `0;${Math.max(0, k0 - eps)};${k0};${Math.max(k0, k1 - eps)};${k1};1` }, dot);
    }
  });
  stage.append(svg);
  labels.forEach((l) => {
    const t = document.createElement('span');
    t.className = `flow-elabel${l.side ? ' side' : ''}`;
    t.textContent = l.text;
    t.style.left = `${(l.x / VW) * 100}%`; t.style.top = `${(l.y / VH) * 100}%`;
    stage.append(t);
  });

  nodes.forEach((n) => {
    const p = at[n.id];
    const d = document.createElement('div');
    d.className = `flow-node k-${n.kind || 'code'}`;
    d.style.left = `${((p.x - nodeW / 2) / VW) * 100}%`;
    d.style.top = `${(p.y / VH) * 100}%`;
    d.style.width = `${(nodeW / VW) * 100}%`;
    // light up when the incoming packet arrives (one column after its source)
    d.style.setProperty('--d', `${n.c * STEP}s`);
    const b = document.createElement('b'); b.textContent = n.label; d.append(b);
    if (n.note) { const s = document.createElement('span'); s.textContent = n.note; d.append(s); }
    if (n.kind === 'cut') d.title = 'removed / not built';
    stage.append(d);
  });
  wrap.append(stage);

  // a legend of only the kinds this diagram uses
  const used = [...new Set(nodes.map((n) => n.kind || 'code'))];
  const legend = document.createElement('div');
  legend.className = 'flow-legend';
  Object.keys(KIND).filter((k) => used.includes(k)).forEach((k) => {
    const s = document.createElement('span'); s.className = `k-${k}`; s.textContent = KIND[k]; legend.append(s);
  });
  wrap.append(legend);

  return {
    el: wrap,
    // SMIL keeps running in hidden rows unless it is paused
    play(on) { if (reduced) return; on ? svg.unpauseAnimations?.() : svg.pauseAnimations?.(); wrap.classList.toggle('playing', on); },
  };
}
