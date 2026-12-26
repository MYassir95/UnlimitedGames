"""Ranger: the CC0 Quaternius outfit aged and darkened, with our cloak, quiver, longbow and a face under the hood."""
R='T_Ranger_'
OUT_=pictured('ranger',OUTFIT+R+'BaseColor.png',OUTFIT+R+'Normal.png',orm=OUTFIT+R+'ORM.png',grade=tone(.50,.62,(.055,.05,.03),.12),grime=.55)
for piece,ratio in (('Body',None),('Arms',.8),('Arms_Bracer',.55),('Body_Belts',None),('Feet_Boots',.42),('Feet_KneePads',.6),('Legs',.6),('Acc_Pauldron',.8),('Head_Hood',None)):
    imported(OUTFIT+f'Male_Ranger_{piece}.gltf',OUT_,ratio)
head(ratio=.45); hair('Eyebrows_Regular',ratio=.35); hair('Hair_Beard',(.07,.045,.03),.5)
CLOAK=cloth('cloak',(.040,.062,.028),(.040,.032,.020)); LEA=leather('leather',(.085,.045,.024)); WOOD=leather('wood',(.12,.062,.028)); GUT=flat('gut',(.42,.38,.30),.7); FEATHER=cloth('feather',(.36,.33,.27),(.2,.17,.12),weave=1400,torn=.01); SHAFT=flat('shaft',(.20,.13,.07),.75); IRON=steel('iron',(.12,.125,.13),(.45,.45,.44),rivets=False); BRASS=flat('brass',(.26,.17,.07),.45,.95)
# ---- cloak from under the hood
nu,nv=52,22; hem=[.20+.06*abs(rag(j*.41,.8))+.12*max(0,rag(j*1.7,2.7)-.35) for j in range(nu)]; P=[]
for i in range(nv):
    v=i/(nv-1); row=[]
    for j in range(nu):
        u=j/(nu-1)*2-1; z=lerp(1.525-.05*abs(u)**2,hem[j],v**1.05); halfw=lerp(.205,.320,v**.8); ang=u*lerp(1.55,1.18,v); fold=(.006+.032*v)*(math.sin(u*14+.8*math.sin(v*3)+1)+.45*math.sin(u*25+2+v*2)); depth=lerp(.145,.205,sm(0,.2,v))+.13*v*v
        row.append((halfw*math.sin(ang)*1.05+fold*.35*math.sin(ang),.035+depth*math.cos(ang)*.92+fold*math.cos(ang),z))
    P.append(row)
plate('cloak',P[::-1],CLOAK,capew,(0,-.3,.8),False,0)
# ---- quiver across the back, over the cloak
a=Vector((.13,.235,.98)); b=Vector((-.15,.235,1.52)); ax=(b-a).normalized(); sx=ax.cross(Vector((0,1,0))).normalized(); th=ax.cross(sx); qs='spine_03'
ring=lambda t,r,n=14:[tuple(a+(b-a)*t+sx*r*math.cos(q)+th*r*.82*math.sin(q)) for q in [k/n*math.tau for k in range(n)]]
plate('quiver',[ring(t,r) for t,r in ((0,.004),(.002,.045),(.05,.050),(.4,.056),(.8,.062),(1,.064))],LEA,qs,tuple((a+b)/2),True,.006)
for t in (.04,.52,.95): plate('band',[ring(t-.03,.0585+.008*t),ring(t+.03,.0585+.009*t)],WOOD,qs,tuple(a+(b-a)*t),True,.004)
random.seed(9)
def flights(P0,D,L,r,skin,spin0,k=1.0,tipped=False,w=.017):
    D=Vector(D).normalized(); s1=D.cross(Vector((.3,.8,.5))).normalized(); s2=D.cross(s1); lathe('arrow',[(r,0),(r,L)],tuple(P0),D,SHAFT,skin,5)
    for f in range(3):
        q=spin0+f*math.tau/3; o=s1*math.cos(q)+s2*math.sin(q); e=Vector(P0)+D*L; V=[e-D*.115*k,e-D*.10*k+o*w,e-D*.02*k+o*w*1.15,e-D*.008*k]
        plain('fletch',V,[[0,1,2,3]],FEATHER,skin)
for k in range(7):
    q=k*2.4; o=sx*.034*math.cos(q)*(k%3!=0)+th*.028*math.sin(q)*(k%3!=0); flights(b+o-ax*.06,ax+sx*random.uniform(-.06,.06)+th*random.uniform(-.05,.05),random.uniform(.17,.25),.0042,qs,k,1.0,w=.020)
# ---- longbow in the left hand: limbs along the hand's bar axis, string towards the archer
def bat(s,off,side=0): return BOW+Vector((-off,-s,0))+Vector((0,0,side))
rows=[]; LIMB=[(-.70,-.012,.006,.005),(-.665,.030,.009,.007),(-.60,.078,.013,.009),(-.48,.085,.017,.011),(-.32,.045,.020,.013),(-.16,.002,.021,.015),(-.07,-.018,.018,.018),(0,-.022,.016,.019),(.07,-.018,.018,.018),(.16,.002,.021,.015),(.32,.045,.020,.013),(.48,.085,.017,.011),(.60,.078,.013,.009),(.665,.030,.009,.007),(.70,-.012,.006,.005)]
LS=[(q[0],*keyed(LIMB,q[0])) for q in [(lerp(-.70,.70,i/38),) for i in range(39)]]
for s,off,w,d in LS: rows.append([tuple(bat(s,off+d*math.sin(q),w*math.cos(q))) for q in [k/8*math.tau for k in range(8)]])
loft('bow',rows,WOOD,'bow',50)
loft('bowgrip',[[tuple(bat(s,-.020+.024*math.sin(q),.021*math.cos(q))) for q in [k/10*math.tau for k in range(10)]] for s in (-.075,-.03,.03,.075)],LEA,'bow',50)
for s in (-.14,.14,-.36,.36): 
    o_=keyed(LIMB,s); loft('bind',[[tuple(bat(s+d,o_[0]+(o_[2]+.003)*math.sin(q),(o_[1]+.003)*math.cos(q))) for q in [k/8*math.tau for k in range(8)]] for d in (-.012,.012)],BRASS,'bow',50)
def string(co): d=abs(co.y-BOW.y)/.655; return {'bow':d,'nock':1-d} if d<.999 else {'bow':1}
ends=[bat(-.655,.040),BOW+Vector((-.17,.02,0)),BOW+Vector((-.17,0,0)),BOW+Vector((-.17,-.02,0)),bat(.655,.040)]
loft('string',[[tuple(p+Vector((.0022*math.cos(q),0,.0022*math.sin(q)))) for q in (0,2.1,4.2)] for p in ends],GUT,string,50)
# ---- the nocked arrow follows the right hand
s0=GRIP+Vector((.015,0,0)); lathe('shaft',[(.0042,0),(.0042,.74)],tuple(s0),(-1,0,0),SHAFT,'weapon',5); flights(s0+Vector((-.12,0,0)),(1,0,0),.12,.0042,'weapon',.5,1.0,w=.018)
loft('point',[[tuple(s0+Vector((-x,h*math.cos(q),w*math.sin(q)))) for q in (0,1.571,3.142,4.712)] for x,h,w in ((.735,.005,.004),(.755,.015,.003),(.815,.0006,.0004))],IRON,'weapon',20)
