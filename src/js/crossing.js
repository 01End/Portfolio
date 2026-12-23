// ------------------------------------------------------------------
// Going somewhere. A link in the top bar does not scroll: a wall of blown sand
// crosses the page, the opening's desert is inside it, and the horses gallop
// through and pull the new section in behind them. One horse for a neighbour,
// up to four for the far end of the page. They run to the right on the way down
// and to the left on the way back up. They are the lab's horses: same physics,
// same self-taught brain, drawn by herd.js.
// ------------------------------------------------------------------
import { FAR } from './dust.js';
import { createHerd } from './herd.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => { const t = clamp(k, 0, 1); return t * t * (3 - 2 * t); };
const HN = 4, D = 7; // horses at most; metres from the camera to the first one
const SWAP = 0.46; // when the sand covers everything and the page moves under it
// side by side but not in a row: how far behind the first, and how deep into the picture
const LANES = [[0, 0], [-1.9, 1.8], [0.9, 3.4], [-3, 4.6]];

// ---------------- the land: a flat run between the camera and dunes that go on for ever ----------------
const PX = 48, PZ = 48, Z0 = -9, NX = 512, NZ = 512; // metres it covers (sideways it repeats), where it starts, grid
const lattice = (i, j, n) => { let h = Math.imul((((i % n) + n) % n) + 1, 374761393) ^ Math.imul(j + 57, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, z, n) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return mix(mix(lattice(i, j, n), lattice(i + 1, j, n), a), mix(lattice(i, j + 1, n), lattice(i + 1, j + 1, n), a), b); }
function ground(x, z) {
  const u = x / PX, run = 0.34 * noise(u * 12, z * 0.16 + 9, 12) + 0.1 * noise(u * 24, z * 0.3 + 3, 24);
  const away = ease((z - 5.6) / 7), near = ease((-1.6 - z) / 5);
  // long crests lying across the wind: a slow climb, then a drop
  const p = z * 0.145 + 1.5 * noise(u * 8, z * 0.05, 8) + 0.5 * noise(u * 20, z * 0.12 + 5, 20), k = p - Math.floor(p), s = k < 0.7 ? ease(k / 0.7) : 1 - ease((k - 0.7) / 0.3);
  return run + away * (s * (1.3 + 2.1 * noise(u * 6, z * 0.09 + 2, 6)) + Math.max(0, z - 8) * 0.03) - near * 0.75;
}

const VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0,1); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D H; uniform vec2 R; uniform vec3 eye,cr,cu,cf; uniform float fov,t,dir; uniform vec2 edge; uniform vec4 ball[${HN}];
out vec4 o;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.03+7.)*.28+noise(p*4.1+3.)*.17; }
vec4 land(vec2 p){ return textureLod(H,vec2(p.x/${PX}.,(p.y-(${Z0}.))/${PZ}.),0.); }
void main(){
  vec2 q=gl_FragCoord.xy/R; float X=dir>0.?q.x:1.-q.x, asp=R.x/R.y; // X: 0 where the horses come in, 1 where they leave
  // ---- the edge of the sand: billows first, then the grains they are made of
  vec2 c=vec2(X*asp,q.y); float w=(fbm(vec2(c.x*2.1-t*1.9,c.y*2.6+t*.35))-.5)*.62+(noise(vec2(c.x*6.-t*4.6,c.y*8.))-.5)*.16; w*=min(1.,asp)*.7+.3;
  float front=edge.x-X+w+.16*(1.-q.y)*(1.-q.y), back=X-edge.y+w*.8+.20*(1.-q.y);
  float cov=min(front,back); if(cov<-.12){ o=vec4(0.); gl_FragDepth=0.; return; }
  vec2 g=gl_FragCoord.xy; float px=R.y/900.; vec2 e0=vec2(g.x*dir,g.y)/max(px,.5); float gr=hash(floor(e0/1.5+vec2(-t*260.,0.)))*.55+noise(vec2(e0.x*.085-t*70.,e0.y*.34))*.30+noise(vec2(e0.x*.02-t*16.,e0.y*.05))*.15;
  float a=smoothstep(gr-.07,gr+.07,(cov+.12)*2.5);
  if(a<.004){ o=vec4(0.); gl_FragDepth=0.; return; }
  // ---- the desert inside it
  vec2 uv=(g-.5*R)/R.y*2.; vec3 d=normalize(cf*fov+cr*uv.x+cu*uv.y), sun=normalize(vec3(.74,.21,.50));
  float s=3.,last=3.; bool hit=false; vec3 p;
  for(int i=0;i<72;i++){ p=eye+d*s; float h=p.y-land(p.xz).r; if(h<.0016*s){ hit=true; break; } last=s; s+=max(.03,h*.62); if(s>44.) break; }
  float up=max(d.y,0.); vec3 night=mix(vec3(.034,.037,.045),vec3(.004,.005,.008),1.-exp(-up*7.)); vec3 col=night;
  if(!hit){ vec2 k=vec2(d.x*240.,d.y*240.),i=floor(k); float h=hash(i); col+=smoothstep(.987,1.,h)*exp(-dot(k-i-.5,k-i-.5)*22.)*.8*smoothstep(.01,.12,up); }
  else {
    float A=last,B=s; for(int i=0;i<5;i++){ float m=.5*(A+B); vec3 z=eye+d*m; if(z.y<land(z.xz).r) B=m; else A=m; } s=B; p=eye+d*s;
    vec4 l=land(p.xz); vec2 v=p.xz, wd=normalize(vec2(.92,.38)); float len=length(l.gb);
    float ph=(dot(v,wd)*7.4+2.3*fbm(v*.55)+.8*noise(v*2.1))*6.2832, fade=exp(-max(s-5.,0.)*.15)*smoothstep(1.3,.3,len);
    vec2 rip=wd*(cos(ph)*.62+cos(ph*2.+.6)*.2)*.21*fade*(.25+.75*noise(v*.8+3.)); float n0=noise(v*34.); rip+=vec2(noise(v*34.+vec2(.4,0))-n0,noise(v*34.+vec2(0,.4))-n0)*.22*exp(-max(s-5.,0.)*.2);
    vec3 n=normalize(vec3(-l.g-rip.x,1.,-l.b-rip.y));
    float sh=1.,e=.25; for(int i=0;i<16;i++){ vec3 z=p+sun*e; float h=z.y+.02-land(z.xz).r; sh=min(sh,9.*h/e); if(sh<0.) break; e+=max(.22,h*.9); } sh=smoothstep(0.,1.,sh);
    float dif=max(dot(n,sun),0.), gl=pow(max(dot(reflect(d,n),sun),0.),6.); vec3 alb=vec3(.80,.79,.77)*(.90+.2*noise(v*70.));
    col=alb*(vec3(1.,.98,.95)*dif*sh*2.15+vec3(.040,.047,.062)*(.3+.7*n.y)*.34)+vec3(1.,.97,.93)*gl*sh*.16;
    col+=step(.996,hash(floor(v*150.)))*sh*dif*.8;
    for(int k=0;k<${HN};k++){ if(ball[k].w<=0.) continue; vec3 bv=ball[k].xyz-p; float bd=dot(bv,bv); col+=ball[k].w*vec3(1.,.62,.38)*max(dot(n,normalize(bv+vec3(0,.3,0))),0.)*.20/(bd+.5); }
    col=mix(col,vec3(.034,.037,.045),1.-exp(-pow(max(s-10.,0.)*.068,1.9)));
  }
  // ---- sand in the air: streaks that hug the ground, and the wall itself, lit by the moon where it is thin
  float low=hit?exp(-max(q.y-.10,0.)*3.2):.12; float st=noise(vec2(c.x*2.6-t*5.2,c.y*26.+noise(vec2(c.x*2.-t*2.,c.y*3.))*4.)); col+=vec3(.95,.93,.89)*low*pow(st,3.)*.13;
  float rim=1.-smoothstep(.0,.42,cov), body=fbm(vec2(c.x*3.4-t*3.1,c.y*3.6+t*.5)); col=mix(col,vec3(.62,.60,.57)*(.10+.62*body*body)+vec3(1.,.97,.92)*pow(rim,3.)*.22*gr,rim*.86);
  col=min(col*(1.+col*.16)/(1.+col),1.); col=mix(col,col*col*(3.-2.*col)*1.25,.55); col=pow(max(col,0.),vec3(1./2.2)); vec2 vg=q-.5; col*=1.-dot(vg,vg)*.42; col+=(hash(g+fract(t)*61.)-.5)/190.;
  o=vec4(min(col,1.)*a,a); gl_FragDepth=a<.5?0.:hit?clamp(s*dot(d,cf)/${FAR}.,0.,1.):1.; // no horse where there is no sand
}`;

export function createCrossing({ onReady } = {}) {
  const canvas = document.createElement('canvas'); canvas.className = 'crossing'; canvas.setAttribute('aria-hidden', 'true'); canvas.width = canvas.height = 1; canvas.hidden = true;
  let gl = null, P = null, herd = null, vao = null, tex = null, state = 'off', scale = 1, run = null; const U = {}, balls = new Float32Array(HN * 4);
  const ahead = (h) => (x, z) => Math.hypot(h.x + 14 - x, (h.lane - z) * 2.2); // keep going, in your own lane

  function compile() {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); const f = sh(gl.FRAGMENT_SHADER, FS); gl.attachShader(P, f); gl.linkProgram(P); P.f = f;
  }
  function build() {
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(P.f) || gl.getProgramInfoLog(P));
    gl.useProgram(P); for (const k of ['H', 'R', 'eye', 'cr', 'cu', 'cf', 'fov', 't', 'dir', 'edge', 'ball']) U[k] = gl.getUniformLocation(P, k);
    vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const h = new Float32Array(NX * NZ), T = new Float32Array(NX * NZ * 4), dx = PX / NX, dz = PZ / NZ;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) h[j * NX + i] = ground((i + 0.5) * dx, Z0 + (j + 0.5) * dz);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const o = (j * NX + i) * 4, a = Math.min(NZ - 1, j + 1), b = Math.max(0, j - 1); T[o] = h[j * NX + i]; T[o + 1] = (h[j * NX + ((i + 1) % NX)] - h[j * NX + ((i + NX - 1) % NX)]) / (2 * dx); T[o + 2] = (h[a * NX + i] - h[b * NX + i]) / ((a - b) * dz); }
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, NX, NZ, 0, gl.RGBA, gl.FLOAT, T);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  }
  function wake() { // the horses get up out of sight and find their stride
    herd = createHerd({ gl, land: ground, max: HN + 1, points: innerWidth < 760 ? 4200 : 7500 });
    for (let i = 0; i < HN; i++) { const h = herd.rise(LANES[i][0], LANES[i][1], 0, { form: 1 }); h.lane = LANES[i][1]; }
  }
  const trot = (steps) => { for (let i = 0; i < steps; i++) herd.step(1 / 60 / 0.62 + 1e-6, -99, ahead); };

  // built in small pieces while nothing else is going on, so that the first press is as smooth as the tenth
  function prepare() {
    if (state !== 'off') return; state = 'making';
    const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 60);
    const fail = (e) => { state = 'none'; canvas.remove(); if (import.meta.env.DEV) console.error(e); };
    const jobs = [
      () => { gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2'); canvas.addEventListener('webglcontextlost', () => { state = 'none'; canvas.remove(); run?.arrive(); run = null; }); document.body.append(canvas); compile(); },
      () => { const x = gl.getExtension('KHR_parallel_shader_compile'); return x && !gl.getProgramParameter(P, x.COMPLETION_STATUS_KHR); }, // still being compiled: look again later
      build, wake, ...Array.from({ length: 12 }, () => () => trot(12)),
      () => { canvas.hidden = false; canvas.width = canvas.height = 32; gl.viewport(0, 0, 32, 32); run = { dir: 1, n: 1 }; line(1); draw(0.5, 3); end(); }, // drawn once, tiny, so the graphics card has done its own preparing
      () => { state = 'ready'; onReady?.(); },
    ];
    const next = () => { try { if (jobs[0]() === true) { setTimeout(() => idle(next), 60); return; } jobs.shift(); if (jobs.length) idle(next); } catch (e) { fail(e); } };
    idle(next);
  }

  // ---------------- one crossing ----------------
  function size() { const dpr = Math.min(devicePixelRatio || 1, 1.5) * scale; canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr); gl.viewport(0, 0, canvas.width, canvas.height); }
  // u runs from 0 to 1; everything on the screen follows from it
  function draw(u, t) {
    const W = canvas.width, H = canvas.height, asp = W / H, k = ease((asp - 0.5) / 1.1), half = mix(3.5, 2.15, k), fov = D / half, wide = half * asp; // half the height and half the width, in metres where the first horse runs
    const at = mix(-0.7 / wide - 0.16, 1.16 + (run.n > 1 ? 1.9 : 0.9) / wide, u), lead = herd.list[0], x = lead.x - (at - 0.5) * 2 * wide; // it enters on one side and leaves on the other
    const eye = [x, 1.75, -D], y = mix(1.55, 1.42, k) - eye[1], m = Math.hypot(y, D), f = [0, y / m, D / m], up = [0, D / m, -y / m], r = [run.dir, 0, 0];
    balls.fill(0); herd.list.forEach((h, i) => { if (h && i < run.n) balls.set([h.x + 0.2, ground(h.x, h.z) + 1.1, h.z, 1], i * 4); });
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(P); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
    gl.uniform1i(U.H, 0); gl.uniform2f(U.R, W, H); gl.uniform3f(U.eye, ...eye); gl.uniform3f(U.cr, ...r); gl.uniform3f(U.cu, ...up); gl.uniform3f(U.cf, ...f); gl.uniform1f(U.fov, fov); gl.uniform1f(U.t, t % 100); gl.uniform1f(U.dir, run.dir);
    gl.uniform2f(U.edge, mix(-0.5, 1.62, ease(u / SWAP) * 0.5 + clamp(u / SWAP, 0, 1) * 0.5), mix(-0.62, 1.5, clamp((u - SWAP) / (1 - SWAP), 0, 1) ** 1.25)); gl.uniform4fv(U.ball, balls);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.depthFunc(gl.LEQUAL);
    herd.draw({ eye, r, u: up, f, fov, aspect: asp, px: H / 2, bright: 1.15 }, t, null);
  }
  function line(n) { // put them where this crossing needs them; the steps after it give them a past to trail
    const x0 = (herd.list[0].x % PX) + PX;
    for (let i = 0; i < HN; i++) {
      const h = herd.list[i], x = i < n ? x0 + LANES[i][0] : x0 - 300 - i * 6;
      if (h.die || h.sim.fallen) { h.die = 0; h.form = 1; herd.stand(h, x, h.lane, 0, 5); } else Object.assign(h, { x, z: h.lane, dir: 0, turn: 0 });
    }
    trot(34);
  }
  function end() { run = null; canvas.hidden = true; canvas.width = canvas.height = 1; }

  const api = {
    canvas, prepare, patient: false,
    get ready() { return state === 'ready'; }, get busy() { return !!run; },
    // dir: 1 down the page, -1 up; n: how many horses; arrive() moves the page while nobody can see it
    go({ dir, n, arrive }) {
      if (state !== 'ready' || run) return false;
      const mine = run = { dir, n: clamp(n, 1, HN), arrive, u: 0, moved: false }, T = (innerWidth < innerHeight ? 1.45 : 1.65) + 0.08 * (n - 1);
      line(mine.n); canvas.hidden = false; size();
      let last = 0, slow = 0, seen = 0, late = 0;
      const tick = (now) => {
        if (run !== mine) return;
        const gap = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(gap, 0.05); last = now; // a slow frame holds the picture, it does not skip a piece of it
        mine.u += dt / T; herd.step(dt * 1.8, now / 1000, ahead); draw(Math.min(1, mine.u), now / 1000);
        if (!mine.moved && mine.u >= SWAP) { mine.moved = true; mine.arrive(); last = 0; }
        // a machine that cannot draw this goes straight there, and scrolls from then on
        if (gap > 0.09 && ++late > 4 && !api.patient) { if (!mine.moved) mine.arrive(); end(); state = 'slow'; canvas.remove(); mine.next?.(); return; }
        if (++seen > 3) { slow += (gap * 1000 - slow) * 0.2; if (slow > 26 && scale > 0.42 && seen > 8) { scale *= 0.75; size(); seen = 0; slow = 0; } }
        if (mine.u >= 1) { end(); mine.next?.(); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick); return true;
    },
    // pressing another link on the way: before the page has moved it simply changes where it goes
    divert(arrive, next) { if (!run) return; if (!run.moved) run.arrive = arrive; else run.next = next; },
    // one still frame, for tests
    at(u, { dir = 1, n = 1, t = 3 } = {}) { if (!run) { run = { dir, n, arrive() {} }; line(n); canvas.hidden = false; size(); } draw(u, t); }, step: (dt, t) => herd.step(dt, t, ahead), end,
  };
  return api;
}
