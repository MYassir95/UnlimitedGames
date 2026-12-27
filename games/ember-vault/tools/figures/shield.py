"""A battered heater shield on the left forearm, carried by `hand_l`. In the bind pose its face looks up and its top points forward,
so a forearm laid across the body holds it upright in front. The back is pale wood, because the camera mostly sees it from there."""
SHIELD_AT=Vector((.625,BOW.y,BOW.z)); FACE=.092; BULGE=.092; SHIELD_TOP=.42; SHIELD_FOOT=-.50; SHIELD_HALF=.315
def on_shield(u,v,d=0):
    """u: along the forearm, v: towards the top, d: out from the curved face."""
    return tuple(SHIELD_AT+Vector((u,-v,FACE-BULGE*(u/SHIELD_HALF)**2+d)))
def shield_half(v): return max(.012,SHIELD_HALF*(1-max(0,min(1,(.06-v)/(.06-SHIELD_FOOT)))**2.1)**.8)
def boards(name,base,paint=None,pitch=.105):
    """Planks along the shield. `paint` is chipped off down to the wood."""
    s=Sh(name); x=s.n('ShaderNodeSeparateXYZ'); s.put(x.inputs[0],s.pos); q=s.math('FRACT',s.math('DIVIDE',s.math('ADD',x.outputs[0],-SHIELD_AT.x+pitch*10.5),pitch)); n=s.math('FLOOR',s.math('DIVIDE',s.math('ADD',x.outputs[0],-SHIELD_AT.x+pitch*10.5),pitch))
    gap=s.math('MULTIPLY',s.math('MINIMUM',q,s.math('SUBTRACT',1,q)),pitch); seam=s.ramp(gap,.0015,.006,1,0); shade=s.math('FRACT',s.math('MULTIPLY',n,.37))
    big=s.noise(7,4,.6); mid=s.noise(26,5,.68); grain=s.noise(1,4,.65,vec=scaled(s,(75,6,75)),dist=.4); cut=s.ramp(s.noise(1,2,.6,vec=turned(s,(110,7,30),(.2,.1,.7)),dist=.5),.64,.68); e=s.edge()
    wood=s.mix(shade,[k*.78 for k in base],[k*1.2 for k in base]); wood=s.mix(s.math('MULTIPLY',s.ramp(grain,.42,.68),.65),wood,[k*.40 for k in base]); c=wood
    h=s.math('ADD',s.math('MULTIPLY',grain,1.2),s.math('ADD',s.math('MULTIPLY',big,1.4),s.math('MULTIPLY',seam,-3)))
    if paint:
        left=s.math('MULTIPLY',s.ramp(s.math('ADD',s.math('MULTIPLY',mid,.6),s.math('ADD',s.math('MULTIPLY',grain,.25),s.math('MULTIPLY',big,.25))),.50,.60,1,0),s.math('SUBTRACT',1,cut)); coat=s.mix(s.ramp(big,.3,.7),[k*.6 for k in paint],[k*1.35 for k in paint]); c=s.mix(left,c,coat); h=s.math('ADD',h,s.math('MULTIPLY',left,.8))
    c=s.mix(s.math('MULTIPLY',cut,.5),c,[k*1.5 for k in base]); h=s.math('ADD',h,s.math('MULTIPLY',cut,-1.6)); c=s.mix(s.math('MULTIPLY',seam,.9),c,(.012,.009,.007))
    c=s.mix(s.math('MULTIPLY',s.ramp(s.ao(.05),.3,.95,1,0),.7),c,(.016,.012,.009)); c=s.mix(s.math('MULTIPLY',s.ramp(mid,.56,.72),.4),c,(.030,.023,.016))
    return s.done(c,.84,0.0,h,.85,.0036)
def heater(FRONT,BACK,IRON,DULL,STRAP,skin='hand_l'):
    vs=[SHIELD_FOOT+(SHIELD_TOP-SHIELD_FOOT)*(i/17)**.85 for i in range(18)]; ss=[k/7-1 for k in range(15)]
    crown=lambda s,v:v+.035*(1-s*s)*sm(.2,SHIELD_TOP,v)
    plate('board',[[on_shield(shield_half(v)*s,crown(s,v)) for s in ss] for v in vs],FRONT,skin,tuple(SHIELD_AT-Vector((0,0,.6))),False,0)
    plate('boardback',[[on_shield(shield_half(v)*s,crown(s,v),-.016) for s in ss] for v in vs],BACK,skin,tuple(SHIELD_AT+Vector((0,0,.6))),False,0)
    # Iron rim folded over the edge, dented where it has stopped a blade.
    ring=[(1,v) for v in vs[1:]]+[(s,SHIELD_TOP) for s in ss[1:-1][::-1]]+[(-1,v) for v in vs[1:][::-1]]+[(0,SHIELD_FOOT-.012)]
    P=[]
    for grow,d in ((-.036,.007),(-.004,.012),(.010,-.004),(-.004,-.030),(-.040,-.024)):
        row=[]
        for i,(s,v) in enumerate(ring):
            u=shield_half(v)*s; w=crown(s,v); l=math.hypot(u,w)or 1; b=-.012 if i in(7,22,41) else 0
            row.append(on_shield(u+(grow+b)*(s if abs(s)==1 else u/l),w+(grow+b)*(1 if v==SHIELD_TOP else -.9*sm(0,SHIELD_FOOT,v)),d))
        P.append(row)
    plate('rim',P,IRON,skin,tuple(SHIELD_AT),True,.004)
    plate('spine',[[on_shield(x,v,.012-abs(x)*.12) for x in (-.030,-.012,.012,.030)] for v in [lerp(SHIELD_FOOT+.03,SHIELD_TOP+.02,k/11) for k in range(12)]],IRON,skin,tuple(SHIELD_AT-Vector((0,0,.6))),False,.006)
    lathe('boss',[(.105,.002),(.104,.010),(.082,.016),(.076,.034),(.056,.056),(.028,.069),(.010,.074)],on_shield(0,.06,.004),(0,0,1),IRON,skin,20)
    a=.5; mend=lambda p,q:on_shield(.165+p*math.cos(a)-q*math.sin(a),-.14+p*math.sin(a)+q*math.cos(a),.006)
    plate('mend',[[mend(p,q) for p in (-.075,-.025,.025,.075)] for q in (-.050,0,.050)],DULL,skin,tuple(SHIELD_AT-Vector((0,0,.6))),False,.006)
    # Behind: a brace across the boards, a pad and two straps for the arm, and a bar in the fist.
    for v in (.24,-.20): plate('brace',[[on_shield(u,v+q,-.030) for u in [lerp(-1,1,k/8)*(shield_half(v)-.03) for k in range(9)]] for q in (-.026,0,.026)],DULL,skin,tuple(SHIELD_AT+Vector((0,0,.6))),False,.007)
    plate('armpad',[[on_shield(u,v,-.026-.012*math.cos(v/.075*1.3)) for u in (-.20,-.12,-.04,.04,.12)] for v in (-.075,-.03,.03,.075)],STRAP,skin,tuple(SHIELD_AT+Vector((0,0,.6))),False,.006)
    drop=FACE+.066
    for u in (-.135,.02):
        r=.074 if u<0 else .062; path=[(-r-.03,-.022),(-r,-.05),(-r*.92,-drop*.72),(-r*.5,-drop*1.0),(0,-drop*1.08),(r*.5,-drop*1.0),(r*.92,-drop*.72),(r,-.05),(r+.03,-.022)]
        plate('armstrap',[[tuple(SHIELD_AT+Vector((u+w,-v,FACE-BULGE*(u/SHIELD_HALF)**2+d))) for w in (-.022,.022)] for v,d in path],STRAP,skin,tuple(SHIELD_AT+Vector((u,0,0))),False,.005)
