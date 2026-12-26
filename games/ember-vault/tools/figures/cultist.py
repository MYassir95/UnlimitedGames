"""Cultist: a hunched, blood-red robe under a peaked hood with burning eyes, sackcloth rags, a load of kindling on the back and a sickle."""
run('robe.py')
ROBE=heavy('robe',(.078,.021,.015),low=.12,high=.78,cuffs=(.52,.80),soot=.55); OUTER=heavy('outer',(.098,.016,.013),low=.10,high=.60,soot=.55); SACK=heavy('sack',(.150,.118,.078),low=.05,high=.50); ROPE=hide('rope',(.17,.11,.055)); BLACK=heavy('black',(.034,.026,.022),low=0,high=.4); VOID=flat('void',(.002,.0015,.0015)); EYES=flat('glow',(1.0,.42,.10),.4)
BONE=hide('bone',(.40,.33,.22)); RUST=dull_steel('rusty',(.17,.15,.135),(.52,.48,.43),rust=.8); WOOD=hide('wood',(.085,.055,.034)); STICK=hide('stick',(.150,.118,.086)); CHAR=hide('char',(.030,.026,.024))
SKINNED=hide('skin',(.13,.095,.075))
under('hands',lambda c:abs(c.x)>.55,SKINNED,.0,.35,0); soft_boots(BLACK,SACK,top=.36,turns=0,cuff=False)
robe(ROBE,hem=.10,wide=1.05,torn=.20,folds=11,seed=1.3,nt=52); bodice(ROBE,32); sleeves(ROBE,BLACK,bell=.075,droop=.10,torn=.16,nt=18)
front_cloth('apron',SACK,(.075,.110),.30,.18,y=-.205,nu=9)
shell('voidhead',[(1.52,.075,.080,.085),(1.60,.085,.085,.10),(1.70,.088,.092,.11),(1.80,.06,.06,.08),(1.83,.002,.002,.002)],1.52,1.83,VOID,'Head',nz=7,nt=14,check=False,lip=0)
def peak(p): t=sm(1.72,1.90,p.z); return Vector((p.x*(1+.10*sm(1.5,1.7,p.z)),p.y-.030*sm(1.60,1.78,p.z)*sm(.05,-.12,p.y)+.11*t,p.z+.105*t))
cc0_hood(OUTER,.55,move=peak)
for x in (-1,1):
    e=lathe('eye',[(.0135,0),(.0125,.006),(.002,.009)],(x*.032,-.088,1.688),(x*.12,-1,-.05),EYES,'Head',8)
    for v in e.data.vertices: v.co.z=1.688+(v.co.z-1.688)*.42+(abs(v.co.x)-.032)*.45
# a short torn cape, a red mantle, and sackcloth thrown over it
shreds('cape',OUTER,capew,[(0,.55,.62,0),(-.62,.40,.50,0),(.62,.40,.72,0)],1.50,seed=8,half=(.200,.300),depth=(.150,.215,.12),nu=8,nv=11)
mantle(OUTER,[(0,.125,1.55),(.3,.180,1.515),(.65,.245,1.43),(1,.290,1.300)],lambda u,th:.20*max(0,rag(u*57,.7)),nr=8,nc=40)
drape('sackcloth',surface(['mantle','cape0']),.115,lambda th:.185+.075*max(0,rag(th*3.3,2.1))+.030*max(0,math.sin(th)),SACK,shoulder_skin,centre=(0,.03),nr=5,nt=36,lift=.016,floor=1.28)
# kindling roped across the back, its ends burnt
rnd=random.Random(4); A_=Vector((-.30,.285,1.235)); B_=Vector((.32,.285,1.445)); ax=(B_-A_).normalized(); up_=Vector((0,0,1)); up_=(up_-ax*up_.dot(ax)).normalized(); bk=ax.cross(up_)
for k in range(11):
    q=k*2.399; r=.062*(k/11)**.5; o=up_*r*math.cos(q)*1.15+bk*r*math.sin(q)*.8; e0,e1=rnd.uniform(-.06,.05),rnd.uniform(-.05,.10); d=(ax+up_*rnd.uniform(-.09,.09)+bk*rnd.uniform(-.05,.05)).normalized(); w=rnd.uniform(.011,.018); L=(B_-A_).length
    lathe('stick',[(w*.5,e0),(w*1.05,e0+.02),(w*.9,L*.5),(w,L+e1-.13)],tuple(A_+o),d,STICK,'spine_03',5); lathe('burnt',[(w*1.02,L+e1-.13),(w*.8,L+e1-.03),(w*.25,L+e1)],tuple(A_+o),d,CHAR,'spine_03',5)
for t in (.28,.66): c_=A_.lerp(B_,t); lathe('binding',[(.080,-.014),(.086,0),(.080,.014)],tuple(c_),ax,ROPE,'spine_03',10)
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
