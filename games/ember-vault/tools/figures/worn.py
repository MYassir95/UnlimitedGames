"""Weathered materials and heavy layered parts. Wear is drawn a centimetre or two wide, because that is one pixel at the game's camera."""
def facing_up(s):
    x=s.n('ShaderNodeSeparateXYZ'); s.t.links.new(s.n('ShaderNodeNewGeometry').outputs['Normal'],x.inputs[0]); return x.outputs[2]
def height_of(s):
    x=s.n('ShaderNodeSeparateXYZ'); s.put(x.inputs[0],s.pos); return x.outputs[2]
def studs(s,c,h,inset,pitch,size,colour):
    """Domed rivets along the top and bottom borders of a plate."""
    u,_=s.uv('UV'); lo,hi=s.uv('DB'); dv=s.math('SUBTRACT',s.math('MINIMUM',lo,hi),inset); du=s.math('MULTIPLY',s.math('SUBTRACT',s.math('FRACT',s.math('DIVIDE',u,pitch)),.5),pitch)
    r=s.math('SQRT',s.math('ADD',s.math('MULTIPLY',dv,dv),s.math('MULTIPLY',du,du))); head=s.ramp(r,size*.35,size,1,0); ring=s.math('MULTIPLY',s.ramp(r,size*.85,size*1.05),s.ramp(r,size*1.2,size*1.8,1,0))
    c=s.mix(s.math('MULTIPLY',ring,.85),c,(.010,.008,.007)); return s.mix(s.math('MULTIPLY',head,.75),c,colour),s.math('ADD',h,s.math('MULTIPLY',head,1.6))
def iron(name,base,edge,rust=.5,trim=None,trimw=.014,hammer=1.0,rivets=True,polish=0.0):
    """Hammered, oxidised plate: dull and part rusted, bare only on ridges and borders."""
    s=Sh(name); e=s.edge(); big=s.noise(5,4,.6); mid=s.noise(20,5,.65); fine=s.noise(70,4,.65); up=facing_up(s); z=height_of(s)
    vo=s.n('ShaderNodeTexVoronoi',feature='SMOOTH_F1'); vo.inputs['Scale'].default_value=30; s.put(vo.inputs['Vector'],s.pos); dent=vo.outputs[0]
    runs=s.noise(1,4,.62,vec=scaled(s,(34,34,5)),dist=.3); gouge=s.ramp(s.noise(1,2,.6,vec=turned(s,(160,9,30),(.6,.8,.2)),dist=.6),.66,.70)
    c=s.mix(s.ramp(big,.3,.7),[x*.55 for x in base],[x*1.45 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(mid,.45,.7),.55),c,[x*.38 for x in base])
    c=s.mix(s.math('MULTIPLY',s.ramp(up,.15,.95),.32),c,[x*.45 for x in edge])
    ao=s.ramp(s.ao(.10),.25,.95,1,0); near=s.ramp(e,trimw*.9,trimw*2.6,1,0)
    r_=s.math('ADD',s.math('MULTIPLY',runs,.62),s.math('ADD',s.math('MULTIPLY',ao,.22),s.math('MULTIPLY',near,.10))); r_=s.math('MULTIPLY',s.ramp(r_,.38,.62),rust,clamp=True)
    c=s.mix(r_,c,s.mix(s.ramp(fine,.35,.65),(.125,.050,.021),(.050,.024,.014)))
    h=s.math('ADD',s.math('MULTIPLY',dent,-2.4*hammer),s.math('ADD',s.math('MULTIPLY',big,2.2),s.math('ADD',s.math('MULTIPLY',mid,.7),s.math('MULTIPLY',fine,.2))))
    band=s.ramp(e,trimw-.0015,trimw+.0015,1,0); lip=s.math('MULTIPLY',s.ramp(e,trimw,trimw+.002),s.ramp(e,trimw+.004,trimw+.010,1,0))
    if trim: c=s.mix(band,c,s.mix(s.ramp(mid,.35,.65),trim,[x*.38 for x in trim]))
    c=s.mix(s.math('MULTIPLY',lip,.8),c,(.010,.008,.007)); h=s.math('ADD',h,s.math('MULTIPLY',band,1.3))
    if rivets: c,h=studs(s,c,h,trimw+.018,.085,.0075,[x*.7 for x in edge])
    c=s.mix(s.math('MULTIPLY',ao,.82),c,(.012,.009,.007)); soot=s.math('MULTIPLY',s.ramp(s.math('ADD',z,s.math('MULTIPLY',mid,.35)),.12,.62,1,0),.62); c=s.mix(soot,c,s.mix(s.ramp(mid,.38,.62),(.088,.068,.046),(.034,.026,.018)))
    bare=s.math('MULTIPLY',s.math('MAXIMUM',s.worn(.011),s.math('MULTIPLY',s.ramp(e,.0,.010,1,0),.8)),s.ramp(s.noise(16,4,.6),.38,.56)); bare=s.math('MAXIMUM',bare,s.math('MULTIPLY',gouge,.55)); bare=s.math('MULTIPLY',bare,s.math('SUBTRACT',1,s.math('MULTIPLY',ao,.7)))
    c=s.mix(s.math('MULTIPLY',bare,.9),c,edge if not trim else [lerp(a,min(1,b*1.8),.5) for a,b in zip(edge,trim)])
    dull=s.math('MAXIMUM',r_,s.math('MAXIMUM',ao,soot)); rough=s.math('ADD',.50-polish,s.math('ADD',s.math('MULTIPLY',big,.14),s.math('MULTIPLY',dull,.26))); rough=s.math('SUBTRACT',rough,s.math('MULTIPLY',bare,.16))
    metal=s.math('ADD',s.math('SUBTRACT',.74,s.math('MULTIPLY',dull,.62)),s.math('MULTIPLY',bare,.3),clamp=True)
    return s.done(c,rough,metal,h,.75,.0034,bevel=.004)
def heavy(name,base,mud=(.050,.038,.026),low=.15,high=.75,weave=520,worn=.5,cuffs=None,soot=0):
    """Thick wool or canvas: faded on the folds, dark between them, caked in mud from `low` up to `high` metres.
    cuffs=(from, to) also dirties the sleeves along that stretch of the arm; soot blackens patches anywhere."""
    s=Sh(name); u,v=s.uv('UV'); big=s.noise(4,5,.62); mid=s.noise(18,5,.68); fine=s.noise(140,3); z=height_of(s); runs=s.noise(1,4,.6,vec=scaled(s,(26,26,3.5)))
    w=s.math('MULTIPLY',s.math('SINE',s.math('MULTIPLY',u,weave)),s.math('SINE',s.math('MULTIPLY',v,weave)))
    c=s.mix(s.ramp(big,.3,.7),[x*.5 for x in base],[x*1.45 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(runs,.45,.7),.55),c,[x*.35 for x in base])
    ao=s.ramp(s.ao(.09),.3,.95,1,0); pale=[x*1.1+.045 for x in base]; c=s.mix(s.math('MULTIPLY',s.math('MULTIPLY',s.ramp(mid,.46,.66),s.math('SUBTRACT',1,ao)),worn),c,pale)
    c=s.mix(s.math('MULTIPLY',s.ramp(fine,.4,.62),.3),c,[x*.4 for x in base]); c=s.mix(s.math('MULTIPLY',ao,.85),c,[x*.10 for x in base])
    dirt=s.ramp(s.math('ADD',z,s.math('MULTIPLY',s.math('SUBTRACT',.5,runs),.9)),low,high,1,0)
    if soot: c=s.mix(s.math('MULTIPLY',s.ramp(s.math('ADD',s.math('MULTIPLY',big,.65),s.math('MULTIPLY',runs,.35)),.44,.60),soot),c,(.012,.010,.009))
    if cuffs: a=s.n('ShaderNodeSeparateXYZ'); s.put(a.inputs[0],s.pos); dirt=s.math('MAXIMUM',dirt,s.ramp(s.math('ADD',s.math('ABSOLUTE',a.outputs[0]),s.math('MULTIPLY',s.math('SUBTRACT',mid,.5),.35)),*cuffs))
    c=s.mix(s.math('MULTIPLY',dirt,.85),c,s.mix(s.ramp(mid,.35,.65),mud,[x*.4 for x in mud]))
    e=s.edge(); c=s.mix(s.math('MULTIPLY',s.ramp(e,0,.012,1,0),s.math('MULTIPLY',s.ramp(mid,.4,.6),.45)),c,pale)
    h=s.math('ADD',s.math('MULTIPLY',w,.10),s.math('ADD',s.math('MULTIPLY',mid,2.0),s.math('ADD',s.math('MULTIPLY',big,2.6),s.math('MULTIPLY',runs,1.8))))
    return s.done(c,s.math('ADD',.80,s.math('MULTIPLY',fine,.18)),0.0,h,.8,.0034)
def hide(name,base,polish=0.0):
    """Cracked leather, rubbed pale along its edges."""
    s=Sh(name); e=s.edge(); big=s.noise(9,4,.6); mid=s.noise(34,4,.6); cr=s.n('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE'); cr.inputs['Scale'].default_value=62; s.put(cr.inputs['Vector'],s.pos); crack=s.math('MULTIPLY',s.ramp(cr.outputs[0],.0,.10,1,0),s.ramp(big,.42,.6))
    c=s.mix(s.ramp(big,.3,.7),[x*.5 for x in base],[x*1.4 for x in base]); c=s.mix(s.math('MULTIPLY',crack,.6),c,[x*.25 for x in base]); ao=s.ramp(s.ao(.06),.3,.95,1,0); c=s.mix(s.math('MULTIPLY',ao,.85),c,(.010,.007,.005))
    rub=s.math('MULTIPLY',s.math('MAXIMUM',s.worn(.008),s.ramp(e,0,.009,1,0)),s.ramp(mid,.36,.58)); c=s.mix(s.math('MULTIPLY',rub,.6),c,[min(1,x*2.3+.03) for x in base])
    return s.done(c,s.math('ADD',.58-polish,s.math('MULTIPLY',big,.22)),0.0,s.math('ADD',s.math('MULTIPLY',crack,-.8),s.math('MULTIPLY',big,1.6)),.7,.0026)
def dull_steel(name,base=(.105,.104,.102),edge=(.33,.32,.30),rust=.35):
    """A blade that has been used, not displayed: dark flat, honed edge, no mirror."""
    s=Sh(name); u,_=s.uv('DA'); big=s.noise(11,4,.6); mid=s.noise(38,4,.65); grain=s.noise(1,4,.6,vec=scaled(s,(26,300,26)))
    c=s.mix(s.ramp(big,.3,.7),[x*.55 for x in base],[x*1.35 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(grain,.5,.75),.45),c,[x*.4 for x in base]); m=s.math('MULTIPLY',s.ramp(s.math('ADD',s.math('MULTIPLY',big,.6),s.math('MULTIPLY',mid,.4)),.48,.62),rust); c=s.mix(m,c,(.085,.036,.017))
    hone=s.math('MULTIPLY',s.ramp(u,.001,.010,1,0),s.ramp(mid,.30,.50,.45,1)); c=s.mix(hone,c,edge)
    return s.done(c,s.math('ADD',.46,s.math('ADD',s.math('MULTIPLY',big,.14),s.math('MULTIPLY',m,.3))),s.math('SUBTRACT',.88,s.math('MULTIPLY',m,.6)),s.math('ADD',grain,s.math('MULTIPLY',mid,1.4)),.5,.0016,bevel=.0012)
def fur(name,root,tip):
    s=Sh(name); t,_=s.uv('DA'); big=s.noise(6,4,.6); q=s.n('ShaderNodeVectorMath',operation='MULTIPLY'); s.t.links.new(s.n('ShaderNodeUVMap',uv_map='UV').outputs[0],q.inputs[0]); q.inputs[1].default_value=(520,14,1); lock=s.noise(1,3,.6,vec=q.outputs[0])
    c=s.mix(s.ramp(s.math('ADD',t,s.math('MULTIPLY',s.math('SUBTRACT',lock,.5),1.5)),.10,1.05),root,tip); c=s.mix(s.math('MULTIPLY',s.ramp(big,.42,.62),.55),c,[x*1.1 for x in root]); c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.07),.2,.85,1,0),.8),c,[x*.25 for x in root])
    return s.done(c,.92,0.0,lock,.9,.004)
def quarry(name,base):
    """Dressed stone, chipped at the corners."""
    s=Sh(name); big=s.noise(7,5,.65); mid=s.noise(30,5,.7); cr=s.noise(1,3,.6,vec=scaled(s,(13,13,13)),dist=1.4); crack=s.math('MULTIPLY',s.ramp(cr,.482,.5),s.ramp(cr,.5,.518,1,0))
    c=s.mix(s.ramp(big,.3,.7),[x*.55 for x in base],[x*1.3 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(mid,.5,.68),.5),c,[x*.4 for x in base]); c=s.mix(s.math('MULTIPLY',crack,.85),c,(.014,.012,.010)); c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.08),.3,.95,1,0),.85),c,(.016,.012,.009)); c=s.mix(s.math('MULTIPLY',s.worn(.014),.6),c,[min(1,x*2.1) for x in base])
    return s.done(c,.88,0.0,s.math('SUBTRACT',s.math('ADD',s.math('MULTIPLY',big,3),s.math('MULTIPLY',mid,1.6)),s.math('MULTIPLY',crack,1.6)),.9,.004,bevel=.005)

# ---------------------------------------------------------------- parts
def spaulders(MAIN,LAME,sides=SIDE,size=1.0,lames=3,ridge=.07,point=.16,drop=.34,flat=.10,skirt=.05):
    """Overlapping shoulder plates, each stepping out over the next so that every border throws a shadow."""
    for s,x in sides:
        C=Vector((x*.222,.035,1.418))
        def piece(name,lo,hi,r,mat,nu,nv,kick):
            def f(q,u):
                a=lerp(-1.18,1.18,q); p=lerp(lo,hi+point*g(q-.5,.16)-.10*abs(2*q-1)**2,u); k=r*(1+kick*u**2+ridge*g(q-.5,.055)*sm(0,.25,u))*(1-flat*max(0,math.cos(p))**4)
                return tuple(C+Vector((x*math.cos(a)*math.sin(p)*k,math.sin(a)*(.35+.65*abs(math.sin(p)))*k*1.08,math.cos(a)**.35*math.cos(p)*k)))
            grid(name+'_'+s,f,nv,nu,mat,'pauldron_'+s,tuple(C-Vector((0,0,.05))),.010)
        for k in range(lames,0,-1): piece(f'lame{k}',.16+drop*k,.62+drop*k,(.160-.0065*k)*size,LAME,4,19,skirt+.03)
        piece('cop',-.95,.62,.164*size,MAIN,10,19,skirt)
def poleyns(MAIN,LAME,sides=SIDE):
    """Knee plates drawn out to a ridge, with a lame above and below."""
    for s,x in sides:
        lx=x*.108; both_={'thigh_'+s:.5,'calf_'+s:.5}
        for name,z0,z1,out,mat,skin in (('kneetop',.545,.625,.004,LAME,'thigh_'+s),('kneelow',.425,.500,.002,LAME,'calf_'+s),('knee',.462,.592,.014,MAIN,both_)):
            def f(u,v,z0=z0,z1=z1,out=out):
                a=lerp(-1.75,1.75,u); q=math.sin(math.pi*v); r=.082+out*(.4+q)+.026*g(a,.20)*(.35+q)*(out>.01)+.006*(1-q); return (lx+r*.94*math.sin(a),.022-r*1.02*math.cos(a),lerp(z0,z1,v)+(.018 if name!='kneelow' else -.018)*g(a,.35)*(2*v-1))
            grid(name+'_'+s,f,17,7 if name=='knee' else 4,mat,(lambda co,w=skin:w) if isinstance(skin,dict) else skin,(lx,.03,(z0+z1)/2),.008)
CALF=[(.10,.050,.058,.062,0,.062),(.15,.050,.055,.060,0,.062),(.22,.058,.063,.074,0,.058),(.34,.072,.074,.090,0,.052),(.44,.066,.074,.074,0,.045),(.50,.068,.076,.066,0,.040)]
FOOT=[(-.158,.004,.040),(-.150,.030,.075),(-.120,.046,.112),(-.085,.049,.128),(-.04,.050,.120),(.01,.054,.096),(.06,.059,.074),(.11,.054,.058),(.150,.036,.044),(.178,.016,.030),(.190,.003,.018)]
def foot_skin(s): return lambda co:{'foot_'+s:sm(-.10,-.02,co.y),'ball_'+s:1-sm(-.10,-.02,co.y)}
def foot_at(lx,y,a,grow=0,z=.016):
    """On the foot's surface: y along it, a from -pi/2 to pi/2 over the top."""
    w,h=keyed(FOOT,-y); c,q=math.cos(a),math.sin(a); return (lx+(w+grow)*math.copysign(abs(q)**.8,q),y,z+(max(.004,h-z)+grow)*max(0,c)**.75)
def boot(LEA,SOLE,s,x):
    """A leather foot on a thick, wider sole with a heel."""
    lx=x*.108; k=foot_skin(s); plate('foot_'+s,[[foot_at(lx,lerp(.156,-.188,i/11),lerp(-1.57,1.57,j/10)) for j in range(11)] for i in range(12)],LEA,k,(lx,-.02,.0),False,0)
    ring=[(.153,.020),(.140,.044),(.09,.056),(.02,.054),(-.05,.062),(-.11,.061),(-.155,.043),(-.190,.017)]; o=[(lx+x_,y) for y,x_ in ring]+[(lx-x_,y) for y,x_ in ring[::-1]]
    loft('sole_'+s,[[Vector((lx+(p-lx)*q,y,z+(.012 if -.06<y<.045 and z<.01 else 0))) for p,y in o] for z,q in ((0,.95),(.016,1.0),(.024,.96))],SOLE,k,35)
def sabatons(MAIN,LAME,LEA,sides=SIDE,point=.0):
    """Overlapping foot plates over a leather boot, each stepping up over the next towards a ridged toe."""
    for s,x in sides:
        lx=x*.108; k=foot_skin(s); boot(LEA,LEA,s,x)
        for n,(y0,y1) in enumerate(((.030,-.030),(-.008,-.066),(-.046,-.104),(-.084,-.142))):
            grid(f'sab{n}_{s}',lambda u,v,y0=y0,y1=y1,n=n:foot_at(lx,lerp(y0,y1,v)-.016*g(u-.5,.16)*v,lerp(-1.36,1.36,u),.006+.008*v+.010*g(u-.5,.07)),11,3,LAME if n%2 else MAIN,k,(lx,-.05,.0),.007)
        grid('toecap_'+s,lambda u,v:foot_at(lx,lerp(-.122,-.188-point,v),lerp(-1.45,1.45,u),(.009+.004*v)*(1-.55*v**6)+.010*g(u-.5,.07)*(1-v**4)),11,6,MAIN,k,(lx,-.12,.0),.007)
        grid('heel_'+s,lambda u,v:(lx+(.054-.002*v)*math.sin(a_:=lerp(-1.75,1.75,u)),.080+(.082-.022*v)*math.cos(a_),lerp(.030,.108+.016*g(a_,.5),v)),11,4,LAME,'foot_'+s,(lx,.05,.06),.007)
def greave(s,x,MAIN,LAME,LEA,flare=.012):
    """A shin plate drawn to a ridge, flaring over the ankle, buckled round a leather calf."""
    lx=x*.108; b='calf_'+s
    shell('calfskin_'+s,CALF,.105,.45,LEA,b,nz=6,nt=14,cx=lx,far=.11,lip=0,clear=.003)
    top=[(z,w+.007,f+.009,d+.007,o,y) for z,w,f,d,o,y in CALF]
    shell('greave_'+s,top,lambda t:.118-.022*g(t,.5),lambda t:.415+.045*g(t,.42),MAIN,b,nz=10,nt=19,a0=-1.55,a1=1.55,cx=lx,far=.11,clear=.013,lip=.009,extra=lambda t,v,z:.016*g(t,.17)+flare*(1-v)**5+.005*v**6)
    shell('anklelame_'+s,top,lambda t:.088-.012*g(t,.5),lambda t:.150,LAME,b,nz=3,nt=13,a0=-1.35,a1=1.35,cx=lx,far=.11,clear=.008,lip=.007,extra=lambda t,v,z:.012*g(t,.17)+.016*(1-v))
    for z in (.200,.335):
        shell('strap_'+s,[(q,w+.012,f+.022,d+.012,o,y) for q,w,f,d,o,y in CALF],z-.014,z+.014,LEA,b,nz=2,nt=16,a0=1.25,a1=math.tau-1.25,cx=lx,far=.11,clear=.011,lip=.006)
        q=keyed(CALF,z); lathe('buckle',[(.017,0),(.017,.007),(.009,.008),(.007,.004)],(lx+x*(q[0]+.018),q[4]-.012,z),(x,-.2,0),LAME,b,6)
def soft_boots(LEA,BIND,sides=SIDE,top=.43,turns=5,cuff=True):
    """Leather boots bound with strips of cloth, their tops turned down in a ragged cuff."""
    for s,x in sides:
        lx=x*.108; b='calf_'+s; boot(LEA,LEA,s,x); shell('calfskin_'+s,CALF,.075,top,LEA,b,nz=8,nt=16,cx=lx,far=.11,lip=0,clear=.004,extra=lambda t,v,z:.004*math.sin(v*17+t))
        for y0,y1 in ((-.012,-.044),(-.098,-.116)): grid('instep_'+s,lambda u,v:foot_at(lx,lerp(y0,y1,v)-.012*g(u-.5,.2),lerp(-1.42,1.42,u),.005),9,2,BIND if turns else LEA,foot_skin(s),(lx,-.05,.0),.005)
        if turns: wrapped('bind_'+s,[(z,w+.004,f+.004,d+.004,o,y) for z,w,f,d,o,y in CALF],.115,.335,turns,BIND,b,cx=lx,w=.019,n=int(turns*10),seed=x)
        if cuff: shell('bootcuff_'+s,[(z,w+.012,f+.012,d+.010,o,y) for z,w,f,d,o,y in CALF],lambda t:top-.075+.030*rag(t*4.1+x,.7),top+.005,LEA,b,nz=4,nt=18,cx=lx,far=.11,clear=.012,lip=.006,extra=lambda t,v,z:.020*(1-v))
def hang(name,mat,x0,x1,w0,w1,top,bottom,on,torn=.06,seed=1,nu=6,nv=16,lift=.012,out=.0,layer=0):
    """A strip of cloth lying on the chest and falling free below the belt; x0 to x1 is its middle line."""
    rows=[]; last=None
    for i in range(nv):
        v=i/(nv-1); row=[]
        for j in range(nu):
            q=j/(nu-1)*2-1; z=lerp(top,bottom+torn*abs(rag(j*1.7+seed,.9)),v); x=lerp(x0,x1,v)+q*lerp(w0,w1,v); h=on.ray_cast(Vector((x,-1,z)),Vector((0,1,0)),1.15); y=h[0].y-lift if h[0] else (rows[-1][j][1] if rows else -.1)
            if rows: y=min(y,rows[-1][j][1]+(.22*(rows[-1][j][2]-z) if z>1.06 else -out/nv))
            row.append((x,y+.007*math.sin(j*2.1+v*5+seed)*sm(0,.4,v)-layer*.006,z))
        rows.append(row)
    return plate(name,rows[::-1],mat,lambda co:core_skin(co) if co.z>1.0 else tab_skin(co),(0,.1,(top+bottom)/2),False,0)
def cuff_plugs(mat,r=.050,sides=SIDE):
    """Closes gauntlets that a hard-bent wrist would otherwise show to be empty."""
    for s,x in sides:
        a=Vector(J['lowerarm_'+s]); b=Vector(J['hand_'+s]); d=(b-a).normalized(); c=a+d*((x*.690-a.x)/d.x); lathe('plug_'+s,[(r,-.004),(r*.9,.010)],c,d,mat,'hand_'+s,12)
def surface(parts):
    """A lookup of what has been built so far, for laying things on top of it."""
    V=[];F=[]
    for o in PARTS:
        if o.name.split('.')[0].rsplit('_',1)[0] in parts or o.name.split('.')[0] in parts: b=len(V); V+=[v.co.copy() for v in o.data.vertices]; F+=[[i+b for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(V,F)
def drape(name,on,inner,outer,mat,skin,centre=(0,.03),nr=8,nt=44,lift=.014,floor=1.20,smooths=2):
    """A collar laid over `on`, from radius `inner` to outer(angle), as seen from above. Returns its points for fur to grow on."""
    P=np.zeros((nr,nt,3))
    for j in range(nt):
        th=j/nt*math.tau; last=None
        for i in range(nr):
            r=lerp(inner,outer(th),i/(nr-1)); x=centre[0]+r*math.sin(th); y=centre[1]-r*math.cos(th); h=on.ray_cast(Vector((x,y,1.72)),Vector((0,0,-1)),.7); z=h[0].z+lift if h[0] else (last or 1.5)-.035
            z=max(floor,min(z,1.60)); 
            if last: z=min(last+.012,max(z,last-.085))
            P[i,j]=(x,y,z); last=z
    Z=smooth(P[...,2],smooths,True); P[...,2]=np.maximum(Z,P[...,2]-.004); plate(name,P,mat,skin,(centre[0],centre[1],1.2),True,0); return P
def pelt(name,P,mat,skin,seed=1,length=.10,width=.020,per=2,start=1,wild=.22):
    """Locks of fur rooted on a draped collar, lying outwards and down."""
    rnd=random.Random(seed); nr,nt=P.shape[:2]; V=[];F=[];U=[];T=[]
    for i in range(start,nr):
        for h in range(nt*per):
            j=h//per; f=h%per/per+rnd.uniform(-.3,.3)/per; back=rnd.uniform(0,.8); A=Vector(P[i,j]).lerp(Vector(P[i,(j+1)%nt]),f); B=Vector(P[i-1,j]).lerp(Vector(P[i-1,(j+1)%nt]),f); p=A.lerp(B,back); out=(Vector(P[i,j])-Vector(P[i-1,j])).normalized(); across=(Vector(P[i,(j+1)%nt])-Vector(P[i,j-1])).normalized(); n=across.cross(out); n=n if n.z>0 or n.dot(out)>0 else -n
            L=length*rnd.uniform(.65,1.35)*(1.15 if i==nr-1 else 1); W_=width*rnd.uniform(.7,1.2); d=(out+n*rnd.uniform(.02,.24)+across*rnd.uniform(-wild,wild)).normalized(); e=(d+Vector((0,0,-1))*rnd.uniform(.55,1.2)).normalized(); b=len(V)
            q=p-n*.006; m=q+d*L*.5; tip=m+e*L*.55
            for c,k in ((q,1),(m,.78)): V+=[c-across*W_*.5*k,c+n*W_*.42*k,c+across*W_*.5*k]
            V.append(tip)
            for k in range(2): F.append([b+k,b+k+1,b+k+4,b+k+3]); U.append([(k*W_*.7,0),((k+1)*W_*.7,0),((k+1)*W_*.7,L*.5),(k*W_*.7,L*.5)]); T.append([0,0,.5,.5])
            for k in range(2): F.append([b+3+k,b+4+k,b+6]); U.append([(k*W_*.7,L*.5),((k+1)*W_*.7,L*.5),(W_*.7,L)]); T.append([.5,.5,1])
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V],[],F); u=me.uv_layers.new(name='UV'); a=me.uv_layers.new(name='DA'); b_=me.uv_layers.new(name='DB'); k=0
    for us,ts in zip(U,T):
        for uv,t in zip(us,ts): u.data[k].uv=uv; a.data[k].uv=(t,.05); b_.data[k].uv=(.05,.05); k+=1
    return finish(name,me,mat,skin,75)
def shreds(name,mat,skin,panels,top,seed,half=(.205,.345),depth=(.150,.215,.13),drop=.035,nu=9,nv=17,fold=1.0):
    """A cloak torn into overlapping lengths. panels: (centre -1..1, half width, hem height, layer)."""
    for n,(u0,w,hem,layer) in enumerate(panels):
        end=[hem+.07*abs(rag(j*.9+n*2.3+seed,.3))+.20*max(0,rag(j*2.7+n+seed,1.7)-.05) for j in range(nu)]; drift=.10*math.sin(seed+n*2.4); P=[]
        for i in range(nv):
            v=i/(nv-1); row=[]
            for j in range(nu):
                q=j/(nu-1)*2-1; u=u0+q*w*(1-.55*v**2.4)+drift*v*v; z=lerp(top-drop*u*u,end[j],v**1.05); hw=lerp(half[0],half[1],v**.8); a=u*lerp(1.45,1.15,v)
                f=fold*(.010+.040*v)*(math.sin(u*13+seed+.9*math.sin(v*3))+.5*math.sin(u*25+2+v*2)); d=lerp(depth[0],depth[1],sm(0,.2,v))+depth[2]*v*v+layer*(.012+.020*v)-.045*abs(q)**3*v*(1 if layer else 0)
                row.append((hw*math.sin(a)*1.05+f*.35*math.sin(a),.035+d*math.cos(a)*.92+f*math.cos(a),z))
            P.append(row)
        plate(f'{name}{n}',P[::-1],mat,skin,(0,-.3,.8),False,0)
def strap(name,path,w,mat,skin,n=14,buckle=None,lift=.010,centre=(0,.03,1.25)):
    """A flat band pulled tight round the body along path(t); its points are pushed off the surface it crosses."""
    P=[Vector(path(i/(n-1))) for i in range(n)]; rows=[]; C=Vector(centre)
    for i,p in enumerate(P):
        d=(P[min(n-1,i+1)]-P[max(0,i-1)]).normalized(); o=(p-Vector((C.x,C.y,p.z))).normalized(); a=d.cross(o).normalized(); rows.append([p+a*w*k+o*lift*(1-.5*abs(k)) for k in (-1,0,1)])
    plate(name,rows,mat,skin,centre,False,.006)
    if buckle: k=n//2; o=(P[k]-Vector((C.x,C.y,P[k].z))).normalized(); lathe('buckle',[(w*1.15,.004),(w*1.15,.014),(w*.7,.014),(w*.6,.008)],P[k]+o*.004,o,buckle,skin,8)
def wrapped(name,sec,z0,z1,turns,mat,skin,cx=0,w=.024,n=None,tilt=.012,seed=0,a0=0):
    """Strips of cloth wound round a limb."""
    n=n or int(turns*12); rows=[]
    for i in range(n+1):
        a=a0+i/n*turns*math.tau; z=lerp(z0,z1,i/n)+tilt*math.sin(a+seed); q=keyed(sec,z); d=(math.sin(a),-math.cos(a)); dep=q[1] if d[1]<0 else q[2]; r=1/((abs(d[0])/q[0])**2+(abs(d[1])/dep)**2)**.5+.004+.003*math.sin(i*2.3+seed); oy=q[4] if len(q)>4 else 0
        rows.append([(cx+d[0]*(r+(.004 if k==0 else 0)),oy+d[1]*(r+(.004 if k==0 else 0)),z+k*w) for k in (-1,0,1)])
    return plate(name,rows,mat,skin,lambda P:P.reshape(-1,3).mean(0),False,0)
def pouch(c,size,mat,skin,out=(0,-1,0)):
    c=Vector(c); o=Vector(out).normalized(); a=Vector((0,0,1)).cross(o).normalized(); w,h,d=size
    def at_(x,y,z): return c+a*x*w+o*y*d+Vector((0,0,z*h))
    loft('pouch',[[at_(x*k,y*l,z) for x,y in ((-1,0),(1,0),(1.0,.8),(.5,1.05),(-.5,1.05),(-1,.8))] for z,k,l in ((-1,.72,.7),(-.8,1,1.12),(.1,1,1),(.75,.86,.66))],mat,skin,40)
    loft('flap',[[at_(x*1.06,y,z+.06*(y>.5)) for x,y in ((-1,-.05),(1,-.05),(1,.92+k),(-1,.92+k))] for z,k in ((.05,.34),(.45,.28),(.82,-.02))],mat,skin,40)
def chain(pts,mat,skin,link=.030,r=.0052,sag=0.0):
    """Links along a polyline; sag drops each span's middle."""
    P=[Vector(p) for p in pts]
    if sag: Q=[]; [Q.extend([a.lerp(b,t)-Vector((0,0,sag*4*t*(1-t))) for t in [k/6 for k in range(6)]]) for a,b in zip(P,P[1:])]; P=Q+[P[-1]]
    L=[0]
    for a,b in zip(P,P[1:]): L.append(L[-1]+(b-a).length)
    def pos(s): i=max(k for k in range(len(L)-1) if L[k]<=s); return P[i].lerp(P[i+1],(s-L[i])/(L[i+1]-L[i]))
    for k in range(int(L[-1]/link)):
        s=(k+.5)*link; c=pos(s); d=(pos(min(L[-1]-1e-4,s+.01))-pos(max(0,s-.01))).normalized(); a=d.orthogonal(); a=Quaternion(d,k*math.pi/2+.6)@a; b=d.cross(a); rows=[]
        for q in range(8): t=q/8*math.tau; o=c+d*math.cos(t)*link*.72+a*math.sin(t)*link*.40; n1=(d*math.cos(t)+a*math.sin(t)).normalized(); rows.append([o+n1*r*math.cos(w)+b*r*math.sin(w) for w in (0,math.tau/4,math.tau/2,math.tau*.75)])
        plain('link',[p for R in rows for p in R],[[i*4+j,i*4+(j+1)%4,((i+1)%8)*4+(j+1)%4,((i+1)%8)*4+j] for i in range(8) for j in range(4)],mat,skin,angle=80)
