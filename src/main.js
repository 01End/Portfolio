// fonts (self-hosted, no external requests)
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/alexandria'; // Arabic
// the lab's lettering styles: only fetched when a visitor picks one
import '@fontsource-variable/reem-kufi';
import '@fontsource/aref-ruqaa/arabic-700.css';
import '@fontsource/amiri/arabic-700.css';

import './styles/base.css';
import './styles/stage.css';
import './styles/work.css';
import './styles/ask.css';
import './styles/lab.css';
import './styles/phone.css'; // last: it lays the whole page out again for one hand

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { site } from './data/site.js';
import { projects } from './data/projects.js';
import { evalSet } from './data/eval.js';

import { renderContent } from './js/content.js';
import { initSmoothScroll } from './js/smooth-scroll.js';
import { initNav } from './js/chrome.js';
import { initLook } from './js/look.js';
import { phone, sideways } from './js/drawer.js';
import { initScrollbar } from './js/scrollbar.js';
import { initLearning } from './js/learning.js';
import { createDune } from './js/dune.js';
import { initStory, featuredIds } from './js/story.js';
import { initStage } from './js/stage.js';
import { initWork } from './js/work.js';
import { initSheet } from './js/sheet.js';
import { initCamUI } from './js/camui.js';
import { initRecruiter } from './js/recruiter.js';
import { cam } from './js/camera.js';
import { initSplit } from './js/split.js';
import { initCut } from './js/cut.js';
import { initName } from './js/name.js';
import { initAsk } from './js/ask.js';
import { initReveals } from './js/reveals.js';
import { buildKnowledge, nameWords } from './js/knowledge.js';
import { loadTokenizer } from './js/tokenizer.js';
import { initRoad } from './js/road.js';
import { initRoom } from './js/lab/room.js';
import { initEarth } from './js/lab/earth.js';
import { initSums } from './js/lab/sums.js';
import { initYourName } from './js/lab/your-name.js';

// The full motion experience plays for everyone by default; ?motion=0 gives
// the static version (no moonrise, no smooth scroll, no reveals).
const reduced = new URLSearchParams(location.search).get('motion') === '0';
document.documentElement.classList.toggle('still', reduced);
// the big scenes (the cut, the letters, the tokens, the flying covers) also stand down for a system that asks for less motion
const calm = reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;

// The sticky stage changes page height after load; always open at the top.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

renderContent(site);
initLook();
const { lenis, scrollToHash, crossing } = initSmoothScroll(reduced);
const sheet = initSheet({ projects, site, lenis, reduced, calm });
initWork({ projects, featured: featuredIds, openSheet: sheet.open, reduced });
initRoad({ site, projects, openSheet: sheet.open });
const story = initStory({ projects, openSheet: sheet.open });

// the opening: a robot falls out of the sky that has never walked, and learns to while you watch
const TAP = matchMedia('(hover: hover)').matches ? 'Click' : 'Tap';
const learning = initLearning({ reduced, lenis, tap: TAP });
const laid = (id) => { const e = document.getElementById(id), w = e.offsetWidth, h = e.offsetHeight; let x = 0, y = 0; for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { e, x, y, right: x + w, bottom: y + h }; }; // where it is on the page, whatever it is doing right now
const dune = createDune({
  // where the words on the picture end, as shares of its width and height: the robots keep out from behind them
  words() { // laid out, not as they look while they slide in
    const p = laid('tagline'), b = laid('hero-ctas'), h = document.getElementById('dune').clientHeight;
    if (phone.matches && !sideways()) { const n = laid('hero-h1'), size = parseFloat(getComputedStyle(n.e).fontSize); return [0, 0, (n.bottom - size * 0.42) / h, (p.y + 6) / h]; } // on a phone they stand between the name and the rest, a head into the last line
    return [p.right / innerWidth, b.bottom / h];
  },
  // on a phone the name is painted into the picture, letter by letter where the page has it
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
initStage({ dune, reduced, story, projects, letters: initName({ calm }) });
initNav({ story });

// raising your hand on camera scrolls to the questions
initCamUI({ email: site.email, scrollToId: (id) => scrollToHash(`#${id}`) });
const eyeBtn = document.getElementById('eye-btn');
eyeBtn.addEventListener('click', () => (cam.state === 'on' ? cam.stop() : cam.start()));
cam.on((type) => { if (type === 'state') eyeBtn.querySelector('span').textContent = cam.state === 'on' ? 'Stop following my head' : cam.state === 'loading' ? 'Starting…' : 'Look around with my head'; });

initSplit({ split: site.split, projects, openSheet: sheet.open });
initCut({ question: site.split.question, calm });
const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
// on Vercel the function sits next to the page; GitHub Pages asks the Vercel one; a dev server has none and quotes instead
const asks = !site.askEndpoint || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? null : (location.hostname.endsWith('.github.io') ? site.askHome : '') + site.askEndpoint;
initAsk({ passages: buildKnowledge(site, projects), evalSet, name, endpoint: asks, reduced, calm, ignore: nameWords(site) });
const lab = { earth: initEarth({ reduced, endpoint: asks }), sums: initSums({ reduced }), name: initYourName({ reduced }) };
initRoom({ reduced });
initReveals(reduced);
initRecruiter({ site, projects, openSheet: sheet.open, lenis, reduced });
initScrollbar(lenis);
if (import.meta.env.DEV) Object.assign(window, { __lab: lab, __dune: dune, __crossing: crossing });

// Dark, then something falls out of the sky, burning. Your eyes find the name, the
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
setTimeout(showWords, dune ? 3200 : 100); // whatever happens to the desert, the name does not wait for it
loadTokenizer();
sheet.read(); // …/#work/<id> opens that write-up
window.addEventListener('resize', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => { ScrollTrigger.refresh(); dune?.resize(); });
