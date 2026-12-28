"""The trader checks a bottle by the lantern, then offers it for inspection."""
def trade(frame,x,h,look,offer=0):
    return dict(base=('idle',frame),tilt=x,lean=5+9*offer,turn=17*offer,look=look,
                right=((-.195-.082*offer,-.312-.29*offer,1.209+h),(-1,.37,-.63),(.34,-1,.21),(-.16+.2*offer,-.08,1),True),
                left=((.184+.235*offer,-.331-.065*offer,1.076+.215*offer),(1,.7,-.4),(-.32,-1,.21),(-.37,-.19,1)))
quiet=trade(0,2,0,(-14,21))
action('appraise',[(0,quiet),(32,trade(22,-3,.127,(-18,10))),(51,trade(40,-3,.145,(-17,11))),
                   (82,trade(54,0,.043,(12,2))),(110,quiet)])
action('greet',[(0,quiet),(6,trade(4,0,.037,(0,0))),(12,trade(8,-2,.126,(0,13),.71)),
                 (18,trade(16,-1,.19,(0,0),1)),(26,trade(18,0,.176,(0,2),1)),(40,quiet)])
