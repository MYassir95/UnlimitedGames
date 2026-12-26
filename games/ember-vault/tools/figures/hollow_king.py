"""Hollow King: a crowned skeleton in gilded black plate and a rotting royal robe, with a greatsword."""
run('bones.py'); run('armour.py')
BONE=bone_mat(old=.6); GILT=steel('gilt',(.045,.040,.046),(.42,.36,.30),trim=(.42,.25,.075),rust=.35,trimw=.014); PLATE=steel('plate',(.050,.046,.050),(.36,.33,.30),trim=(.34,.20,.06),rust=.4,rivets=False)
GOLD=steel('gold',(.40,.24,.075),(.85,.62,.28),rust=.25,rivets=False); ROBE=cloth('robe',(.050,.022,.040),(.035,.024,.020),torn=.2); CAPE=cloth('cape',(.165,.020,.030),(.045,.024,.018),torn=.2); FUR=cloth('fur',(.085,.072,.062),(.03,.022,.016)); WRAP=leather('wrap',(.06,.034,.02)); EDGE=blade_steel('edge',.25); GEM=flat('glow',(1.0,.16,.20),.3); FLESH=flesh_mat()
skeleton(BONE,1.5,None,chest_=False,legs=False,feet=False); skull(value=.46,tint=(.12,.09,.07)); eyes((1.0,.22,.16),z=1.731)
under('neck',lambda c:1.45<c.z<1.60 and abs(c.x)<.14,FLESH,-.012,.3)
robe(ROBE,hem=.03,wide=1.05,torn=.16,folds=11,seed=2.1,nt=56); front_cloth('apron',CAPE,(.075,.105),.16,.18,y=-.200,nu=11)
cuirass(GILT); faulds(GILT,PLATE); belts(WRAP); tassets(GILT); leg_guards(GILT,PLATE); sabatons(PLATE); arm_guards(GILT,PLATE); shoulders(GILT,PLATE,size=1.12,flare=.34)
sleeves(ROBE,ROBE,bell=.03,x0=.17,x1=.50,droop=.05,torn=.14,nt=18)
P=[]
for i in range(9):
    t=i/8; a=t*math.tau; row=[]
    for j in range(44):
        th=j/44*math.tau; R0=.185; r=.062*(1+.16*rag(j*1.7,i*.9)); row.append(((R0+r*math.cos(a))*1.12*math.sin(th),.030-(R0+r*math.cos(a))*.86*math.cos(th),1.535-.085*(.5+.5*math.cos(th))+r*.85*math.sin(a)+.018*math.cos(th+math.pi)))
    P.append(row)
plate('collar',P,FUR,'spine_03',lambda P:P.reshape(-1,3).mean(0)-np.array([0,0,.0]),True,0)
back_cape(CAPE,hemz=.05,torn=.20,top=1.50,wide=(.215,.400),nu=52,nv=18,seed=1.2,push=.03)
# ---- crown: a heavy band with tall, uneven points
CR=[(1.755,.093,.103,.108),(1.80,.099,.108,.113),(1.86,.110,.119,.124)]
shell('band',CR,1.758,1.812,GOLD,'Head',nz=4,nt=36,check=False,lip=.008)
for k in range(10):
    th=(k+.5)/10*math.tau; tall=.125 if k%2 else .185; tall*=1+.12*math.sin(k*2.9); q=keyed(CR,1.81); d=Vector((math.sin(th),-math.cos(th),0)); r=1/((d.x/q[0])**2+(d.y/(q[1] if d.y<0 else q[2]))**2)**.5; o=d*r+Vector((0,.0,1.803)); lathe('point',[(.0175,0),(.011,.02),(.0145,.034),(.009,.055),(.0008,tall)],o,d*.16+Vector((0,0,1)),GOLD,'Head',7)
    if k%2: lathe('gem',[(.0095,-.004),(.0095,.004),(.003,.009)],d*(r+.004)+Vector((0,0,1.787)),d,GEM,'Head',6)
h_=min(v.co.y for o in PARTS if o.name.startswith('cuirass') for v in o.data.vertices if abs(v.co.x)<.03 and abs(v.co.z-1.36)<.04)
lathe('sigil',[(.048,-.01),(.048,.008),(.034,.016),(.030,.010)],(0,h_,1.36),(0,-1,.12),GOLD,'spine_03',10); lathe('sigilgem',[(.030,.008),(.024,.022),(.002,.030)],(0,h_,1.36),(0,-1,.12),GEM,'spine_03',7)
# ---- greatsword with a burning fuller
rows=longsword(.13,1.52,.046,.036,.0085,point=.12,n=15); blade('sword',rows,EDGE)
for f in (-1,1): plain('fuller',[at(a,e*w,f*.0098) for a,w in ((.20,.006),(.60,.009),(1.05,.007),(1.25,.001)) for e in (-1,1)],[[0,1,3,2],[2,3,5,4],[4,5,7,6]],GEM,'weapon')
crossguard('guard',[(-.190,.095,.010,.006),(-.165,.118,.018,.010),(-.10,.112,.012,.011),(-.03,.105,.020,.018),(.03,.105,.020,.018),(.10,.112,.012,.011),(.165,.118,.018,.010),(.190,.095,.010,.006)],GOLD)
haft('grip',-.34,.09,.0155,WRAP,8,10); lathe('pommel',[(.012,-.335),(.026,-.350),(.034,-.372),(.026,-.394),(.006,-.415)],tuple(GRIP),DIR,GOLD,'weapon',8)
