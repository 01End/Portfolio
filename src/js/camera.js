// ------------------------------------------------------------------
// One opt-in camera for the whole site. Two pretrained MediaPipe models
// run on each new video frame in WebAssembly: a face detector
// (BlazeFace, 230 KB) and a gesture recognizer (hand landmarks + a
// classifier trained on real hands, 8 MB, loaded after the face model
// so head tracking starts first). visionlogic.js turns their output
// into a smoothed head position, a raised hand and debounced gestures.
// Frames never leave the browser; the camera stops when the tab hides
// or the visitor presses stop.
// ------------------------------------------------------------------
import { OneEuro, headFromFace, mainFace, isRaised, GestureGate, Hold } from './visionlogic.js';

const base = import.meta.env.BASE_URL;
const listeners = new Set();
const emit = (type, data) => listeners.forEach((fn) => fn(type, data));

let vision = null, face = null, gestures = null, stream = null, video = null;
let loop = 0, lastT = -1, lastSeen = 0;
let fpsN = 0, fpsT = 0;
const fx = new OneEuro({ minCutoff: 0.8, beta: 4 }), fy = new OneEuro({ minCutoff: 0.8, beta: 4 }), fz = new OneEuro({ minCutoff: 0.5, beta: 0.02 });
const gate = new GestureGate({ frames: 6, minScore: 0.6 });
const raise = new Hold(700);

export const cam = {
  state: 'off', // off | loading | on | error
  message: '',
  head: null, // smoothed { x, y, zCm } for the 3D scene; null without a face
  frame: null, // the last frame's detections (for the section that shows them)
  smoothing: true,
  quiet: false, // true while the lab uses the hands itself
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
    runningMode: 'VIDEO', numHands: 2,
    minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.5,
    cannedGesturesClassifierOptions: { maxResults: -1 },
  });
  GestureRecognizer.createFromOptions(vision, gOpts('GPU'))
    .catch(() => GestureRecognizer.createFromOptions(vision, gOpts('CPU')))
    .then((g) => { gestures = g; emit('hands-ready', cam); })
    .catch(() => emit('hands-failed', cam));
}

async function start() {
  if (cam.state === 'on' || cam.state === 'loading') return;
  setState('loading', 'Loading the face model');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera API');
    const camPromise = navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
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

function tick() {
  if (cam.state !== 'on') return;
  if (document.hidden || video.readyState < 2 || video.currentTime === lastT) { schedule(); return; }
  lastT = video.currentTime;
  const now = performance.now();
  const vw = video.videoWidth, vh = video.videoHeight;
  const frame = { vw, vh, t: now, face: null, faceNorm: null, headRaw: null, hands: [], ms: {} };

  let t0 = performance.now();
  const f = mainFace(face.detectForVideo(video, now).detections);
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

  if (gestures) {
    t0 = performance.now();
    const r = gestures.recognizeForVideo(video, now);
    frame.ms.hands = performance.now() - t0;
    frame.hands = (r.landmarks || []).map((lm, i) => {
      const cats = (r.gestures?.[i] || []).map((c) => ({ name: c.categoryName, score: c.score })).sort((a, b) => b.score - a.score);
      return { lm, handedness: r.handedness?.[i]?.[0]?.categoryName || '', gestures: cats, top: cats[0] || { name: 'None', score: 0 }, raised: isRaised(lm, frame.faceNorm) };
    });
  }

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
