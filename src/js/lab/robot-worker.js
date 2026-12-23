// The robots of the opening learn here, off the main thread, while you watch them.
// A blank brain, the physics of robot-sim.js, and evolution: try a brain with small
// random changes in both directions, keep what walked further, do it again. One
// generation per message, so it rests whenever the page does.
import { createLearner, mulberry } from './horse-sim.js';
import { afterFall, flat, N_W, walk } from './robot-sim.js';
import skills from '../../data/robot-brains.json' with { type: 'json' };

export const PAIRS = 44;
// a piece of the desert, sampled every STEP metres from where a robot stands along the way it is heading
export const STEP = 0.15, BACK = 8, FORE = 100;
export const profile = (h) => (x) => { const f = x / STEP + BACK, i = Math.max(0, Math.min(h.length - 2, Math.floor(f))), k = Math.max(0, Math.min(1, f - i)); return h[i] + (h[i + 1] - h[i]) * k; };

export const SEED = 20; // the blank brain it starts from. Some take ten times as long as others; this is a quick one
export function createStudent(seed = SEED) {
  const blank = () => createLearner({ seed, pairs: PAIRS, sigma: 0.07, lr: 0.06, size: N_W }); const rnd = mulberry(4242); let L = blank(), tries = 0, gens = 0, able = false, since = 0;
  // it always sets off from having just got up, so that is what it practises: a few dozen such moments, then some on slopes
  const hill = (k) => { const a = (rnd() - 0.5) * k, p = rnd() * 6; return (x) => a * x + 0.06 * Math.sin(x * 1.2 + p); }, steep = () => Math.min(0.8, 0.25 + since * 0.015), any = (l) => l[Math.floor(rnd() * l.length)];
  const collect = (n, ground) => { const l = []; for (let i = 0; i < n * 3 && l.length < n; i++) { const g = ground(), from = afterFall(g, rnd, skills.rise); if (from) l.push({ g, from }); } return l; };
  // the exam: six starts on the level, six on slopes, and three at each of the last places where one of them fell
  const level = collect(16, () => flat), exam = [...level.splice(0, 6), ...collect(6, () => hill(0.6))], spots = []; let slopes = [], best = { good: -1, w: L.w.slice() }, mean = null, stale = 0;
  const one = (w, { g, from }) => { const e = walk(w, g, { seconds: 8, want: 1.35, from }); return (e.alive > 7.9 && e.dist > 4 ? 0.8 : 0) + 0.1 * (e.alive / 8) + 0.1 * Math.max(0, Math.min(1, e.dist / 6)); }, avg = (w, l) => l.reduce((s, o) => s + one(w, o), 0) / l.length;
  const mark = (w) => { const a = avg(w, exam); return spots.length ? 0.5 * a + 0.5 * avg(w, spots.flatMap((l) => l.slice(0, 3))) : a; };
  return {
    // the brain to walk with is the one that did best in the exam, not simply the latest
    get w() { return able ? best.w : L.w; }, get gen() { return gens; }, get good() { return Math.max(0, best.good); },
    // falls: the ground in front of each robot that has just fallen, so that it can practise that very place
    // show: how many of this round's copies to hand over, to be watched (learning.js)
    step(falls = [], show = 0) {
      for (const h of falls) { const g = profile(h), l = collect(8, () => g); if (l.length > 2) spots.push(l); if (spots.length > 4) spots.shift(); }
      if (falls.length && able) best.good = mark(best.w);
      let worlds = [{ g: flat, want: 1.4, seconds: 6 }]; // first a flat floor and one speed
      if (able) { // then from its feet, up and down slopes and the real ground, at other speeds, with a shove now and then
        if (since % 12 === 0) slopes = [...collect(24, () => hill(steep())), ...level.slice(0, 5)]; since++;
        worlds = [0, 1, 2].map((i) => ({ ...any(i < 2 && spots.length ? any(spots) : slopes), want: 1.1 + 0.4 * rnd(), seconds: 4.5 })); worlds.push({ g: hill(steep()), want: 0.6 + 0.9 * rnd(), seconds: 4.5, then: rnd() < 0.3 ? 0 : 1.4, lift: rnd() * 0.04, pushAt: 60 + Math.floor(rnd() * 120), push: (rnd() - 0.5) * 420 });
        L.tune(0.055, Math.max(0.02, 0.05 - since * 0.0003));
      }
      const copies = new Float32Array(show * N_W), every = Math.floor((PAIRS * 2) / Math.max(1, show)); let nth = 0, kept = 0;
      L.step((W) => { if (kept < show && nth++ % every === 0) copies.set(W, kept++ * N_W); let s = 0; for (const { g, ...o } of worlds) s += walk(W, g, o).fit; return s / worlds.length; }); tries += PAIRS * 2 * worlds.length; gens++;
      if (!able) { const now = walk(L.w, flat, { seconds: 8, want: 1.4 }); able = now.alive > 7.9 && now.dist > 6; }
      if (able) { // the average of the last few brains is often steadier than any of them
        mean = mean ? mean.map((v, i) => v + (L.w[i] - v) * 0.25) : L.w.slice(); stale++;
        for (const w of [L.w, mean]) { const good = mark(w); if (good > best.good) { best = { good, w: w.slice() }; stale = 0; } }
        if (stale > 14) { L = createLearner({ seed: gens, pairs: PAIRS, W: best.w, sigma: 0.05, lr: 0.03, size: N_W }); mean = null; stale = 0; } // lost its way: go back to the best and try again from there
      } else if (L.gen >= 45) { seed++; L = blank(); } // some blank brains never get the idea: take another
      return { gen: gens, tries, able, good: this.good, w: Float32Array.from(this.w), copies, dist: Math.max(0, walk(this.w, flat, { seconds: 8, want: 1.4 }).dist) };
    },
  };
}
if (typeof self !== 'undefined' && typeof document === 'undefined') { let student = null; self.onmessage = ({ data }) => { student ||= createStudent(); postMessage(student.step(data.falls, data.show)); }; }
