// ------------------------------------------------------------------
// Going somewhere. A link in the top bar does not scroll. The page opens onto a space
// of words, laid out the way a language model keeps them: every point is a word, and
// words with similar meanings lie close together. You fly from the section you are in to
// the word for the section you asked for, its nearest words light up with how similar
// they really are, and you go in through its letters: the new section is on the other side.
// The words and numbers come from scripts/word_space.py.
// ------------------------------------------------------------------
import { program } from './dust.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const WORD = { top: 'home', work: 'work', about: 'about', ask: 'ask', lab: 'lab', contact: 'contact' }; // a word for each place
const OPEN = 0.4, FLY = 1.2, PUSH = 1.5, T = 2; // seconds: the page is covered, the flight slows down, going into the word, there
const BALL = 12, STOP = 3.2, FL = 1.15; // how big the space is, how far from the word the flight stops, the lens
const EM = 40, BIG = 76, WIDE = 2048, INK = 160, PAD = 44; // text sizes: the crowd, the nearest words, the chosen word, and the room around it

const SCREEN = `#version 300 es
in vec2 c; void main(){ gl_Position=vec4(c*2.-1.,0,1); }`;
const HEAD = `#version 300 es
precision highp float; uniform vec2 R; uniform vec3 eye,cr,cu,cf; uniform float foc,go; // go: how far the camera moves while the shutter is open
vec3 seen(vec3 p){ p-=eye; return vec3(dot(p,cr),dot(p,cu),dot(p,cf)); }
vec4 put(vec2 px){ return vec4(px/R*2.,0.,1.); }`;
// a word: blurred along the way it moves, faint when far, gone when you pass through it
const WORDS = { vs: `${HEAD}
in vec2 c; in vec3 at; in vec4 box; in float size; uniform int skip[9]; uniform float dim; out vec2 uv; out vec2 drag; out float a; flat out vec4 lim;
void main(){ gl_Position=vec4(9.,9.,9.,1.); for(int i=0;i<9;i++) if(skip[i]==gl_InstanceID) return; vec3 p=seen(at); if(p.z<.45||p.z>13.) return;
  float em=size*foc/p.z; a=smoothstep(12.5,6.,p.z)*smoothstep(.45,1.5,p.z)*dim*.92; if(a<.01) return; vec2 q=p.xy*foc/p.z, b=q*go/p.z; b*=min(1.,em*3./max(length(b),1e-3)); a/=1.+length(b)/em*.9;
  vec2 wide=vec2(box.z/${EM}.,box.w/${EM}.)*em, grow=abs(b)*.5; vec2 l=q+vec2(em*.42,-wide.y*.5)-grow+(wide+2.*grow)*c; uv=(l-q-vec2(em*.42,-wide.y*.5))/em*${EM}.; uv=vec2(uv.x,box.w-uv.y)+box.xy; drag=vec2(b.x,-b.y)/em*${EM}.; lim=vec4(box.xy,box.xy+box.zw); gl_Position=put(l); }`, fs: `#version 300 es
precision highp float; uniform sampler2D atlas; uniform vec2 sheet; in vec2 uv,drag; in float a; flat in vec4 lim; out vec4 o;
void main(){ float s=0.; float j0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<9;i++){ vec2 u=uv+drag*((float(i)+j0)/9.-.5); if(all(greaterThan(u,lim.xy+.5))&&all(lessThan(u,lim.zw-.5))) s+=textureLod(atlas,u/sheet,clamp(log2(max(length(dFdx(uv)),length(dFdy(uv)))),0.,5.)).r; } o=vec4(vec3(.93,.92,.90)*s/9.*a,0.); }` };
// the point it sits at, drawn out into a line by the speed
const DOTS = { vs: `${HEAD}
in vec2 c; in vec3 at; uniform float px; out vec2 q; out float a; flat out float len;
void main(){ gl_Position=vec4(9.,9.,9.,1.); vec3 p=seen(at); if(p.z<.3) return; vec2 b=p.xy*foc/p.z, e=p.xy*foc/(p.z+go), d=b-e; len=length(d); vec2 n=len>.01?d/len:vec2(1,0); float w=px*clamp(5./p.z,.8,2.6)*1.6;
  a=(.25+.75*exp(-p.z*.12))*smoothstep(.3,1.,p.z)*w/(w+len*.35); vec2 s=vec2(mix(-w,len+w,c.x),(c.y*2.-1.)*w); q=vec2(s.x,s.y)/w; len/=w; gl_Position=put(e+n*s.x+vec2(-n.y,n.x)*s.y); }`, fs: `#version 300 es
precision highp float; in vec2 q; in float a; flat in float len; out vec4 o; void main(){ float d=length(vec2(q.x-clamp(q.x,0.,len),q.y)); o=vec4(vec3(.95,.93,.90)*smoothstep(1.,.35,d)*a,0.); }` };
// who is next to whom
const LINKS = { vs: `${HEAD}
in vec2 c; in vec3 p0; in vec3 p1; uniform float px,dim; out float a,y;
void main(){ vec3 s=seen(p0),e=seen(p1); gl_Position=vec4(9.,9.,9.,1.); if(max(s.z,e.z)<.4) return; if(s.z<.4) s=mix(s,e,(.4-s.z)/(e.z-s.z)); if(e.z<.4) e=mix(e,s,(.4-e.z)/(s.z-e.z));
  vec2 A=s.xy*foc/s.z,B=e.xy*foc/e.z,d=normalize(B-A+1e-4); vec3 m=mix(s,e,c.x); a=.17*exp(-m.z*.14)*smoothstep(.4,2.2,m.z)*dim; y=c.y*2.-1.; gl_Position=put(mix(A,B,c.x)+vec2(-d.y,d.x)*y*px*1.2); }`, fs: `#version 300 es
precision highp float; in float a,y; out vec4 o; void main(){ o=vec4(vec3(.86,.88,.95)*a*smoothstep(1.,.2,abs(y)),0.); }` };
// what lies flat on the screen: the nearest words, their numbers and the lines to them
const FLAT = { vs: `#version 300 es
precision highp float; uniform vec2 R; in vec2 p; in vec3 t; in vec4 k; out vec3 v; out vec4 h; void main(){ v=t; h=k; gl_Position=vec4(p/R*2.,0,1); }`, fs: `#version 300 es
precision highp float; uniform sampler2D atlas; uniform vec2 sheet; in vec3 v; in vec4 h; out vec4 o; void main(){ float s=v.z>.5?smoothstep(1.,.2,abs(v.x)):texture(atlas,v.xy/sheet).r; o=vec4(h.rgb*s*h.a,0.); }` };
// the chosen word, kept as the distance to its edge so that it stays sharp however close you get. mode 0: lit, 1: opened, 2: the page parting at the start
const GATE = `#version 300 es
precision highp float; uniform vec2 R; uniform sampler2D ink; uniform vec4 frame; uniform vec3 word,red; uniform float mode,open,lit; uniform vec3 iris; out vec4 o;
void main(){ vec2 g=gl_FragCoord.xy-R*.5;
  if(mode>1.5){ float d=length(g-iris.xy)-iris.z, e=exp(-abs(d)/(R.y*.0035))+.2*exp(-abs(d)/(R.y*.03)); o=vec4(red*e*open,smoothstep(1.,-1.,d)); return; }
  vec2 q=(g-word.xy)/word.z, u=(q+frame.xy)*frame.zw; float d=texture(ink,vec2(u.x,1.-u.y)).r, in0=clamp(d*word.z/1.3+.5,0.,1.); vec2 off=max(abs(u-.5)-.5,0.)/frame.zw; d-=length(off);
  if(mode>.5){ o=vec4(0.,0.,0.,in0*open); return; }
  float halo=exp(d*7.)*.30+exp(d*46.)*.55*open; o=vec4(red*(in0*(1.+.35*open)+halo*(1.-in0))*lit,in0*lit); }`;

// where the nearest words go round it, in halves of the screen
const ROUND = {
  wide: [[-0.6, 0.44], [-0.2, 0.66], [0.24, 0.62], [0.62, 0.4], [0.64, -0.36], [0.22, -0.64], [-0.24, -0.6], [-0.62, -0.4]],
  tall: [[-0.48, 0.3], [-0.42, 0.56], [0.36, 0.66], [0.5, 0.38], [0.48, -0.3], [0.38, -0.56], [-0.36, -0.66], [-0.5, -0.38]],
};

// the distance to the nearest edge, for every point of a drawn word (Felzenszwalb and Huttenlocher)
function edges(alpha, w, h) {
  const FAR = 1e9, pass = (g, n, at, step, f, z, v) => {
    for (let i = 0; i < n; i++) f[i] = g[at + i * step];
    v[0] = 0; z[0] = -FAR; z[1] = FAR;
    for (let q = 1, k = 0; q < n; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = FAR; }
    for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[at + q * step] = f[r] + (q - r) * (q - r); }
  }, far = (inside) => {
    const g = new Float64Array(w * h), m = Math.max(w, h), f = new Float64Array(m), z = new Float64Array(m + 1), v = new Uint16Array(m);
    for (let i = 0; i < w * h; i++) { const a = inside ? 1 - alpha[i] : alpha[i]; g[i] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2; }
    for (let x = 0; x < w; x++) pass(g, h, x, w, f, z, v);
    for (let y = 0; y < h; y++) pass(g, w, y * w, 1, f, z, v);
    return g;
  };
  const out = far(false), into = far(true); return Float32Array.from(out, (d, i) => Math.sqrt(into[i]) - Math.sqrt(d));
}

export function createCrossing({ url, onReady } = {}) {
  const canvas = document.createElement('canvas'); canvas.className = 'crossing'; canvas.setAttribute('aria-hidden', 'true'); canvas.width = canvas.height = 1; canvas.hidden = true;
  let gl = null, data = null, state = 'off', scale = 1, run = null, sheet = null, atlas = null; const P = {}, V = {}, word = {}, place = {}, css = getComputedStyle(document.documentElement);
  const font = (name) => css.getPropertyValue(name).trim() || 'sans-serif', at = (i) => [0, 1, 2].map((k) => (data.at[i * 3 + k] / 1000) * BALL);

  // ---------------- drawing the words once ----------------
  const rows = []; let cx = 4, cy = 4;
  function lay(text, em, family, weight) { // find each word a place on the sheet
    const g = sheet.getContext('2d'); g.font = `${weight} ${em}px ${family}`; const w = Math.ceil(g.measureText(text).width) + 8, h = Math.ceil(em * 1.5);
    if (cx + w > WIDE - 4) { cx = 4; cy += rows.tall + 2; rows.tall = 0; } rows.tall = Math.max(rows.tall || 0, h); const box = [cx, cy, w, h]; rows.push({ text, box, font: g.font, em }); cx += w + 2; return box;
  }
  function write(a, b) { const g = sheet.getContext('2d'); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; for (const r of rows.slice(a, b)) { g.font = r.font; g.fillText(r.text, r.box[0] + r.box[2] / 2, r.box[1] + r.box[3] / 2 + r.em * 0.05); } }
  function cut(id) { // a section's word, big, as distances
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), text = WORD[id][0].toUpperCase() + WORD[id].slice(1), f = `600 ${INK}px ${font('--f-display')}`; g.font = f; const m = g.measureText(text), cap = g.measureText('H').actualBoundingBoxAscent;
    const w = c.width = Math.ceil(m.width) + PAD * 2, h = c.height = Math.ceil(INK * 1.02) + PAD * 2, base = PAD + INK * 0.79; g.font = f; g.fillStyle = '#fff'; g.fillText(text, PAD, base);
    const px = g.getImageData(0, 0, w, h).data, a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3] / 255; const d = edges(a, w, h);
    let best = -1, bi = 0; for (let i = 0; i < d.length; i++) { const s = d[i] - Math.abs((i % w) - w / 2) * 0.012; if (s > best) { best = s; bi = i; } } // the widest stroke, near the middle: the way in
    const deep = d[bi] / INK, tex = gl.createTexture(); for (let i = 0; i < d.length; i++) d[i] /= INK;
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, d); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const mx = w / 2, my = base - cap / 2; // the middle of the word, from the top left
    word[id] = { tex, frame: [mx / INK, (h - my) / INK, INK / w, INK / h], wide: m.width / INK, cap: cap / INK, deep, way: [((bi % w) + 0.5 - mx) / INK, (my - Math.floor(bi / w) - 0.5) / INK] };
  }

  function layout() {
    sheet = document.createElement('canvas'); sheet.width = WIDE; sheet.height = 8; const n = data.words.length, latin = font('--f-body'), arabic = font('--f-arabic');
    const box = data.words.map((w, i) => lay(w, EM, i < data.arabic ? latin : arabic, 500)); cx = 4; cy += (rows.tall || 0) + 2; rows.tall = 0;
    for (const id of Object.keys(WORD)) place[id] = data.near[WORD[id]].map(([i, c]) => ({ i, c, box: lay(data.words[i], BIG, i < data.arabic ? latin : arabic, 500), num: lay(c.toFixed(2), BIG, latin, 500) }));
    sheet.height = cy + rows.tall + 4; const g = sheet.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, WIDE, sheet.height);
    const A = new Float32Array(n * 8); for (let i = 0; i < n; i++) { const k = Math.sin(i * 127.1) * 43758.5; A.set([...at(i), ...box[i], 0.26 + 0.13 * (k - Math.floor(k))], i * 8); } return A;
  }
  let crowd = null;
  function build() {
    for (const [k, v, f] of [['words', WORDS.vs, WORDS.fs], ['dots', DOTS.vs, DOTS.fs], ['links', LINKS.vs, LINKS.fs], ['flat', FLAT.vs, FLAT.fs], ['gate', SCREEN, GATE]]) { const q = program(gl, v, f); P[k] = { p: q.p, u: (name) => q.U[name] ?? null }; }
    const corner = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const vao = (key, prog, src, stride, list) => { const v = V[key] = gl.createVertexArray(); gl.bindVertexArray(v); if (prog !== 'flat') { gl.bindBuffer(gl.ARRAY_BUFFER, corner); const c = gl.getAttribLocation(P[prog].p, 'c'); gl.enableVertexAttribArray(c); gl.vertexAttribPointer(c, 2, gl.FLOAT, false, 0, 0); } if (!src) return;
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, src, prog === 'flat' ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); V[`${key}B`] = b;
      for (const [name, size, off] of list) { const l = gl.getAttribLocation(P[prog].p, name); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); if (prog !== 'flat') gl.vertexAttribDivisor(l, 1); } };
    vao('words', 'words', crowd, 8, [['at', 3, 0], ['box', 4, 3], ['size', 1, 7]]); vao('dots', 'dots', crowd, 8, [['at', 3, 0]]);
    vao('links', 'links', Float32Array.from(data.links.flatMap(at)), 6, [['p0', 3, 0], ['p1', 3, 3]]); vao('flat', 'flat', new Float32Array(9 * 6 * 32), 9, [['p', 2, 0], ['t', 3, 2], ['k', 4, 5]]); vao('gate', 'gate'); gl.bindVertexArray(null);
  }
  function upload() {
    atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    place.size = [sheet.width, sheet.height]; sheet.width = sheet.height = 1; sheet = null;
  }

  // built in small pieces while nothing else is going on, so that the first press is as smooth as the tenth
  function prepare() {
    if (state !== 'off') return; state = 'making';
    const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 300 }) : (f) => setTimeout(f, 60);
    const fail = (e) => { state = 'none'; canvas.remove(); if (import.meta.env.DEV) console.error(e); };
    const jobs = [
      () => { gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2'); canvas.addEventListener('webglcontextlost', () => { state = 'none'; canvas.remove(); if (run?.arrive) leave(); run = null; }); document.body.append(canvas); },
      () => { crowd = layout(); if (sheet.height > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error('sheet too big'); }, build,
      ...[0, 1, 2, 3].map((k) => () => { const n = Math.ceil(rows.length / 4); write(k * n, (k + 1) * n); }), upload, ...Object.keys(WORD).map((id) => () => cut(id)),
      () => { canvas.hidden = false; canvas.width = canvas.height = 48; run = { ...route('top', 'work', 1), origin: [0, 0], red: [1, 0, 0] }; draw(1.3); draw(1.7); end(); }, // drawn once, tiny, so the graphics card has done its own preparing
      () => { state = 'ready'; onReady?.(); },
    ];
    const next = () => { try { jobs.shift()(); if (jobs.length) idle(next); } catch (e) { fail(e); } };
    Promise.all([fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), document.fonts?.load(`500 40px ${font('--f-body')}`, 'Work'), document.fonts?.load(`500 40px ${font('--f-arabic')}`, 'عمل'), document.fonts?.load(`600 40px ${font('--f-display')}`, 'Work')]).then(([d]) => { data = d; idle(next); }).catch(fail);
  }

  // ---------------- one crossing ----------------
  function size() { const dpr = Math.min(devicePixelRatio || 1, 2) * scale; canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr); }
  // a straight flight from one word to the other, starting a little before the first
  function route(from, to, dir) {
    const a = at(data.words.indexOf(WORD[from] || 'home')), b = at(data.words.indexOf(WORD[to])); let f = b.map((v, i) => v - a[i]), d = Math.hypot(...f); if (d < 0.5) { f = b.map((v) => -v); d = Math.hypot(...f) || 1; } f = f.map((v) => v / d);
    const up = Math.abs(f[1]) > 0.93 ? [0, 0, 1] : [0, 1, 0], r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]], m = Math.hypot(...r); for (let i = 0; i < 3; i++) r[i] /= m;
    return { from, to, dir, b, f, r, u: [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], far: clamp(d + 2.5, 15, 24), near: place[to], word: word[to] };
  }
  const away = (t, last) => { const x = clamp(t / FLY, 0, 1), d = (STOP + (run.far - STOP) * (1 - x) ** 2.3) * Math.exp(-0.09 * Math.max(0, t - 0.7)), k = clamp((t - PUSH) / (T - PUSH), 0, 1); return k ? d * (last / d) ** (k ** 1.7) : d; };

  function draw(t) {
    const W = canvas.width, H = canvas.height, foc = (FL * H) / 2, w = run.word, tall = W < H, dpr = W / innerWidth, em = Math.min(H * 0.25, ((tall ? 0.6 : 0.4) * W) / w.wide), E = (em * STOP) / foc; // E: how big the word is, there in the space
    const last = Math.min(0.2, (E * foc * w.deep) / (Math.hypot(W, H) * 0.56)), d = away(t, last), d0 = away(Math.max(0, t - 1 / 60), last), into = smooth(PUSH - 0.05, PUSH + 0.3, t), roll = run.dir * 0.2 * (1 - clamp(t / FLY, 0, 1)) ** 2, c = Math.cos(roll), s = Math.sin(roll);
    const r = run.r.map((v, i) => v * c + run.u[i] * s), u = run.u.map((v, i) => v * c - run.r[i] * s), aim = [w.way[0] * E * into, w.way[1] * E * into], eye = run.b.map((v, i) => v - run.f[i] * d + run.r[i] * aim[0] + run.u[i] * aim[1]);
    const meet = smooth(FLY - 0.42, FLY - 0.05, t), gone = 1 - smooth(PUSH, PUSH + 0.22, t), font1 = (E * foc) / d, mid = [(-aim[0] * foc) / d, (-aim[1] * foc) / d], red = run.red;
    gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.clearColor(0.012, 0.012, 0.017, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const use = (k) => { const p = P[k]; gl.useProgram(p.p); gl.uniform2f(p.u('R'), W, H); return p; }, see = (p) => { gl.uniform3f(p.u('eye'), ...eye); gl.uniform3f(p.u('cr'), ...r); gl.uniform3f(p.u('cu'), ...u); gl.uniform3f(p.u('cf'), ...run.f); gl.uniform1f(p.u('foc'), foc); gl.uniform1f(p.u('go'), Math.max(0, d0 - d) * 0.8); gl.uniform1f(p.u('px'), dpr * scale0()); };
    gl.activeTexture(gl.TEXTURE0); gl.blendFunc(gl.ONE, gl.ONE); const calm = (1 - 0.95 * meet) * gone;
    let p = use('links'); see(p); gl.uniform1f(p.u('dim'), mix(1, 0.55, meet) * gone); gl.bindVertexArray(V.links); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.links.length / 2);
    p = use('dots'); see(p); gl.bindVertexArray(V.dots); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.words.length);
    p = use('words'); see(p); gl.uniform1f(p.u('dim'), calm); gl.uniform1i(p.u('atlas'), 0); gl.uniform2f(p.u('sheet'), ...place.size); gl.uniform1iv(p.u('skip[0]'), run.skip ||= Int32Array.from([data.words.indexOf(WORD[run.to]), ...run.near.map((n) => n.i)])); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.bindVertexArray(V.words); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.words.length);
    // ---- the nearest words come round the chosen one
    const F = []; near(F, { t, W, H, foc, tall, dpr, eye, r, u, mid, font1, meet, gone, red, w, d });
    p = use('flat'); gl.uniform1i(p.u('atlas'), 0); gl.uniform2f(p.u('sheet'), ...place.size); gl.bindVertexArray(V.flat); gl.bindBuffer(gl.ARRAY_BUFFER, V.flatB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(F)); gl.drawArrays(gl.TRIANGLES, 0, F.length / 9);
    // ---- the word itself, then the way through it, then the page parting
    p = use('gate'); gl.bindVertexArray(V.gate); gl.bindTexture(gl.TEXTURE_2D, w.tex); gl.uniform1i(p.u('ink'), 0); gl.uniform4f(p.u('frame'), ...w.frame); gl.uniform3f(p.u('word'), mid[0], mid[1], font1); gl.uniform3f(p.u('red'), ...red);
    const open = smooth(PUSH + 0.02, PUSH + 0.26, t); gl.uniform1f(p.u('mode'), 0); gl.uniform1f(p.u('open'), smooth(PUSH - 0.06, PUSH + 0.1, t)); gl.uniform1f(p.u('lit'), 1); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (open > 0) { gl.uniform1f(p.u('mode'), 1); gl.uniform1f(p.u('open'), open); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (t < OPEN) { const ox = (run.origin[0] / innerWidth - 0.5) * W, oy = (0.5 - run.origin[1] / innerHeight) * H, all = Math.hypot(W / 2 + Math.abs(ox), H / 2 + Math.abs(oy)) * 1.06, k = t / (OPEN - 0.02); gl.uniform1f(p.u('mode'), 2); gl.uniform1f(p.u('open'), 1); gl.uniform3f(p.u('iris'), ox, oy, all * Math.min(1, k * k * (1.9 - 0.9 * k))); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.bindVertexArray(null);
  }
  const scale0 = () => (innerWidth < innerHeight ? 0.9 : 1);
  function near(F, { t, W, H, foc, tall, dpr, eye, r, u, mid, font1, meet, gone, red, w, d }) {
    const slots = [...ROUND[tall ? 'tall' : 'wide']].sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])), h = clamp(H / dpr * 0.036, 19, 34) * dpr, half = [(w.wide * font1) / 2, (w.cap * font1) / 2];
    const quad = (pts, ts, col) => { for (const i of [0, 1, 2, 2, 1, 3]) F.push(...pts[i], ...ts[i], ...col); };
    run.order ||= run.near.map((n, i) => { const q = at(n.i).map((v, k) => v - run.b[k]); return { n, i, a: Math.atan2(q.reduce((s, v, k) => s + v * run.u[k], 0), q.reduce((s, v, k) => s + v * run.r[k], 0)) }; }).sort((a, b) => a.a - b.a); // each keeps to its own side
    run.order.forEach(({ n, i }, k) => {
      const q = at(n.i).map((v, j) => v - eye[j]), z = q.reduce((s, v, j) => s + v * run.f[j], 0), dot = (e) => q.reduce((s, v, j) => s + v * e[j], 0), on = smooth(FLY - 0.36 + i * 0.045, FLY + 0.02 + i * 0.045, t), spread = STOP / d;
      const true0 = z > 0.6 ? [(dot(r) * foc) / z, (dot(u) * foc) / z] : [0, 0], room = W / 2 - (n.box[2] / BIG / 2) * h - 12 * dpr, goal = [clamp((slots[k][0] * W) / 2, -room, room), (slots[k][1] * H) / 2] /* on the screen, whole */, pull = z > 0.6 ? smooth(0.55, FLY, t) : 1, c = [mix(true0[0], goal[0], pull) * mix(1, spread, meet) + mid[0], mix(true0[1], goal[1], pull) * mix(1, spread, meet) + mid[1]];
      const e = h * mix(clamp(5 / Math.max(z, 1), 0.35, 1), 1, meet) * mix(1, Math.min(spread, 3), meet), text = (b, x, y, m, col) => { const tw = (b[2] / BIG) * m, th = (b[3] / BIG) * m; quad([[x - tw / 2, y - th / 2], [x + tw / 2, y - th / 2], [x - tw / 2, y + th / 2], [x + tw / 2, y + th / 2]], [[b[0], b[1] + b[3], 0], [b[0] + b[2], b[1] + b[3], 0], [b[0], b[1], 0], [b[0] + b[2], b[1], 0]], col); };
      const seen = smooth(0.35, 0.8, t) * gone; text(n.box, c[0], c[1], e, [0.95, 0.94, 0.92, mix(0.6, 1, on) * seen]); const below = c[1] >= mid[1] ? 1 : -1; text(n.num, c[0], c[1] + below * e * 1.02, e * 0.62, [...red.map((v) => mix(v, 1, 0.3)), on * gone]);
      const v = [c[0] - mid[0], c[1] - mid[1]], L = Math.hypot(...v) || 1, n0 = [v[0] / L, v[1] / L], cutBox = (hx, hy) => Math.min(hx / Math.max(Math.abs(n0[0]), 1e-3), hy / Math.max(Math.abs(n0[1]), 1e-3)), a = cutBox(half[0] + em0(font1), half[1] + em0(font1)), b = L - cutBox((n.box[2] / BIG / 2) * e + h * 0.25, e * 0.72);
      if (on > 0 && b > a) { const end = mix(a, b, on), o = [-n0[1], n0[0]], lw = dpr * (0.5 + 1.5 * n.c), P1 = (l, side) => [mid[0] + n0[0] * l + o[0] * lw * side, mid[1] + n0[1] * l + o[1] * lw * side]; quad([P1(a, -1), P1(end, -1), P1(a, 1), P1(end, 1)], [[-1, 0, 1], [-1, 0, 1], [1, 0, 1], [1, 0, 1]], [...red, (0.35 + 0.65 * n.c) * gone]); }
    });
  }
  const em0 = (f) => f * 0.13;
  function end() { run = null; canvas.hidden = true; canvas.width = canvas.height = 1; }
  // the page moves while nobody can see it, and settles into place as the word opens
  function leave() { if (!run.moved) { run.moved = true; run.settle = run.arrive(); } if (run.settle) { run.settle(); run.settle = null; } }

  const api = {
    canvas, prepare, patient: false,
    get ready() { return state === 'ready'; }, get busy() { return !!run; }, knows: (id) => id in WORD,
    // from, to: sections; dir: 1 down the page, -1 up; origin: where it was pressed; arrive() moves the page and returns what settles it
    go({ from, to, dir, origin, arrive }) {
      if (state !== 'ready' || run || !(to in WORD)) return false;
      const red = getComputedStyle(document.documentElement).getPropertyValue('--red').trim(), hex = /^#[0-9a-f]{6}$/i.test(red) ? red : '#e10600', base = { origin: origin || [innerWidth / 2, 0], red: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) };
      const mine = run = { ...route(from, to, dir), ...base, arrive, t: 0, moved: false }; canvas.hidden = false; size();
      let last = 0, slow = 0, seen = 0, late = 0;
      const tick = (now) => {
        if (run !== mine) return;
        const gap = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(gap, 0.05); last = now; // a slow frame holds the picture, it does not skip a piece of it
        mine.t += dt; draw(Math.min(T, mine.t));
        if (!mine.moved && mine.t >= OPEN) { mine.moved = true; mine.settle = mine.arrive(); last = 0; }
        if (mine.settle && mine.t >= PUSH - 0.1) { mine.settle(); mine.settle = null; }
        // a slow machine gets a coarser picture; one that cannot draw even that goes straight there, and scrolls from then on
        const coarser = (k) => { scale = Math.max(0.4, scale * k); size(); draw(Math.min(T, mine.t)); seen = 0; slow = 0; };
        if (gap > 0.07 && scale > 0.4) coarser(0.6); else if (gap > 0.09 && ++late > 6 && !api.patient) { leave(); end(); state = 'slow'; canvas.remove(); mine.next?.(); return; }
        if (++seen > 3) { slow += (gap * 1000 - slow) * 0.2; if (slow > 26 && scale > 0.4 && seen > 8) coarser(0.75); }
        if (mine.t >= T) { leave(); end(); mine.next?.(); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick); return true;
    },
    // pressing another link on the way: before the page has moved it simply changes where it goes
    divert({ to, arrive }, next) { if (!run) return; if (!run.moved && to in WORD) Object.assign(run, route(run.from, to, run.dir), { arrive, skip: null, order: null }); else run.next = next; },
    // one still frame, for tests
    at(t, { from = 'top', to = 'lab', dir = 1, origin = [innerWidth / 2, 34], red = [0.88, 0.02, 0] } = {}) { run = { ...route(from, to, dir), origin, red }; canvas.hidden = false; size(); draw(t); }, end,
  };
  return api;
}
