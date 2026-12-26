"""Cultist: a ragged rust-red hooded robe with burning eyes in the dark of the hood, bone charms and a sickle."""
run('robe.py')
ROBE=cloth('robe',(.135,.034,.018),(.040,.026,.018)); OUTER=cloth('outer',(.120,.024,.014),(.035,.022,.016)); ROPE=leather('rope',(.17,.11,.055)); BLACK=cloth('black',(.020,.016,.015),(.02,.014,.01)); VOID=flat('void',(.002,.0015,.0015)); EYES=flat('glow',(1.0,.42,.10),.4)
BONE=leather('bone',(.40,.33,.22)); RUST=blade_steel('rusty',.8); WOOD=leather('wood',(.07,.040,.022))
SKINNED=leather('skin',(.13,.095,.075))
under('hands',lambda c:abs(c.x)>.55,SKINNED,.0,.35,0); under('feet',lambda c:c.z<.44,BLACK,.007,.3,2)
robe(ROBE,hem=.10,wide=1.05,torn=.20,folds=11,seed=1.3,nt=52); bodice(ROBE,32); sleeves(ROBE,BLACK,bell=.075,droop=.10,torn=.16,nt=18)
front_cloth('apron',OUTER,(.10,.13),.30,.16,y=-.200,nu=11)
shell('voidhead',[(1.52,.075,.080,.085),(1.60,.085,.085,.10),(1.70,.088,.092,.11),(1.80,.06,.06,.08),(1.83,.002,.002,.002)],1.52,1.83,VOID,'Head',nz=7,nt=14,check=False,lip=0)
def peak(p): t=sm(1.72,1.90,p.z); return Vector((p.x*(1+.10*sm(1.5,1.7,p.z)),p.y-.025*sm(1.60,1.78,p.z)*sm(.05,-.12,p.y)+.05*t,p.z+.05*t))
cc0_hood(OUTER,.55,move=peak)
for x in (-1,1):
    e=lathe('eye',[(.0135,0),(.0125,.006),(.002,.009)],(x*.032,-.088,1.688),(x*.12,-1,-.05),EYES,'Head',8)
    for v in e.data.vertices: v.co.z=1.688+(v.co.z-1.688)*.42+(abs(v.co.x)-.032)*.45
# torn mantle
mantle(OUTER,[(0,.125,1.55),(.3,.180,1.515),(.65,.240,1.44),(1,.275,1.33)],lambda u,th:.17*max(0,rag(u*57,.7)),nr=9,nc=44)
for k in range(2):
    shell('rope',[(.9,.215,.196,.192),(1.03,.188,.166,.162),(1.1,.180,.160,.15)],lambda t,k=k:1.015+.024*k-.02*math.cos(t),lambda t,k=k:1.036+.024*k-.02*math.cos(t),ROPE,waist_skin,nz=3,nt=26,check=False,lip=.008)
# finger-bone and jaw charms round the neck
for k in range(9):
    th=(k-4)*.24; r=.235; c=(r*1.05*math.sin(th),.02-r*.80*math.cos(th),1.40-.05*math.cos(th*1.7)); lathe('charm',[(.004,0),(.009,-.012),(.0055,-.035),(.009,-.058),(.003,-.066)],c,(.1*math.sin(k*3),.0,1),BONE,'spine_03',6)
# ---- sickle: a hooked blade on a bone-wrapped haft
haft('haft',-.16,.40,.0145,WOOD,7,8); haft('wrap',-.07,.07,.0175,ROPE,7,5)
rows=[]
for i in range(13):
    t=i/12; q=lerp(.05,2.75,t); R0=.205; w=.034*(1-t)**.6*(1-.35*t)+.0006; c=(.46+R0*math.sin(q)*.95-.02,-R0+R0*math.cos(q)+.02)
    d=(math.sin(q),math.cos(q)); rows.append([at(c[0]+d[0]*w*e,c[1]+d[1]*w*e,.0050*f*(1-.7*t)) for e,f in ((1,0),(.2,1),(-1.0,.25),(-1.0,-.25),(.2,-1))])
loft('hook',rows,RUST,'weapon',25)
lathe('collar',[(.018,.36),(.024,.38),(.024,.42),(.016,.44)],at(0),DIR,RUST,'weapon',8)
