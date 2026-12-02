// ------------------------------------------------------------------
// "Ask me" answer worker (Cloudflare Workers).
//
// The browser does retrieval and sends only { question, ids }. This
// worker looks those passage ids up in the site's own published
// knowledge.json, rebuilds the exact prompt the page shows (same
// buildPrompt as the site), and streams the answer back as plain text.
// It cannot be used as a general-purpose proxy: the only free text it
// accepts is a question of ≤300 characters.
//
// Models: Groq first (fast, generous free tier), OpenRouter as the
// fallback when Groq is rate-limited or down. Both speak the OpenAI
// chat-completions format, so one small streaming client covers both.
// ------------------------------------------------------------------
import { buildPrompt } from '../../src/js/knowledge.js';

const MAX_QUESTION = 300;
const MAX_PASSAGES = 4;
const MAX_TOKENS = 1024; // reasoning models spend part of this thinking
const KB_TTL_MS = 5 * 60 * 1000;
let kbCache = { at: 0, data: null };

export const PROVIDERS = {
  groq: {
    label: 'Groq',
    url: (env) => env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1/chat/completions',
    key: (env) => env.GROQ_API_KEY,
    model: (env) => env.GROQ_MODEL || 'openai/gpt-oss-120b',
    body: (model, env) => ({ max_completion_tokens: MAX_TOKENS, ...(/gpt-oss/.test(model) ? { reasoning_effort: env.REASONING_EFFORT || 'low' } : {}) }),
    headers: () => ({}),
  },
  openrouter: {
    label: 'OpenRouter',
    url: (env) => env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1/chat/completions',
    key: (env) => env.OPENROUTER_API_KEY,
    model: (env) => env.OPENROUTER_MODEL || 'openai/gpt-oss-120b:free',
    body: (model, env) => ({ max_tokens: MAX_TOKENS, ...(/gpt-oss/.test(model) ? { reasoning: { effort: env.REASONING_EFFORT || 'low' } } : {}) }),
    // optional attribution headers OpenRouter documents for apps
    headers: (env) => ({ 'HTTP-Referer': env.SITE_URL || '', 'X-Title': 'Ahmed Khaled portfolio' }),
  },
};

const corsHeaders = (env) => ({
  'access-control-allow-origin': env.ALLOWED_ORIGIN || '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-expose-headers': 'x-answered-by',
  'access-control-max-age': '86400',
  vary: 'origin',
});
const json = (body, status, cors) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

async function loadKnowledge(env) {
  if (kbCache.data && Date.now() - kbCache.at < KB_TTL_MS) return kbCache.data;
  const res = await fetch(new URL('knowledge.json', env.SITE_URL));
  if (!res.ok) throw new Error(`knowledge.json returned ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.passages)) throw new Error('knowledge.json has no passages');
  kbCache = { at: Date.now(), data };
  return data;
}

// Providers to try, in order, that actually have a key configured.
export function providerOrder(env) {
  const wanted = String(env.PROVIDERS || 'groq,openrouter').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return [...new Set(wanted)].filter((name) => PROVIDERS[name] && PROVIDERS[name].key(env));
}

// Start a streamed completion. Resolves once the provider has answered with
// headers, so a 429 / 5xx / auth error can still move on to the next provider.
async function open(name, env, prompt) {
  const p = PROVIDERS[name];
  const model = p.model(env);
  let res;
  try {
    res = await fetch(p.url(env), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key(env)}`, ...p.headers(env) },
      body: JSON.stringify({ model, stream: true, messages: [{ role: 'user', content: prompt }], ...p.body(model, env) }),
    });
  } catch {
    return { ok: false, status: 0 };
  }
  if (!res.ok || !res.body) { res.body?.cancel().catch(() => {}); return { ok: false, status: res.status }; }
  return { ok: true, res, via: `${model.replace(/:free$/, '')} via ${p.label}` };
}

// Server-sent events → answer text. Skips comment lines (OpenRouter sends
// ": OPENROUTER PROCESSING" keep-alives) and reasoning deltas; stops at [DONE]
// or at an error event.
export async function* textDeltas(body) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, '');
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue; // blank lines, ": comments", "event:" lines
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      let msg;
      try { msg = JSON.parse(data); } catch { continue; }
      if (msg.error) return;
      const t = msg.choices?.[0]?.delta?.content;
      if (t) yield t;
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'use POST' }, 405, cors);
    if (env.ALLOWED_ORIGIN && request.headers.get('origin') !== env.ALLOWED_ORIGIN) return json({ error: 'origin not allowed' }, 403, cors);

    if (env.ASK_LIMITER) {
      const { success } = await env.ASK_LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
      if (!success) return json({ error: 'too many questions, try again in a minute' }, 429, cors);
    }

    let body;
    try { body = await request.json(); } catch { return json({ error: 'body must be JSON' }, 400, cors); }
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, MAX_QUESTION) : '';
    const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((i) => typeof i === 'string'))].slice(0, MAX_PASSAGES) : [];
    if (!question || !ids.length) return json({ error: 'question and ids are required' }, 400, cors);

    let kb;
    try { kb = await loadKnowledge(env); } catch { return json({ error: 'knowledge base unavailable' }, 502, cors); }
    const byId = new Map(kb.passages.map((p) => [p.id, p]));
    const passages = ids.map((id) => byId.get(id));
    if (passages.some((p) => !p)) return json({ error: 'unknown passage id' }, 400, cors);
    const prompt = buildPrompt(kb.name, question, passages);

    const order = providerOrder(env);
    if (!order.length) return json({ error: 'worker is misconfigured' }, 500, cors);
    let started = null, lastStatus = 0;
    for (const name of order) {
      const r = await open(name, env, prompt);
      if (r.ok) { started = r; break; }
      lastStatus = r.status;
    }
    if (!started) {
      if (lastStatus === 429) return json({ error: 'model busy, try again shortly' }, 429, cors);
      if (lastStatus === 401 || lastStatus === 403) return json({ error: 'worker is misconfigured' }, 500, cors);
      return json({ error: 'model unavailable' }, 502, cors);
    }

    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const enc = new TextEncoder();
    const pump = (async () => {
      try {
        for await (const t of textDeltas(started.res.body)) await writer.write(enc.encode(t));
      } catch {
        // the page treats a short or empty answer as a failure and quotes the best passage instead
      } finally {
        await writer.close().catch(() => {});
      }
    })();
    ctx.waitUntil(pump);
    return new Response(readable, {
      headers: { ...cors, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-answered-by': started.via },
    });
  },
};
