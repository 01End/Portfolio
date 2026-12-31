import bpy, numpy as np, sys, json, math, time
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d, map_coordinates
import iris as IR
A=dict(kind='cat',size=600,spp=40,out='exr/t.exr',seed=5,strands=150000,open=1.0,gaze=(0,0),fov=4.9)
for a in sys.argv[sys.argv.index('--')+1:]:
    k,v=a.split('=',1)
    try: v=json.loads(v)
    except Exception:
        try: v=float(v)
        except Exception: pass
    A[k]=v
rng=np.random.default_rng(A['seed']); t0=time.time()
import kit
S=kit.start(); kit.setmode(A)
L=dict(
 cat=dict(iris=dict(IR.CAT,pupil=(.30,.82)),up=[(-1.02,-.36),(-.78,.70),(.50,1.12),(.96,.16)],lo=[(.96,.16),(.82,-.62),(-.30,-1.04),(-1.02,-.36)],sc=.90,irisR=.83,rim=(.012,.008,.007),rw=.030,lenK=1.0,rad=1.0,
   refl=('phone',15,11.2,(-.9,1.0),11),key=[((-3.4,4.2,6.4),(3.2,3.6),330,(.86,.93,1)),((5.4,2.8,-.4),(2.2,4.5),760,(1,.66,.36)),((-1.5,-5.5,3.2),(6,2),26,(.45,.62,1))]),
 horse=dict(iris=dict(pupil=(.62,.29),sharp=3.4,ramp=[(0,(.030,.013,.006)),(.35,(.20,.085,.030)),(.7,(.27,.12,.042)),(1,(.03,.012,.006))],hi=(.8,.45,.2)),up=[(-1.18,-.30),(-.86,.74),(.55,1.10),(1.10,.02)],lo=[(1.10,.02),(.80,-.80),(-.42,-.94),(-1.18,-.30)],sc=.86,irisR=.90,rim=(.016,.011,.009),rw=.10,lenK=.42,rad=.80,
   refl=('desert',23,17,(.4,1.2),7),key=[((4.6,2.6,5.2),(3,3),520,(1,.62,.30)),((-4.5,5.2,2.5),(5,4),260,(.50,.66,1)),((5.5,-1.0,-.8),(2,5),520,(1,.50,.20))]),
 falcon=dict(iris=dict(pupil=(.50,.50),ramp=[(0,(.020,.010,.005)),(.4,(.085,.038,.014)),(.8,(.10,.045,.016)),(1,(.015,.008,.005))],hi=(.5,.3,.14)),up=[(-.90,.02),(-.86,.92),(.80,1.02),(.92,.05)],lo=[(.92,.05),(.90,-1.12),(-.84,-1.16),(-.90,.02)],sc=.93,irisR=.88,rim=(.02,.014,.010),rw=.27,lenK=1,rad=1,
   refl=('skyline',19,10.7,(.1,.9),6),key=[((4.2,1.6,6.0),(3.4,3.4),430,(1,.72,.46)),((-3.6,5.4,3.2),(5,4),420,(.50,.56,1)),((5.6,1.6,-.8),(2,5),420,(1,.55,.32))]),
 camel=dict(iris=dict(pupil=(.56,.34),sharp=2.6,ramp=[(0,(.020,.010,.005)),(.35,(.15,.070,.026)),(.7,(.20,.095,.036)),(1,(.02,.010,.006))],hi=(.7,.45,.2)),up=[(-1.12,-.24),(-.84,.72),(.55,1.02),(1.10,.0)],lo=[(1.10,.0),(.80,-.86),(-.42,-.98),(-1.12,-.24)],sc=.86,irisR=.90,rim=(.020,.014,.011),rw=.07,lenK=.62,rad=.85,coatc=(.46,.27,.125),
   refl=('arabic',21,15.7,(.1,.8),8),key=[((-4.8,4.4,3.4),(3,3),430,(1,.90,.74)),((5.4,2.2,.2),(2,4.5),520,(1,.66,.34)),((0,-5,4),(5,2),60,(.7,.75,1))]),
 dog=dict(iris=dict(pupil=(.44,.44),ramp=[(0,(.08,.028,.008)),(.35,(.34,.135,.036)),(.75,(.36,.150,.042)),(1,(.04,.016,.008))],hi=(1,.6,.25)),up=[(-1.10,-.34),(-.82,.80),(.52,1.12),(1.0,-.02)],lo=[(1.0,-.02),(.78,-.84),(-.42,-1.0),(-1.10,-.34)],sc=.85,irisR=.84,rim=(.010,.007,.006),rw=.06,lenK=1.05,rad=1.0,
   refl=('booklet',19,14.2,(-.2,.9),8),key=[((-4.6,4.6,3.6),(3,3),400,(.92,.96,1)),((5.4,2.4,-.2),(2,4.5),620,(1,.74,.46)),((0,-5,4),(5,2),50,(.7,.8,1))]),
)[A['kind']]
# ---------- opening outline
def bez(p,n):
    t=np.linspace(0,1,n)[:,None]; p=np.array(p,float); return (1-t)**3*p[0]+3*(1-t)**2*t*p[1]+3*(1-t)*t*t*p[2]+t**3*p[3]
op=A['open']; up=np.array(L['up']); lo=np.array(L['lo'])
C=np.concatenate([bez(up,400)[:-1],bez(lo,400)[:-1]])*L['sc']
if op<1:                                                        # lids meet on a gentle curve
    line=np.interp(C[:,0],[C[:,0].min(),0,C[:,0].max()],[C[C[:,0].argmin(),1],-.30*L['sc'],C[C[:,0].argmax(),1]])
    C[:,1]=line+(C[:,1]-line)*op
C=np.stack([gaussian_filter1d(C[:,k],7,mode='wrap') for k in (0,1)],1)
def resample(C,n,w=.22):
    d=np.roll(C,-1,0)-C; ln=np.hypot(*d.T); a=np.unwrap(np.arctan2(d[:,1],d[:,0])); tr=np.abs(np.append(np.diff(a),0))
    s=np.concatenate([[0],np.cumsum(ln+w*tr)]); q=np.linspace(0,s[-1],n,endpoint=False); P=np.vstack([C,C[:1]])
    return np.stack([np.interp(q,s,P[:,k]) for k in (0,1)],1)
N=900; C=resample(C,N); C=np.stack([gaussian_filter1d(C[:,k],2,mode='wrap') for k in (0,1)],1)
T=np.roll(C,-1,0)-np.roll(C,1,0); T/=np.hypot(*T.T)[:,None]
area=.5*np.sum(C[:,0]*np.roll(C[:,1],-1)-np.roll(C[:,0],-1)*C[:,1]); sg=1 if area>0 else -1
NN=np.stack([T[:,1],-T[:,0]],1)*sg; tree=cKDTree(C)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def face(x,y):
    z=.60-.085*(x-.2)**2-.075*(y-.1)**2
    z+=.55*np.exp(-((x+2.3)/.75)**2)*sm(-2.6,.4,-np.abs(y+.7))        # bridge of the nose
    z+=.16*np.exp(-((y-1.05)/.42)**2-((x+.05)/1.3)**2)                 # brow
    z+=.12*np.exp(-((y+1.15)/.5)**2-((x-.1)/1.2)**2)                   # cheek
    return z
KIND={'camel':'horse','dog':'cat'}.get(A['kind'],A['kind'])
def height(x,y,d):
    r2=x*x+y*y; lid=np.sqrt(np.maximum(1.13**2-r2,.10)); lip=.040*sm(0,.035,d)-.05*(1-sm(-.03,.010,d))
    k=sm(.04,.62,d); h=(lid-.085+lip)*(1-k)+face(x,y)*k
    if KIND=='falcon': h=h+.085*np.exp(-((d-.13)/.085)**2)+.10*sm(.18,.5,d)*np.exp(-((y-.95)/.35)**2)
    if KIND=='horse': h=h+.045*np.cos(d*2*np.pi/.19+1.2*np.sin(x*1.7))*np.exp(-((d-.30)/.22)**2)*sm(-.1,.45,y)
    return h
# ---------- helpers
def mesh(name,V,F,mat,smooth=True,uv=None,col=None):
    m=bpy.data.meshes.new(name); m.from_pydata(V.tolist(),[],F.tolist()); 
    if smooth: m.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    if uv is not None:
        l=m.uv_layers.new(name='uv'); li=np.zeros(len(m.loops),int); m.loops.foreach_get('vertex_index',li); l.data.foreach_set('uv',uv[li].astype('f').ravel())
    if col is not None:
        a=m.color_attributes.new('col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype('f').ravel())
    o=bpy.data.objects.new(name,m); S.collection.objects.link(o); m.materials.append(mat); m.update(); return o
def grid(nu,nv,wrap):
    i,j=np.mgrid[0:nv-1,0:nu if wrap else nu-1]; a=i*nu+j; b=i*nu+(j+1)%nu; return np.stack([a,b,b+nu,a+nu],-1).reshape(-1,4)
def mat(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); return m,n,n.nodes.new('ShaderNodeOutputMaterial')
def principled(name,**k):
    m,n,o=mat(name); p=n.nodes.new('ShaderNodeBsdfPrincipled')
    for a,v in k.items(): p.inputs[a.replace('_',' ')].default_value=v
    n.links.new(p.outputs[0],o.inputs[0]); return m,n,p
def image(name,arr,color=True):
    h,w=arr.shape[:2]; im=bpy.data.images.new(name,w,h,float_buffer=True,is_data=not color); a=np.ones((h,w,4),'f'); a[...,:3]=arr if arr.ndim==3 else arr[...,None]
    if color: im.colorspace_settings.name='Linear Rec.709'
    im.pixels.foreach_set(a[::-1].ravel()); im.pack(); return im
# ---------- skin with the lid opening
ds=np.concatenate([[-.05,-.03,-.012,0,.006,.012,.02,.03,.045,.06,.08,.11,.15,.2,.27,.35,.45,.57,.7,.86,1.05,1.3,1.6,2.,2.5,3.1,3.9]])
V=[];Cv=[]
for d in ds:
    p=C+NN*d; z=height(p[:,0],p[:,1],d)
    V.append(np.c_[p,z]); k=sm(.03,.14,np.full(N,d))[:,None]; base=dict(cat=(.05,.035,.026),horse=(.07,.030,.014),falcon=(.86,.50,.035))[KIND]; cc=np.array(L['rim'])*(1-k)+np.array(base)*k
    if KIND=='falcon': k2=sm(.24,.34,np.full(N,d))[:,None]; cc=cc*(1-k2)+np.array((.03,.034,.045))*k2
    Cv.append(cc)
V=np.concatenate(V); Cv=np.concatenate(Cv)
m,n,p=principled('skin',Roughness=.58,Specular_IOR_Level=.32); at=n.nodes.new('ShaderNodeVertexColor'); at.layer_name='col'; n.links.new(at.outputs[0],p.inputs['Base Color'])
nz=n.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=dict(cat=30,horse=24,falcon=20)[KIND]; bp=n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.6; bp.inputs['Distance'].default_value=.02
n.links.new(nz.outputs[0],bp.inputs['Height']); n.links.new(bp.outputs[0],p.inputs['Normal'])
mesh('skin',V,grid(N,len(ds),True),m,col=Cv)
# ---------- eyeball: white, iris, clear dome
eye=bpy.data.objects.new('eye',None); S.collection.objects.link(eye)
def lathe(name,prof,mt,uvR=None,nu=256):
    a=np.linspace(0,2*np.pi,nu,endpoint=False); P=np.array(prof); V=np.stack([P[:,0:1]*np.cos(a),P[:,0:1]*np.sin(a),np.repeat(P[:,1:2],nu,1)],-1).reshape(-1,3)
    uv=None if uvR is None else V[:,:2]/uvR/2+.5
    o=mesh(name,V,grid(nu,len(P),True),mt,uv=uv); o.parent=eye; return o
R=L['irisR']; zl=math.sqrt(1-R*R)
if A.get('mode')=='shade': mm,n,p=principled('w',Base_Color=(.8,.8,.8,1),Roughness=1,Specular_IOR_Level=0)
else: mm,n,o=mat('hole'); h_=n.nodes.new('ShaderNodeHoldout'); n.links.new(h_.outputs[0],o.inputs[0])
ph=np.linspace(math.asin(R)-.05,math.pi*.75,60); lathe('white',np.c_[np.sin(ph),np.cos(ph)],mm); rr=np.linspace(1.03,.001,40)*R; lathe('iris',np.c_[rr,zl-.03+.07*(1-(rr/R)**2)],mm)
m,n,p=principled('wet',Base_Color=(.05,.03,.025,1),Roughness=.06,Specular_IOR_Level=.8)
eye.rotation_euler=(-A['gaze'][1],A['gaze'][0],0)
# tear line on the lower lid
low=np.where(NN[:,1]<-.15)[0]; low=np.roll(low,-(np.argmax(np.diff(low))+1)) if np.any(np.diff(low)>1) else low
cu=bpy.data.curves.new('tear','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.012; sp=cu.splines.new('POLY'); q=C[low]-NN[low]*.004; z=np.sqrt(np.maximum(1.03**2-(q**2).sum(1),.02))+.012
sp.points.add(len(low)-1); sp.points.foreach_set('co',np.c_[q,z,np.ones(len(low))].astype('f').ravel()); ob=bpy.data.objects.new('tear',cu); S.collection.objects.link(ob); cu.materials.append(m)
# ---------- fur
def field(seed,n=48):
    g=np.random.default_rng(seed).random((n,n)); return lambda x,y:map_coordinates(g,[((y+4)/8*(n-1)).clip(0,n-1),((x+4)/8*(n-1)).clip(0,n-1)],order=3)
def fur(cnt,lenK,rad,sd,far):
    r=np.random.default_rng(sd); xy=np.c_[r.uniform(-3.5,3.5,cnt*2),r.uniform(-3.5,3.5,cnt*2)]
    d,i=tree.query(xy); v=xy-C[i]; out=(v*NN[i]).sum(1)>0; near=np.exp(-d/.35)
    rwv=L['rw']*(.75+.5*field(sd+9,140)(xy[:,0],xy[:,1])); keep=out&(d>rwv)&(r.random(len(d))<(.35+.65*near if not far else 1)); xy,d,i=xy[keep][:cnt],d[keep][:cnt],i[keep][:cnt]; x,y=xy.T; n_=NN[i]
    v=(xy-C[i])/np.maximum(d,1e-6)[:,None]
    fl=np.c_[.75+.5*sm(-1.6,.4,x),.30+.55*np.tanh(y*1.1)]; kk=sm(-1.0,-2.1,x)[:,None] if False else (1-sm(-2.1,-.9,x))[:,None]; fl=fl*(1-kk)+np.c_[np.full(len(x),-.12),np.full(len(x),1.)]*kk
    k=sm(.15,1.25,d)[:,None]; dr=v*(1-k)+fl*k
    f1,f2,f3=field(sd+1,30),field(sd+2,90),field(sd+3,60); ang=(f1(x,y)-.5)*1.0+(f2(x,y)-.5)*.75+r.normal(0,.10,len(x)); c,s_=np.cos(ang),np.sin(ang)
    dr=np.c_[dr[:,0]*c-dr[:,1]*s_,dr[:,0]*s_+dr[:,1]*c]; dr/=np.hypot(*dr.T)[:,None]
    e=1e-3; H=lambda a,b:height(a,b,tree.query(np.c_[a,b])[0]); z=height(x,y,d); gx=(H(x+e,y)-z)/e; gy=(H(x,y+e)-z)/e; gx,gy=np.clip(gx,-1.6,1.6),np.clip(gy,-1.6,1.6)
    nr=np.c_[-gx,-gy,np.ones(len(x))]; nr/=np.linalg.norm(nr,axis=1)[:,None]
    tg=np.c_[dr,(dr*np.c_[gx,gy]).sum(1)]; tg/=np.linalg.norm(tg,axis=1)[:,None]
    ln=(.10+.33*sm(.05,.9,d))*lenK*L['lenK']*r.uniform(.7,1.2,len(x)); lift=r.uniform(.22,.55,len(x)) if KIND=='cat' else r.uniform(.10,.24,len(x))
    M=6; t=np.linspace(0,1,M)[None,:,None]; P=np.c_[xy,z-.004][:,None]+tg[:,None]*(ln[:,None,None]*t)+nr[:,None]*((lift*ln)[:,None,None]*t*(1.15-.75*t)); P[:,:,1]-=.05*ln[:,None]*t[:,:,0]**2
    # coat
    b=np.array([(.52,.27,.10),(.27,.12,.040),(.62,.38,.17)] if A['kind']=='dog' else A.get('coat',[(.30,.20,.115),(.045,.028,.018),(.62,.48,.33)])); st=np.sin(6.2*(d+.35*f1(x,y)+.10*np.arctan2(y,x))+2.2*(f3(x,y)-.5)); w=sm(.05,.65,st)*sm(.32,.75,d)
    col=b[0]*(1-w[:,None])+b[1]*w[:,None]; ring=np.exp(-((d-.20)/.10)**2)*(.55+.45*sm(-.2,.7,np.abs(y))); col=col*(1-ring[:,None])+b[2]*ring[:,None]
    o_=np.exp(-((y-.16-.22*(x-.9))/.10)**2)*sm(.75,1.05,x)*(1-sm(1.9,2.4,x)); col=col*(1-.9*o_[:,None])+b[1]*.9*o_[:,None]
    
    if KIND=='horse': col=np.array(L.get('coatc',(.200,.062,.020)))*(.7+.6*f1(x,y))[:,None]*(1-.55*np.exp(-d/.22))[:,None]
    dk=1-sm(.04,.10,d); col=col*(1-dk[:,None])+np.array(L['rim'])*1.5*dk[:,None]; col=np.clip(col*r.uniform(.72,1.28,(len(x),1)),0,1)
    cd=bpy.data.hair_curves.new('fur'); cd.add_curves([M]*len(x)); cd.attributes['position'].data.foreach_set('vector',P.astype('f').ravel())
    ra=cd.attributes.get('radius') or cd.attributes.new('radius','FLOAT','POINT'); ra.data.foreach_set('value',(rad*L['rad']*np.tile(np.array([1,.98,.9,.75,.5,.06]),len(x))*np.repeat(r.uniform(.8,1.2,len(x)),M)).astype('f'))
    ca=cd.attributes.new('col','FLOAT_COLOR','CURVE'); ca.data.foreach_set('color',np.c_[col,np.ones(len(x))].astype('f').ravel())
    ob=bpy.data.objects.new('fur',cd); S.collection.objects.link(ob); return cd
hm,n,o=mat('hair'); hb=n.nodes.new('ShaderNodeBsdfHairPrincipled'); hb.model='CHIANG'; hb.parametrization='COLOR'; hb.inputs['Roughness'].default_value=.32; hb.inputs['Radial Roughness'].default_value=.45; hb.inputs['Coat'].default_value=.25
at=n.nodes.new('ShaderNodeAttribute'); at.attribute_name='col'; n.links.new(at.outputs['Color'],hb.inputs['Color']); n.links.new(hb.outputs[0],o.inputs[0])

def feathers(nf,sd=5):
    r=np.random.default_rng(sd); xy=np.c_[r.uniform(-3.3,3.3,nf*3),r.uniform(-2.3,2.3,nf*3)]; d,i=tree.query(xy); out=((xy-C[i])*NN[i]).sum(1)>0
    near=np.exp(-d/.5); keep=out&(d>.235)&(r.random(len(d))<.30+.70*near); xy,d,i=xy[keep][:nf],d[keep][:nf],i[keep][:nf]; x,y=xy.T
    v=(xy-C[i])/np.maximum(d,1e-6)[:,None]; fl=np.c_[np.ones(len(x)),.10+.30*np.tanh(y*1.2)]; k=sm(.18,1.1,d)[:,None]*.85; k=np.maximum(k,sm(-.2,-1.2,x)[:,None]*0); dr=v*(1-k)+fl*k
    lf=(x<-1.0); dr[lf]=(v*.35+fl*.65)[lf]; ang=r.normal(0,.13,len(x))+(field(sd+3,40)(x,y)-.5)*.6; c,s_=np.cos(ang),np.sin(ang); dr=np.c_[dr[:,0]*c-dr[:,1]*s_,dr[:,0]*s_+dr[:,1]*c]; dr/=np.hypot(*dr.T)[:,None]
    e=2e-3; H=lambda a,b:height(a,b,tree.query(np.c_[a,b])[0]); z=height(x,y,d); gx=np.clip((H(x+e,y)-z)/e,-1.2,1.2); gy=np.clip((H(x,y+e)-z)/e,-1.2,1.2)
    nr=np.c_[-gx,-gy,np.ones(len(x))]; nr/=np.linalg.norm(nr,axis=1)[:,None]; tg=np.c_[dr,(dr*np.c_[gx,gy]).sum(1)]; tg/=np.linalg.norm(tg,axis=1)[:,None]; sd_=np.cross(nr,tg)
    Lf=(.10+.30*sm(.2,1.3,d))*r.uniform(.85,1.2,len(x)); nb=30; M=5
    q=np.linspace(.04,1,nb); side=np.array([-1,1]); t=np.linspace(0,1,M)
    wid=(np.sin(np.pi*np.clip(q,0,1)**.75)**.7*.40+.05)                                      # outline of one feather
    u=q[None,:,None]+(.30*t**1.0)[None,None,:]*(1-.25*q)[None,:,None]; wv=wid[None,:,None]*(t**.85)[None,None,:]
    F=len(x); u=np.broadcast_to(u,(1,nb,M))*1.0; pts=[]
    j1=r.normal(0,.035,(F,2,nb,1)); 
    U=u[None]+j1*t[None,None,None]; Wv=(wv[None]*side[None,:,None,None])*(1+r.normal(0,.10,(F,2,nb,1)))
    Lb=Lf[:,None,None,None]; hgt=.10*U-.16*(np.abs(Wv)/.4)**2*.5+r.normal(0,.006,(F,2,nb,1))*t
    P=np.c_[xy,z][:,None,None,None]+tg[:,None,None,None]*(U*Lb)[...,None]+sd_[:,None,None,None]*(Wv*Lb)[...,None]+nr[:,None,None,None]*((hgt+.02+.10*r.random((F,1,1,1)))*Lb)[...,None]
    P=P.reshape(-1,M,3)
    dark=np.array((.030,.036,.050)); slate=np.array((.115,.135,.175)); cream=np.array((.74,.66,.52))
    f1,f3=field(sd+1,26),field(sd+4,70); up_=sm(-.75,-.15,y+.25*(f1(x,y)-.5)*2-.10*x); base=dark+(slate-dark)*(f3(x,y)*1.0)[:,None]
    mal=np.exp(-((x-.05-.18*(y+1.4))/.42)**2)*sm(-.55,-.95,y); ck=(1-up_)*(1-mal); base=base*(1-ck[:,None])+cream*ck[:,None]
    base=base*r.uniform(.8,1.2,(F,1)); streak=np.exp(-(np.abs(np.linspace(0,1,nb)-.5)/.45)**2); 
    col=np.repeat(np.repeat(base[:,None],2,1)[:,:,None],nb,2); tip=sm(.72,1.0,q)[None,None,:,None]; col=col*(1-.0*tip); edge=ck[:,None,None,None]; col=col*(1-.55*edge*(q[None,None,:,None]<.55)*(r.random((F,1,1,1))<.5)); col=col*(1+.65*(1-edge)*tip); col=np.clip(col*r.uniform(.85,1.15,(F,2,nb,1)),0,1).reshape(-1,3)
    n_=len(P); cd=bpy.data.hair_curves.new('fe'); cd.add_curves([M]*n_); cd.attributes['position'].data.foreach_set('vector',P.astype('f').ravel()); ra=cd.attributes.get('radius') or cd.attributes.new('radius','FLOAT','POINT')
    ra.data.foreach_set('value',(np.repeat(np.repeat(Lf,2*nb),M)*.0165*np.tile(np.array([1,1,.95,.8,.35]),n_)).astype('f')); ca=cd.attributes.new('col','FLOAT_COLOR','CURVE'); ca.data.foreach_set('color',np.c_[col,np.ones(n_)].astype('f').ravel())
    ob=bpy.data.objects.new('fe',cd); S.collection.objects.link(ob); cd.materials.append(hm); return n_
def lashes(n=85,sd=3):
    r=np.random.default_rng(sd); up_=np.where((NN[:,1]>.10)&(C[:,0]>-.75))[0]; i=r.choice(up_,n); x,y=(C[i]+NN[i]*r.uniform(.01,.05,(n,1))).T; z=height(x,y,np.full(n,.03)); M=9; t=np.linspace(0,1,M)[None,:,None]; l=r.uniform(.34,.74,(n,1,1))*(.55+.45*sm(-.7,.3,x))[:,None,None]
    d0=np.c_[NN[i,0]*.55+.30,np.full(n,.05),np.full(n,1.0)]+r.normal(0,.10,(n,3)); d1=np.c_[np.full(n,.22),np.full(n,-.62),np.full(n,.10)]+r.normal(0,.08,(n,3)); P=np.c_[x,y,z][:,None]+d0[:,None]*t*l+d1[:,None]*t**2*l
    cd=bpy.data.hair_curves.new('lash'); cd.add_curves([M]*n); cd.attributes['position'].data.foreach_set('vector',P.astype('f').ravel()); ra=cd.attributes.get('radius') or cd.attributes.new('radius','FLOAT','POINT'); ra.data.foreach_set('value',np.tile(np.linspace(.0105,.0012,M),n).astype('f'))
    m_,n_,p_=principled('lash',Base_Color=(.018,.011,.008,1),Roughness=.38); ob=bpy.data.objects.new('lash',cd); S.collection.objects.link(ob); cd.materials.append(m_)
if KIND=='falcon': feathers(int(A.get('feathers',3200)))
else:
    for cnt,lk,rd,sd,far in ((int(A['strands']*.75),1.0,.0036,11,False),(int(A['strands']*.25),1.35,.0045,21,True)): fur(cnt,lk,rd,sd,far).materials.append(hm)
if A['kind']=='cat':
    # a few long brow whiskers
    r=np.random.default_rng(8); nw=7; w=bpy.data.hair_curves.new('whisk'); w.add_curves([10]*nw); PP=[]
    for k in range(nw):
        x,y=r.uniform(-.35,.45),r.uniform(1.02,1.25); z=height(np.array([x]),np.array([y]),tree.query([[x,y]])[0])[0]; t=np.linspace(0,1,10)[:,None]; a=r.uniform(.7,1.5); l=r.uniform(1.3,2.0)
        PP.append(np.array([[x,y,z]])+t*l*np.array([[math.cos(a)*.8,math.sin(a)*.75,.55]])+t**2*l*np.array([[.25,-.25,.05]]))
    w.attributes['position'].data.foreach_set('vector',np.concatenate(PP).astype('f').ravel()); ra=w.attributes.get('radius') or w.attributes.new('radius','FLOAT','POINT'); ra.data.foreach_set('value',np.tile(np.linspace(.0085,.001,10),nw).astype('f'))
    wm,n,p=principled('whisk',Base_Color=(.8,.74,.66,1),Roughness=.35); ob=bpy.data.objects.new('whisk',w); S.collection.objects.link(ob); w.materials.append(wm)
# ---------- light
if KIND=='horse': lashes(*((190,3) if A['kind']=='camel' else (85,3)))
def area(loc,size,power,col,to=(0,0,.5)):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=size; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); S.collection.objects.link(o); o.location=loc
    from mathutils import Vector; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
K=A.get('light',1.0)
import kit
for loc,size,pw,col in L['key']: kit.area(loc,size,pw*K,col)
kit.shoot(S,A,cx=.05,cy=.06,fov=5.6,focus=.64,fstop=.2,world=(.010,.011,.014))
if A.get('curves'):
    prj=lambda x,y,z:np.c_[x-.05,y-.06]/(A['fov']/2/(13-.6))/(13-z)[:,None]
    line=np.interp(C[:,0],[C[:,0].min(),0,C[:,0].max()],[C[C[:,0].argmin(),1],-.30*L['sc'],C[C[:,0].argmax(),1]]); C2=np.c_[C[:,0],line]; C2[:,1]=np.interp(C[:,0],np.sort(C[:,0]),line[np.argsort(C[:,0])])
    json.dump(dict(open=prj(C[:,0],C[:,1],height(C[:,0],C[:,1],np.zeros(N))).tolist(),closed=prj(C2[:,0],C2[:,1],height(C2[:,0],C2[:,1],np.zeros(N))).tolist()),open(A['curves'],'w'))
