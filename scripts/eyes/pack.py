# every layer of one eye into one picture: [plate | shut lids, hole] / [iris | shadows, depth, warm light]
import sys, json, os, numpy as np; from rd import rd; from PIL import Image; from scipy.ndimage import gaussian_filter
import iris as IR
K=dict(falcon=dict(pupil=(.52,.52),ramp=[(0,(.030,.013,.006)),(.35,(.15,.062,.020)),(.75,(.20,.085,.028)),(1,(.02,.010,.006))],hi=(.7,.4,.18)),
 cat=dict(IR.CAT,pupil=(.30,.82)), horse=dict(pupil=(.62,.29),sharp=3.4,ramp=[(0,(.030,.013,.006)),(.35,(.20,.085,.030)),(.7,(.27,.12,.042)),(1,(.03,.012,.006))],hi=(.8,.45,.2)),
 camel=dict(pupil=(.56,.34),sharp=2.6,ramp=[(0,(.020,.010,.005)),(.35,(.15,.070,.026)),(.7,(.20,.095,.036)),(1,(.02,.010,.006))],hi=(.7,.45,.2)),
 dog=dict(pupil=(.44,.44),ramp=[(0,(.08,.028,.008)),(.35,(.34,.135,.036)),(.75,(.36,.150,.042)),(1,(.04,.016,.008))],hi=(1,.6,.25)))
M=2.5; enc=lambda a,m=M:np.clip(np.nan_to_num(a)/m,0,1)**(1/2.2); lum=lambda a:a[...,:3]@np.array((.2126,.7152,.0722))
def rs(a,n):
    """resize a float picture, layer by layer"""
    a=np.asarray(a,'f'); f=lambda c:np.asarray(Image.fromarray(c,'F').resize((n,n),Image.LANCZOS if c.shape[0]>n else Image.BICUBIC)); return f(a) if a.ndim==2 else np.stack([f(a[...,k]) for k in range(a.shape[2])],-1)
def curves(f,n=64,X=.6):
    J=json.load(open(f)); xs=np.linspace(-X,X,n); o=np.array(J['open']); c=np.array(J['closed'])
    x0,x1=o[:,0].min(),o[:,0].max(); up=[];lo=[];sh=[]
    q=np.vstack([o,o[:1]]); ci=np.argsort(c[:,0])
    ends=[o[o[:,0].argmin(),1],o[o[:,0].argmax(),1]]
    for x in xs:
        if x<=x0 or x>=x1: y=ends[0] if x<=x0 else ends[1]; up.append(y);lo.append(y);sh.append(y);continue
        a,b=q[:-1],q[1:]; m=(a[:,0]-x)*(b[:,0]-x)<=0; t=(x-a[m,0])/(b[m,0]-a[m,0]+1e-12); y=a[m,1]+t*(b[m,1]-a[m,1]); up.append(y.max());lo.append(y.min()); sh.append(np.interp(x,c[ci,0],c[ci,1]))
    # where the lids meet: one calm curve from corner to corner
    if 'falcon' not in f: t=np.clip((xs-x0)/(x1-x0),0,1); sh=ends[0]+(ends[1]-ends[0])*t-.075*np.sin(np.pi*t)**1.3
    r=lambda v:[round(float(z),4) for z in v]; return dict(up=r(up),lo=r(lo),shut=r(sh),x0=round(float(x0),4),x1=round(float(x1),4))
def build(n,pre=''):
    E=lambda s:rd('exr/%s%s%s.exr'%(pre,n,s)); has=lambda s:os.path.exists('exr/%s%s%s.exr'%(pre,n,s))
    a=E(''); C=a['Combined']; S=C.shape[0]; U=S/12; u=lambda k:int(round(U*k)); T=np.zeros((u(18),u(18),3),'f')
    if n=='headlight': # the paint mirrors one of the lamps at the edge of the frame: paint that out
        C=C.copy(); yy,xx=np.mgrid[0:S,0:S]/S; m=np.clip((xx-.90)/.03,0,1)*np.clip(1-(np.abs(yy-.59)-.08)/.04,0,1); C[...,:3]=C[...,:3]*(1-m[...,None])+np.median(C[int(S*.70):int(S*.74),int(S*.92):,:3],axis=(0,1))*m[...,None]
    def put(x,y,s,im): s=u(s); im=rs(im,s); T[u(y):u(y)+s,u(x):u(x)+s]=np.clip(im if im.ndim==3 else im[...,None],0,1)
    T[:S,:S]=enc(C[...,:3]); al=C[...,3]; k=int(round(S*.2)); put(12,6,6,1-al[k:S-k,k:S-k] if n in K else np.zeros((8,8)))
    if has('_shut') and n=='falcon': put(12,0,6,enc(E('_shut')['Combined'][...,:3]))
    if n in K: im,h=IR.make(K[n],N=1536); put(0,12,6,im**(1/2.2))
    if has('_shade'):
        s=E('_shade')['Combined']; L=lum(s); m=rs((1-al[k:S-k,k:S-k]),L.shape[0]); m=np.clip(m,0,1)*(m>.6); g=gaussian_filter(L*m,3)/np.maximum(gaussian_filter(m,3),1e-3); g2=gaussian_filter(L*m,30)/np.maximum(gaussian_filter(m,30),1e-4); L=np.where(gaussian_filter(m,3)>.4,g,g2); put(6,12,3,enc(L))
    D=a['Depth']; H=np.clip((13-D+2.2)/3.6,0,1); put(6,15,3,gaussian_filter(H,S*.006))
    b=E('_b')['Combined']; f=rs(C[...,:3],b.shape[0]); fr=lum(b)/np.maximum(lum(f),1e-3); fr=np.where(rs(al,b.shape[0])>.5,fr,.5); put(12,12,6,gaussian_filter(np.clip(fr,0,1),.6))
    return T,curves('exr/%s%s.json'%(pre,n)) if n in K else None
if __name__=='__main__':
    out,names=sys.argv[1],sys.argv[2].split(','); pre=sys.argv[3] if len(sys.argv)>3 else ''; sizes=json.loads(sys.argv[4]) if len(sys.argv)>4 else [900]
    os.makedirs(out,exist_ok=True); J=json.load(open(out+'/curves.json')) if os.path.exists(out+'/curves.json') else {}
    for n in names:
        T,c=build(n,pre); im=Image.fromarray((T*255+.5).astype('uint8'))
        if c: J[n]=c
        for s,q in sizes: im.resize((s,s),Image.LANCZOS).save('%s/%s-%d.webp'%(out,n,s),quality=q+(14 if n in ('lens','headlight','siren','button') else 0),method=6); print(n,s,os.path.getsize('%s/%s-%d.webp'%(out,n,s))//1024,'KB')
    json.dump(J,open(out+'/curves.json','w'))
