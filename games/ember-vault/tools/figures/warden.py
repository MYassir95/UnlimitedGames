"""Warden: blackened, dented plate under a wolf pelt, a shredded red cloak and a notched longsword."""
run('bones.py')
STEEL=iron('steel',(.085,.084,.082),(.47,.45,.41),rust=.55,trim=(.105,.074,.042),trimw=.011); DARK=iron('dark',(.045,.043,.042),(.33,.31,.28),rust=.6,rivets=False)
PLAIN=iron('plain',(.068,.067,.066),(.42,.40,.37),rust=.7,trimw=.009,rivets=False)
MAIL=mail('mail',(.20,.195,.185)); LEA=hide('leather',(.070,.040,.022)); PAD=cloth('pad',(.052,.046,.042),(.03,.022,.015),weave=420,torn=.2); WRAP=heavy('wrap',(.120,.098,.070),low=0,high=.3)
CAPE=heavy('cape',(.165,.026,.018),low=.05,high=.60); TAB=heavy('tab',(.130,.022,.015),low=.38,high=.86); COAT=heavy('coat',(.060,.050,.041),low=.45,high=.85); FUR=fur('fur',(.085,.070,.056),(.250,.218,.180))
VOID=flat('void',(.002,.002,.002)); BRASS=iron('brass',(.13,.085,.036),(.42,.30,.14),rust=.2,rivets=False)
BLADE=dull_steel('blade',(.20,.20,.20),(.62,.61,.59))

under('sleeves',lambda c:.17<abs(c.x)<.68 and c.z>1.2,MAIL,.010,.34)
under('legs',lambda c:c.z<1.0 and c.z>.10 and abs(c.x)<.4,PAD,.008,.40)
under('gloves',lambda c:abs(c.x)>.665,LEA,.004,.42,2)
under('neck',lambda c:1.47<c.z<1.62 and abs(c.x)<.14,MAIL,.012,.4)

run('armour.py'); cuirass(STEEL); faulds(STEEL,PLAIN); belts(LEA); mail_skirt(MAIL); arm_guards(STEEL,PLAIN); leg_guards(STEEL,PLAIN,LEA); poleyns(STEEL,PLAIN); tassets(STEEL); sabatons(STEEL,PLAIN,LEA)
spaulders(STEEL,PLAIN,sides=[('r',-1)],size=.98); spaulders(STEEL,PLAIN,sides=[('l',1)],size=1.06,lames=4)
# ---- helm: skull, brow, fixed visor over a dark slit
shell('hvoid',[(z,w-.012,f-.014,b-.012) for z,w,f,b in HELM],1.56,1.80,VOID,'Head',nz=5,nt=16,check=False,lip=0)
hel('skull',lambda t:1.545+.158*sm(2.0,1.15,abs(t))+.012*g(t,.35)-.016,1.834,STEEL,nz=15,nt=44,extra=lambda t,v,z:.034*(g(t,.085)+g(abs(t)-math.pi,.085))*sm(1.60,1.775,z)*(1-.6*sm(1.800,1.834,z))+.012*sm(1.715,1.685,z)*sm(1.3,.7,abs(t)))
hel('visor',lambda t:1.522-.030*g(t,.5),lambda t:1.664+.010*g(abs(t)-.62,.35)-.004*g(t,.12),STEEL,nz=9,nt=30,a0=-1.72,a1=1.72,extra=lambda t,v,z:.007+.026*g(t,.13)*sm(1.50,1.62,z))
for x in (-1,1): lathe('pivot',[(.017,0),(.016,.006),(.009,.010),(.003,.012)],(x*.107,-.004,1.670),(x,0,0),BRASS,'Head',12)
# breaths: small dark slots on the visor
for sx in (-1,1):
    for r in range(3):
        for c in range(4):
            th=sx*(.30+.15*c); z=1.556+.025*r; q=keyed(HELM,z); d=np.array([math.sin(th),-math.cos(th)]); rr=1/((abs(d[0])/q[0])**2+(abs(d[1])/q[1])**2)**.5+.0085+.026*g(th,.13)*sm(1.50,1.62,z); tx=np.array([math.cos(th),math.sin(th)])
            V=[(*(d*rr+tx*a*.0032),z+b*.0085) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]; plain('breath',V,[[0,1,2,3]],VOID,'Head')
# gorget and cloth cowl
shell('gorget',[(1.45,.150,.128,.140),(1.50,.118,.104,.112),(1.56,.100,.112,.098)],1.462,1.562,PLAIN,lambda co:{'spine_03':1-sm(1.49,1.56,co.z)*.6,'neck_01':sm(1.49,1.56,co.z)*.6},nz=6,nt=30,far=.13)
# ---- cape and tabard, on their own bones so the game can sway them
shreds('cape',CAPE,capew,[(0,.55,.30,0),(-.72,.36,.46,0),(.72,.38,.24,0),(-.38,.34,.15,1),(.36,.32,.36,1),(.02,.20,.55,2)],1.52,seed=3)
# a wolf pelt over cape and plate, thrown further across the shield shoulder
def pelt_skin(co):
    k=sm(.17,.27,abs(co.x))*.75; return {'spine_03':1-k,'pauldron_'+('l' if co.x>0 else 'r'):k}
def reach(th): left=max(0,math.sin(th)); back=max(0,-math.cos(th)); front=max(0,math.cos(th)); return .185+.115*left**2+.020*back+.004*front+.018*math.sin(th*5+1)
P=drape('mantle',surface(['cuirass','cop','lame1','lame2','gorget','cape0','cape1','cape2','cape3','cape4','cape5']),.100,reach,FUR,pelt_skin,centre=(0,.025))
pelt('pelt',P,FUR,pelt_skin,seed=5,length=.075,width=.019,per=2,start=2)
rags('coat',COAT,[(.40,.300,.235,.262),(.70,.250,.205,.220),(.95,.206,.170,.182),(1.03,.184,.150,.158)],.50,1.02,leg_skin,.20,2.2,nt=52,nz=9)
nu,nv=15,14; hem=[.40+.06*abs(rag(j*.8,.9))+(.06 if j in(4,10) else 0) for j in range(nu)]
P=[[( (.082+.018*v)*(j/(nu-1)*2-1), -.185-.035*sm(0,.3,v)-.02*v+.012*math.sin(j*1.1+v*2)*v, lerp(1.045,hem[j],v)) for j in range(nu)] for v in [i/(nv-1) for i in range(nv)]]
plate('tabard',P[::-1],TAB,lambda co:(lambda t:{'pelvis':1-min(1,t*2),'tab_1':min(1,t*2)-max(0,t*2-1),'tab_2':max(0,t*2-1)})(max(0,min(1,(1.0-co.z)/.50))),(0,.1,.75),False,0)
lathe('buckle',[(.030,0),(.030,.008),(.020,.012),(.006,.014)],(0,-.160,1.068),(0,-1,0),BRASS,'spine_01',10)
pouch((-.150,-.115,.985),(.042,.044,.028),LEA,'pelvis',(-.75,-1,0)); pouch((-.205,-.020,.985),(.034,.040,.026),LEA,'pelvis',(-1,-.2,0)); pouch((.120,-.140,.990),(.030,.036,.022),LEA,'pelvis',(.5,-1,0))
# empty scabbard on the left hip
def scab(co): return {'pelvis':.8,'thigh_l':.2}
a=Vector((.225,-.03,.985)); b=Vector((.275,.52,.42)); ax=(b-a).normalized(); sx=ax.cross(Vector((1,0,0))).normalized(); th=ax.cross(sx)
P=[[tuple(a+(b-a)*t+sx*.030*(1-.25*t)*math.cos(q)+th*.013*math.sin(q)) for q in [k/12*math.tau for k in range(12)]] for t in [0,.06,.3,.6,.9,1]]
plate('scabbard',P,LEA,scab,tuple((a+b)/2),True,.006)
for t0,t1 in ((0,.08),(.90,1.02)): plate('chape',[[tuple(a+(b-a)*t+sx*(.034-.007*t)*math.cos(q)+th*.017*math.sin(q)) for q in [k/12*math.tau for k in range(12)]] for t in (t0,(t0+t1)/2,t1)],BRASS,scab,tuple(a+(b-a)*(t0+t1)/2),True,.006)
# ---- sword
nick=random.Random(8); NICKS=[[nick.random() for _ in range(2)] for _ in range(26)]
def worn_edge(rows): return [(a,w*(1-(.16*max(0,NICKS[i][0]-.62)/.38 if 2<i<len(rows)-4 else 0)),d,(.0022*(NICKS[i][1]-.5) if 2<i<len(rows)-4 else 0)) for i,(a,w,d) in enumerate(rows)]
blade('sword',worn_edge(longsword(.085,1.00,.034,.026,.0072,n=24)),BLADE)
crossguard('guard',[(-.120,.105,.011,.008),(-.105,.098,.010,.008),(-.06,.083,.008,.009),(-.02,.076,.011,.013),(0,.075,.013,.014),(.02,.076,.011,.013),(.06,.083,.008,.009),(.105,.098,.010,.008),(.120,.105,.011,.008)],DARK)
haft('grip',-.085,.07,.0135,LEA,9,14)
lathe('pommel',[(.010,-.082),(.016,-.088),(.026,-.098),(.029,-.110),(.025,-.123),(.012,-.132)],tuple(GRIP),DIR,BRASS,'weapon',12)

# A short heater strapped to the left forearm. The bow socket's -X is the
# boss normal, Y points up the shield and Z runs across it in the game.
RIM=iron('rim',(.245,.144,.06),(.7,.47,.184),rust=.54,rivets=False)
FIELD=iron('blued',(.048,.061,.071),(.34,.376,.39),rust=.59,rivets=False)
def heater(u,v,depth=0):
    width=keyed([(0,.006),(.12,.111),(.31,.211),(.54,.28),(.82,.308),(1,.29)],v)[0]
    x=width*u
    h=lerp(-.438,.294+.064*g(u,.35)-.032*abs(u)**8,v)
    return BOW+Vector((.183-.69*x*x-.14*h*h+depth,-h,x))
back=tuple(BOW-Vector((1,0,0)))
grid('heater',lambda u,v:heater(2*u-1,v),19,15,FIELD,'bow',back,.028)
grid('wood',lambda u,v:heater(2*u-1,v,-.025),13,10,LEA,'bow',tuple(BOW+Vector((1,0,0))),.004)
for x in (-1,1):
    grid('binding',lambda u,v:heater(x*(1-u*min(.65,.095/(.15+v))),v,.011),3,18,RIM,'bow',back,.016)
    for k in range(6):
        p=heater(x*.94,.29+k*.128,.023)
        lathe('rivet',[(.012,0),(.01,.009),(.004,.012)],p,(1,0,x*.28),PLAIN,'bow',6)
    # Raised chevrons around the boss reflect the light even from behind.
    for h in (.25,.69):
        grid('chevron',lambda u,v:heater(x*(.02+.858*u),h+.055*v+.132*(1-u),.014),
             10,3,RIM,'bow',back,.014)
    lathe('stay',[(.021,-.021),(.018,.125),(.033,.168)],BOW+Vector((0,.02,x*.06)),(1,0,0),DARK,'bow',8)
grid('crown',lambda u,v:heater(2*u-1,.946+.054*v,.012),19,3,RIM,'bow',back,.018)
grid('spine',lambda u,v:heater((u-.5)*.198,v,.033),3,16,DARK,'bow',back,.02)
lathe('boss',[(.116,.165),(.118,.192),(.112,.209),(.092,.216),(.081,.242),(.051,.264),(.019,.272)],BOW,(1,0,0),STEEL,'bow',14)
lathe('umbilicus',[(.046,.257),(.047,.271),(.023,.288)],BOW,(1,0,0),RIM,'bow',10)
lathe('arm pad',[(.048,-.095),(.07,-.066),(.072,.066),(.048,.095)],BOW,(0,0,1),LEA,'bow',10)
for x in (-1,1):
    lathe('strap',[(.074,-.016),(.076,0),(.074,.016)],BOW+Vector((0,0,.057*x)),(0,0,1),DARK,'bow',10)
