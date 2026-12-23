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
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(p,c,r): q=(p-V(*c))/V(*r); m=np.linalg.norm(q,axis=-1); return (m-1)*min(r)
def cap(p,a,b,ra,rb,sz=1):
    a,b=V(*a),V(*b); q=p.copy(); ab=b-a; h=np.clip(((q-a)@ab)/(ab@ab),0,1); d=q-(a+h[...,None]*ab); d=d*V(1,1,1/sz); return (np.linalg.norm(d,axis=-1)-(ra+(rb-ra)*h))*min(1,sz)
def sdf(fn,lo,hi,res=.028):
    ax=[np.arange(lo[i],hi[i],res) for i in range(3)]; G=np.stack(np.meshgrid(*ax,indexing='ij'),-1); d=fn(G); v,f,_,_=marching_cubes(d,0); return v*res+np.array(lo),f
