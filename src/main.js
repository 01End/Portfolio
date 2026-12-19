// fonts (self-hosted — zero external requests)
import '@fontsource/archivo-black';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css'; // Arabic token chips: real shaping on every OS

// styles
import './styles/base.css';
import './styles/components.css';
import './styles/sections.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { site } from './data/site.js';
import { projects } from './data/projects.js';
import { evalSet } from './data/eval.js';

import { renderContent } from './js/content.js';
import { initSmoothScroll } from './js/smooth-scroll.js';
import { initCursor, initScrollChrome } from './js/chrome.js';
import { initScrollbar } from './js/scrollbar.js';
import { runIntro } from './js/intro.js';
import { createHeroName, fitDisplay } from './js/name.js';
import { initStage } from './js/stage.js';
import { initWork } from './js/work.js';
import { initSee } from './js/see.js';
import { initCamUI } from './js/camui.js';
import { initRecruiter } from './js/recruiter.js';
import { cam } from './js/camera.js';
import { initStatement, initTokenTax } from './js/tokens.js';
import { initAsk } from './js/ask.js';
import { initReveals } from './js/reveals.js';
import { buildKnowledge, nameWords } from './js/knowledge.js';
import { loadTokenizer, pieces } from './js/tokenizer.js';

// The full motion experience plays for everyone by default; ?motion=0 gives
// the static version (no intro, no smooth scroll, no reveals).
const reduced = new URLSearchParams(location.search).get('motion') === '0';
const finePointer = matchMedia('(pointer: fine)').matches;

// The sticky stage changes page height after load; always open at the top.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

renderContent(site);
const { lenis } = initSmoothScroll(reduced);
initCursor();
initScrollChrome();

const heroName = createHeroName(site, { finePointer });
const relayout = () => { heroName.layout(); fitDisplay(); ScrollTrigger.refresh(); };
heroName.layout();
fitDisplay();
window.addEventListener('resize', () => requestAnimationFrame(relayout));
document.fonts?.ready.then(relayout);

// 1 = the camera starts inside the network; the intro pulls it back out through the name
const zoom = { v: reduced ? 0 : 1 };
initStage({ heroName, zoom, reduced });
// raising your hand on camera scrolls to the questions
const scrollToId = (id) => { const el = document.getElementById(id); if (lenis) lenis.scrollTo(el, { offset: -10 }); else el.scrollIntoView({ behavior: 'smooth' }); };
initSee({ projects, reduced });
initCamUI({ email: site.email, scrollToId });
const eyeBtn = document.getElementById('eye-btn');
eyeBtn?.addEventListener('click', () => (cam.state === 'on' ? cam.stop() : cam.start()));
cam.on((type) => {
  if (type !== 'state' || !eyeBtn) return;
  eyeBtn.querySelector('span').textContent = cam.state === 'on' ? '👁 Stop looking' : cam.state === 'loading' ? 'Starting…' : '👁 Look through my name';
});
initWork(projects, site, { reduced });
initStatement(site.statement, reduced);
initTokenTax();
const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
initAsk({ passages: buildKnowledge(site, projects), evalSet, name, endpoint: site.askEndpoint, reduced, ignore: nameWords(site) });
initReveals(reduced);
initRecruiter({ site, projects });
initScrollbar(lenis);

// the tagline streams in token by token, like a model writing it
async function streamTagline() {
  const box = document.getElementById('tagline');
  await Promise.race([loadTokenizer(), new Promise((r) => setTimeout(r, 900))]);
  box.textContent = '';
  for (const p of pieces(site.tagline)) {
    const s = document.createElement('span');
    s.className = 'tk new';
    s.textContent = p.text;
    box.append(s);
    setTimeout(() => s.classList.remove('new'), 60);
    await new Promise((r) => setTimeout(r, 34 + Math.random() * 40));
  }
}

runIntro({ reduced, lenis }).then(() => {
  if (reduced) { loadTokenizer(); return; }
  gsap.to(zoom, { v: 0, duration: 2.1, ease: 'expo.inOut' });
  gsap.from('.role, .tagline, .ctas > *', { y: 24, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.06, delay: 1.3 });
  streamTagline();
  ScrollTrigger.refresh();
});
