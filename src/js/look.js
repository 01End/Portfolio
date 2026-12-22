// ------------------------------------------------------------------
// Two looks. "light": the network and the lab stay black, the work moves
// to paper. "dark": everything stays black. The inline script in
// index.html sets the look before first paint; this wires the switch.
// ------------------------------------------------------------------
const root = document.documentElement;
export const look = () => (root.dataset.look === 'dark' ? 'dark' : 'light');

export function initLook() {
  const buttons = [...document.querySelectorAll('[data-look-switch]')];
  const paint = () => buttons.forEach((b) => {
    const dark = look() === 'dark';
    b.setAttribute('aria-pressed', String(dark));
    b.setAttribute('aria-label', dark ? 'Use the light look for my work' : 'Use the all-dark look');
    b.title = dark ? 'Light work, dark model' : 'All dark';
  });
  buttons.forEach((b) => b.addEventListener('click', () => {
    root.dataset.look = look() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('look', look()); } catch { /* private mode: the choice lasts for this visit */ }
    paint();
    window.dispatchEvent(new Event('lookchange'));
  }));
  paint();
}
