"""Vault Heart: a golem of scorched rock around a molten core, with ash-topped slabs, a crown of obsidian shards and boulder fists."""
run('bones.py'); run('armour.py')
def rockmat(name,base,hot=.5,ash=.7):
    s=Sh(name); big=s.noise(5,5,.62); mid=s.noise(19,5,.65); fine=s.noise(80,4,.6); vo=s.n('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE'); vo.inputs['Scale'].default_value=9; s.put(vo.inputs['Vector'],s.pos); crack=s.ramp(s.math('ADD',vo.outputs[0],s.math('MULTIPLY',mid,.06)),.03,.055,1,0)
    c=s.mix(s.ramp(big,.3,.7),[x*.5 for x in base],[x*1.35 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(fine,.5,.7),.35),c,[x*2.0 for x in base]); c=s.mix(s.math('MULTIPLY',crack,.8),c,(.010,.007,.006)); c=s.mix(s.math('MULTIPLY',s.worn(.010),.55),c,[min(1,x*2.8) for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.09),.2,.85,1,0),hot),c,(.20,.035,.008))
    up=facing_up(s); c=s.mix(s.math('MULTIPLY',s.ramp(s.math('ADD',up,s.math('MULTIPLY',s.math('SUBTRACT',mid,.5),.9)),.35,.80),ash),c,(.300,.272,.240)); c=s.mix(s.math('MULTIPLY',crack,.75),c,(.012,.008,.006))
    return s.done(c,s.math('ADD',.62,s.math('MULTIPLY',mid,.3)),0.0,s.math('SUBTRACT',s.math('ADD',s.math('MULTIPLY',big,2.2),s.math('MULTIPLY',mid,1.2)),s.math('MULTIPLY',crack,.9)),.9,.007,bevel=.007)
def lava(name):   # the game draws the moving cracks; this only stands in for them in previews
    s=Sh(name); w=s.n('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE'); w.inputs['Scale'].default_value=17; s.put(w.inputs['Vector'],s.pos); k=s.ramp(w.outputs[0],.0,.05,1,0); return s.done(s.mix(k,(.014,.009,.008),(1.0,.24,.04)),.8,0.0,0.0,0)
ROCK=rockmat('rock',(.112,.096,.086)); DARK=rockmat('dark',(.040,.034,.034),.45,.18); LAVA=lava('glow_lava'); CORE=flat('glow_core',(1.0,.42,.22),.3); OBS=bone_mat('obsidian',(.050,.034,.042),(.02,.012,.016),(.004,.003,.004),old=.5); IRON=iron('iron',(.075,.062,.052),(.50,.42,.33),rust=.9)
under('molten',lambda c:c.z<1.60,LAVA,.022,.20)
def two_(name,c,size,mat,skin,seed,rot=0,sub=2):
    for s,x in SIDE: rock(name,(x*c[0],c[1],c[2]),size,mat,skin+s if skin[-1]=='_' else skin,seed+(0 if x<0 else 50),rot=rot*x,sub=sub)
# torso, leaving the burning heart open between the slabs
two_('pec',(.135,-.105,1.370),(.115,.100,.105),ROCK,'spine_03',1,.25); two_('rib',(.150,-.085,1.235),(.090,.095,.075),DARK,'spine_03',2,-.3); two_('flank',(.185,.030,1.29),(.080,.125,.130),ROCK,'spine_03',3)
rock('sternum',(0,-.135,1.455),(.10,.075,.06),DARK,'spine_03',4); two_('belly',(.075,-.125,1.115),(.085,.075,.072),ROCK,'spine_02',5,.2); two_('waist',(.150,-.02,1.075),(.070,.110,.080),DARK,'spine_01',6)
rock('groin',(0,-.115,.955),(.125,.080,.085),ROCK,'pelvis',7); two_('hip',(.165,.0,.955),(.075,.125,.085),ROCK,'pelvis',8); rock('seat',(0,.13,.98),(.15,.08,.10),DARK,'pelvis',9)
two_('back',(.105,.165,1.375),(.130,.095,.135),ROCK,'spine_03',10,.2); rock('spine',(0,.185,1.20),(.075,.075,.10),DARK,'spine_02',11); two_('lats',(.12,.135,1.18),(.085,.075,.095),ROCK,'spine_02',12)
lathe('core',[(.001,-.05),(.060,-.02),(.072,.012),(.050,.05),(.012,.085)],(0,-.130,1.315),(0,-1,.05),CORE,'spine_03',7)
rock('loin',(0,.115,1.07),(.17,.075,.085),ROCK,'spine_01',41); two_('side',(.195,.05,1.16),(.065,.10,.085),ROCK,'spine_02',42); two_('glute',(.105,.125,.880),(.105,.085,.110),ROCK,'pelvis',43); two_('outer',(.205,.03,.830),(.060,.100,.120),DARK,'thigh_',44); two_('trap',(.115,.075,1.510),(.105,.095,.075),DARK,'spine_03',45)
# shoulders carry the mass, with shards standing out of them
two_('shoulder',(.265,.045,1.500),(.170,.165,.140),ROCK,'pauldron_',13,.35,3); two_('shoulder2',(.330,.030,1.395),(.105,.120,.090),DARK,'pauldron_',14,.5)
for s,x in SIDE:
    for k,(a,b,h,r) in enumerate(((.25,.35,.36,.056),(.72,.1,.28,.048),(-.1,.55,.24,.042),(.45,-.35,.17,.034))):
        d=Vector((x*math.sin(a),math.sin(b),math.cos(a)*math.cos(b))).normalized(); lathe('shard',[(r*.9,-.05),(r,.03),(r*.62,h*.65),(.002,h)],Vector((x*.270,.045,1.505))+Vector((d.x*.13,d.y*.13,d.z*.10)),d,OBS,'pauldron_'+s,5)
two_('upper',(.385,.065,1.452),(.095,.115,.112),ROCK,'upperarm_',15); two_('elbow',(.468,.105,1.455),(.070,.092,.092),DARK,'lowerarm_',16)
two_('fore',(.560,.060,1.462),(.115,.130,.125),ROCK,'lowerarm_',17,.1,3); two_('fore2',(.655,.065,1.455),(.085,.125,.115),DARK,'lowerarm_',18); two_('fist',(.785,.055,1.435),(.150,.170,.150),ROCK,'hand_',19,0,3); two_('knuckle',(.875,.050,1.435),(.060,.125,.090),DARK,'hand_',20)
for x in (-1,1):
    for k in range(3): lathe('claw',[(.026,-.03),(.024,.02),(.002,.095)],(x*.895,-.025+.07*k,1.425),(x,-.25+.25*k,-.25),OBS,'hand_'+('l' if x>0 else 'r'),5)
two_('thigh',(.125,-.020,.780),(.125,.130,.150),ROCK,'thigh_',21,0,3); two_('ham',(.135,.090,.740),(.115,.100,.150),DARK,'thigh_',22); two_('knee',(.115,-.045,.525),(.098,.095,.090),DARK,'calf_',23)
two_('shin',(.118,.015,.330),(.108,.112,.165),ROCK,'calf_',24,0,3); two_('calf',(.120,.105,.345),(.095,.085,.150),DARK,'calf_',25); two_('foot',(.122,.045,.075),(.098,.125,.085),ROCK,'foot_',26); two_('toe',(.122,-.095,.050),(.090,.085,.058),DARK,'ball_',27)
# upturned slabs along the spine, and broken plates standing off the forearms
for k,(x_,z_,h,r) in enumerate(((-.10,1.44,.26,.050),(.03,1.50,.34,.058),(.13,1.40,.22,.044),(-.02,1.28,.20,.046))): lathe('shard',[(r*.9,-.05),(r,.04),(r*.62,h*.6),(.002,h)],(x_,.205,z_),(x_*1.4,.80,.75),OBS,'spine_03',5)
two_('slab',(.545,.050,1.575),(.120,.115,.045),ROCK,'lowerarm_',46,-.22); two_('knuckles',(.800,.050,1.570),(.105,.120,.045),ROCK,'hand_',47,-.1)
# ---- a low-set head: a cracked skull of rock with obsidian horns
HEAD_=[(1.52,.080,.090,.085),(1.60,.100,.115,.105),(1.68,.112,.118,.115),(1.75,.105,.095,.110),(1.80,.070,.055,.075)]
rock('head',(0,.010,1.660),(.125,.125,.135),ROCK,'Head',31,14,3); rock('brow',(0,-.095,1.705),(.120,.055,.032),DARK,'Head',32,8); rock('jaw',(0,-.080,1.570),(.092,.070,.050),DARK,'Head',33); two_('cheek',(.085,-.070,1.635),(.035,.050,.045),DARK,'Head',34)
for x in (-1,1):
    e=lathe('eye',[(.017,-.03),(.017,.0),(.008,.006)],(x*.045,-.112,1.662),(x*.25,-1,0),CORE,'Head',7)
    for v in e.data.vertices: v.co.z=1.662+(v.co.z-1.662)*.55+(abs(v.co.x)-.045)*.4
    horn('horn',lambda t,x=x:(x*(.080+.21*math.sin(t*1.7)),.02-.10*t,1.735+.30*t**1.6-.02*math.sin(t*3)),.050,OBS,'Head',n=7,ridge=.10)
# ---- a heavier build: broad chest, thick limbs
for o in PARTS:
    for v in o.data.vertices:
        c=v.co; h=sm(1.50,1.56,c.z)*float(abs(c.x)<.26); q=sm(.24,.40,abs(c.x))*float(c.z>1.15)
        c.x*=lerp(lerp(1.16,1.0,q) if c.z>1.0 else 1.10,1.0,h); c.y=.03+(c.y-.03)*lerp(1.14,1.0,max(h,q))
