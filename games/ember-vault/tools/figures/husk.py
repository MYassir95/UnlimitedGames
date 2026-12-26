"""Husk: a bare skeleton trailing grave rags, one arm still in rusted plate, a broken spear left in its ribs, and a cleaver."""
run('bones.py'); run('armour.py')
BONE=bone_mat(base=(.40,.335,.225),old=.45); FLESH=flesh_mat(); RAG=heavy('rag',(.125,.104,.074),low=.35,high=1.0); RED=heavy('red',(.085,.050,.034),low=.35,high=1.0); RUSTY=iron('rusty',(.115,.080,.055),(.50,.38,.28),rust=1.0,trim=(.075,.046,.030),trimw=.013); LAME=iron('lame',(.090,.062,.044),(.44,.33,.25),rust=1.0,trimw=.009,rivets=False); EDGE=dull_steel('edge',(.17,.15,.135),(.55,.50,.44),rust=.8); WRAP=hide('wrap',(.105,.066,.038)); SHAFT=hide('shaft',(.120,.084,.052))
skeleton(BONE,1.45,FLESH); skull(value=.62); eyes((1.0,.30,.06))
WAIST=[(.40,.250,.215,.225),(.70,.215,.185,.195),(.95,.180,.140,.150),(1.03,.165,.120,.130)]
rags('loin',RAG,WAIST,.62,1.0,leg_skin,.36,2.2,nt=44,nz=9); rags('sash',RED,[(z,w+.012,f+.012,b+.012) for z,w,f,b in WAIST],.86,1.015,leg_skin,.13,.4,nt=36,nz=4)
shell('belt',[(.92,.205,.172,.180),(1.05,.180,.142,.150)],lambda t:.965+.020*math.sin(t+.6),lambda t:1.002+.020*math.sin(t+.6),WRAP,core_skin,nz=3,nt=26,check=False,lip=.007)
front_cloth('flap',RED,(.055,.075),.42,.14,y=-.165,nu=7,seed=1.9)
# rotten strips over the shoulders leave the ribs bare; one shoulder keeps its plates
shreds('shroud',RAG,capew,[(-.30,.26,.58,0),(.42,.30,.40,0),(.86,.16,.78,1)],1.50,seed=5,half=(.185,.275),depth=(.112,.170,.12),nu=8,nv=13,fold=.35)
drape('scarf',surface(['ribs','girdle','shroud0','shroud1','shroud2','humerus']),.070,lambda th:.125+.085*max(0,math.sin(th+.35))+.045*max(0,rag(th*3.9,.4)),RAG,shoulder_skin,centre=(0,.035),nr=6,nt=34,lift=.014,floor=1.33)
spaulders(RUSTY,LAME,SIDE[:1],1.02,3,point=.20)
C_=Vector((-.222,.035,1.418))
for a,h_ in ((-.35,.075),(.10,.110),(.50,.045)): d=Vector((-math.sin(a),0,math.cos(a))); spike(tuple(C_+d*.172),d,.018,h_,LAME,'pauldron_r')
arm('vambrace',-1,.50,.655,.036,RUSTY,'lowerarm_r',6,16,.006,flare=lambda t,a:.010*(1-t)**3)
D=Vector((.36,.62,.70)).normalized(); S0=Vector((.045,.02,1.27)); lathe('spear',[(.0135,-.16),(.0140,.10),(.0130,.34),(.0150,.40),(.004,.45)],tuple(S0),D,SHAFT,'spine_03',7); lathe('spearhead',[(.0145,-.13),(.020,-.17),(.013,-.24),(.001,-.30)],tuple(S0),D,LAME,'spine_03',4)
arm('wraps',1,.50,.68,.030,WRAP,'lowerarm_l',7,14,-.004,flare=lambda t,a:.005*(int(t*6)%2))
for s,x in SIDE[1:]: shell('shin',[(.10,.040,.044,.044,x*.113,.070),(.40,.050,.052,.052,x*.112,.040)],lambda t:.16+.03*math.sin(t*2),.40,WRAP,'calf_'+s,nz=7,nt=14,check=False,lip=0,extra=lambda t,v,z:.005*(int(v*6)%2))
# ---- cleaver: a heavy, broken-tipped chopping blade
haft('haft',-.13,.12,.0145,WRAP,8,8)
P=[(.10,.016,-.022),(.14,.030,-.026),(.20,.060,-.030),(.30,.078,-.032),(.40,.084,-.034),(.46,.074,-.034),(.52,.088,-.034),(.58,.082,-.030),(.63,.040,-.022),(.66,.004,-.012)]
loft('cleaver',[[at(a,h),at(a,h*.80,.0045),at(a,lerp(h,l,.55),.0065),at(a,l,.0065),at(a,l,-.0065),at(a,lerp(h,l,.55),-.0065),at(a,h*.80,-.0045)] for a,h,l in P],EDGE,'weapon',22)
lathe('pin',[(.012,-.009),(.012,.009)],at(.17,.0),EDG,RUSTY,'weapon',8)
