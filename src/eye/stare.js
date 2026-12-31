// ------------------------------------------------------------------
// Did you blink? The face model gives each eye a score from 0 (open) to
// 1 (shut) on every frame, but open eyes do not all score the same:
// narrow ones, glasses and low light sit higher. So the countdown learns
// what open looks like for this visitor, and a blink is a jump away from
// that, not a fixed number. Pure, so scripts/verify_blink.mjs can test it.
// ------------------------------------------------------------------
export class BlinkWatch {
  constructor({ jump = 0.3, floor = 0.42, ceiling = 0.78, lostAfter = 0.7 } = {}) { Object.assign(this, { jump, floor, ceiling, lostAfter }); this.reset(); }
  reset() { this.seen = []; this.open = null; this.high = 0; this.lastFace = null; }
  // during the countdown: the lower half of what we saw is what open looks like (they are allowed to blink then)
  learn(l, r, t) { this.lastFace = t; this.seen.push((l + r) / 2); }
  ready() { const s = [...this.seen].sort((a, b) => a - b), half = s.slice(0, Math.max(1, Math.ceil(s.length / 2))); this.open = s.length ? half.reduce((a, b) => a + b, 0) / half.length : 0.15; this.line = Math.min(this.ceiling, Math.max(this.floor, this.open + this.jump)); return this.line; }
  // 'open', 'blink' or 'gone'. l and r are null when there is no face in the picture
  feed(l, r, t) {
    if (l == null) { this.high = 0; return this.lastFace != null && t - this.lastFace > this.lostAfter ? 'gone' : 'open'; }
    this.lastFace = t; const s = (l + r) / 2, both = Math.min(l, r) > this.line * 0.8; // a wink is not a blink
    if (s > this.line && both) { this.high++; if (this.high >= 2 || s > this.line + 0.18) return 'blink'; } else this.high = 0;
    return 'open';
  }
}
// what the time says about you
export const verdict = (s, won) => (won ? 'It blinked first. You just outstared a falcon.' : s < 3 ? 'It wasn’t even trying yet.' : s < 8 ? 'A warm-up. Everyone blinks early the first time.' : s < 15 ? 'Not bad. It noticed you.' : s < 25 ? 'Strong. It had to concentrate.' : s < 40 ? 'Are you sure you’re human?' : 'So close. It was about to give up.');
export const taunt = (s) => (s < 5 ? '' : s < 10 ? 'Easy so far.' : s < 17 ? 'It’s coming closer.' : s < 25 ? 'Your eyes are dry. Its aren’t.' : s < 34 ? 'It has a third eyelid, by the way.' : 'Don’t. You. Dare.');
