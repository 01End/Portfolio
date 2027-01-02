// ------------------------------------------------------------------
// How an eye is drawn. The fur, feathers and lids are pictures rendered
// beforehand (scripts/eyes); everything that moves is worked out here for
// every pixel: the ray from the camera meets the cornea, bends into the
// iris, bounces off into the scene the eye is looking at, and the lids
// slide over it. Light is added up in linear light and only then turned
// into screen colours, which is what makes the picture and the live part
// look like one photograph.
// ------------------------------------------------------------------
export const VERT = `#version 300 es
in vec2 a; out vec2 v; uniform vec4 uRect;
void main(){ v=a; gl_Position=vec4(uRect.xy+a*uRect.zw,0.,1.); }`;

const COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
uniform sampler2D uRef;
uniform float uTime,uShut,uExpo,uGrain; uniform vec2 uMask; uniform vec4 uFade; uniform float uAlpha; uniform float uAspect;
float gM=1.; // a round window, for an eye that is still far away inside another one
float sat(float x){ return clamp(x,0.,1.); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// AgX: how the renderer turns light into screen colours
vec3 agx(vec3 c){
  c=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*max(c,1e-6);
  c=clamp((log2(c)+12.47393)/16.5,0.,1.); vec3 a=c*c,b=a*a;
  c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
  float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.22)); l=dot(c,vec3(.2126,.7152,.0722)); c=l+1.16*(c-l);
  return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*c;
}
// the visitor's own eyelids, and the dark side where the words go
float lids(){ vec2 s=v*2.-1.; float e=(1.-uShut)*1.42-.30*uShut*(1.-s.x*s.x)-.06; return uShut<=.001?1.:smoothstep(0.,.05+.24*uShut*(1.-uShut)*2.,e-abs(s.y+.10*uShut)); }
float dark(){ float a=dot(v-.5,uFade.xy)+.5; return mix(1.,smoothstep(uFade.z,uFade.w,a),step(.001,abs(uFade.x)+abs(uFade.y))); }
void done(vec3 c){
  float k=lids(); c*=uExpo*k; c=agx(c); c=mix(c,max(c,vec3(.0431,.0392,.0353)*1.),1.);
  c+=(hash(gl_FragCoord.xy+fract(uTime)*311.)-.5)*uGrain; o=vec4(clamp(c,0.,1.),1.)*uAlpha*gM;
}`;

const ATLAS = `
uniform sampler2D uAt; uniform vec4 uView; uniform float uLod; uniform vec2 uPar,uLight;
const float N=1./18.;
vec3 raw(vec3 r,vec2 u,float l){ u=clamp(u,vec2(.004),vec2(.996)); return textureLod(uAt,(r.xy+vec2(u.x,1.-u.y)*r.z)*N,l).rgb; }
vec3 lin(vec3 c){ return pow(c,vec3(2.2))*2.5; }
vec3 plate(vec2 p){ return lin(raw(vec3(0.,0.,12.),p*.5+.5,uLod)); }
vec2 crop(vec2 p){ return p/1.2+.5; }
vec3 shutp(vec2 p){ return lin(raw(vec3(12.,0.,6.),crop(p),uLod)); }
float inside(vec2 p){ vec2 c=abs(p)/.6; return step(max(c.x,c.y),.985); }
float hole(vec2 p){ return raw(vec3(12.,6.,6.),crop(p),uLod).g*inside(p); }
float shade(vec2 p){ return lin(raw(vec3(6.,12.,3.),crop(p),max(uLod-1.,0.))).g; }
float depth(vec2 p){ return raw(vec3(6.,15.,3.),p*.5+.5,1.).g; }
float warm(vec2 p){ return raw(vec3(12.,12.,6.),p*.5+.5,max(uLod-1.,0.)).g; }
vec3 lit(vec3 c,float w){ return c*(uLight.x*(1.-w)+uLight.y*w); }
float vig(vec2 p){ return 1.-smoothstep(.66,1.02,length(p)); }
vec2 at(){ vec2 p=uView.xy+(v*2.-1.)*uView.zw; if(uMask.y>0.) gM=1.-smoothstep(uMask.x,uMask.y,length(p)); return p-uPar*(depth(p)-.62); }
// the scene in front of the eye hangs like a picture above the camera
uniform vec4 uCard; uniform float uPow;
vec3 mirror(vec3 P,vec3 r){ if(r.z<.02) return vec3(0.); vec2 h=P.xy+r.xy*((7.5-P.z)/r.z); vec2 u=(h-uCard.xy)/uCard.zw+.5; vec2 f=smoothstep(vec2(0.),vec2(.14),u)*smoothstep(vec2(0.),vec2(.14),1.-u); return pow(texture(uRef,vec2(u.x,1.-u.y)).rgb,vec3(2.2))*4.*uPow*f.x*f.y; }
uniform vec3 uCam; uniform vec2 uGaze;
void ray(vec2 q,out vec3 ro,out vec3 rd){ ro=vec3(uCam.xy,13.); rd=normalize(vec3(q*uCam.z,-1.)); }
mat3 look(vec2 g){ vec3 n=normalize(vec3(sin(g.x)*cos(g.y),sin(g.y),cos(g.x)*cos(g.y))); vec3 x=normalize(cross(vec3(0.,1.,0.),n)); return mat3(x,cross(n,x),n); }
`;

// ---------- a living eye ----------
export const EYE = `${COMMON}${ATLAS}
uniform sampler2D uCu; uniform float uLid,uSkin,uPupil,uWet; uniform vec3 uGeo,uWhite; uniform vec4 uPup;
float pr(vec2 d,vec2 a){ vec2 k=pow(abs(d)/a+1e-5,vec2(uPup.z)); return pow(k.x+k.y,-1./uPup.z); }
vec3 ball(vec2 q,float S){
  vec3 ro,rd; ray(q,ro,rd); mat3 M=look(uGaze); vec3 n=M[2]; float R=uGeo.x,s=uGeo.y,zl=sqrt(1.-R*R),Rc=(R*R+s*s)/(2.*s); vec3 C=n*(zl+s-Rc);
  // the white
  float b=dot(ro,rd),d=b*b-dot(ro,ro)+1.; vec3 Pw=ro+rd*(-b-sqrt(max(d,0.))),Nw=normalize(Pw); vec3 V=-rd;
  vec3 white=uWhite*S*1.2*(.55+.45*sat(dot(Nw,vec3(0.,.2,1.)))); float Fw=.02+.6*pow(1.-sat(dot(Nw,V)),5.); white=white+mirror(Pw,reflect(rd,Nw))*Fw*.8;
  // the clear dome in front of the iris
  vec3 oc=ro-C; b=dot(oc,rd); d=b*b-dot(oc,oc)+Rc*Rc; if(d<=0.) return white;
  vec3 P=ro+rd*(-b-sqrt(d)),Nc=(P-C)/Rc; float ax=dot(P,n); float k=smoothstep(zl-.03,zl+.05,ax); if(k<=0.) return white;
  vec3 r2=refract(rd,Nc,1./1.376); float t=(zl+.01-dot(P,n))/min(dot(r2,n),-.05); vec3 X=P+r2*t; vec2 i=vec2(dot(X,M[0]),dot(X,M[1]))/R; float r=length(i)+1e-5; vec2 e=i/r;
  vec2 a0=uPup.xy,a1=a0*(uPup.w>.5?vec2(uPupil,mix(1.,uPupil,.12)):vec2(uPupil)); a1=min(a1,vec2(.93)); float p0=pr(e,a0),p1=pr(e,a1),u=(r-p1)/(1.-p1),tr=p0+sat(u)*(1.-p0);
  vec3 tx=pow(raw(vec3(0.,12.,6.),e*min(tr,.995)*.5+.5,uLod+.4),vec3(2.2)); tx*=smoothstep(-.012,.03,r-p1);
  float ca=.72+.62*sat(.5+.75*dot(i,vec2(.55,-.55))); // light that came in from one side lands on the other
  vec3 iris=tx*(S*1.25*ca+uGeo.z)*smoothstep(1.03,.90,r); iris*=1.-.35*smoothstep(.0,.25,.22-u)*step(0.,u);
  float F=.025+.90*pow(1.-sat(dot(Nc,V)),5.); vec3 rf=reflect(rd,Nc); vec3 c=iris*(1.-F)+mirror(P,rf)*F;
  // a thin film of water: soft light from the two sides of the room
  c+=F*uWet*(vec3(.42,.52,.68)*smoothstep(.35,.95,-rf.x*.75+rf.y*.55)*uLight.x+vec3(.75,.42,.18)*smoothstep(.45,.98,rf.x)*uLight.y);
  return mix(white,c,k);
}
void main(){
  vec2 q=at(); float px=fwidth(q.y)*1.1; float cx=(clamp(q.x/1.2+.5,0.,1.)*63.+.5)/64.; vec3 c3=texture(uCu,vec2(cx,.25)).xyz; float up=c3.x,lo=c3.y,sh=c3.z,L=uLid,eu=mix(up,sh,L),el=mix(lo,sh,L);
  float w=warm(q); vec3 col; float y=q.y;
  if(uSkin<.5){ // lids that come out from under a ring
    float m=hole(q); col=lit(plate(q),w);
    if(m>.003){
      float vis=smoothstep(-px,px,eu-y)*smoothstep(-px,px,y-el); if(L<.002) vis=1.;
      vec3 lid=vec3(0.),eye=vec3(0.);
      if(vis<.999){ float my=(eu+el)*.5; float ys=y>my?up+sat((up-y)/max(up-eu,1e-4))*(sh-up):lo+sat((y-lo)/max(el-lo,1e-4))*(sh-lo); lid=lit(shutp(vec2(q.x,ys)),w); }
      if(vis>.001){ float ao=mix(.30,1.,smoothstep(0.,.10+.10*L,eu-y))*mix(.55,1.,smoothstep(0.,.06,y-el)); eye=ball(q,shade(q)*mix(1.,ao,min(1.,L*6.+.4)))*mix(1.,ao,min(1.,L*4.)); }
      col+=m*mix(lid,eye,vis);
    }
  } else { // lids that are skin: everything near them moves along
    float inE=step(el,y)*step(y,eu); vec2 so=texture(uCu,vec2(cx,.75)).xy*L; float du=max(y-eu,0.),dl=max(el-y,0.);
    float yo=y>eu?y+mix(up-eu,so.x,smoothstep(0.,.16,du))*(1.-smoothstep(0.,.80,du)):y<el?y+mix(lo-el,so.y,smoothstep(0.,.16,dl))*(1.-smoothstep(0.,.52,dl)):mix(lo,up,sat((y-el)/max(eu-el,1e-4)));
    vec2 qo=vec2(q.x,yo); float wo=warm(qo); col=lit(plate(qo),wo); float m=hole(qo);
    if(m>.003){ float ao=mix(.34,1.,smoothstep(0.,.11,eu-y))*mix(.6,1.,smoothstep(0.,.06,y-el)); col+=m*ball(q,shade(qo)*mix(1.,ao,.6))*mix(1.,ao,.55)*max(inE,step(L,.002)); }
    // the shut lid rides over the round eyeball: a little light on the bulge, a dark line where the lids meet
    float in_=smoothstep(up+.02,up-.04,y)*smoothstep(lo-.02,lo+.04,y)*(1.-inE),bulge=1.-smoothstep(0.,.36,length(q-vec2(-.03,-.02))); col*=mix(1.,.86+.42*bulge,in_*L); col*=1.-.55*L*exp(-abs(y-(y>(eu+el)*.5?eu:el))/.012)*step(up-lo-.02,up-lo)*smoothstep(0.,.05,up-lo);
  }
  done(col*vig(q)*dark());
}`;

// ---------- a camera lens: four curved pieces of glass, each mirroring the scene in its own colour ----------
export const LENS = `${COMMON}${ATLAS}
uniform float uLid;
vec3 cap(vec3 ro,vec3 rd,float rad,float Rc,float z,float side,vec3 tint,float f0,inout float T){
  vec3 C=vec3(0.,0.,side>0.?z-Rc:z+Rc),oc=ro-C; float b=dot(oc,rd),d=b*b-dot(oc,oc)+Rc*Rc; if(d<=0.) return vec3(0.); vec3 P=ro+rd*(-b-side*sqrt(d)),Ng=side*(P-C)/Rc; float r=length(P.xy); float k=1.-smoothstep(rad-.03,rad,r); if(k<=0.) return vec3(0.);
  float f=(f0+.5*pow(1.-sat(dot(-rd,Ng)),4.))*k; vec3 c=mirror(P,reflect(rd,Ng))*tint*f*T; c+=T*f*vec3(.30,.42,.75)*.10*smoothstep(.2,.9,reflect(rd,Ng).y); T*=1.-f; return c; }
void main(){
  vec2 q=at(); vec3 ro,rd; ray(q,ro,rd); vec3 X=ro+rd*((ro.z+1.12)/-rd.z); float r=length(X.xy); vec3 col=lit(plate(q),warm(q));
  // nine blades of dark metal, each turned a little further into the light than the last
  float L=uLid,sg=6.2831853/9.,th=atan(X.y,X.x)+L*1.3,rho=mix(.42,.015,L); float a=mod(th,sg)-sg*.5,e=r*cos(a)/cos(sg*.5),px=fwidth(r)*1.3;
  if(r<.80){
    float sw=1.05*sat((r-rho)/(.86-rho)),t2=th-sw,i=floor(t2/sg),b2=t2-(i+.5)*sg,ai=(i+.5)*sg-L*1.3+sw*.5; vec2 d=vec2(cos(ai),sin(ai)); float edge=(sg*.5-abs(b2))*r;
    vec3 bl=vec3(.016,.017,.020)+vec3(.13,.17,.26)*pow(sat(dot(d,vec2(-.62,.78))),2.5)*uLight.x+vec3(.24,.10,.035)*pow(sat(dot(d,vec2(.93,-.36))),3.)*uLight.y; bl*=.72+.28*sat(b2/sg+.5); bl*=1.-.62*exp(-edge/.018)*step(b2,0.); bl+=vec3(.10,.11,.13)*exp(-edge/.006)*step(0.,b2); bl*=1.+.05*sin(b2*220.);
    vec3 deep=vec3(.22,.045,.016)*exp(-r*r*7.)*(.75+.25*sin(uTime*7.)*sin(uTime*3.1)); // a glow from the chip, far inside
    float in_=smoothstep(-px,px,e-rho); vec3 mid=mix(deep,bl*mix(1.,.55,1.-smoothstep(rho,rho+.05,e)),in_); mid+=in_*vec3(.10,.11,.13)*exp(-(e-rho)/.008); mid*=1.-.75*smoothstep(.52,.70,r); col=mix(mid,col,smoothstep(.66,.74,r)); }
  mat3 M=look(uGaze*.55); vec3 pv=vec3(0.,0.,-.4); vec3 r0=transpose(M)*(ro-pv)+pv,r1=transpose(M)*rd; float T=1.; vec3 g=vec3(0.);
  g+=cap(r0,r1,1.10,1.55,.17,1.,vec3(1.,.90,.84),.17,T); g+=cap(r0,r1,.86,1.25,-.46,1.,vec3(.22,1.,.60),.030,T); g+=cap(r0,r1,1.00,2.3,-.52,-1.,vec3(.50,.36,1.),.016,T); g+=cap(r0,r1,.72,1.5,-1.02,-1.,vec3(.75,.30,1.),.014,T);
  done((col*mix(1.,T,step(r,1.2))+g*(1.-.62*L))*vig(q)*dark());
}`;

// ---------- a headlight, an alarm light, a toy's button eye ----------
export const THING = `${COMMON}${ATLAS}
uniform vec4 uDome; uniform vec4 uTint; uniform float uSpin;
void main(){
  vec2 q=at(); vec3 ro,rd; ray(q,ro,rd); float w=warm(q); vec3 pl=plate(q); float a=1.;
  if(uSpin>.5){ vec2 d=normalize(q+1e-4); float s=uTime*3.4; a=mix(1.,.30+1.5*pow(sat(dot(d,vec2(cos(s),sin(s)))*.5+.5),4.),smoothstep(.03,.30,length(q))); }
  vec3 col=pl*(uLight.x*(1.-w)+uLight.y*w*a);
  if(uDome.x>0.){ // xy: radius across and front to back, z: centre, w: how far out it reaches
    mat3 M=look(uGaze*.6); vec3 S=vec3(1.,1.,uDome.x/uDome.y),O=(ro-vec3(0.,0.,uDome.z))*S,D=normalize(rd*S); float b=dot(O,D),d=b*b-dot(O,O)+uDome.x*uDome.x;
    if(d>0.){ vec3 P=O+D*(-b-sqrt(d)); vec3 Ng=normalize(P*S); float r=length(P.xy); float k=1.-smoothstep(uDome.w-.02,uDome.w,r); Ng=normalize(mix(Ng,M*Ng,.8)); float F=uTint.w+(1.-uTint.w)*.5*pow(1.-sat(dot(-rd,Ng)),5.); vec3 Pp=ro+rd*((ro.z-uDome.z-.5)/-rd.z); col=col*(1.-F*k)+mirror(Pp,reflect(rd,Ng))*uTint.rgb*F*k; }
  }
  done(col*vig(q)*dark());
}`;

// ---------- on the far side of the pupil: the scene itself ----------
export const SCENE = `${COMMON}
uniform vec4 uBox; uniform float uRush,uTaps;
vec3 see(vec2 u){ return pow(texture(uRef,vec2(u.x,1.-u.y),uRush*4.).rgb,vec3(2.2))*4.; }
void main(){ vec2 u=(v-.5)*uBox.zw+uBox.xy; vec3 c;
  if(uRush<.004) c=see(u);
  else { // falling through it: every pixel is smeared away from the middle, and the colours come apart
    float j=hash(gl_FragCoord.xy); vec3 sum=vec3(0.),all=vec3(0.); for(float i=0.;i<uTaps;i+=1.){ float f=(i+j)/uTaps; vec3 w=vec3(f,1.-abs(2.*f-1.),1.-f)+.25; sum+=w*see(uBox.xy+(u-uBox.xy)*(1.-uRush*f)); all+=w; } c=sum/all; }
  vec2 e=smoothstep(vec2(-.02),vec2(.10),u)*smoothstep(vec2(-.02),vec2(.10),1.-u); vec2 s=v*2.-1.; done(c*.42*e.x*e.y*dark()*(1.-.35*dot(s,s)*.5)); }`;
