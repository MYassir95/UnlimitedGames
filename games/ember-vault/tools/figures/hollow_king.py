"""Hollow King: a tall-crowned skeleton in tarnished gilded plate and a rotting royal robe, a pale fur collar over a torn crimson cloak, with a greatsword."""
run('bones.py'); run('armour.py')
BONE=bone_mat(old=.5); GILT=iron('gilt',(.066,.058,.054),(.56,.46,.32),rust=.35,trim=(.44,.265,.080),trimw=.016); PLATE=iron('plate',(.060,.052,.050),(.50,.42,.32),trim=(.32,.19,.058),rust=.45,trimw=.010,rivets=False)
GOLD=iron('gold',(.46,.285,.085),(.95,.70,.32),rust=.22,trimw=.004,rivets=False,polish=.12); ROBE=heavy('robe',(.088,.040,.078),low=.15,high=.75); CAPE=heavy('cape',(.215,.022,.034),low=.05,high=.60); APRON=heavy('apron',(.190,.020,.030),low=.10,high=.55); FUR=fur('fur',(.200,.175,.145),(.520,.470,.390)); WRAP=hide('wrap',(.070,.040,.024)); EDGE=dull_steel('edge',(.20,.19,.18),(.64,.60,.54),rust=.4); GEM=flat('glow',(1.0,.16,.20),.3); FLESH=flesh_mat()
skeleton(BONE,1.5,None,chest_=False,legs=False,feet=False); skull(value=.55,tint=(.12,.09,.07)); eyes((1.0,.22,.16),z=1.731)
under('neck',lambda c:1.45<c.z<1.60 and abs(c.x)<.14,FLESH,-.012,.3)
robe(ROBE,hem=.05,wide=.92,torn=.20,folds=11,seed=2.1,nt=56,open_=.42); front_cloth('apron',APRON,(.075,.120),.18,.22,y=-.200,nu=11)
cuirass(GILT); faulds(GILT,PLATE); belts(WRAP); tassets(GILT); leg_guards(GILT,PLATE,WRAP); poleyns(GILT,PLATE); sabatons(GILT,PLATE,WRAP,point=.04); arm_guards(GILT,PLATE); sleeves(ROBE,ROBE,bell=.02,x0=.17,x1=.46,droop=.04,torn=.16,nt=18)
spaulders(GILT,PLATE,size=1.24,lames=4,drop=.30,ridge=.09,point=.20)
shreds('cape',CAPE,capew,[(0,.55,.06,0),(-.66,.40,.16,0),(.66,.40,.10,0),(-.32,.30,.02,1),(.38,.28,.22,1)],1.455,seed=2,half=(.215,.420),depth=(.145,.235,.17))
P=drape('collar',surface(['cuirass','cop','cape0','cape1','cape2','cape3','cape4']),.105,lambda th:.215+.050*max(0,-math.cos(th))+.050*abs(math.sin(th))+.012*math.sin(th*7),FUR,shoulder_skin,centre=(0,.025),lift=.026,floor=1.385)
pelt('pelt',P,FUR,shoulder_skin,seed=9,length=.080,width=.022,per=2,start=2)
# ---- crown: a heavy band with tall, uneven points
CR=[(1.755,.093,.103,.108),(1.80,.099,.108,.113),(1.86,.110,.119,.124)]
shell('band',CR,1.758,1.812,GOLD,'Head',nz=4,nt=36,check=False,lip=.008)
for k in range(10):
    th=(k+.5)/10*math.tau; tall=.165 if k%2 else .260; tall*=1+.12*math.sin(k*2.9); q=keyed(CR,1.81); d=Vector((math.sin(th),-math.cos(th),0)); r=1/((d.x/q[0])**2+(d.y/(q[1] if d.y<0 else q[2]))**2)**.5; o=d*r+Vector((0,.0,1.803)); lathe('point',[(.0215,0),(.014,.025),(.0185,.045),(.012,.075),(.0008,tall)],o,d*.16+Vector((0,0,1)),GOLD,'Head',7)
    if k%2: lathe('gem',[(.0095,-.004),(.0095,.004),(.003,.009)],d*(r+.004)+Vector((0,0,1.787)),d,GEM,'Head',6)
h_=min(v.co.y for o in PARTS if o.name.startswith('cuirass') for v in o.data.vertices if abs(v.co.x)<.03 and abs(v.co.z-1.36)<.04)
lathe('sigil',[(.048,-.01),(.048,.008),(.034,.016),(.030,.010)],(0,h_,1.36),(0,-1,.12),GOLD,'spine_03',10); lathe('sigilgem',[(.030,.008),(.024,.022),(.002,.030)],(0,h_,1.36),(0,-1,.12),GEM,'spine_03',7)
# ---- greatsword with a burning fuller
rows=longsword(.13,1.52,.046,.036,.0085,point=.12,n=15); blade('sword',rows,EDGE)
for f in (-1,1): plain('fuller',[at(a,e*w,f*.0098) for a,w in ((.20,.006),(.60,.009),(1.05,.007),(1.25,.001)) for e in (-1,1)],[[0,1,3,2],[2,3,5,4],[4,5,7,6]],GEM,'weapon')
crossguard('guard',[(-.190,.095,.010,.006),(-.165,.118,.018,.010),(-.10,.112,.012,.011),(-.03,.105,.020,.018),(.03,.105,.020,.018),(.10,.112,.012,.011),(.165,.118,.018,.010),(.190,.095,.010,.006)],GOLD)
haft('grip',-.34,.09,.0155,WRAP,8,10); lathe('pommel',[(.012,-.335),(.026,-.350),(.034,-.372),(.026,-.394),(.006,-.415)],tuple(GRIP),DIR,GOLD,'weapon',8)
