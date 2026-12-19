// Every architecture diagram (the "flow" field in src/data/projects.json)
// may only say what that project's own write-up says. Each node label,
// node note and edge label, split on " · ", must appear word for word in
// the project's text: title, tagline, description, problem, approach,
// results, proof, tech, metrics. Also checks the diagram is well formed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const projects = JSON.parse(readFileSync(join(here, '../src/data/projects.json'), 'utf8'));
const KINDS = new Set(['in', 'model', 'code', 'guard', 'out', 'cut']);
const norm = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

let problems = 0, checked = 0;
const fail = (p, msg) => { problems++; console.error(`  FAIL ${p.id}: ${msg}`); };

for (const p of projects) {
  if (!p.flow) { console.log(`  --   ${p.id}: no diagram`); continue; }
  const corpus = norm([
    p.title, p.short, p.org, p.tagline, p.description, p.problem, p.approach, p.results,
    ...(p.proof || []), ...(p.tech || []),
    ...(p.metrics || []).flatMap((m) => [m.k, m.v, m.l, `${m.k} ${m.v}`]),
  ].filter(Boolean).join(' \n '));
  const grounded = (text, where) => {
    for (const piece of String(text).split(' · ')) {
      checked++;
      if (!corpus.includes(norm(piece))) fail(p, `${where} "${piece}" is not in the project's text`);
    }
  };
  const { nodes = [], edges = [] } = p.flow;
  const ids = new Set(), cells = new Set();
  for (const n of nodes) {
    if (ids.has(n.id)) fail(p, `duplicate node id ${n.id}`);
    ids.add(n.id);
    const cell = `${n.c},${n.r}`;
    if (cells.has(cell)) fail(p, `two nodes in cell ${cell}`);
    cells.add(cell);
    if (!Number.isInteger(n.c) || !Number.isInteger(n.r) || n.c < 0 || n.r < 0) fail(p, `node ${n.id} needs integer c, r >= 0`);
    if (n.kind && !KINDS.has(n.kind)) fail(p, `node ${n.id} has unknown kind ${n.kind}`);
    grounded(n.label, `node ${n.id} label`);
    if (n.note) grounded(n.note, `node ${n.id} note`);
  }
  for (const e of edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) fail(p, `edge ${e.from} → ${e.to} points at a missing node`);
    if (e.label) grounded(e.label, `edge ${e.from} → ${e.to} label`);
  }
  console.log(`  ok   ${p.id}: ${nodes.length} nodes, ${edges.length} edges`);
}
console.log(`${checked} phrases checked against their project's text`);
if (problems) { console.error(`PROJECT DIAGRAMS FAILED (${problems})`); process.exit(1); }
console.log('PROJECT DIAGRAMS PASSED');
