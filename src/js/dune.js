// ------------------------------------------------------------------
// The opening. A star falls into a desert at night, the sand rings like water,
// and a horse made of light gets up and gallops off. A click calls down another.
// The land is data: how wrong the digit network on this page is, on a flat slice
// through its weights (scripts/loss_surface.py), so its lowest point really is
// the network that scrolling flies down to. This file lights the sand and flies
// the camera; herd.js runs the horses.
// ------------------------------------------------------------------
import { createHerd, FAR } from './herd.js';
import { createTrails } from './trails.js';

const LN = 8, RN = 3; // glows on the sand (the crater and the horses), rings running through it
const L = 40, K = 9; // how wide and how tall the land is drawn
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const FS = `#version 300 es
precision highp float;
uniform sampler2D H; uniform vec2 R; uniform vec3 eye, at; uniform float fov, t, K, L, expo; uniform vec3 sun; uniform float moon, iris;
uniform vec4 ball[${LN}]; // where each glow is, and how bright
uniform vec4 ring[${RN}]; uniform int rings; // centre, radius, height of a wave in the sand
uniform vec4 lamp, tail; // a falling star or the flash where it landed: where, how bright; and where its trail ends
out vec4 o;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.03+7.)*.28+noise(p*4.1+3.)*.17; }
vec4 land(vec2 p){ return texture(H,p/L+.5); }
float wave(vec2 p){ float h=0.; for(int i=0;i<rings;i++){ float d=length(p-ring[i].xy)-ring[i].z; h+=ring[i].w*exp(-d*d*3.2)*cos(d*3.1); } return h; }
float hgt(vec2 p){ float h=land(p).r*K; return rings>0?h+wave(p):h; }
float shade(vec3 p,vec3 l,float far){ float s=1.,d=.12; for(int i=0;i<34;i++){ if(d>far) break; vec3 q=p+l*d; float c=q.y-hgt(q.xz); s=min(s,14.*c/d); if(s<0.||q.y>K*1.05) break; d+=max(.09,c*.7); } return smoothstep(0.,1.,s); }
vec3 sky(vec3 d){
  float up=max(d.y,0.); vec3 c=mix(vec3(.030,.033,.040),vec3(.0016,.0019,.003),1.-exp(-up*5.5));
  c+=moon*vec3(.20,.19,.18)*pow(max(dot(normalize(vec3(d.x,d.y*1.8,d.z)),normalize(vec3(sun.x,.02,sun.z))),0.),9.)*exp(-up*7.);
  vec2 g=vec2(atan(d.x,d.z)*170.,d.y*190.); vec2 i=floor(g); float h=hash(i); vec2 c0=i+.2+.6*vec2(hash(i+3.1),hash(i+8.7));
  c+=smoothstep(.985,1.,h)*exp(-dot(g-c0,g-c0)*120.)*(.35+1.1*hash(i+1.7))*smoothstep(.02,.22,up)*vec3(.95,.97,1.);
  return c;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*R)/R.y*2.; vec3 f=normalize(at-eye), r=normalize(cross(f,vec3(0,1,0))), u=cross(r,f); vec3 d=normalize(f*fov+r*uv.x+u*uv.y);
  float s=.05,last=0.; bool hit=false; vec3 p; float haze=0.;
  for(int i=0;i<150;i++){ p=eye+d*s; float c=p.y-hgt(p.xz); if(c<.0015*s){hit=true;break;} last=s; s+=max(.012,c*.42); if(s>46.||(p.y>K*1.1&&d.y>0.)) break; }
  vec3 S=sky(d), col=S;
  if(hit){
    float a=last,b=s; for(int i=0;i<6;i++){ float m=.5*(a+b); vec3 q=eye+d*m; if(q.y<hgt(q.xz)) b=m; else a=m; } s=b; p=eye+d*s;
    vec4 l=land(p.xz); vec2 g=l.gb*K/L; if(rings>0){ float w0=wave(p.xz); g+=vec2(wave(p.xz+vec2(.05,0))-w0,wave(p.xz+vec2(0,.05))-w0)/.05; }
    // wind ripples: across the wind, softer on steep ground, gone in the distance
    vec2 w=p.xz; vec2 wd=normalize(vec2(.86,.5)); float q=dot(w,wd)*7.5+2.3*fbm(w*.55)+.8*noise(w*2.1); float ph=q*6.2832; float fade=exp(-s*.16)*smoothstep(1.5,.35,length(g));
    float rip=cos(ph)*.62+cos(ph*2.+.6)*.2; vec2 gr=wd*rip*.34*fade*(.45+.55*noise(w*.8+3.));
    vec2 e=vec2(.004*s,0); float n0=noise(w*38.); gr+=vec2(noise((w+e.xy)*38.)-n0,noise((w+e.yx)*38.)-n0)*.16*exp(-s*.35);
    vec3 n=normalize(vec3(-g.x-gr.x,1.,-g.y-gr.y));
    float sh=moon>.01?shade(p+vec3(0,.012,0),sun,60.)*moon:0.; float dif=max(dot(n,sun),0.); float gl=pow(max(dot(reflect(d,n),sun),0.),7.);
    vec3 alb=vec3(.80,.79,.77)*(.92+.16*noise(w*90.));
    col=alb*(vec3(1.,.98,.95)*dif*sh*2.1+vec3(.040,.047,.062)*(.3+.7*n.y)*.20)+vec3(1.,.97,.93)*gl*sh*.10;
    col+=step(.9965,hash(floor(w*230.)))*sh*dif*exp(-s*.45)*.9; // grains that catch the light
    // the star coming down, then the flash it leaves: a second light with shadows of its own
    if(lamp.w>.004){ vec3 lv=lamp.xyz-p; float ld=length(lv); lv/=ld; float ls=shade(p+vec3(0,.012,0),lv,ld); col+=alb*mix(vec3(1.,.50,.24),vec3(1.,.86,.72),exp(-ld*.16))*max(dot(n,lv),0.)*ls*lamp.w*26./(ld*ld+6.); }
    // the crater, and every horse, light the sand around them
    for(int k=0;k<${LN};k++){ if(ball[k].w<=0.) continue; vec3 bv=ball[k].xyz-p; float bd=dot(bv,bv); if(bd>30.) continue; col+=ball[k].w*(k==0?vec3(1.,.20,.09):vec3(1.,.66,.42))*max(dot(n,normalize(bv+vec3(0,.25,0))),0.)*(k==0?.10/(bd+.05):.16/(bd+.5))*smoothstep(30.,8.,bd); }
    float fg=1.-exp(-pow(s*.036,2.2)); col=mix(col,sky(normalize(vec3(d.x,.012,d.z))),fg);
  }
  // sand lifted off the crest by the wind
  float end=hit?s:30.; for(int i=0;i<14;i++){ float m=mix(1.2,min(end,17.),(float(i)+hash(gl_FragCoord.xy+t))/14.); vec3 q=eye+d*m; vec4 l=land(q.xz); float c=q.y-l.r*K; float k=exp(-abs(c)*5.5)*smoothstep(.25,1.,l.a); if(k>.01){ float st=noise(vec2(dot(q.xz,vec2(-.5,.86))*7.,dot(q.xz,vec2(.86,.5))*1.1-t*1.3)+q.y*2.); haze+=k*st*st; } }
  col+=vec3(.95,.93,.9)*haze*.016;
  // the crater's glow, and the star with its trail
  float open=9.; { vec3 bv=ball[0].xyz-eye; float bz=dot(bv,f); if(bz>0.){ float bs=length(uv-vec2(dot(bv,r),dot(bv,u))/bz*fov); open=bs; if(!(hit&&s<length(bv)-.12)){ float near=clamp(3./bz,1.,9.); col+=ball[0].w*(vec3(1.,.9,.86)*smoothstep(.0075*near,.004*near,bs)*1.6+vec3(1.,.24,.10)*(.00035*near/(bs*bs+.0004)+.010/(1.+bs*bs*90.))); } } }
  if(tail.w>0.){ vec3 A=lamp.xyz-eye,T=tail.xyz-eye; float az=dot(A,f),tz=dot(T,f); if(az>.3&&tz>.3){ vec2 a2=vec2(dot(A,r),dot(A,u))/az*fov,b2=vec2(dot(T,r),dot(T,u))/tz*fov; vec2 ba=b2-a2,pa=uv-a2; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-5),0.,1.),q=length(pa-ba*h);
    if(!(hit&&s<mix(length(A),length(T),h)-.3)){ float k=pow(1.-h,1.7); col+=tail.w*(mix(vec3(1.,.22,.07),vec3(1.,.9,.8),k*k)*(exp(-q*q*mix(9000.,90000.,h))*2.4+.0016/(q*q+.0014)*.55)*k); } } }
  col*=expo; col=min(col*(1.+col*.16)/(1.+col),1.); col=mix(col,col*col*(3.-2.*col)*1.25,.55); col=pow(col,vec3(1./2.2)); vec2 v=gl_FragCoord.xy/R-.5; col*=1.-dot(v,v)*.45; col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)/190.;
  // at the bottom of the valley the light opens, and the network is behind it
  float a=1.; if(iris>0.){ float e=open/(iris*iris*3.4); a=smoothstep(.86,1.,e); col=col*mix(1.,.55,iris)+(vec3(1.,.86,.78)*exp(-abs(e-.97)*30.)*.55+vec3(.85,.13,.06)*exp(-max(e-.95,0.)*6.)*.42)*(1.-iris*iris); }
  o=vec4(min(col,1.)*a,a);
  gl_FragDepth=hit?clamp(s*dot(d,f)/${FAR}.,0.,1.):1.;
}`;
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0,1); }`;

// cubic B-spline weights and their slopes
const B = (f) => [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
const D = (f) => [-((1 - f) ** 2) / 2, (3 * f * f - 4 * f) / 2, (-3 * f * f + 2 * f + 1) / 2, (f * f) / 2];

export function createDune({ canvas, reduced, onHorse }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  let raw = null, n = 0, info = null, P = null, herd = null, trails = null;
  const U = {}; let sandV = null, sandT = null;

  // height and slope at a point of the land, from the measured grid
  const at = (x, y) => raw[clamp(y, 0, n - 1) * n + clamp(x, 0, n - 1)] / 65535;
  function land(x, z) {
    const X = (x / L + 0.5) * n - 0.5, Y = (z / L + 0.5) * n - 0.5, i = Math.floor(X), j = Math.floor(Y);
    const bx = B(X - i), by = B(Y - j), dx = D(X - i), dy = D(Y - j);
    let h = 0, gx = 0, gz = 0;
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const q = at(i + a - 1, j + b - 1); h += q * bx[a] * by[b]; gx += q * dx[a] * by[b]; gz += q * bx[a] * dy[b]; }
    return [h * K, gx * n, gz * n];
  }
  const ground = (x, z) => land(x, z)[0];

  // the same land at twice the grid: height, two slopes, and how much of a crest it is
  function texture() {
    const M = n * 2, T = new Float32Array(M * M * 4), ph = [0.75, 0.25].map((f) => [B(f), D(f)]);
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const i = ((x + 1) >> 1) - 1, j = ((y + 1) >> 1) - 1, [bx, dx] = ph[x & 1], [by, dy] = ph[y & 1];
      let h = 0, gx = 0, gz = 0;
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const q = at(i + a - 1, j + b - 1); h += q * bx[a] * by[b]; gx += q * dx[a] * by[b]; gz += q * bx[a] * dy[b]; }
      const o = (y * M + x) * 4; T[o] = h; T[o + 1] = gx * n; T[o + 2] = gz * n;
    }
    const g = (a, b) => T[(clamp(b, 0, M - 1) * M + clamp(a, 0, M - 1)) * 4];
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) T[(y * M + x) * 4 + 3] = clamp((g(x, y) * 4 - g(x - 5, y) - g(x + 5, y) - g(x, y - 5) - g(x, y + 5)) * 9, 0, 1);
    sandT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, sandT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, M, M, 0, gl.RGBA, gl.FLOAT, T);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  }
  function program() {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    P = gl.createProgram();
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
    gl.attachShader(P, v); gl.attachShader(P, f); gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(f) || gl.getProgramInfoLog(P));
    gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(P, 'p');
    sandV = gl.createVertexArray(); gl.bindVertexArray(sandV); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    for (const k of ['R', 'eye', 'at', 'fov', 't', 'K', 'L', 'expo', 'sun', 'moon', 'iris', 'ball', 'ring', 'rings', 'lamp', 'tail']) U[k] = gl.getUniformLocation(P, k);
    gl.uniform1f(U.K, K); gl.uniform1f(U.L, L);
  }

  // ---------------- stars, craters and waves ----------------
  const spot = ([u, v]) => [(u - 0.5) * L, (v - 0.5) * L];
  const stars = [], waves = [], ballU = new Float32Array(LN * 4), ringU = new Float32Array(RN * 4);
  let home = [0, 0], flash = null; // home: the lowest point, where the first star lands
  function fall(x, z, t, first = false) {
    const c = view(t, 0), y = ground(x, z), k = first ? [-1.5, 13, 9] : [5 + Math.random() * 4, 11, 6]; // it comes from the sky ahead, across the view
    const f = [c.look[0] - c.eye[0], c.look[2] - c.eye[2]], m = Math.hypot(...f), F = [f[0] / m, f[1] / m];
    stars.push({ to: [x, y, z], from: [x + F[0] * k[2] - F[1] * k[0], y + k[1], z + F[1] * k[2] + F[0] * k[0]], t0: t, dur: first ? 1.25 : 0.8, first });
  }
  function land1(s, t) {
    const [x, , z] = s.to; flash = { at: [x, s.to[1] + 0.9, z], t0: t, k: s.first ? 1.5 : 1 };
    waves.push({ x, z, t0: t, k: s.first ? 1 : 0.7 }); if (waves.length > RN) waves.shift();
    herd.burst(x, z, t, s.first ? 1 : 0.6);
    herd.rise(x, z, herd.aim(x, z, way({ leg: 0, i: 0, x, z }))); onHorse?.(herd.count, s.first);
  }
  // the way round for a herd left alone: a loop through the part of the desert you can see
  let loop = null, loopKey = '';
  function path() {
    const key = `${W}x${H}`; if (loop && key === loopKey) return loop;
    const spots = W > H ? [[0.62, 0.93], [0.86, 0.80], [0.93, 0.56], [0.72, 0.50], [0.50, 0.62], [0.24, 0.84], [0.40, 0.95]] : [[0.62, 0.86], [0.92, 0.72], [0.70, 0.55], [0.30, 0.60], [0.12, 0.78], [0.35, 0.92]];
    loop = spots.map(([a, b]) => touch(a * W, b * H, 0)).filter(Boolean); if (!loop.length) loop = [home]; loopKey = key; fields.clear();
    const seen = []; for (let j = 0; j < 36; j++) for (let i = 0; i < 48; i++) { const p = touch(((i + 0.5) / 48) * W, (0.42 + (0.58 * (j + 0.5)) / 36) * H, 0); if (p) seen.push(p); } trails.show(seen);
    return loop;
  }
  const lure = { at: null, until: 0, asked: 0, field: null }, fields = new Map(); // the pointer, when it is on the sand
  // where a horse is going, as a function: how far is any point from there, over ground it can run
  function way(h) {
    const P = path(), near = (g) => Math.hypot(g[0] - h.x, g[1] - h.z);
    if (lure.at && clockT < lure.until) { // they come to the pointer and circle it
      if (near(lure.at) > 3.4) return (x, z) => trails.at(lure.field, x, z);
      const a = Math.atan2(h.z - lure.at[1], h.x - lure.at[0]) + 0.75, g = [lure.at[0] + Math.cos(a) * 2.4, lure.at[1] + Math.sin(a) * 2.4]; return (x, z) => Math.hypot(x - g[0], z - g[1]);
    }
    if (h.leg === undefined) h.leg = 0;
    if (near(P[h.leg % P.length]) < 1.9) h.leg++;
    const g = P[h.leg % P.length]; if (!fields.has(g)) fields.set(g, trails.field(g));
    const f = fields.get(g); return (x, z) => trails.at(f, x, z);
  }
  let clockT = 0;
  // brightness and place of everything that gives light, for this moment
  function lights(t) {
    ballU.fill(0); const e = home; ballU.set([e[0], ground(...e) + 0.05, e[1], M.crater * (1 + M.pulse * 0.35)], 0);
    herd.list.forEach((h, i) => { if (h && i < LN - 1) ballU.set([h.x + Math.cos(h.dir) * 0.2, ground(h.x, h.z) + 1.1, h.z + Math.sin(h.dir) * 0.2, h.form * (1 - h.die) * 1.15], (i + 1) * 4); });
    let r = 0; for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i], a = t - w.t0; if (a > 2.6) { waves.splice(i, 1); continue; } ringU.set([w.x, w.z, 0.2 + 7.5 * a * (1 - 0.13 * a), 0.42 * w.k * Math.exp(-a * 1.5) * smooth(0, 0.12, a)], r++ * 4); }
    let lamp = [0, 0, 0, 0], tail = [0, 0, 0, 0]; const s = stars[0];
    if (s) { const u = clamp((t - s.t0) / s.dur, 0, 1), k = u ** 1.25, p = s.from.map((v, i) => mix(v, s.to[i], k)), b = s.from.map((v, i) => mix(v, s.to[i], Math.max(0, k - 0.34))); lamp = [p[0], p[1] + 0.1, p[2], smooth(0, 0.25, u) * (0.55 + 0.45 * u)]; tail = [...b, smooth(0, 0.12, u)]; }
    else if (flash) { const a = t - flash.t0, w = flash.k * 1.15 * Math.exp(-a * 1.7); if (w < 0.01) flash = null; else lamp = [...flash.at, w]; }
    return { rings: r, lamp, tail };
  }
  const bump = (x, z) => { let h = 0; for (let i = 0; i < live.rings; i++) { const d = Math.hypot(x - ringU[i * 4], z - ringU[i * 4 + 1]) - ringU[i * 4 + 2]; h += ringU[i * 4 + 3] * Math.exp(-d * d * 3.2) * Math.cos(d * 3.1); } return h; };
  let live = { rings: 0, lamp: [0, 0, 0, 0], tail: [0, 0, 0, 0] };

  // ---------------- the camera ----------------
  const M = { rise: 1, open: 1, crater: 0, pulse: 0, x: 0, y: 0 }; // moon up, eyes open, crater lit
  let W = 0, H = 0, scale = 1, ready = false, key = '';
  function view(t, dive) {
    const k = smooth(0.5, 1.5, W / H), e = home, ey = ground(...e);
    const go = smooth(0, 0.86, dive), turn = smooth(0, 0.6, dive), sway = 1 - go;
    const eye = [mix(-10, -11, k) + (Math.sin(t * 0.11) * 0.16 + M.x * 0.9) * sway, 0, mix(10, 8.6, k) + (Math.cos(t * 0.09) * 0.16 + M.x * 0.9) * sway];
    eye[1] = ground(mix(-10, -11, k), mix(10, 8.6, k)) + mix(3.6, 3.2, k) - M.y * 0.7 * sway;
    const look = [mix(-1.2, 1.5, k), 0, mix(1, -1.6, k)]; look[1] = ground(look[0], look[2]) + mix(3.3, 2.9, k);
    const to = [e[0] - 0.62, ey + 0.4, e[1] + 0.5];
    for (let i = 0; i < 3; i++) { eye[i] = mix(eye[i], to[i], go); look[i] = mix(look[i], [e[0], ey + 0.05, e[1]][i], turn); }
    eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 0.3);
    return { eye, look, fov: mix(1.25, 1.35, k), sun: [mix(0.85, 0.75, k) + M.x * 0.22, 0.015 + mix(0.145, 0.155, k) * M.rise, mix(-0.4, -0.55, k) + M.x * 0.22] };
  }
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * scale;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height); key = '';
  }
  const sub = (a, b) => a.map((v, i) => v - b[i]), nm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const axes = (c) => { const f = nm(sub(c.look, c.eye)), r = nm(cross(f, [0, 1, 0])); return { f, r, u: cross(r, f) }; };
  function draw(t, dive = 0) {
    if (!ready || !W) return;
    const c = view(t, dive), m = Math.hypot(...c.sun), iris = smooth(0.6, 1, dive), T = t % 1000;
    live = lights(t);
    gl.useProgram(P); gl.bindVertexArray(sandV); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sandT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
    gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform3f(U.eye, ...c.eye); gl.uniform3f(U.at, ...c.look); gl.uniform1f(U.fov, c.fov);
    gl.uniform3f(U.sun, ...c.sun.map((v) => v / m)); gl.uniform1f(U.moon, M.rise); gl.uniform1f(U.t, T); gl.uniform1f(U.expo, M.open + smooth(0.4, 0.62, dive) * 0.25 - smooth(0.62, 0.95, dive) * 0.8); gl.uniform1f(U.iris, iris);
    gl.uniform4fv(U.ball, ballU); gl.uniform4fv(U.ring, ringU); gl.uniform1i(U.rings, live.rings); gl.uniform4f(U.lamp, ...live.lamp); gl.uniform4f(U.tail, ...live.tail);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.depthFunc(gl.LEQUAL);
    herd.draw({ eye: c.eye, ...axes(c), fov: c.fov, aspect: canvas.width / canvas.height, px: canvas.height / 2, bright: M.open * (1 - smooth(0.5, 0.68, dive)) }, t, live.rings ? bump : null);
  }
  // one animation frame; the picture gets a little coarser on machines that cannot keep up
  let slow = 16, frames = 0, seen = 0;
  function frame(t, dt, dive, ptr) {
    if (!ready) return;
    if (reduced) { const k = [W, H, dive, scale, herd.count].join(); if (k === key) return; key = k; draw(still, dive); return; }
    const real = clamp(t - seen, 0, 0.12); seen = clockT = t;
    if (stars.length && t - stars[0].t0 >= stars[0].dur) { land1(stars.shift(), t); if (stars[0]) stars[0].t0 = Math.max(stars[0].t0, t); }
    if (dive < 0.7) herd.step(real, t, way);
    const ease = 1 - Math.exp(-dt * 3.2); M.x += (ptr.x - M.x) * ease; M.y += (ptr.y - M.y) * ease; M.pulse *= Math.exp(-dt * 2.4);
    if (++frames > 20 && dt < 0.05) { slow += (dt * 1000 - slow) * 0.06; if (frames > 70 && slow > 24 && scale > 0.45) { scale *= 0.78; frames = 0; slow = 16; resize(); } }
    draw(t, dive);
  }

  // ---------------- you ----------------
  // where a point on the screen meets the sand
  function touch(px, py, t) {
    const c = view(t, 0), { f, r, u } = axes(c), x = ((px - W / 2) / H) * 2, y = ((H / 2 - py) / H) * 2, d = nm(f.map((v, i) => v * c.fov + r[i] * x + u[i] * y));
    for (let s = 0.3; s < 42;) { const p = c.eye.map((v, i) => v + d[i] * s), over = p[1] - ground(p[0], p[2]); if (over < 0.02) return Math.max(Math.abs(p[0]), Math.abs(p[2])) < L * 0.47 ? [p[0], p[2]] : null; s += Math.max(0.03, over * 0.4); }
    return null;
  }
  const still = 0; // the static version is one moment
  // a click calls down a star; the horses run to where the pointer is
  function call(px, py, t) {
    const p = ready && stars.length < 3 && touch(px, py, reduced ? still : t); if (!p) return false;
    if (reduced) { const h = herd.rise(...p, 0.4, { form: 1 }); settleIn(h, 40); onHorse?.(herd.count, false); return true; }
    fall(...p, t); lure.until = 0; return true;
  }
  function beckon(px, py, t) {
    if (!ready || t - lure.asked < 0.25) return; lure.asked = t;
    const p = touch(px, py, t); if (!p) return; lure.until = t + 5;
    if (!lure.at || Math.hypot(p[0] - lure.at[0], p[1] - lure.at[1]) > 0.6) { lure.at = p; lure.field = trails.field(p); }
  }
  // run the herd a little way up to that moment; `after` steps are still to come, so older tracks have cooled
  function settleIn(h, steps, after = 0) { const dt = 1 / 60 / 0.62; h.form = 1; for (let i = 0; i < steps; i++) herd.step(dt + 1e-6, still - (steps - i + after) * dt, way); }

  const api = {
    M, frame, draw, call, beckon, resize, way, path, touch, ground, OPENS: 0.6,
    get ready() { return ready; }, get scale() { return scale; }, get herd() { return herd; },
    // the first star, on its way to the lowest point of the land
    begin(t) { fall(...home, t, true); },
    async start() {
      const base = import.meta.env.BASE_URL, ok = (r) => { if (!r.ok) throw new Error(r.status); return r; };
      const [a, b] = await Promise.all([fetch(`${base}model/land.dat`).then(ok).then((r) => r.arrayBuffer()), fetch(`${base}model/land.json`).then(ok).then((r) => r.json())]);
      raw = new Uint16Array(a); info = b; n = b.n; home = spot(info.live); program(); texture(); trails = createTrails(ground, L); herd = createHerd({ gl, land: ground, max: innerWidth < 760 ? 5 : 8 }); ready = true; resize();
      if (reduced) { M.crater = 1; for (const [steps, after] of [[135, 281], [185, 96], [96, 0]]) { const h = herd.rise(...home, herd.aim(...home, way({ leg: 0, i: 0, x: home[0], z: home[1] })), { form: 1 }); h.leg = 0; settleIn(h, steps, after); } } // three of them, one after the other, out of the crater
    },
  };
  new ResizeObserver(resize).observe(canvas);
  return api;
}
