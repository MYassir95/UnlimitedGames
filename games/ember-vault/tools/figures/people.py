"""Parts taken from the CC0 packs: outfit pieces, a head and hair, regripped and reshaded to match the rest."""
OUTFIT=PACKS+'outfits/g/Modular Parts/'
def mesh_part(name,V,F,uvs,mat,skin,ratio=None,box=False):
    """A finished mesh keeping its own texture coordinates in DA; box=True lays metre-scaled ones instead."""
    if box: o=plain(name,V,F,mat,skin)
    else:
        me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V],[],F)
        for n in ('UV','DA','DB'):
            u=me.uv_layers.new(name=n)
            for k,q in enumerate(uvs): u.data[k].uv=q if n!='DB' else (.05,.05)
        o=finish(name,me,mat,skin,180)
    if ratio:
        md=o.modifiers.new('d','DECIMATE'); md.ratio=ratio; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); o.select_set(False)
    return o
def imported(path,mat,ratio=None,box=False,only=None,move=None):
    """Brings in a rigged glTF piece with the same gripping fingers as the body. mat: a material or {source material: material}."""
    before=set(bpy.data.objects); imp(path); new=[o for o in bpy.data.objects if o not in before]; arm_=next(o for o in new if o.type=='ARMATURE'); out=[]
    for b in arm_.pose.bones:
        b.rotation_mode='QUATERNION'; b.matrix_basis=(grip_l if b.name.endswith('_l') else grip_r)[b.name] if b.name.startswith(fing) else Matrix()
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
    for o in new:
        if o.type!='MESH' or o.name.startswith('Ico'): continue
        me=o.evaluated_get(dg).to_mesh(); W=o.matrix_world; V=[W@v.co for v in me.vertices]; ns=[g.name for g in o.vertex_groups]; ws=[]
        for v in o.data.vertices:
            d={}
            for q in v.groups:
                if q.weight>.001: n=fold(ns[q.group]); d[n]=d.get(n,0)+q.weight
            ws.append(d)
        F=[list(p.vertices) for p in me.polygons]; uv=[tuple(q.uv) for q in me.uv_layers[0].data]; keep=[k for k,f in enumerate(F) if not only or only(sum((V[i] for i in f),Vector())/len(f))]
        loops=[]; 
        for k in keep: loops+=list(me.polygons[k].loop_indices)
        F=[F[k] for k in keep]; ids=sorted({i for f in F for i in f}); m={k:i for i,k in enumerate(ids)}; tag={}
        for k in ids: tag[tuple(round(x,5) for x in V[k])]=ws[k]
        # Weights are looked up by position because the mesh helpers may reorder vertices.
        def skin(co,tag=tag): return tag.get(tuple(round(x,5) for x in co)) or min(tag.items(),key=lambda t:(Vector(t[0])-co).length)[1]
        VV=[V[k] for k in ids]
        mt=mat.get(o.data.materials[0].name.split('.')[0]) if isinstance(mat,dict) else mat
        if mt is None: continue
        p=mesh_part(o.name,VV,[[m[k] for k in f] for f in F],[uv[l] for l in loops],mt,skin,ratio,box)
        if move:
            for v in p.data.vertices: v.co=move(v.co.copy())
        out.append(p)
    for o in new: bpy.data.objects.remove(o)
    return out
def pictured(name,color,normal=None,rough=.7,metal=0.0,grade=None,orm=None,grime=.6,dirt=(.03,.022,.016),strength=1.0,invert_g=False):
    """A photo or painted texture, graded darker and dirtied so it sits with the procedural materials."""
    s=Sh(name); uv=s.n('ShaderNodeUVMap',uv_map='DA'); s._img=uv
    def tex(p,data):
        t=s.n('ShaderNodeTexImage'); t.image=bpy.data.images.load(p,check_existing=True); t.image.colorspace_settings.name='Non-Color' if data else 'sRGB'; s.t.links.new(uv.outputs[0],t.inputs[0]); return t.outputs[0]
    c=tex(color,False)
    if orm:
        q=s.n('ShaderNodeSeparateColor'); s.t.links.new(tex(orm,True),q.inputs[0]); rough=q.outputs[1]; metal=q.outputs[2]
    if grade: c=grade(s,c)
    big=s.noise(6,5,.6); mid=s.noise(26,4,.6)
    c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.07),.3,1.0,1,0),.8),c,s.mix(.8,c,(0,0,0)))
    c=s.mix(s.math('MULTIPLY',s.ramp(s.math('ADD',s.math('MULTIPLY',big,.6),s.math('MULTIPLY',mid,.4)),.46,.66),grime),c,dirt)
    m=s.done(c,rough,metal,mid,.25,.001,bevel=.001)
    if normal:
        nm=s.n('ShaderNodeNormalMap',uv_map='DA'); nm.inputs[0].default_value=strength; s.t.links.new(tex(normal,True),nm.inputs[1]); b=next(n for n in s.t.nodes if n.type=='BUMP'); s.t.links.new(nm.outputs[0],b.inputs['Normal'])
    return m
def tone(value=1,sat=1,tint=None,amount=0):
    def f(s,c):
        h=s.n('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=sat; h.inputs['Value'].default_value=value; s.put(h.inputs['Color'],c); c=h.outputs[0]
        return s.mix(amount,c,tint) if tint else c
    return f

HEADTEX=PACKS+'base/Base Characters/Textures/'; HAIR=PACKS+'base/hair/'
def head(value=.55,sat=.75,tint=(.12,.07,.05),low=1.50,ratio=None):
    """The CC0 base character's face, darkened and weathered."""
    skin=pictured('face',HEADTEX+'T_Superhero_Male_Ligh.png',PACKS+'base/g/T_Superhero_Male_Normal.png',.62,grade=tone(value,sat,tint,.12),grime=.35,dirt=(.045,.026,.018))
    eye=pictured('eye',PACKS+'base/g/T_Eye_Brown.png',rough=.25,grade=tone(.6),grime=0)
    return imported(PACKS+'base/g/Superhero_Male_FullBody.gltf',{'MI_Superhero_Male':skin,'MI_Eyes':eye,'MI_Eye':eye,'MI_Eye_Brown':eye},ratio,only=lambda c:c.z>low and abs(c.x)<.13)
def under_hood(parts,top=1.735,k=.80):
    """Shrinks a crown so that it cannot poke through a hood."""
    for o in parts:
        for v in o.data.vertices:
            q=lerp(1,k,sm(top-.05,top+.05,v.co.z)); v.co.x*=q; v.co.y=.0+(v.co.y)*q; v.co.z=top-.05+(v.co.z-top+.05)*q if v.co.z>top-.05 else v.co.z
def hair(piece,colour=(.05,.035,.025),ratio=None,move=None):
    n=2 if any(k in piece for k in ('Long','Buns','Eyebrows_Female')) else 1
    m=pictured('hair_'+piece,HAIR+f'T_Hair_{n}_BaseColor.png',HAIR+f'T_Hair_{n}_Normal.png',.62,grade=lambda s,c:s.mix(1,c,[min(1,x*2.2) for x in colour],'MULTIPLY'),grime=0)
    return imported(HAIR+piece+'.gltf',m,ratio,move=move)
