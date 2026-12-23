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
const { lenis, scrollToHash, crossing } = initSmoothScroll(reduced);
const sheet = initSheet({ projects, site, lenis, reduced });
initWork({ projects, featured: featuredIds, openSheet: sheet.open });
const story = initStory({ projects, openSheet: sheet.open });

// the opening: a robot falls out of the sky that has never walked, and learns to while you watch
const note = document.getElementById('dune-note'), TAP = matchMedia('(hover: hover)').matches ? 'Click' : 'Tap';
const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'], many = (n) => n.toLocaleString('en-US');
function tell(type, { tries, walked, live }, count) {
  if (walked) note.setAttribute('aria-live', 'polite');
  note.textContent = !live ? `Nobody animated ${count > 1 ? 'these robots. They' : 'this robot. It'} learned to walk by trying, falling and trying again. ${TAP} the sand to drop another.`
    : !walked ? `${count > 1 ? 'They have never walked before. They are' : 'It has never walked before. It is'} learning right now, on your ${TAP === 'Tap' ? 'phone' : 'computer'}: ${many(tries)} tries so far.`
      : count > 1 ? `${NUM[count] || count} robots, one brain. What one learns, all of them know. ${many(tries)} tries so far.`
        : `It taught itself to walk in ${many(walked)} tries, just now, on your ${TAP === 'Tap' ? 'phone' : 'computer'}. ${TAP} the sand to drop another.`;
}
const dune = createDune({
  // where the words on the picture end, as shares of its width and height: the robots keep out from behind them
  words() { // laid out, not as they look while they slide in
    const at = (id) => { let e = document.getElementById(id), x = e.offsetWidth, y = e.offsetHeight; for (; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; }, p = at('tagline'), b = at('hero-ctas');
    return [p[0] / innerWidth, b[1] / document.getElementById('dune').clientHeight];
  },
  canvas: document.getElementById('dune'), reduced,
  onRobot: tell, onLost: () => noDune(),
});
const noDune = () => { document.documentElement.classList.add('no-dune'); note.textContent = ''; };
tell('', { tries: 0, walked: 0, live: !reduced }, reduced ? 3 : 1);
if (!dune) noDune();
initStage({ dune, reduced, story, projects });
initNav({ lenis, story });

// raising your hand on camera scrolls to the questions
initCamUI({ email: site.email, scrollToId: (id) => scrollToHash(`#${id}`) });
const eyeBtn = document.getElementById('eye-btn');
eyeBtn.addEventListener('click', () => (cam.state === 'on' ? cam.stop() : cam.start()));
cam.on((type) => { if (type === 'state') eyeBtn.querySelector('span').textContent = cam.state === 'on' ? 'Stop following my head' : cam.state === 'loading' ? 'Starting…' : 'Look around with my head'; });

initStatement(site.statement, reduced);
const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
// on Vercel the function sits next to the page; GitHub Pages asks the Vercel one; a dev server has none and quotes instead
const asks = !site.askEndpoint || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? null : (location.hostname.endsWith('.github.io') ? site.askHome : '') + site.askEndpoint;
initAsk({ passages: buildKnowledge(site, projects), evalSet, name, endpoint: asks, reduced, ignore: nameWords(site) });
const lab = { run: initRun({ reduced }), sums: initSums({ reduced }), name: initYourName({ reduced }) };
initReveals(reduced);
initRecruiter({ site, projects, openSheet: sheet.open, lenis });
initScrollbar(lenis);
if (import.meta.env.DEV) Object.assign(window, { __lab: lab, __dune: dune, __crossing: crossing });

// Dark, then something falls out of the sky, burning. Your eyes find the name, the
// moon rises over the dunes, and the robot in the crater tries to stand up.
const words = '.hero-say > *, .hero-note';
if (!reduced) gsap.set(words, { y: 18, opacity: 0 });
let shown = reduced;
const showWords = () => { if (shown) return; shown = true; gsap.to(words, { y: 0, opacity: 1, duration: 1.2, ease: 'power3.out', stagger: 0.1 }); };
if (dune) {
  if (!reduced) Object.assign(dune.M, { rise: 0, open: 0 });
  dune.start().then(() => {
    if (reduced) return;
    gsap.to(dune.M, { open: 1, duration: 0.9, ease: 'power1.out' });
    gsap.delayedCall(0.45, () => dune.begin(performance.now() / 1000));
    gsap.to(dune.M, { crater: 1, duration: 0.3, delay: 1.7 });
    gsap.delayedCall(1.75, showWords);
    gsap.to(dune.M, { rise: 1, duration: 4, ease: 'power2.inOut', delay: 2.5 });
  }).catch((e) => { if (import.meta.env.DEV) console.error(e); noDune(); showWords(); });
}
setTimeout(showWords, dune ? 3200 : 100); // whatever happens to the desert, the name does not wait for it
loadTokenizer();
sheet.read(); // …/#work/<id> opens that write-up
window.addEventListener('resize', () => ScrollTrigger.refresh());
document.fonts?.ready.then(() => ScrollTrigger.refresh());
