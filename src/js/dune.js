// ------------------------------------------------------------------
// The opening. A landscape at night whose shape is data: the loss of the
// digit network on this page, on a flat slice through its own weights and
// two more trained copies of it. Low ground is a network that reads well.
// scripts/loss_surface.py measures it; this file only lights it.
// ------------------------------------------------------------------
const FS = `#version 300 es
precision highp float;
uniform sampler2D H; uniform vec2 R; uniform vec3 eye, at; uniform float fov, t, K, L, expo; uniform vec3 sun; uniform vec3 ball; uniform float ballOn; uniform vec4 trail[32]; uniform int nTrail; uniform vec2 shift;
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
  vec2 uv=(gl_FragCoord.xy-.5*R)/R.y*2.+shift; vec3 f=normalize(at-eye), r=normalize(cross(f,vec3(0,1,0))), u=cross(r,f); vec3 d=normalize(f*fov+r*uv.x+u*uv.y);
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
    // the point of light walking downhill, and the way it came
    vec3 bv=ball-p; float bd=dot(bv,bv); col+=ballOn*vec3(1.,.12,.06)*max(dot(n,normalize(bv+vec3(0,.25,0))),0.)*.11/(bd+.03);
    float tr=9.; for(int i=0;i<nTrail;i++){ vec2 A=trail[i].xy,B=trail[i].zw,pa=p.xz-A,ba=B-A; float k=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.); tr=min(tr,length(pa-ba*k)); }
    float tw=.010+.0011*s; col+=vec3(1.,.10,.05)*(smoothstep(tw,tw*.3,tr)*1.1+.018/(1.+tr*tr*900.))*ballOn;
    float fg=1.-exp(-pow(s*.036,2.2)); col=mix(col,sky(normalize(vec3(d.x,.012,d.z))),fg);
  }
  // sand lifted off the crest by the wind
  float end=hit?s:30.; for(int i=0;i<14;i++){ float m=mix(1.2,min(end,17.),(float(i)+hash(gl_FragCoord.xy+t))/14.); vec3 q=eye+d*m; vec4 l=land(q.xz); float c=q.y-l.r*K; float k=exp(-abs(c)*5.5)*smoothstep(.25,1.,l.a); if(k>.01){ float st=noise(vec2(dot(q.xz,vec2(-.5,.86))*7.,dot(q.xz,vec2(.86,.5))*1.1-t*1.3)+q.y*2.); haze+=k*st*st; } }
  col+=vec3(.95,.93,.9)*haze*.016;
  // the light itself
  vec3 bv=ball-eye; float bz=dot(bv,f); if(bz>0.&&ballOn>0.){ vec2 bp=vec2(dot(bv,r),dot(bv,u))/bz*fov; float bdist=length(uv-bp); bool vis=!hit||s>length(bv)-.12; if(vis) col+=ballOn*(vec3(1.,.9,.86)*smoothstep(.0075,.004,bdist)*2.+vec3(1.,.16,.08)*(.00035/(bdist*bdist+.0004)+.012/(1.+bdist*bdist*90.))); }
  col*=expo; col=min(col*(1.+col*.16)/(1.+col),1.); col=mix(col,col*col*(3.-2.*col)*1.25,.55); col=pow(col,vec3(1./2.2)); vec2 v=gl_FragCoord.xy/R-.5; col*=1.-dot(v,v)*.45; col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)/190.;
  o=vec4(col,1.);
}`;
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0,1); }`;

export async function createDune(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
  const raw = new Uint16Array(await (await fetch(`${import.meta.env.BASE_URL}model/land.dat`)).arrayBuffer()), n = Math.sqrt(raw.length), M = 512;
  const at = (x, y) => raw[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))] / 65535;
  // a cubic B-spline through the measured grid: smooth heights and exact slopes
  const B = (f) => [(1 - f) ** 3 / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, f ** 3 / 6], D = (f) => [-((1 - f) ** 2) / 2, (3 * f * f - 4 * f) / 2, (-3 * f * f + 2 * f + 1) / 2, (f * f) / 2];
  const height = (u, v) => { const X = u * n - 0.5, Y = v * n - 0.5, i = Math.floor(X), j = Math.floor(Y), bx = B(X - i), by = B(Y - j), dx = D(X - i), dy = D(Y - j); let h = 0, gx = 0, gy = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const q = at(i + a - 1, j + b - 1); h += q * bx[a] * by[b]; gx += q * dx[a] * by[b]; gy += q * bx[a] * dy[b]; } return [h, gx * n, gy * n]; };
  const T = new Float32Array(M * M * 4);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) T.set(height((x + 0.5) / M, (y + 0.5) / M), (y * M + x) * 4);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const k = 5, g = (a, b) => T[(Math.min(M - 1, Math.max(0, b)) * M + Math.min(M - 1, Math.max(0, a))) * 4]; T[(y * M + x) * 4 + 3] = Math.max(0, Math.min(1, (g(x, y) * 4 - g(x - k, y) - g(x + k, y) - g(x, y - k) - g(x, y + k)) * 9)); }
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, M, M, 0, gl.RGBA, gl.FLOAT, T);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  const U = (k) => gl.getUniformLocation(P, k);
  const L = 40;
  function draw({ eye, at: look, fov = 1.7, K = 9, sun = [-0.8, 0.22, -0.4], expo = 1, t = 0, path = [], shift = [0, 0], scale = 1, abs = false }) {
    canvas.width = Math.round(canvas.clientWidth * scale); canvas.height = Math.round(canvas.clientHeight * scale); gl.viewport(0, 0, canvas.width, canvas.height);
    const m = Math.hypot(...sun); gl.uniform2f(U('R'), canvas.width, canvas.height); const y = (x, z) => height(x / L + 0.5, z / L + 0.5)[0] * K;
    gl.uniform3f(U('eye'), eye[0], (abs ? 0 : y(eye[0], eye[2])) + eye[1], eye[2]); gl.uniform3f(U('at'), look[0], (abs ? 0 : y(look[0], look[2])) + look[1], look[2]); gl.uniform1f(U('fov'), fov); gl.uniform1f(U('K'), K); gl.uniform1f(U('L'), L); gl.uniform1f(U('t'), t); gl.uniform1f(U('expo'), expo); gl.uniform3f(U('sun'), ...sun.map((v) => v / m)); gl.uniform2f(U('shift'), ...shift);
    // 32 equal lengths of the way it came
    const run = [0]; for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const N = path.length > 1 ? 32 : 0, seg = new Float32Array(128), along = (d) => { let i = 1; while (i < run.length - 1 && run[i] < d) i++; const f = (d - run[i - 1]) / (run[i] - run[i - 1] || 1); return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f]; };
    for (let i = 0; i < N; i++) seg.set([...along((i / N) * run.at(-1)), ...along(((i + 1) / N) * run.at(-1))], i * 4);
    gl.uniform1i(U('nTrail'), Math.max(0, N)); gl.uniform4fv(U('trail'), seg); const e = path.at(-1); gl.uniform1f(U('ballOn'), e ? 1 : 0); if (e) gl.uniform3f(U('ball'), e[0], y(...e) + 0.05, e[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // gradient descent on the surface, with momentum, from anywhere on it
  function descend(x, z, steps = 220, lr = 0.9) { const o = [[x, z]]; let vx = 0, vz = 0; for (let i = 0; i < steps; i++) { const [, gx, gz] = height(x / L + 0.5, z / L + 0.5); vx = vx * 0.86 - gx * lr * 0.02; vz = vz * 0.86 - gz * lr * 0.02; x += vx; z += vz; o.push([x, z]); } return o; }
  return { draw, descend, height, L };
}
