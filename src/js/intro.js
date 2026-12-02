// ------------------------------------------------------------------
// Intro: a glowing prompt box runs tokenize("<name>") and returns the
// real o200k token ids, then hands off to the hero. Click to skip.
// ------------------------------------------------------------------
import gsap from 'gsap';
import nameTokens from '../data/name-tokens.json';

export function runIntro({ reduced, lenis }) {
  const intro = document.getElementById('intro');
  return new Promise((resolve) => {
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      intro.classList.add('gone');
      gsap.to(intro, { opacity: 0, duration: reduced ? 0 : 0.7, ease: 'power2.out', onComplete: () => intro.remove() });
      lenis?.start();
      resolve();
    };
    if (reduced) { intro.remove(); resolve(); return; }
    intro.hidden = false;
    lenis?.stop();
    document.getElementById('intro-skip').addEventListener('click', end);
    intro.addEventListener('click', end);
    setTimeout(end, 5000); // hard cap: a slow device must never get stuck behind the intro

    const l1 = document.getElementById('intro-l1');
    const l2 = document.getElementById('intro-l2');
    const caret = document.createElement('span');
    caret.className = 'caret';
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const cmd = `> tokenize("${nameTokens.text}")`;
    (async () => {
      await wait(350);
      for (let i = 1; i <= cmd.length && !done; i++) { l1.textContent = cmd.slice(0, i); l1.append(caret); await wait(26); }
      await wait(260);
      if (done) return;
      l1.textContent = cmd;
      l2.textContent = '[';
      for (let k = 0; k < nameTokens.tokens.length && !done; k++) { l2.textContent += (k ? ', ' : '') + nameTokens.tokens[k].id; await wait(170); }
      if (done) return;
      l2.textContent += ']';
      const note = document.createElement('span');
      note.className = 'dim';
      note.textContent = `   ${nameTokens.tokens.length} tokens · o200k_base`;
      l2.append(note);
      await wait(650);
      end();
    })();
  });
}
