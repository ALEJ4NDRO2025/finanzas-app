"""Cabeza nueva. python head.py out.png escala muestras [blend]"""
exec(open('/home/claude/dragon3d/base.py').read())
S=lambda p: np.concatenate([p[...,:1],np.abs(p[...,1:2]),p[...,2:]],-1)
clip=np.clip
def ss(a,b,x): t=clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
rgb=lambda h: np.array(lin(h)[:3])
def attrmat(name,k=.36,gloss=0,size=.80):
    m=toon(name,'#ffffff','#000000',gloss=gloss); n=m.node_tree.nodes; l=m.node_tree.links
    a=n.new('ShaderNodeAttribute'); a.attribute_name='col'; t=[x for x in n if x.type=='BSDF_TOON' and x.component=='DIFFUSE'][0]; e=[x for x in n if x.type=='EMISSION'][0]
    t.inputs['Size'].default_value=size
    for q,s in((1-k,t.inputs['Color']),(k,e.inputs['Color'])):
        v=n.new('ShaderNodeVectorMath'); v.operation='SCALE'; v.inputs[3].default_value=q; l.new(a.outputs['Color'],v.inputs[0]); l.new(v.outputs[0],s)
    return m
AM=attrmat('piel',.27,0,.74); AH=attrmat('pelo',.34,.02); AG=attrmat('brillo',.42,.3)
def cmesh(name,v,f,c,mat=None,line=.016,smooth=True):
    ob=mesh(name,v,f,mat or AM,smooth,line); at=ob.data.color_attributes.new('col','FLOAT_COLOR','POINT'); c=np.asarray(c,float); c=np.c_[c,np.ones(len(c))]; at.data.foreach_set('color',c.ravel()); return ob
class CB(Batch):
    def __init__(s): super().__init__(); s.c=[]
    def addc(s,vf,c): v,f=vf; s.add(v,f); c=np.asarray(c,float); s.c.extend(np.tile(c,(len(v),1)) if c.ndim==1 else c)
NAVY,BLUE,DEEP,INK=rgb('#22335a'),rgb('#40609a'),rgb('#131c33'),rgb('#06080e')
GOLD,CRIM,CRIM2,BONE=rgb('#e9b955'),rgb('#d0203a'),rgb('#8d1326'),rgb('#f3e6c8')
def crease(fn,v,h=.03):
    f0=fn(v); s=-6*f0
    for k in range(3):
        d=np.zeros(3); d[k]=h; s=s+fn(v+d)+fn(v-d)
    return s/h/h
# ---------- volúmenes ----------
LX=np.array([-1.30,-1.12,-.90,-.62,-.30,.05,.34,.52]); LZ=np.array([.03,-.03,-.11,.02,.05,-.03,-.05,.07])
from scipy.interpolate import CubicSpline
_l=CubicSpline(LX,LZ); lip=lambda x:_l(clip(x,-1.30,.52))
_w=CubicSpline([-1.30,-1.15,-.9,-.5,0,.5],[.10,.27,.36,.38,.42,.50]); wid=lambda x:_w(clip(x,-1.30,.5))
def poly(s,pts,r,k):
    d=None
    for a,b,ra,rb_ in zip(pts[:-1],pts[1:],r[:-1],r[1:]):
        q=cap(s,a,b,ra,rb_); d=q if d is None else smin(d,q,k)
    return d
lipx=np.linspace(-1.27,.50,13); LP=[(x,float(wid(x)),float(lip(x))+.05) for x in lipx]
def upper(p):
    s=S(p); x=p[...,0]
    d=ell(p,(.55,0,.42),(.66,.54,.44))
    d=smin(d,cap(p,(.35,0,.24),(-.82,0,.20),.44,.36,.80),.14)
    d=smin(d,ell(p,(-1.02,0,.40),(.25,.20,.17)),.06)                    # punta de la nariz
    d=smin(d,ell(s,(-1.00,.25,.31),(.27,.17,.17)),.045)                 # aletas
    d=smin(d,poly(s,[(-.72,.30,.30),(-.80,.40,.44),(-1.0,.42,.50)],[.07,.06,.03],.03),.03) # voluta de la aleta
    for k in range(4):                                                   # arrugas del puente
        X=-.74+k*.145; Z=.545+.028*k; d=smin(d,poly(s,[(X-.03,0,Z),(X,.15,Z-.03),(X+.09,.29,Z-.17)],[.075,.07,.03],.03),.022)
    d=smin(d,poly(s,[(-.40,.13,.60),(-.18,.32,.70),(.08,.46,.79),(.30,.55,.79),(.46,.60,.66)],[.10,.115,.095,.07,.03],.05),.045) # ceño
    d=smin(d,ell(p,(-.12,0,.72),(.20,.10,.10)),.05)
    for k in range(3): X=-.24+k*.15; d=smin(d,poly(s,[(X-.05,.22+.09*k,.80+.035*k),(X+.03,.36+.075*k,.74+.03*k)],[.045,.03],.03),.02)                     # nudo entre cejas
    d=smin(d,poly(s,[(-.42,.36,.26),(-.18,.47,.20),(.12,.53,.24),(.30,.54,.38)],[.05,.065,.06,.04],.03),.03) # bolsa del ojo
    d=smin(d,poly(s,[(-.52,.37,.12),(-.18,.48,.07),(.16,.55,.12),(.42,.60,.28)],[.045,.055,.055,.03],.03),.025)
    d=smin(d,ell(s,(.52,.44,.10),(.36,.20,.30)),.10)                    # pómulo
    d=smin(d,poly(s,[(.40,.60,-.05),(.62,.64,.02),(.74,.62,.18),(.64,.63,.30),(.50,.64,.24)],[.05,.07,.07,.055,.04],.03),.03) # espiral
    d=smin(d,cap(p,(.7,0,.22),(1.9,0,.10),.54,.56),.2)
    d=smin(d,poly(s,LP,[.055]+[.082]*11+[.06],.05),.035)                # labio
    cut=np.where(x<.56,p[...,2]-lip(x)+.02,1.0); d=smax(d,-cut,.03)
    d=smax(d,-ell(s,(-.07,.50,.45),(.25,.18,.19)),.03)                  # cuenca
    d=smax(d,-ell(s,(-1.19,.29,.30),(.15,.085,.085)),.025)              # fosa nasal
    return d
JL=[(-1.06,.12,-.20),(-.95,.25,-.17),(-.6,.31,-.17),(-.2,.35,-.14),(.2,.41,-.09),(.52,.48,.0)]
def jaw(p):
    s=S(p); d=cap(p,(.60,0,-.18),(-.80,0,-.34),.42,.27,.62); d=smin(d,ell(p,(-.92,0,-.36),(.22,.24,.17)),.07)
    d=smin(d,poly(s,JL,[.07,.075,.07,.07,.075,.06],.04),.03)
    for k in range(3): X=-.62+k*.28; d=smin(d,poly(s,[(X,.24,-.42),(X+.13,.36+.02*k,-.33),(X+.30,.40+.03*k,-.32)],[.05,.05,.02],.03),.025)
    return smax(d,-ell(p,(-.25,0,-.08),(.92,.27,.20)),.04)
A=math.radians(-25); JP=V(.55,0,-.05); Rj=np.array([[math.cos(A),0,math.sin(A)],[0,1,0],[-math.sin(A),0,math.cos(A)]]); jt=lambda v:[Rj@(np.array(q)-JP)+JP for q in v]
def skin(fn,v,j=0):
    L=crease(fn,v); n=len(v); z=v[:,2]+j; g=ss(-.15,.75,z)*.75
    c=NAVY*(1-g[:,None])+BLUE*g[:,None]; ridge=ss(9,22,L)[:,None]*.35; c=c*(1-ridge)+BLUE*1.25*ridge
    
    lp=poly(S(v),LP if j==0 else JL,[.10]*len(LP if j==0 else JL),.05); m=ss(.03,-.02,lp)[:,None]*.55; c=c*(1-m)+rgb('#7590c2')*m
    k=ss(3,13,-L)[:,None]; return c*(1-k)+INK*k
R=.017
v,f=sdf(upper,(-1.5,-.95,-.55),(2.2,.95,1.15),R); hv=v; cu=skin(upper,v)
hole=ell(S(v),(-1.19,.29,.30),(.165,.10,.10))<0; cu[hole]=INK
cmesh('craneo',v,f,cu,line=.017)
v,f=sdf(jaw,(-1.4,-.8,-.85),(1.2,.8,.3),R); cmesh('mandibula',jt(v),f,skin(jaw,v,.35),line=.017)
v,f=sdf(lambda p: ell(p,(-.2,0,.02),(1.0,.33,.09)),(-1.5,-.6,-.4),(1.1,.6,.4)); mesh('paladar',v,f,M['mouth'],line=0)
v,f=sdf(lambda p: ell(p,(-.2,0,-.24),(.88,.27,.09)),(-1.5,-.5,-.5),(1,.5,.1)); mesh('suelo',jt(v),f,M['mouth'],line=0)
v,f=sdf(lambda p: ell(p,(.55,0,-.1),(.42,.40,.34)),(-.1,-.6,-.6),(1.1,.6,.4)); mesh('garganta',v,f,M['mouth'],line=0)
def tongue(p):
    x=p[...,0]; t=clip((.35-x)/1.5,0,1); zc=-.12+.13*np.sin(t*math.pi)+.20*t**3; w=.20*(1-t**5)+.02; q=np.stack([np.zeros_like(x),p[...,1]/w,(p[...,2]-zc)/.055],-1); d=(np.linalg.norm(q,axis=-1)-1)*.055
    d=smax(d,(-1.12-x),.05); d=smax(d,x-.35,.05); return smax(d,-(ell(p,(-.4,0,zc.mean()*0+.12),(.9,.02,.13))),.02)
v,f=sdf(tongue,(-1.3,-.4,-.4),(.5,.4,.4),.016); mesh('lengua',jt(v),f,M['tongue'],line=.013)
# ---------- piezas ----------
B={k:CB() for k in('teeth','horn','hair','gold','skin2')}
def lock(p,d,up,L,w,bend=.35,wave=.10,ph=0,thick=.5,n=22,seg=18,rib=.16,col=CRIM,col2=CRIM2):
    """Mechón acanalado con curva en S."""
    d=np.array(d,float); d/=np.linalg.norm(d); up=np.array(up,float); up=up-d*(up@d); up/=np.linalg.norm(up)+1e-9; sd_=np.cross(d,up); t=np.linspace(0,1,n)
    path=np.array([np.array(p)+d*L*x+up*L*(bend*x**2.2+wave*math.sin(x*2*math.pi*.95+ph)*x**.6)+sd_*L*wave*.5*math.sin(x*5+ph)*x for x in t])
    T=np.gradient(path,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; u=up; v=[]; c=[]
    for i,x in enumerate(t):
        u=u-T[i]*(u@T[i]); u/=np.linalg.norm(u); s=np.cross(T[i],u); r=w*math.sin(min(1,x*2.4+.4)*math.pi/2)*(1-x)**.72+.002
        for k in range(seg):
            a=k/seg*2*math.pi; q=1+rib*math.cos(3*a+.6); v.append(path[i]+r*q*(math.cos(a)*u+math.sin(a)*s*thick)); g=.5+.5*math.cos(3*a+.6); m=ss(0,.55,x); cc=(col2*(1-m)+col*m); c.append(cc*(.50+.50*ss(.12,.45,g)))
    f=[[i*seg+k,i*seg+(k+1)%seg,(i+1)*seg+(k+1)%seg,(i+1)*seg+k] for i in range(n-1) for k in range(seg)]; f.append(list(range(seg))[::-1]); f.append([(n-1)*seg+k for k in range(seg)]); return (v,f),np.array(c)
def addl(*a,**k): vf,c=lock(*a,**k); jw=k.get('jaw'); B['hair'].addc(vf,c)
def cone(p,d,L,w,b=.15): return flame(p,d,(-1,0,0),L,w,b,.95,12,11)
def tooth(vf,L,p):
    v=np.array(vf[0]); q=clip(np.linalg.norm(v-np.array(p),axis=1)/L,0,1); m=ss(.0,.35,q)[:,None]; return rgb('#b98a4a')*(1-m)+BONE*m
def ball(c,r,na=40,nb=22):
    v=[V(*c)+V(*r)*V(math.sin(b)*math.cos(a),math.sin(b)*math.sin(a),math.cos(b)) for a in np.linspace(0,2*math.pi,na,endpoint=False) for b in np.linspace(.001,math.pi-.001,nb)]; return v,[[i*nb+j,((i+1)%na)*nb+j,((i+1)%na)*nb+j+1,i*nb+j+1] for i in range(na) for j in range(nb-1)]
for sd in(1,-1):
    for x,L,w in((-1.20,.13,.045),(-1.06,.17,.05),(-.88,.46,.085),(-.70,.17,.052),(-.54,.14,.048),(-.38,.17,.052),(-.22,.14,.048),(-.06,.19,.055),(.10,.15,.05),(.26,.15,.045)):
        p=(x,sd*(float(wid(x))-.045),float(lip(x))+.02); q=cone(p,(.10 if L>.4 else 0,sd*.10,-1),L,w,-.22 if L>.4 else -.1); B['teeth'].addc(q,tooth(q,L,p))
    for x,L,w in((-.80,.17,.05),(-1.0,.27,.07),(-.62,.16,.05),(-.46,.14,.048),(-.30,.16,.05),(-.14,.13,.045),(.02,.15,.05),(.18,.12,.04)):
        y=float(np.interp(x,[a[0] for a in JL],[a[1] for a in JL]))-.03; p=(x,sd*y,-.15); q=cone(p,(-.04,sd*(.22 if L>.3 else .05),1),L,w,.16); c=tooth(q,L,p); B['teeth'].addc((jt(q[0]),q[1]),c)
    # ojo grande: iris, pupila rasgada, brillo
    C0=V(-.065,sd*.395,.44); r0=.205; look=V(-.62,sd*.78,-.05); look/=np.linalg.norm(look); v,f=ball((0,0,0),(r0,)*3,72,40); v=np.array(v); dv=v/r0; ang=np.arccos(clip(dv@look,-1,1)); e2=np.cross(look,V(0,0,1)); e2/=np.linalg.norm(e2); e3=np.cross(e2,look); a2=dv@e2; a3=dv@e3
    c=np.tile(rgb('#f6e9c6'),(len(v),1)); m=ang<.80; c[m]=rgb('#ffb81f'); c[(ang>.70)&(ang<.80)]=rgb('#9c1626'); c[ang<.36]=rgb('#ffe07a'); c[(a2/.13)**2+(a3/.55)**2<1]=INK
    cmesh('ojo',v+C0,f,c,mat=AG,line=.02)
    g=C0+r0*.97*(look+e2*-.28*sd+e3*.36)/np.linalg.norm(look+e2*-.28*sd+e3*.36); v,f=ball(g,(.038,)*3,16,10); mesh('brillo',v,f,flat('bl','#ffffff',1.3),line=0)
    lidf=lambda p,sd=sd: smax(smax(ell(p,tuple(C0),(.243,.243,.243)),-ell(p,tuple(C0),(.206,.206,.206)),.008),-(p[...,2]-(C0[2]+.115)-.38*(p[...,0]-C0[0])),.012)
    v,f=sdf(lidf,(-.4,-.75,.1),(.3,.75,.8),.012); cmesh('parpado',v,f,np.tile(NAVY*.8,(len(v),1)),line=.016)
    # astas de ciervo con anillos
    h=spline([(.50,sd*.26,.72),(.66,sd*.42,1.14),(1.05,sd*.60,1.56),(1.65,sd*.70,1.80),(2.30,sd*.92,2.36)],70)
    def antler(h,r0,n,br=0): 
        q=tube(h,[r0*(1-(i/(n-1))**1.8)*(1+.07*math.cos(i*2.1)*(1-i/n)**2)+.012 for i in range(n)],16); z=np.repeat(np.linspace(0,1,n),16); m=np.maximum(br,ss(0,.35,z))[:,None]; return q,rgb('#a8763c')*(1-m)+BONE*m
    B['horn'].addc(*antler(h,.15,70)); 
    for i0,to in((24,[(-.10,sd*.08,.32),(-.02,sd*.16,.74)]),(43,[(.08,sd*.10,.32),(.26,sd*.14,.70)])): a=h[i0]; B['horn'].addc(*antler(spline([a,a+V(*to[0]),a+V(*to[1])],28),.095,28,1))
    q=ball((.50,sd*.24,.74),(.18,.17,.10),24,12); B['skin2'].addc(q,NAVY)
    # oreja de buey
    for w,c,o in((.19,BLUE*.8,0),(.115,CRIM,-.03)): q=flame((.62,sd*(.56-o*.2),.62),(.50,sd*.95,.42),(0,0,1),.74 if not o else .58,w,.18,.34,16,18); vv=np.array(q[0])+V(-.045,sd*.02,.0)*(1 if o else 0); B['skin2'].addc((vv,q[1]),c)
    # cejas pobladas
    for k in range(8): x=k/7; addl((-.36+.72*x,sd*(.20+.33*x),.70+.17*x),(.80,sd*(.10+.55*x),.80-.50*x),(0,0,1),.42+.42*x,.10,bend=.30,wave=.14,ph=k*.5,col=rgb('#e63a50'))
    # barba y mechones de la mejilla
    for k in range(7):
        x=-.92+k*.22; (vv,ff),c=lock((x,sd*(.15+.045*k),-.48+.01*k),(.62,sd*.18,-1),(1,0,.1),.46+.07*k,.085,bend=.40,wave=.12,ph=k); B['hair'].addc((jt(vv),ff),c)
    for k in range(5): a=-.75+k*.36; addl((.78,sd*.60,.02+.10*k),(.95,sd*.42,math.sin(a)*.8),(0,0,1 if a>0 else -1),.95+.12*(k%2),.12,bend=.22,wave=.13,ph=k*1.3)
    # espinas de la mejilla con filo dorado
    for k in range(3): q=flame((.60+.05*k,sd*.60,-.10-.10*k),(.80,sd*.50,-.35-.25*k),(0,0,1),.52-.06*k,.10,.35,.4,14,16); t_=np.repeat(np.linspace(0,1,16),14)[:,None]; B['skin2'].addc(q,NAVY*(1-t_**2)+GOLD*t_**2)
    # bigotes: salen de los lados del hocico
    big=[(-1.06,-.34,.17),(-1.26,-.47,.09),(-1.50,-.60,.07),(-1.88,-.74,.20),(-2.35,-.85,.42),(-2.85,-.95,.25),(-3.2,-1.05,-.15),(-3.1,-1.1,-.50)] if sd<0 else [(-1.14,.33,.16),(-1.38,.66,.34),(-1.72,.85,.80),(-2.2,.95,1.08),(-2.7,1.05,.95),(-3.0,1.15,1.15)]
    h=spline(big,120); B['gold'].addc(tube(h,[.048*(1-i/120)**.75+.004 for i in range(120)],12),GOLD)
    q=ball((-1.10,sd*.32,.165),(.075,.075,.07),16,10); B['skin2'].addc(q,NAVY)
    h=spline([(-.98,sd*.10,-.48),(-1.10,sd*.16,-.80),(-.95,sd*.22,-1.10),(-1.12,sd*.28,-1.45)],60); q=tube(h,[.034*(1-i/60)**.8+.004 for i in range(60)],10); B['gold'].addc((jt(q[0]),q[1]),GOLD)
# crin: cae hacia atrás en capas
for ring,(x,rad,L,cnt) in enumerate([(1.62,.56,2.0,13),(1.36,.58,1.75,13),(1.10,.58,1.45,12),(.88,.55,1.1,9)]):
    span=1.30 if ring<3 else .75
    for k in range(cnt):
        a=(-.5+k/(cnt-1))*span*math.pi+(.07 if ring%2 else -.05); y,z=math.sin(a),math.cos(a); j=rnd.uniform(.82,1.2)
        addl((x,y*rad*.90,z*rad*.88+.16),(1.0,y*.62,z*.62+.10),(0,y*.35,.8 if z>-.2 else -.5),L*j,.20,bend=rnd.uniform(.10,.36),wave=rnd.uniform(.09,.15),ph=rnd.uniform(0,6.28),thick=.55,col=CRIM if (k+ring)%3 else rgb('#e63a50'))
# escamitas en la frente y la mejilla
def hscale(P,N,D,r):
    D=D-N*(D@N); D/=np.linalg.norm(D); X=np.cross(N,D); out=[]
    for k,(q,lift) in enumerate(((1,.0),(.80,.010))):
        v=[];c=[]
        for a in np.linspace(0,1,8):
            for b in np.linspace(-1,1,11): wl=math.sqrt(max(0,1-max(0,(a-.35)/.65)**2)); v.append(P+D*r*((a-.5)*1.5*q-(0 if k==0 else .02))+X*r*.80*q*b*wl+N*(.004+lift+.13*a*r-.10*r*(b*wl)**2)); c.append(GOLD if k==0 else DEEP*(1-a)+BLUE*a)
        B['skin2'].addc((v,[[x*11+y,x*11+y+1,(x+1)*11+y+1,(x+1)*11+y] for x in range(7) for y in range(10)]),np.array(c))
e=.02
def nrm(P): g=np.array([upper(P[None]+V(*[e*(i==k) for i in range(3)]))[0]-upper(P[None]-V(*[e*(i==k) for i in range(3)]))[0] for k in range(3)]); return g/np.linalg.norm(g)
for sd in(1,-1):
    for ix,x in enumerate(np.arange(.34,1.02,.095)):
        for z in np.arange(-.22,.78,.125)+(.062 if ix%2 else 0):
            q=np.where((np.hypot(hv[:,0]-x,hv[:,2]-z)<.022)&(hv[:,1]*sd>.2))[0]
            if len(q) and not(.34<x<.84 and -.12<z<.38) and not(x<.55 and z<.3): m=q[np.argmax(hv[q,1]*sd)]; hscale(hv[m],nrm(hv[m]),V(1,0,0),.098)
# ---------- cuello con escamas de carpa ----------
bp=[(1.2,0,.18),(2.0,.05,.10),(2.75,.10,-.45),(2.95,.05,-1.35),(2.30,-.10,-2.25),(1.1,-.15,-2.9),(-.4,.1,-3.5),(-2.2,.4,-4.3),(-4.5,.8,-5.0)]
NS=230; C=spline(bp,NS); T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; U=np.zeros_like(C); VD=V(.62,.77,-.12); VD/=np.linalg.norm(VD)
for i in range(NS): a=-np.cross(VD,T[i]); a/=np.linalg.norm(a); a=a-VD*.30; k=ss(0,30,i); q=V(0,0,1)*(1-k)+a*k; q=q-T[i]*(q@T[i]); U[i]=q/np.linalg.norm(q)
W=np.cross(T,U); sl=np.linalg.norm(np.diff(C,axis=0),axis=1).mean(); rb=lambda t:.60+.10*t
def on(i,a,r): i=min(NS-1.001,max(0,i)); f0=int(i); q=i-f0; g=lambda Z:Z[f0]*(1-q)+Z[f0+1]*q; return g(C)+r*(math.sin(a)*g(W)+math.cos(a)*g(U))
v,f=tube(C,[rb(i/NS)*.95 for i in range(NS)],32); cmesh('cuerpo',v,f,np.tile(DEEP,(len(v),1)),line=.02)
SC_=CB()
def carp(i0,a0,r,hw,ln):
    for k,q in enumerate((1,.84)):
        v=[];c=[]
        for a in np.linspace(0,1,9):
            wl=math.sqrt(max(0,1-max(0,(a-.5)/.5)**2))
            for b in np.linspace(-1,1,11): v.append(on(i0+ln*(a-(.05 if k else 0))/sl,a0+b*wl*hw*q,r*(.955+.12*a)+(.012 if k else 0)-r*.018*(b*wl)**2)); c.append(GOLD if k==0 else (INK*(1-ss(.35,.95,a))+BLUE*.9*ss(.35,.95,a))*(1-.35*(abs(b)<.10 and a<.9)))
        SC_.addc((v,[[x*11+y,x*11+y+1,(x+1)*11+y+1,(x+1)*11+y] for x in range(8) for y in range(10)]),np.array(c))
i=2; row=0; pit=1.42*math.pi/12
while i<NS-8:
    r=rb(i/NS); hw=pit*.53
    for k in range(12):
        a=-.71*math.pi+(k+(.5 if row%2 else 0))*pit
        if abs(a)<.72*math.pi: carp(i,a,r,hw,r*pit*1.15)
    i+=r*pit*.52/sl; row+=1
i=2; bel=CB()
while i<NS-4:
    r=rb(i/NS); ln=r*.50/sl; v=[];c=[]
    for a in np.linspace(0,1,6):
        for b in np.linspace(-1,1,15): v.append(on(i+ln*a-b*b*ln*.35,math.pi+b*.33*math.pi,r*(1+.10*a))); c.append(rgb('#8f6a3c')*(1-ss(.1,.5,a))+BONE*ss(.1,.5,a))
    bel.addc((v,[[p*15+q,p*15+q+1,(p+1)*15+q+1,(p+1)*15+q] for p in range(5) for q in range(14)]),np.array(c)); i+=ln*.70
i=34; k=0
while i<NS-5: r=rb(i/NS); q=int(i); addl(on(q,0,r*.93),U[q]*.8+T[q]*.8,T[q],r*(1.25+.3*(k%2)),r*.24,bend=.4,wave=.12,ph=k); i+=r*.46/sl; k+=1
cmesh('escamas',SC_.v,SC_.f,SC_.c,line=.007); cmesh('vientre',bel.v,bel.f,bel.c,line=.014)
for k,m,ln_ in(('teeth',AG,.012),('horn',AM,.018),('hair',AH,.014),('gold',AG,.014),('skin2',AM,.010)): cmesh(k,B[k].v,B[k].f,B[k].c,mat=m,line=ln_)
# ---------- cámara ----------
if __name__=='__main__' and not globals().get('NORENDER'):
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); scn.collection.objects.link(co); scn.camera=co; cam.lens=60
    views={'34':((-6.6,-8.2,1.3),(.10,0,.08)),'lado':((-1.2,-10.5,.9),(.20,0,.18)),'frente':((-10,-2.2,1.2),(-.2,0,.18))}
    pos,tgt=[Vector(q) for q in views[globals().get('VIEW') or (sys.argv[5] if len(sys.argv)>5 else '34')]]
    co.location=pos; co.rotation_euler=(tgt-pos).to_track_quat('-Z','Y').to_euler(); d=(tgt-pos).normalized(); right=co.rotation_euler.to_matrix()@Vector((1,0,0)); mc=pos+d*22+right*1.6+Vector((0,0,1.0))
    bpy.ops.mesh.primitive_circle_add(vertices=160,radius=3.9,fill_type='NGON',location=mc,rotation=co.rotation_euler); bpy.context.object.data.materials.append(M['moon'])
    s=bpy.data.lights.new('sol','SUN'); s.energy=3.4; s.angle=.01; so=bpy.data.objects.new('sol',s); so.rotation_euler=(math.radians(46),0,math.radians(-46)); scn.collection.objects.link(so)
    w=bpy.data.worlds.new('w'); scn.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=lin('#0b0f19')
    scn.render.engine='CYCLES'; cy=scn.cycles; cy.samples=SPP; cy.use_denoising=False; cy.max_bounces=2; cy.diffuse_bounces=0; cy.glossy_bounces=0; cy.transparent_max_bounces=24; cy.device='CPU'
    scn.render.resolution_x=1600; scn.render.resolution_y=1300; scn.render.resolution_percentage=int(SC*100); scn.view_settings.view_transform='Standard'; scn.render.filepath=OUT; scn.render.image_settings.file_format='PNG'
    print('caras',sum(len(m.polygons) for m in bpy.data.meshes)); bpy.ops.render.render(write_still=True)
    if len(sys.argv)>4 and sys.argv[4]!='-': bpy.ops.wm.save_as_mainfile(filepath=sys.argv[4])
