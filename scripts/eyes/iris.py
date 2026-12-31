import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
def pnoise(rng, nt, nr, H, W):
    """smooth noise, periodic across W (angle), nt cells around, nr cells along radius"""
    g=rng.random((nr+3,nt)); g=np.concatenate([g[:,-2:],g,g[:,:3]],1)
    y=np.linspace(0,nr,H)[:,None]+1; x=(np.arange(W)/W*nt)[None,:]+2
    return map_coordinates(g,[np.broadcast_to(y,(H,W)),np.broadcast_to(x,(H,W))],order=3,mode='nearest')
def polar(seed=1,H=512,W=4096):
    """fibre field in (t: pupil edge -> rim, angle)"""
    r=np.random.default_rng(seed)
    f=np.zeros((H,W)); a=0
    for nt,nr,amp in ((36,3,.5),(90,4,.8),(210,5,1.),(460,7,.8),(900,9,.5)):
        n=pnoise(r,nt,nr,H,W); f+=amp*np.clip(1-np.abs(2*n-1),0,1)**1.6; a+=amp
    f/=a
    warp=(pnoise(r,24,6,H,W)-.5)*46+(pnoise(r,80,9,H,W)-.5)*14
    yy,xx=np.mgrid[0:H,0:W].astype(float)
    f=map_coordinates(f,[yy,(xx+warp)%W],order=1,mode='wrap')
    cr=pnoise(r,30,5,H,W)*pnoise(r,70,8,H,W)           # small pits between fibres
    patch=pnoise(r,9,3,H,W)
    return f,cr,patch
def ramp(t,stops):
    xs=[s[0] for s in stops]; return np.stack([np.interp(t,xs,[s[1][k] for s in stops]) for k in range(3)],-1)
def make(kind,N=1536,seed=3):
    y,x=np.mgrid[0:N,0:N]; x=(x+.5)/N*2-1; y=1-(y+.5)/N*2
    R=np.hypot(x,y); th=np.arctan2(y,x)
    c,s=np.abs(np.cos(th)),np.abs(np.sin(th))
    if kind['pupil'][0]==kind['pupil'][1]: rp=np.full_like(R,kind['pupil'][0])
    else:
        a,b=kind['pupil']; k=kind.get('sharp',2.0)      # super-ellipse, k<2 gives a pointed slit
        rp=1/((c/a)**k+(s/b)**k)**(1/k)
    t=np.clip((R-rp)/(1-rp),0,1)
    f,cr,pt=polar(seed); H,W=f.shape
    co=[t*(H-1),((th/(2*np.pi))%1)*W]
    F=map_coordinates(f,co,order=1,mode='wrap'); C=map_coordinates(cr,co,order=1,mode='wrap'); P=map_coordinates(pt,co,order=1,mode='wrap')
    base=ramp(np.clip(t+(P-.5)*.22,0,1),kind['ramp'])
    F=(F-F.mean())/F.std()
    lum=np.clip(1+.34*F,.25,2.2)*(1-.55*np.clip((C-.42)*3,0,1))
    img=base*lum[...,None]
    hi=np.clip(F-.7,0,2)[...,None]*np.array(kind['hi'])*.16
    img+=hi
    rim=np.clip((t-.80)/.2,0,1)**1.5; img*=(1-.93*rim)[...,None]                 # dark outer ring
    edge=np.clip(1-t/.07,0,1); img*=(1-.65*edge)[...,None]                         # soft dark edge at the pupil
    pup=np.clip((R-rp)/.012+.5,0,1); img*=pup[...,None]
    h=.5+.11*F-.25*np.clip((C-.42)*3,0,1); h*=pup
    return np.clip(img,0,1),np.clip(h,0,1)
CAT=dict(pupil=(.27,.80),sharp=1.55,ramp=[(0,(.62,.36,.05)),(.18,(.80,.56,.08)),(.45,(.70,.66,.12)),(.75,(.36,.52,.12)),(1,(.12,.26,.08))],hi=(1,.92,.5))
if __name__=='__main__':
    from PIL import Image
    im,h=make(CAT); Image.fromarray((im**(1/2.2)*255).astype('uint8')).resize((768,768)).save('out/iris_cat.png')
