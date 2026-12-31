// The short lines on the page may only claim what the long write-ups say: every number in them has to be in the
// project's own text, every project has to exist, and index.html has to say the same as src/data/projects-eyes.js.
import { readFileSync } from 'node:fs';
import { LINES } from '../src/data/projects-eyes.js';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8'), projects = JSON.parse(read('../src/data/projects.json')), html = read('../index.html').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
let bad = 0; const fail = (m) => { bad++; console.error(`  FAIL ${m}`); };
const NUMS = { 'endurance-recovery': { 9: 8.6 } }; // rounded on the page: 8.6% is "9 in 100"
for (const l of LINES) {
  const p = projects.find((x) => x.id === l.id); if (!p) { fail(`${l.id} is not in projects.json`); continue; }
  const text = JSON.stringify(p), said = `${l.line} ${l.fact} ${l.gold}`, nums = (said.match(/\d+(\.\d+)?/g) || []).filter((n) => n !== '100');
  for (const n of nums) { const real = NUMS[l.id]?.[n] ?? n; if (!text.includes(String(real)) || (real !== n && Math.round(real) !== +n)) fail(`${l.id}: "${n}" is not in its write-up`); }
  if (l.cut.join(' ') !== l.line) fail(`${l.id}: the headline and its broken-up copy differ`);
  if (LINES.indexOf(l) < 3) for (const part of [l.line, l.fact, l.gold]) if (!html.includes(part)) fail(`${l.id}: index.html does not say "${part}"`);
  console.log(`  ok   ${l.id}: ${nums.length} numbers`);
}
for (const p of projects) if (!LINES.some((l) => l.id === p.id)) console.log(`  --   ${p.id} has no eye on the wall, so only the assistant knows it`);
if (bad) { console.error(`WORDS FAILED (${bad})`); process.exit(1); } console.log('WORDS PASSED');
