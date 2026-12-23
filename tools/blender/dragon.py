"""Dragón yakuza en 3D (Blender/bpy). Uso: python d.py salida.png [escala] [muestras]"""
import bpy, sys, math, random
import numpy as np
from mathutils import Vector, Matrix
from skimage.measure import marching_cubes
OUT=sys.argv[1]; SC=float(sys.argv[2]) if len(sys.argv)>2 else .5; SPP=int(sys.argv[3]) if len(sys.argv)>3 else 16
rnd=random.Random(7); V=lambda *a: np.array(a,float)
bpy.ops.wm.read_factory_settings(use_empty=True); scn=bpy.context.scene
def lin(h): c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
# ---- materiales: sombra plana de dos tonos (tinta) ----
def toon(name,base,shade,rim=None,gloss=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear()
    out=n.new('ShaderNodeOutputMaterial'); add=n.new('ShaderNodeAddShader'); t=n.new('ShaderNodeBsdfToon'); e=n.new('ShaderNodeEmission')
    b,s=lin(base),lin(shade); t.inputs['Size'].default_value=.86; t.inputs['Smooth'].default_value=.05
    t.inputs['Color'].default_value=tuple(max(0,b[i]-s[i]) for i in range(3))+(1,); e.inputs['Color'].default_value=s
    l.new(t.outputs[0],add.inputs[0]); l.new(e.outputs[0],add.inputs[1]); last=add
    if gloss>.0:
        a2=n.new('ShaderNodeAddShader'); g=n.new('ShaderNodeBsdfToon'); g.component='GLOSSY'; g.inputs['Size'].default_value=.22; g.inputs['Smooth'].default_value=.08; g.inputs['Color'].default_value=(gloss,gloss*.85,gloss*.6,1)
        l.new(last.outputs[0],a2.inputs[0]); l.new(g.outputs[0],a2.inputs[1]); last=a2
    l.new(last.outputs[0],out.inputs[0]); return m
def flat(name,col,k=1):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; n.clear(); o=n.new('ShaderNodeOutputMaterial'); e=n.new('ShaderNodeEmission'); e.inputs[0].default_value=lin(col); e.inputs[1].default_value=k; m.node_tree.links.new(e.outputs[0],o.inputs[0]); return m
M=dict(navy=toon('navy','#2b3a5c','#121a2c',gloss=0),navy2=toon('navy2','#34466c','#182238',gloss=0),gold=toon('gold','#f0c566','#94692a',gloss=.35),bone=toon('bone','#f4e8cc','#a98f68'),red=toon('red','#c9213a','#650c1b',gloss=.03),red2=toon('red2','#961729','#4a0813'),mouth=toon('mouth','#7a1426','#38060f'),tongue=toon('tongue','#e4566a','#8f2136',gloss=.2),ink=flat('ink','#05060a'),eye=flat('eye','#ffc93d',1.5),pup=flat('pup','#050304'),moon=flat('moon','#dcb25a',.95),bg=flat('bg','#0a0d15'))
ink=M['ink']; ink.use_backface_culling=True
# contorno: casco invertido, solo visible por dentro
n=ink.node_tree.nodes; l=ink.node_tree.links; e=[x for x in n if x.type=='EMISSION'][0]; o=[x for x in n if x.type=='OUTPUT_MATERIAL'][0]; tr=n.new('ShaderNodeBsdfTransparent'); mx=n.new('ShaderNodeMixShader'); ge=n.new('ShaderNodeNewGeometry'); lp=n.new('ShaderNodeLightPath'); mth=n.new('ShaderNodeMath'); mth.operation='MULTIPLY'
l.new(ge.outputs['Backfacing'],mth.inputs[0]); l.new(lp.outputs['Is Camera Ray'],mth.inputs[1]); l.new(mth.outputs[0],mx.inputs[0]); l.new(tr.outputs[0],mx.inputs[1]); l.new(e.outputs[0],mx.inputs[2]); l.new(mx.outputs[0],o.inputs[0])
def mesh(name,v,f,mat,smooth=True,line=.02,parent=None):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,p)) for p in v],[],[tuple(map(int,q)) for q in f]); me.update()
    ob=bpy.data.objects.new(name,me); scn.collection.objects.link(ob); me.materials.append(mat)
    import bmesh; bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    if line:
        nv=len(me.vertices); co=np.empty(nv*3); me.vertices.foreach_get('co',co); no=np.empty(nv*3); me.vertices.foreach_get('normal',no)
        m2=me.copy(); m2.vertices.foreach_set('co',co+no*line); m2.materials.clear(); m2.materials.append(ink); m2.update(); o2=bpy.data.objects.new(name+'_tinta',m2); scn.collection.objects.link(o2); o2.parent=ob
        o2.visible_shadow=False
    if parent: ob.parent=parent
    return ob
class Batch:
    def __init__(s): s.v=[]; s.f=[]; s.n=0
    def add(s,v,f): s.v.extend(v); s.f.extend([[i+s.n for i in q] for q in f]); s.n+=len(v)
def tube(path,rad,seg=12,flatz=1,ups=None):
    """Tubo por una lista de puntos; devuelve vértices y caras cerradas."""
    P=np.array(path,float); n=len(P); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
    u=V(0,0,1) if ups is None else np.array(ups,float); u=u-T[0]*u@T[0]
    if np.linalg.norm(u)<1e-3: u=V(0,1,0)-T[0]*T[0][1]
    v=[]; f=[]
    for i in range(n):
        u=u-T[i]*(u@T[i]); u/=np.linalg.norm(u)+1e-9; w=np.cross(T[i],u)
        for k in range(seg): a=k/seg*2*math.pi; v.append(P[i]+rad[i]*(math.cos(a)*w+math.sin(a)*u*flatz))
    for i in range(n-1):
        for k in range(seg): a=i*seg+k; b=i*seg+(k+1)%seg; f.append([a,b,b+seg,a+seg])
    f.append(list(range(seg))[::-1]); f.append([(n-1)*seg+k for k in range(seg)]); return v,f
def spline(p,n):
    p=np.array(p,float); q=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]); r=[]
    for i in range(1,len(q)-2):
        for t in np.linspace(0,1,60,endpoint=False): r.append(.5*(2*q[i]+(q[i+1]-q[i-1])*t+(2*q[i-1]-5*q[i]+4*q[i+1]-q[i+2])*t*t+(3*q[i]-q[i-1]-3*q[i+1]+q[i+2])*t**3))
    r=np.array(r+[p[-1]]); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(r,axis=0),axis=1))]; u=np.linspace(0,s[-1],n); return np.stack([np.interp(u,s,r[:,k]) for k in range(3)],1)
def flame(p,d,up,L,w,bend=.4,thick=.28,seg=10,n=14):
    """Mechón: tubo aplastado, curvo y puntiagudo."""
    d=np.array(d,float)/np.linalg.norm(d); up=np.array(up,float); up=up-d*(up@d); up/=np.linalg.norm(up)+1e-9; t=np.linspace(0,1,n)
    path=[np.array(p)+d*L*x+up*L*bend*(x**2) for x in t]; r=[w*(math.sin(min(1,x*2.2+.35)*math.pi/2))*(1-x)**.8+.002 for x in t]
    side=np.cross(d,up); return tube(path,r,seg,thick,ups=side)
root=bpy.data.objects.new('cabeza',None); scn.collection.objects.link(root)
# ---- cabeza: volúmenes fundidos (SDF) ----
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(p,c,r): q=(p-V(*c))/V(*r); m=np.linalg.norm(q,axis=-1); return (m-1)*min(r)
def cap(p,a,b,ra,rb,sz=1):
    a,b=V(*a),V(*b); q=p.copy(); ab=b-a; h=np.clip(((q-a)@ab)/(ab@ab),0,1); d=q-(a+h[...,None]*ab); d=d*V(1,1,1/sz); return (np.linalg.norm(d,axis=-1)-(ra+(rb-ra)*h))*min(1,sz)
def sdf(fn,lo,hi,res=.028):
    ax=[np.arange(lo[i],hi[i],res) for i in range(3)]; G=np.stack(np.meshgrid(*ax,indexing='ij'),-1); d=fn(G); v,f,_,_=marching_cubes(d,0); return v*res+np.array(lo),f
S=lambda p: np.concatenate([p[...,:1],np.abs(p[...,1:2]),p[...,2:]],-1)
lip=lambda x: -.10+.10*np.sin(np.clip((x+1.7)/1.9,0,1)*math.pi*1.15)-.0*x
def upper(p):
    s=S(p); x=p[...,0]
    d=ell(p,(.62,0,.30),(.66,.54,.44)); d=smin(d,cap(p,(.35,0,.18),(-1.25,0,.06),.42,.30,.80),.16)
    d=smin(d,ell(s,(-1.42,.13,.16),(.25,.20,.21)),.10)                       # nariz
    d=smin(d,cap(s,(-.26,.36,.335),(.62,.52,.62),.10,.15),.07)               # arco de la ceja
    d=smin(d,ell(s,(.70,.44,-.06),(.44,.20,.36)),.14)                        # pómulo
    d=smin(d,cap(p,(.7,0,.12),(1.7,0,-.02),.52,.50),.2)                      # cuello
    d=smin(d,cap(s,(-1.35,.20,-.04),(.25,.40,-.02),.075,.085),.05)           # labio
    for k in range(4): d=smin(d,cap(s,(-1.02+k*.17,.0,.37+.012*k),(-1.05+k*.17,.24,.25),.035,.02),.04) # arrugas
    cut=np.where(x<.50,p[...,2]-lip(x),1.0); d=smax(d,-cut,.03)
    d=smax(d,-ell(s,(-.02,.45,.27),(.20,.16,.135)),.04)                      # cuenca
    d=smax(d,-ell(s,(-1.60,.17,.21),(.10,.075,.085)),.03); return d
def jaw(p):
    s=S(p); d=cap(p,(.62,0,-.20),(-1.02,0,-.33),.36,.23,.62); d=smin(d,ell(p,(-1.14,0,-.34),(.20,.20,.15)),.1); d=smin(d,cap(s,(.5,.30,-.12),(-1.0,.17,-.235),.075,.06),.05)
    return smax(d,-ell(p,(-.35,0,-.06),(1.0,.22,.20)),.05)
A=math.radians(-27); JP=V(.52,0,-.10); Rj=np.array([[math.cos(A),0,math.sin(A)],[0,1,0],[-math.sin(A),0,math.cos(A)]]); jt=lambda v:[Rj@(np.array(q)-JP)+JP for q in v]
v,f=sdf(upper,(-1.9,-.9,-.7),(2.3,.9,1.1)); mesh('craneo',v,f,M['navy'],line=.022,parent=root)
v,f=sdf(jaw,(-1.6,-.7,-.8),(1.2,.7,.3)); mesh('mandibula',jt(v),f,M['navy'],line=.022,parent=root)
v,f=sdf(lambda p: smin(ell(p,(-.25,0,-.04),(1.18,.27,.07)),ell(p,(.48,0,-.16),(.34,.33,.26)),.1),(-1.7,-.6,-.6),(1.1,.6,.4)); mesh('paladar',v,f,M['mouth'],line=0,parent=root)
v,f=sdf(lambda p: ell(p,(-.25,0,-.25),(.95,.23,.09)),(-1.5,-.5,-.5),(1,.5,.1)); mesh('suelo',jt(v),f,M['mouth'],line=0,parent=root)
t=np.linspace(0,1,24); v,f=tube(jt([V(.35-1.65*x,.05*math.sin(x*5),-.13+.10*math.sin(x*math.pi)+.16*x**3) for x in t]),[.17*(1-x)**.45+.01 for x in t],14,.36); mesh('lengua',v,f,M['tongue'],line=.014,parent=root)
B={k:Batch() for k in ('teeth','horn','red','red2','gold','rim','navy2','ink')}
def cone(p,d,L,w,b=.15): return flame(p,d,(-1,0,0) if abs(d[0])<.9 else (0,0,1),L,w,b,.9,10,9)
for sd in(1,-1):
    for k,x in enumerate(np.linspace(-1.42,.22,11)):
        yy=.20+.20*np.clip((x+1.4)/1.6,0,1); L=.34 if k==1 else (.13+.05*(k%2)); B['teeth'].add(*cone((x,sd*yy,lip(x)+.03),(.05,sd*.05,-1),L,.062 if k==1 else .045,-.18))
    for k,x in enumerate(np.linspace(-1.12,.25,10)):
        yy=.155+.15*np.clip((x+1.1)/1.4,0,1); L=.30 if k==0 else .12+.04*(k%2); a,b=cone((x,sd*yy,-.225+.09*(x+1.1)/1.4),(-.05,sd*.05,1),L,.06 if k==0 else .042,.1); B['teeth'].add(jt(a),b)
    # ojos
    def ball(c,r): 
        u,w=np.meshgrid(np.linspace(0,2*math.pi,24,endpoint=False),np.linspace(.001,math.pi-.001,14)); v=[V(*c)+V(*r)*V(math.sin(b)*math.cos(a),math.sin(b)*math.sin(a),math.cos(b)) for a,b in zip(u.T.ravel(),w.T.ravel())]; f=[[i*14+j,((i+1)%24)*14+j,((i+1)%24)*14+j+1,i*14+j+1] for i in range(24) for j in range(13)]; return v,f
    v,f=ball((-.0,sd*.385,.275),(.155,.135,.125)); mesh('ojo',v,f,M['eye'],line=.016,parent=root); v,f=ball((-.055,sd*.497,.275),(.030,.045,.100)); mesh('pupila',v,f,M['pup'],line=0,parent=root)
    v,f=sdf(lambda p,sd=sd: smax(ell(p,(0,sd*.385,.275),(.185,.165,.155)),-(p[...,2]-.292-.55*p[...,0]),.015),(-.4,-.7,-.1),(.4,.7,.6),.014); mesh('parpado',v,f,M['navy'],line=.014,parent=root)
    for k in range(3): B['red'].add(*flame((-.16+k*.10,sd*(.47+.015*k),.40+.05*k),(.85,sd*.35,.50),(0,0,1),.50+.08*k,.06,.30,.5))
    # cuernos con rama
    h=spline([(.62,sd*.26,.58),(.95,sd*.40,.98),(1.45,sd*.52,1.22),(2.05,sd*.60,1.36),(2.62,sd*.78,1.80)],26); B['horn'].add(*tube(h,[.13*(1-(i/25)**1.6)+.012 for i in range(26)],12))
    h=spline([(1.40,sd*.52,1.20),(1.50,sd*.62,1.52),(1.78,sd*.66,1.86)],14); B['horn'].add(*tube(h,[.085*(1-(i/13)**1.4)+.008 for i in range(14)],10))
    # orejas, cejas en llamas, barba y crin
    B['navy2'].add(*flame((.92,sd*.52,.42),(.8,sd*.75,.35),(0,0,1),.62,.15,.25,.35))
    for k in range(5): B['red'].add(*flame((.10+k*.13,sd*(.44+.03*k),.55+.04*k),(.75,sd*.30,.62+.08*(k%2)),(0,0,1),.52+.09*k,.075,.32,.5))
    for k,x in enumerate(np.linspace(-.95,.55,8)): a,b=flame((x,sd*(.12+.14*(x+1)/1.5),-.50-.03*k/8),(.42,sd*.22,-1),(1,0,0),.42+.05*k,.07,.38,.5); B['red' if k%2 else 'red2'].add(jt(a),b)
    B['red'].add(*flame((-1.38,sd*.24,.30),(.5,sd*.5,.5),(1,0,0),.30,.05,.4,.5))
for ring,(x,rad,L,cnt) in enumerate([(1.46,.50,1.60,12),(1.22,.54,1.36,12),(1.02,.55,1.02,11)]):
    for k in range(cnt):
        a=-.62*math.pi+k/(cnt-1)*(1.24*math.pi*1.0)+ (.05 if ring%2 else 0); y,z=math.sin(a),math.cos(a); j=rnd.uniform(.82,1.18)
        B['red' if (k+ring)%2 else 'red2'].add(*flame((x,y*rad*.92,z*rad*.80+.10),(1.0,y*.95,z*.80+.05),(.0,-y*.2,.75 if z>-.2 else -.6),L*j*(1.05-.25*abs(a)/2),.235,rnd.uniform(.18,.42),.26))
for sd in(1,-1):
    pts=[(-1.50,sd*.30,.12),(-1.95,sd*.70,.42),(-2.45,sd*1.0,.20),(-2.95,sd*1.05,-.25),(-3.45,sd*1.25,-.10),(-3.85,sd*1.5,.25)] if sd<0 else [(-1.50,.30,.14),(-1.95,.62,.62),(-2.5,.8,.78),(-3.05,1.0,.52),(-3.6,1.2,.70)]
    h=spline(pts,60); B['gold'].add(*tube(h,[.034*(1-i/64)+.003 for i in range(60)],10))
    h=spline([(-1.42,sd*.315,-.02),(-1.62,sd*.62,-.30),(-1.72,sd*.80,-.78),(-2.10,sd*.95,-1.10),(-2.2,sd*1.1,-1.55)],50); B['gold'].add(*tube(h,[.028*(1-i/54)+.003 for i in range(50)],10))
    # filo dorado de los labios
    h=[V(x,sd*(.262+.225*np.clip((x+1.45)/1.7,0,1)),lip(x)+.052) for x in np.linspace(-1.42,.30,40)]; B['gold'].add(*tube(h,[.017]*40,8))
    h=[V(x,sd*(.215+.185*np.clip((x+1.05)/1.5,0,1)),-.262+.125*np.clip((x+1.05)/1.5,0,1)) for x in np.linspace(-1.05,.42,34)]; a,b=tube(h,[.016]*34,8); B['gold'].add(jt(a),b)
# escamas de la cabeza, puestas sobre la superficie
def hscale(P,N,D,r,B1,B2):
    D=D-N*(D@N); D/=np.linalg.norm(D); X=np.cross(N,D)
    for k,(q,lift,b) in enumerate(((1,.0,B1),(.80,.012,B2))):
        v=[];n1=9
        for a in np.linspace(0,1,6):
            for c in np.linspace(-1,1,n1): wl=math.sqrt(max(0,1-max(0,(a-.35)/.65)**2.2)); v.append(P+D*r*((a-.5)*1.5*q+(0 if k==0 else -.02))+X*r*.72*q*c*wl+N*(.006+lift+.05*a*r*3-.10*r*(c*wl)**2))
        b.add(v,[[x*n1+y,x*n1+y+1,(x+1)*n1+y+1,(x+1)*n1+y] for x in range(5) for y in range(n1-1)])
sk=bpy.data.objects['craneo'].data; nv=len(sk.vertices); cc=np.empty(nv*3); sk.vertices.foreach_get('co',cc); cc=cc.reshape(-1,3); nn=np.empty(nv*3); sk.vertices.foreach_get('normal',nn); nn=nn.reshape(-1,3)
for ix,x in enumerate(np.arange(.30,1.5,.125)):
    for iy,ang in enumerate(np.arange(-2.35,2.36,.30)):
        a=ang+(.15 if ix%2 else 0); dirn=V(0,math.sin(a),math.cos(a)); rel=cc-V(x,0,.12); sc_=rel@dirn; per=np.linalg.norm(rel-sc_[:,None]*dirn,axis=1); q=np.where((per<.045)&(sc_>0))[0]
        if len(q)==0: continue
        m=q[np.argmax(sc_[q])]; P=cc[m]; 
        if x<.62 and P[2]<.62: continue
        hscale(P,nn[m]/np.linalg.norm(nn[m]),V(1,0,-.05),.105,B['rim'],B['navy2'])
for ix,x in enumerate(np.arange(-.98,.30,.13)):
    for y in ((-.10,.10) if ix%2 else (0,-.19,.19)):
        q=np.where(np.hypot(cc[:,0]-x,cc[:,1]-y)<.03)[0]
        if len(q): m=q[np.argmax(cc[q,2])]; hscale(cc[m],nn[m]/np.linalg.norm(nn[m]),V(1,0,0),.085,B['rim'],B['navy2'])
# ---- cuerpo ----
bp=[(1.3,0,.04),(2.3,.15,.12),(3.3,.75,-.35),(3.75,1.6,-1.55),(3.0,2.2,-2.75),(1.5,2.2,-3.35),(-.1,1.7,-3.1),(-1.4,1.9,-2.7),(-2.7,2.9,-2.5),(-3.2,4.2,-1.6),(-2.4,5.2,-.2),(-.8,5.5,1.2),(1.2,5.4,2.5),(3.4,5.0,2.9),(5.2,4.6,2.0),(6.2,4.3,.4),(7.2,4.1,-.8)]
NS=250; C=spline(bp,NS); T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; U=np.zeros_like(C); u=V(0,0,1)
for i in range(NS): u=u-T[i]*(u@T[i]); u/=np.linalg.norm(u); U[i]=u
VD=V(.52,.84,-.14); VD/=np.linalg.norm(VD)          # hacia dónde mira la cámara
for i in range(NS):                                   # lomo hacia afuera de la curva y flanco hacia la cámara
    k=min(1,max(0,(i-6)/22)); a=np.cross(T[i],VD); a/=np.linalg.norm(a)+1e-9; a=a-VD*.38; q=U[i]*(1-k)+a*k if i<28 else a; q=q-T[i]*(q@T[i]); U[i]=q/np.linalg.norm(q)
W=np.cross(T,U); rb=lambda t: .60*(.86+.14*min(1,t/.15))*(1-max(0,(t-.55)/.45)**1.7*.85)
sl=np.linalg.norm(np.diff(C,axis=0),axis=1).mean()
v,f=tube(C,[rb(i/NS)*.95 for i in range(NS)],28); mesh('cuerpo',v,f,M['navy'],line=.03)
def on(i,a,r): i=min(NS-1,max(0,i)); f0=int(i); q=i-f0; j=min(NS-1,f0+1); c=C[f0]*(1-q)+C[j]*q; w=W[f0]*(1-q)+W[j]*q; uu=U[f0]*(1-q)+U[j]*q; return c+r*(math.sin(a)*w+math.cos(a)*uu)
sg=np.linspace(0,1,7)
def plate(i0,a0,ln,wd,lift,shr=0):
    """Escama: lámina curva y redondeada, levantada hacia la cola."""
    v=[];n1=9; r=rb(i0/NS)
    for a in np.linspace(0,1,7):
        for b in np.linspace(-1,1,n1):
            wl=math.sqrt(max(0,1-max(0,(a-.42)/.58)**2.2)); x=shr+(1-2*shr)*a; v.append(on(i0+ln*x,a0+b*wl*wd*(1-shr*1.8),r*(.965+lift*a)+(.012 if shr else 0)))
    f=[[p*n1+q,p*n1+q+1,(p+1)*n1+q+1,(p+1)*n1+q] for p in range(6) for q in range(n1-1)]; return v,f
i=6; row=0
while i<NS-6:
    r=rb(i/NS); cnt=15; ln=r*.62/sl; wd=math.pi*1.42/cnt*.62
    for k in range(cnt):
        a=-.71*math.pi+(k+(.5 if row%2 else 0))*(1.42*math.pi)/cnt
        if abs(a)>.70*math.pi: continue
        B['rim'].add(*plate(i,a,ln,wd,.13)); B['navy2' if (k+row)%3 else 'ink'].add(*plate(i,a,ln,wd,.13,.085))
    i+=ln*.50; row+=1
i=4; bel=Batch()
while i<NS-4:
    r=rb(i/NS); ln=r*.52/sl; v=[]; nb=15
    for a in np.linspace(0,1,5):
        for b in np.linspace(-1,1,nb): v.append(on(i+ln*a-abs(b)**2*ln*.35,math.pi+b*.33*math.pi,r*(1.0+.09*a)))
    bel.add(v,[[p*nb+q,p*nb+q+1,(p+1)*nb+q+1,(p+1)*nb+q] for p in range(4) for q in range(nb-1)]); i+=ln*.72
i=16; k=0
while i<NS-5:
    r=rb(i/NS); q=int(i); B['red' if k%2 else 'red2'].add(*flame(on(q,0,r*.93),U[q]*.85+T[q]*.75,T[q],r*(1.05+.25*(k%2)),r*.24,.45,.38,10,11)); i+=r*.52/sl; k+=1
# patas
def leg(q,sd,S,e,h,cl):
    p=on(q,sd*.62*math.pi,rb(q/NS)*.8); e=p+V(*e)*S; h=e+V(*h)*S; pa=spline([p,(p+e)/2+V(0,-.1,.05)*S,e,(e+h)/2,h],26)
    v,f=tube(pa,[S*(.36-.16*x+.05*math.sin(x*math.pi*2)) for x in np.linspace(0,1,26)],16); mesh('pata',v,f,M['navy'],line=.022)
    for m in range(3): B['red'].add(*flame(e+V(.08*m,0,-.05*m)*S,(.9,.3*m-.2,.5-.35*m),(0,0,1),S*(1.0-.12*m),S*.13,.35,.4))
    cl=V(*cl); cl/=np.linalg.norm(cl); sd2=np.cross(cl,V(0,0,1)); sd2/=np.linalg.norm(sd2)
    for a,L in((-.75,1),(0,1.12),(.75,1),(2.7,.7)):
        d=cl*math.cos(a)+sd2*math.sin(a); k1=h+d*S*.42*L+V(0,0,.14)*S; k2=h+d*S*.78*L-V(0,0,.04)*S; v,f=tube(spline([h,k1,k2],12),[S*(.17-.05*x) for x in np.linspace(0,1,12)],12); mesh('dedo',v,f,M['navy2'],line=.02)
        B['teeth'].add(*flame(k2-d*S*.05,d+V(0,0,-.15),(0,0,-1),S*.52,S*.115,.55,.95))
    return h,cl
h,cl=leg(38,-1,.95,(-1.05,-.55,-.55),(-1.1,-.35,.10),(-1,-.35,-.05))
ph=h+cl*.62+V(0,0,-.42); 
u_,w_=np.meshgrid(np.linspace(0,2*math.pi,32,endpoint=False),np.linspace(.001,math.pi-.001,18)); 
mesh('perla',[ph+.40*V(math.sin(b)*math.cos(a),math.sin(b)*math.sin(a),math.cos(b)) for a,b in zip(u_.T.ravel(),w_.T.ravel())],[[i*18+j,((i+1)%32)*18+j,((i+1)%32)*18+j+1,i*18+j+1] for i in range(32) for j in range(17)],M['gold'],line=.022)
leg(112,-1,.85,(-.5,-.75,.25),(-.9,-.4,-.35),(-1,-.3,-.5))
for k,(mt,ln_) in dict(teeth=('bone',.012),horn=('bone',.02),red=('red',.016),red2=('red2',.016),gold=('gold',.014)).items(): mesh(k,B[k].v,B[k].f,M[mt],line=ln_,parent=None)
mesh('rim',B['rim'].v,B['rim'].f,M['gold'],line=.008); mesh('esc',B['navy2'].v,B['navy2'].f,M['navy2'],line=0); mesh('esc2',B['ink'].v,B['ink'].f,M['navy'],line=0); mesh('vientre',bel.v,bel.f,M['bone'],line=.014)
# ---- cámara, luz, luna ----
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); scn.collection.objects.link(co); scn.camera=co; cam.lens=52
pos=Vector((-7.0,-11.9,1.0)); tgt=Vector((.28,1.0,-.42)); co.location=pos; co.rotation_euler=(tgt-pos).to_track_quat('-Z','Y').to_euler()
d=(tgt-pos).normalized(); mc=pos+d*22+Vector((2.9,-1.6,0))+Vector((0,0,3.0)); 
bpy.ops.mesh.primitive_circle_add(vertices=128,radius=4.0,fill_type='NGON',location=mc,rotation=co.rotation_euler); bpy.context.object.data.materials.append(M['moon'])
for nm,rot,en in(('sol',(math.radians(48),0,math.radians(-38)),3.6),):
    s=bpy.data.lights.new(nm,'SUN'); s.energy=en; s.angle=.01; so=bpy.data.objects.new(nm,s); so.rotation_euler=rot; scn.collection.objects.link(so)
w=bpy.data.worlds.new('w'); scn.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=lin('#0b0f19'); w.node_tree.nodes['Background'].inputs[1].default_value=1
scn.render.engine='CYCLES'; cy=scn.cycles; cy.samples=SPP; cy.use_denoising=False; cy.max_bounces=2; cy.diffuse_bounces=0; cy.glossy_bounces=0; cy.transparent_max_bounces=24; cy.device='CPU'
scn.render.resolution_x=1600; scn.render.resolution_y=1200; scn.render.resolution_percentage=int(SC*100); scn.view_settings.view_transform='Standard'; scn.render.filepath=OUT; scn.render.image_settings.file_format='PNG'
print('caras',sum(len(m.polygons) for m in bpy.data.meshes)); bpy.ops.render.render(write_still=True)
if len(sys.argv)>4: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[4])
