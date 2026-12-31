// Every eye: whose it is, how it is built, and what it is looking at. The numbers match the ones the pictures
// were rendered with (scripts/eyes), so the live part sits exactly in the hole that was left for it.
const cam = (cx, cy, fov) => [cx, cy, fov / 2 / 12.4];
export const EYES = {
  falcon: { kind: 'eye', skin: 0, cam: cam(0, 0, 5.6), geo: [0.885, 0.47, 0.12], white: [0.05, 0.03, 0.02], pup: [0.52, 0.52, 2, 0], card: [0.2, 0.9, 21, 13.5], pow: 9, wet: 1, scene: 'doha', size: 0.37 },
  cat: { kind: 'eye', skin: 1, cam: cam(0.05, 0.06, 4.9), geo: [0.83, 0.47, 0.14], white: [0.36, 0.26, 0.2], pup: [0.3, 0.82, 1.55, 1], card: [-0.9, 1.0, 15, 11.2], pow: 15, wet: 1, scene: 'basket', size: 0.38 },
  horse: { kind: 'eye', skin: 1, cam: cam(0.05, 0.06, 4.9), geo: [0.9, 0.47, 0.1], white: [0.36, 0.26, 0.2], pup: [0.62, 0.29, 3.4, 0], card: [0.4, 1.2, 23, 17], pow: 8, wet: 1, scene: 'race', expo: 1.22, size: 0.4 },
  lens: { kind: 'lens', cam: cam(0, 0, 6.2), card: [0.9, 0.5, 19, 14.2], pow: 2.6, scene: 'tower', at: 0.7, size: 0.44, tile: 0.64, expo: 1.15 },
  headlight: { kind: 'thing', cam: cam(0, 0, 6.0), card: [0.2, 0.4, 33, 24.7], pow: 4.5, dome: [0.74, 0.74, -0.8, 0.62], tint: [0.72, 0.82, 1, 0.2], scene: 'villa', size: 0.52, tile: 0.58, expo: 1.3, lamp: true },
  siren: { kind: 'thing', cam: cam(0, 0, 6.0), card: [0, 0, 17, 12.7], pow: 0, dome: [0, 0, 0, 0], tint: [1, 1, 1, 0], scene: 'alarms', size: 0.5, tile: 0.56, lamp: true, spin: true },
  camel: { kind: 'eye', skin: 1, cam: cam(0.05, 0.06, 4.9), geo: [0.9, 0.47, 0.1], white: [0.36, 0.26, 0.2], pup: [0.56, 0.34, 2.6, 0], card: [0.1, 0.8, 21, 15.7], pow: 10, wet: 1, expo: 1.25, scene: 'search', size: 0.4 },
  button: { kind: 'thing', cam: cam(0, 0, 5.6), card: [0.1, 0.9, 17, 12.7], pow: 9, dome: [0.98, 0.78, -0.1, 0.97], tint: [1, 1, 1, 0.07], scene: 'photo', size: 0.38 },
  dog: { kind: 'eye', skin: 1, cam: cam(0.05, 0.06, 4.9), geo: [0.84, 0.47, 0.14], white: [0.36, 0.26, 0.2], pup: [0.44, 0.44, 2, 0], card: [-0.2, 0.9, 19, 14.2], pow: 10, wet: 1, expo: 1.2, scene: 'booklet', size: 0.38 },
};
export const names = Object.keys(EYES);
