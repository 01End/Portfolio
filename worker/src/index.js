// ------------------------------------------------------------------
// "Ask my AI" answer worker (Cloudflare Workers).
//
// The browser does retrieval and sends only { question, ids }. This
// worker looks those passage ids up in the site's own published
// knowledge.json, rebuilds the exact prompt the page shows (same
// buildPrompt as the site), streams Claude's answer back as plain text,
// and refuses everything else. It cannot be used as a general-purpose
// proxy: the only free text it accepts is a question of ≤300 characters.
// ------------------------------------------------------------------
import Anthropic from '@anthropic-ai/sdk';
import { buildPrompt } from '../../src/js/knowledge.js';

const MAX_QUESTION = 300;
const MAX_PASSAGES = 4;
const KB_TTL_MS = 5 * 60 * 1000;
let kbCache = { at: 0, data: null };

const corsHeaders = (env) => ({
  'access-control-allow-origin': env.ALLOWED_ORIGIN || '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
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

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}) });
    const stream = client.beta.messages.stream({
      model: env.MODEL || 'claude-opus-5-5',
      max_tokens: 2048,
      output_config: { effort: env.EFFORT || 'low' },
      // if a safety classifier declines, the API re-runs the request on its default fallback model
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: prompt }],
    });

    // Wait for the first event so API errors still get a real status code.
    const events = stream[Symbol.asyncIterator]();
    let first;
    try {
      first = await events.next();
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) return json({ error: 'model busy, try again shortly' }, 429, cors);
      if (err instanceof Anthropic.AuthenticationError) return json({ error: 'worker is misconfigured' }, 500, cors);
      if (err instanceof Anthropic.APIError) return json({ error: 'model error' }, 502, cors);
      return json({ error: 'model unreachable' }, 502, cors);
    }

    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const enc = new TextEncoder();
    const pump = (async () => {
      let wrote = false;
      try {
        for (let r = first; !r.done; r = await events.next()) {
          const e = r.value;
          if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
            wrote = true;
            await writer.write(enc.encode(e.delta.text));
          }
        }
        const message = await stream.finalMessage();
        if (message.stop_reason === 'refusal' && !wrote) await writer.write(enc.encode("I can't answer that one. Try asking about the projects, skills or the model on this page."));
      } catch {
        // the page treats a short or empty answer as a failure and quotes the best passage instead
      } finally {
        await writer.close().catch(() => {});
      }
    })();
    ctx.waitUntil(pump);
    return new Response(readable, { headers: { ...cors, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  },
};
