"""Gatekeeper: a giant of riveted iron with a barred, burning helm, ram's horns, chains and a maul."""
run('bones.py'); run('armour.py')
IRON=steel('iron',(.088,.080,.074),(.50,.43,.36),trim=(.16,.095,.05),rust=.8,trimw=.016); PLATE=steel('plate',(.066,.060,.056),(.42,.36,.30),rust=.95); DARK=steel('dark',(.040,.037,.036),(.30,.26,.22),rust=.7,rivets=False)
MAIL=mail('mail',(.15,.135,.12)); HORN=bone_mat('horn',(.30,.235,.15),(.06,.038,.02),old=.6); CLOTH=cloth('cloth',(.130,.052,.020),(.04,.028,.02),torn=.2); FIRE=flat('glow',(1.0,.30,.045),.4); WRAP=leather('wrap',(.07,.042,.025)); VOID=flat('void',(.002,.002,.002)); PAD=cloth('pad',(.045,.038,.034),(.03,.022,.015),weave=420,torn=.2)
under('sleeves',lambda c:.17<abs(c.x)<.68 and c.z>1.2,MAIL,.014,.26); under('legs',lambda c:c.z<1.0 and c.z>.10 and abs(c.x)<.4,PAD,.012,.30); under('gloves',lambda c:abs(c.x)>.665,WRAP,.007,.34,2)
cuirass(IRON); faulds(IRON,PLATE); belts(WRAP); mail_skirt(MAIL); arm_guards(IRON,PLATE); leg_guards(IRON,PLATE); tassets(IRON); sabatons(DARK)
rags('skirt',CLOTH,[(.35,.262,.225,.240),(.70,.232,.190,.200),(.95,.200,.166,.172),(1.03,.180,.148,.152)],.42,1.0,leg_skin,.22,5.1,nt=44,nz=9)
shoulders(IRON,PLATE,size=1.36,flare=.12)
def bar(p,q,r,mat,skin): p=Vector(p);q=Vector(q); return lathe('bar',[(r,0),(r,(q-p).length)],p,q-p,mat,skin,6)
# ---- great helm: a flat-topped bucket with a burning grille
GH=[(1.505,.118,.128,.122),(1.60,.122,.140,.126),(1.70,.120,.138,.126),(1.80,.112,.126,.118),(1.835,.104,.116,.110)]
shell('hvoid',[(z,w-.016,f-.020,b-.014) for z,w,f,b in GH],1.52,1.80,VOID,'Head',nz=4,nt=16,check=False,lip=0)
shell('furnace',[(z,w-.013,f-.014,b-.012) for z,w,f,b in GH],1.655,1.715,FIRE,'Head',nz=3,nt=14,a0=-.95,a1=.95,check=False,lip=0)
shell('helmtop',GH,1.712,1.835,IRON,'Head',nz=6,nt=34,check=False,extra=lambda t,v,z:.018*g(t,.11)); shell('helmlow',GH,lambda t:1.505-.025*g(t,.6),1.660,IRON,'Head',nz=7,nt=34,check=False,extra=lambda t,v,z:.018*g(t,.11))
shell('helmback',GH,1.65,1.722,PLATE,'Head',nz=3,nt=22,a0=1.0,a1=math.tau-1.0,check=False)
grid('lid',lambda u,v:((u-.5)*.200*(1-.5*abs(v-.5)**2*2),lerp(-.108,.104,v)*(1-.5*abs(u-.5)**2*2),1.838+.012*(1-(2*u-1)**2)*(1-(2*v-1)**2)),6,6,PLATE,'Head',(0,0,1.7))
for th in (-.62,-.31,0,.31,.62): r=.150 if th==0 else .138; bar((r*.87*math.sin(th),-r*math.cos(th),1.645),(r*.87*math.sin(th),-r*math.cos(th),1.728),.0075,DARK,'Head')
for s,x in SIDE:   # ram's horns curling down past the jaw
    horn('horn',lambda t,x=x:(x*(.105+.155*math.sin(t*1.9)+.03*t),.055-.165*math.sin(t*4.1)*(.35+.65*t)+.02,1.755+.115*math.sin(.3+t*3.6)-.20*t),.046,HORN,'Head',ridge=.12,seg=15)
shell('gorget',[(1.44,.180,.150,.160),(1.49,.150,.140,.140),(1.54,.142,.146,.138)],1.45,1.535,PLATE,'spine_03',nz=4,nt=26,check=False)
# ---- chains and the vault key
def chain(pts,skin,link=.030,r=.0052):
    P=[Vector(p) for p in pts]; L=[0]
    for a,b in zip(P,P[1:]): L.append(L[-1]+(b-a).length)
    def pos(s): i=max(k for k in range(len(L)-1) if L[k]<=s); return P[i].lerp(P[i+1],(s-L[i])/(L[i+1]-L[i]))
    n=int(L[-1]/link)
    for k in range(n):
        s=(k+.5)*link; c=pos(s); d=(pos(min(L[-1]-1e-4,s+.01))-pos(max(0,s-.01))).normalized(); a=d.orthogonal(); a=Quaternion(d,k*math.pi/2+.6)@a; b=d.cross(a)
        rows=[]
        for q in range(8): t=q/8*math.tau; o=c+d*math.cos(t)*link*.72+a*math.sin(t)*link*.40; n1=(d*math.cos(t)+a*math.sin(t)).normalized(); rows.append([o+n1*r*math.cos(w)+b*r*math.sin(w) for w in (0,math.tau/4,math.tau/2,math.tau*.75)])
        plain('link',[p for R in rows for p in R],[[i*4+j,i*4+(j+1)%4,((i+1)%8)*4+(j+1)%4,((i+1)%8)*4+j] for i in range(8) for j in range(4)],DARK,skin,angle=80)
chain([(-.13,-.175,1.045),(-.02,-.235,.93),(.10,-.225,.94),(.17,-.165,1.04)],'pelvis')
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
block('maul',.86,1.10,-.235,.235,.105,IRON)
for e in (-.20,.16): block('strap',.845,1.115,e,e+.045,.118,DARK,.006)
for s in (-1,1):
    for a in (.92,1.04):
        for f in (-.05,.05): spike(at(a,s*.232,f),FLAT*s,.024,.055,DARK,'weapon')
lathe('cap',[(.034,1.08),(.040,1.12),(.020,1.16),(.002,1.24)],tuple(GRIP),DIR,DARK,'weapon',8); lathe('butt',[(.020,-.42),(.032,-.44),(.030,-.47),(.004,-.50)],tuple(GRIP),DIR,DARK,'weapon',8)
