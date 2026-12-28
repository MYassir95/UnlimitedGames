"""A scavenger in verdigris wool, wearing a wide felt hat and a belt of wares."""
run('robe.py')
WOOL=heavy('verdigris',(.021,.14,.116),low=.16,high=.84,soot=.18)
FELT=heavy('felt',(.103,.058,.031),low=.06,high=.68,soot=.3)
LINEN=heavy('linen',(.42,.325,.203),low=.26,high=.92)
OCHRE=heavy('ochre',(.32,.149,.029),low=.16,high=.73)
LEA=hide('leather',(.12,.059,.028))
GOLD=iron('gold',(.322,.184,.058),(.78,.534,.207),rust=.38,rivets=False)
GLASS=dull_steel('glass',(.028,.22,.187),(.208,.591,.466),rust=.22)
AMBER=dull_steel('amber',(.44,.108,.023),(.95,.481,.081),rust=.26)
under_hood(head(.72,.65,(.24,.105,.055),ratio=.47),top=1.773)
hair('Eyebrows_Regular',(.134,.104,.074),.46)
hair('Hair_Beard',(.29,.246,.21),.72)
under('gloves',lambda c:abs(c.x)>.637,LEA,.003,.43,1)
soft_boots(LEA,LINEN,top=.37,turns=2)
robe(FELT,hem=.27,wide=.88,torn=.042,nt=36,folds=10)
bodice(WOOL,30)
sleeves(WOOL,LINEN,bell=.027,droop=.025,x1=.68,nt=18,crease=.008)
for s,x in SIDE:
    arm('cuff',x,.598,.68,.071,LINEN,'lowerarm_'+s,6,16,.014,flare=lambda t,a:.005*math.sin(13*t+a))
    arm('lace',x,.61,.63,.084,LEA,'lowerarm_'+s,3,14,.01)
rags('coat',WOOL,[(.29,.279,.259,.267),(.72,.255,.214,.219),(.99,.215,.178,.166)],
     .34,1.03,leg_skin,.058,3,a0=.37,a1=math.tau-.37,nt=36,nz=12)
wrapped('sash',[(.9,.226,.194,.204),(1.095,.189,.16,.17)],.934,1.075,4,LEA,core_skin,w=.033,n=68)
mantle(OCHRE,[(0,.095,1.57),(.46,.205,1.546),(.72,.292,1.508),(1,.325,1.409)],
       lambda u,t:.04*math.sin(5*u)+.05*math.cos(t)**4,nr=10,nc=42)
wrapped('scarf',[(1.395,.185,.193,.18),(1.53,.129,.143,.165),(1.61,.092,.084,.093)],
        1.445,1.568,3.8,LINEN,core_skin,w=.033,n=76,tilt=.023)
strap('sling',lambda t:keyed([(0,-.153,-.046,1.532),(.31,-.118,-.212,1.406),
      (.59,.005,-.186,1.253),(1,.196,-.072,.938)],t),.024,LEA,core_skin,n=19,buckle=GOLD)
for x in (-1,1):
    pouch((.18*x,-.094,1.012),(.073,.086,.055),LEA,'pelvis',(x*.7,-1,0))
    chain([(.177*x,-.112,1.063),(.121*x,-.193,.944),(.011*x,-.194,.965)],GOLD,'pelvis',.031,.004,.013)
# Two stock bottles, a roll of parchment and a row of old brass seals.
def flask(p,d,m,skin,k):
    for name,mat,prof in [('bottle',m,[(.029,-.153),(.053,-.143),(.056,-.069),(.024,-.036),(.017,.041)]),
                          ('ring',GOLD,[(.022,.032),(.027,.04),(.024,.052)]),
                          ('stopper',LEA,[(.018,.046),(.02,.076)])]:
        lathe(name,[(k*r,k*h) for r,h in prof],p,d,mat,skin,10)
for x,m in [(-.059,GLASS),(.044,AMBER)]: flask((x,-.221,.978),(x,.23,1),m,'pelvis',.77)
for i in range(4):
    lathe('seal',[(.025,0),(.026,.009),(.017,.013),(.01,.008)],
          (.109+i*.031,-.162+i*.019,1.391+i*.008),(.48,-1,.21),GOLD,'spine_03',10)
lathe('scroll',[(.023,-.113),(.026,.135)],(-.218,-.122,1.01),(-.49,-.18,1),LINEN,'pelvis',9)
flask(GRIP,DIR,AMBER,'weapon',1.05)

# The back brim rolls up away from the stall's hanging sail.
def brim(a,r):
    return (.303*r*math.sin(a),.018-.249*r*math.cos(a),
            1.785+r*r*(.024*math.cos(3*a+.5)+.037*g(a-1.6,.38)+.042*g(a-math.pi,.83)))
for r0,r1,mat in [(.29,.974,FELT),(.966,1,GOLD)]:
    plate('brim',[[brim(i*math.tau/42,lerp(r0,r1,v)) for i in range(42)]
                  for v in (0,.5,1)],mat,'Head',(0,0,1.49),True,.014)
hat=[(1.742,.135,.138,.152),(1.79,.15,.15,.162),(1.898,.125,.129,.147),(1.931,.111,.117,.127),(1.946,.069,.076,.085),(1.952,.004,.005,.006)]
shell('crown',hat,1.764,1.952,FELT,'Head',nz=12,nt=26,check=False,lip=0,
      extra=lambda t,v,z:.012*math.sin(3*t+v*1.1)*v)
lathe('felt top',[(.091,-.019),(.082,-.004),(.048,.003),(.014,.006)],(0,.005,1.947),(0,0,1),FELT,'Head',21)
wrapped('band',hat,1.794,1.852,2.4,WOOL,'Head',w=.021,n=54,tilt=.008)
lathe('brooch',[(.038,0),(.041,.012),(.02,.02)],(.102,-.106,1.829),(.72,-1,.15),GOLD,'Head',10)
