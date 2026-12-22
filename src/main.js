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

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { site } from './data/site.js';
import { projects } from './data/projects.js';
import { evalSet } from './data/eval.js';

import { renderContent } from './js/content.js';
import { initSmoothScroll } from './js/smooth-scroll.js';
import { initNav } from './js/chrome.js';
import { initLook } from './js/look.js';
import { initScrollbar } from './js/scrollbar.js';
import { createTitle } from './js/title.js';
import { initStory, featuredIds } from './js/story.js';
import { initStage } from './js/stage.js';
import { initWork } from './js/work.js';
import { initSheet } from './js/sheet.js';
import { initCamUI } from './js/camui.js';
import { initRecruiter } from './js/recruiter.js';
import { cam } from './js/camera.js';
import { initStatement } from './js/tokens.js';
import { initAsk } from './js/ask.js';
import { initReveals } from './js/reveals.js';
import { buildKnowledge, nameWords } from './js/knowledge.js';
import { loadTokenizer } from './js/tokenizer.js';
import { initRun } from './js/lab/run.js';
import { initSums } from './js/lab/sums.js';
import { initYourName } from './js/lab/your-name.js';

// The full motion experience plays for everyone by default; ?motion=0 gives
// the static version (no sunrise, no smooth scroll, no reveals).
const reduced = new URLSearchParams(location.search).get('motion') === '0';
document.documentElement.classList.toggle('still', reduced);

// The sticky stage changes page height after load; always open at the top.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

renderContent(site);
initLook();
const { lenis } = initSmoothScroll(reduced);
const sheet = initSheet({ projects, site, lenis, reduced });
initWork({ projects, featured: featuredIds, openSheet: sheet.open });
const story = initStory({ projects, openSheet: sheet.open });

// the opening: the name, a light behind it, and its shadow in the other script
const title = createTitle({ canvas: document.getElementById('title'), latin: [site.firstName, site.lastName].map((w) => w.toUpperCase()), arabic: [site.firstNameAr, site.lastNameAr], reduced });
document.documentElement.classList.toggle('no-title', !title);
initStage({ title, reduced, story, projects });
initNav({ lenis, story });

// raising your hand on camera scrolls to the questions
const scrollToId = (id) => { const el = document.getElementById(id); if (lenis) lenis.scrollTo(el, { offset: -10 }); else el.scrollIntoView({ behavior: 'smooth' }); };
initCamUI({ email: site.email, scrollToId });
const eyeBtn = document.getElementById('eye-btn');
eyeBtn.addEventListener('click', () => (cam.state === 'on' ? cam.stop() : cam.start()));
cam.on((type) => { if (type === 'state') eyeBtn.querySelector('span').textContent = cam.state === 'on' ? 'Stop following my head' : cam.state === 'loading' ? 'Starting…' : 'Move the light with my head'; });

initStatement(site.statement, reduced);
const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
initAsk({ passages: buildKnowledge(site, projects), evalSet, name, endpoint: site.askEndpoint, reduced, ignore: nameWords(site) });
const lab = { run: initRun({ reduced }), sums: initSums({ reduced }), name: initYourName({ reduced }) };
initReveals(reduced);
initRecruiter({ site, projects, openSheet: sheet.open, lenis });
initScrollbar(lenis);
if (import.meta.env.DEV) Object.assign(window, { __lab: lab, __title: title });

const swapBtn = document.getElementById('swap-btn');
swapBtn.hidden = !title;
swapBtn.addEventListener('click', () => { const on = swapBtn.getAttribute('aria-pressed') !== 'true'; swapBtn.setAttribute('aria-pressed', String(on)); gsap.to(title.M, { mix: on ? 1 : 0, duration: reduced ? 0 : 1.5, ease: 'power3.inOut' }); });

// The light comes up behind the name. The shadows start out long and in
// English; as they shorten they turn into Arabic.
if (title) {
  const { M } = title;
  if (!reduced) Object.assign(M, { rise: 0, cast: 0 });
  title.start().then(() => {
    if (reduced) return;
    gsap.to(M, { rise: 1, duration: 3.1, ease: 'power2.out' });
    gsap.to(M, { cast: 1, duration: 1.7, delay: 1.25, ease: 'power2.inOut' });
  }).catch(() => document.documentElement.classList.add('no-title'));
}
if (!reduced) gsap.from('.hero-say, .hero-do', { y: 26, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.12, delay: 0.9 });
loadTokenizer();
sheet.read(); // …/#work/<id> opens that write-up
window.addEventListener('resize', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => ScrollTrigger.refresh());
