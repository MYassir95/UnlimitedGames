"""One-off skill clips. Effects and movement through the world belong to the game."""
# Warden. Present the left vambrace and keep the sword outside the charge.
def brace(f,h):
    return dict(base=('guard',f),sink=.076,turn=-16,lean=12,look=(0,7),
                left=((.02,-.48,1.31+h),(.9,-.38,-.3),(-1,-.38,.33),U),
                right=((-.38,-.23,1.01+h),(-1,.52,-.4),(.1,-1,.1),(.26,-.33,1),True))
action('bastion',[(0,brace(0,0)),(12,brace(12,.013)),(24,brace(24,.024)),(40,brace(0,0))])
ram=dict(sink=.113,step=.16,turn=-38,lean=27,look=(3,8),
         left=((.045,-.867,1.244),(.92,-.6,-.6),(-1,-.7,.3),U),
         right=((-.419,.064,.985),(-1,.35,-.65),(-.4,-1,-.34),(-.53,.81,.45),True))
action('bash',[(0,dict()),(5,brace(0,-.045)),(8,{**ram,'step':.052}),(11,ram),
               (14,{**ram,'lean':30,'sink':.155}),(21,brace(0,0)),(25,dict())])

# The lower hand cups the pommel of the short grip on the Warden's sword.
def cleaver(p,bar,wrist): return two(p,bar,.104,wrist)
chop=dict(sink=.164,step=.097,turn=37,lean=38,look=(0,22),
          **cleaver((-.03,-.594,.716),(.012,-.748,-.664),(.43,-.29,-1)))
action('earthsplitter',[(0,dict()),
    (5,dict(turn=18,look=(0,-6),**cleaver((-.181,-.402,1.384),(-.34,.08,1),(.49,-1,.16)))),
    (10,dict(turn=33,lean=-7,look=(0,-9),**cleaver((-.041,-.095,1.746),(-.075,.93,.414),(.35,-.17,1)))),
    (13,dict(turn=34,lean=7,look=(0,6),**cleaver((-.066,-.493,1.608),(-.01,-.812,.592),(.42,-.8,-.4)))),
    (16,chop),(20,{**chop,'lean':41}),(30,dict())])

# Arcanist. The step ends in a low catch. Loop the open hands to sustain magic.
landed=dict(sink=.164,step=.135,lean=26,turn=-25,look=(8,7),
            right=((-.461,-.06,.963),(-1,.6,-.4),(-.28,-1,-.4),(-.53,.81,.65),True),
            left=((.135,-.737,1.08),(1,.51,-.47),(-.12,-1,-.32),(-1,-.22,.55)))
action('blink',[(0,{**landed,'sink':.191,'lean':37}),(4,landed),(10,stf(0,.032)),(15,stf(0,0))])
def channel(h):
    return dict(sink=.047,lean=-7,look=(0,-16),
                right=((-.469,-.346,1.53+h),(-1,.4,-.54),(-.16,-1,.49),(.28,-.38,1),True),
                left=((.416,-.386,1.597+h),(1,.54,-.58),(.17,-1,.44),(-1,-.29,.38)))
action('channel',[(0,stf(0,0)),(6,prayer(0,.14)),(12,channel(0)),
                  (18,channel(.063)),(24,channel(0)),(32,stf(0,0))])

# Ranger. Keep aim, nock and both hands on one line through each release.
def volley(name,p):
    action(name,[(0,bi(0,0)),(6,p),(10,p),(11,{**p,'pull':None}),
                 (14,{**p,'pull':None,'right':((-.263,.106,1.467),(-1,.78,.3),(-.3,-1,.1),U)}),
                 (23,bi(0,0))])
volley('fan',nocked((-.103,-.691,1.27),(-.136,-.064,1.302),(1,.1,.24),
                    (-1,.85,.2),turn=-56,lean=8,look=(0,4)))
volley('rain',nocked((-.09,-.465,1.916),(-.119,-.012,1.42),(.76,.79,1),
                     (-1,.85,-.35),turn=-51,lean=-12,look=(-3,-40)))
cast_low=dict(sink=.137,step=.114,turn=23,lean=31,look=(-6,19),
              right=((-.128,-.795,.857),(-1,.48,-.2),(.14,-1,-.34),(.4,-.25,1)),
              left=((.52,-.082,.963),(1,.53,-.51),(.5,-1,-.2),(.68,-.08,1)))
action('snare',[(0,bi(0,0)),(6,dict(sink=.105,turn=-18,lean=16,look=(0,12),
                right=((-.45,.172,.72),(-1,.4,-.6),(-.3,.5,-1),(.41,-1,.25)),
                left=((.481,-.31,1.106),(1,.53,-.51),(.4,-1,-.28),(.65,0,1)))),
                (11,cast_low),(14,{**cast_low,'lean':34}),(23,bi(0,0))])
