"""One-off actions plus the stances held while the legs follow distance travelled."""
def nocked(left,right,bar,elbow=(-1,.45,-.4),**body):
    # Both hands share one line of aim, even with the bow canted over.
    aim=Vector(left)-Vector(right)
    return dict(left=(left,(1,.1,-.4),aim,bar),right=(right,elbow,aim,bar),pull='hand',**body)

def hunter(f,y):
    return nocked((.28,-.38,1.10+y),(-.09,-.22,1.15+y),(.48,-.10,1),
                  base=('idle',f),turn=-18,lean=7,look=(0,8))
action('hunter',[(0,hunter(0,0)),(23,hunter(23,.016)),(43,hunter(43,.008)),(60,hunter(0,0))])
aimed=nocked((-.145,-.66,1.46),(-.186,.005,1.48),(.18,0,1),(-1,.8,.25),
             turn=-52,look=(-5,0))
action('shoot',[
    (0,hunter(0,0)),
    (6,nocked((.10,-.49,1.29),(-.11,-.18,1.32),(.45,0,1),turn=-27,look=(-2,4))),
    (12,{**aimed,'lean':3}),(17,aimed),
    (18,{**aimed,'pull':None,'loose':True}),
    (21,dict(turn=-56,look=(-3,0),left=aimed['left'],loose=True,
             right=((-.24,.17,1.49),(-1,.7,.4),(-.35,-1,0),U))),
    (27,dict(turn=-36,look=(0,5),left=low_l(.16),right=low_r(.21),loose=True)),
    (28,{**hunter(0,.1),'loose':True}),(29,hunter(0,.1)),(33,hunter(0,0))])
