"""Bucle animado. python anim.py carpeta escala muestras [cuadros separados por coma]"""
import sys, os, time
OUTD=sys.argv[1]; os.makedirs(OUTD,exist_ok=True); NORENDER=True; N=96
s=open('/home/claude/dragon3d/head.py').read()
# pesos (0 raíz, 1 punta) y pertenencia a la mandíbula por vértice
s=s.replace("s.c=[]\n","s.c=[]; s.w=[]; s.j=[]\n",1).replace("    def addc(s,vf,c): v,f=vf;","    def addc(s,vf,c,w=None,j=0): v,f=vf; s.w.extend([0]*len(v) if w is None else w); s.j.extend([j]*len(v));")
s=s.replace("vf,c=lock(*a,**k); jw=k.get('jaw'); B['hair'].addc(vf,c)","vf,c=lock(*a,**k); B['hair'].addc(vf,c,np.repeat(np.linspace(0,1,22),18))")
def r(a,b):
    global s
    assert a in s,a; s=s.replace(a,b)
r("B['teeth'].addc((jt(q[0]),q[1]),c)","B['teeth'].addc((jt(q[0]),q[1]),c,None,1)")
r("B['hair'].addc((jt(vv),ff),c)","B['hair'].addc((jt(vv),ff),c,np.repeat(np.linspace(0,1,22),18),1)")
r("for i in range(120)],12),GOLD)","for i in range(120)],12),GOLD,np.repeat(np.linspace(0,1,120),12))")
r("B['gold'].addc((jt(q[0]),q[1]),GOLD)","B['gold'].addc((jt(q[0]),q[1]),GOLD,np.repeat(np.linspace(0,1,60),10),1)")
r("k=0\nwhile i<NS-5: r=rb","k=0; crest0=len(B['hair'].v)\nwhile i<NS-5: r=rb")
exec(s)
from scipy.spatial import cKDTree
tree=cKDTree(C); F0=np.stack([T,U,np.cross(T,U)],1)
def getco(o): a=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',a); return a.reshape(-1,3)
JAWM={'mandibula','suelo','lengua'}; BODY={'cuerpo','escamas','vientre'}; objs=[]
def embed(P): _,i=tree.query(P,workers=-1); return i,np.einsum('nij,nj->ni',F0[i],P-C[i])
for o in list(scn.collection.objects):
    if o.type!='MESH': continue
    nm=o.name.replace('_tinta','').split('.')[0]; P=getco(o); d=dict(o=o,P=P,nm=nm,w=None,j=None,body=None)
    if nm in B: d['w']=np.array(B[nm].w,float); d['j']=np.array(B[nm].j,bool)
    if nm in JAWM: d['j']=np.ones(len(P),bool)
    if nm in BODY: d['body']=(slice(None),)+embed(P)
    if nm=='hair': d['body']=(slice(crest0,None),)+embed(P[crest0:])
    if nm=='parpado': d['eye']=V(-.065,math.copysign(.395,P[:,1].mean()),.44)
    objs.append(d)
def rot(ax,a):
    c,s_=math.cos(a),math.sin(a); x,y,z={'x':(1,0,0),'y':(0,1,0),'z':(0,0,1)}[ax]; K=np.array([[0,-z,y],[z,0,-x],[-y,x,0]]); return np.eye(3)+s_*K+(1-c)*K@K
TAU=2*math.pi; PIV=V(1.75,.03,.12); ii=np.arange(NS)
bump=lambda t,c,w: math.exp(-(((t-c+.5)%1-.5)/w)**2)
def pose(t):
    p=TAU*t
    Rh=rot('z',math.radians(4.5)*math.sin(p))@rot('y',math.radians(-3.5)*math.sin(p+1.1)-math.radians(5)*bump(t,.62,.09))@rot('x',math.radians(3)*math.sin(p+2)); tr=V(.10*math.sin(p+.5)-.16*bump(t,.64,.08),.05*math.cos(p),.13*math.sin(p+.2))
    head=lambda P:(P-PIV)@Rh.T+PIV+tr
    dj=math.radians(4)*math.sin(p+.6)+math.radians(9)*bump(t,.62,.09)-math.radians(15)*bump(t,.76,.045)   # abre y muerde
    Rjw=rot('y',-dj)
    g=ss(8,95,ii)[:,None]; wav=np.sin(TAU*ii/105-p)[:,None]; wv2=np.cos(TAU*ii/130-p)[:,None]
    q=1-ss(0,75,ii)[:,None]; C2=C+q*(head(C)-C)+g*(U*.17*wav+np.cross(T,U)*.12*wv2)
    T2=np.gradient(C2,axis=0); T2/=np.linalg.norm(T2,axis=1)[:,None]; U2=q*(U@Rh.T)+(1-q)*U; U2=U2-T2*(U2*T2).sum(1)[:,None]; U2/=np.linalg.norm(U2,axis=1)[:,None]; F2=np.stack([T2,U2,np.cross(T2,U2)],1)
    bl=max(bump(t,.24,.022),bump(t,.30,.018)*0)
    for d in objs:
        P=d['P'].copy()
        if d['w'] is not None and d['nm'] in('hair','gold'):
            w=d['w'][:,None]; x=P[:,0:1]; y=P[:,1:2]; am=(.16 if d['nm']=='hair' else .20)*w**1.5; ph=x*1.9+y*1.3
            sway=np.c_[.25*np.cos(ph-p),.8*np.sin(ph*1.1-p+.8),1.0*np.sin(ph-p)+.35*np.sin(ph*2.1-2*p)]*am
        else: sway=None
        if d['j'] is not None and d['j'].any(): m=d['j']; P[m]=(P[m]-JP)@Rjw.T+JP
        if sway is not None: P=P+sway
        if 'eye' in d and bl>.02: c=d['eye']; P=(P-c)@rot('x',-math.copysign(1,c[1])*math.radians(78)*bl).T+c
        if d['body'] is None: P=head(P)
        else:
            sl_,i,L=d['body']; R2=np.einsum('nji,nj->ni',F2[i],L)+C2[i]
            if sway is not None: R2=R2+sway[sl_]
            P0=head(P); P0[sl_]=R2; P=P0
        me=d['o'].data; me.vertices.foreach_set('co',P.astype(np.float32).ravel()); me.update()
    for o,(x,y,z0,sp,ph,r0) in sparks:
        q=(t*sp+ph)%1; o.location=(x+.35*math.sin(TAU*(t+ph)),y,-5.6+q*9.6); k=r0*math.sin(q*math.pi)**.6*(.75+.25*math.sin(TAU*(3*t+ph))); o.scale=(k,)*3
gm=flat('chispa','#ffcf62',1.2); rm=flat('chispa2','#e2364c',1.1); rs=random.Random(4); sparks=[]
for k in range(34):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1); o=bpy.context.object; o.data.materials.append(gm if k%3 else rm); o.visible_shadow=False; dep=rs.uniform(-2.5,3.5); lat=rs.uniform(-3.4,3.4)
    sparks.append((o,(.1+lat*.77+dep*.63,-lat*.62+dep*.78,0,rs.choice((1,1,2)),rs.random(),rs.uniform(.015,.040))))
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); scn.collection.objects.link(co); scn.camera=co; cam.lens=35
pos=Vector((-6.6,-8.2,.6)); tgt=Vector((.12,-.13,-.85)); co.location=pos; co.rotation_euler=(tgt-pos).to_track_quat('-Z','Y').to_euler(); d_=(tgt-pos).normalized(); up=co.rotation_euler.to_matrix()@Vector((0,1,0)); right=co.rotation_euler.to_matrix()@Vector((1,0,0))
bpy.ops.mesh.primitive_circle_add(vertices=180,radius=4.7,fill_type='NGON',location=pos+d_*22+right*1.3+up*4.2,rotation=co.rotation_euler); bpy.context.object.data.materials.append(M['moon'])
sl2=bpy.data.lights.new('sol','SUN'); sl2.energy=3.4; sl2.angle=.01; so=bpy.data.objects.new('sol',sl2); so.rotation_euler=(math.radians(46),0,math.radians(-46)); scn.collection.objects.link(so)
w=bpy.data.worlds.new('w'); scn.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=lin('#0b0f19')
scn.render.engine='CYCLES'; cy=scn.cycles; cy.samples=SPP; cy.use_adaptive_sampling=True; cy.adaptive_threshold=.06; cy.adaptive_min_samples=6; cy.use_denoising=False; cy.max_bounces=1; cy.diffuse_bounces=0; cy.glossy_bounces=0; cy.transparent_max_bounces=16; cy.device='CPU'
scn.render.resolution_x=720; scn.render.resolution_y=1280; scn.render.resolution_percentage=int(SC*100); scn.view_settings.view_transform='Standard'; scn.render.image_settings.file_format='PNG'; scn.render.image_settings.compression=20
fr=[int(x) for x in sys.argv[4].split(',')] if len(sys.argv)>4 else range(N)
for k in fr:
    fn=f'{OUTD}/{k:03d}.png'
    if os.path.exists(fn): continue
    t0=time.time(); pose(k/N); t1=time.time(); scn.render.filepath=fn; bpy.ops.render.render(write_still=True); print('CUADRO',k,round(t1-t0,1),round(time.time()-t1,1),flush=True)
