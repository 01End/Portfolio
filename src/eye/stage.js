// ------------------------------------------------------------------
// One canvas, one draw call for each eye on the screen. No library: a
// rectangle, a few pictures and the shaders in shaders.js.
// ------------------------------------------------------------------
import { VERT, EYE, LENS, THING, SCENE } from './shaders.js';
import { EYES } from './eyes.js';
import { draw as drawScene, W as SW, H as SH } from './scenes.js';
import CURVES from '../data/lids.json';

const BASE = import.meta.env.BASE_URL;
export const SIZES = { small: 900, mid: 1500, big: 2400 };

export function createStage(canvas, { onLost } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return null;
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost?.(); });

  // ---------- programs, compiled when first needed ----------
  const SRC = { eye: EYE, lens: LENS, thing: THING, scene: SCENE }, progs = {};
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  function prog(kind) {
    if (progs[kind]) return progs[kind];
    const p = gl.createProgram(); const a = sh(gl.VERTEX_SHADER, VERT), b = sh(gl.FRAGMENT_SHADER, SRC[kind]); gl.attachShader(p, a); gl.attachShader(p, b); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${kind}: ${gl.getShaderInfoLog(b) || gl.getShaderInfoLog(a) || gl.getProgramInfoLog(p)}`);
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i); u[q.name] = gl.getUniformLocation(p, q.name); }
    gl.useProgram(p); gl.uniform1i(u.uAt, 0); gl.uniform1i(u.uRef, 1); gl.uniform1i(u.uCu, 2); return (progs[kind] = { p, u });
  }
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);

  const tex = (unit, min = gl.LINEAR_MIPMAP_LINEAR) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };

  // ---------- the pictures ----------
  const atlas = new Map(); // name -> { small, mid, big }
  const waiting = new Map();
  function load(name, size, onBytes) {
    const key = `${name}-${SIZES[size]}`; if (waiting.has(key)) return waiting.get(key);
    const job = (async () => {
      const res = await fetch(`${BASE}eyes/${key}.webp`); if (!res.ok) throw new Error(key);
      let blob; const total = +res.headers.get('content-length') || 0;
      if (onBytes && res.body && total) { const r = res.body.getReader(), parts = []; let got = 0; for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); got += value.length; onBytes(Math.min(1, got / total)); } blob = new Blob(parts, { type: 'image/webp' }); } else blob = await res.blob();
      let bmp; try { bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { bmp = await createImageBitmap(blob); }
      const t = tex(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 2);
      const n = bmp.width; bmp.close?.(); const e = atlas.get(name) || {}; e[size] = { t, n }; atlas.set(name, e); onBytes?.(1); return e[size];
    })(); waiting.set(key, job); job.catch(() => waiting.delete(key)); return job;
  }
  const free = (name, size) => { const e = atlas.get(name); if (e?.[size]) { gl.deleteTexture(e[size].t); delete e[size]; waiting.delete(`${name}-${SIZES[size]}`); } };
  const best = (name) => { const e = atlas.get(name); return e && (e.big || e.mid || e.small); };

  // ---------- the edges of the lids ----------
  const curves = {};
  function curve(name) { if (curves[name]) return curves[name]; const c = CURVES[name]; if (!c) return null; const n = c.up.length, a = new Float32Array(n * 8);
    // second row: how far the skin moves a little away from the lid. It is smoother than the lid itself, or fur would tear at the corners
    const soft = (d) => c.up.map((_, i) => { let sum = 0, all = 0; for (let j = -12; j <= 12; j++) { const w = Math.exp(-(j * j) / 26), k = i + j; all += w; if (k >= 0 && k < n) sum += w * d[k]; } return sum / all; });
    const su = soft(c.up.map((v, i) => v - c.shut[i])), sl = soft(c.lo.map((v, i) => v - c.shut[i])); for (let i = 0; i < n; i++) { a.set([c.up[i], c.lo[i], c.shut[i], 1], i * 4); a.set([su[i], sl[i], 0, 1], (n + i) * 4); } const t = tex(2, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, n, 2, 0, gl.RGBA, gl.FLOAT, a); return (curves[name] = t); }

  // ---------- the scenes, redrawn as they move ----------
  const refs = new Map();
  function scene(name, width, now, fps = 24) {
    const key = `${name}@${width}`; let r = refs.get(key);
    if (!r) { const c = document.createElement('canvas'); c.width = width; c.height = Math.round(width * SH / SW); r = { c, g: c.getContext('2d', { alpha: false }), t: tex(1), tick: null }; refs.set(key, r); }
    // counted in whole steps of its own clock: that clock starts again each time a project opens, and on the wall
    // every tile is a little ahead of the last, so they do not all redraw in the same frame
    const tick = Math.floor(now * fps); if (tick !== r.tick) { r.tick = tick; drawScene(name, r.g, now); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, r.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, r.c); gl.generateMipmap(gl.TEXTURE_2D); }
    return r.t;
  }
  const freeScene = (name, width) => { const r = refs.get(`${name}@${width}`); if (r) { gl.deleteTexture(r.t); refs.delete(`${name}@${width}`); } };

  const prime = (name, width, now = 0) => { scene(name, width, now); };

  // ---------- size ----------
  let W = 1, H = 1, dpr = 1;
  function resize(w, h, d) { dpr = d; W = w; H = h; const a = Math.round(w * d), b = Math.round(h * d); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } }

  function common(u, r, o, t) {
    const x = r.x / W * 2 - 1, y = 1 - (r.y + r.h) / H * 2; gl.uniform4f(u.uRect, x, y, r.w / W * 2, r.h / H * 2); gl.uniform1f(u.uTime, t % 600); gl.uniform1f(u.uShut, o.shut || 0); gl.uniform1f(u.uExpo, (o.expo ?? 1) * (o.gain ?? 1)); gl.uniform1f(u.uGrain, 0.022); gl.uniform1f(u.uAlpha, o.alpha ?? 1); gl.uniform2f(u.uMask, o.mask?.[0] || 0, o.mask?.[1] || 0);
    const f = o.fade; gl.uniform4f(u.uFade, ...(f || [0, 0, 0, 1]));
  }
  function clip(r) { const x = Math.max(0, Math.floor(r.x * dpr)), y = Math.max(0, Math.floor((H - r.y - r.h) * dpr)), x1 = Math.min(canvas.width, Math.ceil((r.x + r.w) * dpr)), y1 = Math.min(canvas.height, Math.ceil((H - r.y) * dpr)); if (x1 <= x || y1 <= y) return false; gl.scissor(x, y, x1 - x, y1 - y); return true; }

  // r: where on the page (css px); cx, cy: where the middle of the eye goes; half: how many px half the picture is
  function eye(name, r, o, t) {
    const a = best(name), E = EYES[name]; if (!a || !clip(r)) return false; const { p, u } = prog(E.kind); gl.useProgram(p); common(u, r, o, t);
    const cx = r.x + r.w / 2 - o.cx, cy = o.cy - (r.y + r.h / 2); gl.uniform4f(u.uView, cx / o.half, cy / o.half, r.w / 2 / o.half, r.h / 2 / o.half);
    gl.uniform1f(u.uLod, Math.max(0, Math.log2((a.n / 3) / (o.half * dpr)))); gl.uniform2f(u.uPar, o.par?.[0] || 0, o.par?.[1] || 0); gl.uniform2f(u.uLight, o.light?.[0] ?? 1, o.light?.[1] ?? 1);
    gl.uniform4f(u.uCard, ...E.card); gl.uniform1f(u.uPow, E.pow * (o.glint ?? 1)); gl.uniform3f(u.uCam, ...E.cam); gl.uniform2f(u.uGaze, o.gaze?.[0] || 0, o.gaze?.[1] || 0);
    if (u.uLid) gl.uniform1f(u.uLid, o.lid || 0); if (u.uSkin) gl.uniform1f(u.uSkin, E.skin); if (u.uGeo) { gl.uniform3f(u.uGeo, ...E.geo); gl.uniform3f(u.uWhite, ...E.white); gl.uniform4f(u.uPup, ...E.pup); gl.uniform1f(u.uPupil, o.pupil ?? 1); gl.uniform1f(u.uWet, E.wet); }
    if (u.uDome) { gl.uniform4f(u.uDome, ...E.dome); gl.uniform4f(u.uTint, ...E.tint); gl.uniform1f(u.uSpin, E.spin && o.spin !== false ? 1 : 0); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, scene(E.scene, o.sceneWidth || 512, o.sceneTime ?? t, o.sceneFps)); if (E.kind === 'eye') { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, curve(name)); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t); paint(o.mask ? 0.5 : o.alpha); return true;
  }
  function flat(sceneName, r, o, t) {
    if (!clip(r)) return; const { p, u } = prog('scene'); gl.useProgram(p); common(u, r, o, t); const sw = o.w, shh = o.w * SH / SW; // o.cx, cy: middle of the scene on the page, o.w: how wide it is drawn
    gl.uniform4f(u.uBox, 0.5 + (r.x + r.w / 2 - o.cx) / sw, 0.5 - (r.y + r.h / 2 - o.cy) / shh, r.w / sw, r.h / shh); gl.uniform1f(u.uRush, o.rush || 0); gl.uniform1f(u.uTaps, o.taps || 12); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, scene(sceneName, o.sceneWidth || 1200, o.sceneTime ?? t, o.sceneFps || 30)); paint(o.alpha);
  }
  function paint(alpha = 1) { if (alpha < 0.999) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  function clear() { gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0.0431, 0.0392, 0.0353, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); }
  return { gl, load, free, freeScene, prime, has: (n, s) => !!atlas.get(n)?.[s], best, warm: (k) => prog(k), resize, clear, eye, flat, get dpr() { return dpr; } };
}
