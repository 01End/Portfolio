// ------------------------------------------------------------------
// One message, the whole page long. It starts as three dots (somebody is
// typing), opens into the name, and as you scroll it shrinks into the
// corner, where it is the assistant. At the end it comes back for you to
// write in. One shape does all of it: a rounded rectangle with one sharp
// corner, drawn as a ring of points on springs, so it gives when you touch
// it and swings when it moves.
// ------------------------------------------------------------------
import gsap from 'gsap';

const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const SIDE = 22, ROUND = 14, N = 4 * (SIDE + ROUND);

export function initBubble({ calm, isPhone }) {
  const svg = $('bub'), path = svg.querySelector('path'), dots = [...svg.querySelectorAll('circle')], group = svg.querySelector('g');
  const say = $('hero-in'), end = $('end-in'), btn = $('ask-open'), panel = $('ask');
  const S = { in: 0, open: 0 }; // the opening, and the panel
  const px = new Float32Array(N), py = new Float32Array(N), nx = new Float32Array(N), ny = new Float32Array(N), d = new Float32Array(N), v = new Float32Array(N), f = new Float32Array(N);
  let W = 0, H = 0, hero = null, dock = null, first = null, mx = -9999, my = -9999, awake = 60, lastY = 0, speed = 0, shown = '', colours = null, wag = 0, t = 0, calmed = false;

  // ---------- where it is ----------
  const box = (x, y, w, h, r, sharp) => ({ l: x, t: y, r: x + w, b: y + h, q: [r, r, sharp, r] });
  const big = (r) => { const w = r.right - r.left, h = r.bottom - r.top; return box(r.left, r.top, w, h, Math.min(w * 0.2, h * 0.27, 210), 0); };
  function measure() {
    W = document.documentElement.clientWidth; H = innerHeight; svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const was = say.style.transform; say.style.transform = 'none'; hero = big(say.getBoundingClientRect()); say.style.transform = was;
    const b = btn.getBoundingClientRect(); dock = box(b.left, b.top, b.width, b.height, b.width / 2, 7);
    const w = isPhone() ? 132 : 172, h = w * 0.56; first = box((W - w) / 2, (H - h) / 2, w, h, h / 2, 5);
    const css = getComputedStyle(document.documentElement); colours = gsap.utils.interpolate(css.getPropertyValue('--model').trim(), css.getPropertyValue('--card').trim());
    awake = 60;
  }
  const between = (a, b, k, kl = k, kt = k) => ({ l: mix(a.l, b.l, kl), t: mix(a.t, b.t, kt), r: mix(a.r, b.r, k), b: mix(a.b, b.b, k), q: a.q.map((x, i) => mix(x, b.q[i], k)) });

  function outline(o) {
    const w = o.r - o.l, h = o.b - o.t, q = o.q.map((x) => Math.min(x, w / 2, h / 2)); let i = 0;
    const put = (x, y, a, b) => { px[i] = x; py[i] = y; nx[i] = a; ny[i] = b; i++; };
    const side = (x0, y0, x1, y1, a, b) => { for (let k = 0; k < SIDE; k++) { const u = (k + 0.5) / SIDE; put(mix(x0, x1, u), mix(y0, y1, u), a, b); } };
    const turn = (cx, cy, r, from) => { for (let k = 0; k < ROUND; k++) { const a = from + (r < 12 ? 0.5 : (k + 0.5) / ROUND) * (Math.PI / 2), c = Math.cos(a), s = Math.sin(a); put(cx + c * r, cy + s * r, c, s); } };
    side(o.l + q[0], o.t, o.r - q[1], o.t, 0, -1); turn(o.r - q[1], o.t + q[1], q[1], -Math.PI / 2);
    side(o.r, o.t + q[1], o.r, o.b - q[2], 1, 0); turn(o.r - q[2], o.b - q[2], q[2], 0);
    side(o.r - q[2], o.b, o.l + q[3], o.b, 0, 1); turn(o.l + q[3], o.b - q[3], q[3], Math.PI / 2);
    side(o.l, o.b - q[3], o.l, o.t + q[0], -1, 0); turn(o.l + q[0], o.t + q[0], q[0], Math.PI);
  }

  // ---------- one frame ----------
  function frame(_, ms) {
    const y = scrollY, dt = Math.min(0.034, ms / 1000); t += dt;
    speed += ((y - lastY) / Math.max(dt, 0.008) - speed) * 0.25; if (y !== lastY) awake = 50; lastY = y;
    const k = clamp(y / (H * 0.8)), er = end.getBoundingClientRect(), u = clamp((H * 1.02 - er.top) / (H * 0.8)), alive = k < 0.98 || u > 0.01 || S.in < 1;
    if (!alive && !awake && S.open === 0 && calmed) return; // it only rests once it has stopped swinging
    if (awake) awake--;
    const e = smooth(k);
    let o = S.in < 1 ? between(first, hero, S.in) : hero;
    if (k > 0) o = between(o, dock, e, clamp(e * 1.12), e ** 1.12);
    if (u > 0) { const g = smooth(u); o = between(o, big(er), g, clamp(g * 1.1), g); }
    if (S.open > 0) o = between(o, panelBox(), S.open);
    outline(o);

    const w = o.r - o.l, h = o.b - o.t, size = Math.min(1, h / 420), breath = (size < 0.3 ? 0 : 1.7) * (1 - S.open), reach = 60 + 110 * size, swing = clamp(speed * 0.01, -26, 26) * size * size, inside = mx > o.l && mx < o.r && my > o.t && my < o.b;
    for (let step = 0; step < 2; step++) {
      for (let i = 0; i < N; i++) {
        const a = d[(i + N - 1) % N], b = d[(i + 1) % N];
        let to = Math.sin(t * 1.1 + (i / N) * Math.PI * 4) * breath + Math.sin(t * 0.7 - (i / N) * Math.PI * 6) * breath * 0.6 + ny[i] * swing;
        if (S.open < 0.02) { const far = Math.hypot(px[i] - mx, py[i] - my); if (far < reach) { const n = (1 - far / reach) ** 2; to += (inside ? 1 : -0.4) * n * (12 + 46 * size); } }
        f[i] = (to - d[i]) * 190 + (a + b - 2 * d[i]) * 620 - v[i] * 14;
      }
      for (let i = 0; i < N; i++) { v[i] += (f[i] * dt) / 2; d[i] += (v[i] * dt) / 2; }
    }
    // the sharp corner moves as one
    const c0 = 2 * SIDE + ROUND, sharp = o.q[2] < 12; if (sharp) { let m = 0, n = 0; for (let k = 0; k < ROUND; k++) { m += d[c0 + k]; n += v[c0 + k]; } for (let k = 0; k < ROUND; k++) { d[c0 + k] = m / ROUND; v[c0 + k] = n / ROUND; } }
    let most = 0; for (let i = 0; i < N; i++) most = Math.max(most, Math.abs(d[i]), Math.abs(v[i]) * 0.1); calmed = most < 0.25;
    // through the middles, so it is smooth; where points lie on top of each other the corner stays sharp
    const X = (i) => px[i % N] + nx[i % N] * d[i % N], Y = (i) => py[i % N] + ny[i % N] * d[i % N];
    let s = `M${((X(0) + X(N - 1)) / 2).toFixed(1)} ${((Y(0) + Y(N - 1)) / 2).toFixed(1)}`;
    for (let i = 0; i < N; i++) s += `Q${X(i).toFixed(1)} ${Y(i).toFixed(1)} ${((X(i) + X(i + 1)) / 2).toFixed(1)} ${((Y(i) + Y(i + 1)) / 2).toFixed(1)}`;
    path.setAttribute('d', `${s}Z`); path.setAttribute('fill', S.open > 0 ? colours(clamp(S.open * 1.6)) : 'var(--model)');

    // the three dots: only when it is small
    const see = Math.max(1 - clamp(S.in * 6), clamp((k - 0.74) / 0.18)) * (1 - clamp(u * 6)) * (1 - clamp(S.open * 5)), z = Math.min(1, w / 172);
    group.style.opacity = see.toFixed(2);
    if (see > 0) dots.forEach((c, i) => { const up = Math.max(0, Math.sin(t * 7.5 - i * 0.85)) * (S.in < 0.02 ? 13 : wag * 13); c.setAttribute('cx', (o.l + w / 2 + (i - 1) * 37 * z).toFixed(1)); c.setAttribute('cy', (o.t + h / 2 + 4 * z - up * z).toFixed(1)); c.setAttribute('r', (10.5 * z).toFixed(1)); });

    // the words inside go along, and are gone before they are too small to read
    if (S.in >= 1 || k > 0) {
      const W0 = hero.r - hero.l, H0 = hero.b - hero.t, z0 = Math.min(w / W0, h / H0), gone = k > 0.97 || u > 0;
      say.style.transform = k > 0 ? `translate(${((o.l + o.r) / 2 - (hero.l + hero.r) / 2).toFixed(1)}px,${((o.t + o.b) / 2 - (hero.t + hero.b) / 2).toFixed(1)}px) scale(${z0.toFixed(4)})` : '';
      say.style.opacity = k > 0 ? String(clamp((z0 - 0.3) / 0.3)) : '1'; // at the very top the name stays when its message leaves to answer you
      say.style.visibility = gone ? 'hidden' : '';
    }
    const now = S.open > 0 ? 'panel' : u > 0.35 ? 'end' : k > 0.86 ? 'dock' : 'hero';
    if (now !== shown) { shown = now; btn.classList.toggle('on', now === 'dock' || now === 'panel'); end.classList.toggle('on', now === 'end' || u > 0.35); svg.classList.toggle('top', now === 'panel'); }
  }
  let held = null;
  const panelBox = () => { const r = panel.getBoundingClientRect(); return (held = r.width ? box(r.left, r.top, r.width, r.height, Math.min(38, W * 0.08), 7) : held || dock); };

  if (calm) { // nothing moves: the shapes are plain boxes (site.css), and the bubble is there between the first message and the last
    end.classList.add('on');
    const see = () => btn.classList.toggle('on', scrollY > innerHeight * 0.5 && end.getBoundingClientRect().top > innerHeight * 0.6); see(); window.addEventListener('scroll', see, { passive: true });
    return { open(done) { done?.(); }, close(done) { done?.(); }, start(done) { done?.(); }, wag() {}, wake() {}, nudge() {}, get ready() { return true; } };
  }
  measure(); lastY = scrollY;
  gsap.ticker.add(frame);
  let later = 0; window.addEventListener('resize', () => { measure(); clearTimeout(later); later = setTimeout(measure, 250); });
  window.addEventListener('lookchange', () => { measure(); });
  document.fonts?.ready.then(measure);
  window.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; mx = e.clientX; my = e.clientY; if (dock && Math.hypot(mx - dock.l, my - dock.t) < 260) awake = 40; }, { passive: true });
  window.addEventListener('pointerdown', (e) => { // a tap goes through it like a stone through water
    awake = 80; if (S.open > 0.02) return;
    for (let i = 0; i < N; i++) { const far = Math.hypot(px[i] - e.clientX, py[i] - e.clientY); if (far < 320) v[i] -= (1 - far / 320) * 420; }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { mx = my = -9999; });

  return {
    // three dots, then the message
    start(words) {
      if (scrollY > H * 0.3) { S.in = 1; words(0); return; }
      gsap.timeline().to(S, { in: 1, duration: 1.15, ease: 'elastic.out(0.85, 0.75)', onStart: () => { for (let i = 0; i < N; i++) v[i] += 260 * Math.sin(i * 0.4); } }, 0.85).add(() => words(1), 1.02);
    },
    open(done) { gsap.killTweensOf(S, 'open'); gsap.to(S, { open: 1, duration: 0.62, ease: 'expo.out', onStart: () => { for (let i = 0; i < N; i++) v[i] += 200; } }); gsap.delayedCall(0.16, () => done?.()); },
    close(done) { gsap.killTweensOf(S, 'open'); gsap.to(S, { open: 0, duration: 0.42, ease: 'power3.inOut', onComplete: () => { awake = 60; done?.(); } }); },
    wag(on) { gsap.to({ x: wag }, { x: on ? 1 : 0, duration: 0.3, onUpdate() { wag = this.targets()[0].x; awake = 30; } }); if (on) awake = 400; },
    wake() { awake = 60; },
    nudge(power = 1) { awake = 60; const at = Math.random() * N; for (let i = 0; i < N; i++) v[i] += 150 * power * Math.cos(((i - at) / N) * Math.PI * 2); },
    get ready() { return S.in >= 1; },
  };
}
