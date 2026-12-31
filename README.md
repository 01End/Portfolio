# Ahmed Khaled, AI Engineer

Two pages. The front page is about building with language models; the lab is where the machine learning experiments live.

One rule runs through the design: **what a model makes is round and orange, what code makes is square and navy, what a person writes is white.** The text itself follows it: headlines about models are set in rounded letters, headlines about code go sharp as you scroll to them (the ROND axis of Google Sans Flex).

## The front page

- **The message** (`src/site/bubble.js`). Three dots, then one giant message with the name in it. It shrinks into the corner as you scroll, where it is the assistant, and grows back at the end for you to write in. One shape does all of it: a ring of points on springs, so it gives when you touch it.
- **Ask Tailix** (`src/site/run.js`, `shop.js`). A replica with made-up products: the model's words fly over the line and land as priced rows that only code can write. Try to talk the price down. A few word lists play the model's part, and the page says so.
- **Search** (`src/site/find.js`, `products.js`). One question, looked up by spelling and by meaning, and the two lists joined with reciprocal rank fusion. The spelling half is real trigram matching over normalised Arabic and English; meaning is twelve numbers a product, set by hand, and the page says that too.
- **The vaccine booklet** (`src/site/book.js`). Handwriting in, fields out, and a date that does not exist gets refused by a real date check.
- **The tests** (`src/site/tests.js`). The assistant's 30 test questions run in the visitor's browser against the search it really uses, misses included.
- **The assistant** (`src/site/ask.js`). Every step is written down as it happens. It can also do things: open a project, go to a section. If nothing in the portfolio looks like the question, the model is not asked.
- **The other work, the jobs, contact** (`src/site/parts.js`), filled from `src/data`. Every project opens a write-up with its diagram, linkable as `/#work/<id>` (`src/js/sheet.js`). "Open to work" opens a 30-second view for recruiters, with **Copy as text**; link straight to it with `/#recruiter`.
- **On a phone** it is laid out again: the hard half goes under the soft one and things fall down across the line. **Two looks**, daylight and night; the choice is remembered.

## The lab (`lab.html`, `src/lab.js`)

- **The opening.** A robot falls out of the night sky and lands on one knee and one fist. Then it tries to walk with a blank brain, and falls. From that moment a worker in the visitor's browser trains the same physics with an evolution strategy, and every robot on screen walks with the best brain so far. Within a minute or less it walks. Every click drops another one. How they land and get up is staged (`src/js/landing.js`); every step they take is the simulation. `src/js/lab/robot-sim.js` is the body and the physics, `robot-worker.js` the learning, `src/js/robots.js` what they do, `robot-figure.js` how they look, `dune.js` the sand and the light, `grade.js` the colours. The shape of the land is the loss surface of the digit network (`scripts/loss_surface.py`).
- **Into the robot.** Scrolling goes in through the eye of one of them, onto the network: 784 → 128 → 64 → 10, on a from-scratch engine, reading real MNIST test digits or one you draw. **Why?** paints a SmoothGrad saliency map, **Break it** switches off the 10 hardest-firing neurons, **Fool it** runs a PGD attack.
- **Going somewhere.** A link in the lab's bar opens onto a space of 972 real words, English and Arabic, placed by their embeddings, and you fly through it to the section you asked for (`src/js/crossing.js`, `scripts/word_space.py`).

Then three things to try, one out at a time (`src/js/lab/room.js`). The ones that are not out load nothing and draw nothing.

| | What it is | Where |
|---|---|---|
| **It has never seen Qatar** | Data cleaning, computer vision, machine learning and a language model in one piece, each step standing on the one before. **Clean:** five real Sentinel-2 pictures of Doha, each spoiled by clouds, hang above a table; wherever you move, the five days line up from dark to bright and the second darkest stays. **Teach:** a softmax classifier that starts from nothing lifts the square it is least sure about and asks what it is (active learning). Every answer trains it again in about 15 ms, and the map changes in a wave. Six answers bring it to about 91% agreement with ESA's own map; the same answers on the uncleaned pictures get about 80%. **Ask:** a language model turns a question into a small search, which is checked and then run on the taught map, so no number comes from the language model. Without a server a small parser reads the question. | `src/js/lab/earth.js`, `landmodel.js`, `mapquery.js`, `earth-gl.js`, `earth-flat.js` (no WebGL) |
| **Write the answer in the air** | Sums against the clock. Write each answer with a mouse, a finger, or in mid-air in front of the camera: thumb and finger together is ink, apart is not, an open hand held still clears the page. One hand holds the pen and every other hand is ignored. The digit network is the judge. | `src/js/lab/sums.js`, `AirPen` and `HandLock` in `visionlogic.js` |
| **Your name, in Arabic** | A character-level transformer (380,064 parameters) spells any name in Arabic and shows which English letters each Arabic letter came from: the lines are its attention weights. | `src/js/lab/your-name.js`, `names-engine.js` |

**Camera.** One opt-in camera, in the lab (`src/js/camera.js`). Two pretrained MediaPipe models run in WebAssembly: a face detector and a gesture recognizer. Only the one in use gets every frame. The geometry on top is in `src/js/visionlogic.js`: the pen in the air works on the 3D hand, so tilting it does not break a stroke. Raising your hand takes you to the assistant. A pill with a stop button stays on screen while it runs (on a phone, the lab has its own); frames never leave the tab, and it pauses when the tab is hidden.

**Stack:** Vanilla JS + [Vite](https://vitejs.dev) · [GSAP](https://gsap.com) (ScrollTrigger, SplitText) · [Lenis](https://lenis.darkroom.engineering) · [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer) (o200k_base, lazy) · in the lab WebGL2 and [three.js](https://threejs.org) (lazy) · self-hosted Google Sans Flex, Google Sans Code, Alexandria and Caveat, plus Reem Kufi, Aref Ruqaa and Amiri for the lettering styles in the lab.

**Logo:** one solid piece, every line upright, level or at 45 degrees, with a dot the same gap from each side. It lives in `public/logo.svg` (also stencilled on the robots), `public/favicon.svg`, the PNG icons, and inline as the `#ak-logo` symbol at the top of both pages.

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
| `src/data/site.js` | Name, title, tagline, the line under "Your turn." (`contactLine`), about paragraphs (searched by the assistant), skills, socials, email, CV, timeline, `askEndpoint` |
| `src/data/projects.json` | Every project write-up and the assistant's project passages (edit in `/admin.html`) |
| `src/data/eval.js` | The assistant's test questions and the passages that answer them |

- **Timeline:** `work` entries come first, side by side, each with its `line` and the projects whose `org` starts with the same word as its `place`; the rest is a short list below. The jobs that run until `now` are also named in the opening.
- **Links:** socials with `url: '#'` are hidden.
- **CV:** drop the PDF in `public/cv/` and set `cvUrl: 'cv/Ahmed-Khaled-CV.pdf'`. The button appears by itself.
- **Projects:** `short` is the project's headline and `org` sits above it (e.g. `Tailix`, `Mekdam project`). `metrics` is a list of `{ k, v, l }` (short label, value, description): they show in the write-up. Real numbers only; a project without them uses `proof`, a list of concrete facts shown as bullets under the result. `category` is `llm`, `ml` or `cv`. `art` picks the animated cover of the write-up (`chat`, `fusion`, `photo`, `fields`, `boxes`, `stream`, `fit`, `curves`, `clusters`, and the older `hourglass`, `chunks`, `grid`, `wave`, `calendar`); an uploaded screenshot replaces it. A project's **Code** button only appears when `github` points at a repository, not your profile.
- **Architecture diagrams:** each project's `flow` is `{ nodes, edges }`. A node is `{ id, c, r, label, note?, kind? }`: `c`/`r` its column and row on a small grid, `kind` one of `in`, `model`, `code`, `guard`, `out`, `cut` (removed or shelved). An edge is `{ from, to, label?, kind? }` (`kind: 'dash'` for side paths). Every label and note, split on ` · `, must appear word for word in that project's own text (problem, approach, results, proof, tech, metrics); `npm run verify` fails otherwise, so a diagram can't claim anything the write-up doesn't.
- **Recruiter view:** uses `title`, `location`, `status`, `lookingFor`, `workAuth`, `languages`, the `work` and `education` timeline entries, the first `metrics` entry of each project and the first three `skillGroups`.
- **Assistant:** `lookingFor` in `site.js` tells it what roles you want. Every passage is about you, so your name is ignored when it searches.

### The admin page — `/admin.html`

Add, edit, reorder and delete projects from the browser, with screenshot upload; every save is a git commit that redeploys. Sign in with a GitHub fine-grained token limited to this repository (Contents: read and write). The form edits `short`, `org`, `metrics`, `proof` and `art` too, and keeps any field it doesn't show.

## The models

- **The land:** `python scripts/loss_surface.py path/to/mnist.npz` retrains the two copies (JAX, a few seconds) and writes `public/model/land.dat`: the loss on 400 test digits at 256 × 256 points of the slice, on a log scale. `public/dune.jpg` is the same picture for browsers without WebGL2; `public/lab.webp` is that picture in the site's colours; `public/og.jpg` and `og-lab.jpg` are the link previews.
- **Digits:** `scripts/train_digits.py` trains the MLP (784 → 128 → 64 → 10, 109,386 parameters, 97.29% on the MNIST test set) and exports raw Float32 weights to `public/model/digits.dat`; `scripts/export_probe.py` exports 1,000 MNIST **test** digits (`probe.dat`) used for every accuracy the site shows.
- **Camera:** `public/mediapipe/face_detector.tflite` and `public/mediapipe/gesture_recognizer.task` (MediaPipe, Apache 2.0) are committed; the WebAssembly runtime is copied from `node_modules` on every build (`scripts/copy-mediapipe.mjs`), so it is not in git. The face model loads first so head tracking starts quickly; the larger hand model follows in the background.

- **Names:** `scripts/train_names.py` (JAX) trains the transformer on `scripts/data/names.txt` (2,528 spellings) and exports int8 weights to `public/model/names.dat`. On 249 names it never saw it writes 45% exactly as listed and 76% within one letter (`scripts/names_eval.json`); many of the rest are other accepted spellings, which is why the page offers alternatives.
- **Robot:** the body is the [Unitree G1](https://github.com/google-deepmind/mujoco_menagerie/tree/main/unitree_g1) from MuJoCo Menagerie (BSD-3, `public/model/robot-license.txt`), without the logo. `python scripts/robot_model.py path/to/unitree_g1/g1.xml` turns it into `public/model/robot.dat` (31,000 triangles, 0.55 MB) and `src/data/robot.json`: the real masses, joints, ranges and motor limits, seen from the side. The physics is two-dimensional, 11 parts and 10 motors; the sway of the hips, the turn of the shoulders and the look of the head are added when it is drawn. Walking is learned in the browser, starting from a fixed blank brain that is known to be a quick learner; if one gets nowhere it takes another. The arms swing by a reflex, each with the opposite leg, and the brain only trims that: left to itself it holds them out behind its back. `src/data/robot-brains.json` holds a few ways of getting up, learned beforehand by CMA-ES (`node scripts/train_robot.mjs rise0|rise1`), which give the training its starting poses, and a finished walker (`train_robot.mjs walk`), used only in the still version and where workers are not available.
- **Words:** `python scripts/word_space.py enar.txt` picks 780 English and 192 Arabic everyday words from [ConceptNet Numberbatch](https://github.com/commonsense/conceptnet-numberbatch) 19.08 (CC BY-SA 4.0; `public/model/words.json` is shared under the same licence), lays them out in three dimensions with UMAP, and notes the nearest words to each section's word. The layout is a projection of 300 dimensions; the numbers on screen are the real similarities.
- **Satellite map:** `python scripts/satellite.py [folder]` reads five passes of Sentinel-2 over Doha and one clear one straight from the public bucket, blends the two tiles, and writes `public/map/`: the five pictures, six measurements for each of 18,816 half-kilometre squares on each day (`cells.bin`), and 94 close-ups two kilometres wide. The kinds of land it is scored against come from ESA WorldCover 2021: a square is green or city when a quarter of it is.
- **Horse:** `node scripts/train_horse.mjs [seconds] [seed] [out] [start from]` evolves the runner in `src/data/horse.json`. The page no longer draws it, but the robots learn with the same evolution strategy (`src/js/lab/horse-sim.js`), which its test covers.

`npm run verify` runs nine checks. Two are for the front page: the shop never goes over budget or sells what is out of stock, and the product search ranks what it should (12,644 cases); the assistant sends answerable questions to the model and stops the ones that have nothing to do with the portfolio. The other seven: the digit engine reproduces the Python logits and the probe accuracy; unit tests for the vision geometry; the architecture-diagram fact check; the name engine writes exactly what the JAX model wrote, attention included; and the horse physics conserves energy in free flight, the runner stays up and uses all four legs, and a blank brain learns; the same for the robot: energy, the finished walker on slopes, getting up from falls, and a blank brain that learns to walk from its own feet; and the satellite map: cleaning beats clouds on made-up days, a handful of answers reaches the score the page promises from many starting points, questions become the right searches, distances match a brute-force count, and the answer function lets nothing but a valid search out.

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
- The assistant's steps show which model and provider wrote each answer.

## Motion

The front page stands still for anyone whose system asks for less motion, and `?motion=0` gives the still version of either page.

## Deploy

Pushing to `master` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages. A Vercel project linked to the repository builds the same commit and runs `api/ask.js` with it.
