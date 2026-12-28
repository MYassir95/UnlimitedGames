"""Armour kit: grids of points become lipped plates with UVs in metres and distance-to-edge data."""
import bpy, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

WORK=os.environ['FIGURE_WORK'].rstrip('/')+'/'; PACKS=WORK+'packs/'; OUT=WORK+'out/'
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(f):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f); return [o for o in bpy.data.objects if o not in before]
def light(mood=False):
    """Even studio light, or with mood the arena's: one low gold key from the far left and a dim cool sky."""
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.42,.55,1); w.node_tree.nodes['Background'].inputs[1].default_value=.30 if mood else .55
    if mood:
        l=bpy.data.lights.new('key','SUN'); l.energy=5.2; l.color=(1,.80,.55); l.angle=.02; o=bpy.data.objects.new('key',l); o.rotation_euler=Vector((.72,-.50,-.62)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o)
    for loc,e,c,s in [((0,-2.5,2.4),26,(1,.72,.45),1.0)] if mood else [((2.5,-3.5,4),260,(1,.82,.62),1.5),((-3,2.5,3.5),300,(.55,.7,1),1.2),((-3,-3,1.5),60,(.8,.85,1),2)]:
        l=bpy.data.lights.new('a','AREA'); l.energy=e; l.color=c; l.size=s; o=bpy.data.objects.new('a',l); o.location=loc
        o.rotation_euler=(Vector((0,0,1))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o)
def cycles_device(scene):
    """Keep Metal on Macs. Elsewhere CPU works without a configured GPU."""
    device=os.environ.get('FIGURE_DEVICE','METAL' if sys.platform=='darwin' else 'CPU')
    if device=='CPU':
        scene.cycles.device='CPU'
        return
    p=bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type=device
    p.refresh_devices()
    for d in p.devices: d.use=d.type==device
    if not any(d.use for d in p.devices): raise RuntimeError(f'No Cycles device for {device}')
    scene.cycles.device='GPU'
def shot(path,loc=(0,-5,1.2),at=(0,0,.95),res=(700,900),lens=70,samples=32):
    s=bpy.context.scene; c=s.camera
    if not c:
        c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(c); s.camera=c
    c.data.lens=lens; c.location=loc; c.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=True
    cycles_device(s)
    s.render.resolution_x,s.render.resolution_y=res; s.render.filepath=path; s.view_settings.view_transform='AgX'; bpy.ops.render.render(write_still=True)

PARTS=[]
def lerp(a,b,t): return a+(b-a)*t
def sm(a,b,x):
    t=max(0,min(1,(x-a)/(b-a))) if a!=b else float(x>b); return t*t*(3-2*t)
def keyed(rows,z):
    """Smooth (Catmull-Rom) lookup in rows [(z, v1, v2..)] sorted by z."""
    zs=[r[0] for r in rows]
    if z<=zs[0]: return np.array(rows[0][1:],float)
    if z>=zs[-1]: return np.array(rows[-1][1:],float)
    i=max(j for j in range(len(zs)) if zs[j]<=z); i=min(i,len(rows)-2)
    t=(z-zs[i])/(zs[i+1]-zs[i]); g=lambda k:np.array(rows[max(0,min(len(rows)-1,k))][1:],float)
    p0,p1,p2,p3=g(i-1),g(i),g(i+1),g(i+2)
    return .5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3)
def smooth(R,n,closed):
    for _ in range(n):
        A=np.pad(R,((1,1),(0,0)),mode='edge'); R=(A[:-2]+2*A[1:-1]+A[2:])/4
        A=np.pad(R,((0,0),(1,1)),mode='wrap' if closed else 'edge'); R=(A[:,:-2]+2*A[:,1:-1]+A[:,2:])/4
    return R

def plate(name,P,mat,skin,centre,closed=False,lip=.007,thick_lip=True,shell=False):
    """P[row][col] points. Adds a folded lip on open borders. skin: callable(Vector)->{bone:w} or bone name."""
    P=np.array(P,float); nr,nc=P.shape[:2]
    # UV by average arc length, kept rectangular so texels stay square
    lv=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1))])
    Q=np.concatenate([P,P[:,:1]],1) if closed else P
    lu=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(Q,axis=1),axis=2).max(0))]); LU,LV=lu[-1],lv[-1]
    N=np.zeros_like(P)
    for i in range(nr):
        for j in range(nc):
            a=P[min(i+1,nr-1),j]-P[max(i-1,0),j]
            b=(P[i,(j+1)%nc]-P[i,(j-1)%nc]) if closed else P[i,min(j+1,nc-1)]-P[i,max(j-1,0)]
            n=np.cross(b,a); l=np.linalg.norm(n); N[i,j]=n/l if l>1e-9 else 0
    c=np.array(centre(P) if callable(centre) else centre,float)
    flip=np.sum(N*(P-c))<0
    if flip: N=-N
    verts=[tuple(p) for p in P.reshape(-1,3)]; faces=[]; uvs=[]; ds=[]
    idx=lambda i,j:i*nc+(j%nc)
    def add(f,uv,d):
        if flip: f,uv,d=f[::-1],uv[::-1],d[::-1]
        faces.append(f); uvs.append(uv); ds.append(d)
    dist=lambda u,v:((99,99) if closed else (u,LU-u))+(v,LV-v)
    for i in range(nr-1):
        for j in range(nc if closed else nc-1):
            c4=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)]
            add([idx(*q) for q in c4],[(lu[b],lv[a]) for a,b in c4],[dist(lu[b],lv[a]) for a,b in c4])
    if lip:
        def ring(cells,side):
            base=len(verts)
            for (i,j) in cells: verts.append(tuple(P[i,j%nc]-N[i,j%nc]*lip))
            for k in range(len(cells)-1):
                (i,j),(a,b)=cells[k],cells[k+1]
                f=[idx(i,j),base+k,base+k+1,idx(a,b)]
                off={'t':(0,lip),'b':(0,-lip),'l':(-lip,0),'r':(lip,0)}[side]
                uv=[(lu[j],lv[i]),(lu[j]+off[0],lv[i]+off[1]),(lu[b]+off[0],lv[a]+off[1]),(lu[b],lv[a])]
                if side in 'bl': pass
                if side in 'br': f,uv=f[::-1],uv[::-1]
                if side in 'lr': f,uv=f[::-1],uv[::-1]
                if side=='l' or side=='r': pass
                add(f,uv,[(0,0,0,0)]*4)
        cols=range(nc+1) if closed else range(nc)
        ring([(0,j) for j in cols],'b'); ring([(nr-1,j) for j in cols],'t')
        if not closed: ring([(i,0) for i in range(nr)],'l'); ring([(i,nc-1) for i in range(nr)],'r')
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); 
    u=me.uv_layers.new(name='UV'); a=me.uv_layers.new(name='DA'); b=me.uv_layers.new(name='DB')
    k=0
    for f,uv,d in zip(faces,uvs,ds):
        for q in range(len(f)): u.data[k].uv=uv[q]; a.data[k].uv=d[q][:2]; b.data[k].uv=d[q][2:]; k+=1
    return finish(name,me,mat,skin)

def finish(name,me,mat,skin,angle=38):
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=math.radians(angle))
    if skin is not None:
        groups={}
        for v in me.vertices:
            w=skin if isinstance(skin,str) else skin(v.co)
            if isinstance(w,str): w={w:1}
            t=sum(w.values())
            for g,x in w.items():
                if x>0:
                    if g not in groups: groups[g]=o.vertex_groups.new(name=g)
                    groups[g].add([v.index],x/t,'REPLACE')
    PARTS.append(o); return o

def plain(name,verts,faces,mat,skin,uvscale=1,angle=38):
    """Loose mesh: box-projected UVs in metres, no edge data."""
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts],[],faces)
    import bmesh
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    u=me.uv_layers.new(name='UV'); a=me.uv_layers.new(name='DA'); b=me.uv_layers.new(name='DB')
    bpy.context.view_layer.update()
    for p in me.polygons:
        n=p.normal; ax=max(range(3),key=lambda i:abs(n[i])); o=[i for i in range(3) if i!=ax]
        for li in p.loop_indices:
            co=me.vertices[me.loops[li].vertex_index].co; u.data[li].uv=(co[o[0]]+ax*3,co[o[1]]); a.data[li].uv=(.05,.05); b.data[li].uv=(.05,.05)
    return finish(name,me,mat,skin,angle)

def lathe(name,prof,origin,axis,mat,skin,n=12):
    """prof [(r,h)] revolved about axis from origin."""
    ax=Vector(axis).normalized(); q=Vector((0,0,1)).rotation_difference(ax); V=[];F=[]
    for r,h in prof:
        for k in range(n): t=k/n*math.tau; V.append(Vector(origin)+q@Vector((r*math.cos(t),r*math.sin(t),h)))
    for i in range(len(prof)-1):
        for k in range(n): F.append([i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k])
    F.append(list(range(n))[::-1]); F.append([(len(prof)-1)*n+k for k in range(n)])
    return plain(name,V,F,mat,skin)

# ---------------------------------------------------------------- shaders
class Sh:
    """Small expression helper over shader nodes."""
    def __init__(s,name):
        s.m=bpy.data.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.t.nodes.clear(); s.m.use_backface_culling=False
    def n(s,kind,**props):
        x=s.t.nodes.new(kind)
        for k,v in props.items(): setattr(x,k,v)
        return x
    def put(s,sock,v):
        if hasattr(v,'is_output'): s.t.links.new(v,sock)
        else:
            if isinstance(v,(tuple,list)) and len(v)==3 and sock.type=='RGBA': v=(*v,1)
            sock.default_value=v
    def math(s,op,a,b=0,c=None,clamp=False):
        x=s.n('ShaderNodeMath',operation=op,use_clamp=clamp); s.put(x.inputs[0],a); s.put(x.inputs[1],b)
        if c is not None: s.put(x.inputs[2],c)
        return x.outputs[0]
    def ramp(s,v,a,b,c=0,d=1):
        x=s.n('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP'); 
        for i,q in enumerate((v,a,b,c,d)): s.put(x.inputs[i],q)
        return x.outputs[0]
    def noise(s,scale,detail=4,rough=.55,vec=None,dist=0):
        x=s.n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value=scale; x.inputs['Detail'].default_value=detail; x.inputs['Roughness'].default_value=rough; x.inputs['Distortion'].default_value=dist
        s.put(x.inputs['Vector'],vec if vec is not None else s.pos); return x.outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        x=s.n('ShaderNodeMix',data_type='RGBA',blend_type=mode); s.put(x.inputs[0],f); s.put(x.inputs[6],a); s.put(x.inputs[7],b); return x.outputs[2]
    @property
    def pos(s):
        if not hasattr(s,'_p'): s._p=s.n('ShaderNodeTexCoord').outputs['Object']
        return s._p
    def uv(s,layer):
        x=s.n('ShaderNodeUVMap',uv_map=layer); y=s.n('ShaderNodeSeparateXYZ'); s.t.links.new(x.outputs[0],y.inputs[0]); return y.outputs[0],y.outputs[1]
    def edge(s):
        """0 at a plate's border, in metres."""
        a,b=s.uv('DA'); c,d=s.uv('DB'); return s.math('MINIMUM',s.math('MINIMUM',a,b),s.math('MINIMUM',c,d))
    def worn(s,radius):
        """High on geometric corners."""
        b=s.n('ShaderNodeBevel',samples=6); b.inputs[0].default_value=radius; g=s.n('ShaderNodeNewGeometry')
        d=s.n('ShaderNodeVectorMath',operation='DOT_PRODUCT'); s.t.links.new(b.outputs[0],d.inputs[0]); s.t.links.new(g.outputs['Normal'],d.inputs[1])
        return s.ramp(s.math('SUBTRACT',1,d.outputs['Value']),.01,.2)
    def ao(s,dist=.05):
        a=s.n('ShaderNodeAmbientOcclusion',samples=8); a.inputs['Distance'].default_value=dist; return a.outputs['AO']
    def done(s,color,rough,metal,height,strength=1.0,dist=.002,bevel=.0025):
        s.out=s.n('ShaderNodeOutputMaterial'); p=s.n('ShaderNodeBsdfPrincipled'); s.put(p.inputs['Base Color'],color); s.put(p.inputs['Roughness'],rough); s.put(p.inputs['Metallic'],metal)
        bp=s.n('ShaderNodeBump'); bp.inputs['Strength'].default_value=strength; bp.inputs['Distance'].default_value=dist; s.put(bp.inputs['Height'],height)
        bv=s.n('ShaderNodeBevel',samples=6); bv.inputs[0].default_value=bevel; s.t.links.new(bv.outputs[0],bp.inputs['Normal']); s.t.links.new(bp.outputs[0],p.inputs['Normal'])
        s.t.links.new(p.outputs[0],s.out.inputs[0]); s.p=p
        e1=s.n('ShaderNodeEmission'); s.put(e1.inputs[0],color); s.ecolor=e1
        cb=s.n('ShaderNodeCombineColor'); s.put(cb.inputs[0],0); s.put(cb.inputs[1],rough); s.put(cb.inputs[2],metal); e2=s.n('ShaderNodeEmission'); s.t.links.new(cb.outputs[0],e2.inputs[0]); s.eorm=e2
        s.m['sh']=1; ALL.append(s); return s.m
    def show(s,which):
        s.t.links.new({'pbr':s.p,'color':s.ecolor,'orm':s.eorm}[which].outputs[0],s.out.inputs[0])
ALL=[]

def steel(name,base,bright,trim=None,trimw=.011,rust=.5,rivets=True,flute=0,holes=None):
    s=Sh(name); e=s.edge(); big=s.noise(7,3); fine=s.noise(60,5,.65); mid=s.noise(22,4)
    s1=s.ramp(s.noise(1,2,.6,vec=turned(s,(420,14,60),(.5,.9,.3)),dist=.4),.63,.70); s2=s.ramp(s.noise(1,2,.6,vec=turned(s,(30,460,12),(1.1,.2,.8)),dist=.4),.64,.71)
    scratch=s.math('MULTIPLY',s.math('MAXIMUM',s1,s2),s.ramp(s.noise(11,3),.42,.62)); dent=s.noise(17,1,.4)
    wear=s.worn(.006); near=s.ramp(e,.0,.006,1,0)
    height=s.n('ShaderNodeSeparateXYZ'); s.put(height.inputs[0],s.pos); hz=height.outputs[2]
    soot=s.math('MULTIPLY',s.ramp(s.math('ADD',hz,s.math('MULTIPLY',mid,.5)),.25,.75,1,0),.75)
    grime=s.math('MAXIMUM',s.math('MAXIMUM',s.ramp(s.ao(.06),.4,1.0,1,0),soot),s.math('MULTIPLY',s.ramp(s.noise(4.5,5,.62),.5,.68),.72))
    c=s.mix(s.ramp(big,.35,.68),[x*.72 for x in base],[x*1.18 for x in base])
    c=s.mix(s.math('MULTIPLY',scratch,.38),c,bright)
    # pitted, darkened old metal
    pits=s.ramp(mid,.52,.70); c=s.mix(s.math('MULTIPLY',pits,.55),c,[x*.45 for x in base])
    rustm=s.math('MULTIPLY',s.ramp(s.math('ADD',s.math('MULTIPLY',mid,.6),s.math('MULTIPLY',grime,.45)),.46,.72),rust)
    metal=.92; h=s.math('ADD',s.math('ADD',s.math('MULTIPLY',big,1.6),s.math('MULTIPLY',dent,1.5)),s.math('ADD',s.math('MULTIPLY',mid,.5),s.math('MULTIPLY',fine,.12)))
    h=s.math('SUBTRACT',h,s.math('MULTIPLY',pits,.25))
    if trim:
        band=s.ramp(e,trimw-.0012,trimw+.0012,1,0); c=s.mix(band,c,s.mix(s.ramp(mid,.4,.65),trim,[x*.55 for x in trim])); h=s.math('ADD',h,s.math('MULTIPLY',band,.9))
        groove=s.math('MULTIPLY',s.ramp(e,trimw,trimw+.0018),s.ramp(e,trimw+.002,trimw+.0045,1,0)); c=s.mix(s.math('MULTIPLY',groove,.75),c,(.012,.011,.01))
    else:
        groove=s.math('MULTIPLY',s.ramp(e,.006,.0075),s.ramp(e,.0085,.0105,1,0)); c=s.mix(s.math('MULTIPLY',groove,.6),c,(.014,.013,.012)); h=s.math('SUBTRACT',h,s.math('MULTIPLY',groove,.8))
    if rivets:
        u,v=s.uv('UV'); a,b=s.uv('DA'); lo,hi=s.uv('DB'); rv=trimw*.5 if trim else .018
        dv=s.math('ABSOLUTE',s.math('SUBTRACT',s.math('MINIMUM',lo,hi),rv)); du=s.math('ABSOLUTE',s.math('SUBTRACT',s.math('FRACT',s.math('DIVIDE',u,.052)),.5)); du=s.math('MULTIPLY',du,.052)
        r=s.math('SQRT',s.math('ADD',s.math('MULTIPLY',dv,dv),s.math('MULTIPLY',du,du))); head=s.ramp(r,.0015,.0042,1,0); ring=s.math('MULTIPLY',s.ramp(r,.0036,.0046),s.ramp(r,.0048,.0066,1,0))
        c=s.mix(ring,c,(.012,.011,.01)); c=s.mix(s.math('MULTIPLY',head,.7),c,bright); h=s.math('ADD',h,s.math('MULTIPLY',head,1.3))
    c=s.mix(s.math('MULTIPLY',grime,.78),c,(.016,.013,.011))
    c=s.mix(rustm,c,s.mix(fine,(.10,.034,.012),(.045,.018,.01)))
    edge=s.math('MULTIPLY',s.math('MAXIMUM',wear,s.math('MULTIPLY',near,.6)),s.ramp(s.noise(38,4),.36,.58)); c=s.mix(s.math('MULTIPLY',edge,.85),c,bright if not trim else [min(1,x*1.7) for x in trim])
    rough=s.math('ADD',.34,s.math('ADD',s.math('MULTIPLY',big,.16),s.math('ADD',s.math('MULTIPLY',pits,.12),s.math('MULTIPLY',s.math('MAXIMUM',grime,rustm),.32))))
    rough=s.math('SUBTRACT',rough,s.math('MULTIPLY',edge,.14))
    metal=s.math('SUBTRACT',.95,s.math('MULTIPLY',s.math('MAXIMUM',rustm,s.math('MULTIPLY',grime,.6)),.75))
    return s.done(c,rough,metal,h,.55,.0022)
def turned(s,k,r):
    x=s.n('ShaderNodeMapping',vector_type='POINT'); s.put(x.inputs[0],s.pos); x.inputs['Rotation'].default_value=r
    y=s.n('ShaderNodeVectorMath',operation='MULTIPLY'); s.t.links.new(x.outputs[0],y.inputs[0]); y.inputs[1].default_value=k; return y.outputs[0]
def scaled(s,k):
    x=s.n('ShaderNodeVectorMath',operation='MULTIPLY'); s.put(x.inputs[0],s.pos); x.inputs[1].default_value=k; return x.outputs[0]

def cloth(name,base,dirt,weave=700,torn=.05,folds=0):
    s=Sh(name); e=s.edge(); u,v=s.uv('UV'); big=s.noise(5,5,.6); mid=s.noise(24,5,.65); fine=s.noise(180,3)
    w=s.math('MULTIPLY',s.math('SINE',s.math('MULTIPLY',u,weave)),s.math('SINE',s.math('MULTIPLY',v,weave)))
    c=s.mix(s.ramp(big,.3,.7),[x*.6 for x in base],[x*1.3 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(fine,.35,.65),.3),c,[x*.5 for x in base])
    fade=s.math('MULTIPLY',s.ramp(mid,.5,.72),.4); c=s.mix(fade,c,[x*.6+.05 for x in base])
    c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.06),.3,.95,1,0),.7),c,[x*.12 for x in base])
    lo,hi=s.uv('DB'); mud=s.ramp(s.math('ADD',lo,s.math('MULTIPLY',mid,-.35)),-.12,.22,1,0); c=s.mix(s.math('MULTIPLY',mud,torn*16 if torn<.06 else .8,clamp=True),c,dirt)
    h=s.math('ADD',s.math('MULTIPLY',w,.25),s.math('ADD',s.math('MULTIPLY',mid,1.6),s.math('MULTIPLY',big,2)))
    return s.done(c,s.math('ADD',.8,s.math('MULTIPLY',fine,.18)),0.0,h,.6,.0025)

def mail(name,col):
    s=Sh(name); u,v=s.uv('UV'); k=.0095
    # interlocking rows of rings
    row=s.math('DIVIDE',v,k*.62); fr=s.math('FRACT',row); odd=s.math('MODULO',s.math('FLOOR',row),2.0)
    x=s.math('FRACT',s.math('ADD',s.math('DIVIDE',u,k),s.math('MULTIPLY',odd,.5)))
    dx=s.math('SUBTRACT',x,.5); dy=s.math('MULTIPLY',s.math('SUBTRACT',fr,.5),.72); r=s.math('SQRT',s.math('ADD',s.math('MULTIPLY',dx,dx),s.math('MULTIPLY',dy,dy)))
    ring=s.math('MULTIPLY',s.ramp(r,.18,.3),s.ramp(r,.36,.48,1,0)); big=s.noise(9,4); mid=s.noise(30,4)
    c=s.mix(ring,(.008,.008,.009),s.mix(s.ramp(big,.35,.65),[q*.6 for q in col],col)); c=s.mix(s.math('MULTIPLY',s.ramp(mid,.5,.7),.45),c,(.07,.03,.014)); c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.05),.3,.9,1,0),.75),c,(.01,.009,.008))
    return s.done(c,.46,s.math('MULTIPLY',ring,.85),ring,.8,.003)

def leather(name,base):
    s=Sh(name); e=s.edge(); big=s.noise(12,4); cr=s.n('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE'); cr.inputs['Scale'].default_value=150; s.put(cr.inputs['Vector'],s.pos); crack=s.ramp(cr.outputs[0],.0,.12,1,0)
    c=s.mix(s.ramp(big,.3,.7),[x*.6 for x in base],[x*1.35 for x in base]); c=s.mix(s.math('MULTIPLY',crack,.4),c,[x*.4 for x in base])
    w=s.math('MAXIMUM',s.worn(.005),s.math('MULTIPLY',s.ramp(e,0,.004,1,0),.5)); c=s.mix(s.math('MULTIPLY',w,.5),c,[min(1,x*2.4) for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.04),.3,.9,1,0),.75),c,(.012,.009,.007))
    st=s.math('MULTIPLY',s.ramp(e,.0035,.0045),s.ramp(e,.0052,.0062,1,0)); u,v=s.uv('UV'); st=s.math('MULTIPLY',st,s.ramp(s.math('FRACT',s.math('DIVIDE',u,.009)),.3,.4)); c=s.mix(s.math('MULTIPLY',st,.6),c,[min(1,x*2.8) for x in base])
    return s.done(c,s.math('ADD',.52,s.math('MULTIPLY',big,.25)),0.0,s.math('ADD',s.math('MULTIPLY',crack,-.5),s.math('MULTIPLY',big,1.2)),.5,.002)

def flat(name,col,rough=.9,metal=0.0):
    s=Sh(name); return s.done(col,rough,metal,0.0,0)
