"""A charcoal carrier chained to a basket of banked, smouldering coals."""
run('bones.py')
run('armour.py')
BONE=bone_mat(base=(.29,.21,.128),old=.68)
ASH=heavy('char',(.044,.033,.024),soot=.54,low=.04,high=.48)
HEMP=heavy('sacking',(.31,.185,.082),low=.18,high=.84,soot=.48)
HIDE=hide('harness',(.096,.048,.022))
IRON=iron('basket',(.084,.065,.048),(.39,.313,.205),rust=.64,rivets=False)
BRASS=iron('bronze',(.285,.132,.045),(.68,.46,.184),rust=.51,rivets=False)
CINDER=dull_steel('cinder',(.048,.019,.008),(.42,.075,.008),rust=.8)
COAL=flat('glow_coal',(1,.17,.01))
# The kilt closes all the way around the hips.
skeleton(BONE,1.44,flesh_mat(),pelvis=False)
skull(value=.55,ratio=.44,amount=.42)
eyes((1,.2,.04))
rags('kilt',ASH,[(.5,.238,.218,.204),(.92,.178,.155,.145),(1.04,.154,.134,.131)],
     .58,1.02,leg_skin,.24,7,nt=32,nz=7)
rags('apron',HEMP,[(.38,.256,.238,.21),(.92,.194,.165,.16),(1.04,.172,.143,.14)],
     .45,1.02,leg_skin,.21,4,a0=-1.05,a1=1.04,nt=17,nz=9)
wrapped('strips',[(.93,.185,.145,.15),(1.1,.089,.082,.084),(1.26,.14,.12,.128)],
        .97,1.21,4.2,ASH,core_skin,w=.037,n=64,tilt=.027)
wrapped('rope',[(.91,.197,.167,.172),(1.056,.164,.131,.135)],.95,1.04,3,HEMP,core_skin,w=.022,tilt=.026)
wrapped('neck',[(1.45,.138,.106,.102),(1.58,.075,.064,.074)],1.474,1.57,3,ASH,core_skin,w=.032)
for side,x in SIDE:
    arm('binding',x,.535,.685,.037,HEMP,'lowerarm_'+side,11,14,.001,
        flare=lambda t,a:.007*math.cos(27*t+a))
    for q in (.50,.65):
        arm('fetter',x,q,q+.045,.045,IRON,'lowerarm_'+side,4,12,.003)
    wrapped('puttee',[(.12,.035,.043,.039,0,.065),(.46,.052,.054,.06,0,.037)],
            .14,.42,6.6,ASH,'calf_'+side,cx=x*.111,w=.024,tilt=.028)
    # Shoulder yoke runs under the lower bowl and down to the belt.
    strap('yoke',lambda t:keyed([(0,x*.112,.296,1.385),(.22,x*.13,.132,1.518),
          (.35,x*.126,.032,1.56),(.51,x*.106,-.112,1.437),(.7,x*.048,-.139,1.29),
          (1,x*.101,-.105,1.004)],t),.033,HIDE,core_skin,n=23,buckle=BRASS)
chain([(-.146,-.095,1.434),(0,-.157,1.28),(.146,-.095,1.434)],IRON,'spine_03',.05,.006,.02)

# The basket axis leans back against the stoop. The cage, coals and hoops
# all follow the same vertebra so the bars cannot shear during the burst.
BACK='spine_03'
C=Vector((0,.45,1.409))
Z=Vector((0,.556,.831)).normalized()
X=Vector((1,0,0))
Y=Z.cross(X)
def basket(a,r,h): return C+(X*math.cos(a)+Y*math.sin(a))*r+Z*h
for x in (-1,1):
    p=Vector((x*.113,.095,1.427))
    q=basket(-math.pi/2+x*.47,.226,-.11)-p
    lathe('rack',[(.037,0),(.031,q.length+.058)],p,q,HIDE,BACK,7)
lathe('bowl',[(.094,-.232),(.13,-.221),(.143,-.19),(.223,-.142),(.25,-.071),
              (.259,-.06),(.253,-.02)],C,Z,IRON,BACK,18)
lathe('heat',[(.228,-.028),(.264,.10),(.24,.249),(.174,.333),(.092,.405)],C,Z,COAL,BACK,13)
for h,r,width in [(-.054,.264,.039),(.097,.311,.022),(.282,.331,.042)]:
    plate('hoop',[[basket(i*math.tau/24,r+dr,h+dh) for i in range(24)]
                  for dr,dh in [(0,0),(.01,.006),(.01,width-.006),(0,width)]],BRASS,BACK,C,True,.016)
for k in range(12):
    a=math.tau*k/12
    loft('bar',[[basket(a+v,d+r,h) for v,r in [(-.055,0),(.055,0),(.055,-.019),(-.055,-.019)]]
                for h,d in [(-.14,.229),(-.044,.269),(.104,.31),(.292,.33),(.35,.312),(.4,.287)]],IRON,BACK)
    lathe('stud',[(.021,0),(.017,.014),(.009,.02)],basket(a,.337,.302),basket(a,1,0)-C,IRON,BACK,7)
rnd=random.Random(407)
for i in range(36):
    a=i*2.4
    h=.022+i*.012
    p=basket(a,.215 if i<24 else .146,h)
    rock('char',p,(.091,.081,.099),CINDER,BACK,i,sub=1,rot=a)
for i in range(8):
    a=i*2.4
    h=rnd.uniform(.105,.282)
    p=basket(a,.145 if i else 0,.302)
    horn('flame',lambda t:p+Z*t*h+Y*t*t*.046+X*math.sin(7*t+a)*t*.039,
         rnd.uniform(.031,.064),COAL,BACK,n=6,seg=6,ridge=0)
