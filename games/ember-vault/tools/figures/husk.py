"""Husk: a walking skeleton in grave rags with one rusted shoulder plate and a cleaver."""
run('bones.py'); run('armour.py')
BONE=bone_mat(); FLESH=flesh_mat(); RAG=cloth('rag',(.080,.058,.036),(.035,.026,.018),torn=.2); RED=cloth('red',(.085,.030,.018),(.035,.026,.018),torn=.2); RUSTY=steel('rusty',(.085,.066,.052),(.34,.27,.20),rust=1.0,rivets=False); EDGE=blade_steel('edge',.95); WRAP=leather('wrap',(.09,.055,.03))
skeleton(BONE,1.45,FLESH); skull(); eyes((1.0,.30,.06))
mantle(RAG,[(0,.098,1.565),(.2,.135,1.545),(.5,.195,1.495),(1,.262,1.36)],lambda u,th:.16*max(-.2,rag(u*41,.7))+.10*math.sin(th-.7),nr=9,nc=40,lift=.028)
WAIST=[(.40,.250,.215,.225),(.70,.215,.185,.195),(.95,.180,.140,.150),(1.03,.165,.120,.130)]
rags('loin',RAG,WAIST,.60,1.0,leg_skin,.30,2.2,nt=46,nz=11); rags('sash',RED,[(z,w+.012,f+.012,b+.012) for z,w,f,b in WAIST],.86,1.015,leg_skin,.13,.4,nt=40,nz=5)
front_cloth('flap',RED,(.055,.075),.42,.14,y=-.165,nu=9,seed=1.9)
shoulders(RUSTY,RUSTY,SIDE[:1],.90,.10)
arm('wraps',1,.50,.68,.030,WRAP,'lowerarm_l',7,14,-.004,flare=lambda t,a:.005*(int(t*6)%2)); arm('wraps2',-1,.56,.70,.030,WRAP,'lowerarm_r',5,14,-.004,flare=lambda t,a:.005*(int(t*4)%2))
for s,x in SIDE[1:]: shell('shin',[(.10,.040,.044,.044,x*.113,.070),(.40,.050,.052,.052,x*.112,.040)],lambda t:.16+.03*math.sin(t*2),.40,WRAP,'calf_'+s,nz=7,nt=14,check=False,lip=0,extra=lambda t,v,z:.005*(int(v*6)%2))
# ---- cleaver: a heavy, broken-tipped chopping blade
haft('haft',-.13,.12,.0145,WRAP,8,8)
P=[(.10,.016,-.022),(.14,.030,-.026),(.20,.060,-.030),(.30,.078,-.032),(.40,.084,-.034),(.46,.074,-.034),(.52,.088,-.034),(.58,.082,-.030),(.63,.040,-.022),(.66,.004,-.012)]
loft('cleaver',[[at(a,h),at(a,h*.80,.0045),at(a,lerp(h,l,.55),.0065),at(a,l,.0065),at(a,l,-.0065),at(a,lerp(h,l,.55),-.0065),at(a,h*.80,-.0045)] for a,h,l in P],EDGE,'weapon',22)
lathe('pin',[(.012,-.009),(.012,.009)],at(.17,.0),EDG,RUSTY,'weapon',8)
