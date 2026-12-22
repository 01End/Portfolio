// Evolution, off the main thread. One message starts it with a blank brain,
// another replaces the ground it practises on. Every generation is 48 whole
// runs on the same physics the page draws.
import { createLearner, evaluate, flat } from './horse-sim.js';
import { groundFrom } from './ground.js';

let learner = null, ground = flat, timer = 0, best = 0, tries = 0;
const PAIRS = 24, SECONDS = 8, MIN_MS = 240; // no faster than this, so you can watch it happen

function turn() {
  const t0 = performance.now();
  const r = learner.step((W) => evaluate(W, ground, { seconds: SECONDS }).fit);
  const now = evaluate(learner.w, ground, { seconds: SECONDS });
  tries += PAIRS * 2; best = Math.max(best, now.dist);
  postMessage({ gen: r.gen, dist: now.dist, best, tries, w: Array.from(learner.w), sigma: learner.sigma });
  timer = setTimeout(turn, Math.max(0, MIN_MS - (performance.now() - t0)));
}
onmessage = ({ data }) => {
  if (data.heights) ground = groundFrom(data.heights, data.length);
  if (data.type === 'start') { clearTimeout(timer); learner = createLearner({ seed: data.seed, pairs: PAIRS }); best = 0; tries = 0; turn(); }
  if (data.type === 'stop') { clearTimeout(timer); learner = null; }
};
