// ------------------------------------------------------------------
// The opening. A desert at night whose shape is data: how wrong the digit
// network on this page is, on a flat slice through its weights that also
// passes two copies of it trained from other starts. Low ground is a
// network that reads well; the light rolls down it by gradient descent.
// scripts/loss_surface.py measures the land, this file walks and lights it.
// ------------------------------------------------------------------
const LN = 4, SN = 20; // lights on the sand, pieces in each trail
const L = 40, K = 9; // how wide and how tall the land is drawn
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const FS = `#version 300 es
precision highp float;
uniform sampler2D H; uniform vec2 R; uniform vec3 eye, at; uniform float fov, t, K, L, expo; uniform vec3 sun; uniform float iris;
// up to ${LN} lights: where each one is (w: how bright), the way it came in ${SN} pieces, and a circle around that
uniform vec4 ball[${LN}]; uniform vec4 trail[${LN * SN}]; uniform vec3 area[${LN}];
out vec4 o;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.03+7.)*.28+noise(p*4.1+3.)*.17; }
vec4 land(vec2 p){ return texture(H,p/L+.5); }
float hgt(vec2 p){ return land(p).r*K; }
float shade(vec3 p){ float s=1.,d=.12; for(int i=0;i<34;i++){ vec3 q=p+sun*d; float c=q.y-hgt(q.xz); s=min(s,14.*c/d); if(s<0.||q.y>K*1.05) break; d+=max(.09,c*.7); } return smoothstep(0.,1.,s); }
vec3 sky(vec3 d){
  float up=max(d.y,0.); vec3 c=mix(vec3(.030,.033,.040),vec3(.0016,.0019,.003),1.-exp(-up*5.5));
  c+=vec3(.20,.19,.18)*pow(max(dot(normalize(vec3(d.x,d.y*1.8,d.z)),normalize(vec3(sun.x,.02,sun.z))),0.),9.)*exp(-up*7.);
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
    vec4 l=land(p.xz); vec2 g=l.gb*K/L; float crest=l.a;
    // wind ripples: across the wind, softer on steep ground, gone in the distance
    vec2 w=p.xz; vec2 wd=normalize(vec2(.86,.5)); float q=dot(w,wd)*7.5+2.3*fbm(w*.55)+.8*noise(w*2.1); float ph=q*6.2832; float fade=exp(-s*.16)*smoothstep(1.5,.35,length(g));
    float rip=cos(ph)*.62+cos(ph*2.+.6)*.2; vec2 gr=wd*rip*.34*fade*(.45+.55*noise(w*.8+3.));
    vec2 e=vec2(.004*s,0); float n0=noise(w*38.); gr+=vec2(noise((w+e.xy)*38.)-n0,noise((w+e.yx)*38.)-n0)*.16*exp(-s*.35);
    vec3 n=normalize(vec3(-g.x-gr.x,1.,-g.y-gr.y));
    float sh=shade(p+vec3(0,.012,0)); float dif=max(dot(n,sun),0.); float gl=pow(max(dot(reflect(d,n),sun),0.),7.);
    vec3 alb=vec3(.80,.79,.77)*(.92+.16*noise(w*90.));
    col=alb*(vec3(1.,.98,.95)*dif*sh*2.1+vec3(.040,.047,.062)*(.3+.7*n.y)*.20)+vec3(1.,.97,.93)*gl*sh*.10;
    col+=step(.9965,hash(floor(w*230.)))*sh*dif*exp(-s*.45)*.9; // grains that catch the light
    // the lights walking downhill, and the way they came
    for(int k=0;k<${LN};k++){ if(ball[k].w<=0.) continue;
      vec3 bv=ball[k].xyz-p; float bd=dot(bv,bv); col+=ball[k].w*vec3(1.,.12,.06)*max(dot(n,normalize(bv+vec3(0,.25,0))),0.)*.11/(bd+.03);
      if(length(p.xz-area[k].xy)>area[k].z) continue;
      float tr=9.; for(int i=k*${SN};i<(k+1)*${SN};i++){ vec2 A=trail[i].xy,ba=trail[i].zw-A,pa=p.xz-A; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.); tr=min(tr,length(pa-ba*h)); }
      float tw=.010+.0011*s; col+=vec3(1.,.10,.05)*(smoothstep(tw,tw*.3,tr)*1.1+.018/(1.+tr*tr*900.))*min(ball[k].w,1.);
    }
    float fg=1.-exp(-pow(s*.036,2.2)); col=mix(col,sky(normalize(vec3(d.x,.012,d.z))),fg);
  }
  // sand lifted off the crest by the wind
  float end=hit?s:30.; for(int i=0;i<14;i++){ float m=mix(1.2,min(end,17.),(float(i)+hash(gl_FragCoord.xy+t))/14.); vec3 q=eye+d*m; vec4 l=land(q.xz); float c=q.y-l.r*K; float k=exp(-abs(c)*5.5)*smoothstep(.25,1.,l.a); if(k>.01){ float st=noise(vec2(dot(q.xz,vec2(-.5,.86))*7.,dot(q.xz,vec2(.86,.5))*1.1-t*1.3)+q.y*2.); haze+=k*st*st; } }
  col+=vec3(.95,.93,.9)*haze*.016;
  // the lights themselves
  float open=9.;
  for(int k=0;k<${LN};k++){ if(ball[k].w<=0.) continue;
    vec3 bv=ball[k].xyz-eye; float bz=dot(bv,f); if(bz<=0.) continue;
    float bs=length(uv-vec2(dot(bv,r),dot(bv,u))/bz*fov); if(k==0) open=bs; if(hit&&s<length(bv)-.12) continue;
    float near=clamp(3./bz,1.,9.);
    col+=ball[k].w*(vec3(1.,.9,.86)*smoothstep(.0075*near,.004*near,bs)*2.+vec3(1.,.16,.08)*(.00035*near/(bs*bs+.0004)+.012/(1.+bs*bs*90.)));
  }
  col*=expo; col=min(col*(1.+col*.16)/(1.+col),1.); col=mix(col,col*col*(3.-2.*col)*1.25,.55); col=pow(col,vec3(1./2.2)); vec2 v=gl_FragCoord.xy/R-.5; col*=1.-dot(v,v)*.45; col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)/190.;
  // at the bottom of the valley the light opens, and the network is behind it
  float a=1.; if(iris>0.){ float e=open/(iris*iris*3.4); a=smoothstep(.86,1.,e); col=col*mix(1.,.55,iris)+(vec3(1.,.86,.78)*exp(-abs(e-.97)*30.)*.55+vec3(.85,.13,.06)*exp(-max(e-.95,0.)*6.)*.42)*(1.-iris*iris); }
  o=vec4(min(col,1.)*a,a);
}`;
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0,1); }`;

// cubic B-spline weights and their slopes
const B = (f) => [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6];
const D = (f) => [-((1 - f) ** 2) / 2, (3 * f * f - 4 * f) / 2, (-3 * f * f + 2 * f + 1) / 2, (f * f) / 2];

export function createDune({ canvas, reduced, onLand }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  let raw = null, n = 0, info = null, P = null;
  const U = {};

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
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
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
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    for (const k of ['R', 'eye', 'at', 'fov', 't', 'K', 'L', 'expo', 'sun', 'iris', 'ball', 'trail', 'area']) U[k] = gl.getUniformLocation(P, k);
    gl.uniform1f(U.K, K); gl.uniform1f(U.L, L);
  }

  // ---------------- the lights ----------------
  // gradient descent with momentum, on the land itself, until it stops
  function descend(x, z) {
    const way = [[x, z]]; let vx = 0, vz = 0, still = 0;
    for (let i = 0; i < 700 && still < 12; i++) {
      const [, gx, gz] = land(x, z);
      vx = vx * 0.86 - gx * 0.018; vz = vz * 0.86 - gz * 0.018; x += vx; z += vz; way.push([x, z]);
      still = Math.hypot(vx, vz) < 0.002 ? still + 1 : 0;
      if (Math.max(Math.abs(x), Math.abs(z)) > L * 0.49) break;
    }
    const run = [0]; for (let i = 1; i < way.length; i++) run.push(run[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
    return { way, run };
  }
  const lights = Array.from({ length: LN }, () => null);
  const spot = ([u, v]) => [(u - 0.5) * L, (v - 0.5) * L];
  const START = [-0.7, 0.9];
  function light(k, x, z) { lights[k] = { ...descend(x, z), step: 0, on: 0, told: k === 0, out: false }; return lights[k]; }
  // which trained network's valley a light ended in, if any
  function valley(l) {
    const e = l.way.at(-1), near = (p) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 2.2;
    if (near(spot(info.live))) return { live: true, acc: info.acc[0] };
    const c = info.copies.findIndex((p) => near(spot(p)));
    return c < 0 ? null : { live: false, acc: info.acc[c + 1] };
  }
  const trailU = new Float32Array(LN * SN * 4), ballU = new Float32Array(LN * 4), areaU = new Float32Array(LN * 3);
  function setLight(k) {
    const l = lights[k]; if (!l) { ballU[k * 4 + 3] = 0; return; }
    const i = Math.min(l.way.length - 1.001, l.step), a = Math.floor(i), f = i - a, A = l.way[a], Z = l.way[a + 1] || A;
    const x = mix(A[0], Z[0], f), z = mix(A[1], Z[1], f), end = mix(l.run[a], l.run[a + 1] ?? l.run[a], f);
    ballU.set([x, ground(x, z) + 0.05, z, l.on * (k ? 0.8 : 1 + M.pulse * 0.35)], k * 4);
    let j = 1; const along = (d) => { while (j < l.run.length - 1 && l.run[j] < d) j++; const q = clamp((d - l.run[j - 1]) / (l.run[j] - l.run[j - 1] || 1), 0, 1); return [mix(l.way[j - 1][0], l.way[j][0], q), mix(l.way[j - 1][1], l.way[j][1], q)]; };
    let from = along(0), box = [1e9, 1e9, -1e9, -1e9];
    for (let s = 0; s < SN; s++) { const to = along(((s + 1) / SN) * end); trailU.set([...from, ...to], (k * SN + s) * 4); box = [Math.min(box[0], from[0], to[0]), Math.min(box[1], from[1], to[1]), Math.max(box[2], from[0], to[0]), Math.max(box[3], from[1], to[1])]; from = to; }
    areaU.set([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, Math.hypot(box[2] - box[0], box[3] - box[1]) / 2 + 0.7], k * 3);
  }

  // ---------------- the camera ----------------
  const M = { rise: 1, pulse: 0, x: 0, y: 0 };
  let W = 0, H = 0, scale = 1, ready = false, key = '';
  function view(t, dive) {
    const k = smooth(0.5, 1.5, W / H), e = lights[0]?.way.at(-1) || spot(info.live), ey = ground(...e);
    const go = smooth(0, 0.86, dive), turn = smooth(0, 0.6, dive), sway = 1 - go;
    const eye = [mix(-10, -11, k) + (Math.sin(t * 0.11) * 0.16 + M.x * 0.9) * sway, 0, mix(10, 8.6, k) + (Math.cos(t * 0.09) * 0.16 + M.x * 0.9) * sway];
    eye[1] = ground(mix(-10, -11, k), mix(10, 8.6, k)) + mix(3.6, 3.2, k) - M.y * 0.7 * sway;
    const look = [mix(-1.2, 1.5, k), 0, mix(1, -1.6, k)]; look[1] = ground(look[0], look[2]) + mix(3.3, 2.9, k);
    const to = [e[0] - 0.62, ey + 0.4, e[1] + 0.5];
    for (let i = 0; i < 3; i++) { eye[i] = mix(eye[i], to[i], go); look[i] = mix(look[i], [e[0], ey + 0.05, e[1]][i], turn); }
    eye[1] = Math.max(eye[1], ground(eye[0], eye[2]) + 0.3);
    return { eye, look, fov: mix(1.25, 1.35, k), sun: [mix(0.85, 0.75, k) + M.x * 0.35, 0.015 + mix(0.145, 0.155, k) * M.rise, mix(-0.4, -0.55, k) + M.x * 0.35] };
  }
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5) * scale;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height); key = '';
  }
  function draw(t, dive = 0) {
    if (!ready || !W) return;
    const c = view(t, dive), m = Math.hypot(...c.sun), iris = smooth(0.6, 1, dive);
    lights.forEach((_, k) => setLight(k));
    gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform3f(U.eye, ...c.eye); gl.uniform3f(U.at, ...c.look); gl.uniform1f(U.fov, c.fov);
    gl.uniform3f(U.sun, ...c.sun.map((v) => v / m)); gl.uniform1f(U.t, t % 1000); gl.uniform1f(U.expo, 0.02 + 0.98 * M.rise + smooth(0.4, 0.62, dive) * 0.25 - smooth(0.62, 0.95, dive) * 0.8); gl.uniform1f(U.iris, iris);
    gl.uniform4fv(U.ball, ballU); gl.uniform4fv(U.trail, trailU); gl.uniform3fv(U.area, areaU);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // one animation frame; the picture gets a little coarser on machines that cannot keep up
  let slow = 16, frames = 0, seen = 0;
  function frame(t, dt, dive, ptr) {
    if (!ready) return;
    const real = clamp(t - seen, 0, 0.4); seen = t; // the lights keep time even when frames are slow
    lights.forEach((l, k) => {
      if (!l) return;
      if (reduced) { l.on = l.out ? 0 : 1; l.step = l.way.length; }
      l.on = clamp(l.on + (l.out ? -real * 1.4 : real * 2.5), 0, 1); l.step += real * Math.max(42, l.way.length / 5);
      if (l.out && l.on <= 0) lights[k] = null;
      else if (!l.told && l.run.at(-1) - l.run[Math.min(l.run.length - 1, Math.floor(l.step))] < 0.12) { l.told = true; onLand?.(valley(l)); }
    });
    if (reduced) { const k = [W, H, dive, scale, lights.map((l) => (l ? l.way[0] : '')).join('|')].join(); if (k === key) return; key = k; draw(0, dive); return; }
    const ease = 1 - Math.exp(-dt * 3.2); M.x += (ptr.x - M.x) * ease; M.y += (ptr.y - M.y) * ease; M.pulse *= Math.exp(-dt * 2.4);
    if (++frames > 20 && dt < 0.05) { slow += (dt * 1000 - slow) * 0.06; if (frames > 70 && slow > 24 && scale > 0.45) { scale *= 0.78; frames = 0; slow = 16; resize(); } }
    draw(t, dive);
  }

  // ---------------- a light of your own ----------------
  // where a point on the screen meets the sand
  function touch(px, py, t) {
    const c = view(reduced ? 0 : t, 0), sub = (a, b) => a.map((v, i) => v - b[i]), nm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const f = nm(sub(c.look, c.eye)), r = nm(cross(f, [0, 1, 0])), u = cross(r, f), x = ((px - W / 2) / H) * 2, y = ((H / 2 - py) / H) * 2, d = nm(f.map((v, i) => v * c.fov + r[i] * x + u[i] * y));
    for (let s = 0.3; s < 42;) { const p = c.eye.map((v, i) => v + d[i] * s), over = p[1] - ground(p[0], p[2]); if (over < 0.02) return Math.max(Math.abs(p[0]), Math.abs(p[2])) < L * 0.47 ? [p[0], p[2]] : null; s += Math.max(0.03, over * 0.4); }
    return null;
  }
  let next = 1;
  function drop(px, py, t) {
    const p = ready && touch(px, py, t); if (!p) return false;
    light(next, ...p); next = (next % (LN - 1)) + 1;
    if (lights[next]) lights[next].out = true; // the oldest one makes room
    return true;
  }

  const api = {
    M, frame, draw, drop, resize, OPENS: 0.6,
    get ready() { return ready; }, get scale() { return scale; },
    begin() { light(0, ...START); },
    async start() {
      const base = import.meta.env.BASE_URL, ok = (r) => { if (!r.ok) throw new Error(r.status); return r; };
      const [a, b] = await Promise.all([fetch(`${base}model/land.dat`).then(ok).then((r) => r.arrayBuffer()), fetch(`${base}model/land.json`).then(ok).then((r) => r.json())]);
      raw = new Uint16Array(a); info = b; n = b.n; program(); texture(); ready = true; resize();
      if (reduced) api.begin();
    },
  };
  new ResizeObserver(resize).observe(canvas);
  return api;
}
