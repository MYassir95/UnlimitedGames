"""Quiver, longbow and nocked arrow on the shared bow, nock and weapon sockets."""
def archery(LEA,WOOD,BRASS,IRON,SHAFT,FEATHER,GUT,*,bottom=(.13,.235,.98),mouth=(-.15,.235,1.52),length=1,limb=1,shaft_skin='weapon'):
    # ---- quiver across the back, over the cloak
    a,b=Vector(bottom),Vector(mouth); ax=(b-a).normalized(); sx=ax.cross(Vector((0,1,0))).normalized(); th=ax.cross(sx); qs='spine_03'
    ring=lambda t,r,n=14:[tuple(a+(b-a)*t+sx*r*math.cos(q)+th*r*.82*math.sin(q)) for q in [k/n*math.tau for k in range(n)]]
    plate('quiver',[ring(t,r) for t,r in ((0,.004),(.002,.045),(.05,.050),(.4,.056),(.8,.062),(1,.064))],LEA,qs,tuple((a+b)/2),True,.006)
    for t in (.04,.52,.95): plate('band',[ring(t-.03,.0585+.008*t),ring(t+.03,.0585+.009*t)],WOOD,qs,tuple(a+(b-a)*t),True,.004)
    rnd=random.Random(9)
    def flights(P0,D,L,r,skin,spin0,k=1.0,tipped=False,w=.017):
        D=Vector(D).normalized(); s1=D.cross(Vector((.3,.8,.5))).normalized(); s2=D.cross(s1); lathe('arrow',[(r,0),(r,L)],tuple(P0),D,SHAFT,skin,5)
        for f in range(3):
            q=spin0+f*math.tau/3; o=s1*math.cos(q)+s2*math.sin(q); e=Vector(P0)+D*L; V=[e-D*.115*k,e-D*.10*k+o*w,e-D*.02*k+o*w*1.15,e-D*.008*k]
            plain('fletch',V,[[0,1,2,3]],FEATHER,skin)
    for k in range(7):
        q=k*2.4; o=sx*.034*math.cos(q)*(k%3!=0)+th*.028*math.sin(q)*(k%3!=0); flights(b+o-ax*.06,ax+sx*rnd.uniform(-.06,.06)+th*rnd.uniform(-.05,.05),rnd.uniform(.17,.25),.0042,qs,k,1.0,w=.020)
    # ---- longbow in the left hand: limbs along the hand's bar axis, string towards the archer
    def bat(s,off,side=0):
        # The longer war bow has heavier limbs. Leave both grips unchanged.
        scale=lerp(1,limb,sm(.055,.185,abs(s)))
        return BOW+Vector((-off*scale,-s*length,side*scale))
    rows=[]; LIMB=[(-.70,-.012,.006,.005),(-.665,.030,.009,.007),(-.60,.078,.013,.009),(-.48,.085,.017,.011),(-.32,.045,.020,.013),(-.16,.002,.021,.015),(-.07,-.018,.018,.018),(0,-.022,.016,.019),(.07,-.018,.018,.018),(.16,.002,.021,.015),(.32,.045,.020,.013),(.48,.085,.017,.011),(.60,.078,.013,.009),(.665,.030,.009,.007),(.70,-.012,.006,.005)]
    LS=[(q[0],*keyed(LIMB,q[0])) for q in [(lerp(-.70,.70,i/38),) for i in range(39)]]
    for s,off,w,d in LS: rows.append([tuple(bat(s,off+d*math.sin(q),w*math.cos(q))) for q in [k/8*math.tau for k in range(8)]])
    loft('bow',rows,WOOD,'bow',50)
    loft('bowgrip',[[tuple(bat(s,-.020+.024*math.sin(q),.021*math.cos(q))) for q in [k/10*math.tau for k in range(10)]] for s in (-.075,-.03,.03,.075)],LEA,'bow',50)
    for s in (-.14,.14,-.36,.36):
        o_=keyed(LIMB,s); loft('bind',[[tuple(bat(s+d,o_[0]+(o_[2]+.003)*math.sin(q),(o_[1]+.003)*math.cos(q))) for q in [k/8*math.tau for k in range(8)]] for d in (-.012,.012)],BRASS,'bow',50)
    if limb>1:
        for sign in (-1,1):
            wraps=[]
            for t in (.542,.554,.611,.635,.65):
                s=sign*t
                off,w,d=keyed(LIMB,s)
                wraps.append([bat(s,off+(d+.003)*math.sin(q),(w+.003)*math.cos(q))
                              for q in [k/8*math.tau for k in range(8)]])
            loft('horn',wraps[::sign],BRASS,'bow',50)
    def string(co): d=abs(co.y-BOW.y)/(.655*length); return {'bow':d,'nock':1-d} if d<.999 else {'bow':1}
    ends=[bat(-.655,.040),BOW+Vector((-.17,.02,0)),BOW+Vector((-.17,0,0)),BOW+Vector((-.17,-.02,0)),bat(.655,.040)]
    loft('string',[[tuple(p+Vector((.0022*math.cos(q),0,.0022*math.sin(q)))) for q in (0,2.1,4.2)] for p in ends],GUT,string,50)
    # ---- the nocked arrow follows the right hand
    s0=GRIP+Vector((.015,0,0)); lathe('shaft',[(.0042,0),(.0042,.74)],tuple(s0),(-1,0,0),SHAFT,shaft_skin,5); flights(s0+Vector((-.12,0,0)),(1,0,0),.12,.0042,shaft_skin,.5,1.0,w=.018)
    loft('point',[[tuple(s0+Vector((-x,h*math.cos(q),w*math.sin(q)))) for q in (0,1.571,3.142,4.712)] for x,h,w in ((.735,.005,.004),(.755,.015,.003),(.815,.0006,.0004))],IRON,shaft_skin,20)
