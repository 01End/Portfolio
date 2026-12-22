// ------------------------------------------------------------------
// The opening. The name stands as solid letters on a dark floor with one
// light behind it, and the shadow it casts is the same name in the other
// script. Everything is one fragment shader:
//   - each name is drawn once by the browser and turned into a signed
//     distance field, which the shader extrudes into letters, blends when the
//     script changes, and projects from the light onto the floor;
//   - the beams are real: every step along a view ray asks whether the
//     letters stand between it and the light.
// ------------------------------------------------------------------
const VERT = '#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(p,0.,1.); }';
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uLift; uniform vec3 uCam, uL; uniform mat3 uM; uniform float uFocal, uPow, uOrb, uTime, uMix, uCast, uOpen;
uniform sampler2D uA, uB; uniform vec4 uRA, uRB; uniform vec2 uFitA, uFitB; // how a name lies on the floor: x scale, height
uniform vec4 uFloor; // where it starts, where it ends, how far the light pushes it sideways, how much it widens
out vec4 o;
const float D = 0.13; // half the thickness of the letters
float field(sampler2D t, vec4 r, vec2 p){ vec2 u=(p-r.xy)/r.zw, c=clamp(u,0.,1.); return texture(t,c).r + length((u-c)*r.zw); }
float body(vec2 p){ return uMix<.001 ? field(uA,uRA,p) : uMix>.999 ? field(uB,uRB,p) : mix(field(uA,uRA,p),field(uB,uRB,p),uMix); }
// the other name, lying on the floor in front of the letters
float lying(sampler2D t, vec4 r, vec2 f, vec3 p){ float u=(p.z-uFloor.x)/(uFloor.y-uFloor.x); return field(t,r,vec2((p.x-uFloor.z*u)/(1.+uFloor.w*u)*f.x, f.y*(1.-u)))/f.x; }
float other(vec3 p){ return uMix<.001 ? lying(uB,uRB,uFitB,p) : uMix>.999 ? lying(uA,uRA,uFitA,p) : mix(lying(uB,uRB,uFitB,p),lying(uA,uRA,uFitA,p),uMix); }
float hash(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float glow(vec3 ro, vec3 rd){ // the light itself, seen along a ray
  float b=length(cross(uL-ro,rd));
  return uOrb*(1.6*smoothstep(.36,.27,b) + .055/(b*b+.03) + .10/(b+.35));
}
float falloff(vec3 p){ vec3 d=uL-p; return 1./(dot(d,d)+.35); }
float ground(vec3 p, vec3 rd){
  vec3 l=uL-p; float r=length(l), ndl=max(l.y/r,0.);
  float lit=ndl*falloff(p)*6.; lit/=1.+lit*.45;
  vec3 h=normalize(l/r-rd); float spec=pow(max(h.y,0.),60.)*falloff(p)*8.; spec/=1.+spec*.8;
  vec2 e=vec2((p.x-uL.x*.6)*.17, p.z<0.?p.z*.16:p.z/uFloor.y*1.02);
  float wash=.62*exp(-dot(e,e)*1.15); // light the air scatters back down, so the whole name is readable
  float sh=1.;
  if(p.z>0.){
    float k=p.z/(p.z-uL.z); vec2 q=mix(p.xy,uL.xy,k); float w=.006+.016*p.z;
    float own=body(q);
    float d=uCast<.001?own:mix(own,other(p),uCast);
    sh=smoothstep(-w,w,d);
    sh=min(sh,mix(smoothstep(-.03,.05,own),1.,smoothstep(.02,.30,p.z))); // where the letters meet the floor, the shadow is their own
  }
  return (lit+spec+wash)*sh;
}
vec3 ramp(float v){ // one light, one colour: black, red, white hot
  vec3 c=mix(vec3(.0125,.0115,.016),vec3(.30,.006,.006),smoothstep(0.,.22,v));
  c=mix(c,vec3(.885,.022,.0),smoothstep(.16,.62,v));
  c=mix(c,vec3(1.,.27,.12),smoothstep(.62,1.25,v));
  return mix(c,vec3(1.,.95,.90),smoothstep(1.1,2.5,v));
}
void main(){
  vec2 px=(gl_FragCoord.xy-.5*uRes)/uRes.y; px.y-=uLift;
  vec3 rd=normalize(uM*vec3(px,-uFocal)), ro=uCam;
  float n=hash(gl_FragCoord.xy+fract(uTime*7.)*61.);
  float tEnd=60., v=0.;
  bool down=rd.y<-1e-4; float tf=down?-ro.y/rd.y:1e9;
  // behind everything: the floor running away, and the light
  if(tf<1e8){ vec3 p=ro+rd*tf; v=ground(p,rd)*uPow; tEnd=tf; }
  float g=glow(ro,rd);
  float tL=dot(uL-ro,rd);
  if(tf>tL) v+=g; else v+=g*.18;
  // the letters
  float a=1.;
  if(uOpen>0.){ float b=length(cross(uL-ro,rd)), R=.35*uOpen; if(tL>-.2) a=smoothstep(R*.72,R,b); } // up close, the light is a window
  if(abs(rd.z)>1e-5 && ro.z>D){
    float t0=(D-ro.z)/rd.z, t1=(-D-ro.z)/rd.z;
    if(t0>0.){
      vec3 p=ro+rd*t0; float foot=t0/(uFocal*uRes.y);
      float d=body(p.xy), cov=p.y>-.002?smoothstep(foot*.75,-foot*.75,d):0.;
      float side=0.; bool hit=false; float ts=t0;
      if(cov<.999){
        float sxy=max(length(rd.xy),1e-4);
        for(int i=0;i<26;i++){ vec3 q=ro+rd*ts; if(ts>t1||q.y<0.) break; float e=body(q.xy); if(e<.0012){ hit=true; ts+=(e-.0006)/sxy; break; } ts+=max(e,.0008)/sxy; }
        if(hit){
          vec3 q=ro+rd*ts; vec2 e=vec2(.018,0.);
          vec2 nn=normalize(vec2(body(q.xy+e.xy)-body(q.xy-e.xy),body(q.xy+e.yx)-body(q.xy-e.yx))+1e-6);
          vec3 l=normalize(uL-q); float nl=max(dot(vec3(nn,0.),l),0.);
          side=nl*falloff(q)*6.5*uPow+.012;
        }
      }
      if(hit){ v=side; a=1.; tEnd=ts; }
      if(cov>0.){
        // the face is in shade; its bevel catches the light that comes round the edge
        vec2 e=vec2(.016,0.);
        vec2 nn=normalize(vec2(body(p.xy+e.xy)-body(p.xy-e.xy),body(p.xy+e.yx)-body(p.xy-e.yx))+1e-6);
        vec2 to=uL.xy-p.xy; float near=1./(dot(to,to)*.35+.6);
        float rim=smoothstep(-.030,-.002,d)*max(dot(nn,normalize(to)),0.);
        float face=.010+.05*uPow*near*exp(-p.y*3.2)+rim*.55*near*uPow;
        v=mix(v,face,cov); a=max(a,cov); if(cov>.5) tEnd=t0;
      }
    }
  }
  // the air: beams between the letters
  float tz=ro.z>0.&&rd.z<0.?min(tEnd,-ro.z/rd.z*2.2):tEnd; tz=min(tz,26.);
  float s=0., dt=tz/20.;
  for(int i=0;i<20;i++){
    vec3 p=ro+rd*(float(i)+n)*dt; if(p.y<0.) break;
    float vis=1.;
    if(p.z>0.){ float k=p.z/(p.z-uL.z); vec2 q=mix(p.xy,uL.xy,k); float w=.02+.03*p.z; vis=smoothstep(-w,w,body(q)); }
    s+=vis*(falloff(p)+.035)*exp(-p.y*.5);
  }
  v+=s*dt*.17*uPow;
  v+=(n-.5)*.018;
  vec3 c=ramp(max(v,0.));
  o=vec4(c*a,a);
}`;

// ---- a name, as a distance field ----------------------------------------
const INF = 1e20;
function edt1(f, d, v, z, n) {
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1, k = 0; q < n; q++) {
    let s;
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = f[r] + (q - r) * (q - r); }
}
function edt(g, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, d, v, z, h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, d, v, z, w); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
}
// lines of text → { tex, rect in world units, w, h, gap }: `cap` px of type = 1 world unit
function inkOf(lines, font, rtl, em, leading) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  const set = () => { g.font = font(em); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.direction = rtl ? 'rtl' : 'ltr'; g.fillStyle = '#000'; if ('letterSpacing' in g) g.letterSpacing = rtl ? '0px' : `${em * 0.012}px`; };
  set();
  const ms = lines.map((t) => g.measureText(t));
  const w = Math.max(...ms.map((m) => m.actualBoundingBoxLeft + m.actualBoundingBoxRight));
  const up = ms[0].actualBoundingBoxAscent, last = ms[ms.length - 1].actualBoundingBoxDescent, tall = up + last + leading * em * (lines.length - 1);
  const P = Math.round(em * 0.16), W = Math.ceil(w) + 2 * P, H = Math.ceil(tall) + 2 * P;
  cv.width = W; cv.height = H; set();
  lines.forEach((t, i) => { const m = ms[i], mw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; g.fillText(t, P + (w - mw) / 2 + m.actualBoundingBoxLeft, P + up + leading * em * i); });
  const [a, b] = lines[0].split(/ +/), wa = g.measureText(a).width, wb = b ? g.measureText(b).width : 0; // where the gap between the words is
  return { px: g.getImageData(0, 0, W, H).data, W, H, P, w, tall, gate: b ? (rtl ? wb + (w - wa - wb) / 2 : wa + (w - wa - wb) / 2) - w / 2 : 0 };
}
function fieldOf(ink, unit) {
  const { px, W, H } = ink, n = W * H, a = new Float64Array(n), b = new Float64Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const c = px[i * 4 + 3] / 255; if (c >= 1) { a[i] = 0; b[i] = INF; } else if (c <= 0) { a[i] = INF; b[i] = 0; } else { const e = 0.5 - c; a[i] = e > 0 ? e * e : 0; b[i] = e < 0 ? e * e : 0; } }
  edt(a, W, H); edt(b, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; out[(H - 1 - y) * W + x] = (Math.sqrt(a[i]) - Math.sqrt(b[i])) / unit; } // flipped: textures start at the bottom
  return soften(soften(out, W, H), W, H);
}
// a light blur takes the stair-steps of the source pixels out of the letters' sides
function soften(f, W, H) {
  const a = new Float32Array(f.length), b = new Float32Array(f.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; a[i] = (f[x ? i - 1 : i] + 2 * f[i] + f[x < W - 1 ? i + 1 : i]) / 4; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; b[i] = (a[y ? i - W : i] + 2 * a[i] + a[y < H - 1 ? i + W : i]) / 4; }
  return b;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LATIN = (em) => `900 extra-condensed ${em}px "Archivo Variable"`, ARABIC = (em) => `900 ${em}px "Alexandria Variable"`;

export function createTitle({ canvas, latin, arabic, reduced }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); const fs = sh(gl.FRAGMENT_SHADER, FRAG); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('title:', gl.getShaderInfoLog(fs)); return null; }
  gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  const U = {}; for (const k of ['uRes', 'uLift', 'uCam', 'uL', 'uM', 'uFocal', 'uPow', 'uOrb', 'uTime', 'uMix', 'uCast', 'uOpen', 'uA', 'uB', 'uRA', 'uRB', 'uFitA', 'uFitB', 'uFloor']) U[k] = gl.getUniformLocation(prog, k);
  gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1);
  const tex = [0, 1].map(() => gl.createTexture());

  let W = 0, H = 0, scale = 1, stacked = null, A = null, B = null, ready = false;
  function build(isStacked) {
    stacked = isStacked; const t0 = performance.now();
    const small = Math.min(innerWidth, 1600), em = isStacked ? 250 : clamp(small / 5.6, 190, 260);
    const make = (words, font, rtl, unit, leading) => {
      const ink = inkOf(isStacked ? words : [words.join(rtl ? ' ' : '  ')], font, rtl, em, leading), k = unit || ink.tall;
      return { ink, k, gate: ink.gate / k, w: ink.w / k, h: ink.tall / k, data: fieldOf(ink, k) };
    };
    const rows = isStacked ? 2.1 : 1; // world height of the English block
    A = make(latin, LATIN, false, 0, 0.8); A = rescale(A, rows);
    B = make(arabic, ARABIC, true, 0, 1.02); B = rescale(B, isStacked ? 2.3 : 1.5);
    [A, B].forEach((s, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, s.ink.W, s.ink.H, 0, gl.RED, gl.FLOAT, s.data);
      for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
      const pad = s.ink.P / s.k; s.rect = [-s.w / 2 - pad, -pad, s.ink.W / s.k, s.ink.H / s.k];
    });
    ready = true; api.buildMs = performance.now() - t0;
  }
  const rescale = (s, h) => { const f = h / s.h; for (let i = 0; i < s.data.length; i++) s.data[i] *= f; return { ...s, k: s.k / f, w: s.w * f, gate: s.gate * f, h }; };

  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const st = W / H < 0.95; if (ready && st !== stacked) build(st);
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * scale;
    canvas.width = Math.max(2, Math.round(W * dpr)); canvas.height = Math.max(2, Math.round(H * dpr));
  }
  const want = () => Promise.all([document.fonts.load(LATIN(100), latin.join('')), document.fonts.load(ARABIC(100), arabic.join(''))]);

  // the mood, all in one place
  const M = { mix: 0, cast: 1, rise: 1, x: 0, y: 0, pulse: 0 };
  function draw(t, dive = 0) {
    if (!ready || !W) return;
    const h = lerp(A.h, B.h, M.mix), w = lerp(A.w, B.w, M.mix), asp = W / H;
    const F = 1 / (2 * Math.tan((stacked ? 40 : 32) * Math.PI / 360)); // focal length in screen heights
    const span = stacked ? 0.86 : 0.885, gx = lerp(A.gate, B.gate, M.mix), fly = ease(0, 0.4, dive);
    // the light: behind the gap between the words, just above them, and it follows the pointer
    const sway = reduced ? 0 : Math.sin(t * 0.23) * 0.16, lx = gx + (M.x * 0.62 + sway) * A.w * 0.5 * (1 - fly);
    const ly = lerp(-0.5, h * 1.36 - M.y * 0.22 * h, M.rise), lz = -1.55 * (stacked ? 1.7 : 1), far = stacked ? 4.4 : 4.1;
    const L = [lx, ly, lz];
    // the camera: low in front. The dive goes between the words (over them, on a phone) and into the light
    const e1 = ease(0, 0.62, dive), e2 = ease(0.42, 1, dive), gate = [gx, stacked ? h * 1.5 : 0.62, 0.9], aim = [0, stacked ? h * 0.05 : -0.02, 0];
    let dist = (Math.max(A.w, B.w * 0.98) / span) * F / asp, cam, f, r, u, lift = 0;
    const look = (a, b, c) => { // how far along: towards the gap, into the light, eyes on the light
      const home = [M.x * 0.35, stacked ? h * 1.35 : 2.5, dist];
      cam = home.map((v, i) => lerp(lerp(v, gate[i], a), L[i] + (i === 2 ? 0.2 : 0), b));
      f = norm(sub(cam, aim.map((v, i) => lerp(v, L[i], c)))); r = norm(cross([0, 1, 0], f)); u = cross(f, r);
    };
    const yOf = (p) => { const d = sub(p, cam); return 0.5 - (F * dot(d, u)) / -dot(d, f); }; // 0 = top of the screen
    // from the resting place: keep the light under the nav and the shadow clear of the text, whatever the screen
    look(0, 0, 0);
    const roof = 64 / H, sun = [0, h * 1.36, lz];
    for (let n = 0; n < 2; n++) { const need = yOf([0, 0, far]) - yOf(sun) + 0.05, room = api.floor - roof; if (need > room) { dist *= need / room; look(0, 0, 0); } }
    lift = clamp(yOf([0, 0, far]) - api.floor, 0, 0.5) * (1 - fly);
    look(e1, e2, fly);
    const pow = (0.25 + 0.75 * M.rise) * (1 + M.pulse * 0.16);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform1f(U.uLift, lift); gl.uniform3fv(U.uCam, cam); gl.uniform3fv(U.uL, L); gl.uniformMatrix3fv(U.uM, false, [...r, ...u, ...f]);
    gl.uniform1f(U.uFocal, F); gl.uniform1f(U.uPow, pow * (stacked ? 1.5 : 1)); gl.uniform1f(U.uOrb, 1 + M.pulse * 0.25); gl.uniform1f(U.uTime, reduced ? 0 : t % 100);
    gl.uniform1f(U.uMix, M.mix); gl.uniform1f(U.uCast, M.cast); gl.uniform1f(U.uOpen, ease(0.5, 0.86, dive));
    gl.uniform4fv(U.uRA, A.rect); gl.uniform4fv(U.uRB, B.rect);
    const lie = A.w * (stacked ? 0.8 : 0.6);
    gl.uniform2f(U.uFitA, A.w / lie, A.h); gl.uniform2f(U.uFitB, B.w / lie, B.h); gl.uniform4f(U.uFloor, 0.3, far * lerp(1.7, 1, M.rise), -(lx - gx) * 0.32, 0.06);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

  // called by the stage's frame loop. Eases the light after the pointer, and
  // lowers the resolution if this machine cannot keep up.
  let slow = 0, frames = 0, key = '';
  function frame(t, dt, dive, ptr) {
    if (!ready) return;
    if (reduced) { const k = [W, H, M.mix, dive, scale].join(); if (k === key) return; key = k; draw(0, dive); return; }
    const idle = touch ? Math.sin(t * 0.5) * 0.55 : 0, e = 1 - Math.exp(-dt * 3.2);
    M.x += (clamp(ptr.x * 2 + idle, -1.1, 1.1) - M.x) * e; M.y += (clamp(ptr.y * 2, -1, 1) - M.y) * e;
    M.pulse *= Math.exp(-dt * 2.6);
    draw(t, dive);
    if (++frames > 20 && dt < 0.05) { slow += (dt * 1000 - slow) * 0.06; if (frames > 70 && slow > 24 && scale > 0.5) { scale *= 0.78; frames = 0; slow = 16; resize(); } }
  }
  const touch = !matchMedia('(pointer: fine)').matches;
  new ResizeObserver(resize).observe(canvas);
  const api = { M, draw, frame, floor: 0.8, // floor: how far down the screen the drawing may reach
    resize, start: async () => { await want(); build(canvas.clientWidth / canvas.clientHeight < 0.95); resize(); }, get scale() { return scale; }, get ready() { return ready; } };
  return api;
}
