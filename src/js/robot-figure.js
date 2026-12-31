// ------------------------------------------------------------------
// How a robot looks. The parts of a real humanoid (scripts/robot_model.py) hung on
// the skeleton that robot-sim.js moves, lit by the moon, the sky, the sand under it
// and whatever burns nearby. Each robot also draws itself once from where the moon
// is, so that it throws a shadow over the sand, the others and itself.
// Behind the dark glass there is a steel skull with two burning eyes, and on the plates
// the maker's name and logo: AK Industries.
// ------------------------------------------------------------------
import { GRADE } from './grade.js';
import data from '../data/robot.json';
import { CAM, aim, mesh, program } from './dust.js';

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
const EYE = [0.0345, 0.0225, 0.405], ER = 0.0098; // the left eye on the head, and how big it is
const VS = `${HEAD}
${CAM}
uniform float scale,close; out vec3 w,N,L,G; out vec3 k; out float Z; // close: how near the camera may come before it is inside
void main(){ L=p*scale; { vec3 q=vec3(n,1.-abs(n.x)-abs(n.y)); if(q.z<0.) q.xy=(1.-abs(q.yx))*vec2(q.x>=0.?1.:-1.,q.y>=0.?1.:-1.); G=q; } w=bend(L); N=turn(); k=vec3(m,ao,part); gl_Position=see(w,Z); if(Z<close) gl_Position=vec4(9.,9.,9.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
in vec3 w,N,L,G; in vec3 k; in float Z; uniform highp float side; uniform sampler2D paint; uniform mat3 skullM; uniform vec3 peek; uniform float unit,part0; uniform vec3 eye; uniform vec4 lens; uniform vec3 sun; uniform float moon,expo,t; uniform vec2 dusk,R; uniform vec4 glow[4]; uniform vec4 lamp; uniform vec4 life; // dusk: moonlight reaching feet and head past the dunes; life: how visible, how much it has learned, dust on it, how bright its light is
uniform vec4 root; out vec4 o;
${GRADE}
${SHADE}
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 around(vec3 d,float rough,float lit){ // what there is to reflect: a dark sky, brighter over the moon, and the sand
  float up=max(d.y,0.); vec3 sky=mix(vec3(.105,.115,.140),vec3(.010,.012,.018),1.-exp(-up*2.6)); float g=max(dot(normalize(d+vec3(0,.12,0)),normalize(vec3(sun.x,.10,sun.z))),0.); sky+=moon*vec3(.40,.39,.37)*pow(g,mix(26.,5.,rough))*exp(-up*2.5);
  vec3 sand=vec3(.80,.78,.75)*(.028+.26*moon*lit)*mix(1.,.45,max(-d.y,0.)); return mix(sand,sky,smoothstep(-.05-rough*.55,.05+rough*.55,d.y)); }
// ---- the head, in its own metres: x ahead, y left (both halves are the same), z up
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
float blend(float a,float b,float r){ float h=max(r-abs(a-b),0.)/r; return min(a,b)-h*h*r*.25; }
float carve(float a,float b,float r){ return -blend(-a,b,r); }
float egg(vec3 p,vec3 r){ float a=length(p/r); return a*(a-1.)/length(p/(r*r)); }
const vec3 EYE=vec3(${EYE.join()}); const float ER=${ER};
float bone(vec3 p){
  float d=egg(p-vec3(-.004,0.,.420),vec3(.050,.049,.050)); d=blend(d,egg(p-vec3(.010,0.,.378),vec3(.035,.031,.040)),.014);
  d=blend(d,cap(p,vec3(.0470,.0040,.4095),vec3(.0345,.0400,.4235),.0060),.006); // the brow, lower in the middle
  d=blend(d,cap(p,vec3(.0385,.0170,.3875),vec3(.0190,.0430,.3985),.0042),.006); // the cheek
  d=blend(d,cap(p,vec3(.0450,0.,.4110),vec3(.0465,0.,.3960),.0034),.006); // the bridge
  d=carve(d,length((p-vec3(.0455,.0225,.4045))*vec3(.8,1.,1.05))-.0132,.004); // the sockets
  d=carve(d,egg(p-vec3(.0460,.0030,.3850),vec3(.010,.0036,.0066)),.003); // the nose
  d=carve(d,cap(p,vec3(.0330,.0330,.3700),vec3(.0400,.0260,.3780),.0062),.004); // hollow under the cheek
  float s=.0044, i=min(floor(p.y/s),3.); vec3 q=vec3(p.x-(.0405-p.y*p.y*15.),p.y-(i+.5)*s,abs(p.z-.3615)-.0031); vec3 b=abs(q)-vec3(.0026,.0012,.0021); d=min(d,length(max(b,0.))+min(max(b.x,max(b.y,b.z)),0.)-.0004); // teeth
  d=min(d,cap(p,vec3(.0250,.0355,.3500),vec3(.0265,.0365,.3900),.0021)); // the rod that moves the jaw
  return d;
}
float barrel(vec3 p){ vec3 e=p-EYE; return max(length(e.yz)-ER,abs(e.x)-.0075)-.0006; }
vec3 inside(vec3 o0,vec3 d,float lit,float shine){
  float t0=0.,hit=0.; vec3 p; for(int i=0;i<56;i++){ p=o0+d*t0; vec3 m=vec3(p.x,abs(p.y),p.z); float b=bone(m),c=barrel(m), q=min(b,c); if(q<.00012){ hit=b<c?1.:2.; break; } t0+=q*.86; if(t0>.085) break; }
  if(hit<.5) return vec3(0.); vec3 m=vec3(p.x,abs(p.y),p.z), dm=vec3(d.x,p.y<0.?-d.y:d.y,d.z); vec3 red=vec3(1.,.055,.018);
  vec3 e=m-EYE; float rho=length(e.yz)/ER;
  if(hit>1.5&&e.x>.0062){ // looking into the eye
    float px=fwidth(rho), fine=smoothstep(.16,.03,px), an=atan(e.z,p.y<0.?-e.y:e.y);
    vec3 c=vec3(0.); vec2 q=e.yz+dm.yz*(.0032/max(-dm.x,.2)); float r=length(q)/ER, qa=atan(q.y,q.x), open=.27;
    float tw=qa+r*1.5, bl=abs(fract(tw/6.2832*8.)-.5)*2.; float leaf=mix(1.,(.35+.65*bl)*smoothstep(1.,.93,bl),fine); // the blades
    c=red*(exp(-max(r-open,0.)*5.5)*.55*leaf+smoothstep(open+max(px,.02),open-max(px,.02),r)*1.4)+vec3(1.,.42,.28)*exp(-r*r*46.)*2.2;
    if(rho>.60){ float ring=smoothstep(.60,.60+px+.01,rho); vec3 k0=vec3(.010)+red*.05*exp(-(rho-.6)*9.); k0+=fine*.020*pow(.5+.5*cos(rho*170.),4.); float ink=texture(paint,vec2(fract(.5-an/6.2832),mix(.985,.890,clamp((rho-.665)/.15,0.,1.)))).r*step(.665,rho)*step(rho,.815); k0+=vec3(.75,.72,.68)*ink*.55*fine; c=mix(c,k0,ring); }
    if(rho>.88){ float u=(rho-.94)/.075; vec3 nb=normalize(vec3(1.,e.yz/max(length(e.yz),1e-5)*u*2.4)); nb.y=p.y<0.?-nb.y:nb.y; vec3 rr=reflect(d,nb); c=mix(c,around(skullM*rr,.14,lit)*1.05+red*.025,smoothstep(.88,.90,rho)); }
    return c*vec3(shine,shine,shine)+vec3(.0); }
  vec2 h=vec2(.0006,0.); vec3 n=hit>1.5?vec3(.0,normalize(e.yz)):normalize(vec3(bone(m+h.xyy)-bone(m-h.xyy),bone(m+h.yxy)-bone(m-h.yxy),bone(m+h.yyx)-bone(m-h.yyx)));
  float ao=clamp(bone(m+n*.004)/.004,0.,1.)*.6+clamp(bone(m+n*.010)/.010,0.,1.)*.4; vec3 col=vec3(0.), r=reflect(dm,n);
  vec3 b=EYE+vec3(.013,0.,0.)-m; float bd=dot(b,b); vec3 bl=b/sqrt(bd); col+=red*shine*(max(dot(n,bl),0.)*.12+pow(max(dot(r,bl),0.),12.)*.8)*.00020/(bd+.00009)*smoothstep(.366,.380,m.z); // the eyes light the steel round them
  if(p.y<0.){ n.y=-n.y; r.y=-r.y; } vec3 sky=around(skullM*r,.16,lit); float hot=pow(max(dot(skullM*r,normalize(vec3(sun.x,.42,sun.z))),0.),26.); col+=(sky*(.04+.62*smoothstep(.05,.20,sky.g))+hot*vec3(.55,.56,.6)*(.3+.7*lit))*ao*ao; return col;
}
void main(){
  vec3 v=normalize(eye-w), g=normalize(G), n=normalize(N); float dark=max(step(.5,k.x),step(1.5,k.z)*step(k.z,2.5)), glass=0., edge=1.;
  // one smooth piece of glass over the face, whatever the parts behind it do: where the line of sight meets it
  vec3 see0=vec3(0.),into=normalize(L-peek); float rim=0.; if(k.z>1.5&&k.z<2.5&&into.x<-.05){
    float A=12.5*into.y*into.y, B=into.x-.14*into.z+25.*peek.y*into.y, C=peek.x-.0475-.14*(peek.z-.35)+12.5*peek.y*peek.y, q0=B*B-4.*A*C;
    if(q0>0.){ float s0=2.*C/(-B+sqrt(q0)); see0=peek+into*s0; if(s0>0.&&s0<length(L-peek)+.034){ vec2 q=vec2(abs(see0.y)-mix(.0145,.0425,smoothstep(.350,.414,see0.z))+.006,abs(see0.z-.3925)-.0420+.006); edge=length(max(q,0.))+min(max(q.x,q.y),0.)-.006; if(edge<.0210){ dark=1.; glass=step(edge,.0045); rim=1.; n=normalize(skullM*normalize(vec3(1.,25.*see0.y*.55,-.14+(see0.z-.40)*2.))); } } } }
  if(dot(n,v)<0.) n=normalize(n-1.02*dot(n,v)*v); float nv=max(dot(n,v),.02), ao=rim>.5?mix(.55,1.,glass):k.y*k.y*(1.25-.25*k.y);
  // polished steel and black polymer; the face is glass
  vec3 base=mix(vec3(.095,.098,.105),vec3(.022,.023,.026),dark); float rough=mix(.23,.40,dark); vec3 f0=mix(vec3(.60,.61,.64),vec3(.045),dark);
  vec3 L0=rim>.5?see0:L; float wear=noise(L0.xz*46.+L0.y*31.)*.5+noise(L0.zy*170.)*.5; rough+=(wear-.5)*.10;
  // stencilled on: the name on the chest and the back, a number on the arms
  vec2 at=vec2(-1.); float ink=0.,spot=0.; int pt=int(k.z+.5);
  if(pt==1&&abs(g.x)>.55){ vec2 q=vec2(g.x>0.?L.y:-L.y,L.z-.196)/vec2(.156,.0975)+.5; if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))) at=vec2(q.x*.625,(1.-q.y)*.78125); }
  if(pt==6&&g.y>.55){ vec2 q=vec2(-side*(L.x-.004),L.z+.075)/vec2(.052,.0271)+.5; if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))) at=vec2(.625+(mod(unit,2.)+q.x)*.1875,(floor(unit*.5)+1.-q.y)*.1953); }
  { vec2 a=at.x<0.?vec2(0.):at; vec4 m=textureGrad(paint,a,dFdx(L.y+L.x)*vec2(4.,0.),dFdy(L.z)*vec2(0.,6.2)); if(at.x>=0.){ ink=m.r*smoothstep(.10,.20,wear+.12*noise(L.yz*30.)); spot=m.g; } }
  base=mix(base,vec3(.80,.79,.76),ink); f0=mix(f0,vec3(.04),ink); rough=mix(rough,.55,ink); base=mix(base,vec3(.45,.010,.004),spot); f0=mix(f0,vec3(.05),spot);
  // sand sticks to what faces up and to the legs
  float dust=clamp(life.z*(.35+.65*wear)*(smoothstep(.1,.9,n.y)*.55+smoothstep(.75,.0,w.y-root.w)*.55),0.,.75); base=mix(base,vec3(.50,.48,.45),dust); rough=mix(rough,.85,dust); f0=mix(f0,vec3(.04),dust); if(glass>.5){ base=vec3(.004); rough=.07; f0=vec3(.06); }
  float high=clamp((w.y-root.w)/3.,0.,1.), reach=mix(dusk.x,dusk.y,high)*moon, sh=veil(w+n*.012,sun,.030)*reach;
  vec3 h=normalize(v+sun); float nl=max(dot(n,sun),0.), nh=max(dot(n,h),0.), vh=max(dot(v,h),0.), a=rough*rough, a2=a*a, D=a2/(3.1416*pow(nh*nh*(a2-1.)+1.,2.)), K=(rough+1.)*(rough+1.)/8., Vis=1./(4.*(nl*(1.-K)+K)*(nv*(1.-K)+K)); vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
  vec3 col=(base*.80+min(D*Vis*F,vec3(5.)))*nl*sh*vec3(1.,.98,.95)*2.7;
  vec3 r=reflect(-v,n), Fe=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.); float occ=clamp(pow(nv+ao,2.*rough+.3)-1.+ao,0.,1.);
  vec3 amb=mix(vec3(.80,.78,.75)*(.030+.17*reach),vec3(.060,.066,.084),smoothstep(-.8,.7,n.y)); col+=base*amb*ao*(1.25+2.6*ink)+around(r,rough,reach)*Fe*occ*1.5;
  col+=moon*(base*.5+f0*.5)*pow(1.-nv,2.5)*smoothstep(-.2,.9,dot(n,normalize(vec3(sun.x,.35,sun.z))))*ao*.62; // the bright sky over the moon catches every edge that faces it
  for(int i=0;i<4;i++){ if(glow[i].w==0.) continue; vec3 b=glow[i].xyz-w; float bd=dot(b,b); vec3 bl=b/sqrt(bd); float bn=max(dot(n,bl),0.); vec3 bh=normalize(bl+v); vec3 c=glow[i].w>0.?vec3(1.,.36,.16):vec3(1.,.80,.60); float p=abs(glow[i].w)/(bd+.35); col+=p*c*(base*bn*.55+f0*pow(max(dot(n,bh),0.),min(60.,2./a2))*bn*1.6)*ao; }
  if(lamp.w>.004){ vec3 b=lamp.xyz-w; float bd=dot(b,b); vec3 bl=b/sqrt(bd); float bn=max(dot(n,bl),0.); col+=lamp.w*9./(bd+5.)*mix(vec3(1.,.5,.24),vec3(1.,.86,.72),.6)*(base*bn+f0*pow(max(dot(n,normalize(bl+v)),0.),min(60.,2./a2))*bn*3.)*ao; }
  if(root.y>.01){ float e=smoothstep(1.02-.42*root.y,1.25,noise(L.xz*7.+L.y*5.)*.62+wear*.38+.22*smoothstep(.3,-.7,n.y)); col=col*(1.-.45*root.y)+root.y*root.y*mix(vec3(1.,.10,.015),vec3(1.,.52,.20),e)*(.035+2.6*e*e)*(.3+.7*ao); } // still glowing from the way down
  col+=vec3(1.,.05,.015)*spot*life.w*1.5; // the red dot of the logo is a lamp
  if(glass>.5&&edge<0.) col+=inside(see0,into,reach,life.w)*smoothstep(0.,-.0065,edge);
  float fg=1.-exp(-pow(Z*.036,2.2)); col=mix(col,vec3(.030,.033,.040),fg);
  col*=expo; col=min(col*(1.+col*.16)/(1.+col),1.); col=mix(col,col*col*(3.-2.*col)*1.25,.55); col=pow(max(col,0.),vec3(1./2.2)); vec2 q=gl_FragCoord.xy/R-.5; col*=1.-dot(q,q)*.45; col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)/190.;
  o=vec4(grade(min(col,1.)),1.)*life.x;
}`;
// what the eyes throw into the lens of the camera
const GVS = `#version 300 es
precision highp float; in vec4 a; in float k; ${CAM}
out float c; void main(){ float z; gl_Position=see(a.xyz,z); gl_Position.z-=.004*z; float px=lens.z*lens.x/max(z,.1)*a.w; gl_PointSize=clamp(px,3.,220.); c=k*min(1.,px*px/9.)*air(z); if(z<.3||k<=0.) gl_Position=vec4(9.,9.,9.,1.); }`;
const GFS = `#version 300 es
precision highp float; in float c; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p), e=max(0.,1.-r); o=vec4((vec3(1.,.30,.08)*(e*e*e*.55+.010/(r*r+.012)*e)+vec3(1.,.75,.65)*exp(-r*r*140.)*.8)*c,0.); }`;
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
export function bones(out, { q, x, z, dir, base = 0, lean = 0, sway = 0, turn = 0, look = [0, 0], spread = 0, act = null }) {
  const c = Math.cos(dir), s = Math.sin(dir), W = [c, s, 0, 0, 0, 1, s, -c, 0], put = (side, i, m, p) => { const M = mul(W, m), P = app(W, p), o = (side * N + i) * 12; for (let r = 0; r < 3; r++) { out[o + r * 4] = M[r * 3] * S; out[o + r * 4 + 1] = M[r * 3 + 1] * S; out[o + r * 4 + 2] = M[r * 3 + 2] * S; } out[o + 3] = P[0] * S + x; out[o + 7] = P[1] * S + base; out[o + 11] = P[2] * S + z; }; // W: rows of world x, y, z in the robot's axes
  const w = act ? act.k : 0, to = (a, b) => a + (b - a) * w, { all, hips, p0, chest, p1, shoulder } = joints(q, act, { lean, sway, turn }), head = mul(chest, mul(rz(look[0]), ry(look[1]))), neck = [0.005, 0, 0.30];
  for (let side = 0; side < 2; side++) {
    const e = side ? -1 : 1, L = side ? 4 : 1, U = side ? 9 : 7, m = (v) => [v[0], v[1] * e, v[2]];
    put(side, 0, hips, p0); put(side, 1, chest, p1); put(side, 2, head, add(p1, add(app(chest, neck), app(head, neck.map((v) => -v)))));
    const out1 = mul(all, mul(rz(turn * 0.35), rx(e * to(0.035 - spread * 0.3, act?.legs[side] ?? 0)))), t = mul(out1, ry(-q[2 + L])), a = add(p0, app(hips, m(OFF[3]))); put(side, 3, t, a);
    const k = mul(out1, ry(-q[3 + L])), b = add(a, app(t, m(OFF[4]))); put(side, 4, k, b); put(side, 5, mul(mul(all, rz(e * 0.10 + turn * 0.2)), ry(-q[4 + L])), add(b, app(k, m(OFF[5]))));
    const arm = mul(all, mul(rz(-turn * 1.1), rx(e * to(spread * 0.8, act?.arms[side] ?? 0)))), ua = mul(arm, ry(-q[2 + U])), h = shoulder(side); put(side, 6, ua, h); put(side, 7, mul(mul(arm, rz(-e * 0.16 * (1 - w))), ry(-q[3 + U])), add(h, app(ua, m(OFF[7]))));
  }
}
// the trunk, and what hangs from it. act: a staged pose (landing.js) lays a bend, a twist and a tilt over it, as far as act.k says
export function joints(q, act, { lean = 0, sway = 0, turn = 0 } = {}) {
  const w = act ? act.k : 0, { bend = 0, twist = 0, roll = 0, tip = 0 } = act || {}, all = rx(-lean - tip * w), hips = mul(all, mul(mul(rz(turn), rx(sway * 0.9)), ry(-q[2]))), p0 = app(rx(-lean), [act ? q[0] : 0, sway * 0.32, q[1]]);
  const chest = mul(all, mul(mul(rz(-turn * 1.1 + twist * w), rx(-sway * 0.5 + roll * w)), ry(-q[2] - bend * w - 0.02))), p1 = add(p0, app(hips, OFF[1]));
  return { all, hips, p0, chest, p1, shoulder: (side) => add(p1, app(chest, [OFF[6][0], side ? -OFF[6][1] : OFF[6][1], OFF[6][2]])) };
}

// what is stencilled on them: the logo over the name, the numbers 01 to 08, and what is engraved round the eyes. Red channel: white paint; green: the red dot
async function stencil(logo) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 2048; c.height = 1024; x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 1024);
  const svg = await fetch(logo).then((r) => r.text()).catch(() => ''), d = svg.match(/ d="([^"]+)"/)?.[1], o = svg.match(/cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/), face = (px, w = 700) => `${w} ${px}px "Google Sans Flex Variable", Arial, sans-serif`;
  await document.fonts?.load(face(80), 'AK').catch(() => {});
  if (d) { x.save(); x.translate(640 - 82 * 5.4, 44); x.scale(5.4, 5.4); x.fillStyle = '#f00'; x.fill(new Path2D(d)); if (o) { x.fillStyle = '#0f0'; x.beginPath(); x.arc(+o[1], +o[2], +o[3], 0, 7); x.fill(); } x.restore(); }
  const fit = (text, cx, cy, px, wide, w) => { x.font = face(px, w); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#f00'; if ('letterSpacing' in x) { x.letterSpacing = '0px'; const n0 = x.measureText(text).width; x.letterSpacing = `${Math.max(0, (wide - n0) / text.length)}px`; } x.fillText(text, cx, cy); };
  fit('AK INDUSTRIES', 644, 716, 122, 1070, 700);
  for (let i = 0; i < 8; i++) fit(`0${i + 1}`, 1280 + 384 * (i % 2) + 192, 200 * (i >> 1) + 166, 178, 240, 700);
  if ('letterSpacing' in x) x.letterSpacing = '10px'; x.font = face(84, 600); x.textAlign = 'center'; ['AK INDUSTRIES', '28 \u00d7 28'].forEach((t, i) => x.fillText(t, 512 + 1024 * i, 992));
  return c;
}

// a black lining a little behind the glass, so that the night does not show through the gaps in the helmet
function lining(scale, first) {
  const V = [], I = [], wide = [0.028, 0.029, 0.036, 0.043, 0.0475, 0.05, 0.0525, 0.0535, 0.0545, 0.0535, 0.047], ROWS = wide.length, COLS = 15; // half the helmet's width, from the chin up
  wide.forEach((w, r) => { const z = 0.334 + r * 0.0126, x = 0.0355 + 0.14 * (z - 0.35); for (let c = -1; c < COLS - 1; c++) { const f = Math.max(-1, Math.min(1, (c / (COLS - 3)) * 2 - 1)), side = c < 0 || c > COLS - 3; V.push(side ? [0.055, f * (w - 0.001), z] : [x + (0.026 - x) * f * f, f * w, z]); } }); // and forward along its sides
  for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c; I.push(a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS); }
  const D = new DataView(new ArrayBuffer(V.length * 12)); V.forEach((v, i) => { v.forEach((x, j) => D.setInt16(i * 12 + j * 2, Math.round((x / scale) * 32767), true)); D.setInt16(i * 12 + 6, 1, true); D.setInt8(i * 12 + 8, 127); D.setUint8(i * 12 + 10, 120); D.setUint8(i * 12 + 11, 2); });
  return { bytes: new Uint8Array(D.buffer), index: Uint16Array.from(I, (i) => i + first) };
}

export async function createFigure({ gl, url, logo }) {
  const [buf, sheet] = await Promise.all([fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }), stencil(logo)]), { vertices, indices, scale } = data.mesh;
  const paint = gl.createTexture(), fine = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(gl.TEXTURE_2D, paint); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D); if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  const lit = program(gl, VS, FS), dim = program(gl, DVS, DFS), vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); const back = lining(scale, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, vertices * 12 + back.bytes.length, gl.STATIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(buf, 0, vertices * 12)); gl.bufferSubData(gl.ARRAY_BUFFER, vertices * 12, back.bytes);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices * 2 + back.index.byteLength, gl.STATIC_DRAW); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, new Uint8Array(buf, vertices * 12, indices * 2)); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, indices * 2, back.index);
  const vao = (prog) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); for (const [name, n, type, norm1, off] of [['p', 3, gl.SHORT, true, 0], ['m', 1, gl.SHORT, false, 6], ['n', 2, gl.BYTE, true, 8], ['ao', 1, gl.UNSIGNED_BYTE, true, 10], ['part', 1, gl.UNSIGNED_BYTE, false, 11]]) { const l = gl.getAttribLocation(prog.p, name); if (l < 0) continue; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, type, norm1, 12, off); } gl.bindVertexArray(null); return v; };
  const litV = vao(lit), dimV = vao(dim), T = 512, tex = gl.createTexture(), fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, T * 4, T * 2);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const flare = program(gl, GVS, GFS), eyes = new Float32Array(TILES * 10), eyeM = mesh(gl, flare, eyes, 5, [['a', 4, 0], ['k', 1, 4]]);
  const limbs = PARTS[LIMB].first * 2, whoU = new Float32Array(TILES * 4); let sa = [1, 0, 0], sb = [0, 1, 0], n = 0;
  // both sides of one robot: the trunk and the left limbs, then the right limbs as their mirror image
  function body(U, r) {
    gl.uniform4f(U.root, r.x, r.heat || 0, r.z, r.base); gl.uniform3f(U.lie, r.tilt, -Math.sin(r.dir), Math.cos(r.dir)); gl.uniform1f(U.scale, scale);
    gl.uniform1f(U.side, 1); gl.uniform4fv(U.B, r.bones.subarray(0, N * 12)); gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0); gl.drawElements(gl.TRIANGLES, back.index.length, gl.UNSIGNED_SHORT, indices * 2);
    gl.uniform1f(U.side, -1); gl.uniform4fv(U.B, r.bones.subarray(N * 12)); gl.drawElements(gl.TRIANGLES, indices - limbs / 2, gl.UNSIGNED_SHORT, limbs);
  }
  // a point on the head, in the world; and the way the face points
  const onHead = (b, [x, y, z]) => [0, 1, 2].map((r) => { const o = 24 + r * 4; return b[o] * x + b[o + 1] * y + b[o + 2] * z + b[o + 3]; });
  return {
    // the eye you can go in through: its middle, its size, and the way it looks
    eye(r) { const at = onHead(r.bones, [EYE[0] + 0.0075, EYE[1], EYE[2]]), b = r.bones; return { at, size: ER * S, face: [b[24] / S, b[28] / S, b[32] / S], chest: [0, 1, 2].map((i) => { const o = 12 + i * 4; return b[o] * 0.08 + b[o + 2] * 0.215 + b[o + 3]; }) }; },
    flares(robots, cam, t) {
      eyes.fill(0); robots.slice(0, TILES).forEach((r, i) => { const b = r.bones, F = [b[24] / S, b[28] / S, b[32] / S];
        for (let e = 0; e < 2; e++) { const p = onHead(b, [0.052, e ? -EYE[1] : EYE[1], EYE[2]]), d = cam.eye.map((v, j) => v - p[j]), m = Math.hypot(...d), f = Math.max(0, (F[0] * d[0] + F[1] * d[1] + F[2] * d[2]) / m); eyes.set([...p, 0.17, f ** 1.5 * r.power * r.awake * (0.25 + 0.75 * Math.min(1, Math.max(0, (m - 1.2) / 4)))], (i * 2 + e) * 5); } });
      aim(gl, flare, cam, t); gl.bindVertexArray(eyeM.vao); gl.bindBuffer(gl.ARRAY_BUFFER, eyeM.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, eyes); gl.drawArrays(gl.POINTS, 0, TILES * 2); gl.bindVertexArray(null);
    },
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
    draw(robots, cam, t, { sun, moon, expo, glow, lamp, size, near = 0.15, pulse = 0 }) {
      if (!robots.length) return; const U = aim(gl, lit, cam, t); this.lend(U, 2); gl.bindVertexArray(litV); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform3f(U.sun, ...sun); gl.uniform1f(U.moon, moon); gl.uniform1f(U.expo, expo); gl.uniform4fv(U['glow[0]'], glow); gl.uniform4f(U.lamp, ...lamp); gl.uniform2f(U.R, ...size);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, paint); gl.uniform1i(U.paint, 3); gl.activeTexture(gl.TEXTURE0); gl.uniform1f(U.close, near);
      for (const r of robots) { // the camera as the head sees it
        const o = 2 * 12, b = r.bones, D = [cam.eye[0] - b[o + 3], cam.eye[1] - b[o + 7], cam.eye[2] - b[o + 11]], col = (j) => (b[o + j] * D[0] + b[o + 4 + j] * D[1] + b[o + 8 + j] * D[2]) / (S * S);
        gl.uniform3f(U.peek, col(0), col(1), col(2)); gl.uniformMatrix3fv(U.skullM, false, [0, 1, 2].flatMap((j) => [b[o + j] / S, b[o + 4 + j] / S, b[o + 8 + j] / S])); gl.uniform1f(U.unit, r.i || 0);
        gl.uniform4f(U.life, r.awake, r.sure, r.dust, r.power * (1 + 0.4 * pulse)); gl.uniform2f(U.dusk, ...r.dusk); body({ ...U, B: U['B[0]'] }, r); }
      gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    },
  };
}
