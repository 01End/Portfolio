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
// A pen in the air. Point with one finger and it writes; open the hand and it
// lifts. Pinching works too. Everything is judged on the 3D hand (metres, so
// tilting it towards the camera changes nothing), and a pose has to last a
// moment before it counts, so one bad frame never breaks a stroke.
// ------------------------------------------------------------------
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// how straight a finger is: 1 straight, 0 folded at a right angle, below 0 curled up
export function straight(w, mcp) {
  const a = w[mcp], b = w[mcp + 1], c = w[mcp + 3], u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  return (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1);
}
export function handPose(world, pinched = false) {
  const [i, m, r, p] = [5, 9, 13, 17].map((k) => straight(world, k));
  const size = gap(world[0], world[9]) || 0.09, grip = gap(world[4], world[8]) / size;
  if (grip < (pinched ? 0.5 : 0.3) && !(i > 0.9 && m < 0.3)) return { pose: 'pinch', grip };
  if (i > 0.6 && m < 0.55 && r < 0.6) return { pose: 'point', grip };
  return { pose: [i, m, r, p].filter((s) => s > 0.6).length >= 3 ? 'open' : 'other', grip };
}

export class AirPen {
  constructor({ on = 0.05, off = 0.13, dwell = 0.42 } = {}) {
    Object.assign(this, { on, off, dwell });
    this.fx = new OneEuro({ minCutoff: 1.7, beta: 9 }); this.fy = new OneEuro({ minCutoff: 1.7, beta: 9 });
    this.reset();
  }
  reset() { this.fx.reset(); this.fy.reset(); this.down = false; this.kind = null; this.path = []; this.seen = null; this.since = null; this.gone = null; this.ready = true; this.left = null; this.odd = 0; this.raw = null; this.peak = 0; this.x = this.y = 0; }
  lift() { this.down = false; this.kind = null; this.since = this.gone = null; this.left = [this.x, this.y]; this.ready = false; this.peak = 0; }
  // one hand (or null) at time t in seconds → what the pen did: 'down', 'move', 'up' or null.
  // Positions are fractions of the picture; `aspect` is its width over its height.
  push(hand, t, aspect = 4 / 3) {
    if (!hand) { if (this.seen !== null && t - this.seen > 0.3) { const was = this.down; this.reset(); return was ? 'up' : null; } return null; }
    const { pose, grip } = handPose(hand.world, this.kind === 'pinch'), kind = this.kind || (pose === 'pinch' ? 'pinch' : 'point');
    const lm = hand.lm, rx = kind === 'pinch' ? (lm[4].x + lm[8].x) / 2 : lm[8].x, ry = kind === 'pinch' ? (lm[4].y + lm[8].y) / 2 : lm[8].y;
    this.pose = pose; this.grip = grip;
    // A jump across the picture in one frame is a mistake, unless the next frames agree. If they do, the hand really is
    // somewhere else: whatever it was writing ends here, and no line is drawn to the new place.
    const from = (x, y) => Math.hypot(rx - x, (ry - y) / aspect), limit = this.down ? 0.22 : 0.12, last = this.raw; this.raw = [rx, ry, t];
    let far = false;
    if (this.seen === null) this.odd = 0;
    else if (this.odd) { if (from(this.x, this.y) <= limit) this.odd = 0; else if (++this.odd < (this.down ? 3 : 2)) return null; else far = true; }
    else if (from(last[0], last[1]) > limit * Math.max(1, (t - last[2]) / 0.12)) { this.odd = 1; return null; }
    if (far) {
      const wrote = this.down; if (wrote) this.lift();
      this.fx.reset(); this.fy.reset(); this.x = this.fx.filter(rx, t); this.y = this.fy.filter(ry, t);
      this.odd = 0; this.seen = t; this.since = null; this.ready = pose !== 'point'; this.left = [this.x, this.y]; this.speed = this.peak = 0; if (wrote) return 'up'; return null;
    }
    const dt = this.seen === null ? 0.033 : Math.max(0.005, t - this.seen), px = this.x, py = this.y;
    this.x = this.fx.filter(rx, t); this.y = this.fy.filter(ry, t);
    this.speed = this.seen === null ? 0 : Math.hypot(this.x - px, (this.y - py) / aspect) / dt; // picture widths a second
    if (this.seen === null && pose === 'point') { this.ready = false; this.left = [this.x, this.y]; } // a finger that arrives pointing is on its way to the start
    this.seen = t;
    const away = !this.left || Math.hypot(this.x - this.left[0], (this.y - this.left[1]) / aspect) > 0.045;
    // An open hand arms the pen again. So does a finger that has moved off to a new place and then clearly slows down there.
    this.peak = Math.max(this.peak * 0.985, this.speed);
    if (pose !== 'point' && pose !== 'pinch') { this.ready = true; this.peak = 0; }
    else if (away && this.speed < this.peak * 0.4) this.ready = true;
    if (!this.down) {
      // it goes down when a pinch closes, or when a pointing finger slows to start a stroke
      const want = pose === 'pinch' || (pose === 'point' && this.ready && (this.speed < 0.3 || this.since !== null));
      if (!want) { this.since = null; return null; }
      if (this.since === null) { this.since = t; this.path = []; }
      this.path.push([this.x, this.y, t]);
      if (t - this.since < this.on) return null;
      this.down = true; this.kind = pose; this.gone = null; this.still = [this.x, this.y, t]; this.length = 0;
      return 'down';
    }
    const holds = this.kind === 'pinch' ? pose === 'pinch' : pose === 'point' || pose === 'pinch' || pose === 'other';
    if (!holds) {
      if (this.gone === null) this.gone = t;
      if (t - this.gone >= this.off) { this.path = this.path.filter((p) => p[2] < this.gone - 0.05); this.lift(); this.ready = true; return 'up'; } // the opening hand is not part of the stroke
      return null;
    }
    this.gone = null;
    this.length += Math.hypot(this.x - px, (this.y - py) / aspect);
    this.path.push([this.x, this.y, t]);
    // a finger that stops after a stroke has finished it
    if (Math.hypot(this.x - this.still[0], (this.y - this.still[1]) / aspect) > 0.014) this.still = [this.x, this.y, t];
    if (this.kind === 'point' && this.length > 0.1 && t - this.still[2] > this.dwell) { this.lift(); return 'up'; }
    return 'move';
  }
}
