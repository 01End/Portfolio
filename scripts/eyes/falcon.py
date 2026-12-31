from kit import *
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
A=args(size=600,spp=24,out='exr/falcon.exr',open=1.0,gaze=(0,0),n=9000); S=start(); setmode(A); rng=np.random.default_rng(4); t0=time.time()
# opening: round, pressed flat by the brow
N=2400; th=np.linspace(0,2*np.pi,N,endpoint=False); op=A['open']
rx,ry=.84,.80; cxs,sns=np.cos(th),np.sin(th); X=rx*cxs; Y=ry*np.where(sns>0,.90*np.abs(sns)**.94,-np.abs(sns)); C=np.c_[X,Y]
T=np.roll(C,-1,0)-np.roll(C,1,0); T/=np.maximum(np.hypot(*T.T),1e-9)[:,None]; NN=np.stack([T[:,1],-T[:,0]],1)
tree=cKDTree(C)
def field(seed,n): g=np.random.default_rng(seed).random((n,n)); return lambda x,y:map_coordinates(g,[((y+4)/8*(n-1)).clip(0,n-1),((x+4)/8*(n-1)).clip(0,n-1)],order=3)
# ring width: broader in front and below
def ringw(ang): return .205+.05*np.cos(ang-math.radians(215))
def face(x,y): return .42-.075*(x-.3)**2-.085*y**2+.30*np.exp(-((x+2.4)/.8)**2)
def height(x,y,d):
    r2=x*x+y*y; lid=np.sqrt(np.maximum(1.10**2-r2,.12)); k=sm(.05,.75,d); h=(lid-.075)*(1-k)+face(x,y)*k
    ang=np.arctan2(y,x); w=ringw(ang); h=h+.055*np.exp(-((d-w*.52)/(w*.42))**2)
    h=h+.34*sm(.06,.36,d)*np.exp(-((y-1.02+.16*x)/.34)**2)*sm(-1.7,-.7,x)*(1-sm(1.0,1.9,x))                      # brow ridge
    return h
# skin: pebbled ring
ds=np.concatenate([np.linspace(-.05,.006,6),np.linspace(.010,.34,72),np.linspace(.36,.6,8),np.geomspace(.68,3.8,14)])
arc=np.cumsum(np.hypot(*(C-np.roll(C,1,0)).T)); LEN=arc[-1]; cell=.030; pu=int(LEN/cell); pv=int(.40/cell); jj,ii=np.mgrid[0:pv,0:pu]; P=np.c_[((ii+.5*(jj%2)+rng.uniform(-.36,.36,ii.shape))*LEN/pu).ravel(),((jj+rng.uniform(-.36,.36,ii.shape))*cell).ravel()]; P=np.concatenate([P,P+[LEN,0],P-[LEN,0]]); pt=cKDTree(P)
V=[];Cv=[]; f1=field(3,60); f2=field(7,220)
for d in ds:
    p=C+NN*d; x,y=p.T; ang=np.arctan2(y,x); w=ringw(ang); z=height(x,y,np.full(N,d)); dd,_=pt.query(np.c_[arc,np.full(N,d)],k=2); peb=np.clip((dd[:,1]-dd[:,0])/cell,0,1); on=sm(.006,.03,np.full(N,d))*(1-sm(w*.95,w*1.25,np.full(N,d)))
    fold=.5+.5*np.sin(d*2*np.pi/.075+7*f1(x,y)+5*f2(x,y)); z=z+on*(.0105*np.sqrt(peb)+.010*fold-.006)+on*.012*(f2(x,y)-.5)
    gold=np.array((.93,.55,.030))*(.62+.55*np.sqrt(peb))[:,None]*(.80+.35*f1(x,y))[:,None]; gold=gold*(1-.35*(1-fold))[:,None]*np.array((1,.92,.9)); blk=np.array((.010,.008,.008)); slate=np.array((.030,.033,.042))
    k0=sm(.004,.022,np.full(N,d))[:,None]; k1=sm(w*.98,w*1.2,np.full(N,d))[:,None]; Cv.append((blk*(1-k0)+gold*k0)*(1-k1)+slate*k1); V.append(np.c_[p,z])
V=np.concatenate(V); Cv=np.concatenate(Cv); m,n,p=principled('skin',Roughness=.44,Specular_IOR_Level=.45,Subsurface_Weight=.12,Subsurface_Scale=.05); a=n.nodes.new('ShaderNodeVertexColor'); a.layer_name='col'; n.links.new(a.outputs[0],p.inputs['Base Color']); mesh('skin',V,grid(N,len(ds)),m,col=Cv)
eye,cor,gl=eyeball(dict(pupil=(.52,.52),ramp=[(0,(.030,.013,.006)),(.35,(.15,.062,.020)),(.75,(.20,.085,.028)),(1,(.02,.010,.006))],hi=(.7,.4,.18)),.885,.12,gaze=A['gaze'],white=(.05,.03,.02))
if op<.999:
    mid=.30*(1-(X/rx)**2)-.03; Q=np.c_[X*.985,mid+(Y-mid)*op]; rows=np.linspace(0,1,90); LV=[];LC=[]
    for q in rows:
        P_=C*(1-q)*1.004+Q*q+(C*.004*q); r2=(P_**2).sum(1); th_=.052*(1-sm(.93,1,np.full(N,q))); wr=.010*np.sin(q*46+3*f1(P_[:,0],P_[:,1]))*sm(.05,.3,np.full(N,q))*(1-sm(.80,.97,np.full(N,q)))+.012*(f2(P_[:,0]*1.4,P_[:,1]*1.4)-.5); LV.append(np.c_[P_,np.sqrt(np.maximum(1.135**2-r2,.05))-.10+th_+wr])
        a_=sm(.0,.22,np.full(N,q))[:,None]; b_=sm(.90,.98,np.full(N,q))[:,None]; c_=(np.array((.70,.42,.06))*(1-a_)+np.array((.20,.185,.20))*a_)*(.8+.4*f1(P_[:,0]*1.7,P_[:,1]*1.7))[:,None]; LC.append(c_*(1-b_)+np.array((.02,.014,.012))*b_)
    mesh('lids',np.concatenate(LV),grid(N,len(rows)),m,col=np.concatenate(LC))
# feathers: placed like roof tiles, never on top of each other
cand=np.c_[rng.uniform(-3.5,3.5,95000),rng.uniform(-3.5,3.5,95000)]; d,i=tree.query(cand); out=((cand-C[i])*NN[i]).sum(1)>0; w=ringw(np.arctan2(cand[:,1],cand[:,0])); brow=sm(.55,.95,np.sin(np.arctan2(cand[:,1],cand[:,0])-.12)); ok=out&(d>w*(.86+.34*field(77,170)(cand[:,0],cand[:,1]))*(1-.42*brow)); cand,d,i,w=cand[ok],d[ok],i[ok],w[ok]
size=lambda d:.085+.30*sm(.22,1.7,d); sp=.40*size(d); cellS=.06; G={}; keep=[]
for q in range(len(cand)):
    x,y=cand[q]; s=sp[q]; gx,gy=int(x//cellS),int(y//cellS); r_=int(s//cellS)+1; bad=False
    for a_ in range(gx-r_,gx+r_+1):
        for b_ in range(gy-r_,gy+r_+1):
            for o in G.get((a_,b_),()):
                if (cand[o][0]-x)**2+(cand[o][1]-y)**2<s*s: bad=True;break
            if bad:break
        if bad:break
    if not bad: G.setdefault((gx,gy),[]).append(q); keep.append(q)
xy,d,i=cand[keep],d[keep],i[keep]; x,y=xy.T; F=len(x)
v=(xy-C[i])/np.maximum(d,1e-6)[:,None]; flow=np.c_[np.ones(F),.06+.32*np.tanh(y*1.1)]; flow/=np.hypot(*flow.T)[:,None]; k=sm(.10,1.0,d)[:,None]*.9; front=sm(.1,1.0,-v[:,0])[:,None]
dr=v*(1-k)*(1-.75*front)+flow*(k+.9*front*np.sign(1))*1.0; tang=np.c_[-v[:,1],v[:,0]]*np.sign(-v[:,1]*flow[:,0]+v[:,0]*flow[:,1]+.95*(field(91,14)(x,y)-.5)+rng.normal(0,.10,F))[:,None]; dr=dr+tang*front*.9*(1-k*.6); an=rng.normal(0,.085,F)+(field(12,34)(x,y)-.5)*.45; c,s=np.cos(an),np.sin(an); dr=np.c_[dr[:,0]*c-dr[:,1]*s,dr[:,0]*s+dr[:,1]*c]; dr/=np.hypot(*dr.T)[:,None]
H=lambda a,b:height(a,b,tree.query(np.c_[a,b])[0]); e=4e-3; z=H(x,y); gx=np.clip((H(x+e,y)-H(x-e,y))/2/e,-1.3,1.3); gy=np.clip((H(x,y+e)-H(x,y-e))/2/e,-1.3,1.3)
nr=np.c_[-gx,-gy,np.ones(F)]; nr/=np.linalg.norm(nr,axis=1)[:,None]; tg=np.c_[dr,(dr*np.c_[gx,gy]).sum(1)]; tg/=np.linalg.norm(tg,axis=1)[:,None]; sd=np.cross(nr,tg)
Lf=size(d)*rng.uniform(.9,1.2,F)*1.12; nb=30; M=6; q=np.linspace(.02,1,nb); t=np.linspace(0,1,M); ph=np.pi*.80*(1-q)**.85; ue=.52+.50*np.cos(ph); we=.40*np.sin(ph)+.012; u0=.93*q
U=u0[:,None]+(ue-u0)[:,None]*t[None]**1.15; Wd=we[:,None]*(1-(1-t[None])**1.6); side=np.array([-1.,1.])
j1=rng.normal(0,.014,(F,2,nb,1)); U=U[None,None]+j1*t; Wd=Wd[None,None]*side[None,:,None,None]*(1+rng.normal(0,.045,(F,2,nb,1))); tilt=rng.uniform(.10,.17,(F,1,1,1)); Hh=tilt*U-.30*Wd**2/.4+rng.normal(0,.004,(F,2,nb,1))*t+.03
Lb=Lf[:,None,None,None]; P3=np.c_[xy,z][:,None,None,None]+tg[:,None,None,None]*(U*Lb)[...,None]+sd[:,None,None,None]*(Wd*Lb)[...,None]+nr[:,None,None,None]*(Hh*Lb)[...,None]
f3=field(31,26)(x,y); up=sm(-1.05,-.45,y-.18*x+.5*(f3-.5)); mal=np.exp(-((x+.10-.20*(y+1.4))/.46)**2)*sm(-.70,-1.0,y); ck=((1-up)*(1-mal))[:,None]
body=np.array((.036,.042,.058))*(.7+.7*field(33,80)(x,y))[:,None]; edge=np.array((.30,.31,.34))[None]*(.55+.8*rng.random((F,1))); cream=np.array((.62,.54,.42)); body=body*(1-ck)+cream*ck*rng.uniform(.85,1.1,(F,1)); edge=edge*(1-ck)+np.array((.80,.73,.60))*ck
ee=sm(.62,.95,t)[None,None,None,:,None]*(.35+.65*sm(.25,.8,q))[None,None,:,None,None]; shaft=np.exp(-(t/.10)**2)[None,None,None,:,None]; col=body[:,None,None,None]*(1-ee)+edge[:,None,None,None]*ee; col=col*(1-.55*shaft); col=np.clip(col*rng.uniform(.86,1.14,(F,2,nb,1,1)),0,1)
rad=(Lb*.0125*np.array([.9,1,1,.95,.8,.4])); curves('feathers',P3.reshape(-1,M,3),np.broadcast_to(rad,(F,2,nb,M)).reshape(-1,M),np.broadcast_to(col,(F,2,nb,M,3)).reshape(-1,M,3),hair(rough=.38,rad=.6,coat=.1),point=True)
K=A.get('light',1.0); hf=()
area((-6.2,3.6,2.4),(2.2,2.2),620*K,(.72,.84,1),hide_from=hf); area((5.6,1.4,.4),(1.6,4),560*K,(1,.58,.26),hide_from=hf); area((-1.2,3.2,7.5),(1.8,1.8),60*K,(1,.90,.78),hide_from=hf)
print('BUILT %.1fs feathers %d'%(time.time()-t0,F)); shoot(S,A,fov=5.6)

if A.get('curves'):
    prj=lambda x,y,z:np.c_[x,y]/(5.6/2/(13-.6))/(13-z)[:,None]
    z=np.sqrt(np.maximum(1.10**2-(C**2).sum(1),.12))-.075; mid=.30*(1-(X/rx)**2)-.03; zc=np.sqrt(np.maximum(1.135**2-(X*.985)**2-mid**2,.05))-.05
    json.dump(dict(open=prj(C[:,0],C[:,1],z).tolist(),closed=prj(X*.985,mid,zc).tolist()),open(A['curves'],'w'))
