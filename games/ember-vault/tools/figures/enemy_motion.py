"""One-off actions plus the stances held while the legs follow distance travelled."""
def nocked(left,right,bar,elbow=(-1,.45,-.4),**body):
    # Both hands share one line of aim, even with the bow canted over.
    aim=Vector(left)-Vector(right)
    return dict(left=(left,(1,.1,-.4),aim,bar),right=(right,elbow,aim,bar),pull='hand',**body)

def hunter(f,y):
    return nocked((.275,-.48,1.11+y),(-.115,-.183,1.15+y),(1.54,.12,1),
                  base=('idle',f),turn=-18,lean=7,look=(0,8))
action('hunter',[(0,hunter(0,0)),(23,hunter(23,.016)),(43,hunter(43,.008)),(60,hunter(0,0))])
aimed=nocked((-.145,-.66,1.46),(-.186,.005,1.48),(.59,0,1),(-1,.8,.25),
             turn=-52,look=(-5,0))
action('shoot',[
    (0,hunter(0,0)),
    (6,nocked((.10,-.49,1.29),(-.11,-.18,1.32),(.94,0,1),turn=-27,look=(-2,4))),
    (12,{**aimed,'lean':3}),(17,aimed),
    (18,{**aimed,'pull':None,'loose':True}),
    (21,dict(turn=-56,look=(-3,0),left=aimed['left'],loose=True,
             right=((-.24,.17,1.49),(-1,.7,.4),(-.35,-1,0),U))),
    (27,dict(turn=-36,look=(0,5),left=low_l(.16),right=low_r(.21),loose=True)),
    (28,{**hunter(0,.1),'loose':True}),(29,hunter(0,.1)),(33,hunter(0,0))])

# The censer and the open palm come up together, then close over the mark.
def prayer(f,y):
    return dict(base=('idle',f),lean=9,look=(0,12),
                right=((-.45,-.20,1.10+y),(-1,.35,-.65),F,(-.2,.1,1),True),
                left=((.39,-.24,1.06+y),(1,.4,-.6),(-.3,-1,.1),(-1,0,.4)))
action('prayer',[(0,prayer(0,0)),(23,prayer(23,.04)),(41,prayer(41,.025)),(60,prayer(0,0))])
raised=dict(base=('idle',0),lean=-8,look=(0,-16),
            right=((-.52,-.13,1.62),(-1,.35,-.6),(-.5,-1,.6),(-.5,.1,1),True),
            left=((.5,-.15,1.73),(1,.2,-.6),(.2,-.85,.8),(-1,0,.5)))
seal=dict(base=('idle',0),sink=.085,lean=26,look=(0,14),
          right=((-.21,-.57,1.26),(-1,.2,-.4),(.4,-1,-.5),(.32,-1,.25),True),
          left=((.25,-.61,1.26),(1,.2,-.2),(-.12,-1,-.25),(-1,0,.4)))
action('ritual',[(0,prayer(0,0)),(9,raised),(15,{**raised,'lean':-12}),
                 (20,seal),(23,{**seal,'lean':29,'sink':.108}),(34,prayer(0,0))])

# The pavise tips onto one corner as the soldier crouches behind it.
# Square up the face again at impact.
def wall(f,z,forward=.43,brace=0,**body):
    return dict(base=('idle',f),sink=.085+body.pop('sink',0),look=(0,5),
                left=((.135+.094*brace,-forward,z),(1,.35,-.65),(.24*brace,-1,0),(.38*brace,.09*brace,1),True),
                right=((-.415-.142*brace,.075,.94+z-1.04+.095*brace),(-1,.5,-.4),(-.2,-1,-.25),(-.38,-.55,.6)),**body)
action('advance',[(0,wall(0,1.04)),(19,wall(30,1.057)),(60,wall(0,1.04))])
action('shove',[(0,wall(0,1.04)),(8,wall(0,1.053,.445,brace=.74,sink=.07,turn=16,lean=9)),
                (13,wall(0,1.052,.433,brace=1,sink=.141,turn=23,lean=15)),
                (17,wall(0,1.065,.81,step=.12,turn=-18,lean=21)),
                (20,wall(0,1.10,.77,step=.125,turn=-14,lean=17)),(30,wall(0,1.04))])

# The knives point to either side in the low run, then converge on landing.
def knives(r,l,out=.64,pitch=-.32):
    def grip(p,x):
        return (p,(x,.48,-.08),(x*.12,-.3,-1),(x*out,-1,pitch),True)
    return dict(right=grip(r,-1),left=grip(l,1))
def crouch(f,y):
    return dict(base=('guard',f),sink=.042,lean=31,look=(0,8),
                **knives((-.43,-.245,.69+y),(.48,-.535,.74+y)))
action('crouch',[(0,crouch(0,0)),(18,crouch(18,.035)),(40,crouch(0,0))])

def prowl(f):
    wave=math.cos(f*math.tau/22)
    return dict(base=('run',f%22),lean=23,sink=.095,look=(0,8),
                **knives((-.41,-.39-.23*wave,.83+.10*wave),(.41,-.39+.23*wave,.83-.10*wave)))
action('prowl',[(f,prowl(f)) for f in range(0,23,2)])
coil=dict(sink=.175,lean=52,look=(0,4),**knives((-.53,.06,.65),(.58,-.06,.68),.98,.15))
spring=dict(base=('run',8),air=True,sink=-.18,lean=26,look=(0,13),
            **knives((-.58,-.48,1.53),(.58,-.39,1.49),.25,-.2))
lunge=dict(step=.19,sink=.10,lean=45,look=(0,13),
           **knives((-.22,-.92,.82),(.16,-.95,.79),-.27,-.23))
action('leap',[(0,crouch(0,0)),(8,coil),(11,coil),(15,spring),(19,lunge),
               (22,{**lunge,'sink':.155,'lean':49}),(32,crouch(0,0))])

# The arms swing beneath the weight of the basket. Contract before the blast.
def laden(f,breath=0,sway=0):
    return dict(base=('idle',f),sink=.085,lean=38-breath,tilt=3+sway,look=(0,22-breath),
                right=((-.302,-.39+sway*.031,.754+.01*breath),(-1,.58,-.2),(0,-.52,-1),(.4,-1,.3)),
                left=((.323,-.33-sway*.031,.71),(1,.57,-.2),(0,-.51,-1),(-.42,-1,.3)))
action('laden',[(0,laden(0)),(23,laden(23,5)),(36,laden(36,2)),(60,laden(0))])
def trudge(f):
    wave=math.sin(math.tau*f/32)
    return {**laden(0,2*abs(wave),wave*5),'base':('walk',f%32),'lean':35,'sink':.073}
action('trudge',[(f,trudge(f)) for f in range(0,33,2)])
gather=dict(base=('idle',0),sink=.235,lean=63,look=(0,55),
            **fists((-.136,-.622,.678),(.132,-.663,.715)))
release=dict(base=('idle',0),lean=-13,look=(0,-38),
             right=up((-.658,-.21,1.72),-1),left=up((.67,-.18,1.79),1))
action('burst',[(0,laden(0)),(11,gather),(16,{**gather,'lean':69}),
                (20,release),(23,{**release,'lean':-18}),(34,laden(0))])
