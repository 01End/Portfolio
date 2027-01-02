// The CV on the site: one A4 page, written from src/data. Dates, schools, skills and links are read from
// site.js. The bullets are below, and a number that is not in a write-up stops the script.
//   npm i --no-save playwright && npx playwright install chromium && node scripts/cv.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { site } from '../src/data/site.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url), raw = readFileSync(new URL('src/data/projects.json', root), 'utf8');

const SUMMARY = 'AI engineer who builds LLM applications and production machine learning: assistants with tool use, hybrid search in Arabic and English, and models served behind real APIs. Careful about what happens after the demo: leakage checks, temporal holdouts, evaluation suites, rules fallbacks, rate limits and spend caps.';
const JOBS = [
  { place: 'Tailix', about: 'Pet marketplace app in Qatar, on iOS and Android.', points: [
    ['Ask Tailix, a shopping assistant', 'Turns “a kitten, 200 QAR” into a ready basket in Arabic or English. Built on Claude tool use: the model works out what the pet needs, and code sets every price and checks stock. Evaluation suites re-run on every prompt or model change.'],
    ['Hybrid product search', 'Trigram matching and pgvector semantic search, merged with Reciprocal Rank Fusion, so Gulf Arabic, misspelt and descriptive queries find the right product.'],
    ['Photo search', 'Customers photograph a product to find it or its closest alternatives. A vision model is called only when the image embeddings cannot decide.'],
    ['Structured extraction', 'Fills catalogue attributes through the Batch API and turns photos of Arabic and English vaccine booklets into validated records.'],
    ['The AI service behind every feature', 'Java, Spring Boot and Cloud Run, with streaming, prompt caching, an off-topic gate, rate limits and spend caps.'],
  ] },
  { place: 'Mekdam Software', about: 'Mekdam Holding Group. Joined as a machine learning engineer intern.', points: [
    ['Horse recovery prediction', '15 LightGBM models trained on 150,000+ race-loop records from 8 venues, served with FastAPI and Docker. Added a risk classifier (ROC-AUC 0.88) that raised the share of at-risk horses caught from 8.6% to 44% on a temporal holdout.'],
    ['Fire and smoke detection', 'Fine-tuned RetinaNet on 21,000+ images. Diagnosed and fixed a diverging training run: F1 went from 0.29 to 0.57 and precision from 0.11 to 0.60. Alarms name the floor and need several frames to agree.'],
    ['Security alarm triage', 'A real-time Kafka service that labels alarms real, false or suspicious with LightGBM, explains each one with SHAP, and falls back to rules when confidence is low.'],
    ['Smart vehicle impound platform', 'De-duplicated live alerts from GPS smart locks and battery forecasts that tolerate sensor noise, delivered with Claude Code agents from 40+ written specs and plans.'],
  ] },
];

const known = raw + JSON.stringify(site), text = SUMMARY + JSON.stringify(JOBS);
for (const n of text.match(/\d[\d,.]*\d|\d/g)) if (!known.includes(n)) throw new Error(`"${n}" is not in src/data`);

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), to = (s) => s.replace(' — ', ' to '), short = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const font = (name, file) => `@font-face{font-family:'${name}';font-weight:200 800;src:url(data:font/woff2;base64,${readFileSync(new URL(`node_modules/@fontsource-variable/${file}`, root)).toString('base64')})}`;
const a = (u, t) => `<a href="${u}">${esc(t)}</a>`, head = (l, r) => `<div class="h"><h3>${esc(l)}</h3><span>${esc(r)}</span></div>`;
const job = (j) => { const t = site.timeline.find((x) => x.tag === 'work' && x.place.startsWith(j.place)); return `<article>${head(`${t.title}, ${t.place.replace(' · ', ', ')}`, to(t.period))}<p class="about">${esc(j.about)}</p><ul>${j.points.map(([b, s]) => `<li><b>${esc(b)}.</b> ${esc(s)}</li>`).join('')}</ul></article>`; };
const rows = (tag) => site.timeline.filter((t) => t.tag === tag).map((t) => `<article class="one">${head(`${t.title}, ${t.place}`, to(t.period))}${t.note ? `<p class="about">${esc(t.note)}</p>` : ''}</article>`).join('');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Ahmed Khaled, AI Engineer: CV</title><style>
${font('B', 'bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2')}${font('H', 'hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2')}
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}body{font:400 9.1pt/1.4 H,sans-serif;color:#1c1915;padding:12mm 15mm 10mm}a{color:inherit;text-decoration:none}
header{border-bottom:2.2pt solid #f0b21a;padding-bottom:8pt;margin-bottom:9pt}h1{font:760 25pt/1 B;letter-spacing:-.02em}header .t{font:600 11.5pt/1.3 H;margin:4pt 0 5pt}header .c{font-size:8.9pt;color:#4a443a}header .c a{color:#1c1915;font-weight:560}
h2{font:720 11.5pt/1.2 B;margin:9pt 0 4pt}.h{display:flex;justify-content:space-between;gap:12pt;align-items:baseline}h3{font:660 9.7pt/1.35 H}.h span{color:#5c5548;font-size:8.7pt;white-space:nowrap}.about{color:#4a443a;font-size:8.8pt}
article+article{margin-top:6.5pt}.one+.one{margin-top:2.5pt}ul{list-style:none;margin-top:2pt}li{padding-left:10pt;position:relative;margin-top:1.9pt}li:before{content:'';position:absolute;left:1pt;top:5pt;width:3.6pt;height:3.6pt;border-radius:50%;background:#c98f0a}b{font-weight:640}.sk p{margin-top:1.6pt}
</style></head><body><header><h1>Ahmed Khaled</h1><p class="t">${esc(site.title)}, Doha, Qatar</p><p class="c">${a(`mailto:${site.email}`, site.email)} &nbsp;·&nbsp; ${site.socials.map((s) => a(s.url, short(s.url))).join(' &nbsp;·&nbsp; ')} &nbsp;·&nbsp; ${a(site.askHome, short(site.askHome))}</p><p class="c">${esc(site.workAuth)} &nbsp;·&nbsp; ${esc(site.languages.replace(' · ', ', '))} &nbsp;·&nbsp; Open to AI engineer roles</p></header>
<p>${esc(SUMMARY)}</p><h2>Experience</h2>${JOBS.map(job).join('')}<h2>Education and training</h2>${rows('education')}${rows('cert')}
<h2>Skills</h2><div class="sk">${site.skillGroups.map((g) => `<p><b>${esc(g.name)}:</b> ${esc(g.skills.join(', '))}</p>`).join('')}</div></body></html>`;

mkdirSync(new URL('public/cv/', root), { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage(); await page.setContent(html); await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: new URL('public/cv/Ahmed-Khaled-CV.pdf', root).pathname, preferCSSPageSize: true, scale: 1.07, printBackground: true, tagged: true }); await browser.close();
