import sys, re
sys.argv=['x','/dev/null','1','1']; NORENDER=True
base=open('/home/claude/dragon3d/base.py').read().replace("    if line:\n","    if False:\n")
s=open('/home/claude/dragon3d/head.py').read()
def r(a,b,must=True):
    global s
    assert (a in s) or not must,a; s=s.replace(a,b)
r("exec(open('/home/claude/dragon3d/base.py').read())","exec(base)")
r("s.c=[]\n","s.c=[]; s.w=[]; s.j=[]\n"); r("    def addc(s,vf,c): v,f=vf;","    def addc(s,vf,c,w=None,j=0): v,f=vf; s.w.extend([0]*len(v) if w is None else w); s.j.extend([j]*len(v));")
r("n=22,seg=18,rib=.16","n=13,seg=9,rib=.18")
W="np.repeat(np.linspace(0,1,13),9)"
r("vf,c=lock(*a,**k); jw=k.get('jaw'); B['hair'].addc(vf,c)","vf,c=lock(*a,**k); B['hair'].addc(vf,c,"+W+")")
r("B['teeth'].addc((jt(q[0]),q[1]),c)","B['teeth'].addc((jt(q[0]),q[1]),c,None,1)"); r("B['hair'].addc((jt(vv),ff),c)","B['hair'].addc((jt(vv),ff),c,"+W+",1)")
r("w,b,.95,12,11)","w,b,.95,8,7)")
r("h=spline(big,120); B['gold'].addc(tube(h,[.048*(1-i/120)**.75+.004 for i in range(120)],12),GOLD)","h=spline(big,60); B['gold'].addc(tube(h,[.048*(1-i/60)**.75+.004 for i in range(60)],8),GOLD,np.repeat(np.linspace(0,1,60),8))")
r("-1.45)],60); q=tube(h,[.034*(1-i/60)**.8+.004 for i in range(60)],10); B['gold'].addc((jt(q[0]),q[1]),GOLD)","-1.45)],30); q=tube(h,[.034*(1-i/30)**.8+.004 for i in range(30)],7); B['gold'].addc((jt(q[0]),q[1]),GOLD,np.repeat(np.linspace(0,1,30),7),1)")
# escamas con menos caras y solo las que ve la cámara
r("np.linspace(0,1,8):\n            for b in np.linspace(-1,1,11): wl","np.linspace(0,1,5):\n            for b in np.linspace(-1,1,7): wl")
r("[[x*11+y,x*11+y+1,(x+1)*11+y+1,(x+1)*11+y] for x in range(7) for y in range(10)]","[[x*7+y,x*7+y+1,(x+1)*7+y+1,(x+1)*7+y] for x in range(4) for y in range(6)]")
r("for a in np.linspace(0,1,9):","for a in (0,.45,.72,.9,1):"); r("for b in np.linspace(-1,1,11): v.append(on(","for b in np.linspace(-1,1,7): v.append(on(")
r("[[x*11+y,x*11+y+1,(x+1)*11+y+1,(x+1)*11+y] for x in range(8) for y in range(10)]","[[x*7+y,x*7+y+1,(x+1)*7+y+1,(x+1)*7+y] for x in range(4) for y in range(6)]")
r("if abs(a)<.72*math.pi: carp(","if abs(a)<.72*math.pi and ((math.sin(a)*W[int(i)]+math.cos(a)*U[int(i)])@VD<.45): carp(")
r("for a in np.linspace(0,1,6):\n        for b in np.linspace(-1,1,15)","for a in np.linspace(0,1,4):\n        for b in np.linspace(-1,1,9)"); r("[[p*15+q,p*15+q+1,(p+1)*15+q+1,(p+1)*15+q] for p in range(5) for q in range(14)]","[[p*9+q,p*9+q+1,(p+1)*9+q+1,(p+1)*9+q] for p in range(3) for q in range(8)]")
r("k=0\nwhile i<NS-5: r=rb","k=0; crest0=len(B['hair'].v)\nwhile i<NS-5: r=rb")
r("R=.017","R=.0205"); r("(1.1,.6,.4)); mesh('paladar'","(1.1,.6,.4),.05); mesh('paladar'"); r("(1,.5,.1)); mesh('suelo'","(1,.5,.1),.05); mesh('suelo'"); r("(1.1,.6,.4)); mesh('garganta'","(1.1,.6,.4),.06); mesh('garganta'"); r("(.5,.4,.4),.016)","(.5,.4,.4),.028)"); r("(.3,.75,.8),.012)","(.3,.75,.8),.02)"); r("for i in range(NS)],32)","for i in range(NS)],20)")
exec(s)
from scipy.spatial import cKDTree
import mathutils
tree=cKDTree(C); JAWM={'mandibula','suelo','lengua'}; BODY={'cuerpo','escamas','vientre'}
const=dict(paladar='#7a1426',suelo='#7a1426',garganta='#5a0f1c',lengua='#e4566a',brillo='#ffffff')
out={k:[] for k in 'P N C W Q U K'.split()}; idx=[[],[]]; off=0; cnt={}
for o in list(scn.collection.objects):
    if o.type!='MESH': continue
    me=o.data; nm=o.name.split('.')[0]; me.calc_loop_triangles(); n=len(me.vertices)
    P=np.empty(n*3); me.vertices.foreach_get('co',P); P=P.reshape(-1,3); Nn=np.empty(n*3); me.vertices.foreach_get('normal',Nn); Nn=Nn.reshape(-1,3)
    t=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',t)
    if nm in const: c=np.tile(rgb(const[nm]),(n,1))
    else: c=np.empty(n*4); me.color_attributes['col'].data.foreach_get('color',c); c=c.reshape(-1,4)[:,:3]
    w=np.zeros(n); k=np.zeros(n,int); q=np.full(n,-1.); u=np.zeros((n,3))
    if nm in B: w=np.array(B[nm].w,float); k=np.array(B[nm].j,int)
    if nm in JAWM: k[:]=1
    if nm in('ojo','brillo'): k[:]=2 if P[:,1].mean()>0 else 3
    if nm=='parpado': k[:]=4 if P[:,1].mean()>0 else 5
    m=np.zeros(n,bool); m[:]=nm in BODY
    if nm=='hair': m[crest0:]=True
    if m.any(): _,i=tree.query(P[m]); q[m]=i/(NS-1); u[m]=U[i]
    for a,b in zip('PNCWQUK',(P,Nn,c,w,q,u,k)): out[a].append(b)
    idx[1 if nm in('escamas','brillo','paladar','suelo','garganta') else 0].append(t+off); off+=n; cnt[nm]=cnt.get(nm,0)+len(t)//3
print(cnt,'triangulos',sum(cnt.values()),'vertices',off)
P,Nn,c,w,q,u,k=[np.concatenate(out[a]) for a in 'PNCWQUK']; I=np.concatenate(idx[0]+idx[1]); n0=sum(map(len,idx[0]))
# sombra de contacto por vértice
bvh=mathutils.bvhtree.BVHTree.FromPolygons([tuple(p) for p in P],[tuple(map(int,t)) for t in I.reshape(-1,3)])
rs=np.random.default_rng(1); D=rs.normal(size=(9,3)); D/=np.linalg.norm(D,axis=1)[:,None]; ao=np.zeros(len(P)); Lz=np.array(Matrix.Rotation(math.radians(-46),3,'Z')@Matrix.Rotation(math.radians(46),3,'X')@Vector((0,0,1)))
for i in range(len(P)):
    nn=Nn[i]; o_=Vector(P[i]+nn*.03); h=0
    for d in D: dd=d+nn*1.05; h+=bvh.ray_cast(o_,Vector(dd),.55)[0] is None
    lit=bvh.ray_cast(o_,Vector(Lz),6)[0] is None; ao[i]=.45*h/9+.55*lit
print('AO',ao.mean(),'luz',Lz)
srgb=lambda x: np.clip(np.where(x<=.0031308,x*12.92,1.055*np.clip(x,1e-9,None)**(1/2.4)-.055),0,1)
V_=np.zeros(len(P),dtype=[('p','<i2',3),('k','<u2'),('n','i1',3),('w','i1'),('c','u1',3),('ao','u1'),('u','i1',3),('z','i1'),('q','<i2'),('z2','<i2')])
SCL=5.5/32767; V_['p']=np.clip(np.round(P/SCL),-32767,32767); V_['k']=k; V_['n']=np.round(Nn*127); V_['w']=np.round(w*127); V_['c']=np.round(srgb(c)*255); V_['ao']=np.round(ao*255); V_['u']=np.round(u*127); V_['q']=np.round(q*32767)
print('stride',V_.dtype.itemsize,'rango',P.min(0),P.max(0)); open('v.bin','wb').write(V_.tobytes()); open('i.bin','wb').write(I.astype('<u4').tobytes()); print('n0',n0,'n',len(I))
import json; json.dump(dict(n0=int(n0),n=len(I),light=list(map(float,Lz))),open('m.json','w'))
