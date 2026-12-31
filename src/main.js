// The front page. Everything it says comes from src/data; the ML experiments live on lab.html (src/lab.js).
import '@fontsource-variable/google-sans-flex/rond.css'; // weight and roundness
import '@fontsource-variable/google-sans-code/index.css';
import '@fontsource-variable/alexandria/index.css'; // Arabic
import '@fontsource-variable/caveat/index.css'; // the vaccine booklet's handwriting
import '@fontsource/aref-ruqaa/arabic-700.css';
import './styles/site.css';
import './styles/shared.css';
import './styles/panels.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import { site } from './data/site.js';
import { projects } from './data/projects.js';
import { evalSet } from './data/eval.js';
import { buildIndex, buildKnowledge, nameWords } from './js/knowledge.js';
import { initLook } from './js/look.js';
import { initSheet } from './js/sheet.js';
import { initRecruiter } from './js/recruiter.js';
import { phone } from './js/drawer.js';
import { initBubble } from './site/bubble.js';
import { initType, initName } from './site/type.js';
import { initRun } from './site/run.js';
import { initFind } from './site/find.js';
import { initBook } from './site/book.js';
import { initTests } from './site/tests.js';
import { initAsk } from './site/ask.js';
import { renderParts, initBar } from './site/parts.js';

gsap.registerPlugin(ScrollTrigger);
// ?motion=0 gives the still version, and so does a system that asks for less motion
const calm = new URLSearchParams(location.search).get('motion') === '0' || matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('still', calm);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);
const isPhone = () => phone.matches;

initLook();
const lenis = calm ? null : new Lenis({ lerp: 0.1, smoothWheel: true });
if (lenis) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
const sheet = initSheet({ projects, site, lenis, reduced: calm, calm });
renderParts({ site, projects, openSheet: sheet.open, nudge: () => bubble.nudge(0.8) });
initRecruiter({ site, projects, openSheet: sheet.open, lenis, reduced: calm });

function goTo(id) {
  if (id === 'lab') { location.href = './lab.html'; return; }
  const n = id === 'top' ? null : document.getElementById(id), y = n ? scrollY + n.getBoundingClientRect().top : 0;
  if (lenis) lenis.scrollTo(y, { duration: Math.min(2.2, 0.9 + Math.abs(y - scrollY) / 6000), force: true, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) }); else window.scrollTo(0, y);
}
document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a || a.getAttribute('href').length < 2) return; e.preventDefault(); goTo(a.getAttribute('href').slice(1)); });

const passages = buildKnowledge(site, projects), index = buildIndex(passages, { ignore: nameWords(site) });
initRun({ calm, openSheet: sheet.open });
initFind({ calm, openSheet: sheet.open });
initBook({ calm, openSheet: sheet.open });
initTests({ calm, index, evalSet, passages });

const bubble = initBubble({ calm, isPhone }), name = initName({ calm, h1: document.getElementById('hero-h1') });
// what somebody standing here is likely to wonder
const HINTS = { work: 'How does he stop the model from inventing prices?', find: 'Has he built search in Arabic?', book: 'How does he read the vaccine booklets?', tests: 'How does this site’s search work?', more: 'Does he use AI coding agents?', about: 'Where does he work now?', lab: 'Show me the lab', contact: 'Is he looking for a job?' };
const hint = () => { let h = HINTS.work; Object.entries(HINTS).forEach(([id, q]) => { if (document.getElementById(id).getBoundingClientRect().top < innerHeight * 0.5) h = q; }); return h; };
// on Vercel the function sits next to the page; GitHub Pages asks the Vercel one; a dev server has none and quotes instead
const endpoint = !site.askEndpoint || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? null : (location.hostname.endsWith('.github.io') ? site.askHome : '') + site.askEndpoint;
const ask = initAsk({ index, passages, projects, name: 'Ahmed Khaled', endpoint, bubble, calm, isPhone, openSheet: sheet.open, goTo, hint });
initBar({ calm });
initType({ calm });

// the opening
if (!calm) {
  const side = document.querySelectorAll('.hero-side > *'); gsap.set('#hero-h1 .hl', { opacity: 0 }); gsap.set(side, { opacity: 0, y: 26 }); gsap.set('.nav-in > *', { y: -90 });
  (document.fonts?.ready || Promise.resolve()).then(() => bubble.start((slow) => {
    name.rise(slow); gsap.to(side, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.09, delay: slow ? 0.4 : 0, clearProps: 'transform,opacity' }); gsap.to('.nav-in > *', { y: 0, duration: 0.8, ease: 'back.out(1.5)', stagger: 0.07, delay: slow ? 0.65 : 0, clearProps: 'transform' });
  }));
}
sheet.read(); // …/#work/<id> opens that write-up
if (/^#(network|earth|sums|your-name)$/.test(location.hash)) location.replace(`./lab.html${location.hash}`); // these moved
if (location.hash === '#ask') setTimeout(() => ask.open(), calm ? 0 : 2400); // the lab sends you here
if (/^#(work|find|book|tests|more|about|contact)$/.test(location.hash)) setTimeout(() => goTo(location.hash.slice(1)), 60);
window.addEventListener('load', () => ScrollTrigger.refresh());
