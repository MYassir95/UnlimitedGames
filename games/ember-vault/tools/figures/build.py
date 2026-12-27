"""Builds one figure: blender -b --python build.py -- <name> shot [v=f,b,h] [mood] | bake [resolution]

FIGURE_WORK is a folder with the downloaded CC0 packs in packs/ (see README.md); results go to its out/."""
import os, sys, time, re
HERE=os.path.dirname(os.path.abspath(__file__))
def run(name): exec(compile(open(os.path.join(HERE,name)).read(),name,'exec'),globals())
args=sys.argv[sys.argv.index('--')+1:]; NAME=args[0]; MODE=args[1] if len(args)>1 else 'shot'
LEFT_GRIPS=NAME in ('warden','ranger','gatekeeper','hollow-king'); T0=time.time()
run('kit.py'); run('body.py'); run('people.py'); run('weapons.py'); run('worn.py')
if NAME=='motion': CB=[1.42,1.1,.78,.46,.13] if 'CB' not in globals() else CB; run('rig.py'); run('motion.py'); print('DONE motion'); sys.exit()
run(NAME.replace('-','_')+'.py'); run('rig.py')

bpy.ops.object.select_all(action='DESELECT')
tri=lambda o:sum(len(p.vertices)-2 for p in o.data.polygons)
for o in sorted(PARTS,key=tri,reverse=True)[:12]: print('TRI',o.name,tri(o))
for o in PARTS: o.select_set(True)
bpy.context.view_layer.objects.active=PARTS[0]; bpy.ops.object.join(); FIG=bpy.context.object; FIG.name=NAME
print('TOTAL',tri(FIG),'verts',len(FIG.data.vertices),round(time.time()-T0,1),'s')
glow=[i for i,m in enumerate(FIG.data.materials) if m.name.startswith('glow')]

def shoot():
    import json
    mood='mood' in args; light(mood); f=bpy.data.meshes.new('fl'); f.from_pydata([(-9,-9,0),(9,-9,0),(9,9,0),(-9,9,0)],[],[[0,1,2,3]]); bpy.context.collection.objects.link(bpy.data.objects.new('fl',f))
    if mood: f.materials.append(quarry('flags',(.17,.155,.13)))
    m=FIG.modifiers.new('a','ARMATURE'); m.object=rig
    pose=next((a[2:] for a in args if a.startswith('p=')),'guard:0'); clip,frame=pose.split(':'); load_motion(); run('author.py'); play(clip,float(frame)); hang()
    views=next((a[2:].split(',') for a in args if a.startswith('v=')),['f','b'])
    V={'f':((1.6,-4.4,1.7),(0,0,.95),70),'b':((-1.8,4.4,2.0),(0,0,.95),70),'h':((.9,-2.2,1.9),(0,0,1.45),85),'s':((-4.6,-.6,1.4),(0,0,.95),70),'g':((-2.2,-3.6,5.2),(0,0,.9),75),'r':((2.4,3.5,5.2),(0,0,.9),75),'l':((1.2,-3,.8),(0,0,.5),75),'w':((2.4,-6.4,2.2),(0,0,1.05),62)}
    for v in views: shot(f'{OUT}v_{NAME}_{v}.png',*V[v][:2],res=(760,980),lens=V[v][2],samples=40)

def bake_maps(res):
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=20; s.cycles.use_denoising=False
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; s.cycles.device='GPU'
    s.world=bpy.data.worlds.new('w'); me=FIG.data
    # Pack into its own layer; the shaders keep reading the metre-scaled one.
    uv=me.uv_layers.new(name='ATLAS'); src=me.uv_layers['UV']
    for i in range(len(uv.data)): uv.data[i].uv=src.data[i].uv
    me.uv_layers.active=uv; uv.active_render=True
    bpy.ops.object.select_all(action='DESELECT'); FIG.select_set(True); bpy.context.view_layer.objects.active=FIG; s.tool_settings.use_uv_select_sync=True
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True,margin=.0026,margin_method='FRACTION',shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    me.calc_loop_triangles(); d=me.uv_layers['ATLAS'].data
    print('ATLAS used',round(sum(abs((d[t.loops[1]].uv-d[t.loops[0]].uv).cross(d[t.loops[2]].uv-d[t.loops[0]].uv))/2 for t in me.loop_triangles),3))
    def bake(name,which,kind,colour):
        im=bpy.data.images.new(name,res,res,alpha=False,float_buffer=False); im.colorspace_settings.name='sRGB' if colour else 'Non-Color'
        for sh in ALL:
            if not sh.m.users: continue
            sh.show(which); n=sh.t.nodes.get('BK') or sh.n('ShaderNodeTexImage'); n.name='BK'; n.image=im; sh.t.nodes.active=n
            for q in sh.t.nodes: q.select=q.name=='BK'
        bpy.ops.object.bake(type=kind,margin=5,use_clear=True); im.filepath_raw=f'{OUT}{NAME}_{name}.png'; im.file_format='PNG'; im.save(); print('BAKED',name,round(time.time()-T0),'s')
    bake('color','color','EMIT',True); bake('orm','orm','EMIT',False); bake('normal','pbr','NORMAL',False)
    s.cycles.samples=48; bake('ao','pbr','AO',False)

def export():
    """Mesh and skeleton only: maps are packed by pack.mjs and clips live in the shared motion file."""
    for o in list(bpy.data.objects):
        if o not in (FIG,rig): bpy.data.objects.remove(o)
    skin=bpy.data.materials.new('skin'); light=bpy.data.materials.new('glow')
    ids=[f.material_index for f in FIG.data.polygons]; FIG.data.materials.clear(); FIG.data.materials.append(skin)
    if glow: FIG.data.materials.append(light)
    for f,i in zip(FIG.data.polygons,ids): f.material_index=int(i in glow)
    for n in ('UV','DA','DB'): FIG.data.uv_layers.remove(FIG.data.uv_layers[n])
    FIG.parent=rig; m=FIG.modifiers.new('a','ARMATURE'); m.object=rig; rig.name='rig'
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active=FIG; FIG.select_set(True)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL',lock_active=False)
    for b in rig.pose.bones: b.matrix_basis=Matrix()
    bpy.ops.export_scene.gltf(filepath=f'{OUT}{NAME}_raw.glb',export_format='GLB',export_animations=False,export_skins=True,export_yup=True,export_morph=False,export_def_bones=False,export_materials='EXPORT')

if MODE=='shot': shoot()
else: bake_maps(int(args[2]) if len(args)>2 else 1024); export()
print('DONE',NAME,round(time.time()-T0),'s')
