// ------------------------------------------------------------------
// The real o200k_base BPE tokenizer (the GPT-4o vocabulary), loaded
// lazily as its own chunk after first paint — it is about 2 MB.
// Until it arrives, callers get word-level pieces and rough counts.
// ------------------------------------------------------------------
let TOK = null;
let loading = null;

export function loadTokenizer() {
  if (!loading) {
    loading = import('gpt-tokenizer/encoding/o200k_base')
      .then((m) => (TOK = m))
      .catch(() => null);
  }
  return loading;
}

export const tokenizerReady = () => !!TOK;

const FFFD = String.fromCharCode(0xfffd);

// Split text into displayable tokens. Byte-level fragments (parts of one
// emoji or Arabic letter) are merged until they decode to real characters.
export function pieces(text) {
  if (!TOK) return (text.match(/\s*\S+/g) || []).map((t) => ({ text: t, ids: [] }));
  const ids = TOK.encode(text);
  const out = [];
  let prev = '';
  let pend = [];
  for (let i = 0; i < ids.length; i++) {
    pend.push(ids[i]);
    const cur = TOK.decode(ids.slice(0, i + 1));
    if (cur.endsWith(FFFD) && i < ids.length - 1) continue;
    out.push({ text: cur.slice(prev.length), ids: pend });
    pend = [];
    prev = cur;
  }
  return out;
}

export function countTokens(text) {
  if (TOK) {
    try {
      return TOK.encode(text).length;
    } catch {
      /* text contains a special control token */
    }
  }
  return (text.match(/[A-Za-z]+|[0-9]{1,3}|[^\sA-Za-z0-9]|\s+(?=\S)/g) || []).length;
}

// ---------- displaying tokens of joined scripts ----------
// Arabic letters change shape by position. When a token boundary falls inside a
// word, each chip shows its piece in isolation, which breaks the joins (and a
// token that starts with a mark like shadda has nothing to sit on). A tatweel
// (U+0640) on the cut edge shows the connection the way Arabic typesetters do —
// only after letters that really join to the next one.
const TATWEEL = 'ـ';
const ARABIC_LETTER = /[ؠ-يٮ-ۓۺ-ۿ]/;
const ARABIC_MARK = /[ً-ٰٟۖ-ۭ]/;
const RIGHT_JOINING = new Set('ءآأؤإاةدذرزوٱ');
const lastLetter = (s) => { for (let i = s.length - 1; i >= 0; i--) if (!ARABIC_MARK.test(s[i])) return s[i]; return ''; };
const joinsNext = (c) => ARABIC_LETTER.test(c) && !RIGHT_JOINING.has(c);

export function displayPieces(list) {
  return list.map((p, i) => {
    let t = p.text;
    const prev = i > 0 ? list[i - 1].text : '';
    const next = i < list.length - 1 ? list[i + 1].text : '';
    const startsMidWord = t.length && !/^\s/.test(t) && (ARABIC_LETTER.test(t[0]) || ARABIC_MARK.test(t[0]));
    if (startsMidWord && joinsNext(lastLetter(prev))) t = TATWEEL + t;
    const continues = next.length && !/^\s/.test(next) && (ARABIC_LETTER.test(next[0]) || ARABIC_MARK.test(next[0]));
    if (continues && joinsNext(lastLetter(t))) t += TATWEEL;
    return t;
  });
}

// Text direction from the first strong character (Hebrew/Arabic block vs Latin).
export function isRTL(text) {
  const m = /[A-Za-z\u00C0-\u024F]|[\u0590-\u08FF]/.exec(text);
  return !!m && /[\u0590-\u08FF]/.test(m[0]);
}
