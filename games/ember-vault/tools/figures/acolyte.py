"""Ritualist in smoke-blackened wine wool. A pierced brass sun behind a veiled face."""
run('robe.py')
WOOL=heavy('wine',(.142,.027,.039),low=.18,high=.68,soot=.3)
ASH=heavy('ash',(.04,.026,.031),low=.02,high=.50)
STOLE=heavy('stole',(.43,.285,.149),low=.35,high=.95,soot=.35)
CORD=hide('cord',(.132,.073,.031))
GILT=iron('gilt',(.34,.202,.072),(.76,.54,.27),rust=.45,trim=(.34,.23,.09),rivets=False)
IRON=iron('censer',(.092,.066,.044),(.46,.29,.145),rust=.76)
COAL=flat('glow',(1,.17,.025),.6)
under('hands',lambda c:abs(c.x)>.58,hide('skin',(.19,.132,.107)),.001,.36,1)
soft_boots(ASH,CORD,turns=0,cuff=False)
robe(ASH,hem=.08,wide=1.1,torn=.095,nt=42,folds=10)
bodice(WOOL,26)
sleeves(WOOL,ASH,bell=.125,droop=.17,x1=.69,torn=.068,nt=24,crease=.014)
for s,x in SIDE:
    arm('binding',x,.535,.69,.038,CORD,'lowerarm_'+s,6,14,.004)
    # Turned-back cuff, following the full bell including its torn edge.
    sleeve=next(o for o in PARTS if o.name=='sleeve_'+s)
    cuff=[]
    for i in (13,14,15):
        row=[]
        for j in range(24):
            p=sleeve.data.vertices[i*24+j].co
            row.append((p.x+.004*x,.07+(p.y-.07)*1.045,1.45+(p.z-1.45)*1.045))
        cuff.append(row)
    plate('cuff',cuff,STOLE,lambda co:{'lowerarm_'+s:1-.25*sm(.64,.76,abs(co.x)),'hand_'+s:.25*sm(.64,.76,abs(co.x))},(x*.6,.07,1.45),True,.006)
rags('chasuble',WOOL,[(.12,.36,.33,.365),(.6,.27,.25,.26),(1.05,.184,.16,.154)],
     .18,1.04,leg_skin,.25,.5,nt=38,nz=12,a0=.37,a1=math.tau-.37)
wrapped('cord',[(.92,.21,.18,.18),(1.1,.176,.153,.144)],.99,1.07,3,CORD,core_skin,w=.019)
mantle(ASH,[(0,.108,1.575),(.4,.193,1.51),(.77,.263,1.41),(1,.303,1.31)],
       lambda u,t:.13*max(0,rag(47*u,.4))+.09*math.cos(t)**4,nr=9,nc=42)
front=surface(['mantle','cord','bodice','skirt','chasuble'])
for x in (-1,1):
    hang('stole',STOLE,x*.067,x*.072,.035,.051,1.55,.24+.04*x,front,nu=5,seed=x+3,out=.054)
    shreds('veil'+str(x),ASH,capew,[(x*.37,.41,.32+.1*x,0)],1.49,2+x,half=(.175,.32),depth=(.164,.215,.145))
chain([(-.145,-.169,1.44),(0,-.243,1.31),(.145,-.169,1.44)],GILT,'spine_03',.036,.005,.024)
lathe('seal',[(.045,-.012),(.048,.004),(.03,.017),(.016,.01)],(0,-.244,1.31),(0,-1,.18),GILT,'spine_03',9)

# A narrow, blindfolded mitre anchors an openwork nimbus behind the head.
H=[(1.47,.118,.123,.119),(1.62,.092,.107,.116),(1.74,.095,.105,.118),
   (1.84,.082,.084,.093),(1.938,.032,.032,.043),(1.966,.002,.003,.003)]
shell('veil',H,lambda t:1.52-.084*g(t,.55),1.965,ASH,'Head',nz=16,nt=28,check=False,
      extra=lambda t,v,z:.008*math.cos(10*t+v*2)*(1-v))
shell('blindfold',H,lambda t:1.684-.065*g(t,.38),1.752,GILT,'Head',nz=5,nt=28,check=False,
      extra=lambda t,v,z:.014+.015*g(t,.12))
for side in (-1,1):
    grid('fillet',lambda u,v:(side*(.067-.065*v+(.5-u)*.027),-.083+.06*v-.012*math.sin(math.pi*v),
                              1.75+.207*v),3,9,GILT,'Head',(0,0,1.85),.005)
def sun(a,r): return Vector((r*math.sin(a),.146+.095*math.cos(a),1.74+r*math.cos(a)))
for r in (.153,.224):
    grid('halo',lambda u,v:sun(lerp(-2.39,2.39,u),r+.019*v),36,3,GILT,'Head',(0,.30,1.74),.017)
for k in range(-6,7):
    a=k*.38
    lathe('ray',[(.012,0),(.014,.064),(.025,.092),(.012,.115),(.001,.13+.045*(k%2==0))],
          sun(a,.148),(math.sin(a),0,math.cos(a)),GILT,'Head',5)
for x in (-1,1):
    lathe('hinge',[(.018,0),(.018,.096)],(x*.059,.072,1.7),(x,.45,0),GILT,'Head',7)

# Short staff with a caged ember. Only the coal is emissive in game.
haft('handle',-.48,.41,.017,CORD,9,16)
for t in (-.46,-.085,.1,.325): lathe('ring',[(.023,t-.014),(.027,t),(.022,t+.014)],at(0),DIR,GILT,'weapon',9)
lathe('cup',[(.02,.36),(.056,.427),(.105,.47),(.11,.493),(.079,.506)],at(0),DIR,IRON,'weapon',12)
lathe('coal',[(.056,.495),(.069,.55),(.028,.639)],at(0),DIR,COAL,'weapon',8)
for k in range(7):
    q=k*math.tau/7
    loft('basket',[[at(t,r*math.cos(q+v),r*math.sin(q+v)) for r,v in ((d,-.115),(d,.115),(d-.012,.1),(d-.012,-.1))]
                   for t,d in ((.485,.101),(.537,.11),(.604,.084),(.65,.046))],GILT,'weapon')
lathe('cap',[(.069,.622),(.082,.634),(.034,.664),(.01,.708),(.001,.745)],at(0),DIR,IRON,'weapon',10)
