"""Hand-held weapons, built along DIR from the grip of the right fist and carried by the `weapon` bone."""
fist=[p for p,w in zip(BV,BW) if w.get('hand_r',0)>.9 and p.x<-.78 and p.y>-.01]
GRIP=Vector((sum(p.x for p in fist)/len(fist),.055,sum(p.z for p in fist)/len(fist)))
DIR=Vector((-.10,-1,-.02)).normalized(); FLAT=Vector((0,0,1)); FLAT=(FLAT-DIR*FLAT.dot(DIR)).normalized(); EDG=DIR.cross(FLAT)
def at(a,e=0,f=0):
    """a: along the weapon from the grip, e: towards an edge, f: across the flat."""
    return tuple(GRIP+DIR*a+FLAT*e+EDG*f)
def loft(name,rows,mat,skin,angle=30):
    """Joins equal rings of points into a closed bar."""
    n=len(rows[0]); V=[p for r in rows for p in r]; F=[]
    for i in range(len(rows)-1):
        for k in range(n): F.append([i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k])
    F+=[list(range(n)),[(len(rows)-1)*n+k for k in range(n)]]
    return plain(name,V,F,mat,skin,angle=angle)
def blade_steel(name,rust=0):
    s=Sh(name); u,v=s.uv('DA'); fine=s.noise(1,4,.6,vec=scaled(s,(30,900,30))); big=s.noise(14,4)
    c=s.mix(s.ramp(big,.3,.7),(.40,.42,.45),(.60,.62,.64)); c=s.mix(s.math('MULTIPLY',s.ramp(fine,.5,.8),.4),c,(.22,.23,.25)); c=s.mix(s.math('MULTIPLY',s.ramp(big,.58,.72),.5),c,(.13,.10,.08))
    metal=.95; rough=s.math('ADD',.22,s.math('MULTIPLY',big,.2))
    if rust:
        m=s.math('MULTIPLY',s.ramp(s.noise(26,5,.65),.36,.62),rust); c=s.mix(m,c,s.mix(fine,(.13,.045,.016),(.05,.02,.011))); metal=s.math('SUBTRACT',.95,s.math('MULTIPLY',m,.75)); rough=s.math('ADD',rough,s.math('MULTIPLY',m,.4))
    c=s.mix(s.ramp(u,.0,.006,1,0),c,(.88,.89,.9))
    return s.done(c,rough,metal,fine,.2,.001,bevel=.0008)
SEC=[(1,0),(.62,.62),(.22,1),(0,.62),(-.22,1),(-.62,.62),(-1,0),(-.62,-.62),(-.22,-1),(0,-.62),(.22,-1),(.62,-.62)]
def blade(name,rows,mat,skin='weapon',notch=None):
    """Double-edged blade with a fuller. rows: (along, half width, half thickness[, edge offset]); keeps edge distance for the bright cutting edge."""
    pts=[]
    for i,r in enumerate(rows):
        a,w,d=r[:3]; off=r[3] if len(r)>3 else 0
        pts.append([at(a+(notch(i,e) if notch else 0),off+w*e,d*f) for e,f in SEC])
    o=loft(name,pts,mat,skin,20); da=o.data.uv_layers['DA']; n=len(SEC)
    for p in o.data.polygons:
        for li in p.loop_indices:
            i,k=divmod(o.data.loops[li].vertex_index,n); da.data[li].uv=(rows[i][1]*(1-abs(SEC[k][0])),.05)
    return o
def longsword(rows_from,rows_to,w0,w1,thick,point=.14,n=15):
    out=[]
    for i in range(n):
        t=i/(n-1); q=max(0,(t-(1-point))/point); w=lerp(w0,w1,min(1,t/(1-point))); w=lerp(w,.0008,q**1.35) if q else w; k=(1-.35*t)*(1-q*.85); out.append((lerp(rows_from,rows_to,t),w,thick*k))
    return out
def crossguard(name,rows,mat,n=8):
    """rows: (edge offset, along, half height, half depth)"""
    return loft(name,[[at(a+h*math.sin(q),e,d*math.cos(q)) for q in [k/n*math.tau for k in range(n)]] for e,a,h,d in rows],mat,'weapon',38)
def haft(name,a0,a1,r,mat,n=10,rings=14,wobble=.0025):
    lathe(name,[(r,a0)]+[(r+wobble*math.sin(i*2.1),lerp(a0,a1,(i+.5)/(rings-1)*.99)) for i in range(rings-1)]+[(r,a1)],tuple(GRIP),DIR,mat,'weapon',n)
BOW=Vector((-GRIP.x,GRIP.y,GRIP.z))
