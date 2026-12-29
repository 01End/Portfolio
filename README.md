# Ahmed Khaled — Portfolio

A portfolio where the models are the spectacle. The digit network, the robots that learn to walk, the model that learns to read a satellite map, the name speller and the search all run live in the visitor's browser; project results come from the work itself.

- **The opening.** A robot falls out of the night sky, burning, and lands on one knee and one fist. Its eyes go out, come back on, and it stands up slowly. Then it tries to walk with a blank brain, and falls. From that moment a worker in the visitor's browser trains the same physics with an evolution strategy, and every robot on screen always walks with the best brain so far. Within a minute or less it walks. Every click drops another one, and what one learns all of them know. When a robot falls, the ground it is about to cross goes to the worker, bends included, so it practises that very path; one that keeps falling in the same place tries nine ways out in its own physics first. They stay in the picture and out from behind the words, on any screen. How they land and get up is staged (`src/js/landing.js`); every step they take is the simulation. A strip under the opening shows copies of the brain that are being tried in this very round, and "How it learns" opens it large, with the three steps of a round, the progress so far and the brain with what goes through it (`src/js/learning.js`). `src/js/lab/robot-sim.js` is the body and the physics, `src/js/lab/robot-worker.js` the learning, `src/js/robots.js` what they do, `src/js/robot-figure.js` how they look (metal, moonlight, shadows on the sand and on each other, the AK Industries name and logo stencilled from `public/logo.svg`, and behind the dark glass a steel skull with two red lenses, ray-marched so that it holds up at any distance). `src/js/dune.js` ray-marches the sand and the light, and `src/js/trails.js` finds the way between the dunes. The shape of the land is data too: the loss surface of the digit network on the page (`scripts/loss_surface.py`).
- **Going somewhere.** A link in the top bar (on a phone, the bottom one) does not scroll. The page opens onto a space of 972 real words, English and Arabic, placed by their embeddings the way a language model keeps them: words with similar meanings lie close together. You fly from the section you are in to the word for the one you asked for, its nearest words light up with their real cosine similarity (*lab* and *مختبر*: 0.92), and you go in through its letters, which open onto the new section. Two seconds. `src/js/crossing.js` prepares it while the page is idle, coarsens the picture on slower machines, and goes back to a plain scroll on machines that cannot draw it. `scripts/word_space.py` makes the words.
- **Into the robot.** Scrolling stops one robot, turns it towards you, and flies past the name on its chest and into its red eye, whose aperture opens onto the network: 784 → 128 → 64 → 10, on a from-scratch engine, reading real MNIST test digits or one you draw. Hover any neuron to see the pattern it responds to. **Why?** paints a SmoothGrad saliency map. Click an output and the input slides into a real digit of that class, marking where the prediction flips. **Break it** switches off the 10 hardest-firing neurons and re-measures accuracy; **Fool it** runs a PGD attack.
- **The work, drawn by the network.** Its 986 neurons let go and draw the three main projects from each project's own numbers (`src/js/shapes.js`, `src/data/chapters.js`). The other projects are a list. Every project opens a full write-up with metrics and an architecture diagram, linkable as `/#work/<id>`.
- **On a phone** it is laid out again for one hand (`src/styles/phone.css`, up to 860 px wide, or a phone on its side): the sections sit in a bar at the bottom, the name is painted into the desert so the robots stand in front of it and the camera follows them, the other projects are cards to swipe through, every lab step fits one screen, and write-ups come up as sheets you pull down to close (`src/js/drawer.js`), with their diagrams standing upright. It can be added to the home screen.
- **Two looks.** The half-circle in the nav switches between light (dark for the models, light for the work) and all dark. The choice is remembered.
- **About** and **Ask**: the page cut in two, what the model decides on the left and what code owns on the right, each row a real project (`src/js/split.js`); the jobs side by side with the projects built there one click away (`src/js/road.js`), and retrieval-augmented answers with the whole pipeline visible, including the assistant's own 30-question test with its misses listed.
- **The 30-second view:** the "Open to work" button opens a sheet for recruiters, with **Copy as text** for an ATS note. Link straight to it with `/#recruiter`.

### The lab

One room with three things to try, one out at a time (`src/js/lab/room.js`). The ones that are not out load nothing and draw nothing.

| | What it is | Where |
|---|---|---|
| **It has never seen Qatar** | Data cleaning, computer vision, machine learning and a language model in one piece, each step standing on the one before. **Clean:** five real Sentinel-2 pictures of Doha, each spoiled by clouds, hang above a table; wherever you move, the five days line up from dark to bright and the second darkest stays. **Teach:** a softmax classifier that starts from nothing lifts the square it is least sure about and asks what it is (active learning). Every answer trains it again in about 15 ms, and the map changes in a wave. Six answers bring it to about 91% agreement with ESA's own map; the same answers on the uncleaned pictures get about 80%. **Ask:** a language model turns a question into a small search, which is checked and then run on the taught map, so no number comes from the language model. Without a server a small parser reads the question. | `src/js/lab/earth.js`, `landmodel.js`, `mapquery.js`, `earth-gl.js`, `earth-flat.js` (no WebGL) |
| **Write the answer in the air** | Sums against the clock. Write each answer with a mouse, a finger, or in mid-air in front of the camera: thumb and finger together is ink, apart is not, an open hand held still clears the page. One hand holds the pen and every other hand is ignored. The digit network from the top of the page is the judge. | `src/js/lab/sums.js`, `AirPen` and `HandLock` in `visionlogic.js` |
| **Your name, in Arabic** | A character-level transformer (380,064 parameters) spells any name in Arabic and shows which English letters each Arabic letter came from: the lines are its attention weights. | `src/js/lab/your-name.js`, `names-engine.js` |

**Camera.** One opt-in camera for the whole site (`src/js/camera.js`). Two pretrained MediaPipe models run in WebAssembly: a face detector and a gesture recognizer. Only the one in use gets every frame. The geometry on top is in `src/js/visionlogic.js`: the pen in the air works on the 3D hand, so tilting it does not break a stroke. Raising your hand takes you to Ask. A pill with a stop button stays on screen while it runs (on a phone, the lab has its own); frames never leave the tab, and it pauses when the tab is hidden.

**Stack:** Vanilla JS + [Vite](https://vitejs.dev) · WebGL2 · [three.js](https://threejs.org) (lazy) · [GSAP ScrollTrigger](https://gsap.com) · [Lenis](https://lenis.darkroom.engineering) · [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) (o200k_base, lazy) · self-hosted Archivo (variable width) / Instrument Sans / JetBrains Mono / Alexandria, plus Reem Kufi, Aref Ruqaa and Amiri for the lettering styles in the lab.

**Logo:** one solid piece, every line upright, level or at 45 degrees. The A leans on the K's post like the side of a dune, and the robot's red eye sits in the corner, the same gap from each side. It lives in `public/logo.svg` (also stencilled on the robots), `public/favicon.svg`, `public/apple-touch-icon.png`, and inline as the `#ak-logo` symbol at the top of `index.html`.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run verify   # engines vs Python, physics, vision unit tests, diagram facts, the satellite map
```

`dev` and `build` first copy the camera's WebAssembly files into `public/` (`scripts/copy-mediapipe.mjs`).

## Editing content

| File | Controls |
|---|---|
| `src/data/site.js` | Name, title, tagline, the two halves of About (`split`), the line under "Say hello" (`contactLine`), about paragraphs (searched by the assistant), skills, socials, email, CV, timeline, accent colour, `askEndpoint` |
| `src/data/projects.json` | Every project write-up and the assistant's project passages (edit in `/admin.html`) |
| `src/data/chapters.js` | Which projects the network draws, the shape, and the words beside it |
| `src/data/eval.js` | The assistant's test questions and the passages that answer them |

- **Timeline:** `work` entries come first, side by side, each with its `line` and the projects whose `org` starts with the same word as its `place`; the rest is a short list below. The jobs that run until `now` are also named in the opening. The section stays hidden while `timeline` contains `[placeholders]`. Fill in real entries and it appears, and the assistant can answer questions about it.
- **Links:** socials with `url: '#'` are hidden.
- **CV:** drop the PDF in `public/cv/` and set `cvUrl: 'cv/Ahmed-Khaled-CV.pdf'`. The button appears by itself.
- **Projects:** `short` is the project's headline and `org` sits above it (e.g. `Tailix`, `Mekdam project`). `metrics` is a list of `{ k, v, l }` (short label, value, description): the first one shows in the list, all of them in the write-up. The chapters for Horse Recovery and Fire & Smoke count between the two values of a metric (`8.6% → 44%`), so the drawing always matches the data. Real numbers only; a project without them uses `proof`, a list of concrete facts shown as bullets under the result. `category` is `llm`, `ml` or `cv`. `art` picks the animated cover of the write-up (`chat`, `fusion`, `photo`, `fields`, `boxes`, `stream`, `fit`, `curves`, `clusters`, and the older `hourglass`, `chunks`, `grid`, `wave`, `calendar`); an uploaded screenshot replaces it. A project's **Code** button only appears when `github` points at a repository, not your profile.
- **Architecture diagrams:** each project's `flow` is `{ nodes, edges }`. A node is `{ id, c, r, label, note?, kind? }`: `c`/`r` its column and row on a small grid, `kind` one of `in`, `model`, `code`, `guard`, `out`, `cut` (removed or shelved). An edge is `{ from, to, label?, kind? }` (`kind: 'dash'` for side paths). Every label and note, split on ` · `, must appear word for word in that project's own text (problem, approach, results, proof, tech, metrics); `npm run verify` fails otherwise, so a diagram can't claim anything the write-up doesn't.
- **Recruiter view:** uses `title`, `location`, `status`, `lookingFor`, `workAuth`, `languages`, the `work` and `education` timeline entries, the first `metrics` entry of each project and the first three `skillGroups`.
- **Assistant:** `lookingFor` in `site.js` tells it what roles you want. Every passage is about you, so your name is ignored when it searches.

### The admin page — `/admin.html`

Add, edit, reorder and delete projects from the browser, with screenshot upload; every save is a git commit that redeploys. Sign in with a GitHub fine-grained token limited to this repository (Contents: read and write). The form edits `short`, `org`, `metrics`, `proof` and `art` too, and keeps any field it doesn't show.

## The models

- **The land:** `python scripts/loss_surface.py path/to/mnist.npz` retrains the two copies (JAX, a few seconds) and writes `public/model/land.dat`: the loss on 400 test digits at 256 × 256 points of the slice, on a log scale. `public/dune.jpg` is the same picture for browsers without WebGL2; `public/og.jpg` is the link preview.
- **Digits:** `scripts/train_digits.py` trains the MLP (784 → 128 → 64 → 10, 109,386 parameters, 97.29% on the MNIST test set) and exports raw Float32 weights to `public/model/digits.dat`; `scripts/export_probe.py` exports 1,000 MNIST **test** digits (`probe.dat`) used for every accuracy the site shows.
- **Camera:** `public/mediapipe/face_detector.tflite` and `public/mediapipe/gesture_recognizer.task` (MediaPipe, Apache 2.0) are committed; the WebAssembly runtime is copied from `node_modules` on every build (`scripts/copy-mediapipe.mjs`), so it is not in git. The face model loads first so head tracking starts quickly; the larger hand model follows in the background.

- **Names:** `scripts/train_names.py` (JAX) trains the transformer on `scripts/data/names.txt` (2,528 spellings) and exports int8 weights to `public/model/names.dat`. On 249 names it never saw it writes 45% exactly as listed and 76% within one letter (`scripts/names_eval.json`); many of the rest are other accepted spellings, which is why the page offers alternatives.
- **Robot:** the body is the [Unitree G1](https://github.com/google-deepmind/mujoco_menagerie/tree/main/unitree_g1) from MuJoCo Menagerie (BSD-3, `public/model/robot-license.txt`), without the logo. `python scripts/robot_model.py path/to/unitree_g1/g1.xml` turns it into `public/model/robot.dat` (31,000 triangles, 0.55 MB) and `src/data/robot.json`: the real masses, joints, ranges and motor limits, seen from the side. The physics is two-dimensional, 11 parts and 10 motors; the sway of the hips, the turn of the shoulders and the look of the head are added when it is drawn. Walking is learned in the browser, starting from a fixed blank brain that is known to be a quick learner; if one gets nowhere it takes another. The arms swing by a reflex, each with the opposite leg, and the brain only trims that: left to itself it holds them out behind its back. `src/data/robot-brains.json` holds a few ways of getting up, learned beforehand by CMA-ES (`node scripts/train_robot.mjs rise0|rise1`), which give the training its starting poses, and a finished walker (`train_robot.mjs walk`), used only in the still version and where workers are not available.
- **Words:** `python scripts/word_space.py enar.txt` picks 780 English and 192 Arabic everyday words from [ConceptNet Numberbatch](https://github.com/commonsense/conceptnet-numberbatch) 19.08 (CC BY-SA 4.0; `public/model/words.json` is shared under the same licence), lays them out in three dimensions with UMAP, and notes the nearest words to each section's word. The layout is a projection of 300 dimensions; the numbers on screen are the real similarities.
- **Satellite map:** `python scripts/satellite.py [folder]` reads five passes of Sentinel-2 over Doha and one clear one straight from the public bucket, blends the two tiles, and writes `public/map/`: the five pictures, six measurements for each of 18,816 half-kilometre squares on each day (`cells.bin`), and 94 close-ups two kilometres wide. The kinds of land it is scored against come from ESA WorldCover 2021: a square is green or city when a quarter of it is.
- **Horse:** `node scripts/train_horse.mjs [seconds] [seed] [out] [start from]` evolves the runner in `src/data/horse.json` that the network draws beside the endurance project.

`npm run verify` runs seven checks: the digit engine reproduces the Python logits and the probe accuracy; unit tests for the vision geometry; the architecture-diagram fact check; the name engine writes exactly what the JAX model wrote, attention included; and the horse physics conserves energy in free flight, the runner stays up and uses all four legs, and a blank brain learns; the same for the robot: energy, the finished walker on slopes, getting up from falls, and a blank brain that learns to walk from its own feet; and the satellite map: cleaning beats clouds on made-up days, a handful of answers reaches the score the page promises from many starting points, questions become the right searches, distances match a brute-force count, and the answer function lets nothing but a valid search out.

## The live assistant

`api/ask.js` writes the answers. It runs on Vercel, next to the site, and calls **Groq** first and **OpenRouter** when Groq is rate-limited or down. Both serve `gpt-oss-120b`, so answers read the same whichever one replies, and both have free tiers. Without a key, or anywhere the function cannot be reached, the assistant quotes the best-matching passage instead.

1. Get a key from [console.groq.com](https://console.groq.com/keys).
2. In the Vercel project, open **Environment Variables** and add `GROQ_API_KEY`. `OPENROUTER_API_KEY` is an optional second one.
3. Redeploy: a new variable only counts for deployments made after it.
4. Open `/api/ask` on the site. It says whether the assistant works there, and if not, why.

The copy on GitHub Pages cannot run the function itself, so it asks the one on Vercel: `askHome` in `src/data/site.js` is that address. Change it if the Vercel address changes.

More variables, all optional: `PROVIDERS` (try order, e.g. `openrouter,groq`), `GROQ_MODEL`, `OPENROUTER_MODEL`, `REASONING_EFFORT`.

How it stays safe and cheap:

- The browser sends only `{ question, ids }`. The function looks the passages up in its own copy of the site's data and rebuilds the prompt itself, so it can't be used as a general-purpose proxy. Questions are capped at 300 characters.
- Only the site itself and its GitHub Pages copy may call it, and each visitor gets about 6 questions a minute.
- The keys stay in Vercel: they never reach the browser or the repository.
- The page shows which model and provider wrote each answer.

## Motion

Full motion plays for everyone by default. `?motion=0` gives the static version: robots caught in mid-stride, no moonrise, no smooth scroll, no flight between sections, no reveals, no autoplay.

## Deploy

Pushing to `master` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages. A Vercel project linked to the repository builds the same commit and runs `api/ask.js` with it.
