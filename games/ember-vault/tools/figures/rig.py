"""The game rig: the CC0 skeleton without finger bones, plus weapon, bowstring, cape, front cloth and shoulder bones."""
for b in rig.pose.bones: b.matrix_basis=Matrix()
inv=rig.matrix_world.inverted()
bpy.context.view_layer.objects.active=rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); eb=rig.data.edit_bones
for b in list(eb):
    if b.name.startswith(fing) or 'leaf' in b.name: eb.remove(b)
def bone(n,parent,h,t):
    b=eb.new(n); b.head=inv@Vector(h); b.tail=inv@Vector(t); b.parent=eb[parent]; b.use_connect=False; b.roll=0
UPR=Vector((0,-1,0))
bone('weapon','hand_r',GRIP,GRIP+DIR*.3)
bone('bow','hand_l',BOW,BOW+UPR*.3); bone('nock','bow',BOW+Vector((-.17,0,0)),BOW+Vector((-.17,-.1,0)))
for i in range(4): bone(f'cape_{i+1}','spine_03' if i==0 else f'cape_{i}',(0,.17,CB[i]),(0,.17,CB[i+1]))
bone('tab_1','pelvis',(0,-.18,1.0),(0,-.2,.75)); bone('tab_2','tab_1',(0,-.2,.75),(0,-.2,.45))
for s,x in SIDE: bone('pauldron_'+s,'clavicle_'+s,(x*.21,.045,1.445),(x*.33,.045,1.445))
bpy.ops.object.mode_set(mode='OBJECT')
if body.name in bpy.data.objects: bpy.data.objects.remove(body)

CLIPS={'ual/Unreal-Godot/UAL1_Standard.glb':{'Idle_Loop':'idle','Sword_Idle':'guard','Walk_Loop':'walk','Jog_Fwd_Loop':'run','Sword_Attack':'slash','Hit_Chest':'hit','Death01':'death','Roll':'roll'},
    'ual2/UAL2.glb':{'Zombie_Walk_Fwd_Loop':'shamble','Zombie_Idle_Loop':'lurk','Zombie_Scratch':'rake'}}
def load_motion():
    """Copies the CC0 clips onto this rig: rotations everywhere, positions only for the pelvis, so nothing stretches."""
    for path,names in CLIPS.items():
        old=set(bpy.data.objects); known=set(bpy.data.actions); imp(PACKS+path)
        for o in set(bpy.data.objects)-old: bpy.data.objects.remove(o)
        for a in set(bpy.data.actions)-known:
            if a.name.split('.')[0] not in names: bpy.data.actions.remove(a); continue
            a.name=names[a.name.split('.')[0]]; a.use_fake_user=True
            for layer in a.layers:
                for strip in layer.strips:
                    for bag in strip.channelbags:
                        for f in list(bag.fcurves):
                            x=re.match(r'pose\.bones\["(.+)"\]\.(\w+)',f.data_path); b=x and x.group(1)
                            if not b or b not in rig.data.bones or x.group(2)=='scale' or (x.group(2)=='location' and b!='pelvis'): bag.fcurves.remove(f)
def play(clip,frame):
    a=bpy.data.actions[clip]; rig.animation_data_create(); rig.animation_data.action=a; rig.animation_data.action_slot=a.slots[0]
    for b in rig.pose.bones: b.rotation_mode='QUATERNION'
    bpy.context.scene.frame_set(int(frame),subframe=frame-int(frame)); bpy.context.view_layer.update()
def hang():
    """Preview of what the game does live: shoulders follow the arms, cloth hangs."""
    for s,x in SIDE:
        up=rig.pose.bones['upperarm_'+s]; pb=rig.pose.bones['pauldron_'+s]; cl=rig.pose.bones['clavicle_'+s]
        rest=(cl.bone.matrix_local.inverted()@up.bone.matrix_local).to_quaternion(); now=(cl.matrix.inverted()@up.matrix).to_quaternion(); d=Quaternion().slerp(now@rest.inverted(),.55)
        r=(cl.bone.matrix_local.inverted()@pb.bone.matrix_local); pb.matrix=cl.matrix@Matrix.LocRotScale(r.translation,d@r.to_quaternion(),None)
    bpy.context.view_layer.update()
