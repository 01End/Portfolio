// The lab, a page of its own: robots that learn to walk, the network inside one of them, and three experiments.
import '@fontsource-variable/google-sans-flex/rond.css';
import '@fontsource-variable/google-sans-code/index.css';
import '@fontsource-variable/alexandria/index.css'; // Arabic
// the lettering styles for a name: only fetched when a visitor picks one
import '@fontsource-variable/reem-kufi';
import '@fontsource/aref-ruqaa/arabic-700.css';
import '@fontsource/amiri/arabic-700.css';

import './styles/base.css';
import './styles/stage.css';
import './styles/lab.css';
import './styles/panels.css';
import './styles/phone.css'; // it lays the page out again for one hand
import './styles/shared.css';
import './styles/lab-page.css'; // last: the front page's look over all of it

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { site } from './data/site.js';
import { initSmoothScroll } from './js/smooth-scroll.js';
import { initLook } from './js/look.js';
import { phone, sideways } from './js/drawer.js';
import { initLearning } from './js/learning.js';
import { createDune } from './js/dune.js';
import { initStage } from './js/stage.js';
import { initCamUI } from './js/camui.js';
import { cam } from './js/camera.js';
import { initReveals } from './js/reveals.js';
import { initRoom } from './js/lab/room.js';
import { initEarth } from './js/lab/earth.js';
import { initSums } from './js/lab/sums.js';
import { initYourName } from './js/lab/your-name.js';
import { initBar } from './site/parts.js';

// ?motion=0 gives the still version
const reduced = new URLSearchParams(location.search).get('motion') === '0';
document.documentElement.classList.toggle('still', reduced);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

initLook();
const { lenis, crossing } = initSmoothScroll(reduced);

// a robot falls out of the sky that has never walked, and learns to while you watch
const TAP = matchMedia('(hover: hover)').matches ? 'Click' : 'Tap';
const learning = initLearning({ reduced, lenis, tap: TAP });
const laid = (id) => { const e = document.getElementById(id), w = e.offsetWidth, h = e.offsetHeight; let x = 0, y = 0; for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { e, x, y, right: x + w, bottom: y + h }; }; // where it is on the page, whatever it is doing right now
const dune = createDune({
  // where the words on the picture end, as shares of its width and height: the robots keep out from behind them
  words() { // laid out, not as they look while they slide in
    const p = laid('tagline'), b = laid('hero-ctas'), h = document.getElementById('dune').clientHeight;
    if (phone.matches && !sideways()) { const n = laid('hero-h1'), size = parseFloat(getComputedStyle(n.e).fontSize); return [0, 0, (n.bottom - size * 0.42) / h, (p.y + 6) / h]; } // on a phone they stand between the title and the rest, a head into the last line
    return [p.right / innerWidth, b.bottom / h];
  },
  // on a phone the title is painted into the picture, letter by letter where the page has it
  title() {
    if (!phone.matches || sideways() || document.fonts?.status === 'loading') return null;
    const n = laid('hero-h1'), css = getComputedStyle(n.e), box = n.e.getBoundingClientRect(), letters = [], walk = document.createTreeWalker(n.e, NodeFilter.SHOW_TEXT), range = document.createRange(), size = parseFloat(css.fontSize), gap = parseFloat(css.letterSpacing) || 0;
    for (let t; (t = walk.nextNode());) for (let i = 0; i < t.length; i++) { if (!t.data[i].trim()) continue; range.setStart(t, i); range.setEnd(t, i + 1); const r = range.getBoundingClientRect(); if (r.width) letters.push({ c: t.data[i], x: n.x + r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }); }
    return letters.length ? { y: n.y - size * 0.12, h: n.bottom - n.y + size * 0.3, size, gap, weight: css.fontWeight, family: css.fontFamily, letters: letters.map((l) => ({ ...l, y: l.y + size * 0.12 })) } : null;
  },
  canvas: document.getElementById('dune'), reduced,
  onRobot: learning.tell, onLost: () => noDune(),
});
const noDune = () => { document.documentElement.classList.add('no-dune'); learning.quiet(); };
if (!dune) noDune();
initStage({ dune, reduced });
initBar({ calm: reduced, mark: false });

// raising your hand on camera is a question: the assistant is on the front page
initCamUI({ email: site.email, ask: () => { location.href = './#ask'; } });
const eyeBtn = document.getElementById('eye-btn');
eyeBtn.addEventListener('click', () => (cam.state === 'on' ? cam.stop() : cam.start()));
cam.on((type) => { if (type === 'state') eyeBtn.querySelector('span').textContent = cam.state === 'on' ? 'Stop following my head' : cam.state === 'loading' ? 'Starting…' : 'Look around with my head'; });

// on Vercel the function sits next to the page; GitHub Pages asks the Vercel one; a dev server has none
const endpoint = !site.askEndpoint || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? null : (location.hostname.endsWith('.github.io') ? site.askHome : '') + site.askEndpoint;
const lab = { earth: initEarth({ reduced, endpoint }), sums: initSums({ reduced }), name: initYourName({ reduced }) };
initRoom({ reduced });
initReveals(reduced);
if (import.meta.env.DEV) Object.assign(window, { __lab: lab, __dune: dune, __crossing: crossing });

// Dark, then something falls out of the sky, burning. Your eyes find the words, the
// moon rises over the dunes, and the robot tries to stand up.
const words = '.hero-say > *, .hero-note';
if (!reduced) gsap.set(words, { y: 18, opacity: 0 });
let shown = reduced;
const showWords = () => { if (shown) return; shown = true; if (dune) gsap.to(dune.M, { name: 1, duration: 1.6, ease: 'power2.out' }); gsap.to(words, { y: 0, opacity: 1, duration: 1.2, ease: 'power3.out', stagger: 0.1 }); };
if (dune) {
  if (!reduced) Object.assign(dune.M, { rise: 0, open: 0, name: 0 });
  dune.start().then(() => {
    if (reduced) return;
    gsap.to(dune.M, { open: 1, duration: 0.9, ease: 'power1.out' });
    gsap.delayedCall(0.45, () => dune.begin(performance.now() / 1000));
    gsap.delayedCall(1.75, showWords);
    gsap.to(dune.M, { rise: 1, duration: 4, ease: 'power2.inOut', delay: 2.5 });
  }).catch((e) => { if (import.meta.env.DEV) console.error(e); noDune(); showWords(); });
}
setTimeout(showWords, dune ? 3200 : 100); // whatever happens to the desert, the words do not wait for it
window.addEventListener('resize', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => { ScrollTrigger.refresh(); dune?.resize(); });
