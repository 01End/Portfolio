// ------------------------------------------------------------------
// What is thrown up and what is left behind: sparks, sand and prints, drawn on the
// GPU from two ring buffers. The horses (herd.js) and the robots (robots.js) share it,
// with the camera and the small WebGL helpers both of them use.
// ------------------------------------------------------------------
export const FAR = 60; // depth range shared with the sand

export const CAM = `uniform vec3 eye,cr,cu,cf; uniform vec4 lens; // lens: fov, aspect, pixels per half height, brightness
vec4 see(vec3 p, out float z){ vec3 v=p-eye; z=dot(v,cf); return vec4(dot(v,cr)*lens.x/lens.y,dot(v,cu)*lens.x,(z/${FAR}.*2.-1.)*z,z); }
float air(float z){ return exp(-pow(z*.034,2.2)); }`;
export const DOT = `#version 300 es
precision mediump float; in vec4 c; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float a=max(0.,1.-dot(p,p)); o=vec4(c.rgb*a*a,0.); }`;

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
precision highp float; in vec2 q; in vec4 at; in vec4 dir; uniform float t,size,life;
${CAM}
out vec3 u;
void main(){ float a=t-at.w; vec3 n=normalize(vec3(-dir.z,1.,-dir.w)); vec3 f=normalize(vec3(dir.x,dir.x*dir.z+dir.y*dir.w,dir.y)); vec3 r=cross(f,n); float z; gl_Position=see(at.xyz+n*.02+(f*q.y+r*q.x)*size,z); gl_Position.z-=.0006*z; u=vec3(q,a); if(a<0.||a>life||z<.2) gl_Position=vec4(9.,9.,9.,1.); }`;
const PRINT_FS = `#version 300 es
precision highp float; in vec3 u; uniform vec4 lens; out vec4 o;
void main(){ float r=length(u.xy*vec2(1.12,1.)); float hoof=smoothstep(.66,.42,r)*(.35+.65*smoothstep(.12,.40,r))*smoothstep(-.62,-.30,u.y+abs(u.x)*.4); float k=u.z/11.; vec3 c=mix(mix(vec3(1.,.80,.60),vec3(.80,.20,.08),smoothstep(0.,.05,k)),vec3(.20,.018,.01),smoothstep(.05,.45,k)); o=vec4((c*hoof*.8+c*.20*max(0.,1.-r))*(1.-k)*lens.w,0.); }`;

// a robot's sole, pressed softly into the sand: narrow, wider at the toes
const SOLE_FS = `#version 300 es
precision highp float; in vec3 u; uniform vec4 lens; out vec4 o;
void main(){ vec2 p=u.xy*vec2(2.3,1.); float d=length(vec2(p.x,p.y-clamp(p.y,-.52,.48)))-mix(.34,.44,smoothstep(-.5,.5,p.y)); o=vec4(0.,0.,0.,smoothstep(.06,-.26,d)*.30*(1.-smoothstep(35.,60.,u.z))); }`;

export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const U = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); U[name] = gl.getUniformLocation(p, name); }
  return { p, U };
}
// a vertex array over one buffer: [name, size, offset], all floats
export function mesh(gl, prog, data, stride, attrs, step = 0) {
  const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  for (const [name, size, off] of attrs) { const l = gl.getAttribLocation(prog.p, name); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(l, step); }
  return { vao, buf };
}

const TAU = Math.PI * 2;
// everything shares the camera: where it is, its three axes, its lens
export function aim(gl, { p, U }, cam, t) { gl.useProgram(p); gl.uniform3f(U.eye, ...cam.eye); gl.uniform3f(U.cr, ...cam.r); gl.uniform3f(U.cu, ...cam.u); gl.uniform3f(U.cf, ...cam.f); gl.uniform4f(U.lens, cam.fov, cam.aspect, cam.px, cam.bright); if (U.t) gl.uniform1f(U.t, t); return U; }

// soles: prints are pressed in and stay dark; otherwise they glow and cool
export function createDust({ gl, land, soles = false }) {
  const SP = 3072, PR = 420, sparkP = program(gl, SPARK_VS, DOT), printP = program(gl, PRINT_VS, soles ? SOLE_FS : PRINT_FS);
  const sparks = new Float32Array(SP * 9).fill(-99), sparkM = mesh(gl, sparkP, sparks, 9, [['p0', 4, 0], ['v0', 4, 4], ['kind', 1, 8]]);
  const prints = new Float32Array(PR * 8).fill(-99), printM = mesh(gl, printP, prints, 8, [['at', 4, 0], ['dir', 4, 4]], 1);
  { const l = gl.getAttribLocation(printP.p, 'q'); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); }
  gl.bindVertexArray(null); let sN = 0, pN = 0, s0 = 0, p0 = 0;
  function upload(m, arr, stride, from, n, cap) { // a ring buffer: write what is new, in one or two pieces
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    const a = Math.min(n, cap - from); gl.bufferSubData(gl.ARRAY_BUFFER, from * stride * 4, arr, from * stride, a * stride);
    if (n > a) gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr, 0, (n - a) * stride);
  }
  const api = {
    spark(x, y, z, vx, vy, vz, life, kind, t) { sparks.set([x, y, z, t, vx, vy, vz, life, kind], (sN++ % SP) * 9); },
    print(x, z, c, s, t) { const y = land(x, z), e = 0.05; prints.set([x, y, z, t, c, s, (land(x + e, z) - y) / e, (land(x, z + e) - y) / e], (pN++ % PR) * 8); },
    burst(x, z, t, power = 1) { // sand and embers thrown up by an impact
      const y = land(x, z);
      for (let i = 0; i < 620 * power; i++) { const a = Math.random() * TAU, k = Math.random(), v = (0.4 + 2.7 * k) * (0.6 + 0.4 * power); api.spark(x, y + 0.05, z, Math.cos(a) * v, (1 + Math.random() * 3.6) * (1.25 - k * 0.7), Math.sin(a) * v, 0.8 + Math.random() * 1.5, Math.random() < 0.4 ? 1 : 0, t); }
    },
    // the prints lie under whoever made them, the sparks fly in front; blending is on and depth is read, not written
    drawPrints(cam, t) {
      if (pN !== p0) { const n = Math.min(PR, pN - p0); upload(printM, prints, 8, (pN - n) % PR, n, PR); p0 = pN; } if (!pN) return;
      const U = aim(gl, printP, cam, t); gl.uniform1f(U.size, soles ? 0.24 : 0.12); gl.uniform1f(U.life, soles ? 60 : 11); if (soles) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(printM.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(PR, pN)); gl.blendFunc(gl.ONE, gl.ONE);
    },
    drawSparks(cam, t) {
      if (sN !== s0) { const n = Math.min(SP, sN - s0); upload(sparkM, sparks, 9, (sN - n) % SP, n, SP); s0 = sN; } if (!sN) return;
      aim(gl, sparkP, cam, t); gl.bindVertexArray(sparkM.vao); gl.drawArrays(gl.POINTS, 0, Math.min(SP, sN));
    },
  };
  return api;
}
