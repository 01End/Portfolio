// ------------------------------------------------------------------
// Horses made of light, for the opening. Each one is the lab's horse: the same
// physics and the same self-taught brain, running over the real dunes. Here it
// is drawn as a few thousand points on the GPU, with embers that leave the body
// and stay behind where it was, sparks from the hooves and prints that cool in
// the sand. dune.js owns the picture and calls this one after it.
// ------------------------------------------------------------------
import { createHorse, stepHorse, mulberry, BODY, LEG } from './lab/horse-sim.js';
import { PARTS } from './lab/horse-figure.js';
import { toll } from './trails.js';
import champion from '../data/horse.json';

export const FAR = 60; // depth range shared with the sand
const HIST = 48, TEX = 11; // past poses kept per horse; 9 bones, where it is, how it leans
const SLOW = 0.62, S = 1; // a gallop slowed down enough to see; units per metre
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;

const CAM = `uniform vec3 eye,cr,cu,cf; uniform vec4 lens; // lens: fov, aspect, pixels per half height, brightness
vec4 see(vec3 p, out float z){ vec3 v=p-eye; z=dot(v,cf); return vec4(dot(v,cr)*lens.x/lens.y,dot(v,cu)*lens.x,(z/${FAR}.*2.-1.)*z,z); }
float air(float z){ return exp(-pow(z*.034,2.2)); }`;
const DOT = `#version 300 es
precision mediump float; in vec4 c; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float a=max(0.,1.-dot(p,p)); o=vec4(c.rgb*a*a,0.); }`;

const BODY_VS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec4 a; in vec4 b; in vec3 nrm; // a: place on its bone, bone; b: two seeds, kind (0 body, 1 tail, 2 mane, 3 ember), how far along
uniform sampler2D pose; uniform float t, form, now, row; uniform vec3 birth; uniform float die;
${CAM}
out vec4 c;
vec4 bone(float back,float i){ float s=now-back; float k=fract(s); int r=int(row)*${HIST}; int s0=int(floor(s)); int A=r+((s0%${HIST})+${HIST})%${HIST}, B=r+(((s0+1)%${HIST})+${HIST})%${HIST}; return mix(texelFetch(pose,ivec2(int(i),A),0),texelFetch(pose,ivec2(int(i),B),0),k); }
void main(){
  float age=b.z>2.5?fract(b.x*7.31+t*(.55+.5*b.y)):0.; float back=age*30.;
  vec4 B=bone(back,a.w), at=bone(back,9.), ln=bone(back,10.); vec3 p=a.xyz;
  float wind=clamp(ln.z*.17,0.,1.);
  if(b.z>.5&&b.z<1.5){ float u=b.w, w=sin(t*5.6-u*4.)*.07*u; p+=vec3(-u*(.16+.52*wind)-.05*b.x*u, .06*sin(u*3.)-u*(.72-.5*wind)+w+(b.x-.5)*.16*(.3+u), (b.y-.5)*.10+(b.y-.5)*.12*u); }
  if(b.z>1.5&&b.z<2.5) p+=vec3(-b.x*(.07+.13*wind),.05*b.x+.035*sin(t*6.8-b.x*5.+b.w*3.)*wind,(b.y-.5)*.07);
  vec3 n=nrm;
  vec2 q=B.xy+vec2(B.z*p.x-B.w*p.y,B.w*p.x+B.z*p.y); vec2 m=vec2(B.z*n.x-B.w*n.y,B.w*n.x+B.z*n.y);
  // out of the running plane: lean into the turn, and stand on the slope it crosses
  float up=q.y-ln.y, side=p.z*cos(ln.x)+up*sin(ln.x), y=ln.y+up*cos(ln.x)-p.z*sin(ln.x)+p.z*ln.w*exp(-max(up,0.)*1.6);
  vec2 d=at.zw, r=vec2(-d.y,d.x); vec3 w=vec3(at.x+d.x*q.x+r.x*side,y,at.y+d.y*q.x+r.y*side); vec3 N=vec3(d.x*m.x+r.x*n.z,m.y,d.y*m.x+r.y*n.z);
  float heat=1.;
  if(b.z>2.5){ float s=age*age; vec3 k=vec3(sin(b.x*91.+t*1.3),sin(b.y*57.+t*1.1),sin(b.x*37.+t*1.7)); w+=k*(.05+.42*s)+vec3(-d.x*.35,.42*s+.05,-d.y*.35)*age; heat=(1.-age); }
  // it gathers out of the crater: a turning column of sparks that finds its shape
  float f=clamp(form*1.7-b.x*.7,0.,1.); f=f*f*(3.-2.*f);
  float an=b.y*6.2832+t*3.+b.x*9.; vec3 o=birth+vec3(cos(an),0.,sin(an))*(.15+1.5*b.x*b.x*(1.-f))+vec3(0.,b.y*3.1*smoothstep(0.,.5,form),0.);
  w=mix(o,w,f);
  if(die>0.){ float g=die*die; w+=vec3(sin(b.x*80.),.5+b.y,sin(b.y*70.))*die*.9-vec3(0.,2.2*g,0.); heat*=1.-die; }
  float z; gl_Position=see(w,z);
  float px=lens.z*lens.x/max(z,.1); // pixels per unit
  vec3 v=normalize(w-eye); float rim=pow(1.-abs(dot(N,v)),1.6), top=max(N.y,0.);
  float lit=b.z<.5?.20+1.25*rim+.34*top:b.z<2.5?.95:1.1*heat;
  float size=b.z>2.5?.030*(1.1-age*.6):.0165+.010*b.y; float P=size*px; gl_PointSize=clamp(P,1.3,9.); float en=min(1.,P*P/1.69)*mix(1.,.6,clamp((px-160.)/300.,0.,1.));
  vec3 col=b.z>2.5?mix(vec3(.95,.13,.05),vec3(1.,.80,.58),heat*heat):mix(vec3(1.,.93,.86),vec3(1.,.62,.36),(1.-rim)*.35+(b.z>.5?.25*b.w:0.));
  col=mix(vec3(1.,.52,.25)*1.3,col,f);
  c=vec4(col*lit*en*lens.w*air(z)*smoothstep(0.,.06,form)*(1.-die),1.); if(z<.2) gl_Position=vec4(9.,9.,9.,1.);
}`;
const SPARK_VS = `#version 300 es
precision highp float; in vec4 p0; in vec4 v0; in float kind; uniform float t;
${CAM}
out vec4 c;
void main(){ float a=t-p0.w; float life=v0.w; if(a<0.||a>life){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=1.; c=vec4(0.); return; }
  float k=a/life; vec3 p=p0.xyz+v0.xyz*a*(1.-.25*k)-vec3(0.,1.9*a*a,0.); float z; gl_Position=see(p,z); if(z<.2) gl_Position=vec4(9.,9.,9.,1.);
  float px=lens.z*lens.x/max(z,.1)*(kind<.5?.017:.026); gl_PointSize=clamp(px,1.2,7.);
  vec3 col=kind<.5?vec3(.62,.60,.57)*(1.-k)*.55:mix(vec3(1.,.88,.72),vec3(.95,.14,.05),smoothstep(0.,.7,k))*(1.-k)*1.3;
  c=vec4(col*min(1.,px*px/1.44)*lens.w*air(z),1.); }`;
const PRINT_VS = `#version 300 es
precision highp float; in vec2 q; in vec4 at; in vec4 dir; uniform float t;
${CAM}
out vec3 u;
void main(){ float a=t-at.w; vec3 n=normalize(vec3(-dir.z,1.,-dir.w)); vec3 f=normalize(vec3(dir.x,dir.x*dir.z+dir.y*dir.w,dir.y)); vec3 r=cross(f,n); float z; gl_Position=see(at.xyz+n*.02+(f*q.y+r*q.x)*.12,z); gl_Position.z-=.0006*z; u=vec3(q,a); if(a<0.||a>11.||z<.2) gl_Position=vec4(9.,9.,9.,1.); }`;
const PRINT_FS = `#version 300 es
precision highp float; in vec3 u; uniform vec4 lens; out vec4 o;
void main(){ float r=length(u.xy*vec2(1.12,1.)); float hoof=smoothstep(.66,.42,r)*(.35+.65*smoothstep(.12,.40,r))*smoothstep(-.62,-.30,u.y+abs(u.x)*.4); float k=u.z/11.; vec3 c=mix(mix(vec3(1.,.80,.60),vec3(.80,.20,.08),smoothstep(0.,.05,k)),vec3(.20,.018,.01),smoothstep(.05,.45,k)); o=vec4((c*hoof*.8+c*.20*max(0.,1.-r))*(1.-k)*lens.w,0.); }`;

// how deep a point is inside a part: below 0 it is within the skin
const inside = ([, x0, y0, r0, x1, y1, r1, , deep, z0], x, y, z) => { const dx = x1 - x0, dy = y1 - y0, s = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - x0 - dx * s, y - y0 - dy * s, (z - z0) / deep) - mix(r0, r1, s); };
function solid(n, seed = 9) {
  const rnd = mulberry(seed), A = [], area = PARTS.map(([, x0, y0, r0, x1, y1, r1, w]) => (Math.hypot(x1 - x0, y1 - y0) + (r0 + r1) * 0.3) * (r0 + r1) * w), sum = area.reduce((a, b) => a + b, 0);
  const put = (x, y, z, bone, kind, along, nx = 0, ny = 1, nz = 0) => A.push([x, y, z, bone, rnd(), rnd(), kind, along, nx, ny, nz]);
  const shell = (kind) => { // on the skin of one part, and not inside another
    for (let tries = 0; tries < 30; tries++) {
      let u = rnd() * sum, i = 0; while (i < PARTS.length - 1 && (u -= area[i]) > 0) i++;
      const [b, x0, y0, r0, x1, y1, r1, , deep, z0] = PARTS[i], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, s = rnd(), a = rnd() * TAU, cap = rnd() < (r0 + r1) / (r0 + r1 + l * 2);
      let cx = mix(x0, x1, s), cy = mix(y0, y1, s), r = mix(r0, r1, s), nx = -uy * Math.cos(a), ny = ux * Math.cos(a), nz = Math.sin(a);
      if (cap) { const top = rnd() < 0.5, e = Math.asin(rnd()), k = Math.cos(e), q = (top ? 1 : -1) * Math.sin(e); [cx, cy, r] = top ? [x1, y1, r1] : [x0, y0, r0]; nx = ux * q + nx * k; ny = uy * q + ny * k; nz *= k; }
      const x = cx + nx * r, y = cy + ny * r, z = nz * r * deep + z0;
      if (PARTS.some((o, j) => j !== i && o[0] === b && inside(o, x, y, z) < -0.012)) continue;
      if (b && b % 2) { const k = (b - 1) >> 1; if (PARTS.some((o) => o[0] === 0 && inside(o, x + BODY.hipX[k], y + BODY.hipY[k], z) < -0.02)) continue; } // the top of a leg that is inside the body
      put(x, y, z, b, kind, 0, nx, ny, nz); return;
    }
  };
  const tail = Math.round(n * 0.07), mane = Math.round(n * 0.055), ember = Math.round(n * 0.24);
  for (let i = 0; i < n - tail - mane - ember; i++) shell(0);
  for (let i = 0; i < ember; i++) shell(3);
  for (let i = 0; i < tail; i++) put(-0.76, 0.2, 0, 0, 1, Math.sqrt(rnd()));
  for (let i = 0; i < mane; i++) { const u = rnd(); put(0.5 + 0.68 * u, 0.36 + 0.46 * u, 0, 0, 2, u); }
  return new Float32Array(A.flat());
}

export function createHerd({ gl, land, max, points }) {
  const NP = points || (max > 5 ? 6500 : 3800), SP = 3072, PR = 420;
  const W = Float64Array.from(champion.w), make = (vs, fs) => {
    const p = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const U = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); U[name] = gl.getUniformLocation(p, name); }
    return { p, U };
  };
  const bodyP = make(BODY_VS, DOT), sparkP = make(SPARK_VS, DOT), printP = make(PRINT_VS, PRINT_FS);
  // a vertex array over one buffer: [name, size, offset], all floats
  function mesh(prog, data, stride, attrs, step = 0) {
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    for (const [name, size, off] of attrs) { const l = gl.getAttribLocation(prog.p, name); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(l, step); }
    return { vao, buf };
  }
  const bodyM = mesh(bodyP, solid(NP), 11, [['a', 4, 0], ['b', 4, 4], ['nrm', 3, 8]]);
  const sparks = new Float32Array(SP * 9).fill(-99), sparkM = mesh(sparkP, sparks, 9, [['p0', 4, 0], ['v0', 4, 4], ['kind', 1, 8]]); let sN = 0;
  const prints = new Float32Array(PR * 8).fill(-99), printM = mesh(printP, prints, 8, [['at', 4, 0], ['dir', 4, 4]], 1); let pN = 0;
  { const l = gl.getAttribLocation(printP.p, 'q'); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }
  gl.bindVertexArray(null);
  const tex = gl.createTexture(), poses = new Float32Array(TEX * HIST * max * 4);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TEX, HIST * max, 0, gl.RGBA, gl.FLOAT, poses);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);

  function upload(m, arr, stride, from, n, cap) { // a ring buffer: write what is new, in one or two pieces
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    const a = Math.min(n, cap - from); gl.bufferSubData(gl.ARRAY_BUFFER, from * stride * 4, arr, from * stride, a * stride);
    if (n > a) gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr, 0, (n - a) * stride);
  }
  function spark(x, y, z, vx, vy, vz, life, kind, t) { sparks.set([x, y, z, t, vx, vy, vz, life, kind], (sN++ % SP) * 9); }

  // ---------------- running ----------------
  const horses = Array.from({ length: max }, () => null);
  const slope = (x, z, dx, dz, d) => (land(x + dx * d, z + dz * d) - land(x, z)) / d;
  let clock = 0;
  function stand(h, x, z, dir, speed) {
    h.x = x; h.z = z; h.dir = dir; h.turn = 0; h.lean = 0; h.slow = 0;
    const c = Math.cos(dir), s = Math.sin(dir);
    h.sim = createHorse(0, (X) => land(x + c * X * S, z + s * X * S) / S, speed); h.sim.phase = Math.random() * TAU;
    for (let k = 0; k < HIST; k++) { h.n = k; pose(h); }
  }
  function pose(h) { // write this moment into the horse's row of the past
    const { q, v } = h.sim, c0 = Math.cos(q[2]), s0 = Math.sin(q[2]), o = (h.i * HIST + (h.n % HIST)) * TEX * 4, x0 = q[0];
    const put = (i, a, b, c, d) => { poses[o + i * 4] = a; poses[o + i * 4 + 1] = b; poses[o + i * 4 + 2] = c; poses[o + i * 4 + 3] = d; };
    put(0, 0, q[1] * S, c0, s0);
    for (let k = 0; k < 4; k++) {
      const hx = c0 * BODY.hipX[k] - s0 * BODY.hipY[k], hy = q[1] + s0 * BODY.hipX[k] + c0 * BODY.hipY[k], A = q[3 + k * 2], B = q[4 + k * 2];
      put(1 + k * 2, hx, hy, Math.cos(A), Math.sin(A)); put(2 + k * 2, hx + LEG.l1 * Math.sin(A), hy - LEG.l1 * Math.cos(A), Math.cos(B), Math.sin(B));
    }
    const c = Math.cos(h.dir), s = Math.sin(h.dir);
    put(9, h.x, h.z, c, s); put(10, h.lean, land(h.x, h.z) / S, v[0], (land(h.x - s * 0.3, h.z + c * 0.3) - land(h.x + s * 0.3, h.z - c * 0.3)) / 0.6);
    h.sim.x0 -= x0; q[0] = 0; // it always stands at the middle of its own track
  }
  function steer(h, far) { // the cheapest next few metres, counting the climb and what is left after them, and not into another horse
    let best = 0, cost = Infinity;
    for (let k = -5; k <= 5; k++) {
      const a = h.dir + k * 0.24, c = Math.cos(a), s = Math.sin(a); const g1 = slope(h.x, h.z, c, s, 0.8), g2 = slope(h.x + c * 0.8, h.z + s * 0.8, c, s, 0.8);
      let crowd = 0; for (const o of horses) if (o && o !== h && !o.out) { const X = h.x + c * 1.7 - o.x, Z = h.z + s * 1.7 - o.z, q = X * X + Z * Z; if (q < 3.2) crowd += (3.2 - q) * 0.7; }
      const v = far(h.x + c * 1.6, h.z + s * 1.6) + 0.8 * (toll(g1) + toll(g2)) + Math.abs(k) * 0.06 + crowd; if (v < cost) { cost = v; best = k * 0.24; }
    }
    h.turn += (clamp(best * 1.5, -1.05, 1.05) - h.turn) * 0.07;
  }
  // the best way to face when getting up somewhere
  function aim(x, z, far) { let best = 0, cost = Infinity; for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, c = Math.cos(a), s = Math.sin(a), v = far(x + c * 1.6, z + s * 1.6) + 0.8 * (toll(slope(x, z, c, s, 0.8)) + toll(slope(x + c * 0.8, z + s * 0.8, c, s, 0.8))); if (v < cost) { cost = v; best = a; } } return best; }
  function run(h, far, t) {
    const { sim } = h, c = Math.cos(h.dir), s = Math.sin(h.dir), x = h.x, z = h.z, was = Array.from(sim.contact);
    stepHorse(sim, W, (X) => land(x + c * X * S, z + s * X * S) / S);
    h.x += c * sim.q[0] * S; h.z += s * sim.q[0] * S;
    for (let k = 0; k < 4; k++) if (sim.contact[k] > 0.35 && was[k] <= 0.35 && h.form > 0.6) {
      const A = sim.q[3 + k * 2], B = sim.q[4 + k * 2], f = (Math.cos(sim.q[2]) * BODY.hipX[k] + LEG.l1 * Math.sin(A) + LEG.l2 * Math.sin(B) + 0.04) * S, l = (k % 2 ? -1 : 1) * 0.125 * S;
      const X = h.x + c * f - s * l, Z = h.z + s * f + c * l, y = land(X, Z), e = 0.05;
      prints.set([X, y, Z, t, c, s, (land(X + e, Z) - y) / e, (land(X, Z + e) - y) / e], (pN++ % PR) * 8);
      for (let i = 0; i < 6; i++) { const w = Math.random() * TAU, v = 0.2 + Math.random() * 0.5; spark(X, y + 0.03, Z, Math.cos(w) * v - c * 0.5, 0.5 + Math.random() * 1.1, Math.sin(w) * v - s * 0.5, 0.5 + Math.random() * 0.6, i < 2 ? 1 : 0, t); }
    }
    steer(h, far); h.dir += h.turn / 60; h.lean += (clamp(h.turn * sim.v[0] * 0.055, -0.3, 0.3) - h.lean) * 0.08;
    h.n++; pose(h);
    h.slow = Math.abs(sim.v[0]) < 0.8 ? h.slow + 1 / 60 : 0;
    if ((sim.fallen || h.slow > 1.6) && !h.die) h.die = 0.001;
  }

  const api = {
    get count() { return horses.filter((h) => h && !h.out).length; },
    get list() { return horses; }, aim, stand,
    // a new horse gets up at a point on the sand
    rise(x, z, dir, { form = 0 } = {}) {
      let i = horses.findIndex((h) => !h);
      if (i < 0) { const old = horses.slice(1).reduce((a, b) => (a.born < b.born ? a : b)); i = old.i; }
      const live = horses.filter((h) => h && !h.out); if (live.length >= max - 1) { const old = live.reduce((a, b) => (a.born < b.born ? a : b)); if (old.i !== i) { old.out = true; old.die = old.die || 0.001; } } // one slot stays free for the next
      const h = horses[i] = { i, n: 0, form, die: 0, out: false, born: clock + i * 1e-4, birth: [x, land(x, z), z], wait: 0, lag: 0 };
      stand(h, x, z, dir, 2.6); return h;
    },
    burst(x, z, t, power = 1) { // sand and embers thrown up by an impact
      const y = land(x, z);
      for (let i = 0; i < 620 * power; i++) { const a = Math.random() * TAU, k = Math.random(), v = (0.4 + 2.7 * k) * (0.6 + 0.4 * power); spark(x, y + 0.05, z, Math.cos(a) * v, (1 + Math.random() * 3.6) * (1.25 - k * 0.7), Math.sin(a) * v, 0.8 + Math.random() * 1.5, Math.random() < 0.4 ? 1 : 0, t); }
    },
    // dt in real seconds; way(h) → a function telling how far any point is from where that horse is going
    step(dt, t, way) {
      clock += dt;
      for (const h of horses) {
        if (!h) continue;
        h.form = Math.min(1, h.form + dt / 1.5); h.lag = Math.min(6, h.lag + dt * 60 * SLOW);
        while (h.lag >= 1) { h.lag--; run(h, way(h), t); }
        if (h.die) { h.die += dt / 0.9; if (h.die >= 1) { if (h.out) horses[h.i] = null; else { h.birth = [h.x, land(h.x, h.z), h.z]; h.form = 0; h.die = 0; stand(h, h.x, h.z, aim(h.x, h.z, way(h)), 2.4); } } }
      }
    },
    draw(cam, t, lift) {
      if (cam.bright <= 0) return;
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      const use = ({ p, U }) => { gl.useProgram(p); gl.uniform3f(U.eye, ...cam.eye); gl.uniform3f(U.cr, ...cam.r); gl.uniform3f(U.cu, ...cam.u); gl.uniform3f(U.cf, ...cam.f); gl.uniform4f(U.lens, cam.fov, cam.aspect, cam.px, cam.bright); gl.uniform1f(U.t, t); return U; };
      if (pN !== api.p0) { const n = Math.min(PR, pN - (api.p0 || 0)); upload(printM, prints, 8, (pN - n) % PR, n, PR); api.p0 = pN; }
      if (sN !== api.s0) { const n = Math.min(SP, sN - (api.s0 || 0)); upload(sparkM, sparks, 9, (sN - n) % SP, n, SP); api.s0 = sN; }
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEX, HIST * max, gl.RGBA, gl.FLOAT, poses);
      if (pN) { use(printP); gl.bindVertexArray(printM.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(PR, pN)); }
      const U = use(bodyP); gl.uniform1i(U.pose, 1); gl.bindVertexArray(bodyM.vao);
      for (const h of horses) if (h) { gl.uniform1f(U.row, h.i); gl.uniform1f(U.now, h.n - 1 + Math.min(1, h.lag)); gl.uniform1f(U.form, h.form); gl.uniform1f(U.die, h.die); gl.uniform3f(U.birth, ...h.birth); if (lift) gl.uniform3f(U.eye, cam.eye[0], cam.eye[1] - lift(h.x, h.z), cam.eye[2]); gl.drawArrays(gl.POINTS, 0, NP); }
      if (sN) { use(sparkP); gl.bindVertexArray(sparkM.vao); gl.drawArrays(gl.POINTS, 0, Math.min(SP, sN)); }
      gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.activeTexture(gl.TEXTURE0);
    },
  };
  return api;
}
