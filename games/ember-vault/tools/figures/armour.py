"""Plate armour pieces shared by the Warden and the armoured undead. Each takes its main and secondary metal."""
TORSO=[(1.05,.150,.120,.112),(1.10,.142,.120,.108),(1.15,.145,.132,.112),(1.22,.162,.152,.124),(1.30,.182,.170,.142),(1.38,.192,.166,.152),(1.44,.186,.142,.150),(1.49,.158,.108,.132),(1.535,.112,.082,.104)]
def chest(co): t=sm(1.10,1.30,co.z); return {'spine_03':.15+.85*t,'spine_02':.85*(1-t)}
hip=[(.84,.205,.185,.185),(.92,.196,.172,.176),(1.0,.176,.150,.156),(1.06,.156,.134,.132),(1.11,.150,.128,.122)]
def waist(co): t=sm(.93,1.10,co.z); return {'pelvis':1-t*.8,'spine_01':.8*t}
def cuirass(STEEL):
    shell('cuirass',TORSO,1.10,lambda t:1.515+.02*(1-math.cos(t)) *.5,STEEL,chest,nz=15,nt=44,extra=lambda t,v,z:.013*g(t,.16)*sm(1.12,1.25,z)*(1-sm(1.40,1.5,z)),far=.2)
    low=[(z,w+.007,f+.010,b+.007) for z,w,f,b in TORSO]
    shell('plackart',low,1.085,lambda t:1.185+.115*g(t,.42)+.05*g(abs(t)-math.pi,.5),STEEL,chest,nz=9,nt=44,check=False,extra=lambda t,v,z:.013*g(t,.16)+.0035*math.cos(t*14)*g(t,1.2)*v)
def faulds(STEEL,PLAIN):
    for k,(a,b) in enumerate([(1.03,1.105),(.972,1.052),(.905,.995)]):
        shell(f'fauld{k}',[(z,w+.004*k+.004,f+.004*k+.004,bk+.004*k+.004) for z,w,f,bk in hip],a,b,STEEL if k==2 else PLAIN,waist,nz=5,nt=36,extra=lambda t,v,z:.010*(1-v)+.008*g(t,.14))
def belts(LEA):
    belt=[(z,w+.018,f+.020,b+.016) for z,w,f,b in hip]
    shell('belt',belt,1.045,1.092,LEA,waist,nz=3,nt=32,check=False,lip=.006)
    shell('belt2',[(z,w+.03,f+.03,b+.026) for z,w,f,b in hip],lambda t:.985-.05*math.sin(t),lambda t:1.02-.05*math.sin(t),LEA,waist,nz=3,nt=32,check=False,lip=.006)
def mail_skirt(MAIL):
    def skirt(co):
        d=sm(1.0,.66,co.z)*.92; l=sm(-.07,.07,co.x); return {'pelvis':1-d,'thigh_l':d*l,'thigh_r':d*(1-l)}
    shell('mailskirt',[(.62,.235,.185,.200),(.72,.222,.178,.190),(.85,.200,.165,.176),(1.0,.170,.140,.150)],lambda t:.66+.012*math.sin(t*9),1.0,MAIL,skirt,nz=9,nt=48,lip=0,extra=lambda t,v,z:.010*math.sin(t*11)*(1-v))
def shoulders(STEEL,PLAIN,sides=SIDE,size=1.0,flare=.16):
    for s,x in sides:
        pa='pauldron_'+s; C=(x*.222,.035,1.418)
        for k,(p,sc,ps) in enumerate([((1.10,1.62),.955,1.02),((.78,1.30),.985,1.08)]):
            dome(f'lame{k}_{s}',C,(.150*sc*size,.152*sc*size,.150*sc*size),(0,0,1),(x,0,0),p,ps,PLAIN,pa,nu=5,nv=14,shape=lambda u,v:.03*u)
        dome('cop_'+s,C,(.152*size,.158*size,.156*size),(0,0,1),(x,0,0),(-.80,.95),1.16,STEEL,pa,nu=13,nv=16,
            shape=lambda u,v:flare*sm(.22,0,u)*(1-abs(v-.5)*1.4)+.045*g(v-.5,.07)*sm(0,.4,u)+.012*math.cos((v-.5)*30)*sm(.3,1,u))
def arm_guards(STEEL,PLAIN,sides=SIDE):
    for s,x in sides:
        arm('rere_'+s,x,.335,.425,.058,PLAIN,'upperarm_'+s,5,18,.012,flare=lambda t,a:.004*(1-t))
        arm('vamb_'+s,x,.500,.690,.040,STEEL,'lowerarm_'+s,8,22,.010,flare=lambda t,a:.006*g(a-math.pi/2,.4)+.006*(1-t)**2)
        arm('cuff_'+s,x,.655,.752,.034,PLAIN,'hand_'+s,6,20,.011,flare=lambda t,a:.024*(1-t)**1.6)
        dome('elbow_'+s,(x*.462,.075,1.452),(.066,.066,.066),(0,1,.15),(x,0,0),(-1.0,1.0),1.25,STEEL,lambda co,s=s:{'upperarm_'+s:.5,'lowerarm_'+s:.5},nu=9,nv=9,shape=lambda u,v:.16*g(u-.5,.12)*g(v-.5,.3))
        # back of the hand
        H=J['hand_'+s]
        grid('hand_'+s+'_plate',lambda u,v:(x*(lerp(.735,.822,v)),lerp(.028,.118,u),1.462+.030*math.sin(math.pi*lerp(.1,.9,u))+.004-.010*v),7,5,PLAIN,'hand_'+s,(x*.77,.07,1.42),.005)
def leg_guards(STEEL,PLAIN,sides=SIDE,knees=True):
    for s,x in sides:
        T=[(.56,.070,.080,.066,0,.030),(.66,.082,.094,.080,0,.030),(.80,.098,.104,.098,0,.032),(.93,.108,.106,.110,0,.034)]
        lx=x*.108
        shell('cuisse_'+s,[(z,w,f,b,o,y) for z,w,f,b,o,y in T],.585,lambda t:.88+.03*math.sin(t)*x,PLAIN,'thigh_'+s,nz=8,nt=22,a0=-2.2,a1=2.2,cx=lx,extra=lambda t,v,z:.007*g(t,.2),far=.12)
        G=[(.08,.052,.062,.066,0,.060),(.14,.050,.056,.060,0,.062),(.22,.058,.064,.074,0,.058),(.34,.072,.076,.088,0,.052),(.44,.066,.076,.072,0,.045),(.50,.068,.078,.066,0,.040)]
        shell('greave_'+s,G,lambda t:.085+.02*g(t,.6),lambda t:.43+.035*g(t,.5),STEEL,'calf_'+s,nz=11,nt=24,cx=lx,extra=lambda t,v,z:.010*g(t,.18),far=.11)
        if not knees: continue
        knee=lambda co,s=s:{'thigh_'+s:.5,'calf_'+s:.5}
        dome('knee_'+s,(lx,.018,.520),(.084,.082,.092),(0,-1,.05),(0,0,1),(-.92,.86),1.30,STEEL,knee,nu=11,nv=12,shape=lambda u,v:.12*g(v-.5,.10)+.05*g(u-.5,.2))
        dome('kneelame_'+s,(lx,.022,.560),(.080,.082,.086),(0,-1,.05),(0,0,1),(-.1,.85),1.2,PLAIN,'thigh_'+s,nu=6,nv=12)
        dome('wing_'+s,(lx+x*.060,.030,.520),(.052,.060,.030),(x,-.15,0),(0,0,1),(-1.2,1.2),1.3,PLAIN,knee,nu=7,nv=8)
def tassets(STEEL):
    for s,x in SIDE:
        lx=x*.108
        # they hang over the front of the thigh
        def tas(u,v,s=s):
            a=lerp(-.75,1.25,u); z=lerp(.945,.70-.045*math.sin(math.pi*u),v); r=1+.10*v
            return (lx+x*(.120*r)*math.sin(a),.005-.158*r*math.cos(a)-.008*g(u-.42,.10),z)
        grid('tasset_'+s,tas,10,9,STEEL,lambda co,s=s:{'pelvis':lerp(.35,.75,sm(.74,.94,co.z)),'thigh_'+s:lerp(.65,.25,sm(.74,.94,co.z))},(lx,.05,.82))
def sabatons(DARK):
    for s,x in SIDE:
        lx=x*.108
        F=[(.158,.001,.030),(.150,.026,.055),(.125,.044,.105),(.085,.050,.140),(.04,.050,.128),(-.01,.054,.100),(-.06,.058,.076),(-.11,.052,.058),(-.150,.034,.042),(-.178,.014,.026),(-.186,.001,.012)]
        P=[]
        for k in range(17):
            y=lerp(.158,-.186,k/16); q=keyed(sorted((-a,b,c) for a,b,c in F),-y); w,h=q; st=.004*(k%2) if y<.02 else 0
            P.append([(lx+w*math.copysign(abs(math.cos(a))**.8,math.cos(a))+st*math.cos(a),y,max(.0,(h+st)*math.copysign(abs(math.sin(a))**.75,math.sin(a))) if math.sin(a)>0 else 0) for a in [j/18*math.tau for j in range(18)]])
        plate('foot_'+s,P,DARK,lambda co,s=s:{'foot_'+s:sm(-.10,-.02,co.y),'ball_'+s:1-sm(-.10,-.02,co.y)},(lx,-.02,.03),True,0)
HELM=[(1.545,.094,.128,.104),(1.60,.099,.142,.113),(1.66,.106,.146,.122),(1.71,.109,.136,.128),(1.76,.106,.120,.127),(1.80,.094,.102,.114),(1.832,.070,.074,.086),(1.852,.040,.042,.052),(1.862,.0015,.0015,.002)]
HELM=[(1.545+(z-1.545)*.95-.012,w*.95,f*.95,b*.96) for z,w,f,b in HELM]
def hel(name,z0,z1,mat,**k):
    o=shell(name,HELM,z0,z1,mat,'Head',check=False,**k)
    for v in o.data.vertices:   # close the crown
        if v.co.z>1.8335: v.co.x=v.co.y=0
    return o
def horn(name,path,r,mat,skin,n=9,seg=12,ridge=.06):
    """A ringed, tapering horn along path(t)."""
    rows=[]
    for i in range(seg):
        t=i/(seg-1); p=Vector(path(t)); d=(Vector(path(min(1,t+.02)))-Vector(path(max(0,t-.02)))).normalized(); a=d.orthogonal().normalized() if i==0 else (a-d*a.dot(d)).normalized(); b=d.cross(a); q=r*(1-t)**.75*(1+ridge*(i%2))+.0012
        rows.append([p+a*math.cos(k/n*math.tau)*q+b*math.sin(k/n*math.tau)*q for k in range(n)])
    return loft(name,rows,mat,skin,60)
def spike(p,d,r,h,mat,skin): return lathe('spike',[(r*1.25,-.008),(r*1.2,.004),(r*.85,.012),(r*.5,h*.55),(.0008,h)],p,d,mat,skin,7)
