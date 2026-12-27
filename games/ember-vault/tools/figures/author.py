"""Clips the CC0 libraries lack: bow, staff and the two-handed blows of the bosses. Hands are placed with a two-bone solver."""
WM=rig.matrix_world.copy(); WI=WM.inverted()
def world_head(n): return (WM@rig.pose.bones[n].matrix).translation
def rest_rot(n): return (WM@rig.data.bones[n].matrix_local).to_quaternion()
def put_rot(n,q,at=None):
    pb=rig.pose.bones[n]; h=at or world_head(n); pb.matrix=WI@Matrix.LocRotScale(h,q,None); bpy.context.view_layer.update()
def spin(n,axis,deg):
    pb=rig.pose.bones[n]; put_rot(n,Quaternion(Vector(axis),math.radians(deg))@(WM@pb.matrix).to_quaternion())
def frame_rot(a0,b0,a1,b1):
    """Rotation taking direction a0 to a1 with b0 as close to b1 as possible."""
    def basis(a,b): a=Vector(a).normalized(); b=Vector(b); b=(b-a*b.dot(a)).normalized(); c=a.cross(b); return Matrix((a,b,c)).transposed()
    return (basis(a1,b1)@basis(a0,b0).transposed()).to_quaternion()
def hand(s,grip,elbow,fingers,bar,exact=False):
    """Closes the fist of side s at `grip`; `fingers` is where the forearm points, `bar` where the held thing's top points.
    The two stay at right angles, so `exact` says which one gives way: the bar normally, the wrist when it is set."""
    x=1 if s=='l' else -1; out=(x,0,0); g0=BOW if s=='l' else GRIP
    R=frame_rot((0,-1,0),out,bar,fingers) if exact else frame_rot(out,(0,-1,0),fingers,bar); wrist=Vector(grip)-R@(g0-J['hand_'+s])
    S=world_head('upperarm_'+s); a=(J['lowerarm_'+s]-J['upperarm_'+s]).length; b=(J['hand_'+s]-J['lowerarm_'+s]).length
    d=wrist-S; L=min(d.length,(a+b)*.995); d.normalize(); wrist=S+d*L; k=(a*a-b*b+L*L)/(2*L); h=max(0,a*a-k*k)**.5; p=Vector(elbow); p=(p-d*p.dot(d)).normalized(); E=S+d*k+p*h
    put_rot('upperarm_'+s,frame_rot(out,(0,1,0),E-S,p)@rest_rot('upperarm_'+s)); put_rot('lowerarm_'+s,frame_rot(out,(0,1,0),wrist-E,p)@rest_rot('lowerarm_'+s)); put_rot('hand_'+s,R@rest_rot('hand_'+s))
def author(name,keys):
    """keys: (frame, dict(base=(clip,frame), sink, turn, lean, tilt, look, left, right, pull))."""
    snaps=[]
    for frame,k in keys:
        play(*k.get('base',('guard',0))); mats={b.name:b.matrix_basis.copy() for b in rig.pose.bones}; rig.animation_data.action=None
        for b in rig.pose.bones: b.matrix_basis=mats[b.name]
        bpy.context.view_layer.update()
        if k.get('sink') or k.get('step'):
            pb=rig.pose.bones['pelvis']; m=WM@pb.matrix; m.translation+=Vector((0,-k.get('step',0),-k.get('sink',0))); pb.matrix=WI@m; bpy.context.view_layer.update()
        for n in ('spine_01','spine_02','spine_03'):
            if k.get('turn'): spin(n,(0,0,1),k['turn']/3)
            if k.get('lean'): spin(n,(1,0,0),k['lean']/3)
            if k.get('tilt'): spin(n,(0,1,0),k['tilt']/3)
        if 'look' in k: put_rot('Head',Quaternion((0,0,1),math.radians(k['look'][0]))@Quaternion((1,0,0),math.radians(k['look'][1]))@rest_rot('Head'))
        for s in ('left','right'):
            if s in k: hand(s[0],*k[s])
        if k.get('pull'):
            pb=rig.pose.bones['nock']; m=pb.matrix.copy(); m.translation=WI@Vector(k['pull']); pb.matrix=m; bpy.context.view_layer.update()
        snaps.append((frame,{b.name:(b.matrix_basis.to_quaternion(),b.matrix_basis.translation.copy()) for b in rig.pose.bones}))
    act=bpy.data.actions.new(name); act.use_fake_user=True; rig.animation_data_create(); rig.animation_data.action=act; last={}
    for frame,pose in snaps:
        for b in rig.pose.bones:
            q,t=pose[b.name]; q=q.copy()
            if b.name in last and last[b.name].dot(q)<0: q.negate()
            last[b.name]=q; b.rotation_mode='QUATERNION'; b.rotation_quaternion=q; b.location=t; b.keyframe_insert('rotation_quaternion',frame=frame)
            if b.name in ('pelvis','nock'): b.keyframe_insert('location',frame=frame)
    AUTHORED.append(name)
AUTHORED=[]
F=(0,-1,0); U=(0,0,1)
def mixk(a,b,t): return tuple(lerp(p,q,t) for p,q in zip(a,b))
# ---- bow: nocked and low, drawn to the jaw, loosed at frame 15
low_l=lambda y=0:((.20,-.40,1.10+y),(1,.6,-.6),(-.35,-1,-.45),(-.30,-.30,1)); low_r=lambda y=0:((-.02,-.24,1.13+y),(-1,.5,-.5),(.75,-1,-.15),(.1,.3,1))
bi=lambda f,y:dict(base=('idle',f),sink=.03,turn=-28,look=(0,2),left=low_l(y),right=low_r(y))
author('bow_idle',[(0,bi(0,0)),(15,bi(15,.006)),(30,bi(30,.010)),(45,bi(45,.004)),(60,bi(60,0))])
drawn=dict(sink=.0,turn=-62,lean=-4,look=(-6,0),left=((-.04,-.66,1.44),(1,.1,-.35),F,(-.12,0,1)),right=((-.055,.02,1.47),(-1,.7,.35),F,(.25,0,1)))
author('bow',[(0,bi(0,0)),(4,dict(turn=-40,look=(-3,0),left=((.02,-.58,1.34),(1,.2,-.5),F,(-.2,-.1,1)),right=((-.03,-.36,1.36),(-1,.5,.0),F,(.3,0,1)),pull=(-.03,-.40,1.36))),
    (11,{**drawn,'pull':(-.05,-.02,1.47)}),(15,{**drawn,'pull':(-.05,-.01,1.47)}),
    (16,{**drawn,'right':((-.13,.12,1.47),(-1,.8,.3),(-.2,-1,.1),(.3,0,1))}),(19,{**drawn,'turn':-66,'right':((-.24,.20,1.45),(-1,.9,.1),(-.45,-.8,.3),(.4,0,1)),'left':((-.03,-.67,1.42),(1,.1,-.35),F,(-.1,-.25,1))}),
    (25,dict(turn=-46,look=(-3,0),left=((.10,-.52,1.26),(1,.2,-.5),(-.2,-1,-.2),(-.2,-.25,1)),right=((-.16,-.10,1.26),(-1,.6,-.3),(.3,-1,0),(.2,.1,1)))),(32,bi(0,0))])
# ---- staff: planted beside the body, then thrust so the crystal is over the target line at frame 12
stf=lambda f,y:dict(base=('idle',f),sink=.0,turn=8,look=(0,2),right=((-.36,-.26,1.10+y),(-1,.6,-.5),(-.15,-1,.05),(-.03,-.10,1)),left=((.30,-.12,.98+y),(1,.5,-.2),(.1,-.7,-.7),(-.5,-.6,.4)))
author('staff_idle',[(0,stf(0,0)),(20,stf(20,.008)),(40,stf(40,.010)),(60,stf(60,0))])
author('cast',[(0,stf(0,0)),(6,dict(base=('guard',0),turn=34,lean=-6,look=(4,0),right=((-.42,.02,1.42),(-1,.7,-.2),(-.2,-1,.35),(-.15,.25,1)),left=((.22,-.44,1.32),(1,.3,-.5),(-.1,-1,.3),(-.5,-.2,.8)))),
    (12,dict(base=('guard',0),step=.05,turn=-26,lean=12,look=(-4,0),right=((-.14,-.50,1.30),(-1,.3,-.4),(0,-.6,-.8),(.10,-.80,.62),True),left=((.36,.02,1.18),(1,.6,-.2),(.4,-.6,-.4),(-.5,-.6,.4)))),
    (16,dict(base=('guard',0),step=.05,turn=-28,lean=13,look=(-4,0),right=((-.14,-.52,1.28),(-1,.3,-.4),(0,-.6,-.8),(.10,-.84,.55),True),left=((.36,.04,1.16),(1,.6,-.2),(.4,-.6,-.4),(-.5,-.6,.4)))),(30,stf(0,0))])
# ---- a one-handed cleave: raised behind the head by 10, through the target at 15
author('cleave',[(0,dict(base=('guard',0))),(5,dict(turn=22,lean=-4,look=(-4,0),right=((-.44,-.10,1.52),(-1,.4,-.3),(-.2,-.6,.7),(-.1,.55,.8)),left=((.30,-.40,1.22),(1,.3,-.5),(-.2,-1,.2),(-.5,-.2,.8)))),
    (10,dict(turn=34,lean=-12,look=(-6,-4),right=((-.34,.10,1.84),(-1,.3,.1),(.1,-.2,1),(.05,.85,.35)),left=((.22,-.50,1.34),(1,.3,-.5),(-.2,-1,.2),(-.5,-.2,.8)))),
    (13,dict(turn=4,lean=8,look=(-2,4),right=((-.22,-.46,1.62),(-1,.3,0),(0,-.7,-.5),(.02,-.65,.75),True),left=((.34,-.20,1.16),(1,.4,-.3),(.1,-.8,-.4),(-.5,-.4,.6)))),
    (15,dict(sink=.08,step=.08,turn=-24,lean=26,look=(0,10),right=((-.06,-.66,1.02),(-1,.3,-.3),(.2,-.5,-1),(.12,-.88,-.30),True),left=((.40,.06,1.08),(1,.6,-.2),(.4,-.5,-.6),(-.4,-.6,.4)))),
    (19,dict(sink=.10,step=.08,turn=-32,lean=30,look=(0,10),right=((.04,-.58,.82),(-1,.3,-.3),(.3,-.4,-1),(.30,-.70,-.62),True),left=((.42,.10,1.04),(1,.6,-.2),(.4,-.5,-.6),(-.4,-.6,.4)))),(34,dict(base=('guard',0)))])
# ---- a hammer or greatsword in both hands: heaved overhead by 14, down by 20
def two(p,bar,gap=.26,wrist=None):
    p=Vector(p); b=Vector(bar).normalized(); x,y,z=wrist or (.45,-1,0); e=bool(wrist)
    return dict(right=(tuple(p),(-1,.2,-.5),(x,y,z),tuple(b),e),left=(tuple(p-b*gap),(1,.2,-.5),(-x,y,z),tuple(b),e))
hm=lambda f,y:dict(base=('guard',f),sink=-.05,look=(0,2),turn=14,**two((-.16,-.36,1.02+y),(-.62,-.30,.70)))
author('heavy_idle',[(0,hm(0,0)),(20,hm(20,.012)),(40,hm(40,0))])
author('smash',[(0,hm(0,0)),(7,dict(sink=-.04,turn=24,lean=-6,look=(0,-4),**two((-.26,-.20,1.38),(-.45,.35,.80)))),(14,dict(sink=-.10,turn=10,lean=-20,look=(0,-6),**two((-.05,-.10,1.86),(-.10,.80,.55),.22))),
    (17,dict(sink=-.02,lean=8,look=(0,4),**two((-.03,-.50,1.55),(-.05,-.80,.60),.24,(.35,-.6,-.7)))),(20,dict(sink=.14,step=.10,lean=40,look=(0,14),**two((-.02,-.62,.80),(-.04,-.80,-.60),.24,(.35,-.2,-1)))),(25,dict(sink=.15,step=.10,lean=42,look=(0,14),**two((-.02,-.62,.77),(-.04,-.80,-.63),.24,(.35,-.2,-1)))),(36,hm(0,0))])
# ---- both fists into the floor: up by 14, down by 20
fists=lambda r,l,e=(.2,-.4):dict(right=(r,(-1,e[0],e[1]),(.2,-1,-.1),(.6,-.3,.4)),left=(l,(1,e[0],e[1]),(-.2,-1,-.1),(-.6,-.3,.4)))
gi=lambda f,y:dict(base=('guard',f),sink=.02,lean=20,look=(0,4),**fists((-.50,-.36,.84+y),(.50,-.34,.82+y)))
author('hulk_idle',[(0,gi(0,0)),(20,gi(20,.02)),(40,gi(40,0))])
up=lambda p,x:(p,(x,.3,-.1),(-.15*x,-.35,1),(-x*.5,-.8,0))
author('pound',[(0,gi(0,0)),(7,dict(sink=.0,lean=4,look=(0,0),**fists((-.42,-.42,1.34),(.42,-.42,1.34)))),(14,dict(sink=-.10,lean=-22,look=(0,-8),right=up((-.24,.02,1.96),-1),left=up((.24,.02,1.96),1))),
    (17,dict(sink=.0,lean=14,look=(0,4),right=((-.18,-.60,1.56),(-1,.2,.1),(0,-1,.2),(.8,0,.3)),left=((.18,-.60,1.56),(1,.2,.1),(0,-1,.2),(-.8,0,.3)))),
    (20,dict(sink=.24,step=.10,lean=58,look=(0,18),right=((-.17,-.78,.52),(-1,.3,.3),(0,-.6,-1),(.8,-.3,0)),left=((.17,-.78,.52),(1,.3,.3),(0,-.6,-1),(-.8,-.3,0)))),(26,dict(sink=.25,step=.10,lean=60,look=(0,18),right=((-.17,-.78,.49),(-1,.3,.3),(0,-.6,-1),(.8,-.3,0)),left=((.17,-.78,.49),(1,.3,.3),(0,-.6,-1),(-.8,-.3,0)))),(38,gi(0,0))])
# ---- shield on the left forearm: the fist's bar is the shield's top, the forearm lies across its back
CROSS=(-1,-.22,.05)
def shield(p,fore=CROSS,top=(0,.04,1),elbow=(1,.1,-.7)): return (p,elbow,fore,top,True)
sword=lambda p,bar,fingers=(-.1,-1,.1):(p,(-1,.6,-.4),fingers,bar)
ca=lambda f,y:dict(base=('guard',f),look=(0,2),left=shield((.33,-.33,1.04+y),(-.45,-1,.02),(.16,.05,1),(1,.5,-.5)))
author('shield_carry',[(0,ca(0,0)),(24,ca(24,.008)),(48,ca(0,0))])
READY=sword((-.42,-.06,1.18),(.10,-.72,.66)); UP=(-.07,-.50,1.24)
hold=lambda f,y=0,**k:dict(base=('guard',f),turn=-14,lean=9,look=(-3,5),left=shield((UP[0],UP[1],UP[2]+y)),right=READY)|k
author('shield_up',[(0,hold(0)),(24,hold(24,.008)),(48,hold(0))])
author('shield_hit',[(0,hold(0)),(2,hold(0,turn=6,lean=-6,look=(2,8),left=shield((-.02,-.33,1.20),(-1,.10,.05),(.10,.30,1)),right=sword((-.46,.02,1.10),(-.15,-.62,.75)))),(5,hold(0,turn=-6,lean=6,left=shield((-.05,-.42,1.21),top=(.03,.14,1)))),(11,hold(0))])
author('shield_parry',[(0,hold(0)),(3,hold(0,turn=26,lean=12,look=(0,4),left=shield((.24,-.62,1.42),(-.62,-1,.25),(.45,-.10,1),(1,.2,-.5)),right=sword((-.44,.10,1.28),(-.05,-.35,.95)))),(7,hold(0,turn=30,lean=10,look=(0,4),left=shield((.36,-.52,1.40),(-.40,-1,.20),(.55,-.05,1),(1,.3,-.4)),right=sword((-.42,.10,1.34),(0,-.35,.95)))),(18,hold(0))])
sag=lambda f,y=0:dict(base=('guard',f),turn=8,lean=30+y*200,look=(6,24),left=shield((.40,-.26,.80-y),(-.1,-.55,-1),(.35,-1,.35),(1,.6,0)),right=sword((-.40,-.24,.84-y),(-.10,-.72,-.62),(0,-.8,-.6)))
author('shield_break',[(0,hold(0)),(3,dict(base=('guard',0),turn=24,lean=-22,look=(12,-10),left=shield((.66,-.16,1.44),(.6,-1,.35),(1,.25,.75),(.6,.6,-.6)),right=sword((-.60,.02,1.22),(-.62,-.45,.70),(-.6,-1,.1)))),(9,dict(base=('guard',0),turn=14,lean=10,look=(8,10),left=shield((.52,-.20,.96),(.1,-1,-.6),(.75,-.4,.8),(1,.6,0)),right=sword((-.52,-.12,.98),(-.35,-.90,-.10),(-.3,-1,-.3)))),(15,sag(0)),(23,sag(12,.012)),(31,sag(24)),(39,ca(24,0))])
author('counter',[(0,dict(base=('guard',0),turn=20,lean=4,left=shield((.30,-.50,1.32),(-.40,-1,.15),(.50,0,1),(1,.3,-.4)),right=sword((-.42,.08,1.30),(0,-.45,.9)))),
    (6,dict(base=('guard',0),turn=-34,lean=4,look=(-4,2),left=shield((.16,-.56,1.30),(-.7,-1,.1),(.25,0,1),(1,.2,-.5)),right=sword((-.36,.20,1.30),(.10,-1,.10),(-.05,-1,-.1)))),
    (10,dict(base=('guard',0),turn=44,lean=22,look=(0,6),left=shield((.46,-.10,1.12),(.1,-1,-.1),(.8,0,.8),(1,.6,-.3)),right=((-.06,-.74,1.26),(-1,.2,-.5),(0,-1,-.1),(.02,-1,-.10),True))),
    (15,dict(base=('guard',0),turn=46,lean=24,look=(0,6),left=shield((.48,-.08,1.10),(.1,-1,-.1),(.8,0,.8),(1,.6,-.3)),right=((-.05,-.75,1.24),(-1,.2,-.5),(0,-1,-.1),(.03,-1,-.12),True))),(26,ca(0,0))])
# ---- an enemy thrown open by a timed block: flung back, then swaying with its weapon down
daze=lambda f,y,t:dict(base=('guard',f),turn=16+t,lean=14+y*150,tilt=t,look=(10+t,20),right=((-.52,-.18,.90-y),(-1,.6,-.2),(-.2,-.8,-.6),(-.35,-.75,-.45)),left=((.50,-.12,.90-y),(1,.6,-.2),(.2,-.8,-.7),(-.4,-.6,.4)))
author('reel',[(0,dict(base=('guard',0))),(4,dict(base=('guard',0),turn=34,lean=-30,look=(16,-22),right=((-.66,.14,1.50),(-1,.4,.1),(-.8,-.6,.4),(-.6,.35,.8)),left=((.60,-.10,1.42),(1,.4,-.2),(.8,-.6,.3),(-.2,-.5,.8)))),(12,daze(0,0,-5)),(22,daze(12,.015,5)),(32,daze(24,0,-5)),(38,dict(base=('guard',0)))])
