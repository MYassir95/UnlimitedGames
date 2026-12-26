"""Robes shared by the Arcanist and the cultists: skirt, bodice, bell sleeves, the CC0 hood and a cape."""
def core_skin(co):
    """Pelvis to chest in one smooth ramp, so stacked garments bend together."""
    pts=[('pelvis',.97),('spine_01',1.08),('spine_02',1.20),('spine_03',1.36)]; z=co.z
    if z<=pts[0][1]: return {'pelvis':1}
    for (n,a),(m,b) in zip(pts,pts[1:]):
        if z<=b: t=sm(a,b,z); return {n:1-t,m:t}
    return {'spine_03':1}
waist_skin=chest_skin=core_skin
def leg_skin(co):
    if co.z>.99: return core_skin(co)
    d=sm(.99,.62,co.z)*.9; c=sm(.62,.20,co.z)*.5; l=sm(-.13,.13,co.x); return {'pelvis':1-d,'thigh_l':d*l*(1-c),'thigh_r':d*(1-l)*(1-c),'calf_l':d*l*c,'calf_r':d*(1-l)*c}
BUST=[(1.02,.158,.128,.125),(1.10,.156,.134,.120),(1.22,.176,.160,.134),(1.32,.198,.172,.150),(1.40,.206,.162,.158),(1.46,.196,.136,.152),(1.52,.140,.104,.126),(1.56,.105,.092,.104)]
def robe(mat,hem=.05,wide=1.0,torn=.0,open_=None,nt=64,folds=13,seed=.0,lining=None):
    """A long skirt; open_ leaves a gap of that half-angle at the front."""
    R=[(0,.300,.270,.305),(.25,.268,.236,.268),(.55,.232,.200,.220),(.80,.208,.178,.186),(.98,.180,.150,.158),(1.06,.160,.132,.130)]; R=[(z,w*(1+(wide-1)*(1.06-z)),f*(1+(wide-1)*(1.06-z)),b*(1+(wide-1)*(1.06-z))) for z,w,f,b in R]
    lo=lambda t:hem+torn*max(0,rag(t*3.1+seed,.6))+.4*torn*abs(rag(t*7+seed,1.4)); fold=lambda t,v,z:(.004+.024*(1-v))*(math.sin(t*folds+seed+.7*math.sin(z*5))+.4*math.sin(t*(folds*2-3)+z*3+seed))
    k=dict(nz=20,nt=nt,extra=fold,lip=0,far=.02,clear=.0,check=False)
    return shell('skirt',R,lo,1.06,mat,leg_skin,**k) if open_ is None else shell('skirt',R,lo,1.06,mat,leg_skin,a0=open_-math.tau/2+math.pi,a1=math.tau/2-open_+math.pi,**k)
def bodice(mat,nt=40): return shell('bodice',BUST,1.0,1.545,mat,chest_skin,nz=15,nt=nt,extra=lambda t,v,z:.004*math.sin(t*9+z*22)+.003*math.sin(t*4-z*31),lip=0,far=.22)
def sleeves(mat,lining,bell=.10,x0=.15,x1=.74,droop=.13,torn=.0,nt=24,crease=.0):
    """Bell sleeves; crease adds slanting folds that gather at the elbow, so they do not look blown up."""
    for s,x in SIDE:
        def flare(t,a,x=x): return .010+.022*(1-t)*g(a,1.2)+bell*sm(.35,1,t)**1.6*(.42+.58*(.5-.5*math.cos(a)))+.006*math.sin(a*6+t*9)*(.3+t)-crease*(1+.9*math.sin(a*3+t*13+x)+.6*math.sin(a*5-t*21))*sm(.0,.15,t)*(1-.4*t)
        def skin(co,s=s): 
            q=abs(co.x); u=sm(.42,.52,q); h=sm(.64,.76,q)*.25; c=1-sm(.17,.27,q); return {'clavicle_'+s:c*.6,'spine_03':c*.4,'upperarm_'+s:(1-c)*(1-u),'lowerarm_'+s:u*(1-h),'hand_'+s:u*h}
        o=arm('sleeve_'+s,x,x0,x1,.055,mat,skin,16,nt,.012,flare)
        for v in o.data.vertices:   # the open end hangs lower than the wrist
            t=sm(.45,x1,abs(v.co.x)); d=max(0,1.44-v.co.z)/.15; v.co.z-=droop*t*t*min(1,d); v.co.x+=x*(.03*t*min(1,d)-torn*t*t*max(0,rag(v.co.z*31,v.co.y*17)))
def cc0_hood(mat,ratio=.8,grow=1.0,move=None):
    c=Vector((0,.02,1.62)); return imported(OUTFIT+'Male_Ranger_Head_Hood.gltf',mat,ratio,True,move=lambda p:(move(p) if move else p) if grow==1 else c+(p-c)*grow)
def back_cape(mat,hemz=.20,torn=.12,top=1.50,wide=(.200,.330),nu=48,nv=20,seed=.0,push=0):
    hem=[hemz+.5*torn*abs(rag(j*.41,.3+seed))+torn*max(0,rag(j*1.9,1.7+seed)-.35) for j in range(nu)]; P=[]
    for i in range(nv):
        v=i/(nv-1); row=[]
        for j in range(nu):
            u=j/(nu-1)*2-1; z=lerp(top-.035*abs(u)**2,hem[j],v**1.05); halfw=lerp(*wide,v**.8); ang=u*lerp(1.45,1.15,v); fold=(.008+.034*v)*(math.sin(u*15+.8*math.sin(v*3)+seed)+.45*math.sin(u*27+2+v*2)); depth=lerp(.150+push,.215+push,sm(0,.2,v))+.13*v*v
            row.append((halfw*math.sin(ang)*1.05+fold*.35*math.sin(ang),.035+depth*math.cos(ang)*.92+fold*math.cos(ang),z))
        P.append(row)
    return plate('cape',P[::-1],mat,capew,(0,-.3,.8),False,0)
def shoulder_skin(co):
    q=sm(.16,.34,abs(co.x)); s='l' if co.x>0 else 'r'; return {'spine_03':1-q*.85,'clavicle_'+s:q*.35,'pauldron_'+s:q*.5}
def mantle(mat,rows,drop,front=.70,nr=12,nc=56,wave=.006,top=.026,lift=.05):
    """A round shoulder cape kept outside the chest; drop(u, th) cuts the hem."""
    P=[]
    for i in range(nr):
        t=i/(nr-1); row=[]
        for j in range(nc):
            th=j/nc*math.tau; r,z=keyed(rows,t); z-=sm(.5,1,t)*drop(j/nc,th); r+=wave*math.sin(th*16)*t; f=.5+.5*math.cos(th); sx,sy=(1.10+.05*t)*math.sin(th),-(lerp(.84,front,f))*math.cos(th); d=Vector((sx,sy,0)); h=ray((0,top,z),d,.3) or 0; k=max(r*d.length,(h+lift) if abs(sx)<.75 else 0); d.normalize()
            row.append((d.x*k,top+d.y*k,z))
        P.append(row)
    return plate('mantle',P[::-1],mat,shoulder_skin,(0,0,1.3),True,0)
def tab_skin(co): t=max(0,min(1,(1.0-co.z)/.50)); return {'pelvis':1-min(1,t*2),'tab_1':min(1,t*2)-max(0,t*2-1),'tab_2':max(0,t*2-1)}
def front_cloth(name,mat,half=(.082,.10),hemz=.36,torn=.06,y=-.185,top=1.045,nu=13,seed=.9):
    hem=[hemz+torn*abs(rag(j*.8,seed)) for j in range(nu)]
    P=[[((half[0]+(half[1]-half[0])*v)*(j/(nu-1)*2-1),y-.035*sm(0,.3,v)-.03*v+.010*math.sin(j*1.1+v*2)*v,lerp(top,hem[j],v)) for j in range(nu)] for v in [i/13 for i in range(14)]]
    return plate(name,P[::-1],mat,tab_skin,(0,.1,.75),False,0)
def rags(name,mat,sec,z0,z1,skin,torn,seed,nt=40,nz=8,extra=None,**k):
    """A torn hanging shell of cloth."""
    return shell(name,sec,lambda t:z0+torn*max(0,rag(t*5.3+seed,.4))+.4*torn*abs(rag(t*9+seed,1.1)),z1,mat,skin,nz=nz,nt=nt,check=False,lip=0,extra=lambda t,v,z:.008*(1.3-v)*math.sin(t*9+seed+z*9)+(extra(t,v,z) if extra else 0),**k)
