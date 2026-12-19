// Copies MediaPipe's WebAssembly runtime from node_modules into public/
// so the site serves it itself (it is 14 MB, so it is not committed:
// every build copies it fresh). The models, public/mediapipe/face_detector.tflite
// and gesture_recognizer.task, are committed. All of it loads only when a
// visitor turns the camera on.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const dst = join(root, 'public/mediapipe/wasm');
mkdirSync(dst, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  if (!existsSync(join(src, f))) { console.error(`missing ${f}: run npm install`); process.exit(1); }
  copyFileSync(join(src, f), join(dst, f));
}
console.log('mediapipe wasm → public/mediapipe/wasm');
