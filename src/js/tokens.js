// About: the statement is read token by token as you scroll, with the real
// o200k tokenizer once its chunk has loaded.
import { pieces, loadTokenizer, tokenizerReady } from './tokenizer.js';

export function initStatement(text, reduced) {
  const box = document.getElementById('statement'), n = document.getElementById('ctx-n');
  let spans = [], lit = -1;
  function build() {
    box.textContent = '';
    const all = document.createElement('span'); all.className = 'sr-only'; all.textContent = text; box.append(all);
    const parts = pieces(text);
    spans = parts.map((p, i) => {
      const s = document.createElement('span'); s.className = 't'; s.textContent = p.text; s.setAttribute('aria-hidden', 'true'); box.append(s);
      if (/[.!?]$/.test(p.text) && i < parts.length - 1) box.append(document.createElement('br')); // every sentence on a line of its own
      return s;
    });
    lit = -1; update();
  }
  function update() {
    if (!spans.length) return;
    const r = box.getBoundingClientRect();
    const p = reduced ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.3)));
    const k = Math.round(p * spans.length);
    if (k === lit) return;
    spans.forEach((s, i) => s.classList.toggle('on', i < k));
    if (k > lit && k > 0) { const h = spans[k - 1]; h.classList.add('hot'); setTimeout(() => h.classList.remove('hot'), 220); }
    lit = k;
    n.textContent = tokenizerReady() ? `${k} of ${spans.length} tokens read` : '';
  }
  build();
  loadTokenizer().then(build);
  window.addEventListener('scroll', update, { passive: true });
}
