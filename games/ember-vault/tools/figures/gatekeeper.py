"""Gatekeeper: a giant in rusted gate iron with a barred, burning helm, great horns, chains, a torn shroud and a maul cut from the gate's own stone."""
run('bones.py'); run('armour.py')
IRON=iron('iron',(.120,.098,.080),(.62,.53,.42),rust=.85,trim=(.080,.052,.034),trimw=.017); PLATE=iron('plate',(.085,.066,.052),(.52,.43,.33),rust=1.0,trimw=.012); DARK=iron('dark',(.038,.034,.032),(.33,.28,.23),rust=.7,trimw=.006,rivets=False)
MAIL=mail('mail',(.15,.135,.12)); HORN=bone_mat('horn',(.33,.26,.17),(.06,.038,.02),old=.7); CLOTH=heavy('cloth',(.100,.052,.026),low=.35,high=.95); SHROUD=heavy('shroud',(.125,.100,.074),low=.15,high=.95); FIRE=flat('glow',(1.0,.30,.045),.4); WRAP=hide('wrap',(.062,.036,.021)); BAND=heavy('band',(.115,.092,.064),low=0,high=.35); STONE=quarry('stone',(.215,.195,.160)); VOID=flat('void',(.002,.002,.002)); PAD=cloth('pad',(.045,.038,.034),(.03,.022,.015),weave=420,torn=.2)
under('sleeves',lambda c:.17<abs(c.x)<.68 and c.z>1.2,MAIL,.014,.26); under('legs',lambda c:c.z<1.0 and c.z>.10 and abs(c.x)<.4,PAD,.012,.30); under('gloves',lambda c:abs(c.x)>.665,WRAP,.007,.34,2)
cuirass(IRON); faulds(IRON,PLATE); belts(WRAP); mail_skirt(MAIL); arm_guards(IRON,PLATE); cuff_plugs(WRAP,.054); leg_guards(IRON,PLATE,WRAP); poleyns(IRON,PLATE); tassets(IRON); sabatons(IRON,PLATE,WRAP)
rags('skirt',CLOTH,[(.35,.262,.225,.240),(.70,.232,.190,.200),(.95,.200,.166,.172),(1.03,.180,.148,.152)],.42,1.0,leg_skin,.34,5.1,nt=60,nz=9)
spaulders(IRON,PLATE,size=1.34,lames=3,drop=.24,skirt=.03,ridge=.05)
def on_shoulder(x,p,a,r=.222): return Vector((x*.222,.035,1.418))+Vector((x*math.cos(a)*math.sin(p),math.sin(a)*(.35+.65*abs(math.sin(p)))*1.08,math.cos(a)**.35*math.cos(p)))*r
for s,x in SIDE:   # broken spikes along the shoulder ridge
    for k,(p,h) in enumerate(((-.42,.10),(-.05,.15),(.32,.055 if x>0 else .13))):
        o=on_shoulder(x,p,0); spike(o,(o-Vector((x*.19,.035,1.36))).normalized(),.024,h,DARK,'pauldron_'+s)
shreds('shroud',SHROUD,capew,[(-.60,.46,.34,0),(.55,.48,.24,0),(-.10,.36,.46,1),(.80,.22,.55,1)],1.50,seed=9,half=(.215,.36),depth=(.165,.225,.11))
MANTLE=surface(('cop','cuirass','lame1','shroud0','shroud1','shroud2','shroud3'))
drape('mantle',MANTLE,.13,lambda th:.240+.022*rag(th*1.9,.6)+.045*max(0,rag(th*4.1,2.2))+.035*g(th-math.pi,.9),SHROUD,chest,nr=7,nt=48,lift=.016,floor=1.27)
for u0,w,hem in ((-.05,.075,.42),(.045,.05,.60)):   # what is left of a tabard
    rows=[]
    for i in range(11):
        v=i/10; rows.append([(u0+(q/4*2-1)*w*(1-.35*v**2),-.196-.075*sm(0,.5,v)+.010*math.sin(q*2.1+v*4+u0*40)-.02*v*(u0>0),lerp(1.10,hem+.05*rag(q*1.3+u0*30,1.1),v)) for q in range(5)])
    plate('tabard',rows[::-1],BAND,tab_skin,(0,.05,.8),False,0)
def bar(p,q,r,mat,skin): p=Vector(p);q=Vector(q); return lathe('bar',[(r,0),(r,(q-p).length)],p,q-p,mat,skin,6)
# ---- great helm: a flat-topped bucket with a burning grille
GH=[(1.505,.118,.128,.122),(1.60,.122,.140,.126),(1.70,.120,.138,.126),(1.80,.112,.126,.118),(1.835,.104,.116,.110)]
shell('hvoid',[(z,w-.016,f-.020,b-.014) for z,w,f,b in GH],1.52,1.80,VOID,'Head',nz=4,nt=16,check=False,lip=0)
shell('furnace',[(z,w-.013,f-.014,b-.012) for z,w,f,b in GH],1.655,1.715,FIRE,'Head',nz=3,nt=14,a0=-.95,a1=.95,check=False,lip=0)
shell('helmtop',GH,1.712,1.835,IRON,'Head',nz=6,nt=34,check=False,extra=lambda t,v,z:.018*g(t,.11)); shell('helmlow',GH,lambda t:1.505-.025*g(t,.6),1.660,IRON,'Head',nz=7,nt=34,check=False,extra=lambda t,v,z:.018*g(t,.11))
shell('helmback',GH,1.65,1.722,PLATE,'Head',nz=3,nt=22,a0=1.0,a1=math.tau-1.0,check=False)
grid('lid',lambda u,v:((u-.5)*.200*(1-.5*abs(v-.5)**2*2),lerp(-.108,.104,v)*(1-.5*abs(u-.5)**2*2),1.838+.012*(1-(2*u-1)**2)*(1-(2*v-1)**2)),6,6,PLATE,'Head',(0,0,1.7))
for th in (-.62,-.31,0,.31,.62): r=.150 if th==0 else .138; bar((r*.87*math.sin(th),-r*math.cos(th),1.645),(r*.87*math.sin(th),-r*math.cos(th),1.728),.0075,DARK,'Head')
def ram(t,x): return (x*(.085+.275*math.sin(min(1.9,t*2.1))),.045-.20*t**1.7,1.745-.045*math.sin(t*math.pi)+.30*t**2.1)
horn('horn',lambda t:ram(t,-1),.066,HORN,'Head',n=9,ridge=.05,seg=20)
horn('horn',lambda t:ram(t*.5,1),.066,HORN,'Head',n=9,ridge=.05,seg=10)
for i,v in enumerate(PARTS[-1].data.vertices):   # snapped off: keep it thick to a jagged end
    k=min(9,i//9)/9; c=Vector(ram(k*.5,1)); d=(Vector(ram(k*.5+.02,1))-c).normalized(); o=v.co-c; o-=d*o.dot(d); v.co=c+(o.normalized()*.066*(1-k*.5)**.75 if o.length>1e-4 else o)+d*(k==1)*.012*math.sin(i*2.7)
shell('gorget',[(1.44,.180,.150,.160),(1.49,.150,.140,.140),(1.54,.142,.146,.138)],1.45,1.535,PLATE,'spine_03',nz=4,nt=26,check=False)
# ---- chains and the vault key
chain([(-.13,-.175,1.045),(-.02,-.235,.93),(.10,-.225,.94),(.17,-.165,1.04)],DARK,'pelvis',.036,.0068)
chain([(-.125,-.150,1.475),(-.06,-.196,1.36),(.03,-.206,1.27),(.115,-.176,1.17),(.155,-.12,1.08)],DARK,chest,.046,.0085); chain([(.125,-.150,1.475),(.07,-.196,1.39),(-.02,-.206,1.31),(-.10,-.186,1.22),(-.155,-.12,1.12)],DARK,chest,.046,.0085)
K=Vector((-.02,-.250,.915)); lathe('keyshaft',[(.010,0),(.010,-.20)],K,(0,0,1),HORN,'tab_1',7); 
for k in range(3): c=K+Vector((.030*math.cos(k*2.09+1.57),0,.03+.030*math.sin(k*2.09+1.57))); lathe('keyring',[(.022,-.006),(.022,.006),(.012,.006),(.012,-.006)],c,(0,1,0),HORN,'tab_1',9)
for z in (-.19,-.155): lathe('tooth',[(.008,0),(.008,.045)],K+Vector((0,0,z)),(1,0,0),HORN,'tab_1',5)
# ---- broaden everything but the weapon, and set a smaller helm low between the shoulders
for o in PARTS:
    for v in o.data.vertices:
        if v.co.z>1.50 and abs(v.co.x)<.34 and o.name.split('.')[0] in ('hvoid','furnace','helmtop','helmlow','helmback','lid','bar','horn','gorget'): k=.86; v.co.x*=k; v.co.y=.02+(v.co.y-.02)*k; v.co.z=1.50+(v.co.z-1.50)*k-.006
for o in PARTS:
    for v in o.data.vertices:
        c=v.co; h=sm(1.50,1.56,c.z)*float(abs(c.x)<.33); q=sm(.20,.34,abs(c.x))*float(c.z>1.2)
        c.y=.02+(c.y-.02)*lerp(1.20,1.0,h); c.x*=lerp(lerp(1.19,1.0,q) if c.z>1.2 else 1.13,1.0,h)
        if q>0: c.z=1.452+(c.z-1.452)*lerp(1,1.14,q); 
# ---- maul: an iron-bound block on a long haft
haft('haft',-.42,1.06,.0205,WRAP,9,10); 
def block(name,a0,a1,e0,e1,f,mat,ch=.018):
    rows=[]
    for e,k in ((e0,1-ch/f),(e0+ch,1),(e1-ch,1),(e1,1-ch/f)):
        A=(a0+a1)/2; H=(a1-a0)/2*k; D=f*k; c=ch*.8; rows.append([at(A+p*(H-c*(q==1)),e,s*(D-c*(q==0))) for p,s,q in ((1,1,1),(1,1,0),(1,-1,0),(1,-1,1),(-1,-1,1),(-1,-1,0),(-1,1,0),(-1,1,1))])
    return loft(name,rows,mat,'weapon',25)
block('maul',.865,1.095,-.262,.262,.112,STONE,.034)
chip=random.Random(3)
for v in PARTS[-1].data.vertices: v.co+=(Vector(at(.98))-v.co)*chip.uniform(0,.10)
for e in (-.205,.150): block('hoop',.842,1.118,e,e+.055,.127,IRON,.008)
block('spine',.835,1.125,-.10,.10,.050,DARK,.006)
for s in (-1,1):
    for a in (.90,.98,1.06):
        for f in (-.060,.0,.060):
            if (a,f,s) not in ((.90,.060,1),(1.06,0,-1)): spike(at(a,s*.240,f),FLAT*s,.024,.075 if a==.98 else .060,DARK,'weapon')
lathe('cap',[(.034,1.08),(.040,1.12),(.020,1.16),(.002,1.24)],tuple(GRIP),DIR,DARK,'weapon',8); lathe('butt',[(.020,-.42),(.032,-.44),(.030,-.47),(.004,-.50)],tuple(GRIP),DIR,DARK,'weapon',8)
