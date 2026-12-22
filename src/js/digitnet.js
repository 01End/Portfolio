// The page's own digit network, loaded once and shared by the stage and the lab's sums.
import { loadNet, forward } from './model.js';

const base = import.meta.env.BASE_URL;
const whole = new Float32Array(128).fill(1);
export const digitNet = Promise.all([
  fetch(`${base}model/digits.json`).then((r) => r.json()),
  fetch(`${base}model/digits.dat`).then((r) => r.arrayBuffer()),
]).then(([manifest, buf]) => { const net = loadNet(manifest, buf); return { net, read: (x) => forward(net, x, whole).p }; });
digitNet.catch(() => {}); // each user handles its own failure
