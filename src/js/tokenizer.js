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
