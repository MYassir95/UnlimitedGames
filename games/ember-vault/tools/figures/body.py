"""The shared CC0 body: rig, gripping hands and helpers that wrap clothing around it without clipping."""
random.seed(4); np.random.seed(4)
reset(); imp(PACKS+'base/g/Superhero_Male_FullBody.gltf')
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; body=bpy.data.objects['SuperHero_Male']
for o in list(bpy.data.objects):
    if o not in (rig,body): bpy.data.objects.remove(o)
J={b.name:rig.matrix_world@b.head_local for b in rig.data.bones}
# ---- fists: bake the grip into the mesh so the exported rig needs no finger bones
before=set(bpy.data.objects); acts=set(bpy.data.actions); imp(PACKS+'ual/Unreal-Godot/UAL1_Standard.glb')
lib=[o for o in bpy.data.objects if o not in before]; larm=[o for o in lib if o.type=='ARMATURE'][0]
def fingers(clip,frame=0):
    a=bpy.data.actions[clip]; larm.animation_data.action=a; larm.animation_data.action_slot=a.slots[0]; bpy.context.scene.frame_set(frame); bpy.context.view_layer.update()
    return {b.name:b.matrix_basis.copy() for b in larm.pose.bones}
grip_r=fingers('Sword_Idle'); grip_l=fingers('Idle_Torch_Loop' if LEFT_GRIPS else 'Idle_Loop')
rig.animation_data_clear()
fing=('index','middle','ring','pinky','thumb')
for b in rig.pose.bones:
    b.rotation_mode='QUATERNION'
    b.matrix_basis=(grip_l if b.name.endswith('_l') else grip_r)[b.name] if b.name.startswith(fing) else Matrix()
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get(); ev=body.evaluated_get(dg); me=ev.to_mesh(); W=body.matrix_world
BV=[W@v.co for v in me.vertices]; BN=[(W.to_3x3()@v.normal).normalized() for v in me.vertices]; BF=[list(p.vertices) for p in me.polygons]
names=[g.name for g in body.vertex_groups]
def fold(n): 
    for f in fing:
        if n.startswith(f): return 'hand_'+n[-1]
    if n.startswith('ball_leaf'): return 'ball_'+n[-1]
    return n
BW=[]
for v in body.data.vertices:
    d={}
    for g in v.groups:
        n=fold(names[g.group]); d[n]=d.get(n,0)+g.weight
    BW.append(d)
for o in lib: bpy.data.objects.remove(o)
bvh=BVHTree.FromPolygons(BV,BF)
def body_skin(co):
    p,n,i,d=bvh.find_nearest(co); f=BF[i]; out={}
    ws=[1/((BV[k]-p).length+1e-4) for k in f]; t=sum(ws)
    for k,w in zip(f,ws):
        for g,x in BW[k].items(): out[g]=out.get(g,0)+x*w/t
    return {g:x for g,x in out.items() if x>.03}
def ray(o,d,far=.3):
    h=bvh.ray_cast(Vector(o),Vector(d).normalized(),far); return h[3] if h[0] else None

def under(name,keep,mat,grow,ratio,smooths=6):
    ids=sorted({k for f in BF if keep(sum((BV[k] for k in f),Vector())/len(f)) for k in f}); m={k:i for i,k in enumerate(ids)}
    fs=[[m[k] for k in f] for f in BF if all(k in m for k in f) and keep(sum((BV[k] for k in f),Vector())/len(f))]
    nb=[set() for _ in ids]
    for f in fs:
        for i in range(len(f)): nb[f[i]].add(f[i-1]); nb[f[i-1]].add(f[i])
    P=[BV[k].copy() for k in ids]
    for _ in range(smooths): P=[(p+sum((P[q] for q in n),Vector())/len(n))/2 if n else p for p,n in zip(P,nb)]
    P=[p+BN[k]*grow for p,k in zip(P,ids)]
    o=plain(name,P,fs,mat,body_skin)
    md=o.modifiers.new('d','DECIMATE'); md.ratio=ratio; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); o.select_set(False); return o
def shell(name,sec,z0,z1,mat,skin,nz=10,nt=32,a0=None,a1=None,clear=.007,extra=None,lip=.007,cx=0,check=True,power=2.0,far=.26):
    """Section rows are (z, half width, front, back[, cx, cy]); angle 0 faces forward (-Y), positive towards +X."""
    closed=a0 is None; P=np.zeros((nz,nt,3)); Rb=np.zeros((nz,nt)); R=np.zeros((nz,nt)); C=np.zeros((nz,nt,3)); D=np.zeros((nz,nt,3))
    for j in range(nt):
        th=(j/nt*math.tau-math.pi) if closed else lerp(a0,a1,j/(nt-1))
        lo=z0(th) if callable(z0) else z0; hi=z1(th) if callable(z1) else z1
        for i in range(nz):
            z=lerp(lo,hi,i/(nz-1)); s=keyed(sec,z); w,f,b=s[:3]; ox=cx+(s[3] if len(s)>3 else 0); oy=s[4] if len(s)>4 else 0
            d=np.array([math.sin(th),-math.cos(th),0]); dep=f if d[1]<0 else b
            r=1/((abs(d[0])/w)**power+(abs(d[1])/dep)**power)**(1/power)
            if extra: r+=extra(th,i/(nz-1),z)
            R[i,j]=r; C[i,j]=(ox,oy,z); D[i,j]=d
            h=ray(C[i,j],d,far) if check else None; Rb[i,j]=(h or 0)
    if check: R=np.maximum(R,smooth(Rb,1,closed)+clear); 
    R=smooth(R,1,closed); P=C+D*R[...,None]
    return plate(name,P,mat,skin,lambda P:P.reshape(-1,3).mean(0) if closed else C.reshape(-1,3).mean(0),closed,lip)
g=lambda x,w:math.exp(-(x/w)**2)
SIDE=[('r',-1),('l',1)]
def grid(name,fn,nu,nv,mat,skin,centre,lip=.007): return plate(name,[[fn(u/(nu-1),v/(nv-1)) for u in range(nu)] for v in range(nv)],mat,skin,centre,False,lip)
def dome(name,C,R,up,out,ph,ps,mat,skin,nu=12,nv=12,shape=None,lip=.007):
    """Lat-long cap; `up` is its pole, `out` the direction of growing phi, psi runs across."""
    up=Vector(up).normalized(); out=(Vector(out)-up*Vector(out).dot(up)).normalized(); side=up.cross(out)
    def f(u,v):
        s=lerp(-ps,ps,v); p=lerp(ph[0],ph[1],u); d=out*math.cos(s)*math.sin(p)*R[0]+side*math.sin(s)*R[1]+up*math.cos(s)*math.cos(p)*R[2]
        if shape: d*=1+shape(u,v)
        return tuple(Vector(C)+d)
    return grid(name,f,nu,nv,mat,skin,tuple(Vector(C)-up*.05),lip)
def arm(name,x,x0,x1,rad,mat,skin,nz,nt,clear,flare=lambda t,a:0,span=None):
    """Sleeve or guard around an outstretched arm on side x, from x0 to x1."""
    P=np.zeros((nz,nt,3)); Q=[]
    for i in range(nz):
        t=i/(nz-1); X=lerp(x0,x1,t); hits=[]
        cy,cz=.075,1.455
        for q in range(16):
            r=q/16*math.tau; h=bvh.ray_cast(Vector((x*X,cy,cz)),Vector((0,math.cos(r),math.sin(r))),.12); hits.append(h[0] if h[0] else Vector((x*X,cy,cz)))
        cy=sum(h.y for h in hits)/16; cz=sum(h.z for h in hits)/16
        for j in range(nt):
            a=(j/nt*math.tau) if span is None else lerp(-span,span,j/(nt-1)); d=Vector((0,math.sin(a),math.cos(a)))
            h=ray((x*X,cy,cz),d,.12) or .04; Q.append((i,j,X,cy,cz,d,max(h+clear,rad)+flare(t,a)))
    R=np.zeros((nz,nt)); 
    for q in Q: R[q[0],q[1]]=q[6]
    R=smooth(R,2,span is None)
    for i,j,X,cy,cz,d,_ in Q: P[i,j]=(x*X,cy+d.y*R[i,j],cz+d.z*R[i,j])
    return plate(name,P,mat,skin,lambda P:(P[...,0].mean(),.075,1.44),span is None)
def rag(a,b): return .5*math.sin(a*3.1+b*17)+.35*math.sin(a*7.3-b*9+1)+.25*math.sin(a*12.7+b*23+2)
CB=[1.46,1.12,.80,.48,.16]
def capew(co):
    z=co.z; 
    if z>=CB[0]-.04: return {'spine_03':1}
    out={}
    pts=[('spine_03',CB[0]-.02)]+[(f'cape_{i+1}',(CB[i]+CB[i+1])/2) for i in range(4)]
    for (n,a),(m,b) in zip(pts,pts[1:]):
        if a>=z>=b: t=(a-z)/(a-b); return {n:1-t,m:t}
    return {'cape_4':1}
