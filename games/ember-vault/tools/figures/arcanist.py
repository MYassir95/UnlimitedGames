"""Arcanist: layered, travel-worn violet robes with tarnished borders, a pale stole, the CC0 hood, a bearded face and a staff that cradles a crystal."""
run('robe.py')
def bordered(name,base,trim,w=.022,**k):
    """Cloth whose edges carry a band of worn gold thread."""
    m=heavy(name,base,**k); s=ALL[-1]; e=s.edge(); band=s.math('MULTIPLY',s.ramp(e,.006,.008),s.ramp(e,w,w+.002,1,0)); u,v=s.uv('UV')
    key=s.math('MULTIPLY',s.ramp(s.math('ABSOLUTE',s.math('SUBTRACT',s.math('FRACT',s.math('DIVIDE',u,.013)),.5)),.16,.20),band); old=s.ecolor.inputs[0].links[0].from_socket; rub=s.ramp(s.noise(17,4,.6),.36,.56); c=s.mix(s.math('MULTIPLY',band,rub),old,[x*.5 for x in trim]); c=s.mix(s.math('MULTIPLY',key,rub),c,trim)
    s.put(s.ecolor.inputs[0],c); s.put(s.p.inputs['Base Color'],c); return m
ROBE=heavy('robe',(.034,.030,.048),low=.10,high=.70); OVER=bordered('over',(.046,.031,.084),(.21,.145,.070),low=.10,high=.80,cuffs=(.50,.78),soot=.35); HOOD=heavy('hood',(.048,.032,.090),low=-1,high=-.5,soot=.35); CAPE=heavy('cape',(.032,.024,.054),low=.10,high=.80); STOLE=bordered('stole',(.330,.290,.215),(.20,.120,.050),w=.016,low=.30,high=.75)
LEA=hide('leather',(.085,.045,.027)); GOLD=iron('gold',(.200,.125,.042),(.56,.40,.18),rivets=False,rust=.35); WOOD=hide('wood',(.066,.043,.030)); PAPER=cloth('paper',(.33,.26,.17),(.15,.10,.06)); GEM=flat('glow',(.62,.34,1.0),.3); BIND=heavy('bind',(.130,.112,.092),low=0,high=.3)
soft_boots(LEA,BIND,turns=0,cuff=False)
def bare(c): return abs(c.x)>.60
under('hands',bare,pictured('skin',HEADTEX+'T_Superhero_Male_Ligh.png',rough=.6,grade=lambda s,c:(.16,.085,.055),grime=.5),.0,.5,0)
under_hood(head(.50,.55,(.10,.07,.06),ratio=.5)); hair('Eyebrows_Regular',(.16,.15,.14),.35)
hair('Hair_Beard',(.20,.185,.17),.8)
def beardmat():
    s=Sh('beard'); n=s.noise(1,3,.6,vec=scaled(s,(190,190,7))); c=s.mix(s.ramp(n,.3,.7),(.075,.068,.062),(.30,.28,.255)); c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.05),.3,.9,1,0),.8),c,(.02,.017,.015)); return s.done(c,.7,0.0,n,.9,.003,bevel=.001)
rows=[]
for i in range(13):
    t=i/12; w=.052*(1-t)**.62+.012*g(t-.3,.25); d=.030*(1-t)**.55+.002; cy=-.088-.045*sm(0,.35,t)+.012*t; z=1.612-.235*t
    rows.append([((w*(1+.10*math.sin(q*6+t*9)))*math.cos(q)+.010*math.sin(t*5),cy+d*(1+.12*math.sin(q*7+t*7))*math.sin(q),z-.022*abs(math.cos(q))*0+.02*math.cos(q)**2*(1-t)) for q in [k/16*math.tau for k in range(16)]])
rows=[[Vector(p) for p in r] for r in rows]; top_=sum(rows[0],Vector())/len(rows[0]); rows.insert(0,[top_.lerp(p,.35)+Vector((0,.006,.014)) for p in rows[0]])
loft('beard',rows,beardmat(),lambda co:{'Head':1-.6*sm(1.56,1.42,co.z),'spine_03':.6*sm(1.56,1.42,co.z)},60)
robe(ROBE,hem=.05,torn=.12,folds=13,seed=.4)
bodice(ROBE)
# an open outer coat with a gold border
def coat(co): return leg_skin(co) if co.z<1.0 else waist_skin(co)
C=[(.10,.330,.296,.330),(.35,.292,.262,.292),(.60,.254,.226,.246),(.80,.226,.198,.210),(.98,.196,.166,.174),(1.06,.176,.150,.148)]
shell('coat',C,lambda t:.11+.22*max(0,rag(t*4.3,.8))+.05*abs(rag(t*9,.3)),1.06,OVER,coat,nz=18,nt=60,a0=.42,a1=math.tau-.42,extra=lambda t,v,z:(.004+.024*(1-v))*(math.sin(t*12+.7*math.sin(z*5))+.4*math.sin(t*21+z*3)),lip=0,check=False)
def vest(co): return chest_skin(co) if co.z>1.12 else waist_skin(co)
shell('vest',[(z,w+.014,f+.014,b+.014) for z,w,f,b in BUST],1.03,lambda t:1.50+.03*sm(.4,1.2,min(t,math.tau-t)),OVER,vest,nz=12,nt=44,a0=.34,a1=math.tau-.34,far=.2,clear=.016,lip=.006)
sleeves(OVER,ROBE,bell=.085,droop=.17,torn=.15,crease=.019)
for s,x in SIDE: arm('wrap_'+s,x,.52,.70,.038,LEA,'lowerarm_'+s,6,16,.006)
belt=[(.94,.212,.192,.190),(1.03,.186,.164,.160),(1.10,.176,.156,.146)]
shell('sash',belt,.985,1.085,LEA,waist_skin,nz=4,nt=36,check=False,lip=.006,extra=lambda t,v,z:.006*math.sin(v*9))
lathe('buckle',[(.036,0),(.036,.008),(.024,.012),(.018,.007),(.004,.007)],(0,-.180,1.035),(0,-1,0),GOLD,'spine_01',14)
# a cape in three torn tails, a double mantle and a pale stole laid over both
shreds('cape',CAPE,capew,[(0,.40,.20,0),(-.66,.38,.10,0),(.66,.38,.08,0),(-.30,.26,.34,1),(.34,.24,.30,1)],1.48,seed=2,half=(.200,.330),depth=(.150,.215,.14))
mantle(OVER,[(0,.120,1.545),(.2,.170,1.515),(.45,.222,1.462),(.72,.275,1.385),(1,.315,1.280)],lambda u,th:.10*max(-.2,rag(u*37,.7))+.05*(1-abs(((u*9)%1)-.5)*2),front=.80,lift=.060)
mantle(HOOD,[(0,.112,1.575),(.35,.165,1.545),(.7,.212,1.500),(1,.242,1.440)],lambda u,th:.11*max(-.1,rag(u*53,1.7)),front=.86,lift=.078,nr=7,nc=48); PARTS[-1].name='collar'
cc0_hood(HOOD,None)
FRONT=surface(['mantle','collar','sash','coat','vest','skirt','bodice'])
for x,b in ((-1,.40),(1,.30)): hang('stole',STOLE,x*.066,x*.105,.034,.050,1.545,b,FRONT,torn=.10,seed=2+x,lift=.014,out=.05,nu=5)
h_=min(v.co.y for o in PARTS if o.name.startswith(('mantle','collar')) for v in o.data.vertices if abs(v.co.x)<.03 and abs(v.co.z-1.37)<.05)
lathe('clasp',[(.034,-.006),(.034,.006),(.022,.013),(.004,.016)],(0,h_,1.375),(0,-1,.2),GOLD,'spine_03',12); lathe('clasp_gem',[(.015,.012),(.012,.021),(.001,.024)],(0,h_,1.375),(0,-1,.2),GEM,'spine_03',8)
# book and vials on the belt
def box(name,c,e,axes,mat,skin,bev=.0):
    c=Vector(c); A=[Vector(a).normalized() for a in axes]; V=[c+A[0]*sx*e[0]+A[1]*sy*e[1]+A[2]*sz*e[2] for sx in (-1,1) for sy in (-1,1) for sz in (-1,1)]; return plain(name,V,[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]],mat,skin)
hipl={'pelvis':.75,'thigh_l':.25}; hipr={'pelvis':.75,'thigh_r':.25}
bx=((.55,-.83,0),(.83,.55,0),(.0,.08,1)); box('book',(.215,-.115,.90),(.062,.022,.080),bx,LEA,lambda c:hipl); box('pages',(.216,-.116,.90),(.066,.016,.074),bx,PAPER,lambda c:hipl); box('clip',(.224,-.128,.90),(.012,.026,.084),bx,GOLD,lambda c:hipl)
for k,(px,py) in enumerate(((-.17,-.145),(-.215,-.105),(-.245,-.055))):
    lathe('vial',[(.004,-.052),(.016,-.045),(.018,-.01),(.009,.004),(.009,.022)],(px,py,.945),(0,0,1),GEM if k==1 else PAPER,lambda c:hipr,8); lathe('cork',[(.010,.020),(.010,.032),(.002,.034)],(px,py,.945),(0,0,1),WOOD,lambda c:hipr,8)
# ---- staff: a gnarled haft with claws around a burning crystal
haft('staff',-1.02,.66,.0155,WOOD,9,26,.0032)
for q in (-.62,-.12,.12,.50,.64): lathe('ferrule',[(.020,-.014),(.022,-.006),(.022,.006),(.020,.014)],at(q),DIR,GOLD,'weapon',10)
lathe('shoe',[(.004,-1.10),(.014,-1.06),(.019,-1.0),(.019,-.97)],at(0),DIR,GOLD,'weapon',8)
for k in range(4):
    q=k*math.tau/4+.3; rows=[]
    for t,r,w in ((.60,.014,.012),(.68,.048,.013),(.77,.082,.012),(.86,.082,.010),(.94,.056,.007),(1.00,.030,.0015)):
        cx,cf=r*math.cos(q+t*1.1),r*math.sin(q+t*1.1); rows.append([at(t,cx+w*math.cos(a),cf+w*math.sin(a)) for a in [j/6*math.tau for j in range(6)]])
    loft('claw',rows,WOOD if k%2 else GOLD,'weapon',50)
loft('crystal',[[at(t,r*math.cos(a+t),r*math.sin(a+t)) for a in [j/6*math.tau for j in range(6)]] for t,r in ((.70,.002),(.755,.036),(.85,.042),(.96,.002))],GEM,'weapon',10)
