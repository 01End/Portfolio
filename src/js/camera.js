// ------------------------------------------------------------------
// One opt-in camera for the whole site. Two pretrained MediaPipe models
// run in WebAssembly: a face detector (BlazeFace, 230 KB) and a gesture
// recognizer (hand landmarks + a classifier trained on real hands, 8 MB,
// loaded after the face model so head tracking starts first). Only what the
// visitor is using runs on every frame: the head model while they look
// around, the hand model while they write in the air. visionlogic.js turns
// their output into a head position, a raised hand, gestures and a pen.
// Frames never leave the browser; the camera stops when the tab hides
// or the visitor presses stop.
// ------------------------------------------------------------------
import { OneEuro, headFromFace, mainFace, isRaised, GestureGate, Hold } from './visionlogic.js';

const base = import.meta.env.BASE_URL;
const listeners = new Set();
const emit = (type, data) => listeners.forEach((fn) => fn(type, data));

let vision = null, face = null, gestures = null, stream = null, video = null;
let loop = 0, lastT = -1, lastSeen = 0;
let fpsN = 0, fpsT = 0, skipped = 0, lastHands = [];
const fx = new OneEuro({ minCutoff: 0.8, beta: 4 }), fy = new OneEuro({ minCutoff: 0.8, beta: 4 }), fz = new OneEuro({ minCutoff: 0.5, beta: 0.02 });
const gate = new GestureGate({ frames: 6, minScore: 0.6 });
const raise = new Hold(700);

export const cam = {
  state: 'off', // off | loading | on | error
  message: '',
  head: null, // smoothed { x, y, zCm } for the 3D scene; null without a face
  frame: null, // the last frame's detections (for the section that shows them)
  smoothing: true,
  quiet: false, // true while the lab uses the hand itself: the face model rests and the hand gets every frame
  handsReady: false,
  shade: null, // t in seconds → which parts of the picture the hand model must not look at (HandLock.shade), while `quiet`
  get video() { return video; },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  start, stop,
};

function setState(s, message = '') { cam.state = s; cam.message = message; emit('state', cam); }

// MediaPipe's WASM prints its TFLite INFO lines through console.error; they are not errors
let quieted = false;
function quietInfoLogs() {
  if (quieted) return;
  quieted = true;
  const err = console.error.bind(console);
  console.error = (...a) => { if (typeof a[0] === 'string' && a[0].startsWith('INFO: ')) return; err(...a); };
}

async function loadModels() {
  if (face) return;
  quietInfoLogs();
  const { FilesetResolver, FaceDetector, GestureRecognizer } = await import('@mediapipe/tasks-vision');
  vision = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
  const faceOpts = (delegate) => ({ baseOptions: { modelAssetPath: `${base}mediapipe/face_detector.tflite`, delegate }, runningMode: 'VIDEO', minDetectionConfidence: 0.5 });
  try { face = await FaceDetector.createFromOptions(vision, faceOpts('GPU')); } catch { face = await FaceDetector.createFromOptions(vision, faceOpts('CPU')); }
  // the hand model is bigger: load it in the background, head tracking runs meanwhile
  const gOpts = (delegate) => ({
    baseOptions: { modelAssetPath: `${base}mediapipe/gesture_recognizer.task`, delegate },
    runningMode: 'VIDEO', numHands: 1, // looking for a second hand reruns the slow detector on every frame
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    cannedGesturesClassifierOptions: { maxResults: -1 },
  });
  GestureRecognizer.createFromOptions(vision, gOpts('GPU'))
    .catch(() => GestureRecognizer.createFromOptions(vision, gOpts('CPU')))
    .then((g) => { gestures = g; }) // 'hands-ready' follows its first frame, which is slow while the GPU warms up
    .catch(() => emit('hands-failed', cam));
}

async function start() {
  if (cam.state === 'on' || cam.state === 'loading') return;
  setState('loading', 'Loading the face model');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera API');
    const camPromise = navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false });
    camPromise.catch(() => {}); // a refusal is dealt with below, once the models are here
    await loadModels();
    stream = await camPromise;
    if (!video) {
      video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.setAttribute('playsinline', '');
      video.className = 'cam-src';
      document.body.append(video);
    }
    video.srcObject = stream;
    await video.play();
    [fx, fy, fz].forEach((f) => f.reset());
    lastT = -1; fpsT = performance.now(); fpsN = 0;
    setState('on');
    schedule();
  } catch (e) {
    stop(true);
    setState('error', /Permission|NotAllowed|denied/i.test(String(e)) ? 'The camera is blocked. Allow it in the address bar and try again.' : 'The camera or its models could not start on this device.');
  }
}

function stop(silent) {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  if (video) video.srcObject = null;
  cancelAnimationFrame(loop); loop = 0;
  cam.head = null; cam.frame = null;
  raise.update(false, 0);
  if (!silent) setState('off');
}

function schedule() {
  if (cam.state !== 'on') return;
  if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(tick);
  else loop = requestAnimationFrame(() => tick(performance.now()));
}

// the picture with other people's hands painted black, or null when there is nothing to hide
let cover = null, cg = null;
function shaded(s, vw, vh) {
  if (!s || !(s.keep || s.hide?.length)) return null;
  if (!cover) { cover = document.createElement('canvas'); cg = cover.getContext('2d'); }
  if (cover.width !== vw || cover.height !== vh) { cover.width = vw; cover.height = vh; }
  cg.fillStyle = '#000'; cg.save();
  if (s.keep) { cg.fillRect(0, 0, vw, vh); cg.beginPath(); cg.arc(s.keep[0] * vw, s.keep[1] * vh, s.keep[2] * vw, 0, 7); cg.clip(); }
  cg.drawImage(video, 0, 0, vw, vh); cg.restore();
  for (const [x, y, r] of s.hide || []) if (r > 0) { cg.beginPath(); cg.arc(x * vw, y * vh, r * vw, 0, 7); cg.fill(); }
  return cover;
}

function tick() {
  if (cam.state !== 'on') return;
  if (document.hidden || video.readyState < 2 || video.currentTime === lastT) { schedule(); return; }
  lastT = video.currentTime;
  const now = performance.now();
  const vw = video.videoWidth, vh = video.videoHeight;
  const frame = { vw, vh, t: now, face: null, faceNorm: null, headRaw: null, hands: [], ms: {} };

  let t0 = performance.now();
  const f = cam.quiet ? null : mainFace(face.detectForVideo(video, now).detections);
  frame.ms.face = performance.now() - t0;
  if (f) {
    const b = f.boundingBox;
    frame.face = { box: b, score: f.categories[0].score, kp: f.keypoints };
    frame.faceNorm = { x: b.originX / vw, y: b.originY / vh, w: b.width / vw, h: b.height / vh };
    const h = headFromFace(b, vw, vh);
    frame.headRaw = h;
    const ts = now / 1000;
    cam.head = cam.smoothing ? { x: fx.filter(h.x, ts), y: fy.filter(h.y, ts), zCm: fz.filter(h.zCm, ts) } : { x: h.x, y: h.y, zCm: h.zCm };
    if (!cam.smoothing) [fx, fy, fz].forEach((q, i) => q.filter([h.x, h.y, h.zCm][i], ts)); // keep the filter warm
    lastSeen = now;
  } else if (now - lastSeen > 600) cam.head = null; // a face lost for a moment keeps its last position

  // away from the lab a raised hand is all it looks for, and every third frame is enough for that
  const lookAtHand = gestures && (cam.quiet || !cam.handsReady || ++skipped % 3 === 0);
  if (lookAtHand) {
    t0 = performance.now();
    const r = gestures.recognizeForVideo((cam.quiet && cam.shade && shaded(cam.shade(now / 1000), vw, vh)) || video, now);
    frame.ms.hands = performance.now() - t0;
    frame.hands = (r.landmarks || []).map((lm, i) => {
      const cats = (r.gestures?.[i] || []).map((c) => ({ name: c.categoryName, score: c.score })).sort((a, b) => b.score - a.score);
      return { lm, world: r.worldLandmarks[i], handedness: r.handedness?.[i]?.[0]?.categoryName || '', gestures: cats, top: cats[0] || { name: 'None', score: 0 }, raised: isRaised(lm, frame.faceNorm) };
    });
    lastHands = frame.hands;
    if (!cam.handsReady) { cam.handsReady = true; emit('hands-ready', cam); }
  } else if (gestures) frame.hands = lastHands;

  // a raised hand, held, asks a question; other gestures fire once when they settle
  const raised = frame.hands.some((h) => h.raised);
  const rs = raise.update(raised, now);
  frame.raise = rs.progress;
  emit('raise', rs.progress);
  if (rs.fire) emit('raised', cam);
  const best = frame.hands.filter((h) => !h.raised).sort((a, b) => b.top.score - a.top.score)[0];
  const g = gate.push(best?.top.name, best?.top.score || 0);
  if (g) emit('gesture', g);

  fpsN++;
  if (now - fpsT > 1000) { frame.fps = (fpsN * 1000) / (now - fpsT); cam.fps = frame.fps; fpsN = 0; fpsT = now; }
  frame.fps = cam.fps || 0;
  cam.frame = frame;
  emit('frame', frame);
  schedule();
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && cam.state === 'on') schedule(); });
