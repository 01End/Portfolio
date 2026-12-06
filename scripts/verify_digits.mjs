// Verifies the from-scratch JS engine (src/js/nn.js) reproduces the
// Python model's outputs on 20 held-out MNIST samples.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createNet, forward, softmax, argmax } from '../src/js/nn.js';
import { loadNet, forward as forwardFull, loadProbe, cacheLayer1, evaluateProbe } from '../src/js/model.js';

const here = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(here, '../public/model/digits.json')));
const bin = readFileSync(join(here, '../public/model/digits.dat'));
const expected = JSON.parse(readFileSync(join(here, 'expected.json')));

const net = createNet(manifest, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));

let agree = 0;
let maxDiff = 0;
expected.inputs.forEach((input, i) => {
  const logits = forward(net, Float32Array.from(input));
  const p = softmax(logits);
  const pRef = softmax(Float32Array.from(expected.logits[i]));
  for (let j = 0; j < 10; j++) maxDiff = Math.max(maxDiff, Math.abs(p[j] - pRef[j]));
  if (argmax(logits) === argmax(Float32Array.from(expected.logits[i]))) agree++;
});

console.log(`argmax agreement: ${agree}/20`);
console.log(`max softmax diff: ${maxDiff.toExponential(2)}`);

// The site's instrumented engine (src/js/model.js: masks, gradients, PGD) must
// match the reference engine exactly when no neuron is switched off.
const m = loadNet(manifest, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const ones = new Float32Array(128).fill(1);
let maxLogitDiff = 0;
expected.inputs.forEach((input, i) => {
  const z = forwardFull(m, Float32Array.from(input), ones).z3;
  for (let j = 0; j < 10; j++) maxLogitDiff = Math.max(maxLogitDiff, Math.abs(z[j] - expected.logits[i][j]));
});
console.log(`model.js max logit diff vs Python: ${maxLogitDiff.toExponential(2)}`);

// Held-out probe set: the accuracy the site reports before any ablation.
const pb = readFileSync(join(here, '../public/model/probe.dat'));
const probe = loadProbe(pb.buffer.slice(pb.byteOffset, pb.byteOffset + pb.byteLength));
const { acc } = evaluateProbe(m, probe, cacheLayer1(m, probe), ones);
console.log(`probe accuracy (1,000 MNIST test digits): ${(acc * 100).toFixed(1)}%`);

// The "my world" sketch model (scripts/train_sketch.py): same engine, same checks.
const sk = JSON.parse(readFileSync(join(here, '../public/model/sketch.json')));
const sb = readFileSync(join(here, '../public/model/sketch.dat'));
const skNet = loadNet(sk, sb.buffer.slice(sb.byteOffset, sb.byteOffset + sb.byteLength));
const skExp = JSON.parse(readFileSync(join(here, 'sketch_expected.json')));
let skDiff = 0, skAgree = 0;
skExp.inputs.forEach((input, i) => {
  const z = forwardFull(skNet, Float32Array.from(input), ones).z3;
  for (let j = 0; j < 10; j++) skDiff = Math.max(skDiff, Math.abs(z[j] - skExp.logits[i][j]));
  if (argmax(z) === argmax(Float32Array.from(skExp.logits[i]))) skAgree++;
});
const spb = readFileSync(join(here, '../public/model/sketch_probe.dat'));
const skProbe = loadProbe(spb.buffer.slice(spb.byteOffset, spb.byteOffset + spb.byteLength));
const skAcc = evaluateProbe(skNet, skProbe, cacheLayer1(skNet, skProbe), ones).acc;
console.log(`sketch model: argmax agreement ${skAgree}/20, max logit diff vs Python ${skDiff.toExponential(2)}`);
console.log(`sketch probe accuracy (1,000 held-out Quick, Draw! sketches): ${(skAcc * 100).toFixed(1)}% · manifest says ${(sk.testAccuracy * 100).toFixed(1)}% on ${sk.testSize}`);

if (agree !== 20 || maxDiff > 1e-3 || maxLogitDiff > 1e-3 || acc < 0.95 || skAgree !== 20 || skDiff > 1e-3 || skAcc < 0.8) {
  console.error('VERIFICATION FAILED');
  process.exit(1);
}
console.log('VERIFICATION PASSED');
