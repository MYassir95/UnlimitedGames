"""Ranger: the CC0 Quaternius outfit aged and darkened, under a torn moss cloak and a fox pelt, with a quiver and longbow."""
run('robe.py')
R='T_Ranger_'
OUT_=pictured('ranger',OUTFIT+R+'BaseColor.png',OUTFIT+R+'Normal.png',orm=OUTFIT+R+'ORM.png',grade=tone(.56,.50,(.075,.055,.032),.30),grime=.65)
for piece,ratio in (('Body',None),('Arms',.8),('Body_Belts',None),('Legs',.6)): imported(OUTFIT+f'Male_Ranger_{piece}.gltf',OUT_,ratio)
under_hood(head(ratio=.45)); hair('Eyebrows_Regular',ratio=.35); hair('Hair_Beard',(.07,.045,.03),.5)
CLOAK=heavy('cloak',(.066,.078,.034),low=.05,high=.62); HOOD=heavy('hood',(.069,.080,.037),low=-1,high=-.5); COAT=heavy('coat',(.088,.064,.038),low=.35,high=.85); BIND=heavy('bind',(.150,.122,.084),low=0,high=.30); FOX=fur('fox',(.105,.052,.022),(.330,.205,.105)); LEA=hide('leather',(.095,.050,.026)); BOOT=hide('boot',(.052,.032,.020)); WOOD=hide('wood',(.13,.068,.032)); GUT=flat('gut',(.42,.38,.30),.7); FEATHER=cloth('feather',(.40,.37,.30),(.2,.17,.12),weave=1400,torn=.01); SHAFT=flat('shaft',(.20,.13,.07),.75); IRON=dull_steel('iron',(.16,.16,.16),(.50,.49,.47)); BRASS=iron('brass',(.13,.085,.036),(.42,.30,.14),rust=.3,rivets=False)
for piece,ratio in (('Arms_Bracer',.55),('Feet_KneePads',.6),('Acc_Pauldron',.8)): imported(OUTFIT+f'Male_Ranger_{piece}.gltf',LEA,ratio,True)
cc0_hood(HOOD,None); soft_boots(BOOT,BIND)
rags('coat',COAT,[(.40,.272,.226,.246),(.70,.226,.190,.204),(.95,.186,.160,.170),(1.03,.172,.146,.152)],.46,1.03,leg_skin,.26,1.4,nt=42,nz=8,a0=.30,a1=math.tau-.30)
shell('belt',[(.94,.206,.180,.190),(1.03,.186,.160,.166),(1.10,.170,.146,.150)],lambda t:.995-.012*math.cos(t),lambda t:1.052-.012*math.cos(t),LEA,core_skin,nz=3,nt=30,check=False,lip=.007); lathe('buckle',[(.028,0),(.028,.008),(.018,.011),(.006,.012)],(0,-.170,1.012),(0,-1,0),BRASS,'spine_01',9)
pouch((-.150,-.135,.955),(.040,.044,.026),LEA,'pelvis',(-.7,-1,0)); pouch((-.212,-.045,.955),(.032,.040,.024),LEA,'pelvis',(-1,-.25,0))
D=Vector((.12,-.05,-1)).normalized(); lathe('sheath',[(.004,.25),(.016,.23),(.022,.06),(.023,0),(.012,-.004),(.012,-.10),(.018,-.105),(.016,-.125),(.003,-.13)],(.205,-.075,.985),D,LEA,lambda co:{'pelvis':.75,'thigh_l':.25},8)
# ---- a cloak torn into lengths, a ragged collar over it, and a fox pelt on the bow shoulder
shreds('cloak',CLOAK,capew,[(0,.50,.24,0),(-.70,.38,.36,0),(.70,.38,.20,0),(-.34,.32,.12,1),(.40,.30,.30,1)],1.52,seed=6,half=(.205,.335),depth=(.148,.208,.13))
def cowl_skin(co):
    k=sm(.17,.27,abs(co.x))*.75; return {'spine_03':1-k,'pauldron_'+('l' if co.x>0 else 'r'):k}
UNDER=surface(['cloak0','cloak1','cloak2','cloak3','cloak4']+[o.name.split('.')[0] for o in PARTS if 'Ranger' in o.name and 'Hood' not in o.name])
drape('cowl',UNDER,.095,lambda th:.215+.060*max(0,rag(th*3.7,1.1))+.030*max(0,-math.cos(th)),HOOD,cowl_skin,centre=(0,.03),nr=7,nt=46,lift=.016)
P=drape('foxhide',surface(['cowl','cloak1','cloak2','Male_Ranger_Acc_Pauldron','Male_Ranger_Arms','Male_Ranger_Body']),.055,lambda th:.150+.018*math.sin(th*4+1),FOX,cowl_skin,centre=(.165,.050),nr=6,nt=26,lift=.020,floor=1.26); pelt('fox',P,FOX,cowl_skin,seed=7,length=.078,width=.021,per=2,start=1)
run('archery.py')
archery(LEA,WOOD,BRASS,IRON,SHAFT,FEATHER,GUT)
