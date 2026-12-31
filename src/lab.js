// ------------------------------------------------------------------
// The staring contest: you against the falcon. A pretrained face model
// (MediaPipe) runs in the browser and scores how shut each eye is; what
// counts as a blink is learnt during the countdown (eye/stare.js). Frames
// never leave the device. Without a camera it is a game of honesty: hold
// a finger down and let go when you blink.
// ------------------------------------------------------------------
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import './styles/site.css';
import './styles/lab.css';
import { createStage } from './eye/stage.js';
import { living, clamp, mix, ease } from './eye/living.js';
import { EYES } from './eye/eyes.js';
import { place, FADE } from './eye/layout.js';
import { BlinkWatch, verdict, taunt } from './eye/stare.js';

const $ = (id) => document.getElementById(id), BASE = import.meta.env.BASE_URL, q = new URLSearchParams(location.search), root = document.documentElement;
const calm = q.get('motion') === '0' || matchMedia('(prefers-reduced-motion: reduce)').matches; root.classList.toggle('calm', calm);
const canvas = $('stage'), you = $('you'), yours = $('you-eye').getContext('2d'); let stage = null; try { stage = createStage(canvas); } catch { /* no WebGL */ } if (!stage) root.classList.add('flat');
const now = () => performance.now() / 1000, coarse = matchMedia('(pointer: coarse)').matches, wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

let state = 'ready', W = 1, H = 1, FH = 1, tall = false, duel = 0, duelGoal = 0, quality = 1; // duel: 0 the falcon alone, 1 face to face
const show = (s) => { state = s; document.body.dataset.state = s; for (const id of ['ready', 'wait', 'play', 'over']) $(id).hidden = id !== (s === 'count' ? 'wait' : s); };
function measure() { W = root.clientWidth; H = innerHeight; FH = Math.max(H, canvas.clientHeight || H); tall = W < H * 1.02; root.classList.toggle('tall', tall); stage?.resize(W, FH, Math.min(devicePixelRatio || 1, 2) * quality); const d = ringSize(); root.style.setProperty('--you', `${d}px`); }
const ringSize = () => (tall ? Math.min(W * 0.6, H * 0.31) : Math.min(W * 0.34, H * 0.58));
const against = () => { const d = ringSize(), half = d / (2 * EYES.falcon.size); return tall ? { cx: W / 2, cy: H * 0.095 + d * 0.5 + 24, half } : { cx: W * 0.27, cy: H * 0.45, half }; };
addEventListener('resize', measure); measure();

// ---------- the falcon ----------
const bird = living('falcon', { calm, seed: 3 }), hand = { x: 0, y: 0, at: -9 }; addEventListener('pointermove', (e) => { hand.x = e.clientX; hand.y = e.clientY; hand.at = now(); }, { passive: true });
const mood = { near: 0, flash: 0, pupil: 1, shake: 0, face: [0, 0] }; let last = now(), slow = 0, frames = 0;
function frame() {
  requestAnimationFrame(frame); if (!stage || document.hidden) return; const t = now(), dt = Math.min(0.05, t - last), real = t - last; last = t;
  if (real < 0.3) { frames++; if (real > 0.03) slow++; if (frames === 50) { if (slow > 30 && quality > 0.45) { quality *= 0.78; measure(); } frames = slow = 0; } }
  duel += (duelGoal - duel) * (calm ? 1 : Math.min(1, dt * 4.5)); const L0 = place('falcon', W, H, tall), L1 = against(), k = ease(duel), f = FADE[tall ? 'tall' : 'wide'], push = 1 + 0.34 * mood.near;
  const L = { cx: mix(L0.cx, L1.cx, k), cy: mix(L0.cy, L1.cy, k), half: L0.half * Math.pow(L1.half / L0.half, k) * push }, sh = mood.shake * 0.006;
  const target = state === 'play' || state === 'count' ? (tall ? [mood.face[0], -0.30 + mood.face[1]] : [0.36 + mood.face[0], mood.face[1]]) : t - hand.at < 2.5 ? [(hand.x - L.cx) / Math.max(W, H) * 1.5, -(hand.y - L.cy) / Math.max(W, H) * 1.5] : [0, 0];
  bird.want = mood.pupil; bird.update(dt, t, target, { sleepy: state === 'play' || state === 'count' ? 1e6 : 1 });
  const off = tall ? [0, 1, mix(f[2], 0.36, k), mix(f[3], 0.66, k)] : [mix(1, -1, k), 0, mix(0, 0.40, k), mix(0.56, 0.72, k)]; // the dark side moves to where your eye is
  stage.clear(); stage.eye('falcon', { x: 0, y: 0, w: W, h: FH }, { ...L, gaze: bird.gaze, lid: bird.lid, pupil: bird.pupil, light: [1 + mood.flash, 1 + mood.flash * 0.6], par: [bird.gaze[0] * 0.03 + Math.sin(t * 61) * sh, bird.gaze[1] * 0.03 + Math.cos(t * 53) * sh], fade: Math.abs(off[0]) + off[1] < 0.35 ? [0, 0, 0, 1] : off, expo: 1.16, sceneWidth: 640 }, t);
}

// ---------- the camera ----------
let video = null, marker = null, stream = null, seenEye = null, score = null, scoreAt = -9, loop = 0;
async function load() {
  if (marker) return; const err = console.error; console.error = (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('INFO: ')) return; err.apply(console, a); }; // MediaPipe prints its INFO lines as errors
  const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision'), files = await FilesetResolver.forVisionTasks(`${BASE}mediapipe/wasm`), o = (delegate) => ({ baseOptions: { modelAssetPath: `${BASE}mediapipe/face_landmarker.task`, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true });
  try { marker = await FaceLandmarker.createFromOptions(files, o('GPU')); } catch { marker = await FaceLandmarker.createFromOptions(files, o('CPU')); }
}
async function camera() {
  if (stream) return; if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('none'), { name: 'NotFoundError' });
  stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false }); video ||= Object.assign(document.createElement('video'), { muted: true, playsInline: true }); video.srcObject = stream; await video.play();
}
function stopCamera() { cancelAnimationFrame(loop); loop = 0; stream?.getTracks().forEach((t) => t.stop()); stream = null; score = null; seenEye = null; }
addEventListener('pagehide', stopCamera); document.addEventListener('visibilitychange', () => { if (document.hidden && stream) { stopCamera(); if (state !== 'over' && state !== 'ready') { duelGoal = 0; show('ready'); } } });
let at = -1;
function watch() {
  loop = requestAnimationFrame(watch); if (!video || video.readyState < 2 || !marker) return; const vw = video.videoWidth, vh = video.videoHeight;
  if (video.currentTime !== at) { at = video.currentTime; const r = marker.detectForVideo(video, performance.now()), m = r.faceLandmarks[0], b = r.faceBlendshapes?.[0]?.categories; scoreAt = now();
    if (m && b) { const g = (n) => b.find((c) => c.categoryName === n)?.score ?? 0; score = [g('eyeBlinkLeft'), g('eyeBlinkRight')]; const A = [m[33], m[133], m[159], m[145]], B = [m[362], m[263], m[386], m[374]], w = (e) => Math.hypot((e[0].x - e[1].x) * vw, (e[0].y - e[1].y) * vh), e = w(A) >= w(B) ? A : B, c = { x: (e[0].x + e[1].x + e[2].x + e[3].x) / 4 * vw, y: (e[0].y + e[1].y + e[2].y + e[3].y) / 4 * vh, w: w(e) }; const k = seenEye ? 0.4 : 1; seenEye = seenEye ? { x: mix(seenEye.x, c.x, k), y: mix(seenEye.y, c.y, k), w: mix(seenEye.w, c.w, k * 0.5) } : c; mood.face = [clamp((0.5 - m[168].x) * 0.35, -0.12, 0.12), clamp((0.45 - m[168].y) * 0.35, -0.1, 0.1)]; } else score = null; onScore?.(score); }
  const s = 560, e = seenEye; yours.setTransform(1, 0, 0, 1, 0, 0); yours.fillStyle = '#0b0a09'; yours.fillRect(0, 0, s, s); if (!e) return; const side = e.w * 2.15; yours.setTransform(-1, 0, 0, 1, s, 0); yours.imageSmoothingQuality = 'high'; yours.drawImage(video, e.x - side / 2, e.y - side / 2, side, side, 0, 0, s, s); // mirrored, like a mirror
}
let onScore = null;

// ---------- the game ----------
const blink = new BlinkWatch(); let began = 0, limit = 45, ticking = 0, mode = 'camera', beat = +q.get('beat') || 0, bestT = 0; try { bestT = +localStorage.getItem('stare') || 0; } catch { /* private window */ }
const say = (a, b = '') => { $('wait-t').textContent = a; $('wait-s').textContent = b; };
if (beat > 0) { $('ready-h').textContent = `Beat ${beat.toFixed(1)} seconds.`; $('ready-p').textContent = 'Someone outstared you to a falcon. Your camera watches your eyes, the video never leaves your device, and the first to blink loses.'; }
if (bestT) $('best').textContent = `Your best: ${bestT.toFixed(1)} seconds.`;
async function begin() {
  mode = 'camera'; document.body.classList.remove('no-cam'); $('hold').hidden = true; Object.assign(mood, { near: 0, flash: 0, pupil: 1, shake: 0 }); show('wait'); say('Waking it up', 'Allow the camera when your browser asks. The first time takes a few seconds.');
  try { const c = camera(); c.catch(() => {}); await load(); await c; } catch (e) { stopCamera(); duelGoal = 0; show('ready'); $('ready-p').textContent = e.name === 'NotAllowedError' ? 'No camera, no problem. You can play by holding a finger down and letting go when you blink.' : e.name === 'NotFoundError' ? 'I can’t find a camera here. You can still play by holding a finger down and letting go when you blink.' : 'The camera didn’t start. You can still play by holding a finger down and letting go when you blink.'; return; }
  if (state !== 'wait') return; duelGoal = 1; if (!loop) watch(); say('Look at the falcon', 'Hold your phone or screen at arm’s length, with light on your face.'); const t0 = now(); while (!score) { await wait(0.1); if (state !== 'wait') return; if (now() - t0 > 6) say('I can’t see your eyes', 'Come closer, or find more light.'); }
  blink.reset(); onScore = (s) => { if (s) blink.learn(s[0], s[1], now()); }; if (await count()) go();
}
async function count() { show('count'); for (const n of ['3', '2', '1']) { say(n, n === '3' ? 'Blink now, while you still can.' : ''); await wait(0.85); if (state !== 'count') return false; } return true; }
function go() {
  show('play'); began = now(); limit = 34 + Math.random() * 24; if (mode === 'camera') { blink.ready(); onScore = (s) => { if (state !== 'play') return; const r = blink.feed(s?.[0] ?? null, s?.[1] ?? null, now()); if (r === 'blink') end('you'); else if (r === 'gone') end('gone'); }; }
  clearInterval(ticking); ticking = setInterval(tick, 50);
}
function tick() { // it plays dirty: closer, wider, brighter
  if (state !== 'play') return; const s = now() - began; $('clock').textContent = s.toFixed(1); const w = taunt(s); if ($('taunt').textContent !== w) $('taunt').textContent = w;
  mood.near = ease((s - 9) / 22); mood.pupil = 1 + 0.6 * ease((s - 5) / 4) * (0.7 + 0.3 * Math.sin(s * 1.1)); mood.flash = calm ? 0 : 0.5 * Math.max(0, 1 - Math.abs(s - 14) / 0.5) + 0.45 * Math.max(0, 1 - Math.abs(s - 29) / 0.8); mood.shake = calm ? 0 : Math.max(0, 1 - Math.abs(s - 21) / 0.35);
  if (mode === 'camera' && now() - scoreAt > 1.5) { end('gone'); return; } if (s > limit) end('it');
}
function end(who) {
  if (state !== 'play') return; const s = now() - began; clearInterval(ticking); onScore = null; if (who === 'it') bird.blink(now()); else if (!calm) setTimeout(() => bird.blink(now()), 900);
  const won = who === 'it', t = s.toFixed(1); show('over'); $('hold').hidden = true; duelGoal = 0; Object.assign(mood, { near: 0, flash: 0, pupil: won ? 0.8 : 1.4, shake: 0 }); $('over-h').textContent = `${t} seconds.`; $('over-p').textContent = who === 'gone' ? 'You looked away. That counts.' : beat && s > beat ? `You beat ${beat.toFixed(1)}. ${verdict(s, won)}` : verdict(s, won);
  if (s > bestT) { bestT = s; try { localStorage.setItem('stare', t); } catch { /* private window */ } } $('again').focus({ preventScroll: true }); $('share').dataset.t = t; $('share').textContent = 'Dare a friend'; setTimeout(() => { if (state === 'over') stopCamera(); }, 1200);
}
$('start').addEventListener('click', begin); $('again').addEventListener('click', () => (mode === 'camera' ? begin() : beginHold())); $('hold-start').addEventListener('click', beginHold);
function beginHold() { mode = 'hold'; document.body.classList.add('no-cam'); held = false; Object.assign(mood, { near: 0, flash: 0, pupil: 1, shake: 0 }); show('wait'); say('Eyes on the falcon'); $('hold').hidden = false; $('hold').focus({ preventScroll: true }); }
let held = false; const press = async (e) => { if (mode !== 'hold' || held || state !== 'wait' || (e.type === 'keydown' && e.key !== ' ' && e.key !== 'Enter')) return; e.preventDefault(); held = true; $('hold').classList.add('on'); if (await count()) { if (held) go(); else if (state === 'count') { show('wait'); say('Hold it down'); } } }, release = () => { if (!held) return; held = false; $('hold').classList.remove('on'); if (state === 'play') end('you'); else if (state === 'count') { show('wait'); say('Hold it down'); } };
$('hold').addEventListener('pointerdown', press); $('hold').addEventListener('keydown', press); $('hold').addEventListener('contextmenu', (e) => e.preventDefault()); ['pointerup', 'pointercancel', 'keyup', 'blur'].forEach((n) => addEventListener(n, release));
$('share').addEventListener('click', async () => { const t = $('share').dataset.t, url = `${location.origin}${location.pathname}?beat=${t}`, text = `I stared at a falcon for ${t} seconds. Beat that.`; try { if (navigator.share && coarse) await navigator.share({ title: 'Don’t blink.', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); $('share').textContent = 'Link copied'; } } catch (e) { if (e.name !== 'AbortError') $('share').textContent = 'Copy failed'; } });

show('ready'); if (stage) { const size = coarse || Math.min(innerWidth, innerHeight) < 700 ? 'mid' : 'big'; stage.load('falcon', size).then(() => { root.classList.add('up'); requestAnimationFrame(frame); }).catch(() => root.classList.add('up', 'flat')); } else root.classList.add('up');
if (import.meta.env.DEV || q.has('debug')) window.__stare = { go, end, begin, show, mood, blink, get state() { return state; }, fake: (a) => onScore?.(a), touch: () => { scoreAt = now(); }, duel: (v) => { duelGoal = v; } };
