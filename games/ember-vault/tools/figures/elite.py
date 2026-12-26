"""Vault champion (elite): a dead knight in blackened, spiked plate under a horned, open-faced helm, trailing a scorched orange cloak."""
run('bones.py'); run('armour.py')
BONE=bone_mat(old=.6); IRON=iron('iron',(.062,.056,.054),(.50,.42,.34),rust=.55,trim=(.30,.115,.035),trimw=.014); PLATE=iron('plate',(.048,.044,.044),(.42,.35,.28),rust=.7,trimw=.010,rivets=False); CLOTH=heavy('cloth',(.215,.070,.018),low=.35,high=.90); CAPE=heavy('cape',(.260,.082,.018),low=.10,high=.70); MAIL=mail('mail',(.17,.155,.145)); HORN=bone_mat('horn',(.30,.235,.155),(.06,.038,.02),old=.7); EDGE=dull_steel('edge',(.24,.225,.205),(.66,.61,.54),rust=.55); WRAP=hide('wrap',(.070,.040,.024)); FLESH=flesh_mat(); FUR=fur('fur',(.050,.040,.034),(.165,.135,.105))
skeleton(BONE,1.5,None,chest_=False,feet=False); skull(value=.58,ratio=.5,high=1.775,back=.03); eyes((1.0,.34,.05))
under('neck',lambda c:1.45<c.z<1.60 and abs(c.x)<.14,FLESH,-.012,.3)
cuirass(IRON); faulds(IRON,PLATE); belts(WRAP); arm_guards(IRON,PLATE); leg_guards(IRON,PLATE,WRAP); poleyns(IRON,PLATE); tassets(IRON); sabatons(IRON,PLATE,WRAP,point=.03)
rags('skirt',CLOTH,[(.35,.280,.232,.250),(.70,.236,.190,.205),(.95,.200,.164,.172),(1.03,.180,.146,.152)],.46,1.02,leg_skin,.26,3.1,nt=50,nz=9)
under('sleeves',lambda c:.17<abs(c.x)<.36 and c.z>1.2,MAIL,-.004,.3)
spaulders(IRON,PLATE,size=1.20,lames=3,drop=.28,ridge=.08,point=.22)
for s,x in SIDE:   # a crest of iron thorns, longest outwards
    for p,a,h in ((-.40,0,.085),(.02,0,.135),(.44,0,.165),(.25,.95,.095),(.25,-.95,.095)):
        d=Vector((x*math.sin(p),math.sin(a)*.75,math.cos(p)*(.55+.45*math.cos(a)))).normalized(); o=Vector((x*.222,.035,1.418))+Vector((d.x*.200,d.y*.205,d.z*.200)); spike(tuple(o),d,.022,h,HORN,'pauldron_'+s)
    horn('horn',lambda t,x=x:(x*(.086+.235*math.sin(t*1.75)),.015-.07*t+.06*t*t,1.770+.29*t**1.7),.046,HORN,'Head',ridge=.08)
shreds('cape',CAPE,capew,[(-.45,.50,.30,0),(.50,.46,.42,0),(0,.30,.58,1),(-.85,.18,.62,1)],1.455,seed=6,half=(.205,.345),depth=(.145,.220,.12),nu=8,nv=13)
drape('collar',surface(['cuirass','cop','cape0','cape1','cape2','cape3']),.105,lambda th:.165+.100*max(0,-math.cos(th))+.030*max(0,rag(th*3.7,1.2)),CAPE,shoulder_skin,centre=(0,.025),nr=6,nt=36,lift=.026,floor=1.385)
hel('helm',lambda t:lerp(1.765,1.575,sm(.55,1.05,abs(t)))-.02*sm(1.2,3,abs(t))+.012*g(t,.2),1.834,IRON,nz=13,nt=40,extra=lambda t,v,z:.018*(g(t,.10)+g(abs(t)-math.pi,.12))*sm(1.62,1.77,z)*(1-sm(1.80,1.834,z)))
for v in PARTS[-1].data.vertices:
    if v.co.z>1.8335: v.co.x=v.co.y=0
grid('nasal',lambda u,v:((u-.5)*lerp(.030,.020,v),-.128-.012*math.cos((u-.5)*3),lerp(1.785,1.690,v)),5,4,IRON,'Head',(0,0,1.73))
# ---- a notched, broad executioner's blade
def notch(i,e): return .012*math.sin(i*2.3+e*2)
rows=longsword(.10,1.12,.040,.058,.0075,point=.20,n=14); blade('blade',[(a,w*(1+.10*math.sin(i*1.9)),d) for i,(a,w,d) in enumerate(rows)],EDGE)
crossguard('guard',[(-.135,.150,.006,.006),(-.10,.115,.012,.010),(-.05,.090,.012,.013),(0,.085,.017,.018),(.05,.090,.012,.013),(.10,.115,.012,.010),(.135,.150,.006,.006)],PLATE)
haft('grip',-.14,.08,.0145,WRAP,8,8); lathe('pommel',[(.012,-.135),(.027,-.150),(.027,-.168),(.004,-.200)],tuple(GRIP),DIR,PLATE,'weapon',8)
