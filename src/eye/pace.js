// A slow phone gets fewer pixels, not fewer frames. If fewer pixels do not make it faster (a phone saving
// its battery draws 30 frames a second whatever we do), the sharpness comes back and stays.
export function createPace(apply) {
  const p = { quality: 1 }; let n = 0, sum = 0, slow = 0, before = 0, done = false;
  p.tick = (seconds) => {
    if (done || seconds > 0.3) return; n++; sum += seconds; if (seconds > 0.026) slow++; if (n < 50) return;
    const mean = sum / n, late = slow > 30; n = sum = slow = 0;
    if (before && mean > before * 0.88) { p.quality /= 0.78; done = true; apply(); return; }
    before = 0; if (late) { if (p.quality < 0.5) { done = true; return; } before = mean; p.quality *= 0.78; apply(); }
  };
  p.pause = () => { n = sum = slow = 0; };
  return p;
}
