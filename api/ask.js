// ------------------------------------------------------------------
// "Ask me" answers, as a Vercel function: POST /api/ask.
//
// The browser does retrieval and sends only { question, ids }. This
// looks those passages up in the site's own data, rebuilds the exact
// prompt the page shows (same buildPrompt as the site), and streams the
// answer back as plain text. It cannot be used as a general-purpose
// proxy: the only free text it accepts is a question of ≤300 characters.
//
// With { question, map: true } it serves the first lab instead: the model turns
// a question about the satellite map into a small search, and only a search
// that passes readQuery leaves this function.
//
// Models: Groq first (fast, generous free tier), OpenRouter as the
// fallback when Groq is rate-limited or down. Both speak the OpenAI
// chat-completions format, so one small streaming client covers both.
//
// The keys are environment variables in Vercel: GROQ_API_KEY and,
// optionally, OPENROUTER_API_KEY. Never put them in this repository.
// ------------------------------------------------------------------
import { readFileSync } from 'node:fs';
import { site } from '../src/data/site.js';
import { buildKnowledge, buildPrompt } from '../src/js/knowledge.js';
import { mapPrompt, readQuery } from '../src/js/lab/mapquery.js';

const MAX_QUESTION = 300;
const MAX_PASSAGES = 4;
const MAX_TOKENS = 1024; // reasoning models spend part of this thinking
const PER_MINUTE = 8; // questions from one visitor
const PAGES = 'https://01end.github.io'; // the copy of the site on GitHub Pages may ask too

// the same passages the page searches (vercel.json ships projects.json with the function)
const projects = JSON.parse(readFileSync(new URL('../src/data/projects.json', import.meta.url), 'utf8'));
const byId = new Map(buildKnowledge(site, projects).map((p) => [p.id, p]));
const name = `${site.firstName} ${site.lastName}`.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

// a pasted key often brings a space, a line break or quotes with it
const clean = (key) => (key || '').trim().replace(/^["']|["']$/g, '').trim();

export const PROVIDERS = {
  groq: {
    label: 'Groq',
    url: (env) => env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1/chat/completions',
    key: (env) => clean(env.GROQ_API_KEY),
    model: (env) => env.GROQ_MODEL || 'openai/gpt-oss-120b',
    body: (model, env) => ({ max_completion_tokens: MAX_TOKENS, ...(/gpt-oss/.test(model) ? { reasoning_effort: env.REASONING_EFFORT || 'low' } : {}) }),
    headers: () => ({}),
  },
  openrouter: {
    label: 'OpenRouter',
    url: (env) => env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1/chat/completions',
    key: (env) => clean(env.OPENROUTER_API_KEY),
    model: (env) => env.OPENROUTER_MODEL || 'openai/gpt-oss-120b:free',
    body: (model, env) => ({ max_tokens: MAX_TOKENS, ...(/gpt-oss/.test(model) ? { reasoning: { effort: env.REASONING_EFFORT || 'low' } } : {}) }),
    // optional attribution headers OpenRouter documents for apps
    headers: () => ({ 'HTTP-Referer': PAGES, 'X-Title': 'Ahmed Khaled portfolio' }),
  },
};

const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'content-type': 'application/json' } });

// the page itself, or its copy on GitHub Pages; nobody else's
function allowed(request) {
  const origin = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (origin === PAGES) return origin;
  try { return new URL(origin).host === host ? origin : null; } catch { return null; }
}

// kept in memory, so it holds per running copy of the function: enough to stop one visitor from using up the free tier
const asked = new Map();
function tooMany(who) {
  const now = Date.now(), recent = (asked.get(who) || []).filter((t) => now - t < 60_000);
  if (asked.size > 5000) asked.clear();
  if (recent.length >= PER_MINUTE) return true;
  recent.push(now); asked.set(who, recent); return false;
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

// GET /api/ask, for the owner: does the assistant work here, and if not, why? It asks Groq whether it knows the
// key and the model, which uses up nothing, and never shows any part of the key.
async function check(env) {
  const where = env.VERCEL_ENV ? `this ${env.VERCEL_ENV} deployment` : 'this deployment', key = PROVIDERS.groq.key(env), model = PROVIDERS.groq.model(env);
  if (!key) return `Not working: GROQ_API_KEY is not set for ${where}. Add it in Vercel under Environment Variables, tick this environment, and redeploy.`;
  let res;
  try { res = await fetch(PROVIDERS.groq.url(env).replace(/chat\/completions$/, 'models'), { headers: { authorization: `Bearer ${key}` } }); } catch { return 'Not working: Groq could not be reached.'; }
  if (res.status === 401 || res.status === 403) return `Not working: the key is there, but Groq refused it (${res.status}). Make a new one at console.groq.com/keys, replace it in Vercel, and redeploy.`;
  if (!res.ok) return `Not working: Groq answered ${res.status}.`;
  const has = (await res.json().catch(() => null))?.data?.some((m) => m.id === model);
  return has ? `Working: Groq accepted the key and offers ${model}.` : `Not working: Groq accepted the key but does not offer ${model}. Set GROQ_MODEL in Vercel to one it does.`;
}

export async function answer(request, env) {
  const origin = allowed(request);
  const cors = { ...(origin ? { 'access-control-allow-origin': origin } : {}), 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-expose-headers': 'x-answered-by', 'access-control-max-age': '86400', vary: 'origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST' && request.method !== 'GET') return json({ error: 'use POST' }, 405, cors);
  if (request.method === 'POST' && !origin) return json({ error: 'origin not allowed' }, 403, cors);
  if (tooMany((request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim())) return json({ error: 'too many questions, try again in a minute' }, 429, cors);
  if (request.method === 'GET') return new Response(await check(env), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

  let body;
  try { body = await request.json(); } catch { return json({ error: 'body must be JSON' }, 400, cors); }
  const question = typeof body?.question === 'string' ? body.question.trim().slice(0, MAX_QUESTION) : '';
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((i) => typeof i === 'string'))].slice(0, MAX_PASSAGES) : [];
  const map = body?.map === true;
  if (!question || (!map && !ids.length)) return json({ error: 'question and ids are required' }, 400, cors);
  const passages = map ? [] : ids.map((id) => byId.get(id));
  if (passages.some((p) => !p)) return json({ error: 'unknown passage id' }, 400, cors);
  const prompt = map ? mapPrompt(question) : buildPrompt(name, question, passages);

  const order = providerOrder(env);
  if (!order.length) return json({ error: 'no API key is set' }, 500, cors);
  let started = null, lastStatus = 0;
  for (const provider of order) {
    const r = await open(provider, env, prompt);
    if (r.ok) { started = r; break; }
    console.error(`${provider} answered ${r.status || 'nothing'}`); // shows in Vercel's logs
    lastStatus = r.status;
  }
  if (!started) {
    if (lastStatus === 429) return json({ error: 'model busy, try again shortly' }, 429, cors);
    if (lastStatus === 401 || lastStatus === 403) return json({ error: 'the API key was refused' }, 500, cors);
    return json({ error: 'model unavailable' }, 502, cors);
  }

  if (map) { // read all of it, and pass on the search it contains or nothing
    let text = '';
    try { for await (const t of textDeltas(started.res.body)) if ((text += t).length > 4000) break; } catch { /* whatever arrived is checked below */ }
    const query = readQuery(text);
    return query ? json(query, 200, { ...cors, 'cache-control': 'no-store', 'x-answered-by': started.via }) : json({ error: 'the model did not return a search' }, 502, cors);
  }

  const enc = new TextEncoder(), text = textDeltas(started.res.body);
  const stream = new ReadableStream({
    async pull(out) {
      // the page treats a short or empty answer as a failure and quotes the best passage instead
      try { const { done, value } = await text.next(); if (done) out.close(); else out.enqueue(enc.encode(value)); } catch { out.close(); }
    },
    cancel() { started.res.body.cancel().catch(() => {}); },
  });
  return new Response(stream, {
    headers: { ...cors, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-answered-by': started.via },
  });
}

export default { fetch: (request) => answer(request, process.env) };
