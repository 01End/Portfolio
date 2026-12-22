# Ahmed Khaled — Portfolio

A portfolio where the models are the spectacle. The digit network, the running horses, the name speller and the search all run live in the visitor's browser; project results come from the work itself.

- **The opening.** A star falls into a desert at night, a wave runs through the sand, and a horse made of light gets up and gallops off. Every click calls down another star and another horse (up to eight), and the herd comes to the pointer. Nothing about the running is animated: each one is the lab's physics with the lab's self-taught brain, and it finds its way between the dunes by itself (Dijkstra, with steep ground counted as a detour). `src/js/dune.js` ray-marches the sand and the light, `src/js/herd.js` runs and draws the horses, `src/js/trails.js` finds the way. The shape of the land is data too: the loss surface of the digit network on the page (`scripts/loss_surface.py`).
- **Down into it.** Scrolling flies down to the crater at the lowest point of the land, where the glow opens onto the network: 784 → 128 → 64 → 10, on a from-scratch engine, reading real MNIST test digits or one you draw. Hover any neuron to see the pattern it responds to. **Why?** paints a SmoothGrad saliency map. Click an output and the input slides into a real digit of that class, marking where the prediction flips. **Break it** switches off the 10 hardest-firing neurons and re-measures accuracy; **Fool it** runs a PGD attack.
- **The work, drawn by the network.** Its 986 neurons let go and draw the four main projects from each project's own numbers (`src/js/shapes.js`, `src/data/chapters.js`). The other projects are a list. Every project opens a full write-up with metrics and an architecture diagram, linkable as `/#work/<id>`.
- **Two looks.** The half-circle in the nav switches between light (dark for the models, light for the work) and all dark. The choice is remembered.
- **About** and **Ask**: a statement read token by token, experience on one time axis, and retrieval-augmented answers with the whole pipeline visible, including the assistant's own 30-question test with its misses listed.
- **The 30-second view:** the "Open to work" button opens a sheet for recruiters, with **Copy as text** for an ATS note. Link straight to it with `/#recruiter`.

### The lab

| | What it is | Where |
|---|---|---|
| **Nobody taught it to run** | A herd of horses with real physics (a jointed body, ground contact, friction), each run by a 614-number network. Drag the ground into hills and the herd trains on them, live, rehearsing the starts that fail, until all 8 test runs get round. One or two steep hills usually take seconds; three walls in a row can take much longer. Wipe the brain and it evolves a new one from random numbers with an evolution strategy. One controller drives both sides of the body, the far side a learned fraction of a stride later, so no leg can be left out of the gait. | `src/js/lab/run.js`, `horse-sim.js`, `run-worker.js`, `ground.js` |
| **Write the answer in the air** | Sums against the clock. Write each answer with a mouse, a finger, or by pointing at the camera and writing in mid-air; the digit network from the top of the page is the judge. | `src/js/lab/sums.js`, `AirPen` in `visionlogic.js` |
| **Your name, in Arabic** | A character-level transformer (380,064 parameters) spells any name in Arabic and shows which English letters each Arabic letter came from: the lines are its attention weights. | `src/js/lab/your-name.js`, `names-engine.js` |

**Camera.** One opt-in camera for the whole site (`src/js/camera.js`). Two pretrained MediaPipe models run in WebAssembly: a face detector and a gesture recognizer. Only the one in use gets every frame. The geometry on top is in `src/js/visionlogic.js`: the pen in the air works on the 3D hand, so tilting it does not break a stroke. Raising your hand takes you to Ask. A pill with a stop button stays on screen while it runs; frames never leave the tab, and it pauses when the tab is hidden.

**Stack:** Vanilla JS + [Vite](https://vitejs.dev) · WebGL2 · [three.js](https://threejs.org) (lazy) · [GSAP ScrollTrigger](https://gsap.com) · [Lenis](https://lenis.darkroom.engineering) · [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) (o200k_base, lazy) · self-hosted Archivo (variable width) / Instrument Sans / JetBrains Mono / Alexandria, plus Reem Kufi, Aref Ruqaa and Amiri for the lettering styles in the lab.

**Logo:** the AK monogram lives in `public/logo.svg` and `public/favicon.svg`, and inline as the `#ak-logo` SVG symbol at the top of `index.html`. The red dot is the K's junction, drawn as a network node.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run verify   # engines vs Python, horse physics, vision unit tests, diagram facts
```

`dev` and `build` first run `scripts/build-knowledge.mjs`, which writes `public/knowledge.json` (what the assistant searches). Don't edit it by hand.

## Editing content

| File | Controls |
|---|---|
| `src/data/site.js` | Name, title, tagline, statement, capability tiles, about paragraphs (searched by the assistant), skills, socials, email, CV, timeline, accent colour, `askEndpoint` |
| `src/data/projects.json` | Every project write-up and the assistant's project passages (edit in `/admin.html`) |
| `src/data/chapters.js` | Which four projects the network draws, the shape, and the words beside it |
| `src/data/eval.js` | The assistant's test questions and the passages that answer them |

- **Timeline:** the journey section stays hidden while `timeline` contains `[placeholders]`. Fill in real entries and it appears, and the assistant can answer questions about it.
- **Links:** socials with `url: '#'` are hidden.
- **CV:** drop the PDF in `public/cv/` and set `cvUrl: 'cv/Ahmed-Khaled-CV.pdf'`. The button appears by itself.
- **Projects:** `short` is the project's headline and `org` sits above it (e.g. `Tailix`, `Mekdam · UCAMS`). `metrics` is a list of `{ k, v, l }` (short label, value, description): the first one shows in the list, all of them in the write-up. The chapters for Horse Recovery and Fire & Smoke count between the two values of a metric (`8.6% → 44%`), so the drawing always matches the data. Real numbers only; a project without them uses `proof`, a list of concrete facts shown as bullets under the result. `category` is `llm`, `ml` or `cv`. `art` picks the animated cover of the write-up (`chat`, `fusion`, `photo`, `fields`, `boxes`, `stream`, `fit`, `curves`, `clusters`, and the older `hourglass`, `chunks`, `grid`, `wave`, `calendar`); an uploaded screenshot replaces it. A project's **Code** button only appears when `github` points at a repository, not your profile.
- **Architecture diagrams:** each project's `flow` is `{ nodes, edges }`. A node is `{ id, c, r, label, note?, kind? }`: `c`/`r` its column and row on a small grid, `kind` one of `in`, `model`, `code`, `guard`, `out`, `cut` (removed or shelved). An edge is `{ from, to, label?, kind? }` (`kind: 'dash'` for side paths). Every label and note, split on ` · `, must appear word for word in that project's own text (problem, approach, results, proof, tech, metrics); `npm run verify` fails otherwise, so a diagram can't claim anything the write-up doesn't.
- **Recruiter view:** uses `title`, `location`, `status`, `lookingFor`, `workAuth`, `languages`, the `work` and `education` timeline entries, the first `metrics` entry of each project and the first three `skillGroups`.
- **Assistant:** `lookingFor` in `site.js` tells it what roles you want. Every passage is about you, so your name is ignored when it searches.

### The admin page — `/admin.html`

Add, edit, reorder and delete projects from the browser, with screenshot upload; every save is a git commit that redeploys. Sign in with a GitHub fine-grained token limited to this repository (Contents: read and write). The form edits `short`, `org`, `metrics`, `proof` and `art` too, and keeps any field it doesn't show.

## The models

- **The land:** `python scripts/loss_surface.py path/to/mnist.npz` retrains the two copies (JAX, a few seconds) and writes `public/model/land.dat`: the loss on 400 test digits at 256 × 256 points of the slice, on a log scale. `public/dune.jpg` is the same picture for browsers without WebGL2; `public/og.png` is the link preview.
- **Digits:** `scripts/train_digits.py` trains the MLP (784 → 128 → 64 → 10, 109,386 parameters, 97.29% on the MNIST test set) and exports raw Float32 weights to `public/model/digits.dat`; `scripts/export_probe.py` exports 1,000 MNIST **test** digits (`probe.dat`) used for every accuracy the site shows.
- **Camera:** `public/mediapipe/face_detector.tflite` and `public/mediapipe/gesture_recognizer.task` (MediaPipe, Apache 2.0) are committed; the WebAssembly runtime is copied from `node_modules` on every build (`scripts/copy-mediapipe.mjs`), so it is not in git. The face model loads first so head tracking starts quickly; the larger hand model follows in the background.

- **Names:** `scripts/train_names.py` (JAX) trains the transformer on `scripts/data/names.txt` (2,528 spellings) and exports int8 weights to `public/model/names.dat`. On 249 names it never saw it writes 45% exactly as listed and 76% within one letter (`scripts/names_eval.json`); many of the rest are other accepted spellings, which is why the page offers alternatives.
- **Horse:** `node scripts/train_horse.mjs [seconds] [seed] [out] [start from]` evolves the champion in `src/data/horse.json`, on hills, long climbs and with shoves. The lab goes on training it in the visitor's browser with the same learner.

`npm run verify` runs five checks: the digit engine reproduces the Python logits and the probe accuracy; unit tests for the vision geometry; the architecture-diagram fact check; the name engine writes exactly what the JAX model wrote, attention included; and the horse physics conserves energy in free flight, the champion stays up, uses all four legs and gets round hills it was not trained on, and a blank brain learns.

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

Full motion plays for everyone by default. `?motion=0` gives the static version: no moonrise, no smooth scroll, no reveals, no autoplay.

## Deploy

Pushing to `master` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages.
