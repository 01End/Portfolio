// ------------------------------------------------------------------
// The opening. A robot falls out of the night sky into a desert, the sand rings
// like water, and it gets up and learns to walk. A click drops another. Scroll, and
// one of them stops and turns to you: the camera goes in through its eye, and the
// network is inside.
// The land is data: how wrong the digit network on this page is, on a flat slice
// through its weights (scripts/loss_surface.py). This file lights the sand and
// flies the camera; robots.js runs the robots.
// ------------------------------------------------------------------
import { FAR, program as link } from './dust.js';
import { createRobots } from './robots.js';
import { SHADE } from './robot-figure.js';
import { createTrails } from './trails.js';
import { GRADE } from './grade.js';

const LN = 8, RN = 3; // glows on the sand (the robots' eyes), rings running through it
const L = 40, K = 9; // how wide and how tall the land is drawn
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const FS = `#version 300 es
precision highp float;
uniform sampler2D H; uniform vec2 R; uniform vec3 eye, at; uniform float fov, t, K, L, expo; uniform vec3 sun; uniform float moon;
uniform vec4 ball[${LN}]; // where each glow is, and how bright
uniform vec4 ring[${RN}]; uniform int rings; // centre, radius, height of a wave in the sand
uniform vec4 pit[${RN}]; uniform int pits; // where something hit it: centre, radius, height of the wall it threw up
uniform vec4 lamp, tail;
${SHADE} // something on fire falling, or the flash where it landed: where, how bright; and where its trail ends
out vec4 o;
${GRADE}
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.03+7.)*.28+noise(p*4.1+3.)*.17; }
vec4 land(vec2 p){ return texture(H,p/L+.5); }
float wave(vec2 p){ float h=0.; for(int i=0;i<rings;i++){ float d=length(p-ring[i].xy)-ring[i].z; h+=ring[i].w*exp(-d*d*3.2)*cos(d*3.1); }
  for(int i=0;i<pits;i++){ vec2 q=p-pit[i].xy; float r=length(q); if(r>pit[i].z*2.4) continue; float d=(r-pit[i].z)/(r<pit[i].z?.30:.52); h+=pit[i].w*exp(-d*d)*(1.+.30*sin(q.x*5.1+pit[i].x)*sin(q.y*4.7+pit[i].y)); } return h; }
float hgt(vec2 p){ float h=land(p).r*K; return rings+pits>0?h+wave(p):h; }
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
    vec4 l=land(p.xz); vec2 g=l.gb*K/L; if(rings+pits>0){ float w0=wave(p.xz); g+=vec2(wave(p.xz+vec2(.05,0))-w0,wave(p.xz+vec2(0,.05))-w0)/.05; }
    // wind ripples: across the wind, softer on steep ground, gone in the distance
    vec2 w=p.xz; vec2 wd=normalize(vec2(.86,.5)); float q=dot(w,wd)*7.5+2.3*fbm(w*.55)+.8*noise(w*2.1); float ph=q*6.2832; float fade=exp(-s*.16)*smoothstep(1.5,.35,length(g));
    float rip=cos(ph)*.62+cos(ph*2.+.6)*.2; vec2 gr=wd*rip*.34*fade*(.45+.55*noise(w*.8+3.));
    vec2 e=vec2(.004*s,0); float n0=noise(w*38.); gr+=vec2(noise((w+e.xy)*38.)-n0,noise((w+e.yx)*38.)-n0)*.16*exp(-s*.35);
    vec3 n=normalize(vec3(-g.x-gr.x,1.,-g.y-gr.y));
    float sh=moon>.01?shade(p+vec3(0,.012,0),sun,60.)*moon:0.; if(sh>.004) sh*=veil(p,sun,-.02);
    float near0=1.; for(int i=0;i<crowd;i++){ vec3 q=p-who[i].xyz; near0*=1.-who[i].w*.62*exp(-dot(q.xz,q.xz)*2.2)*exp(-max(-q.y-.9,0.)*1.5); } /* darker where a body keeps the sky out */ float dif=max(dot(n,sun),0.); float gl=pow(max(dot(reflect(d,n),sun),0.),7.);
    vec3 alb=vec3(.80,.79,.77)*(.92+.16*noise(w*90.));
    col=alb*(vec3(1.,.98,.95)*dif*sh*2.1+vec3(.040,.047,.062)*(.3+.7*n.y)*.20*near0)+vec3(1.,.97,.93)*gl*sh*.10;
    col+=step(.9965,hash(floor(w*230.)))*sh*dif*exp(-s*.45)*.9; // grains that catch the light
    // the fire coming down, then the flash it leaves: a second light with shadows of its own
    if(lamp.w>.004){ vec3 lv=lamp.xyz-p; float ld=length(lv); lv/=ld; float ls=shade(p+vec3(0,.012,0),lv,ld); col+=alb*mix(vec3(1.,.50,.24),vec3(1.,.86,.72),exp(-ld*.16))*max(dot(n,lv),0.)*ls*lamp.w*26./(ld*ld+6.); }
    // the eyes of every robot light the sand in front of it
    for(int k=0;k<${LN};k++){ if(ball[k].w<=0.) continue; vec3 bv=ball[k].xyz-p; float bd=dot(bv,bv); if(bd>30.) continue; col+=ball[k].w*vec3(1.,.13,.055)*max(dot(n,normalize(bv+vec3(0,.25,0))),0.)*.15/(bd+.6)*smoothstep(30.,8.,bd); }
    float fg=1.-exp(-pow(s*.036,2.2)); col=mix(col,sky(normalize(vec3(d.x,.012,d.z))),fg);
  }
  // sand lifted off the crest by the wind
  float end=hit?s:30.; for(int i=0;i<14;i++){ float m=mix(1.2,min(end,17.),(float(i)+hash(gl_FragCoord.xy+t))/14.); vec3 q=eye+d*m; vec4 l=land(q.xz); float c=q.y-l.r*K; float k=exp(-abs(c)*5.5)*smoothstep(.25,1.,l.a); if(k>.01){ float st=noise(vec2(dot(q.xz,vec2(-.5,.86))*7.,dot(q.xz,vec2(.86,.5))*1.1-t*1.3)+q.y*2.); haze+=k*st*st; } }
  col+=vec3(.95,.93,.9)*haze*.016;
  // the fire and its trail
  if(tail.w>0.){ vec3 A=lamp.xyz-eye,T=tail.xyz-eye; float az=dot(A,f),tz=dot(T,f); if(az>.3&&tz>.3){ vec2 a2=vec2(dot(A,r),dot(A,u))/az*fov,b2=vec2(dot(T,r),dot(T,u))/tz*fov; vec2 ba=b2-a2,pa=uv-a2; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-5),0.,1.),q=length(pa-ba*h);
    if(!(hit&&s<mix(length(A),length(T),h)-.3)){ float k=pow(1.-h,1.7), fl=noise(vec2(h*9.-t*14.,dot(pa,vec2(-ba.y,ba.x))/max(length(ba),1e-4)*34.)), wd=tail.w*fov/az*(.16+.30*h)*(.55+.75*fl); col+=tail.w*(mix(vec3(1.,.22,.07),vec3(1.,.9,.8),k*k)*(exp(-q*q*mix(9000.,90000.,h))*1.6+.0016/(q*q+.0014)*.55)*k+vec3(1.,.27,.07)*exp(-q*q/max(wd*wd,1e-5))*pow(1.-h,2.4)*(.25+1.1*fl)*smoothstep(0.,.03,h+.02)); } } }
  col*=expo; col=min(col*(1.+col*.16)/(1.+col),1.); col=mix(col,col*col*(3.-2.*col)*1.25,.55); col=pow(col,vec3(1./2.2)); vec2 v=gl_FragCoord.xy/R-.5; col*=1.-dot(v,v)*.45; col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)/190.;
  o=vec4(grade(min(col,1.)),1.);
  gl_FragDepth=hit?clamp(s*dot(d,f)/${FAR}.,0.,1.):1.;
}`;
// the pupil: eight blades that open onto what is behind them
const PUPIL = `#version 300 es
precision highp float; uniform vec2 R,mid; uniform float px,open,k; out vec4 o; // px: how big the eye is on the screen; open: the hole, in eyes; k: how far in
void main(){ vec2 q=(gl_FragCoord.xy-mid)/px; float r=length(q), a=atan(q.y,q.x)+k*1.9, s=6.2832/8., e=mod(a,s)-.5*s, round0=mix(.94,1.,smoothstep(.2,.9,k)); float d=r*mix(cos(e)/cos(.5*s),1.,round0*.55)-open, w=1.5/px;
  float keep=smoothstep(-w,w,d), rim=exp(-max(d,0.)/(.05+.10*k))*keep; float fold=abs(fract((a+r*1.4)/s)-.5)*2.;
  o=vec4((vec3(1.,.33,.10)*rim*(.55+.45*fold)+vec3(1.,.6,.45)*exp(-abs(d)/(.012+.02*k))*keep*.7)*smoothstep(0.,.08,k)*(1.-smoothstep(.75,1.,k)),keep); }`;
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0,1); }`;

// cubic B-spline weights and their slopes
const B = (f) => [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
const D = (f) => [-((1 - f) ** 2) / 2, (3 * f * f - 4 * f) / 2, (-3 * f * f + 2 * f + 1) / 2, (f * f) / 2];

// on a phone the name is part of the picture: painted after the sand and before the robots, so they walk in front of it
const NAME = `#version 300 es
precision highp float; uniform sampler2D T; uniform vec2 R,at; uniform vec3 fire; uniform float k; out vec4 o; // at: where it starts and how high it is, in pixels from the top; fire: what is falling past it
void main(){ vec2 q=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y); float h=(q.y-at.x)/at.y; if(h<0.||h>1.) discard; float a=texture(T,vec2(q.x/R.x,h)).r; if(a<.004) discard;
  vec2 d=(q-fire.xy)/R.y; vec3 c=vec3(.918,.953,1.)*mix(1.,.90,h); c=mix(c,vec3(1.,.62,.34),fire.z*exp(-dot(d,d)*60.)); o=vec4(c,a*k); }`;

export function createDune({ canvas, reduced, words, title, onRobot, onLost }) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  let raw = null, n = 0, info = null, P = null, pupil = null, bots = null, trails = null;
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
    for (const k of ['R', 'eye', 'at', 'fov', 't', 'K', 'L', 'expo', 'sun', 'moon', 'ball', 'ring', 'rings', 'pit', 'pits', 'lamp', 'tail', 'veils', 'who', 'sa', 'sb', 'crowd']) U[k] = gl.getUniformLocation(P, k);
    gl.uniform1f(U.K, K); gl.uniform1f(U.L, L); pupil = link(gl, VS, PUPIL);
  }

  // ---------------- falls, craters and waves ----------------
  const spot = ([u, v]) => [(u - 0.5) * L, (v - 0.5) * L];
  const falls = [], waves = [], holes = [], ballU = new Float32Array(LN * 4), ringU = new Float32Array(RN * 4), pitU = new Float32Array(RN * 4);
  const TALL = innerHeight > innerWidth, SEAT = [-0.7, 4.9]; // what the camera is set up around
  const CRASH = TALL ? [-6.7, 4.4] : [1.8, 3.9], EASY = TALL ? 1.8 : 2; // where the first one lands, and the most level way from there: a good place to learn to walk
  let home = [0, 0], flash = null, hero = null, near = 0; // home: where the first one lands; hero: the one you go into, and how far it has turned to you
  function fall(x, z, t, first = false) {
    const c = view(t, 0), y = ground(x, z), k = first ? [-1.5, 13, 9] : [5 + Math.random() * 4, 11, 6]; // it comes from the sky ahead, across the view
    const f = [c.look[0] - c.eye[0], c.look[2] - c.eye[2]], m = Math.hypot(...f), F = [f[0] / m, f[1] / m];
    falls.push({ bot: null, to: [x, y, z], from: [x + F[0] * k[2] - F[1] * k[0], y + k[1], z + F[1] * k[2] + F[0] * k[0]], t0: t, dur: first ? 1.35 : 0.95, first, dir: first ? EASY : bots.aim(x, z, way({ leg: 0, i: 0, x, z }), c.eye) });
  }
  // a free place near the one that was asked for: nobody lands on somebody else
  function clear(x, z) {
    const taken = [...bots.list.filter((r) => r && !r.sky && !r.out).map((r) => [r.x, r.z]), ...falls.map((f) => [f.to[0], f.to[2]])], free = (X, Z) => Math.max(Math.abs(X), Math.abs(Z)) < L * 0.47 && taken.every(([a, b]) => Math.hypot(a - X, b - Z) > 1.8);
    for (let k = 0; k < 40; k++) { const d = 0.55 * Math.sqrt(k), X = x + d * Math.cos(k * 2.4), Z = z + d * Math.sin(k * 2.4); if (free(X, Z)) return [X, Z]; } return [x, z];
  }
  function land1(s, t) {
    s.bot ||= bots.drop();
    const [x, , z] = s.to; M.jolt = s.first ? 1 : 0.6; flash = { at: [x, s.to[1] + 2.4, z], t0: t, k: s.first ? 1.5 : 1 };
    waves.push({ x, z, t0: t, k: s.first ? 1 : 0.7 }); if (waves.length > RN) waves.shift(); holes.push({ x, z, t0: t, k: s.first ? 1.1 : 1 }); if (holes.length > RN) holes.shift();
    bots.burst(x, z, t, s.first ? 1 : 0.6);
    bots.land(s.bot, x, z, s.dir); onRobot?.('land', bots.stats, bots.count);
  }
  // the way round when they are left alone: a loop through the part of the desert you can see
  let loop = null, loopKey = '';
  function path() {
    const key = `${W}x${H}`; if (loop && key === loopKey) return loop;
    loopKey = key; fields.clear(); const seen = [], free = [], low = said[3], was = follow; follow = CRASH; // (on a phone also what the camera sees when it turns)
    for (let j = 0; j < 36; j++) for (let i = 0; i < 48; i++) { const p = touch((low ? -0.5 + (2 * (i + 0.5)) / 48 : (i + 0.5) / 48) * W, (low ? said[2] + ((low + 0.05 - said[2]) * (j + 0.5)) / 36 : 0.42 + (0.58 * (j + 0.5)) / 36) * H, 0); if (p) { seen.push(p); if (room(...p) < 0.05) free.push(p); } }
    follow = was; trails.show(seen, room); const m = free.reduce((a, p) => [a[0] + p[0] / free.length, a[1] + p[1] / free.length], [0, 0]); loop = [];
    for (let k = 0; k < 6 && free.length; k++) { // round the edge of what is free, a little inside it
      const a = (k / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), far = free.reduce((b, p) => (p[0] * c + p[1] * s > b[0] * c + b[1] * s ? p : b)), q = [mix(m[0], far[0], 0.7), mix(m[1], far[1], 0.7)], d = (p) => Math.hypot(p[0] - q[0], p[1] - q[1]);
      const g = free.reduce((b, p) => (d(p) < d(b) ? p : b)); if (!loop.includes(g)) loop.push(g);
    }
    if (!loop.length) loop = [home];
    return loop;
  }
  // where they may walk: in the picture, whole, and not behind the words. 0 is fine, more is worse
  let stage = null, stageKey = '';
  function room(x, z) {
    const k0 = `${W}x${H}`; if (k0 !== stageKey) { const was = follow; follow = CRASH; const c = view(0, 0); follow = was; stage = { ...axes(c), eye: c.eye, fov: c.fov, wide: W > H && !said[3], words: said }; stageKey = k0; }
    const { f, r, u, eye, fov, wide, words: [wx, wy, hi] } = stage, y = ground(x, z), at = (h) => { const d = [x - eye[0], y + h - eye[1], z - eye[2]], q = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], w = Math.max(q, 1); return [0.5 + ((d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * fov * H) / (2 * w * W), 0.5 - ((d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) * fov) / (2 * w), q]; };
    const foot = at(0), head = at(3.1), near = Math.max(0, (wide ? 7.2 : hi ? 5.6 : 7.4) - foot[2]), out = (v, a, b) => Math.max(0, a - v, v - b);
    const hid = Math.max(0, Math.min(wx + 0.06 - head[0], wy + 0.015 - head[1])); // how far its head is into the words
    return 1.6 * near + (foot[2] < 1 ? 20 : 44 * (hid + (wide ? out(foot[0], 0.36, 0.94) + out(foot[1], 0, 0.97) + out(head[1], 0.24, 1) : hi ? 0.4 * out(foot[0], -0.7, 1.15) + 0.05 * Math.max(0, foot[2] - 10) + out(foot[1], 0, stage.words[3] + 0.06) + out(head[1], hi - 0.12, 1) : out(foot[0], 0.16, 0.84) + out(foot[1], 0, 0.88))));
  }
  const lure = { at: null, until: 0, asked: 0, field: null }, fields = new Map(); // the pointer, when it is on the sand
  // where a robot is going, as a function: how far is any point from there, over ground it can walk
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
    ballU.fill(0); bots.list.forEach((h, i) => { if (h && !h.sky && i < LN) { const [a, b, c] = bots.lampAt(h); ballU.set([a, b, c, h.power * h.awake * (0.6 + M.pulse * 0.2)], i * 4); } }); // their eyes, thrown on the sand ahead
    let r = 0; for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i], a = t - w.t0; if (a > 2.6) { waves.splice(i, 1); continue; } ringU.set([w.x, w.z, 0.2 + 7.5 * a * (1 - 0.13 * a), 0.42 * w.k * Math.exp(-a * 1.5) * smooth(0, 0.12, a)], r++ * 4); }
    let p1 = 0; for (let i = holes.length - 1; i >= 0; i--) { const h = holes[i], a = t - h.t0; if (a > 6.5) { holes.splice(i, 1); continue; } pitU.set([h.x, h.z, 1.12 * h.k * (0.55 + 0.45 * smooth(0, 0.16, a)), 0.30 * h.k * smooth(0, 0.13, a) * (1 - smooth(2.4, 6.4, a))], p1++ * 4); } // the wall stands, then the sand runs back
    let lamp = [0, 0, 0, 0], tail = [0, 0, 0, 0]; const s = falls[0];
    if (s) { s.bot ||= bots.drop(); /* only the one that is falling exists; the others wait their turn */ const u = clamp((t - s.t0) / s.dur, 0, 1), k = u ** 1.25, p = s.from.map((v, i) => mix(v, s.to[i], k)), b = s.from.map((v, i) => mix(v, s.to[i], Math.max(0, k - 0.34))); s.at = p; s.u = u; lamp = [p[0], p[1] + 0.1, p[2], smooth(0, 0.25, u) * (0.55 + 0.45 * u)]; tail = [...b, smooth(0, 0.12, u)]; }
    else if (flash) { const a = t - flash.t0, w = flash.k * 2.0 * Math.exp(-a * 4.6); if (w < 0.01) flash = null; else lamp = [...flash.at, w]; }
    return { rings: r, pits: p1, lamp, tail };
  }
  let live = { rings: 0, pits: 0, lamp: [0, 0, 0, 0], tail: [0, 0, 0, 0] };

  // ---------------- the camera ----------------
  const M = { rise: 1, open: 1, pulse: 0, x: 0, y: 0, jolt: 0, name: 1, out: 1 }; // moon up, eyes open, the name there, and not yet scrolled away
  let W = 0, H = 0, scale = 1, ready = false, key = '', said = [0, 0]; // said: where the words end; on a phone two more: the band that is left for the robots, under the name and over the rest
  let follow = CRASH.slice(), star = null; // a narrow picture is soon left, so on a phone the camera turns after one of them
  const POSTER = { back: [-12.9, 2.6], up: 3.7, side: 0.04, tall: 1 }; // the phone's camera: where it stands, how far right of the middle a robot is, and how much of the band it fills
  const DEEP = 0.8; // from here on the pupil opens
  function view(t, dive) { // on a phone it stands higher and further back: a narrow picture needs more ground to walk on
    const k = smooth(0.5, 1.5, W / H), e = SEAT, ey = ground(...e);
    const go = smooth(0, 0.9, dive), sway = 1 - smooth(0, 0.4, dive);
    const ex = e[0] + mix(-14, -9.4, k), ez = e[1] + mix(3.75, 4.6, k), j = M.jolt * Math.sin(t * 47) * 0.075, i = M.jolt * Math.sin(t * 38 + 1) * 0.05;
    const eye = [ex + (Math.sin(t * 0.11) * 0.12 + M.x * 0.7) * sway, 0, ez + (Math.cos(t * 0.09) * 0.12 + M.x * 0.7) * sway];
    eye[1] = mix(ey + 6.8, ground(ex, ez) + 2.5, k) - M.y * 0.5 * sway + j;
    const look = [e[0] + mix(-0.65, -2.4, k) + i, ey + mix(2.88, 1.5, k) + j * 1.6, e[1] + mix(-2.4, -1.6, k) + i];
    const [, , hi, lo] = said; let lens = mix(1.2, 1.5, k);
    if (lo) { // on a phone the picture is a poster: the first robot stands exactly between the name and the words under it
      const p = POSTER; eye[0] += e[0] + p.back[0] - ex; eye[2] += e[1] + p.back[1] - ez; eye[1] += p.up - 6.8;
      const at = [follow[0], ground(...follow) + 1.5, follow[1]], d = Math.hypot(...sub(at, eye)), r = nm([-(at[2] - eye[2]), 0, at[0] - eye[0]]);
      lens = ((lo - hi) * 2 * p.tall * d) / 3.1; look[0] = at[0] + i - (r[0] * p.side * d) / lens; look[2] = at[2] + i - (r[2] * p.side * d) / lens; look[1] = at[1] + j * 1.6 - ((1 - hi - lo) * d) / lens;
    }
    else look[1] += (1 - k) * 17 * clamp(said[1] - 0.475, 0, 0.11); // the words reach further down on a short phone: so does the ground
    if (hero && go > 0) { // past the name on its chest and up to the eye: the distance shrinks by the same share all the way
      const { at, face, chest } = bots.figure.eye(hero), d0 = Math.hypot(...sub(eye, at)), d = d0 * (0.043 / d0) ** go, a = nm(sub(eye, at)), b = nm([face[0], face[1] * 0.9, face[2]]), n1 = smooth(0.04, 0.5, go), dir = nm(a.map((v, i) => mix(v, b[i], n1)));
      const c1 = smooth(0, 0.24, go), c2 = smooth(0.24, 0.52, go); for (let i = 0; i < 3; i++) { look[i] = mix(mix(look[i], mix(chest[i], at[i], 0.42), c1), at[i], c2); eye[i] = at[i] + dir[i] * d; }
    }
    eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 0.3);
    return { eye, look, fov: mix(lens, 4.1, smooth(0.6, 0.94, dive)), sun: [mix(0.85, 0.75, k) + M.x * 0.22, 0.015 + mix(0.145, 0.155, k) * M.rise, mix(-0.4, -0.55, k) + M.x * 0.22] };
  }
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return; const was = said.join(); said = words?.() || said; if (was !== said.join()) stageKey = loopKey = '';
    const dpr = Math.min(devicePixelRatio || 1, said[3] ? 2 : 1.5) * scale; // letters need more pixels than sand
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height); key = ''; letters();
  }
  // the name in the browser's own spacing: every letter goes where the page would have put it
  let sign = null;
  function letters() {
    const box = ready && said[3] && canvas.width / W > Math.min(devicePixelRatio || 1, 2) * 0.55 && title?.(); // too coarse for letters: the page shows its own
    if (!box) { sign = null; canvas.classList.remove('signed'); return; }
    if (!sign) { sign = { ...link(gl, VS, NAME), tex: gl.createTexture() }; }
    const s = canvas.width / W, c = document.createElement('canvas'), g = c.getContext('2d'), y0 = Math.floor(box.y * s) - 4, h = Math.ceil(box.h * s) + 8; c.width = canvas.width; c.height = h;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, h); g.fillStyle = '#fff'; g.font = `${box.weight} ${box.size * s}px ${box.family}`; g.textBaseline = 'alphabetic';
    for (const l of box.letters) { const m = g.measureText(l.c), up = m.fontBoundingBoxAscent, all = up + m.fontBoundingBoxDescent; g.setTransform(l.w * s / Math.max(1, m.width + box.gap * s), 0, 0, 1, l.x * s, (box.y + l.y) * s - y0 + (l.h * s * up) / all); g.fillText(l.c, 0, 0); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sign.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    sign.y = y0; sign.h = h; canvas.classList.add('signed');
  }
  function write(c) { // over the sand, under the robots
    const k = M.name * M.out; if (!sign || k < 0.004) return;
    const { f, r, u } = axes(c), d = sub(live.lamp.slice(0, 3), c.eye), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], h = (canvas.height / 2) * c.fov / Math.max(0.3, z);
    gl.useProgram(sign.p); gl.bindVertexArray(sandV); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sign.tex); gl.uniform1i(sign.U.T, 0); gl.uniform2f(sign.U.R, canvas.width, canvas.height); gl.uniform2f(sign.U.at, sign.y, sign.h); gl.uniform1f(sign.U.k, k);
    gl.uniform3f(sign.U.fire, canvas.width / 2 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * h, canvas.height / 2 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) * h, z > 0.3 ? Math.min(1, live.lamp[3]) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.bindTexture(gl.TEXTURE_2D, sandT);
  }
  const sub = (a, b) => a.map((v, i) => v - b[i]), nm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const axes = (c) => { const f = nm(sub(c.look, c.eye)), r = nm(cross(f, [0, 1, 0])); return { f, r, u: cross(r, f) }; };
  function draw(t, dive = 0) {
    if (!ready || !W) return;
    const c = view(t, dive), m = Math.hypot(...c.sun), T = t % 1000, full = dive > 0.74 && hero; // full: its face fills the picture
    live = lights(t); const sunN = c.sun.map((v) => v / m), size = [canvas.width, canvas.height];
    for (const s of falls) if (s.at) bots.flying(s.bot, s.at, s, t); bots.shadows(sunN); gl.viewport(0, 0, ...size);
    if (full) { gl.depthMask(true); gl.clearColor(0.03, 0.03, 0.034, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    gl.useProgram(P); gl.bindVertexArray(sandV); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sandT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
    gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform3f(U.eye, ...c.eye); gl.uniform3f(U.at, ...c.look); gl.uniform1f(U.fov, c.fov);
    gl.uniform3f(U.sun, ...c.sun.map((v) => v / m)); gl.uniform1f(U.moon, M.rise); gl.uniform1f(U.t, T); gl.uniform1f(U.expo, M.open);
    gl.uniform4fv(U.ball, ballU); gl.uniform4fv(U.ring, ringU); gl.uniform1i(U.rings, live.rings); gl.uniform4fv(U.pit, pitU); gl.uniform1i(U.pits, live.pits); gl.uniform4f(U.lamp, ...live.lamp); gl.uniform4f(U.tail, ...live.tail); bots.figure.lend(U, 1);
    if (!full) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.depthFunc(gl.LEQUAL); if (!full) write(c);
    // what shines on them: for one still falling, the fire in front of it; and for the one you are going to, you
    const glow = new Float32Array(16), lamp = live.lamp.slice(); if (hero && dive > 0) { const e = bots.figure.eye(hero), s = [-e.face[2], 0, e.face[0]]; glow.set([...e.chest.map((v, i) => v + e.face[i] * 1.5 + s[i] * 1.3 + (i === 1 ? 0.9 : 0)), -1.1 * smooth(0.05, 0.35, dive) * M.open]); }
    if (falls[0]?.at) { const s = falls[0], d = nm(sub(s.to, s.from)), e = nm(sub(c.eye, s.at)); for (let i = 0; i < 3; i++) lamp[i] = s.at[i] + d[i] * 0.9 + e[i] * 1.1; }
    bots.draw({ eye: c.eye, ...axes(c), fov: c.fov, aspect: canvas.width / canvas.height, px: canvas.height / 2, bright: M.open * (1 - smooth(0.5, 0.68, dive)) }, t, { sun: sunN, moon: M.rise, expo: M.open, glow, lamp, eyes: ballU, size, near: dive > 0 ? 0.004 : 0.15, pulse: M.pulse });
    if (dive > DEEP && hero) { // its pupil opens, and the network is behind it
      const { at, size: big } = bots.figure.eye(hero), { f, r, u } = axes(c), d = sub(at, c.eye), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], h = (canvas.height / 2) * c.fov / z, k = smooth(DEEP, 1, dive), px = big * h, all = (Math.hypot(...size) / 2 / px) * 1.25;
      gl.useProgram(pupil.p); gl.bindVertexArray(sandV); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA);
      gl.uniform2f(pupil.U.mid, size[0] / 2 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * h, size[1] / 2 + (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) * h); gl.uniform1f(pupil.U.px, px); gl.uniform1f(pupil.U.k, k); gl.uniform1f(pupil.U.open, 0.02 + all * k ** 2.2);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.disable(gl.BLEND);
    }
  }
  // who you go into when you scroll: one that is up, near, whole in the picture and facing you, if there is one
  function meet(dive, t, dt) {
    if (dive < 0.004) { if (hero) bots.free(hero); hero = null; near = 0; return; }
    const e = view(t, 0).eye;
    if (!hero) {
      let on = bots.list.filter((r) => r && !r.sky && !r.out); if (!on.length && falls.length) { land1(falls.shift(), t); on = bots.list.filter((r) => r && !r.sky && !r.out); }
      const cost = (r) => ({ walk: 0, rise: 1.5, land: 2, down: 2.5 })[r.mode] + Math.min(8, room(r.x, r.z)) * 0.6 + 0.06 * Math.hypot(r.x - e[0], r.z - e[2]) + 0.5 * (1 - Math.cos(Math.atan2(e[2] - r.z, e[0] - r.x) - r.dir));
      hero = bots.hold(on.length ? on.reduce((a, b) => (cost(a) <= cost(b) ? a : b)) : bots.rise(...home, 0, { mode: 'walk' }), e); near = 0;
    }
    near = Math.max(near + dt / 1.6, dive / 0.5); bots.pose(hero, smooth(0, 1, near), t);
  }
  // whom the camera turns after on a phone: the same one for as long as it is about, slowly, like someone holding it
  function turn(dt) {
    const on = bots.list.filter((r) => r && !r.sky && !r.out && room(r.x, r.z) < 9); if (star && !on.includes(star)) star = null;
    if (!star && on.length) star = on.reduce((a, b) => (Math.hypot(a.x - follow[0], a.z - follow[1]) <= Math.hypot(b.x - follow[0], b.z - follow[1]) ? a : b));
    const to = hero || star || { x: CRASH[0], z: CRASH[1] }, e = 1 - Math.exp(-dt * 0.9); follow = [follow[0] + (to.x - follow[0]) * e, follow[1] + (to.z - follow[1]) * e];
  }
  // one animation frame; the picture gets a little coarser on machines that cannot keep up
  let slow = 16, frames = 0, spent = 0, seen = 0;
  function frame(t, dt, dive, ptr) {
    if (!ready) return;
    if (reduced) { const k = [W, H, dive, scale, bots.count, M.out].join(); if (k === key) return; key = k; meet(dive, still, 0); draw(still, dive); return; }
    const real = clamp(t - seen, 0, 0.12); seen = clockT = t;
    if (falls.length && t - falls[0].t0 >= falls[0].dur) { land1(falls.shift(), t); if (falls[0]) falls[0].t0 = Math.max(falls[0].t0, t); }
    if (dive < 0.7) { const c = view(t, 0); const at = lure.at && t < lure.until ? [lure.at[0], ground(...lure.at) + 0.6, lure.at[1]] : null; for (const r of bots.list) if (r) r.cam = c.eye, r.see = at || (Math.hypot(r.x - c.eye[0], r.z - c.eye[2]) < 7.5 ? c.eye : null); bots.step(real, t, way); } // they look at your pointer, or at you as they pass
    meet(dive, t, real); if (said[3] && dive < 0.3) turn(real);
    const ease = 1 - Math.exp(-dt * 3.2); M.x += (ptr.x - M.x) * ease; M.y += (ptr.y - M.y) * ease; M.pulse *= Math.exp(-dt * 2.4); M.jolt *= Math.exp(-dt * 5);
    spent += dt; if (++frames > 6) slow += (dt * 1000 - slow) * 0.08; // dt is never more than 50 ms, so one hiccup does not count for much
    if (spent > 1.3 && frames > 16 && slow > 24) { if (scale > 0.45) { scale *= 0.78; resize(); } else bots.fewer(); frames = spent = 0; slow = 16; }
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
  // a click drops a robot; the others walk to where the pointer is
  function call(px, py, t) {
    const p = ready && falls.length < 3 && touch(px, py, reduced ? still : t); if (!p) return false;
    if (reduced) { const h = bots.rise(...p, 0.4, { mode: 'walk' }); settleIn(40); onRobot?.('land', bots.stats, bots.count); return true; }
    fall(...clear(...p), t); lure.until = 0; return true;
  }
  function beckon(px, py, t) {
    if (!ready || t - lure.asked < 0.25) return; lure.asked = t;
    const p = touch(px, py, t); if (!p) return; lure.until = t + 5;
    if (!lure.at || Math.hypot(p[0] - lure.at[0], p[1] - lure.at[1]) > 0.6) { lure.at = p; lure.field = trails.field(p); }
  }
  // run them a little way up to that moment
  function settleIn(steps) { for (let i = 0; i < steps; i++) bots.step(1 / 60 + 1e-6, still - (steps - i) / 60, way); }

  // one bad frame is skipped; if they are all bad, or the graphics card gives up, the photograph takes over. The page goes on either way
  let bad = 0;
  function quit() { if (!ready) return; ready = false; onLost?.(); }
  function safely(...a) { try { frame(...a); bad = 0; } catch (e) { if (import.meta.env.DEV) console.error(e); if (++bad > 20) quit(); } }
  canvas.addEventListener('webglcontextlost', quit);

  const api = {
    M, POSTER, view, frame: safely, draw, call, beckon, resize, way, path, touch, ground, room, EASY, get stage() { return stage; }, OPENS: DEEP, get hero() { return hero; },
    get home() { return home; }, get ready() { return ready; }, get scale() { return scale; }, get bots() { return bots; },
    // the first robot, on its way down
    begin(t) { fall(...home, t, true); },
    async start() {
      const base = import.meta.env.BASE_URL, ok = (r) => { if (!r.ok) throw new Error(r.status); return r; };
      const [a, b] = await Promise.all([fetch(`${base}model/land.dat`).then(ok).then((r) => r.arrayBuffer()), fetch(`${base}model/land.json`).then(ok).then((r) => r.json())]);
      raw = new Uint16Array(a); info = b; n = b.n; home = CRASH; program(); texture(); trails = createTrails(ground, L); bots = await createRobots({ gl, land: ground, room, max: innerWidth < 760 ? 4 : 7, url: `${base}model/robot.dat`, logo: `${base}logo.svg`, live: !reduced, onFall: () => onRobot?.('fall', bots.stats, bots.count), onLesson: (s) => onRobot?.('lesson', s, bots?.count || 0) }); ready = true; resize();
      if (reduced) { // some of them, caught in mid-stride: where each is, and which way it goes
        const out = TALL ? [[-6.6, -0.6, 1.9], [-0.4, 0.4, 2.7]] : [[0.98, -1.26, 2.23], [-1.78, 2.29, 2.23], [-6.39, -0.9, -0.62]];
        const some = out.map(([x, z, dir]) => bots.rise(SEAT[0] + x, SEAT[1] + z, dir, { mode: 'walk' }));
        for (let i = 0; i < 74; i++) { some.forEach((r, k) => { r.dir = out[k][2]; r.power = 1; }); bots.step(1 / 60 + 1e-6, still - (74 - i) / 60, () => () => 0); }
      }
    },
  };
  new ResizeObserver(resize).observe(canvas);
  return api;
}
