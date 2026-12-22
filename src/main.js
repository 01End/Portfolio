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
import { createDune } from './js/dune.js';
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
// the static version (no moonrise, no smooth scroll, no reveals).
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

// the opening: the land under the network, and what a light dropped on it finds
const note = document.getElementById('dune-note'), pc = (v) => `${(v * 100).toFixed(1)}%`;
const dune = createDune({
  canvas: document.getElementById('dune'), reduced,
  onLand: (v) => {
    note.textContent = !v ? 'Your light stopped where no good network is. Training can get stuck like this too.'
      : v.live ? `Your light found the network on this page. It reads ${pc(v.acc)} of 10,000 unseen digits right.`
        : `Your light settled in another valley: the same network, trained from a different start. It reads ${pc(v.acc)} right.`;
  },
});
const noDune = () => { document.documentElement.classList.add('no-dune'); note.textContent = ''; };
note.textContent = `This desert is real data: the loss surface of the network on this page. ${matchMedia('(hover: hover)').matches ? 'Click' : 'Tap'} the sand and a light rolls downhill.`;
if (!dune) noDune();
initStage({ dune, reduced, story, projects });
initNav({ lenis, story });

// raising your hand on camera scrolls to the questions
const scrollToId = (id) => { const el = document.getElementById(id); if (lenis) lenis.scrollTo(el, { offset: -10 }); else el.scrollIntoView({ behavior: 'smooth' }); };
initCamUI({ email: site.email, scrollToId });
const eyeBtn = document.getElementById('eye-btn');
eyeBtn.addEventListener('click', () => (cam.state === 'on' ? cam.stop() : cam.start()));
cam.on((type) => { if (type === 'state') eyeBtn.querySelector('span').textContent = cam.state === 'on' ? 'Stop following my head' : cam.state === 'loading' ? 'Starting…' : 'Look around with my head'; });

initStatement(site.statement, reduced);
const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
initAsk({ passages: buildKnowledge(site, projects), evalSet, name, endpoint: site.askEndpoint, reduced, ignore: nameWords(site) });
const lab = { run: initRun({ reduced }), sums: initSums({ reduced }), name: initYourName({ reduced }) };
initReveals(reduced);
initRecruiter({ site, projects, openSheet: sheet.open, lenis });
initScrollbar(lenis);
if (import.meta.env.DEV) Object.assign(window, { __lab: lab, __dune: dune });

// The moon comes up over the sand, then a light starts down the slope.
if (dune) {
  if (!reduced) dune.M.rise = 0;
  dune.start().then(() => {
    if (reduced) return;
    gsap.to(dune.M, { rise: 1, duration: 2.8, ease: 'power2.inOut' });
    gsap.delayedCall(1.7, dune.begin);
  }).catch(noDune);
}
if (!reduced) gsap.from('.hero-say > *, .hero-note', { y: 18, opacity: 0, duration: 1.2, ease: 'power3.out', stagger: 0.1, delay: 1 });
loadTokenizer();
sheet.read(); // …/#work/<id> opens that write-up
window.addEventListener('resize', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => ScrollTrigger.refresh());
