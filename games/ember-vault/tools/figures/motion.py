"""Exports the skeleton and every clip once, for all figures: blender -b --python build.py -- motion"""
load_motion(); run('author.py')
keep=set(n for names in CLIPS.values() for n in names.values())|set(globals().get('AUTHORED',[]))
for o in list(bpy.data.objects):
    if o is not rig: bpy.data.objects.remove(o)
for a in list(bpy.data.actions):
    if a.name not in keep: bpy.data.actions.remove(a)
rig.name='rig'; play('guard',0)
bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT+'motion_raw.glb',export_format='GLB',export_animation_mode='ACTIONS',export_force_sampling=True,export_optimize_animation_size=False,export_yup=True,export_def_bones=False,export_skins=True)
