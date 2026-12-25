// ------------------------------------------------------------------
// On phones the dialogs are sheets that come up from the bottom. This lets
// a finger pull one down again: from its top bar at any time, or from
// anywhere once its text is scrolled to the top. Let go early and it
// springs back.
// ------------------------------------------------------------------
export const phone = matchMedia('(max-width: 860px), (max-width: 960px) and (max-height: 480px)'); // the same in phone.css
export const sideways = () => phone.matches && innerWidth > innerHeight * 1.3;

export function drawer(dlg, { still = false } = {}) {
  let id = null, x0 = 0, y0 = 0, t0 = 0, dy = 0, speed = 0, // speed: pixels per millisecond, lately
     pulling = false, onBar = false, anim = null;
  const scroller = () => dlg.querySelector('[data-lenis-prevent]');
  const place = (v) => { dlg.style.transform = v ? `translateY(${v}px)` : ''; dlg.style.setProperty('--away', String(Math.min(1, v / dlg.offsetHeight))); };

  // every way of closing it ends in the same movement
  function shut() {
    if (!dlg.open || anim) return;
    if (still || !phone.matches) { dlg.close(); return; }
    anim = dlg.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(100%)' }], { duration: 260, easing: 'cubic-bezier(0.4, 0, 0.9, 0.6)', fill: 'forwards' });
    dlg.classList.add('leaving');
    anim.onfinish = () => { dlg.close(); };
  }
  dlg.addEventListener('close', () => { anim?.cancel(); anim = null; dy = 0; pulling = false; id = null; place(0); dlg.classList.remove('leaving'); });
  dlg.addEventListener('cancel', (e) => { if (phone.matches && !still) { e.preventDefault(); shut(); } }); // the phone's back gesture, or Escape

  dlg.addEventListener('touchstart', (e) => {
    if (!phone.matches || e.touches.length > 1 || anim) { id = null; return; }
    const t = e.touches[0]; id = t.identifier; x0 = t.clientX; y0 = t.clientY; t0 = e.timeStamp; dy = speed = 0; pulling = false;
    onBar = t.clientY - dlg.getBoundingClientRect().top < 64 && !e.target.closest('button, a');
  }, { passive: true });
  dlg.addEventListener('touchmove', (e) => {
    const t = [...e.touches].find((k) => k.identifier === id); if (!t) return;
    const y = t.clientY - y0, x = t.clientX - x0;
    if (!pulling) {
      if (Math.abs(y) < 6 && Math.abs(x) < 6) return;
      if (y <= 0 || Math.abs(x) > y || (!onBar && (scroller()?.scrollTop || 0) > 0)) { id = null; return; } // they are reading, not closing
      pulling = true; y0 = t.clientY; t0 = e.timeStamp;
    }
    if (e.cancelable) e.preventDefault();
    const was = dy; dy = Math.max(0, t.clientY - y0); speed += ((dy - was) / Math.max(1, e.timeStamp - t0) - speed) * 0.6; t0 = e.timeStamp; place(dy);
  }, { passive: false });
  const end = (e) => {
    if (id === null || !pulling) { id = null; return; }
    id = null; pulling = false;
    if (dy > dlg.offsetHeight * 0.28 || (dy > 40 && speed > 0.4 && e.timeStamp - t0 < 120)) { shut(); return; }
    const back = dlg.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    dy = 0; place(0); back.play();
  };
  dlg.addEventListener('touchend', end); dlg.addEventListener('touchcancel', end);
  return shut;
}
