// ------------------------------------------------------------------
// How a robot looks. The parts of a real humanoid (scripts/robot_model.py) hung on
// the skeleton that robot-sim.js moves, lit by the moon, the sky, the sand under it
// and whatever burns nearby. Each robot also draws itself once from where the moon
// is, so that it throws a shadow over the sand, the others and itself.
// ------------------------------------------------------------------
import data from '../data/robot.json';
import { CAM, aim, program } from './dust.js';

export const S = 2.4; // drawn bigger than it is, to stand like a person in this desert
const PARTS = data.mesh.parts, N = PARTS.length, LIMB = 3; // from here on, parts come in pairs
export const TILES = 8, SHADE = `
uniform highp sampler2DShadow veils; uniform vec4 who[${TILES}]; uniform vec3 sa,sb; uniform int crowd; // who: where each robot is; sa, sb: across and up, seen from the moon
float veil(vec3 p,vec3 sun,float bias){ float s=1., turn0=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<crowd;i++){ vec3 q=p-who[i].xyz; float away=-dot(q,sun); if(away<-${(1.32 * S).toFixed(3)}) continue; vec2 u=vec2(dot(q,sa),dot(q,sb))/${(1.32 * S).toFixed(3)}; if(max(abs(u.x),abs(u.y))>.97) continue;
  vec2 c=(vec2(float(i%4),float(i/4))+u*.5+.5)/vec2(4.,2.); float z=min(.9999,(away-bias)/${(2.64 * S).toFixed(3)}+.5), r=.0010+.0013*clamp(away*.4,0.,3.), k=0.;
  for(int j=0;j<18;j++){ float a=turn0+2.39996*float(j), q0=r*sqrt((float(j)+.5)/18.); k+=texture(veils,vec3(c+q0*vec2(cos(a),2.*sin(a)),z)); } s*=mix(1.,k/18.,who[i].w); } return s; }`;

// place, normal, contact shading, part. B holds one side's bones: three rows each
const HEAD = `#version 300 es
precision highp float; in vec3 p; in float m; in vec2 n; in float ao; in float part; uniform vec4 B[${N * 3}]; uniform float side; uniform vec4 root; uniform vec3 lie; // root: middle of the hips, how hot it still is, the ground there; lie: the slope across it, and which way across is
vec3 bend(vec3 q){ int k=int(part+.5)*3; vec4 v=vec4(q*vec3(1.,side,1.),1.); vec3 w=vec3(dot(B[k],v),dot(B[k+1],v),dot(B[k+2],v)); float a=dot(w.xz-root.xz,lie.yz); w.y+=a*lie.x*exp(-max(w.y-root.w,0.)*1.5); return w; }
vec3 turn(){ vec3 q=vec3(n,1.-abs(n.x)-abs(n.y)); if(q.z<0.) q.xy=(1.-abs(q.yx))*vec2(q.x>=0.?1.:-1.,q.y>=0.?1.:-1.); q=normalize(q)*vec3(1.,side,1.); int k=int(part+.5)*3; return normalize(vec3(dot(B[k].xyz,q),dot(B[k+1].xyz,q),dot(B[k+2].xyz,q))); }`;
const VS = `${HEAD}
${CAM}
uniform float scale; out vec3 w,N,L; out vec3 k; out float Z;
void main(){ L=p*scale; w=bend(L); N=turn(); k=vec3(m,ao,part); gl_Position=see(w,Z); if(Z<.15) gl_Position=vec4(9.,9.,9.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 w,N,L; in vec3 k; in float Z; uniform vec3 eye; uniform vec4 lens; uniform vec3 sun; uniform float moon,expo,t; uniform vec2 dusk,R; uniform vec4 glow[4]; uniform vec4 lamp; uniform vec4 life; // dusk: moonlight reaching feet and head past the dunes; life: how visible, how much it has learned, dust on it, how bright its light is
uniform vec4 root; out vec4 o;
${SHADE}
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 around(vec3 d,float rough,float lit){ // what there is to reflect: a dark sky, brighter over the moon, and the sand
  float up=max(d.y,0.); vec3 sky=mix(vec3(.105,.115,.140),vec3(.010,.012,.018),1.-exp(-up*2.6)); float g=max(dot(normalize(d+vec3(0,.12,0)),normalize(vec3(sun.x,.10,sun.z))),0.); sky+=moon*vec3(.40,.39,.37)*pow(g,mix(26.,5.,rough))*exp(-up*2.5);
  vec3 sand=vec3(.80,.78,.75)*(.028+.26*moon*lit)*mix(1.,.45,max(-d.y,0.)); return mix(sand,sky,smoothstep(-.05-rough*.55,.05+rough*.55,d.y)); }
void main(){
  vec3 n=normalize(N), v=normalize(eye-w); if(dot(n,v)<0.) n=normalize(n-1.02*dot(n,v)*v); float nv=max(dot(n,v),.02), dark=step(.5,k.x), glass=step(1.5,k.x), ao=k.y*k.y*(1.25-.25*k.y);
  // painted aluminium and black polymer; the face is glass
  vec3 base=mix(vec3(.60,.61,.63),vec3(.030,.031,.034),dark); float rough=mix(.30,.40,dark); vec3 f0=mix(vec3(.34,.35,.37),vec3(.045),dark);
  float wear=noise(L.xz*46.+L.y*31.)*.5+noise(L.zy*170.)*.5; rough+=(wear-.5)*.10;
  // sand sticks to what faces up and to the legs
  float dust=clamp(life.z*(.35+.65*wear)*(smoothstep(.1,.9,n.y)*.55+smoothstep(.75,.0,w.y-root.w)*.55),0.,.75); base=mix(base,vec3(.50,.48,.45),dust); rough=mix(rough,.85,dust); f0=mix(f0,vec3(.04),dust); if(glass>.5){ base=vec3(.004); rough=.07; f0=vec3(.06); }
  float high=clamp((w.y-root.w)/3.,0.,1.), reach=mix(dusk.x,dusk.y,high)*moon, sh=veil(w+n*.012,sun,.030)*reach;
  vec3 h=normalize(v+sun); float nl=max(dot(n,sun),0.), nh=max(dot(n,h),0.), vh=max(dot(v,h),0.), a=rough*rough, a2=a*a, D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)), K=(rough+1.)*(rough+1.)/8., Vis=1./(4.*(nl*(1.-K)+K)*(nv*(1.-K)+K)); vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
  vec3 col=(base*.80+min(D*Vis*F,vec3(5.)))*nl*sh*vec3(1.,.98,.95)*2.7;
  vec3 r=reflect(-v,n), Fe=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.); float occ=clamp(pow(nv+ao,2.*rough+.3)-1.+ao,0.,1.);
  vec3 amb=mix(vec3(.80,.78,.75)*(.030+.17*reach),vec3(.060,.066,.084),smoothstep(-.8,.7,n.y)); col+=base*amb*ao*1.25+around(r,rough,reach)*Fe*occ*1.5;
  col+=moon*(base*.5+f0*.5)*pow(1.-nv,2.5)*smoothstep(-.2,.9,dot(n,normalize(vec3(sun.x,.35,sun.z))))*ao*.62; // the bright sky over the moon catches every edge that faces it
  for(int i=0;i<4;i++){ if(glow[i].w==0.) continue; vec3 b=glow[i].xyz-w; float bd=dot(b,b); vec3 bl=b/sqrt(bd); float bn=max(dot(n,bl),0.); vec3 bh=normalize(bl+v); vec3 c=glow[i].w>0.?vec3(1.,.36,.16):vec3(1.,.80,.60); float p=abs(glow[i].w)/(bd+.35); col+=p*c*(base*bn*.55+f0*pow(max(dot(n,bh),0.),min(60.,2./a2))*bn*1.6)*ao; }
  if(lamp.w>.004){ vec3 b=lamp.xyz-w; float bd=dot(b,b); vec3 bl=b/sqrt(bd); float bn=max(dot(n,bl),0.); col+=lamp.w*9./(bd+5.)*mix(vec3(1.,.5,.24),vec3(1.,.86,.72),.6)*(base*bn+f0*pow(max(dot(n,normalize(bl+v)),0.),min(60.,2./a2))*bn*3.)*ao; }
  if(root.y>.01){ float e=smoothstep(1.02-.42*root.y,1.25,noise(L.xz*7.+L.y*5.)*.62+wear*.38+.22*smoothstep(.3,-.7,n.y)); col=col*(1.-.45*root.y)+root.y*root.y*mix(vec3(1.,.10,.015),vec3(1.,.52,.20),e)*(.035+2.6*e*e)*(.3+.7*ao); } // still glowing from the way down
  // the light it sees by: one thin arc behind the glass
  if(glass>.5){ float y=L.y/.052, z=(L.z-.4045-.0035*(1.-y*y))/.0019; float arc=exp(-z*z)*smoothstep(1.,.72,abs(y)), halo=exp(-abs(z)*.17)*smoothstep(1.05,.2,abs(y)); col+=life.w*(mix(vec3(1.,.42,.20),vec3(1.,.93,.84),life.y)*(arc*2.6+halo*.16)); }
  float fg=1.-exp(-pow(Z*.036,2.2)); col=mix(col,vec3(.030,.033,.040),fg);
  col*=expo; col=min(col*(1.+col*.16)/(1.+col),1.); col=mix(col,col*col*(3.-2.*col)*1.25,.55); col=pow(max(col,0.),vec3(1./2.2)); vec2 q=gl_FragCoord.xy/R-.5; col*=1.-dot(q,q)*.45; col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)/190.;
  o=vec4(min(col,1.),1.)*life.x;
}`;
const DVS = `${HEAD}
uniform float scale; uniform vec3 sa,sb,sun,at; void main(){ vec3 q=bend(p*scale)-at; gl_Position=vec4(dot(q,sa)/${(1.32 * S).toFixed(3)},dot(q,sb)/${(1.32 * S).toFixed(3)},-dot(q,sun)/${(1.32 * S).toFixed(3)},1.); }`;
const DFS = `#version 300 es
precision mediump float; void main(){}`;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// 3×3 turns, row by row: about the robot's own axes, x forward, y to its left, z up
const mul = (a, b) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; };
const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }, ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }, rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const OFF = PARTS.map((p, i) => { const from = [null, 0, 1, 0, 3, 4, 1, 6][i]; return from === null ? [0, 0, 0] : p.pivot.map((v, j) => v - PARTS[from].pivot[j]); }); // from the part above

/* The skeleton in the picture. sim gives the angles seen from the side; the rest is what a side view cannot
   know: hips that sway over the standing foot and turn with the stride, shoulders that turn against them, and
   where the head looks. out: 2 × 8 bones of 12 numbers, in world units */
export function bones(out, { q, x, z, dir, base = 0, lean = 0, sway = 0, turn = 0, look = [0, 0], spread = 0 }) {
  const c = Math.cos(dir), s = Math.sin(dir), W = [c, s, 0, 0, 0, 1, s, -c, 0]; // rows of world x, y, z in the robot's axes
  const all = mul(rx(-lean), [1, 0, 0, 0, 1, 0, 0, 0, 1]), put = (side, i, m, p) => { const M = mul(W, m), P = app(W, p), o = (side * N + i) * 12; for (let r = 0; r < 3; r++) { out[o + r * 4] = M[r * 3] * S; out[o + r * 4 + 1] = M[r * 3 + 1] * S; out[o + r * 4 + 2] = M[r * 3 + 2] * S; } out[o + 3] = P[0] * S + x; out[o + 7] = P[1] * S + base; out[o + 11] = P[2] * S + z; };
  const hips = mul(all, mul(mul(rz(turn), rx(sway * 0.9)), ry(-q[2]))), p0 = app(all, [0, sway * 0.32, q[1]]);
  const chest = mul(all, mul(mul(rz(-turn * 1.1), rx(-sway * 0.5)), ry(-q[2] - 0.02))), p1 = add(p0, app(hips, OFF[1])), head = mul(chest, mul(rz(look[0]), ry(look[1]))), neck = [0.005, 0, 0.30];
  for (let side = 0; side < 2; side++) {
    const e = side ? -1 : 1, L = side ? 4 : 1, U = side ? 9 : 7, m = (v) => [v[0], v[1] * e, v[2]];
    put(side, 0, hips, p0); put(side, 1, chest, p1); put(side, 2, head, add(p1, add(app(chest, neck), app(head, neck.map((v) => -v)))));
    const out1 = mul(all, mul(rz(turn * 0.35), rx(e * (0.035 - spread * 0.3)))), t = mul(out1, ry(-q[2 + L])), a = add(p0, app(hips, m(OFF[3]))); put(side, 3, t, a);
    const k = mul(out1, ry(-q[3 + L])), b = add(a, app(t, m(OFF[4]))); put(side, 4, k, b); put(side, 5, mul(mul(all, rz(e * 0.10 + turn * 0.2)), ry(-q[4 + L])), add(b, app(k, m(OFF[5]))));
    const arm = mul(all, mul(rz(-turn * 1.1), rx(e * spread * 0.8))), ua = mul(arm, ry(-q[2 + U])), h = add(p1, app(chest, m(OFF[6]))); put(side, 6, ua, h); put(side, 7, mul(mul(arm, rz(-e * 0.16)), ry(-q[3 + U])), add(h, app(ua, m(OFF[7]))));
  }
}

export async function createFigure({ gl, url }) {
  const buf = await fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }), { vertices, indices, scale } = data.mesh;
  const lit = program(gl, VS, FS), dim = program(gl, DVS, DFS), vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, vertices * 12), gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, vertices * 12, indices * 2), gl.STATIC_DRAW);
  const vao = (prog) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); for (const [name, n, type, norm1, off] of [['p', 3, gl.SHORT, true, 0], ['m', 1, gl.SHORT, false, 6], ['n', 2, gl.BYTE, true, 8], ['ao', 1, gl.UNSIGNED_BYTE, true, 10], ['part', 1, gl.UNSIGNED_BYTE, false, 11]]) { const l = gl.getAttribLocation(prog.p, name); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, type, norm1, 12, off); } gl.bindVertexArray(null); return v; };
  const litV = vao(lit), dimV = vao(dim), T = 512, tex = gl.createTexture(), fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, T * 4, T * 2);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const limbs = PARTS[LIMB].first * 2, whoU = new Float32Array(TILES * 4); let sa = [1, 0, 0], sb = [0, 1, 0], n = 0;
  // both sides of one robot: the trunk and the left limbs, then the right limbs as their mirror image
  function body(U, r) {
    gl.uniform4f(U.root, r.x, r.heat || 0, r.z, r.base); gl.uniform3f(U.lie, r.tilt, -Math.sin(r.dir), Math.cos(r.dir)); gl.uniform1f(U.scale, scale);
    gl.uniform1f(U.side, 1); gl.uniform4fv(U.B, r.bones.subarray(0, N * 12)); gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0);
    gl.uniform1f(U.side, -1); gl.uniform4fv(U.B, r.bones.subarray(N * 12)); gl.drawElements(gl.TRIANGLES, indices - limbs / 2, gl.UNSIGNED_SHORT, limbs);
  }
  return {
    // robots: { bones, x, z, base (the ground there), dir, tilt (slope across), mid (height of its middle), awake, sure, dust, dusk: [feet, head] }
    shadows(robots, sun) {
      n = Math.min(TILES, robots.length); sa = norm(cross(sun, [0, 1, 0])); sb = cross(sa, sun); whoU.fill(0); robots.slice(0, n).forEach((r, i) => whoU.set([r.x, r.mid, r.z, r.awake], i * 4));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, T * 4, T * 2); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      const { p, U } = dim; gl.useProgram(p); gl.bindVertexArray(dimV); gl.uniform3f(U.sa, ...sa); gl.uniform3f(U.sb, ...sb); gl.uniform3f(U.sun, ...sun);
      robots.slice(0, n).forEach((r, i) => { gl.viewport((i % 4) * T, (i >> 2) * T, T, T); gl.enable(gl.SCISSOR_TEST); gl.scissor((i % 4) * T, (i >> 2) * T, T, T); gl.uniform3f(U.at, r.x, r.mid, r.z); body({ ...U, B: U['B[0]'] }, r); });
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    // hand the shadows to any program that has SHADE in it
    lend(U, unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.veils, unit); gl.uniform4fv(U['who[0]'] || U.who, whoU); gl.uniform3f(U.sa, ...sa); gl.uniform3f(U.sb, ...sb); gl.uniform1i(U.crowd, n); gl.activeTexture(gl.TEXTURE0); },
    draw(robots, cam, t, { sun, moon, expo, glow, lamp, size }) {
      if (!robots.length) return; const U = aim(gl, lit, cam, t); this.lend(U, 2); gl.bindVertexArray(litV); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform3f(U.sun, ...sun); gl.uniform1f(U.moon, moon); gl.uniform1f(U.expo, expo); gl.uniform4fv(U['glow[0]'], glow); gl.uniform4f(U.lamp, ...lamp); gl.uniform2f(U.R, ...size);
      for (const r of robots) { gl.uniform4f(U.life, r.awake, r.sure, r.dust, r.power); gl.uniform2f(U.dusk, ...r.dusk); body({ ...U, B: U['B[0]'] }, r); }
      gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    },
  };
}
