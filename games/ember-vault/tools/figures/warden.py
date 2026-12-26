"""Warden: full plate, mail, a red cape and a longsword."""
STEEL=steel('steel',(.118,.124,.134),(.56,.56,.54),trim=(.27,.17,.07))
DARK=steel('dark',(.062,.066,.073),(.40,.40,.39),rust=.25)
PLAIN=steel('plain',(.135,.142,.152),(.60,.60,.58),rivets=False,rust=.4)
MAIL=mail('mail',(.27,.275,.285)); LEA=leather('leather',(.095,.052,.028)); PAD=cloth('pad',(.052,.046,.042),(.03,.022,.015),weave=420,torn=.2)
CAPE=cloth('cape',(.105,.020,.016),(.045,.032,.022)); TAB=cloth('tab',(.125,.024,.018),(.05,.036,.024))
VOID=flat('void',(.002,.002,.002)); BRASS=flat('brass',(.30,.19,.075),.42,.95); 
BLADE=blade_steel('blade')

under('sleeves',lambda c:.17<abs(c.x)<.68 and c.z>1.2,MAIL,.010,.34)
under('legs',lambda c:c.z<1.0 and c.z>.10 and abs(c.x)<.4,PAD,.008,.40)
under('gloves',lambda c:abs(c.x)>.665,LEA,.004,.42,2)
under('neck',lambda c:1.47<c.z<1.62 and abs(c.x)<.14,MAIL,.012,.4)

run('armour.py'); cuirass(STEEL); faulds(STEEL,PLAIN); belts(LEA); mail_skirt(MAIL); shoulders(STEEL,PLAIN); arm_guards(STEEL,PLAIN); leg_guards(STEEL,PLAIN); tassets(STEEL); sabatons(DARK)
# ---- helm: skull, brow, fixed visor over a dark slit
shell('hvoid',[(z,w-.012,f-.014,b-.012) for z,w,f,b in HELM],1.56,1.80,VOID,'Head',nz=5,nt=16,check=False,lip=0)
hel('skull',lambda t:1.545+.158*sm(2.0,1.15,abs(t))+.012*g(t,.35)-.016,1.834,STEEL,nz=15,nt=44,extra=lambda t,v,z:.020*(g(t,.10)+g(abs(t)-math.pi,.10))*sm(1.60,1.775,z)*(1-sm(1.800,1.834,z))+.012*sm(1.715,1.685,z)*sm(1.3,.7,abs(t)))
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
P=[]
COWL=[(0,.098,1.545),(.10,.120,1.572),(.22,.150,1.560),(.36,.182,1.528),(.52,.212,1.500),(.68,.236,1.468),(.84,.250,1.430),(1,.256,1.385)]
for i in range(19):
    t=i/18; row=[]
    for j in range(72):
        th=j/72*math.tau; front=g(math.atan2(math.sin(th),math.cos(th)),.75); r,z=keyed(COWL,t)
        ph=t*14+1.9*math.sin(2*th+.6)+1.1*math.sin(3*th+2.2)+.7*math.sin(5*th); roll=math.sin(ph)*sm(0,.12,t)*(1-.35*t)
        fold=math.sin(th*13+2*math.sin(t*4))*.006*sm(.45,1,t)+.004*rag(th,t)
        r+=.019*roll+fold*1.6; z+=.020*math.cos(ph*.98)*sm(0,.12,t)-front*(.030*t+.070*t**3)-.06*sm(.8,1,t)*max(0,rag(th*4.1,.4))+.012*(.5-.5*math.cos(th))
        row.append((r*1.10*math.sin(th),.018-r*(.86+.02*front)*math.cos(th),z))
    P.append(row)
plate('cowl',P,CAPE,'spine_03',(0,0,1.40),True,0)
# ---- cape and tabard, on their own bones so the game can sway them
nu,nv=60,24; hem=[.13+.05*abs(rag(j*.41,.3))+.10*max(0,rag(j*1.9,1.7)-.35)+(.05 if j%7==3 else 0) for j in range(nu)]
P=[]
for i in range(nv):
    v=i/(nv-1); row=[]
    for j in range(nu):
        u=j/(nu-1)*2-1; z=lerp(1.515-.035*abs(u)**2,hem[j],v**1.05); drop=sm(0,1,v)
        halfw=lerp(.200,.330,v**.8); ang=u*lerp(1.45,1.15,v); fold=(.008+.034*v)*(math.sin(u*15+.8*math.sin(v*3))+.45*math.sin(u*27+2+v*2)); depth=lerp(.150,.215,sm(0,.2,v))+.13*v*v
        row.append((halfw*math.sin(ang)*1.05+fold*.35*math.sin(ang),.035+depth*math.cos(ang)*(.92)+fold*math.cos(ang),z))
    P.append(row)
plate('cape',P[::-1],CAPE,capew,(0,-.3,.8),False,0)
nu,nv=15,14; hem=[.40+.06*abs(rag(j*.8,.9))+(.06 if j in(4,10) else 0) for j in range(nu)]
P=[[( (.082+.018*v)*(j/(nu-1)*2-1), -.185-.035*sm(0,.3,v)-.02*v+.012*math.sin(j*1.1+v*2)*v, lerp(1.045,hem[j],v)) for j in range(nu)] for v in [i/(nv-1) for i in range(nv)]]
plate('tabard',P[::-1],TAB,lambda co:(lambda t:{'pelvis':1-min(1,t*2),'tab_1':min(1,t*2)-max(0,t*2-1),'tab_2':max(0,t*2-1)})(max(0,min(1,(1.0-co.z)/.50))),(0,.1,.75),False,0)
lathe('buckle',[(.030,0),(.030,.008),(.020,.012),(.006,.014)],(0,-.160,1.068),(0,-1,0),BRASS,'spine_01',10)
lathe('clasp1',[(.021,0),(.020,.006),(.008,.011)],(-.105,-.128,1.468),(-.35,-1,.35),BRASS,'spine_03',10); lathe('clasp2',[(.021,0),(.020,.006),(.008,.011)],(.105,-.128,1.468),(.35,-1,.35),BRASS,'spine_03',10)
# empty scabbard on the left hip
def scab(co): return {'pelvis':.8,'thigh_l':.2}
a=Vector((.225,-.03,.985)); b=Vector((.275,.52,.42)); ax=(b-a).normalized(); sx=ax.cross(Vector((1,0,0))).normalized(); th=ax.cross(sx)
P=[[tuple(a+(b-a)*t+sx*.030*(1-.25*t)*math.cos(q)+th*.013*math.sin(q)) for q in [k/12*math.tau for k in range(12)]] for t in [0,.06,.3,.6,.9,1]]
plate('scabbard',P,LEA,scab,tuple((a+b)/2),True,.006)
for t0,t1 in ((0,.08),(.90,1.02)): plate('chape',[[tuple(a+(b-a)*t+sx*(.034-.007*t)*math.cos(q)+th*.017*math.sin(q)) for q in [k/12*math.tau for k in range(12)]] for t in (t0,(t0+t1)/2,t1)],BRASS,scab,tuple(a+(b-a)*(t0+t1)/2),True,.006)
# ---- sword
blade('sword',longsword(.085,1.00,.029,.020,.0062),BLADE)
crossguard('guard',[(-.120,.105,.011,.008),(-.105,.098,.010,.008),(-.06,.083,.008,.009),(-.02,.076,.011,.013),(0,.075,.013,.014),(.02,.076,.011,.013),(.06,.083,.008,.009),(.105,.098,.010,.008),(.120,.105,.011,.008)],DARK)
haft('grip',-.085,.07,.0135,LEA,9,14)
lathe('pommel',[(.010,-.082),(.016,-.088),(.026,-.098),(.029,-.110),(.025,-.123),(.012,-.132)],tuple(GRIP),DIR,BRASS,'weapon',12)
