# Ahmed Khaled — Portfolio v2

A dark, cinematic portfolio where the spectacle is the AI itself. Every number on the page is computed live in the visitor's browser.

- **The name is a window into the model.** `AHMED` is solid; `KHALED` is cut out of the dark, and the real digit network shows through its letters, reading held-out test digits live. The cursor is a lamp that reveals more of it. Tokenizer brackets on the name show its real o200k token ids.
- **Intro:** a prompt box runs `tokenize("Ahmed Khaled")`, then the camera pulls back out of the network through the L of KHALED.
- **Inside the model** (`// 01`): scrolling dives through the L into the 3D network. Two networks share the same shape (784 → 128 → 64 → 10) and the same from-scratch engine: **digits** (MNIST) and **my world**, which learned ten things from my work from Google's Quick, Draw! sketches (basket, cat, camera, syringe, horse, campfire, alarm clock, car, diamond, camel; 86.3% on 11,000 held-out drawings). Each class links to the project it stands for. **why?** paints a SmoothGrad saliency map over the drawing. Click any output bar and the input slides, pixel by pixel, into the most similar real test example of that class, with a chart marking where the prediction flips. **Break it** switches off the 10 neurons that fire hardest and re-measures held-out accuracy; **Fool it** runs a PGD adversarial attack.
- **Work** (`// 02`), **About** (`// 03`), **Ask me** (`// 04`): projects with their metrics; the statement read token by token; retrieval-augmented answers with the whole pipeline visible and the assistant's own 30-question eval with its misses listed.
- **The lab:** a short fork ("that's the work; short on time? skip to contact") before the experiments.
- **Raise your hand** (`// 05`): hand tracking on the visitor's camera. MediaPipe Hand Landmarker finds 21 points per hand; everything after that is in `src/js/handlogic.js`: a One Euro filter, finger states from joint angles normalised by palm size, gestures that must hold for 3 frames, a pinch with hysteresis that becomes a pen. Raise your hand (open palm, high) to be taken to the Ask section; pinch to draw in the air and the sketch network reads it; a fist clears. Before the camera is on, the same code reads a schematic hand cycling through the gestures. The camera is opt-in, frames stay in the tab, and it stops when the section scrolls away.
- **Token tax** (`// 06`): the same sentence in Arabic costs 1.5× the tokens of English, counted live. Chips cut mid-word keep their Arabic joining (a tatweel marks the cut), and you can tokenize your own text.

**Stack:** Vanilla JS + [Vite](https://vitejs.dev) · [three.js](https://threejs.org) (lazy) · [GSAP ScrollTrigger](https://gsap.com) · [Lenis](https://lenis.darkroom.engineering) · [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) (o200k_base, lazy) · self-hosted Archivo Black / Instrument Sans / JetBrains Mono / IBM Plex Sans Arabic (Arabic subset only).

**Logo:** the AK monogram lives in `public/logo.svg` and `public/favicon.svg`, and inline as the `#ak-logo` SVG symbol at the top of `index.html` (nav and the floating button use it). The red dot is the K's junction, drawn as a network node.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run verify   # check the JS engines against the Python model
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
- **Assistant:** `lookingFor` in `site.js` tells it what roles you want. Every passage is about you, so your name is ignored when it searches.

### The admin page — `/admin.html`

Add, edit, reorder and delete projects from the browser, with screenshot upload; every save is a git commit that redeploys. Sign in with a GitHub fine-grained token limited to this repository (Contents: read and write). The form edits `short`, `org`, `metrics`, `proof` and `art` too, and keeps any field it doesn't show.

## The models

- **Digits:** `scripts/train_digits.py` trains the MLP (784 → 128 → 64 → 10, 109,386 parameters, 97.29% on the MNIST test set) and exports raw Float32 weights to `public/model/digits.dat`; `scripts/export_probe.py` exports 1,000 MNIST **test** digits (`probe.dat`) used for every accuracy the site shows.
- **My world:** `scripts/train_sketch.py` trains the same shape on ten Quick, Draw! categories (CC BY 4.0) in plain NumPy, with random rotation, scale, shift and ink augmentation, and writes `sketch.dat`, `sketch.json` and `sketch_probe.dat` (1,000 held-out drawings). The docstring has the `curl` commands that fetch just the first 21,100 drawings of each category. Change the categories in the script and in `src/data/sketch.js` together.
- **Hands:** `public/mediapipe/hand_landmarker.task` (MediaPipe, Apache 2.0) is committed; its 14 MB WebAssembly runtime is copied from `node_modules` on every build (`scripts/copy-mediapipe.mjs`), so it is not in git.

`npm run verify` checks that the JS engine reproduces the Python logits for both networks, the probe accuracies, and the gesture logic on real MediaPipe landmarks of MediaPipe's own test photos (`scripts/hand_fixtures.json`) plus 2,800 rotated, scaled and jittered synthetic hands.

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
