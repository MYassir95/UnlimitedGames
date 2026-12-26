"""The undead body: a CC0 skeleton moved bone by bone onto our rig, with fists that close on a grip, and a CC0 skull."""
run('robe.py')
OGA=WORK+'oga/'
def bone_mat(name='bone',base=(.33,.265,.165),stain=(.055,.034,.018),dark=(.012,.009,.007),old=.5):
    s=Sh(name); big=s.noise(6,5,.6); mid=s.noise(30,5,.65); grain=s.noise(1,4,.6,vec=scaled(s,(160,160,160))); cr=s.ramp(s.noise(1,3,.6,vec=scaled(s,(55,55,55)),dist=1.2),.485,.5); cr=s.math('MULTIPLY',cr,s.ramp(s.noise(1,3,.6,vec=scaled(s,(55,55,55)),dist=1.2),.5,.515,1,0))
    c=s.mix(s.ramp(big,.3,.7),[x*.62 for x in base],[x*1.25 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(grain,.45,.7),.3),c,[x*.45 for x in base])
    c=s.mix(s.math('MULTIPLY',s.ramp(s.math('ADD',s.math('MULTIPLY',big,.5),s.math('MULTIPLY',mid,.5)),.44,.62),old),c,stain); c=s.mix(s.math('MULTIPLY',cr,.8),c,dark)
    c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.035),.25,.95,1,0),.88),c,dark); c=s.mix(s.math('MULTIPLY',s.worn(.004),.4),c,[min(1,x*1.9) for x in base])
    return s.done(c,s.math('ADD',.58,s.math('MULTIPLY',mid,.25)),0.0,s.math('SUBTRACT',s.math('ADD',s.math('MULTIPLY',mid,.9),s.math('MULTIPLY',grain,.3)),s.math('MULTIPLY',cr,.7)),.7,.0022,bevel=.0015)
def flesh_mat(name='flesh',base=(.052,.022,.016)):
    s=Sh(name); f=s.noise(1,5,.65,vec=scaled(s,(45,45,16)),dist=1.5); big=s.noise(9,4); c=s.mix(s.ramp(f,.35,.65),[x*.35 for x in base],[x*1.5 for x in base]); c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.05),.3,.95,1,0),.85),c,(.006,.004,.003))
    return s.done(c,s.math('ADD',.5,s.math('MULTIPLY',big,.3)),0.0,f,.6,.003)
KB=.0087
def rounded(o):
    o.data.set_sharp_from_angle(angle=math.radians(75))
def load_bones():
    with bpy.data.libraries.load(OGA+'fgc_skeleton.blend') as (a,b): b.objects=[n for n in a.objects if n.startswith('BONES_') and not n.endswith('.R') and n!='BONES_HEAD']
    G={}
    for o in b.objects:
        ns=[g.name for g in o.vertex_groups]; own=[]
        for v in o.data.vertices: own.append(ns[max(v.groups,key=lambda g:g.weight).group] if len(v.groups) else ns[0])
        F={}
        for p in o.data.polygons: F.setdefault(own[p.vertices[0]],[]).append(list(p.vertices))
        for n,fs in F.items():
            ids=sorted({i for f in fs for i in f}); m={k:i for i,k in enumerate(ids)}; G[n]=([o.data.vertices[k].co.copy() for k in ids],[[m[k] for k in f] for f in fs])
    return G
SRC=load_bones(); gl=lambda p:Vector((p.x*KB,p.y*KB+.018,p.z*KB+1.7139))
def seg(names,a,b,A,B,thick=1.0,twist=0,skin=None):
    """Carries bones lying along a-b (source units) onto A-B (metres)."""
    a,b,A,B=map(Vector,(a,b,A,B)); d=b-a; D=B-A; q=d.rotation_difference(D); t=Quaternion(D.normalized(),twist); u=d.normalized(); out={}
    for n in names:
        V=[]
        for p in SRC[n][0]:
            r=p-a; k=r.dot(u); s=r-u*k; V.append(A+D*(k/d.length)+t@(q@(s*KB*thick)))
        out[n]=V
    return out
def both(name,V,F,mat,skin,ratio=None,smooth_=0):
    """A left-hand part and its mirror image."""
    for s,x in SIDE:
        o=mesh_part(name+'_'+s,[Vector((x*p.x,p.y,p.z)) for p in V],F if x>0 else [f[::-1] for f in F],None,mat,skin if isinstance(skin,str) and skin[-2:] not in('_l',) else ((lambda co,s=s:{k.replace('_l','_'+s):w for k,w in skin(Vector((abs(co.x),co.y,co.z))).items()}) if callable(skin) else skin[:-1]+s),None,True)
        for kind,v in (('SUBSURF',smooth_),('DECIMATE',ratio)):
            if v:
                md=o.modifiers.new('d',kind)
                if kind=='SUBSURF': md.levels=v
                else: md.ratio=v
                bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); o.select_set(False)
        rounded(o)
def merge(names,pos):
    V=[];F=[]
    for n in names: b=len(V); V+=pos[n]; F+=[[i+b for i in f] for f in SRC[n][1]]
    return V,F
def curled(pos,deg):
    """Closes the fingers around a bar running front to back under the palm."""
    for f in ('INDEX','MID','RING','PINKY'):
        ch=[f'FING_{f}_{k}.L' for k in 'ABC']
        for i,n in enumerate(ch):
            lo=min(pos[n],key=lambda p:p.x if i==0 else 1e9) if i==0 else None
            P=pos[n]
            if i==0: x0=min(p.x for p in P); near=[p for p in P if p.x<x0+.012]
            else: q=pos[ch[i-1]]; c=sum(q,Vector())/len(q); near=sorted(P,key=lambda p:(p-c).length)[:6]
            piv=sum(near,Vector())/len(near); R=Matrix.Rotation(math.radians(deg[i]),3,'Y')
            for m in ch[i:]: pos[m]=[piv+R@(p-piv) for p in pos[m]]
    th=['THUMB_PALM.L','FING_THUMB_A.L','FING_THUMB_B.L']
    for i,(n,R) in enumerate(((th[0],Matrix.Rotation(math.radians(48),3,'X')),(th[1],Matrix.Rotation(math.radians(30),3,'Y')),(th[2],Matrix.Rotation(math.radians(30),3,'Y')))):
        c=sum(pos['HAND.L' if i==0 else th[i-1]],Vector())/len(pos['HAND.L' if i==0 else th[i-1]]); near=sorted(pos[n],key=lambda p:(p-c).length)[:6]; piv=sum(near,Vector())/6
        for m in th[i:]: pos[m]=[piv+R@(p-piv) for p in pos[m]]
    return pos
def skeleton(mat,thick=1.4,flesh=None,hands=True,feet=True,legs=True,arms=True,chest_=True):
    J_=lambda n:J[n]
    spine=[n for n in SRC if n.startswith('VERT')]; ribs=[n for n in SRC if n.startswith('RIB') or n=='STERNUM']
    def body_(name,names,ratio,k=1.0):
        pos={}
        for n in names:
            c=sum(SRC[n][0],Vector())/len(SRC[n][0]); pos[n]=[gl(c+(p-c)*k) for p in SRC[n][0]]
        V,F=merge(names,pos); return mesh_part(name,V,F,None,mat,lambda co:core_skin(co) if co.z<1.53 else {'neck_01':1-sm(1.56,1.63,co.z),'Head':sm(1.56,1.63,co.z)},ratio,True); rounded(PARTS[-1])
    body_('spine',spine if chest_ else [n for n in spine if n[10] in 'CL'],.26,1.12)
    if chest_: body_('ribs',ribs,.75)
    body_('pelvis',['PELVIS'],.55)
    sh=Vector((.212,.055,1.462)); el=Vector((.463,.072,1.452)); wr=Vector((.706,.072,1.452))
    pos={}
    def girdle(n,f): pos[n]=[f(gl(p)) for p in SRC[n][0]]
    if chest_: girdle('CLAVICLE.L',lambda p:Vector((p.x*1.17,p.y,p.z+.0))); girdle('SCAPULA.L',lambda p:Vector((p.x+.028,p.y+.012,p.z)))
    if chest_: both('girdle',*merge(['CLAVICLE.L','SCAPULA.L'],pos),mat,lambda co:{'spine_03':.45,'clavicle_l':.55})
    if arms:
        pos.update(seg(['HUMERUS.L'],(20.6,3.4,-27.5),(26.3,2.5,-60.5),sh,el,thick)); both('humerus',*merge(['HUMERUS.L'],pos),mat,'upperarm_l',None,1)
        pos.update(seg(['RADIUS.L','ULNA.L'],(24.6,3.6,-60.5),(36.3,-1.6,-88.8),el,wr,thick,math.pi/2)); both('forearm',*merge(['RADIUS.L','ULNA.L'],pos),mat,'lowerarm_l',None,1)
    if hands:
        hn=[n for n in SRC if n.startswith(('HAND','FING','PINKY_PALM','THUMB_PALM'))]
        pos.update(seg(hn,(36.3,-1.6,-88.8),(39.4,-4.0,-101),wr,(.806,.066,1.446),1.28,math.pi/2)); curled(pos,(62,72,58)); both('hand',*merge(hn,pos),mat,'hand_l',.5)
    if legs:
        pos.update(seg(['FEMUR.L'],(17.2,-.8,-84.5),(6.6,.8,-135),(.146,.032,.985),(.112,.030,.535),thick)); both('femur',*merge(['FEMUR.L'],pos),mat,'thigh_l',None,1)
        pos.update(seg(['TIBIA.L'],(6.6,.4,-134),(6.0,4.6,-182),(.112,.030,.527),(.114,.072,.112),thick)); both('tibia',*merge(['TIBIA.L'],pos),mat,'calf_l',.45,1)
    if feet:
        fn=[n for n in SRC if n.startswith(('FOOT','TOE'))]
        for n in fn: pos[n]=[Vector(((p.x-6)*KB*1.35+.114,(p.y-5)*KB*1.12+.072,(p.z+197)*KB*1.0)) for p in SRC[n][0]]
        both('foot',*merge(fn,pos),mat,lambda co:{'foot_l':sm(-.07,-.03,co.y),'ball_l':1-sm(-.07,-.03,co.y)},.5)
    if flesh:
        shell('viscera',[(1.12,.045,.035,.05),(1.18,.085,.060,.050),(1.28,.112,.088,.065),(1.38,.098,.070,.080),(1.45,.062,.030,.070),(1.51,.036,.012,.055),(1.54,.004,.004,.004)],1.10,1.54,flesh,core_skin,nz=10,nt=18,check=False,lip=0,extra=lambda t,v,z:.006*math.sin(t*7+z*30))
        shell('gut',[(.96,.075,.050,.060),(1.04,.050,.040,.055),(1.12,.052,.040,.055),(1.18,.07,.05,.05)],.96,1.16,flesh,core_skin,nz=6,nt=14,check=False,lip=0,extra=lambda t,v,z:.007*math.sin(t*5+z*40))
        shell('sinew',[(1.50,.040,.034,.030,0,.045),(1.57,.026,.026,.026,0,.045),(1.66,.034,.030,.030,0,.040)],1.50,1.66,flesh,lambda co:{'neck_01':1-sm(1.56,1.63,co.z),'Head':sm(1.56,1.63,co.z)},nz=5,nt=10,check=False,lip=0,extra=lambda t,v,z:.005*math.sin(t*5))
SKULL_S=.086; SKULL=Vector((0,.012,1.742))
def skull_at(p): return Vector((p[0]*SKULL_S,-p[2]*SKULL_S,p[1]*SKULL_S))+SKULL
def skull(value=.52,sat=.8,tint=(.16,.11,.06),amount=.3,ratio=.5,grime=.8,low=0,high=9,back=9):
    V=[];T=[];F=[];uv=[]
    for l in open(OGA+'skull/skull-obj/skull-Low4K.obj'):
        q=l.split()
        if not q: continue
        if q[0]=='v': V.append(skull_at(tuple(map(float,q[1:4]))))
        elif q[0]=='vt': T.append((float(q[1]),float(q[2])))
        elif q[0]=='f':
            c=[tuple(int(k or 0) for k in w.split('/')[:2]) for w in q[1:]]; F.append([k[0]-1 for k in c]); uv+=[T[k[1]-1] for k in c]
    keep=[k for k,f in enumerate(F) if low<sum(V[i].z for i in f)/len(f)<high and sum(V[i].y for i in f)/len(f)<back]; at_=[0]
    for f in F: at_.append(at_[-1]+len(f))
    uv=[q for k in keep for q in uv[at_[k]:at_[k+1]]]; F=[F[k] for k in keep]; ids=sorted({i for f in F for i in f}); m={k:i for i,k in enumerate(ids)}; V=[V[k] for k in ids]; F=[[m[i] for i in f] for f in F]
    D=OGA+'skull/skull-obj/'; m=pictured('skull',D+'Skull-Low.png',D+'Skull-Low-normal.png',.6,grade=tone(value,sat,tint,amount),grime=grime,dirt=(.045,.028,.015))
    return mesh_part('skull',V,F,uv,m,'Head',ratio)
def eyes(col,x=.031,y=-.055,z=1.737,r=.0115,name='glow_eyes'):
    m=flat(name,col,.4)
    for s in (-1,1): lathe('eye',[(r*.7,-r*.6),(r,0),(r*.7,r*.6),(.001,r)],(s*x,y,z),(s*.12,-1,0),m,'Head',8)
def rags(name,mat,sec,z0,z1,skin,torn,seed,nt=40,nz=8,extra=None,**k):
    """A torn hanging shell of cloth."""
    return shell(name,sec,lambda t:z0+torn*max(0,rag(t*5.3+seed,.4))+.4*torn*abs(rag(t*9+seed,1.1)),z1,mat,skin,nz=nz,nt=nt,check=False,lip=0,extra=lambda t,v,z:.008*(1.3-v)*math.sin(t*9+seed+z*9)+(extra(t,v,z) if extra else 0),**k)
def rock(name,c,size,mat,skin,seed,cuts=11,sub=2,rot=0):
    """A boulder: a sphere flattened by random planes."""
    import bmesh
    rnd=random.Random(seed); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=1); P=[]
    for _ in range(cuts):
        n=Vector((rnd.gauss(0,1),rnd.gauss(0,1),rnd.gauss(0,1))).normalized(); P.append((n,rnd.uniform(.58,.86)))
    R=Matrix.Rotation(rot,3,'Y'); V=[]
    for v in bm.verts:
        p=v.co.copy()
        for n,d in P:
            k=p.dot(n)-d
            if k>0: p-=n*k
        V.append(Vector(c)+R@Vector((p.x*size[0],p.y*size[1],p.z*size[2])))
    F=[[v.index for v in f.verts] for f in bm.faces]; bm.free(); return plain(name,V,F,mat,skin,angle=24)
