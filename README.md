# Ahmed Khaled — Portfolio v2

A dark, cinematic portfolio where the spectacle is the AI itself. Every number on the page is computed live in the visitor's browser.

- **The name is a window into the model.** `AHMED` is solid; `KHALED` is cut out of the dark, and the real digit network shows through its letters, reading held-out test digits live. The cursor is a lamp that reveals more of it. Tokenizer brackets on the name show its real o200k token ids.
- **Intro:** a prompt box runs `tokenize("Ahmed Khaled")`, then the camera pulls back out of the network through the L of KHALED.
- **Inside the model** (`// 01`): scrolling dives through the L into the 3D network (784 → 128 → 64 → 10) running on a from-scratch engine, reading real MNIST test digits, or one you draw. **Hover any neuron** to see the pattern it responds to. **why?** paints a SmoothGrad saliency map over the digit. Click any output bar and the input slides, pixel by pixel, into the most similar real test example of that class, with a chart marking where the prediction flips. **Break it** switches off the 10 neurons that fire hardest and re-measures held-out accuracy; **Fool it** runs a PGD adversarial attack.
- **Work** (`// 02`), **About** (`// 03`), **Ask me** (`// 04`): projects with their metrics and an animated architecture diagram each (built only from the project's own write-up; see below); the statement read token by token; retrieval-augmented answers with the whole pipeline visible and the assistant's own 30-question eval with its misses listed.
- **The lab:** a short fork ("that's the work; short on time? skip to contact") before the experiments.
- **Look around. Raise your hand.** (`// 05`): one opt-in camera for the whole site (`src/js/camera.js`). Two pretrained MediaPipe models run in WebAssembly on each new frame: a face detector (BlazeFace) and a gesture recognizer (hand landmarks + a classifier trained on real hands). The geometry on top is in `src/js/visionlogic.js`: a pinhole-camera estimate of head position and distance from the face box, a One Euro filter, "palm above the top of your face" as a raised hand (held 0.7 s, it takes you to Ask), and gestures that only count once they hold for 6 frames. Your head drives an off-axis "window" into a room with the projects floating inside, and the name at the top of the page; without the camera the room follows the mouse. A picture-in-picture shows what the models see, with live classifier scores. The hero's **Look through my name** button starts the same camera. A pill with a stop button stays on screen while it runs; frames never leave the tab, and it pauses when the tab is hidden.
- **Token tax** (`// 06`): the same sentence in Arabic costs 1.5× the tokens of English, counted live. Chips cut mid-word keep their Arabic joining (a tatweel marks the cut), and you can tokenize your own text.
- **The 30-second view:** the "open to work" pill in the nav opens a sheet for recruiters: role, location, status, what I'm looking for, work authorisation, languages, experience, one headline number per project, every project in a line, core stack and contact, with **Copy as text** for an ATS note. Link straight to it with `/#recruiter`. It is built from `site.js` and `projects.json` only.

**Stack:** Vanilla JS + [Vite](https://vitejs.dev) · [three.js](https://threejs.org) (lazy) · [GSAP ScrollTrigger](https://gsap.com) · [Lenis](https://lenis.darkroom.engineering) · [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) (o200k_base, lazy) · self-hosted Archivo Black / Instrument Sans / JetBrains Mono / IBM Plex Sans Arabic (Arabic subset only).

**Logo:** the AK monogram lives in `public/logo.svg` and `public/favicon.svg`, and inline as the `#ak-logo` SVG symbol at the top of `index.html` (nav and the floating button use it). The red dot is the K's junction, drawn as a network node.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run verify   # engine vs Python, vision unit tests, diagram facts
```

`dev` and `build` first run `scripts/build-knowledge.mjs`, which writes `public/knowledge.json` (what the assistant searches) and `src/data/name-tokens.json` (the token ids shown on the name). Don't edit those two by hand.

## Editing content

| File | Controls |
|---|---|
| `src/data/site.js` | Name, title, tagline, statement, capability tiles, about paragraphs (searched by the assistant), skills, socials, email, CV, timeline, accent colour, `askEndpoint` |
| `src/data/projects.json` | The work list and the assistant's project passages (edit in `/admin.html`) |
| `src/data/eval.js` | The assistant's test questions and the passages that answer them |

- **Timeline:** the journey section stays hidden while `timeline` contains `[placeholders]`. Fill in real entries and it appears, and the assistant can answer questions about it.
- **Links:** socials with `url: '#'` are hidden.
- **CV:** drop the PDF in `public/cv/` and set `cvUrl: 'cv/Ahmed-Khaled-CV.pdf'`. Buttons appear in the hero and contact sections.
- **Projects:** `short` is the giant name in the work list and `org` sits under it (e.g. `Tailix`, `Mekdam · UCAMS`). `metrics` is a list of `{ k, v, l }` (short label, value, description): the first one shows on the row, all of them open as big numbers. Real numbers only; a project without them uses `proof`, a list of concrete facts shown as bullets under the result. `category` is `llm`, `ml` or `cv`. `art` picks the animated cover (`chat`, `fusion`, `photo`, `fields`, `boxes`, `stream`, `fit`, `curves`, `clusters`, and the older `hourglass`, `chunks`, `grid`, `wave`, `calendar`); an uploaded screenshot replaces it. A project's **Code** button only appears when `github` points at a repository, not your profile.
- **Architecture diagrams:** each project's `flow` is `{ nodes, edges }`. A node is `{ id, c, r, label, note?, kind? }`: `c`/`r` its column and row on a small grid, `kind` one of `in`, `model`, `code`, `guard`, `out`, `cut` (removed or shelved). An edge is `{ from, to, label?, kind? }` (`kind: 'dash'` for side paths). Every label and note, split on ` · `, must appear word for word in that project's own text (problem, approach, results, proof, tech, metrics); `npm run verify` fails otherwise, so a diagram can't claim anything the write-up doesn't.
- **Recruiter view:** uses `title`, `location`, `status`, `lookingFor`, `workAuth`, `languages`, the `work` and `education` timeline entries, the first `metrics` entry of each project and the first three `skillGroups`.
- **Assistant:** `lookingFor` in `site.js` tells it what roles you want. Every passage is about you, so your name is ignored when it searches.

### The admin page — `/admin.html`

Add, edit, reorder and delete projects from the browser, with screenshot upload; every save is a git commit that redeploys. Sign in with a GitHub fine-grained token limited to this repository (Contents: read and write). The form edits `short`, `org`, `metrics`, `proof` and `art` too, and keeps any field it doesn't show.

## The models

- **Digits:** `scripts/train_digits.py` trains the MLP (784 → 128 → 64 → 10, 109,386 parameters, 97.29% on the MNIST test set) and exports raw Float32 weights to `public/model/digits.dat`; `scripts/export_probe.py` exports 1,000 MNIST **test** digits (`probe.dat`) used for every accuracy the site shows.
- **Camera:** `public/mediapipe/face_detector.tflite` and `public/mediapipe/gesture_recognizer.task` (MediaPipe, Apache 2.0) are committed; the WebAssembly runtime is copied from `node_modules` on every build (`scripts/copy-mediapipe.mjs`), so it is not in git. The face model loads first so head tracking starts quickly; the larger hand model follows in the background.

`npm run verify` runs three checks: the JS engine reproduces the Python logits and the probe accuracy (`verify_digits.mjs`); unit tests for the vision geometry — head position and distance, picking the main face, raised hands, gesture debouncing, hold-to-fire and the One Euro filter (`verify_vision.mjs`); and the architecture-diagram fact check (`verify_projects.mjs`).

## The live assistant (optional)

Without `askEndpoint` the assistant answers by quoting the best-matching passage. To have a model write the answers, deploy the worker in `worker/` (Cloudflare Workers). It calls **Groq** first and falls back to **OpenRouter** when Groq is rate-limited or down. Both serve `gpt-oss-120b`, so answers read the same whichever one replies. Both have free tiers; you need at least one key, ideally both.

1. Get a key from [console.groq.com](https://console.groq.com) and/or [openrouter.ai](https://openrouter.ai) (Settings → Keys).
2. Deploy:

```bash
cd worker
npm install
npx wrangler login
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler deploy
```

3. Set `askEndpoint` in `src/data/site.js` to the URL `wrangler deploy` prints.

Settings live in `worker/wrangler.toml`: `PROVIDERS` (try order, e.g. `"openrouter,groq"`), `GROQ_MODEL`, `OPENROUTER_MODEL`, `REASONING_EFFORT`. A provider without a key is skipped. Free-tier limits change, so check each console; at the time of writing OpenRouter's free models allow far fewer daily requests until you have bought credits once.

How it stays safe and cheap:

- The browser sends only `{ question, ids }`. The worker looks the ids up in the site's published `knowledge.json` and rebuilds the prompt itself, so it can't be used as a general-purpose proxy. Questions are capped at 300 characters.
- Only `ALLOWED_ORIGIN` may call it, and each visitor IP gets 6 questions a minute (`wrangler.toml`).
- The keys are Worker secrets: they never reach the browser or the repository.
- The page shows which model and provider wrote each answer.

## Motion

Full motion plays for everyone by default. `?motion=0` gives the static version: no intro, no smooth scroll, no reveals, no autoplay.

## Deploy

Pushing to `master` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages.
