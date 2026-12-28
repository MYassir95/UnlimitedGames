"""Dead bowman. A faded blue hood, bare ribs and a fan of pale flights on the draw side."""
run('bones.py'); run('archery.py')
BONE=bone_mat(base=(.37,.32,.235),old=.56)
LINEN=heavy('linen',(.47,.401,.27),low=.16,high=.9)
WOOL=heavy('woad',(.038,.148,.228),low=.22,high=.94,soot=.24)
LEA=hide('harness',(.078,.045,.024))
YEW=hide('yew',(.485,.29,.12))
IRON=dull_steel('iron',(.15,.14,.12),(.45,.43,.39),rust=.6)
skeleton(BONE,1.3,flesh_mat(),feet=False)
skull(value=.8,ratio=.43,high=1.79,back=.046); eyes((1,.37,.09))
cc0_hood(WOOL,.54,grow=1.05)
soft_boots(LEA,LINEN,top=.315,turns=3,cuff=False)
rags('coat',WOOL,[(.36,.222,.18,.20),(.76,.19,.15,.17),(1.04,.156,.118,.124)],
     .49,1.02,leg_skin,.28,2.1,nt=36,nz=7,a0=.44,a1=math.tau-.44)
front_cloth('tails',LINEN,(.074,.042),.58,.11,y=-.15,nu=7)
wrapped('belt',[(.9,.197,.16,.17),(1.055,.16,.128,.137)],.94,1.025,2.35,LEA,core_skin,w=.026,tilt=.02)
pouch((-.148,-.10,.942),(.05,.06,.035),LEA,'pelvis',(-.75,-1,0))
# Fitted bow bracer and an old shoulder wrap, leaving the string path clear.
arm('bracer',1,.495,.676,.04,LEA,'lowerarm_l',7,16,.003,flare=lambda t,a:.008*(1-t))
for x0 in (.51,.625):
    arm('binding',1,x0,x0+.026,.046,LINEN,'lowerarm_l',3,14,.014)
arm('strip',-1,.52,.68,.032,LINEN,'lowerarm_r',9,14,-.005,flare=lambda t,a:.006*math.cos(25*t+a))
shreds('cape',WOOL,capew,[(-.74,.23,.61,0),(.46,.29,.45,0),(.81,.21,.69,1)],
       1.50,seed=8,half=(.175,.235),depth=(.105,.157,.105),nu=7,nv=10,fold=.55)
drape('cowl',surface(['ribs','girdle','humerus','cape0','cape1','cape2']),.072,
      lambda t:.18+.056*math.cos(t-1.6)+.035*rag(t*3,1),WOOL,shoulder_skin,floor=1.32)
strap('sling',lambda t:(-.16+.32*t,-.036-.118*math.sin(2.94*t),1.5-.485*t),.024,LEA,core_skin,buckle=IRON)
strap('back',lambda t:(-.17+.30*t,.048+.14*math.sin(math.pi*t),1.48-.475*t),.025,LEA,core_skin)
archery(LEA,YEW,BONE,IRON,flat('shaft',(.31,.19,.086)),heavy('feathers',(.72,.64,.49)),flat('gut',(.55,.48,.39)),
        bottom=(.12,.19,.975),mouth=(-.252,.225,1.60),length=1.21,limb=1.44,
        shaft_skin=lambda co:{'hand_r':.5,'weapon':.5})
