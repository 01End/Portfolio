// ------------------------------------------------------------------
// The geometry between the detectors and the page. Pure (no DOM), so
// it is unit-tested on real detector output (scripts/vision_fixtures.json).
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
