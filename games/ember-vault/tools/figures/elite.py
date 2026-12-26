"""Vault champion (elite): a dead knight in blackened, spiked plate under a horned, open-faced helm."""
run('bones.py'); run('armour.py')
BONE=bone_mat(old=.7); IRON=steel('iron',(.060,.052,.050),(.42,.36,.30),trim=(.30,.12,.045),rust=.75); PLATE=steel('plate',(.050,.046,.046),(.36,.32,.28),rust=.8,rivets=False); CLOTH=cloth('cloth',(.150,.030,.012),(.04,.026,.018),torn=.2); MAIL=mail('mail',(.16,.145,.135)); HORN=bone_mat('horn',(.10,.075,.055),(.03,.02,.014),old=.8); EDGE=blade_steel('edge',.55); WRAP=leather('wrap',(.06,.034,.02)); FLESH=flesh_mat()
skeleton(BONE,1.5,None,chest_=False,feet=False); skull(value=.5,ratio=.5,high=1.775,back=.03); eyes((1.0,.34,.05))
under('neck',lambda c:1.45<c.z<1.60 and abs(c.x)<.14,FLESH,-.012,.3)
cuirass(IRON); faulds(IRON,PLATE); belts(WRAP); shoulders(IRON,PLATE,size=1.10,flare=.24); arm_guards(IRON,PLATE); leg_guards(IRON,PLATE); tassets(IRON); sabatons(PLATE)
rags('skirt',CLOTH,[(.35,.262,.225,.240),(.70,.225,.182,.195),(.95,.192,.158,.165),(1.03,.172,.140,.145)],.46,1.02,leg_skin,.24,3.1,nt=50,nz=11)
under('sleeves',lambda c:.17<abs(c.x)<.36 and c.z>1.2,MAIL,-.004,.3)
for s,x in SIDE:
    C=Vector((x*.222,.035,1.418))
    for a,b in ((.35,-.5),(.35,.5),(-.15,0),(.75,0)):
        d=Vector((x*math.sin(a)*math.cos(b),math.sin(b),math.cos(a)*math.cos(b))); spike(tuple(C+Vector((d.x*.166,d.y*.172,d.z*.170))),d,.016,.085,HORN,'pauldron_'+s)
    horn('horn',lambda t,x=x:(x*(.088+.20*math.sin(t*1.75)),.015-.05*t+.05*t*t,1.775+.245*t**1.7),.034,HORN,'Head',ridge=.10)
hel('helm',lambda t:lerp(1.765,1.575,sm(.55,1.05,abs(t)))-.02*sm(1.2,3,abs(t))+.012*g(t,.2),1.834,IRON,nz=13,nt=40,extra=lambda t,v,z:.018*(g(t,.10)+g(abs(t)-math.pi,.12))*sm(1.62,1.77,z)*(1-sm(1.80,1.834,z)))
for v in PARTS[-1].data.vertices:
    if v.co.z>1.8335: v.co.x=v.co.y=0
grid('nasal',lambda u,v:((u-.5)*lerp(.030,.020,v),-.128-.012*math.cos((u-.5)*3),lerp(1.785,1.690,v)),5,4,IRON,'Head',(0,0,1.73))
# ---- a notched, broad executioner's blade
def notch(i,e): return .012*math.sin(i*2.3+e*2)
rows=longsword(.10,1.12,.040,.058,.0075,point=.20,n=14); blade('blade',[(a,w*(1+.10*math.sin(i*1.9)),d) for i,(a,w,d) in enumerate(rows)],EDGE)
crossguard('guard',[(-.135,.150,.006,.006),(-.10,.115,.012,.010),(-.05,.090,.012,.013),(0,.085,.017,.018),(.05,.090,.012,.013),(.10,.115,.012,.010),(.135,.150,.006,.006)],PLATE)
haft('grip',-.14,.08,.0145,WRAP,8,8); lathe('pommel',[(.012,-.135),(.027,-.150),(.027,-.168),(.004,-.200)],tuple(GRIP),DIR,PLATE,'weapon',8)
