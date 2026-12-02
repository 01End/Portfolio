// ------------------------------------------------------------------
// About (the statement is read token by token as you scroll) and the
// Arabic token-tax interstitial. Both use the real o200k tokenizer
// once its chunk has loaded.
// ------------------------------------------------------------------
import { pieces, displayPieces, isRTL, countTokens, loadTokenizer, tokenizerReady } from './tokenizer.js';

const TAX_EN = 'I build machine learning systems from data to production.';
const TAX_AR = 'أبني أنظمة تعلّم الآلة من البيانات حتى الإنتاج.';

export function initStatement(text, reduced) {
  const el = document.getElementById('statement');
  const n = document.getElementById('ctx-n');
  const bar = document.getElementById('ctx-bar');
  let spans = [];
  let lit = -1;
  function build() {
    el.textContent = '';
    el.setAttribute('aria-label', text);
    spans = pieces(text).map((p) => { const s = document.createElement('span'); s.className = 't'; s.textContent = p.text; s.setAttribute('aria-hidden', 'true'); el.append(s); return s; });
    lit = -1;
    update();
  }
  function update() {
    if (!spans.length) return;
    const r = el.getBoundingClientRect();
    const p = reduced ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.35)));
    const k = Math.round(p * spans.length);
    if (k === lit) return;
    spans.forEach((s, i) => s.classList.toggle('on', i < k));
    if (k > lit && k > 0) { const h = spans[k - 1]; h.classList.add('hot'); setTimeout(() => h.classList.remove('hot'), 220); }
    lit = k;
    n.textContent = `read ${k} / ${spans.length} tokens`;
    bar.style.width = (k / spans.length) * 100 + '%';
  }
  build();
  loadTokenizer().then(build);
  window.addEventListener('scroll', update, { passive: true });
}

export function initTokenTax() {
  const fill = (box, text) => {
    box.replaceChildren();
    box.dir = isRTL(text) ? 'rtl' : 'ltr';
    try {
      displayPieces(pieces(text)).forEach((t) => {
        const s = document.createElement('span');
        // a token that is only whitespace would be an empty chip: show the whitespace
        if (t && !t.trim()) { s.textContent = t.replace(/ /g, '␣').replace(/\n/g, '↵').replace(/\t/g, '⇥'); s.className = 'ws'; }
        else s.textContent = t;
        box.append(s);
      });
    }
    catch { const s = document.createElement('span'); s.textContent = 'special token refused'; box.append(s); }
    return countTokens(text);
  };
  const tryIn = document.getElementById('try-in');
  function renderTry() {
    const n = fill(document.getElementById('try-t'), tryIn.value);
    document.getElementById('try-n').textContent = tokenizerReady() ? `${n} tokens · ${[...tryIn.value].length} chars` : 'tokenizer loading…';
  }
  function render() {
    const en = fill(document.getElementById('en-t'), TAX_EN);
    const ar = fill(document.getElementById('ar-t'), TAX_AR);
    document.getElementById('en-n').textContent = `${en} tokens`;
    document.getElementById('ar-n').textContent = `${ar} tokens`;
    document.getElementById('tax-x').textContent = tokenizerReady() ? (ar / en).toFixed(1) + '×' : '≈1.5×';
    renderTry();
  }
  tryIn.addEventListener('input', renderTry);
  render();
  loadTokenizer().then(render);
}
