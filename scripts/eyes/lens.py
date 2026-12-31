from kit import *
from PIL import Image, ImageDraw, ImageFont
A=args(size=600,spp=24,out='exr/lens.exr',ri=.40); S=start(); setmode(A); t0=time.time(); rng=np.random.default_rng(2)
def ringtext(txt,N=2048,r=.90,size=74):
    im=Image.new('L',(N,N)); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',size); a=math.radians(212); step=size*.78/(r*N/2)
    for ch in txt:
        g=Image.new('L',(size*2,size*2)); d=ImageDraw.Draw(g); b=d.textbbox((0,0),ch,font=f); d.text((size-(b[0]+b[2])/2,size*.52),ch,font=f,fill=255); g=g.rotate(math.degrees(a)-90,resample=Image.BICUBIC); x=N/2+math.cos(a)*r*N/2; y=N/2-math.sin(a)*r*N/2; im.paste(255,(int(x-size),int(y-size)),g); a-=step*(.45 if ch in ' 1.:' else 1)
    return np.asarray(im)/255.
txt=ringtext('FIRE & SMOKE   F/1.4   WHICH FLOOR?')
m,n,p=principled('metal',Base_Color=(.018,.018,.020,1),Roughness=.36,Metallic=.0,Specular_IOR_Level=.7); t=n.nodes.new('ShaderNodeTexImage'); t.image=image('txt',(np.stack([txt]*3,-1)*np.array((.95,.90,.80))+(1-txt[...,None])*np.array((.018,.018,.020)))); n.links.new(t.outputs[0],p.inputs['Base Color'])
R=1.98; lathe('front',[(2.02,.40),(1.99,.49),(1.96,.515),(1.93,.52),(1.66,.52),(1.63,.51),(1.60,.47)],m,uvR=R,nu=512)
m2,n,p=principled('ribs',Base_Color=(.012,.012,.013,1),Roughness=.52,Specular_IOR_Level=.6); prof=[]; k=16
for i in range(k):
    r=1.60-.40*i/k; z=.46-.62*i/k; prof+=[(r,z),(r-.004,z-.018),(r-.020,z-.030)]
lathe('ribs',prof+[(1.19,-.17),(1.13,-.15),(1.10,-.17),(1.09,-.24)],m2,nu=384)
m3,n,p=principled('knurl',Base_Color=(.014,.014,.015,1),Roughness=.42,Specular_IOR_Level=.6); nu=1200; a=np.linspace(0,2*np.pi,nu,endpoint=False); teeth=.5+.5*np.clip(np.sin(a*150)*3,-1,1); V=[]
for r,z,g in ((2.02,.40,0),(2.06,.30,0),(2.10,.22,0),(2.16,.20,0),(2.20,.10,1),(2.42,-.05,1),(2.62,-.45,1),(2.7,-1.2,0)): rr=r+.045*teeth*g; V.append(np.c_[rr*np.cos(a),rr*np.sin(a),np.full(nu,z)])
mesh('knurl',np.concatenate(V),grid(nu,len(V)),m3)
m4,n,p=principled('plate',Base_Color=(.020,.021,.024,1),Roughness=.55); nz=n.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=190; b=n.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.5; b.inputs['Distance'].default_value=.01; n.links.new(nz.outputs[0],b.inputs['Height']); n.links.new(b.outputs[0],p.inputs['Normal'])
mesh('plate',[[-9,-9,-.9],[9,-9,-.9],[9,9,-.9],[-9,9,-.9]],[[0,1,2,3]],m4,smooth=False)
# tally light
m5,n,o=mat('led'); e=n.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(1,.03,.015,1); e.inputs[1].default_value=26; n.links.new(e.outputs[0],o.inputs[0]); q=lathe('led',[(.085,-.86),(.07,-.80),(.04,-.775),(.001,-.77)],m5,nu=48); q.location=(-3.02,1.30,0)
# the glass itself is drawn live (LENS in src/eye/shaders.js)
# aperture blades
m6,n,p=principled('blade',Base_Color=(.05,.05,.055,1),Roughness=.30,Metallic=.9); B=9; ri=A['ri']; tw=math.radians(26)
for i in range(B):
    a0=2*np.pi*i/B; a1=2*np.pi*(i+1.0)/B; pi=[(ri*math.cos(a0),ri*math.sin(a0)),(ri*math.cos(a1),ri*math.sin(a1)),(1.2*math.cos(a1+tw),1.2*math.sin(a1+tw)),(1.2*math.cos((a0+a1)/2+tw),1.2*math.sin((a0+a1)/2+tw)),(1.2*math.cos(a0+tw),1.2*math.sin(a0+tw))]; tl=[.0,.05,.09,.03,-.02]; mesh('b%d'%i,[(x,y,-1.12+t_) for (x,y),t_ in zip(pi,tl)],[[0,1,2,3,4]],m6,smooth=False)
m7,n,o=mat('deep'); e=n.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(.10,.012,.004,1); e.inputs[1].default_value=.25; n.links.new(e.outputs[0],o.inputs[0]); lathe('deep',[(1.2,-1.6),(.001,-1.6)],m7)
K=A.get('light',1.0); hf=()
area((-4.8,5.0,2.2),(4,1.0),900*K,(.50,.68,1),hide_from=hf); area((-5.5,-3.5,1.2),(1,4),160*K,(.40,.50,1),hide_from=hf); area((5.8,-1.6,.8),(.8,4),190*K,(1,.30,.08),hide_from=hf); area((-.7,.9,-.62),(.5,.5),7*K,(.55,.65,1),to=(.3,-.3,-1.2))
print('BUILT %.1fs'%(time.time()-t0)); shoot(S,A,fov=6.2,focus=-.35,fstop=.20,world=(.006,.007,.010))
