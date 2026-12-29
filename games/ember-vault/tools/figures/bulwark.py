"""Front rank. A split breastplate, exposed spine, short hanger and a deeply bowed iron pavise."""
run('bones.py'); run('armour.py')
IRON=iron('iron',(.114,.129,.135),(.6,.615,.596),rust=.52,trim=(.30,.195,.089),trimw=.019)
DARK=iron('scale',(.046,.051,.056),(.44,.443,.418),rust=.63,rivets=False)
BRASS=iron('brass',(.31,.185,.067),(.69,.46,.217),rust=.49,rivets=False)
BUFF=hide('buff',(.078,.046,.023))
RUSSET=heavy('rust',(.20,.04,.021),low=.42,high=.9)
EDGE=dull_steel('edge',(.18,.18,.174),(.62,.605,.535),rust=.47)
BONE=bone_mat(base=(.67,.58,.397),old=.33)
skeleton(BONE,1.42,hands=False,feet=False,legs=False,arms=False)
under('gloves',lambda c:abs(c.x)>.655,BUFF,.006,.37,2)
under('mail',lambda c:.16<abs(c.x)<.69 and c.z>1.18,mail('mail',(.19,.168,.13)),.013,.27)
under('padding',lambda c:.29<c.z<1.01 and abs(c.x)<.4,BUFF,.009,.29)
# Leave both ends of the breastplate visible from behind, strapped across bare ribs.
shell('breast',[(z,1.19*w,1.13*f,b) for z,w,f,b in TORSO],1.085,1.515,IRON,chest,
      nz=12,nt=30,a0=-2.04,a1=2.04,extra=lambda t,v,z:.018*g(t,.16))
faulds(IRON,DARK); belts(BUFF); tassets(IRON)
rags('kilt',RUSSET,[(.42,.27,.25,.25),(.7,.235,.20,.21),(1.02,.198,.17,.174)],
     .49,1.01,leg_skin,.20,3.8,nz=7,nt=36)
arm_guards(IRON,DARK); cuff_plugs(BUFF); poleyns(IRON,DARK)
for s,x in SIDE:
    greave(s,x,IRON,DARK,BUFF)
    strap('stay',lambda t:(x*(.151-.07*math.sin(math.pi*t)),.09+.057*math.sin(math.pi*t),1.44-.31*t),
          .021,BUFF,core_skin,n=10,buckle=BRASS)
for s,x in SIDE: boot(BUFF,BUFF,s,x)
spaulders(IRON,DARK,size=1.38,lames=3,drop=.315,flat=.17,point=.24,ridge=.11)
# Flat-browed kettle helm with a pair of cheek plates.
hel('helm',lambda t:1.55+.158*sm(1.43,.67,abs(t)),1.834,DARK,nz=11,nt=32)
hel('face',1.528,1.666,IRON,nz=6,nt=22,a0=-1.42,a1=1.42,extra=lambda t,v,z:.012+.025*g(t,.17))
shell('dark',[(1.63,.085,.113,.095),(1.74,.092,.116,.10)],1.63,1.734,
      flat('void',(.005,.004,.003)),'Head',nz=3,nt=16,check=False)
shell('brim',[(1.674,.179,.214,.189),(1.708,.139,.166,.151),(1.751,.10,.118,.123)],
      lambda t:1.681+.031*math.cos(t),1.754,IRON,'Head',nz=5,nt=32,check=False,lip=.013)
eyes((1,.28,.05),x=.038,y=-.112,z=1.687,r=.009)
for s,x in SIDE:
    grid('cheek',lambda u,v:(x*(.119-.023*v),-.088+.145*u,1.695-.188*v+.032*u),
         5,6,DARK,'Head',(0,0,1.59))
haft('grip',-.125,.105,.017,BUFF,9,7)
blade('hanger',[(.085,.024,.009),(.14,.035,.01),(.40,.043,.008,-.018),(.51,.033,.005,-.036),(.59,.001,.001,-.07)],EDGE)
crossguard('guard',[(-.095,.135,.009,.007),(0,.08,.019,.018),(.094,.115,.008,.007)],BRASS)

# The left fist closes round the long axis of the boss. The flanges curl
# back around the arm, so from above the two sides point at the open back.
def shield(x,z,relief=0):
    return BOW+Vector((.148-.74*x*x+relief,-z,x-.072))
def face(u,v,r=0):
    w=abs(u)
    z=lerp(-.85+.114*w**5,.45+.077*w-.046*g(u,.195)-.088*w**12,v)
    return shield(u*(.405+.036*v-.054*(1-v)**6),z,r)
grid('pavise',lambda u,v:face(2*u-1,v),29,17,IRON,'bow',tuple(BOW-Vector((1,0,0))),.043)
grid('lining',lambda u,v:face(2*u-1,v,-.035),21,9,BUFF,'bow',tuple(BOW+Vector((1,0,0))),0)
for x in (-1,1):
    grid('rim',lambda u,v:face(x*(.912+.09*u),v,.016),3,14,BRASS,'bow',tuple(BOW-Vector((1,0,0))),.027)
    grid('rib',lambda u,v:face(x*(.54+.104*u),v,.011+.022*math.sin(math.pi*u)),5,12,DARK,'bow',tuple(BOW-Vector((1,0,0))),.017)
    for k in range(7):
        lathe('stud',[(.017,0),(.016,.01),(.006,.019)],face(x*.953,.06+.145*k,.016),(1,0,x*.6),DARK,'bow',6)
for z in (-.11,.11):
    lathe('support',[(.021,0),(.019,.112)],BOW+Vector((0,z,0)),(1,0,0),DARK,'bow',7)
for v0 in (.0,.936):
    grid('border',lambda u,v:face(2*u-1,v0+v*.064,.021),23,3,DARK,'bow',tuple(BOW-Vector((1,0,0))),.028)
grid('keel',lambda u,v:face((u-.5)*(.18+.21*g(v-.625,.12)),v,.029+.033*math.sin(math.pi*u)),
     7,15,BRASS,'bow',tuple(BOW-Vector((1,0,0))),.034)
lathe('handle',[(.019,-.13),(.019,.13)],BOW,(0,-1,0),BUFF,'bow',9)
lathe('boss',[(.146,-.015),(.145,.044),(.125,.054),(.108,.065),(.074,.116),(.032,.132)],
      shield(0,0),(1,0,0),DARK,'bow',12)
lathe('boss cap',[(.052,.116),(.053,.133),(.022,.16)],shield(0,0),(1,0,0),BRASS,'bow',8)
