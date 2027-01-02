# Ahmed Khaled, AI Engineer

The site that looks back. Every project is an eye, and what the project is working on is reflected in it. Two pages: the front page, and a staring contest with a falcon.

## The front page (`index.html`, `src/main.js`)

Six places, and between them you fall: into the pupil of the eye in front of you, through the scene it was looking at, and out towards the next eye. One swipe, one notch of the wheel or one key is one fall. `pos.s` in `src/main.js` is where you are (0 to 5), and everything on the screen follows from it, so a finger can pull you halfway in and let go again.

- **The opening.** A gold circle fills up with the real download, turns out to be the ring around a falcon's eye, the eye opens, and you fall through all nine eyes, one inside the other, until the headline comes flying out of the last one. A tap, a key or a scroll skips it. The second time there is no flight.
- **The letters** (`src/site/text.js`): a pupil swallows every headline, letter by letter, and the next one throws the new one out. At rest they get out of the way of the cursor and spring back.
- **The falcon** follows the finger or cursor. When nothing moves for a moment it looks at the contact button.
- **Three projects:** a cat (Ask Tailix), a horse (Horse Recovery) and a camera lens (Fire & Smoke). Each acts out its project (`src/site/fx.js`): nine products fly out of the cat's eye and three are picked and added up; a hundred horses run around the horse's eye and 9, then 44 of them turn gold; the camera ignores one bad frame, then locks on to the fire. Press an eye and something comes loose. **Look inside** falls through the pupil into the scene that was reflected in it, and the write-up opens next to it (`src/site/inside.js`). Every write-up has its own link: `/#work/<id>`.
- **The wall:** all eight projects at once, all watching.
- **The end:** the last eye opens and takes in all the others.
- **The 30-second version** (`src/site/recruiter.js`): plain paper, for someone screening candidates, with **Copy as text**. Direct link: `/#recruiter`.
- **The assistant** (`src/site/ask.js`): the small eye in the corner. It searches the site in the browser, asks a language model through `api/ask.js`, and shows its sources. It can also open a project or go to a section. If nothing on the site looks like the question, the model is not asked.

## The staring contest (`lab.html`, `src/lab.js`)

You against the falcon; the first to blink loses. A pretrained face model (MediaPipe Face Landmarker) scores how shut each eye is, in the browser: the video never leaves the device, and nothing loads until the visitor presses start. The countdown learns what open eyes look like for this person, so glasses and narrow eyes do not count as a blink (`src/eye/stare.js`, tested by `npm run verify`). Without a camera, hold a finger down and let go when you blink. **Dare a friend** shares a link with the time to beat.

## How the eyes work (`src/eye`)

| File | What it does |
|---|---|
| `shaders.js` | The WebGL2 shaders. For every pixel: a ray through the clear dome of the eye, bent onto the iris; a pupil that opens and closes; the reflection of a live drawing; lids that slide or fold; light and depth that follow the cursor |
| `stage.js` | Loads the pictures and draws an eye, or the scene inside it, anywhere on the canvas |
| `eyes.js` | The measurements of each eye |
| `living.js` | What makes them look alive: quick jumps, small tremors, blinks, a pupil that opens when something is interesting |
| `scenes.js` | The nine moving drawings the eyes reflect. They are illustrations with made-up products, and the site says so |
| `layout.js` | Where an eye goes on the screen, and where its reflection is |
| `show.js` | What the canvas shows for every place on the page: the falls, the wall, the dive into a project, the opening |

The skin, feathers and metal are pictures, rendered once in Blender from the code in `scripts/eyes`, in layers: eye open with a hole where the eyeball goes, eye shut, how much of the light is the warm lamp, and depth. `scripts/eyes/README.md` says how to render them again. Without WebGL2 the page shows still pictures; `?motion=0` is a still version, and so is **Motion off** on the last screen. A device set to reduce motion is asked once which one it wants, and the answer is kept.

**Stack:** plain JavaScript, [Vite](https://vitejs.dev), [GSAP](https://gsap.com) for the movement (timelines, SplitText, ScrambleText, CustomEase), WebGL2 without a library, [MediaPipe](https://ai.google.dev/edge/mediapipe) in the staring contest. Type: Bricolage Grotesque, Hanken Grotesk, and Alexandria for Arabic, all self-hosted.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run verify   # the short lines against the write-ups, the assistant's search, the blink referee
```

`dev` and `build` first copy MediaPipe's WebAssembly files into `public/` (`scripts/copy-mediapipe.mjs`).

## Editing content

| File | Controls |
|---|---|
| `src/data/site.js` | Name, status, contact, CV, WhatsApp, your own eye video, jobs, skills, what the assistant knows about you |
| `src/data/projects.json` | Every write-up (edit in `/admin.html`) |
| `src/data/projects-eyes.js` | The short lines, and which eye belongs to which project. The first three are also written out in `index.html`; `npm run verify` checks that they match, and that every number in them is in the write-up |
| `src/data/eval.js` | The assistant's test questions and the passages that answer them |

**The CV** is `public/cv/Ahmed-Khaled-CV.pdf`. `scripts/cv.mjs` writes it from `site.js` and the write-ups, and stops if a number in it is not on the site; run it again after a change, or replace the file with your own.

**Slots that stay hidden until they are filled:**

- **WhatsApp:** set `whatsapp` to the number with its country code. It becomes the main button on the last screen.
- **Your own eye:** put a short clip in `public/eyes/` and set `eyeVideo: 'eyes/me.mp4'`. It should start close on one eye and pull back to the face. It plays on the last screen, instead of the falcon.
- **Screenshots:** upload them to a project in `/admin.html`; they show in its write-up.

### The admin page: `/admin.html`

Add, edit, reorder and delete projects from the browser, with screenshot upload; every save is a git commit that redeploys. Sign in with a GitHub fine-grained token limited to this repository (Contents: read and write). A project added there is known to the assistant at once; to give it an eye on the wall, add a line to `src/data/projects-eyes.js`.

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
- Only the site itself and its GitHub Pages copy may call it, and each visitor gets about 8 questions a minute.
- The keys stay in Vercel: they never reach the browser or the repository.
- **How it found this**, under each answer, names the model and provider that wrote it.

## Deploy

Pushing to `master` runs `.github/workflows/deploy.yml`, which builds the site and publishes it to GitHub Pages. A Vercel project linked to the repository builds the same commit and runs `api/ask.js` with it.
