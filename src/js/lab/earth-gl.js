// ------------------------------------------------------------------
// Draws the first lab: Doha as an architect's model. A slab of 18,816 columns, one for every half-kilometre square,
// and above it five real satellite pictures with their clouds standing up from the paper. One low sun lights all of
// it; the columns throw their shadows on each other. earth.js decides how high everything is and what colour.
// World units: the slab is 1.5 wide (x, west to east) and 1 deep (z, north to south); y is up.
// ------------------------------------------------------------------
import { COLS, ROWS, N } from './landmodel.js';

export const CELL = 1 / ROWS, WIDE = COLS * CELL, BASE = 0.034;
const SUN = (() => { const v = [-0.62, 0.62, -0.38], l = Math.hypot(...v); return v.map((c) => c / l); })();

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const vec3 L=vec3(${SUN.map((v) => v.toFixed(5)).join(',')}); const float CELL=${CELL.toFixed(8)}, BASE=${BASE}; const ivec2 G=ivec2(${COLS},${ROWS}); const vec2 HALF=vec2(${(WIDE / 2).toFixed(5)},.5);
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 lin(vec3 c){ return c*c; }
vec3 show(vec3 c){ return sqrt(clamp(c,0.,1.)); }
uniform sampler2D uMask; uniform vec4 sheet[5]; // how high each picture hangs, how solid it is, how much its clouds stand up, how far they have evaporated
// the light that gets past the pictures hanging above a point
float under(vec3 p,int from){ float s=0.; for(int i=from;i<5;i++){ if(sheet[i].y<=.001) continue; vec2 q=p.xz+L.xz/L.y*(sheet[i].x-p.y), e=HALF-abs(q); float in0=smoothstep(-.02,.02,min(e.x,e.y)); s=max(s,in0*sheet[i].y*(1.-smoothstep(.3,.7,texture(uMask,q/(2.*HALF)+.5).r))); } return 1.-.4*s; }
// Cloud is what is whiter that day than the clean picture. Blue tells best: sand and crops have little of it.
float puffs(sampler2D day,sampler2D clean,vec2 q,float soft){ float g=textureLod(clean,q,soft).b, d=textureLod(day,q,soft).b; return smoothstep(.06,1.,(d-g)/(1.04-g))*smoothstep(.34,.62,d); }`;

const COL_VS = `${COMMON}
layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform mat4 VP; uniform sampler2D uH;
flat out ivec2 c; flat out vec3 nn; out vec3 w; flat out vec2 span;
float H(ivec2 q){ return any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,G))?-BASE:texelFetch(uH,q,0).r; }
void main(){ c=ivec2(gl_InstanceID%G.x,gl_InstanceID/G.x); nn=n; float h=H(c), low=n.y>.5?h:min(h,H(c+ivec2(n.xz))); span=vec2(low,h-low);
  w=vec3((float(c.x)+p.x)*CELL-HALF.x,mix(low,h,p.y),(float(c.y)+p.z)*CELL-HALF.y); gl_Position=VP*vec4(w,1); }`;
const COL_FS = `${COMMON}
flat in ivec2 c; flat in vec3 nn; in vec3 w; flat in vec2 span; out vec4 o; // span: where a side starts and how tall it is
uniform sampler2D uH,uTint,uLook,uClean; uniform float top,t,landed; uniform vec3 eye;
float H(vec2 q){ return texelFetch(uH,clamp(ivec2(floor(q)),ivec2(0),G-1),0).r; }
void main(){
  vec2 uv=(w.xz+HALF)/(2.*HALF), g=(w.xz+HALF)/CELL; vec4 tint=texelFetch(uTint,c,0), look=texelFetch(uLook,c,0); // look: how much of the photograph shows, how red, how much it glows
  float seen=max(look.r,max(landed,smoothstep(.25,.75,texture(uMask,uv).r))*look.b);
  vec3 photo=lin(nn.y>.5?texture(uClean,uv).rgb:textureLod(uClean,(vec2(c)+.5)/vec2(G),3.).rgb);
  vec3 col=vec3(.90,.885,.86)*(.985+.03*hash(vec2(c)));
  col=mix(col,photo*1.04,seen); col=mix(col,lin(tint.rgb),tint.a); col=mix(col,vec3(.80,.012,.004)*(.86+.28*hash(vec2(c)+3.)),look.g);
  // the sun, and what stands in its way
  float dif=max(dot(nn,L),0.), sh=1.; vec2 dir=normalize(L.xz); float rise=L.y/length(L.xz)*CELL; vec3 q=w+nn*.0006; vec2 g0=(q.xz+HALF)/CELL;
  if(dif>0.) for(int i=0;i<18;i++){ float s=.55+float(i)*.92, y=q.y+s*rise; if(y>top) break; vec2 at=g0+dir*s; if(any(lessThan(at,vec2(0)))||any(greaterThan(at,vec2(G)))) break; sh=min(sh,1.-smoothstep(.0014,.0036+s*rise*.16,H(at)-y)); }
  sh*=under(w,0);
  // the sky, and how much of it the neighbours hide
  float ao=1.;
  if(nn.y>.5){ vec2 f=fract(g); float r=0.; r+=clamp((H(g+vec2(1,0))-w.y)/CELL*.5,0.,1.)*f.x; r+=clamp((H(g-vec2(1,0))-w.y)/CELL*.5,0.,1.)*(1.-f.x); r+=clamp((H(g+vec2(0,1))-w.y)/CELL*.5,0.,1.)*f.y; r+=clamp((H(g-vec2(0,1))-w.y)/CELL*.5,0.,1.)*(1.-f.y); ao=1.-.34*r; }
  else ao=mix(.95,mix(.5,.95,smoothstep(0.,CELL*4.,w.y-span.x)),smoothstep(.001,.012,span.y));
  vec3 v=normalize(eye-w); float gl=nn.y>.5&&w.y<-.002?pow(max(dot(reflect(-L,normalize(vec3(noise(w.xz*260.+t*.7)-.5,7.,noise(w.zx*260.-t*.6)-.5))),v),0.),90.)*.5*seen:0.;
  dif=mix(L.y,dif,nn.y>.5?1.:smoothstep(.001,.008,span.y)); vec3 lit=col*(vec3(1.05,.985,.90)*dif*1.06*sh+vec3(.86,.93,1.03)*.35*ao*(.55+.45*under(w,0))+vec3(.03))+gl*sh;
  lit=mix(lit,col*1.1,look.g*.22);
  o=vec4(show(lit),1.);
}`;

const SHEET_VS = `${COMMON}
layout(location=0) in vec2 uv; uniform mat4 VP; uniform sampler2D uDay,uClean; uniform int id; out vec2 u; out vec3 w; out float puff;
float cloud(vec2 q){ vec2 e=min(q,1.-q); float c=.55*puffs(uDay,uClean,q,4.6)+.45*puffs(uDay,uClean,q,3.4); return c*smoothstep(0.,.05,min(e.x,e.y)); }
void main(){ u=uv; puff=cloud(uv)*(1.-sheet[id].w); w=vec3((uv-.5)*2.*HALF,0.).xzy; w.y=sheet[id].x+sheet[id].z*puff; gl_Position=VP*vec4(w,1); }`;
const SHEET_FS = `${COMMON}
in vec2 u; in vec3 w; in float puff; uniform sampler2D uDay,uClean; uniform int id; uniform vec3 eye; out vec4 o;
float cloud(vec2 q){ return (.55*puffs(uDay,uClean,q,4.6)+.45*puffs(uDay,uClean,q,3.))*(1.-sheet[id].w); }
void main(){
  float m=texture(uMask,u).r, hole=smoothstep(.36,.64,m+(noise(u*vec2(90.,60.))-.5)*.34); vec2 e=min(u,1.-u)*vec2(1.5,1.);
  float a=(1.-hole)*sheet[id].y; if(a<.004) discard;
  vec2 s=vec2(1./${COLS}.,1./${ROWS}.)*.8; float c0=cloud(u); vec2 g=vec2(cloud(u+vec2(s.x,0))-cloud(u-vec2(s.x,0)),cloud(u+vec2(0,s.y))-cloud(u-vec2(0,s.y)))*sheet[id].z/(2.*s*2.*HALF);
  vec3 n=normalize(vec3(-g.x,1.,-g.y)); float dif=mix(1.,max(dot(n,L)*.72+.28,0.)/(L.y*.72+.28),.9);
  // clouds throw a shadow on their own picture
  float sh=1.; for(int i=1;i<5;i++){ float q=float(i)*.011; sh=min(sh,1.-.34*smoothstep(.0,.02,sheet[id].z*(cloud(u+L.xz*q/L.y/(2.*HALF))-c0)-q)); }
  float dry=smoothstep(0.,.35,sheet[id].w*1.4-noise(u*vec2(24.,16.))*.6-noise(u*vec2(75.,50.))*.4+.02*sheet[id].w); vec3 col=lin(mix(texture(uDay,u).rgb,texture(uClean,u).rgb,sheet[id].w<=0.?0.:dry)); col=mix(col,vec3(.93,.94,.96),c0*.55); col=mix(col,vec3(.97),smoothstep(.0055,.0045,min(e.x,e.y)));
  float light=under(w+vec3(0,.001,0),id+1);
  col*=vec3(1.04,.99,.92)*.72*dif*sh*light+vec3(.84,.92,1.04)*.36*(.55+.45*light);
  float rim=smoothstep(.25,.5,hole)*(1.-hole); col*=1.-.25*rim;
  o=vec4(show(col)*a,a);
}`;
const FLOOR_VS = `${COMMON}
layout(location=0) in vec2 uv; uniform mat4 VP; out vec2 w; void main(){ w=(uv-.5)*vec2(3.4,2.8); gl_Position=VP*vec4(w.x,-BASE-.001,w.y,1); }`;
const FLOOR_FS = `${COMMON}
in vec2 w; uniform float hang; out vec4 o; // the shadow the model throws on the table
float box(vec2 p,vec2 b,float r){ vec2 q=vec2(smoothstep(-r,r,p.x+b.x)-smoothstep(-r,r,p.x-b.x),smoothstep(-r,r,p.y+b.y)-smoothstep(-r,r,p.y-b.y)); return q.x*q.y; }
void main(){ vec2 d=-L.xz/L.y; float a=.30*box(w-d*.017,HALF,.022)+.16*box(w-d*.06,HALF,.16); a=max(a,hang*.14*box(w-d*.45,HALF*.96,.24)); a*=smoothstep(1.7,1.2,abs(w.x))*smoothstep(1.4,1.,abs(w.y)); o=vec4(vec3(.03,.035,.05)*a,a); }`;
const FLAT_VS = `#version 300 es
layout(location=0) in vec2 uv; out vec2 u; void main(){ u=uv; gl_Position=vec4(uv*2.-1.,0,1); }`;
// Cleaning, for every pixel: line the five days up from dark to bright and keep the second. Days that nearly agree
// with it are averaged in, so no seams show where the choice changes.
const CLEAN_FS = `#version 300 es
precision highp float; uniform sampler2D d0,d1,d2,d3,d4; in vec2 u; out vec4 o;
float lum(vec4 c){ return dot(c.rgb,vec3(1.)); }
void main(){ vec4 c[5]=vec4[5](texture(d0,u),texture(d1,u),texture(d2,u),texture(d3,u),texture(d4,u)); float b[5]=float[5](lum(textureLod(d0,u,3.)),lum(textureLod(d1,u,3.)),lum(textureLod(d2,u,3.)),lum(textureLod(d3,u,3.)),lum(textureLod(d4,u,3.)));
  float lo=9.,mid=9.; for(int i=0;i<5;i++){ if(b[i]<lo){ mid=lo; lo=b[i]; } else if(b[i]<mid) mid=b[i]; }
  vec4 s=vec4(0); for(int i=0;i<5;i++){ float k=(b[i]-mid)/(.05+.05*mid); s+=vec4(c[i].rgb,1.)*exp(-k*k*3.); } o=vec4(s.rgb/s.a,1.); }`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const at = {}; return { p, u: (n) => (n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n))) };
}

export function createEarth(canvas, { small }) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  const P = { cols: program(gl, COL_VS, COL_FS), sheet: program(gl, SHEET_VS, SHEET_FS), floor: program(gl, FLOOR_VS, FLOOR_FS), clean: program(gl, FLAT_VS, CLEAN_FS) };
  const buffer = (type, data) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
  // a box without a bottom
  const box = []; const face = (n, a, b, c, d) => { for (const v of [a, b, c, a, c, d]) box.push(...v, ...n); };
  face([0, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]); face([0, 0, 1], [0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]); face([0, 0, -1], [1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]); face([1, 0, 0], [1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]); face([-1, 0, 0], [0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]);
  const vBox = gl.createVertexArray(); gl.bindVertexArray(vBox); buffer(gl.ARRAY_BUFFER, new Float32Array(box)); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
  const GX = small ? 96 : 210, GY = small ? 64 : 140, uv = new Float32Array((GX + 1) * (GY + 1) * 2), ix = new Uint32Array(GX * GY * 6);
  for (let y = 0, i = 0; y <= GY; y++) for (let x = 0; x <= GX; x++) { uv[i++] = x / GX; uv[i++] = y / GY; }
  for (let y = 0, i = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const a = y * (GX + 1) + x, b = a + GX + 1; ix.set([a, b, b + 1, a, b + 1, a + 1], i); i += 6; }
  const vGrid = gl.createVertexArray(); gl.bindVertexArray(vGrid); buffer(gl.ARRAY_BUFFER, uv); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buffer(gl.ELEMENT_ARRAY_BUFFER, ix);
  const vQuad = gl.createVertexArray(); gl.bindVertexArray(vQuad); buffer(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 1, 0, 1, 1])); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);

  const texture = (filter) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
  const T = { h: texture(gl.NEAREST), tint: texture(gl.NEAREST), look: texture(gl.NEAREST), mask: texture(gl.LINEAR), clean: texture(gl.LINEAR_MIPMAP_LINEAR), day: [0, 1, 2, 3, 4].map(() => texture(gl.LINEAR_MIPMAP_LINEAR)) };
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  let VP = new Float32Array(16), eye = [0, 1, 1], size = [2, 2];
  const bind = (unit, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); };

  return {
    gl,
    pictures(images) { // the five days, then the clean picture made from them
      size = [images[0].width, images[0].height];
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      images.forEach((im, i) => { gl.bindTexture(gl.TEXTURE_2D, T.day[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); });
      gl.bindTexture(gl.TEXTURE_2D, T.clean); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ...size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.clean, 0);
      gl.viewport(0, 0, ...size); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P.clean.p); T.day.forEach((d, i) => bind(i, d, P.clean.u(`d${i}`)));
      gl.bindVertexArray(vQuad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.clean); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    },
    heights(a) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.h); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, COLS, ROWS, 0, gl.RED, gl.FLOAT, a); },
    colours(tint, look) { gl.activeTexture(gl.TEXTURE0); for (const [x, a] of [[T.tint, tint], [T.look, look]]) { gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, COLS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, a); } },
    mask(a) { gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.bindTexture(gl.TEXTURE_2D, T.mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, COLS, ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, a); },
    camera(m, e) { VP = m; eye = e; },
    draw({ sheets, top, t, landed }) { // sheets: [height, how solid, how tall its clouds, how dry] from the lowest up
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const S = new Float32Array(20); sheets.forEach((s, i) => S.set(s, i * 4));
      const use = (x) => { gl.useProgram(x.p); gl.uniformMatrix4fv(x.u('VP'), false, VP); gl.uniform4fv(x.u('sheet'), S); gl.uniform3fv(x.u('eye'), eye); bind(0, T.mask, x.u('uMask')); };
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      use(P.floor); gl.uniform1f(P.floor.u('hang'), Math.max(...sheets.map((s) => s[1])) * Math.min(1, sheets[4][0] * 2)); gl.bindVertexArray(vQuad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.disable(gl.BLEND);
      use(P.cols); bind(1, T.h, P.cols.u('uH')); bind(2, T.tint, P.cols.u('uTint')); bind(3, T.look, P.cols.u('uLook')); bind(4, T.clean, P.cols.u('uClean')); gl.uniform1f(P.cols.u('top'), top); gl.uniform1f(P.cols.u('t'), t); gl.uniform1f(P.cols.u('landed'), landed);
      gl.bindVertexArray(vBox); gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, N);
      gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND);
      if (sheets.some((s) => s[1] > 0.004)) {
        use(P.sheet); bind(2, T.clean, P.sheet.u('uClean')); gl.bindVertexArray(vGrid);
        for (let i = 0; i < 5; i++) if (sheets[i][1] > 0.004) { bind(1, T.day[i], P.sheet.u('uDay')); gl.uniform1i(P.sheet.u('id'), i); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_INT, 0); }
      }
      gl.bindVertexArray(null);
    },
  };
}

// ---- the camera ----
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Looks at the model from yaw and pitch, just far enough away that the box fits the free part of the screen
// (rect, in screen shares), and shifts the picture so that it sits in the middle of it.
export function view({ yaw, pitch, fov, aspect, rect, box, zoom = 1, flat = false }) {
  if (flat) { // from straight above, for the page without WebGL
    const w = rect[2] - rect[0], d = rect[3] - rect[1], s = Math.min((w * aspect) / WIDE, d), cx = (rect[0] + rect[2]) / 2, cy = (rect[1] + rect[3]) / 2;
    return { M: null, eye: [0, 1, 0], to: ([x, , z]) => [cx + (x * s) / aspect, cy + z * s, 1], from: (px, py) => [((px - cx) * aspect) / s, (py - cy) / s] };
  }
  const f = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], r = [Math.cos(yaw), 0, Math.sin(yaw)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const k = 1 / Math.tan(fov / 2), at = [0, (box.lo + box.hi) / 2, 0], w = WIDE / 2, P = [];
  for (const x of [-w, w]) for (const y of [box.lo, box.hi]) for (const z of [-0.5, 0.5]) { const d = [x - at[0], y - at[1], z - at[2]]; P.push([dot(d, r), dot(d, u), dot(d, f)]); }
  const ext = (dist) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, y, z] of P) { const s = k / (z + dist), X = (x * s) / aspect, Y = y * s; a = Math.min(a, X); b = Math.max(b, X); c = Math.min(c, Y); d = Math.max(d, Y); } return [a, b, c, d]; };
  const W = (rect[2] - rect[0]) * 2, H = (rect[3] - rect[1]) * 2; let lo = 1.05, hi = 12;
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, e = ext(m); if (e[1] - e[0] > W || e[3] - e[2] > H) lo = m; else hi = m; }
  const dist = hi / zoom, e = ext(dist), sx = rect[0] + rect[2] - 1 - (e[0] + e[1]) / 2, sy = 1 - rect[1] - rect[3] - (e[2] + e[3]) / 2;
  const eye = [0, 1, 2].map((i) => at[i] - f[i] * dist), n = 0.05, z1 = 14, A = (z1 + n) / (z1 - n), B = (-2 * z1 * n) / (z1 - n), M = new Float32Array(16);
  for (let i = 0; i < 3; i++) { M[i * 4] = (r[i] * k) / aspect + f[i] * sx; M[i * 4 + 1] = u[i] * k + f[i] * sy; M[i * 4 + 2] = f[i] * A; M[i * 4 + 3] = f[i]; }
  const de = dot(f, eye); M[12] = (-dot(r, eye) * k) / aspect - de * sx; M[13] = -dot(u, eye) * k - de * sy; M[14] = -de * A + B; M[15] = -de;
  return {
    M, eye,
    to([x, y, z]) { const c = [0, 1, 2, 3].map((i) => M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i]); return [(c[0] / c[3] + 1) / 2, (1 - c[1] / c[3]) / 2, c[3]]; }, // the world → shares of the screen
    from(px, py, y = 0) { // a point of the screen → where it meets the level y
      const X = ((px * 2 - 1 - sx) * aspect) / k, Y = (1 - py * 2 - sy) / k, d = [0, 1, 2].map((i) => f[i] + r[i] * X + u[i] * Y), s = (y - eye[1]) / d[1];
      return s > 0 ? [eye[0] + d[0] * s, eye[2] + d[2] * s] : null;
    },
  };
}
