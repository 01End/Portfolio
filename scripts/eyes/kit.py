import bpy, numpy as np, sys, json, math, time, os
from mathutils import Vector
import iris as IR
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def args(**A):
    for a in sys.argv[sys.argv.index('--')+1:]:
        k,v=a.split('=',1)
        try: v=json.loads(v)
        except Exception:
            try: v=float(v)
            except Exception: pass
        A[k]=v
    return A
MODE='open'; ONLY=None; NL=[0]
def setmode(A):
    global MODE,ONLY; MODE=A.get('mode','open'); ONLY=A.get('only') if MODE=='b' else None
def start():
    bpy.ops.wm.read_factory_settings(use_empty=True); return bpy.context.scene
def link(o): bpy.context.scene.collection.objects.link(o); return o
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
def mesh(name,V,F,m,uv=None,col=None,smooth=True):
    me=bpy.data.meshes.new(name); V=np.asarray(V,'f'); F=np.asarray(F,'i'); k=F.shape[1]
    me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,k,dtype='i'))
    if smooth: me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    if uv is not None: me.uv_layers.new(name='uv').data.foreach_set('uv',np.asarray(uv)[F.ravel()].astype('f').ravel())
    if col is not None: me.color_attributes.new('col','FLOAT_COLOR','POINT').data.foreach_set('color',np.c_[col,np.ones(len(col))].astype('f').ravel())
    me.update(calc_edges=True); me.validate(); me.materials.append(m); return link(bpy.data.objects.new(name,me))
def grid(nu,nv,wrap=True):
    i,j=np.mgrid[0:nv-1,0:nu if wrap else nu-1]; a=i*nu+j; b=i*nu+(j+1)%nu; return np.stack([a,b,b+nu,a+nu],-1).reshape(-1,4)
def lathe(name,prof,m,parent=None,uvR=None,nu=256):
    a=np.linspace(0,2*np.pi,nu,endpoint=False); P=np.array(prof); V=np.stack([P[:,0:1]*np.cos(a),P[:,0:1]*np.sin(a),np.repeat(P[:,1:2],nu,1)],-1).reshape(-1,3)
    o=mesh(name,V,grid(nu,len(P)),m,uv=None if uvR is None else V[:,:2]/uvR/2+.5); o.parent=parent; return o
def curves(name,P,rad,col,m,point=False):
    """P: (n, points, 3); rad: broadcastable to (n, points)"""
    n,M=P.shape[:2]; c=bpy.data.hair_curves.new(name); c.add_curves([M]*n); c.attributes['position'].data.foreach_set('vector',P.astype('f').ravel())
    r=c.attributes.get('radius') or c.attributes.new('radius','FLOAT','POINT'); r.data.foreach_set('value',np.broadcast_to(rad,(n,M)).astype('f').ravel())
    if col is not None:
        a=c.attributes.new('col','FLOAT_COLOR','POINT' if point else 'CURVE'); a.data.foreach_set('color',np.concatenate([col,np.ones(col.shape[:-1]+(1,))],-1).astype('f').ravel())
    c.materials.append(m); return link(bpy.data.objects.new(name,c))
def hair(name='hair',rough=.32,rad=.45,coat=.25):
    m,n,o=mat(name); h=n.nodes.new('ShaderNodeBsdfHairPrincipled'); h.model='CHIANG'; h.parametrization='COLOR'; h.inputs['Roughness'].default_value=rough; h.inputs['Radial Roughness'].default_value=rad; h.inputs['Coat'].default_value=coat
    a=n.nodes.new('ShaderNodeAttribute'); a.attribute_name='col'; n.links.new(a.outputs['Color'],h.inputs['Color']); n.links.new(h.outputs[0],o.inputs[0]); return m
def clear(name,ior=1.376,tint=None,fac=.0):
    m,n,o=mat(name); g=n.nodes.new('ShaderNodeBsdfGlass'); g.inputs['IOR'].default_value=ior; g.inputs['Roughness'].default_value=0; t=n.nodes.new('ShaderNodeBsdfTransparent'); l=n.nodes.new('ShaderNodeLightPath'); x=n.nodes.new('ShaderNodeMixShader')
    n.links.new(l.outputs['Is Shadow Ray'],x.inputs[0]); n.links.new(g.outputs[0],x.inputs[1]); n.links.new(t.outputs[0],x.inputs[2]); n.links.new(x.outputs[0],o.inputs[0]); return m
def coated(name,color,f0,power=3.0):
    """thin coated glass: see through it, with a coloured mirror image on top"""
    m,n,o=mat(name); t=n.nodes.new('ShaderNodeBsdfTransparent'); g=n.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=0; g.inputs['Color'].default_value=(*color,1); lw=n.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value=.12
    ma=n.nodes.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=.5; ma.inputs[2].default_value=f0; n.links.new(lw.outputs['Fresnel'],ma.inputs[0]); lp=n.nodes.new('ShaderNodeLightPath'); mm=n.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY'; su=n.nodes.new('ShaderNodeMath'); su.operation='SUBTRACT'; su.inputs[0].default_value=1; n.links.new(lp.outputs['Is Shadow Ray'],su.inputs[1]); n.links.new(ma.outputs[0],mm.inputs[0]); n.links.new(su.outputs[0],mm.inputs[1])
    x=n.nodes.new('ShaderNodeMixShader'); n.links.new(mm.outputs[0],x.inputs[0]); n.links.new(t.outputs[0],x.inputs[1]); n.links.new(g.outputs[0],x.inputs[2]); n.links.new(x.outputs[0],o.inputs[0]); return m
def eyeball(kind,R,emit,white=(.36,.26,.20),gaze=(0,0),bulge=.47,parentname='eye'):
    e=link(bpy.data.objects.new(parentname,None)); zl=math.sqrt(1-R*R)
    if MODE!='beauty':
        if MODE=='shade': mm,n,p=principled('w',Base_Color=(.8,.8,.8,1),Roughness=1,Specular_IOR_Level=0)
        else: mm,n,o=mat('hole'); h=n.nodes.new('ShaderNodeHoldout'); n.links.new(h.outputs[0],o.inputs[0])
        a=np.linspace(math.asin(R)-.05,math.pi*.75,60); lathe('white',np.c_[np.sin(a),np.cos(a)],mm,e); r=np.linspace(1.03,.001,40)*R; q=lathe('iris',np.c_[r,zl-.03+.07*(1-(r/R)**2)],mm,e); return e,q,mm
    m,n,p=principled('white',Base_Color=(*white,1),Roughness=.18,Specular_IOR_Level=.6); a=np.linspace(math.asin(R)-.05,math.pi*.75,60); lathe('white',np.c_[np.sin(a),np.cos(a)],m,e)
    im,hh=IR.make(kind); m,n,p=principled('iris',Roughness=.6); p.inputs['Specular IOR Level'].default_value=0
    t=n.nodes.new('ShaderNodeTexImage'); t.image=image('iris',im); n.links.new(t.outputs[0],p.inputs['Base Color']); h=n.nodes.new('ShaderNodeTexImage'); h.image=image('irish',hh,False); b=n.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.55; b.inputs['Distance'].default_value=.03; n.links.new(h.outputs[0],b.inputs['Height']); n.links.new(b.outputs[0],p.inputs['Normal']); n.links.new(t.outputs[0],p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value=emit
    r=np.linspace(1.03,.001,40)*R; lathe('iris',np.c_[r,zl-.03+.07*(1-(r/R)**2)],m,e,uvR=R)
    g=clear('cornea'); s=bulge; Rc=(R*R+s*s)/(2*s); a=np.linspace(math.asin(min(.9999,R/Rc)),.0005,60); c=lathe('cornea',np.c_[Rc*np.sin(a)*1.004,zl+s-Rc+Rc*np.cos(a)],g,e)
    e.rotation_euler=(-gaze[1],gaze[0],0); return e,c,g
def card(arr,w,h,c,power,z=7.5,fade=.16):
    H,W=arr.shape[:2]; u=np.linspace(0,1,W)[None]; v=np.linspace(0,1,H)[:,None]; arr=arr*(sm(0,fade,u)*sm(0,fade,1-u)*sm(0,fade,v)*sm(0,fade,1-v))[...,None]
    m,n,o=mat('card'); e=n.nodes.new('ShaderNodeEmission'); t=n.nodes.new('ShaderNodeTexImage'); t.image=image('card',arr); t.extension='CLIP'; n.links.new(t.outputs[0],e.inputs[0]); e.inputs[1].default_value=power; n.links.new(e.outputs[0],o.inputs[0]); m.cycles.emission_sampling='NONE'
    x,y=c; ob=mesh('card',[[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]],[[0,1,2,3]],m,uv=[[0,0],[1,0],[1,1],[0,1]],smooth=False)
    ob.visible_camera=ob.visible_diffuse=ob.visible_transmission=ob.visible_volume_scatter=ob.visible_shadow=False; return ob
def area(loc,size,power,col,to=(0,0,.4),hide_from=()):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=size; l.energy=power if ONLY is None or NL[0] in ONLY else 0; NL[0]+=1; l.color=col; o=link(bpy.data.objects.new('a',l)); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    if hide_from:
        c=bpy.data.collections.new('nolight')
        for h in hide_from: c.objects.link(h)
        o.light_linking.receiver_collection=c
        for q in c.collection_objects: q.light_linking.link_state='EXCLUDE'
    return o
def shoot(S,A,cx=0,cy=0,fov=3.7,focus=.62,fstop=.2,world=(.010,.011,.014),D=13.):
    W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; b=W.node_tree.nodes['Background']; b.inputs[0].default_value=(*world,1); b.inputs[1].default_value=1
    cd=bpy.data.cameras.new('c'); cam=link(bpy.data.objects.new('c',cd)); cam.location=(A.get('cx',cx),A.get('cy',cy),D); cd.lens_unit='FOV'; cd.sensor_fit='HORIZONTAL'; cd.angle=2*math.atan(A.get('fov',fov)/2/(D-.6)); cd.dof.use_dof=True; cd.dof.focus_distance=D-A.get('focus',focus); cd.dof.aperture_fstop=A.get('fstop',fstop); S.camera=cam
    r=S.render; r.engine='CYCLES'; c=S.cycles; c.device='CPU'; c.samples=A['spp']; c.use_adaptive_sampling=True; c.adaptive_threshold=.015; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=8; c.transparent_max_bounces=24; c.sample_clamp_indirect=6; c.sample_clamp_direct=30; c.caustics_reflective=c.caustics_refractive=False; c.seed=A.get('rs',0)
    r.threads_mode='FIXED'; r.threads=int(A.get('threads',4)); r.resolution_x=r.resolution_y=int(A['size']); r.resolution_percentage=100; r.film_transparent=True
    if A.get('crop'):
        k=A['crop']; r.use_border=r.use_crop_to_border=True; r.border_min_x=r.border_min_y=.5-k; r.border_max_x=r.border_max_y=.5+k
    S.view_layers[0].use_pass_z=True; r.filepath=os.path.abspath(A['out']); 
    try: r.image_settings.media_type='MULTI_LAYER_IMAGE'
    except Exception: pass
    r.image_settings.file_format='OPEN_EXR_MULTILAYER'; r.image_settings.color_depth='16'; r.image_settings.exr_codec='ZIP'
    t=time.time(); bpy.ops.render.render(write_still=True); print('RENDER %s %.1fs'%(A['out'],time.time()-t),flush=True)
