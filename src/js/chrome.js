// ------------------------------------------------------------------
// Page chrome: custom cursor, scroll progress ("epoch"), solid nav
// after the stage, and the floating "Ask my AI" button.
// ------------------------------------------------------------------
const lerp = (a, b, t) => a + (b - a) * t;

export function initCursor() {
  if (!matchMedia('(pointer: fine)').matches) return;
  const c = document.getElementById('cursor');
  const d = document.getElementById('cursor-dot');
  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  window.addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; d.style.transform = `translate(${x}px,${y}px)`; }, { passive: true });
  const loop = () => { cx = lerp(cx, x, 0.18); cy = lerp(cy, y, 0.18); c.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); };
  loop();
  const hot = (e) => e.target.closest?.('[data-hover], a, button');
  document.addEventListener('pointerover', (e) => { if (hot(e)) c.classList.add('big'); });
  document.addEventListener('pointerout', (e) => { if (hot(e)) c.classList.remove('big'); });
}

export function initScrollChrome() {
  const bar = document.getElementById('progress');
  const nav = document.getElementById('nav');
  const fab = document.getElementById('fab');
  const hud = document.getElementById('hud-r');
  const stage = document.getElementById('stage');
  const ask = document.getElementById('ask');
  function update() {
    const max = document.documentElement.scrollHeight - innerHeight;
    const y = window.scrollY;
    const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
    bar.style.transform = `scaleX(${p})`;
    hud.textContent = `epoch ${String(Math.round(p * 100)).padStart(3, '0')}/100`;
    nav.classList.toggle('solid', y > stage.offsetHeight - innerHeight * 0.4);
    const a = ask.getBoundingClientRect();
    fab.classList.toggle('hide', y < stage.offsetHeight - innerHeight * 0.5 || (a.top < innerHeight && a.bottom > 0) || y > max - 160);
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}
