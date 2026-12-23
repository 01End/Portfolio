// ------------------------------------------------------------------
// The geometry between the detectors and the page. Pure (no DOM), so
// it is unit-tested in Node (scripts/verify_vision.mjs).
//
// Detectors (MediaPipe, pretrained): a face box per frame, and per hand
// 21 landmarks + a gesture label from a classifier trained on real hands.
// Everything here is plain geometry on top of that.
// ------------------------------------------------------------------

// One Euro filter (Casiez, Roussel & Vogel, CHI 2012): a low-pass whose
// cutoff rises with speed, so a still head stops jittering and a moving one
// doesn't lag.
export class OneEuro {
  constructor({ minCutoff = 1.0, beta = 6, dCutoff = 1.0 } = {}) {
    Object.assign(this, { minCutoff, beta, dCutoff, x: null, dx: 0, t: null });
  }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  reset() { this.x = null; this.t = null; this.dx = 0; }
  filter(v, t) {
    if (this.t === null) { this.t = t; this.x = v; return v; }
    const dt = Math.max(1e-3, t - this.t);
    this.t = t;
    const dv = (v - this.x) / dt;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (dv - this.dx);
    this.x += OneEuro.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (v - this.x);
    return this.x;
  }
}

// Pinhole camera: a face of real width W (cm) that spans w pixels in a frame
// whose horizontal field of view is fov sits at distance f·W/w, where
// f = (frame width / 2) / tan(fov / 2). Webcams are ~55–78°; 60° and a 15 cm
// face box are typical. Good to ±20%: enough for "lean in / lean back".
export function headFromFace(box, frameW, frameH, { fovDeg = 60, faceCm = 15 } = {}) {
  const f = frameW / 2 / Math.tan((fovDeg * Math.PI) / 360);
  const cx = (box.originX + box.width / 2) / frameW, cy = (box.originY + box.height / 2) / frameH;
  const zCm = (f * faceCm) / Math.max(1, box.width);
  return {
    // the raw image is not mirrored: your right is the image's left, so x flips
    x: Math.max(-1, Math.min(1, -(cx - 0.5) * 2)), // −1 … 1, right positive (from your point of view)
    y: Math.max(-1, Math.min(1, -(cy - 0.5) * 2)), // −1 … 1, up positive
    zCm,
    xCm: ((cx - 0.5) * frameW / f) * zCm * -1,
    yCm: ((cy - 0.5) * frameH / f) * zCm * -1,
  };
}

// The largest confident face (the visitor, not a face on a poster behind them).
export function mainFace(detections, minScore = 0.65) {
  let best = null;
  for (const d of detections || []) {
    const s = d.categories?.[0]?.score ?? d.score ?? 0;
    if (s < minScore) continue;
    if (!best || d.boundingBox.width > best.boundingBox.width) best = d;
  }
  return best;
}

// Palm centre: wrist + the four knuckles, steadier than any single landmark.
export const palmCenter = (lm) => {
  const ids = [0, 5, 9, 13, 17];
  return { x: ids.reduce((a, i) => a + lm[i].x, 0) / 5, y: ids.reduce((a, i) => a + lm[i].y, 0) / 5 };
};

// A raised hand: its palm is above the top of your face. No finger geometry,
// so it works for any hand shape. Without a face in view, a palm in the top
// quarter of the frame counts. Coordinates are normalised (y down).
export function isRaised(lm, faceBoxNorm) {
  const p = palmCenter(lm);
  if (faceBoxNorm) return p.y < faceBoxNorm.y - faceBoxNorm.h * 0.1;
  return p.y < 0.25;
}

// Gestures from the pretrained classifier, debounced: a label only counts
// after it has held for `frames` frames above `minScore`, and fires once.
export class GestureGate {
  constructor({ frames = 6, minScore = 0.6 } = {}) { Object.assign(this, { frames, minScore, cand: null, n: 0, current: null }); }
  push(label, score) {
    const l = label && label !== 'None' && score >= this.minScore ? label : null;
    if (l === this.cand) this.n++; else { this.cand = l; this.n = 1; }
    if (this.n >= this.frames && this.current !== l) { this.current = l; return l; } // a new stable gesture
    if (this.n >= this.frames) this.current = l;
    return null;
  }
}

// Holding something for a while (a raised hand) with progress, for a ring UI.
export class Hold {
  constructor(ms) { this.ms = ms; this.since = null; this.fired = false; }
  update(on, now) {
    if (!on) { this.since = null; this.fired = false; return { progress: 0, fire: false }; }
    if (this.since === null) this.since = now;
    const progress = Math.min(1, (now - this.since) / this.ms);
    const fire = progress >= 1 && !this.fired;
    if (fire) this.fired = true;
    return { progress, fire };
  }
}

// ------------------------------------------------------------------
// A pen in the air. Thumb and index finger together is ink, apart is not, so a
// hand that only moves can never draw. An open hand held still clears the page.
// Three things have to be told apart, and the numbers for that were read off five
// hundred photos of real hands: a pinch, a fist (thumb and finger are close there
// too, but the fingertip is near the wrist) and an open hand.
// ------------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gap = (a, b, depth = 1) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * depth);
// how straight a finger is: 1 straight, 0 folded at a right angle, below 0 curled up
export function straight(w, mcp) {
  const a = w[mcp], b = w[mcp + 1], c = w[mcp + 3], u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  return (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
}
const apartBy = (a, b, aspect) => Math.hypot(a.x - b.x, (a.y - b.y) / aspect);
export const PINCH = 0.27, FIST = 1.22; // both in lengths of the palm
export function handPose(world) {
  const [i, m, r, p] = [5, 9, 13, 17].map((k) => straight(world, k)), size = gap(world[0], world[9]) || 0.09;
  const grip = gap(world[4], world[8], 0.5) / size, reach = gap(world[8], world[0]) / size; // depth is the least certain of the three, so it counts for half
  const pose = reach < FIST && m < 0.6 ? 'fist' : grip < PINCH && reach > FIST ? 'pinch' : i > 0.6 && m < 0.55 && r < 0.6 ? 'point' : [i, m, r, p].filter((v) => v > 0.6).length >= 4 && grip > 0.5 ? 'open' : 'other';
  return { pose, grip, reach };
}

// Which hand holds the pen. The model shows whatever hand it finds first: one on a keyboard, one of somebody walking past.
// A hand gets the pen by being held up open for a moment. From then on it is the only one that counts, and shade() says
// which parts of the picture the model need not look at, so that no other hand can take its place. Until it has written
// something it may still be the wrong one, so now and then the lock looks past it, and a clearly bigger hand (the one
// nearest to the camera), or any other if this one has only been idle, takes over.
export class HandLock {
  constructor({ show = 0.28, small = 0.05, lost = 1.6 } = {}) { Object.assign(this, { show, small, lost, known: [] }); this.reset(); }
  reset() { this.owner = null; this.cand = null; this.other = null; this.used = this.busy = false; this.hide = this.peek = this.next = this.looks = 0; this.state = 'none'; this.progress = 0; this.tip = null; }
  static box(lm, aspect) { const c = palmCenter(lm), d = (a, b) => Math.hypot(lm[a].x - lm[b].x, (lm[a].y - lm[b].y) / aspect); return { x: c.x, y: c.y, s: Math.max(d(0, 9), d(5, 17) * 1.25) }; }
  // is this a hand somebody holds up on purpose? If not: why not
  fit(lm, b, pose, aspect) {
    if (b.s < this.small) return 'far';
    if (b.y > 0.95 || b.y < 0.02 || b.x < 0.02 || b.x > 0.98) return 'edge';
    if ((lm[0].y - lm[9].y) / aspect < -0.35 * b.s) return 'down'; // hanging down
    return pose === 'open' ? '' : 'closed';
  }
  ignore(b, t, aspect, sec = 40) { const k = this.known.find((q) => apartBy(b, q, aspect) < 0.12), v = { x: b.x, y: b.y, r: b.s * 1.7, until: t + sec }; if (k) Object.assign(k, v); else this.known.push(v); }
  // the hand the model sees (or null) at time t in seconds → the hand that holds the pen, or null
  push(hand, t, aspect = 4 / 3) {
    this.known = this.known.filter((k) => t < k.until);
    const b = hand && HandLock.box(hand.lm, aspect), o = this.owner; if (o) return this.follow(hand, b, o, t, aspect);
    if (b) return this.consider(hand, b, t, aspect) ? hand : null;
    if (this.cand && t - this.cand.t > 0.25) this.cand = null; if (!this.cand) { this.state = 'none'; this.progress = 0; this.tip = null; }
    return null;
  }
  follow(hand, b, o, t, aspect) {
    const past = t < this.peek, step = (q) => 0.05 + 1.3 * (t - q.t), same = b && apartBy(b, o, aspect) < o.s * 1.7 + 0.08 && b.s / o.s > 0.75 && b.s / o.s < 1.33, other = b && !this.used && !same && (past || (this.other && t - this.other.t < 0.4 && apartBy(b, this.other, aspect) < step(this.other)));
    if (other) { // seen while looking past the one that has the pen
      this.other = { x: b.x, y: b.y, t }; o.t = t;
      if (this.consider(hand, b, t, aspect)) return hand;
      if (!past || t > this.until) { const big = b.s > o.s * 1.25; this.peek = 0; this.other = null; this.cand = null; this.ignore(b, t, aspect, big ? 0.5 : 40); if (big) { this.next = t + 0.8; this.looks--; } } // a big one that is not open yet gets another look soon
      return null;
    }
    const far = b ? apartBy(b, o, aspect) : 9, stray = b && far > 0.07 && this.known.some((k) => apartBy(b, k, aspect) < 0.09); // it was here and is now where another hand is known to lie: that is the other hand
    if (b && !stray && far < 0.12 + Math.min(0.4, 1.3 * (t - o.t)) && b.s / o.s > 0.5 && b.s / o.s < 2) {
      Object.assign(o, { x: b.x, y: b.y, s: o.s + (b.s - o.s) * 0.3, t }); this.state = 'held'; this.other = null; this.peek = 0; if (this.busy) this.idle = t; else if (this.used && t - this.idle > 3) { this.used = false; this.looks = 0; } // resting for long: somebody else may have it
      if (!this.used && !this.busy && t > this.next && this.looks < (o.s < 0.09 ? 4 : 1)) { this.looks++; this.peek = t + 0.28; // a hand near the camera is hardly ever the wrong one
        this.until = t + 1.4; this.next = t + 2.2; this.cand = null; }
      return hand;
    }
    if (past) { o.t = t; return null; }
    if (b && b.s < o.s * 0.7) this.ignore(b, t, aspect); // a smaller hand further back: not this one either
    if (t - o.t < this.lost) { this.state = 'lost'; return null; }
    this.reset(); return b && this.consider(hand, b, t, aspect) ? hand : null;
  }
  consider(hand, b, t, aspect) { // is it the one?
    const o = this.owner, tip = this.fit(hand.lm, b, handPose(hand.world).pose, aspect); if (!o) { this.tip = tip; this.state = 'seen'; }
    if (!this.cand || apartBy(b, this.cand, aspect) > 0.2) this.cand = { from: null, first: t }; Object.assign(this.cand, b, { t });
    if (o && !(b.s > o.s * 1.25 || (b.s > o.s * 0.8 && t - this.idle > 4))) return false;
    if (tip) { // not held up. Look past it for a moment, there may be another
      if (this.cand.from !== null && t - this.cand.ok < 0.12) return false; // one bad frame does not start it all over
      this.cand.from = null; if (o) { if (tip !== 'far') this.peek = Math.min(this.until, t + 0.3); return false; } this.progress = 0;
      if (t - this.cand.first > (this.known.some((k) => apartBy(b, k, aspect) < 0.12) ? 0.25 : 0.7)) { this.cand = null; this.ignore(b, t, aspect); this.hide = t + 0.45; }
      return false;
    }
    this.cand.from ??= t; this.cand.ok = t; const k = clamp((t - this.cand.from) / this.show, 0, 1); if (o) this.peek = t + 0.3; else this.progress = k; if (k < 1) return false;
    if (o) this.ignore(o, t, aspect, 8); this.known = this.known.filter((q) => apartBy(b, q, aspect) > 0.12);
    this.owner = { ...b, t }; this.cand = this.other = null; this.peek = 0; this.looks = 0; this.state = 'held'; this.used = false; this.idle = t; this.next = t + (b.s < 0.09 ? 0.6 : 2); return true;
  }
  // what the model need not look at: outside `keep`, inside `hide`. [x, y, radius], in widths of the picture
  shade(t) {
    const o = this.owner, strays = this.known.map((k) => [k.x, k.y, k.r]); if (!o) return t < this.hide ? { hide: strays } : null;
    if (t < this.peek) return { hide: [[o.x, o.y, o.s * 1.7], ...strays] };
    return { keep: t - o.t > 0.5 ? null : [o.x, o.y, Math.max(0.2, o.s * 2) + 1.6 * Math.max(0, t - o.t)], // wider while it is out of sight
      hide: strays.map(([x, y, r]) => { const d = Math.hypot(x - o.x, y - o.y); return [x, y, Math.min(r, Math.max(d - o.s * 1.3, t - o.t > 0.08 ? d * 0.75 : 0))]; }).filter((k) => k[2] > 0.02) }; // never over the hand itself
  }
}

export class AirPen {
  constructor({ on = 0.04, off = 0.06, palm = 0.75 } = {}) {
    Object.assign(this, { on, off, palmFor: palm, tight: 0.16 });
    this.fx = new OneEuro({ minCutoff: 1.7, beta: 9 }); this.fy = new OneEuro({ minCutoff: 1.7, beta: 9 });
    this.reset();
  }
  reset() { this.fx.reset(); this.fy.reset(); this.down = false; this.armed = false; this.path = []; this.seen = this.since = this.gone = this.steady = this.flat = null; this.odd = 0; this.vx = this.vy = 0; this.x = this.y = 0; this.speed = 0; this.close = this.palm = 0; this.pose = null; this.cleared = false; this.lifted = -9; }
  // people pinch differently: how close its fingers get when this hand is closed moves the limit
  get closeAt() { return clamp(this.tight + 0.11, PINCH, 0.40); }
  get openAt() { return this.closeAt + 0.15; }
  lift(t) { this.down = false; this.since = this.gone = null; this.lifted = t; this.tight = clamp(this.tight + (this.least - this.tight) * 0.5, 0.08, 0.30); }
  // one hand (or null) at time t in seconds → what the pen did: 'down', 'move', 'up', 'clear' or null.
  // Positions are fractions of the picture; `aspect` is its width over its height.
  push(hand, t, aspect = 4 / 3) {
    if (!hand) { this.palm = 0; this.flat = null; if (this.seen !== null && t - this.seen > 0.3) { const was = this.down; if (was) { this.path = this.path.filter((p) => p[2] <= this.seen - 0.05); } const path = this.path; this.reset(); this.path = path; return was ? 'up' : null; } return null; }
    const { pose, grip, reach } = handPose(hand.world), lm = hand.lm, rx = (lm[4].x + lm[8].x) / 2, ry = (lm[4].y + lm[8].y) / 2; // always between the two fingertips, so nothing jumps when they meet
    this.pose = pose; this.grip = grip; this.close = reach < FIST ? 0 : clamp(1 - (grip - this.closeAt) / (0.8 - this.closeAt), 0, 1);
    // A frame that does not fit the movement is left out. If the next ones agree with it the hand really is there: near by, the stroke goes on; far off, it ends, and no line is drawn to the new place.
    if (this.seen !== null) {
      const wait = t - this.seen, off = Math.hypot(rx - this.x - this.vx * wait, (ry - this.y - this.vy * wait) / aspect), room = this.down ? 0.035 + 0.9 * wait : 0.05 + 2.5 * wait;
      if (off > room && ++this.odd < 3) return null;
      if (off > room && Math.hypot(rx - this.x, (ry - this.y) / aspect) > (this.down ? 0.14 : 0.2)) { const wrote = this.down; if (wrote) this.lift(t); this.fx.reset(); this.fy.reset(); this.seen = null; this.armed = false; this.since = this.flat = null; this.palm = 0; if (wrote) return 'up'; }
    }
    this.odd = 0; const dt = this.seen === null ? 0.033 : Math.max(0.005, t - this.seen), px = this.x, py = this.y;
    this.x = this.fx.filter(rx, t); this.y = this.fy.filter(ry, t); if (this.seen === null) this.vx = this.vy = 0; else { this.vx += ((this.x - px) / dt - this.vx) * 0.6; this.vy += ((this.y - py) / dt - this.vy) * 0.6; } this.speed = Math.hypot(this.vx, this.vy / aspect); this.seen = t;
    if (!this.down) {
      if (grip > this.openAt) { this.armed = true; this.steady = null; } // a hand that comes up already closed does not write
      // fingers that stop closing just short of the limit mean it too
      if (grip > 0.46 || !this.armed) this.steady = null; else if (this.steady === null || Math.abs(grip - this.steady[0]) > 0.045) this.steady = [grip, t]; const meant = this.steady && t - this.steady[1] > 0.20;
      if (this.armed && reach > FIST && (grip < this.closeAt || meant)) {
        if (meant) this.tight = Math.max(this.tight, Math.min(0.30, grip - 0.06));
        if (this.since === null) { this.since = t; this.path = []; this.least = grip; } this.path.push([this.x, this.y, t]);
        if (t > this.since && t - this.since >= this.on) { this.down = true; this.armed = false; this.gone = null; this.palm = 0; this.flat = null; return 'down'; }
        return null;
      }
      this.since = null;
      // an open hand, held still
      if (pose === 'open' && this.speed < 0.4 && t - this.lifted > 0.3) { this.flat ??= t; this.palm = this.cleared ? 0 : clamp((t - this.flat - 0.2) / this.palmFor, 0, 1); if (this.palm >= 1) { this.cleared = true; this.palm = 0; return 'clear'; } }
      else { this.flat = null; this.palm = 0; if (pose !== 'open') this.cleared = false; }
      return null;
    }
    if (grip > this.openAt || reach < 0.85) { // letting go
      if (this.gone === null) { this.gone = t; return null; }
      if (t - this.gone < this.off) return null;
      this.path = this.path.filter((p) => p[2] < this.gone - 0.03); this.lift(t); this.armed = grip > this.openAt; return 'up'; // the opening fingers are not part of the stroke
    }
    this.gone = null; this.least = Math.min(this.least, grip); this.path.push([this.x, this.y, t]); return 'move';
  }
}
