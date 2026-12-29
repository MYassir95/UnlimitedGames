"""An embalmed knife fighter, with trailing dressings and two long sickle points."""
run('bones.py')
BONE=bone_mat(base=(.37,.302,.216),old=.57)
RAG=heavy('flax',(.36,.288,.188),low=.18,high=.83,soot=.22)
DARK=heavy('tar',(.041,.032,.029),low=.05,high=.36)
OX=heavy('madder',(.23,.038,.018),low=.45,high=.92)
HIDE=hide('hide',(.073,.04,.019))
STEEL=dull_steel('honed',(.27,.26,.23),(.71,.70,.65),rust=.38)
skeleton(BONE,1.27,flesh_mat(),feet=False)
skull(value=.62,ratio=.43,high=1.799); eyes((1,.31,.06))
# The tightly wrapped crown leaves the black sockets and teeth exposed.
shell('cap',[(1.74,.095,.109,.137),(1.802,.082,.084,.127),(1.85,.012,.014,.032)],
      1.75,1.85,DARK,'Head',nz=7,nt=20,check=False,lip=0)
wrapped('head',[(1.72,.092,.096,.112),(1.79,.087,.09,.13),(1.845,.022,.03,.052)],
        1.764,1.839,3.8,RAG,'Head',w=.018,tilt=.014,n=66)
wrapped('jaw',[(1.56,.058,.068,.071),(1.67,.08,.102,.107)],1.586,1.652,2.4,DARK,'Head',w=.022)
# Layered, fraying bindings gather around the shoulder on the leading side.
wrapped('belly',[(.92,.17,.13,.14),(1.13,.089,.079,.086),(1.30,.154,.118,.123)],
        .968,1.26,6.8,DARK,core_skin,w=.033,n=104,tilt=.036)
wrapped('ribs',[(1.15,.105,.093,.092),(1.33,.16,.133,.123),(1.43,.17,.139,.142)],
        1.18,1.40,3.6,RAG,core_skin,w=.025,n=78,tilt=.058)
rags('loin',DARK,[(.52,.23,.196,.19),(.95,.182,.149,.153),(1.04,.163,.137,.127)],
     .61,1.015,leg_skin,.25,3,nt=36,nz=7)
wrapped('sash',[(.91,.197,.167,.172),(1.056,.154,.125,.129)],.94,1.045,2.8,OX,core_skin,w=.035,tilt=.042)
shreds('tails',OX,capew,[(-.74,.24,.46,0),(.2,.19,.68,0),(.61,.35,.27,0)],1.5,
       seed=7,half=(.17,.264),depth=(.13,.18,.11),nu=7,nv=11,fold=.48)
drape('scarf',surface(['ribs','humerus','tails0','tails1','tails2']),.058,
      lambda t:.171+.073*math.sin(t)+.031*rag(3*t,.24),OX,shoulder_skin,nt=36,floor=1.34)
soft_boots(HIDE,RAG,turns=4,top=.354,cuff=False)
for s,x in SIDE:
    arm('sinew',x,.37,.548,.036,DARK,body_skin,9,12,-.016)
    arm('binding',x,.50,.704,.034,RAG,'lowerarm_'+s,13,14,-.003,
        flare=lambda t,a:.007*math.cos(35*t+a)+.005*math.sin(11*t-2*a))
    arm('band',x,.227,.387,.045,DARK,'upperarm_'+s,9,14,-.005,flare=lambda t,a:.008*math.cos(20*t+a))
    for q in (.52,.615): arm('tie',x,q,q+.023,.04,HIDE,'lowerarm_'+s,3,12,.006)
    wrapped('knee',[(.40,.047,.05,.05,0,.043),(.55,.059,.063,.064,0,.03)],
            .418,.564,3.2,RAG,'calf_'+s,cx=x*.111,w=.024)
    # A thin hooked edge with a dark fuller. The left knife uses the bow socket.
    grip,d,skin=(GRIP,DIR,'weapon') if x<0 else (BOW,Vector((0,-1,0)),'bow')
    lathe('grip',[(.025,-.126),(.018,-.095),(.015,.065),(.032,.086),(.025,.107)],grip,d,HIDE,skin,8)
    def knife(t,e,f): return grip+d*t+Vector((0,0,e))+d.cross(Vector((0,0,1)))*f
    rows=[(.08,.02,0),(.117,.046,0),(.16,.031,.003),(.28,.034,.023),
          (.36,.045,.032),(.418,.043,.018),(.466,.026,-.021),(.495,.001,-.105)]
    o=loft('talon',[[knife(t,off+w*e,.007*f) for e,f in SEC] for t,w,off in rows],STEEL,skin,24)
    for i,loop in enumerate(o.data.loops):
        j,k=divmod(loop.vertex_index,len(SEC))
        o.data.uv_layers['DA'].data[i].uv=(rows[j][1]*(1-abs(SEC[k][0])),.05)
