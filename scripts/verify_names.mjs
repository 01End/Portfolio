// The lab's name model: the hand-written JavaScript engine must write exactly
// what the JAX model wrote for the same words (scripts/names_expected.json).
import { readFileSync } from 'node:fs';
import { loadNames, spell } from '../src/js/lab/names-engine.js';

const at = (p) => new URL(`../${p}`, import.meta.url);
const meta = JSON.parse(readFileSync(at('public/model/names.json')));
const b = readFileSync(at('public/model/names.dat'));
const net = loadNames(meta, b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const want = JSON.parse(readFileSync(at('scripts/names_expected.json')));
let bad = 0, rows = 0;
for (const [word, arabic] of Object.entries(want)) {
  const [r] = spell(net, word, 1);
  if (r?.text !== arabic) { bad++; console.log(`  ${word}: JAX ${arabic}, JavaScript ${r?.text}`); }
  for (const l of r?.look || []) { rows++; const s = l.reduce((a, x) => a + x, 0); if (Math.abs(s - 1) > 1e-3) { bad++; console.log(`  ${word}: attention sums to ${s}`); } }
}
console.log(`names: ${Object.keys(want).length} words, ${rows} attention rows, ${bad} wrong`);
if (bad || !rows) process.exit(1);
