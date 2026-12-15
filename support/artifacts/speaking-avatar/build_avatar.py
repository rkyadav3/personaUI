import bpy, math, csv, wave, os, random
from mathutils import Vector
from math import sin, cos, pi, sqrt
from pathlib import Path

root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(19)

def material(name, rgb, rough=.46, metal=0, subsurface=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    for key, value in {'Base Color':(*rgb,1),'Roughness':rough,'Metallic':metal,
                       'Subsurface Weight':subsurface}.items():
        p.inputs[key].default_value = value
    return m

skin = material('01 | warm umber skin', (.40,.173,.10), .48, 0, .10)
skinwarm = material('02 | ear and nose warmth', (.38,.137,.086), .5, 0, .08)
earshadow = material('03 | ear concha', (.19,.054,.038))
hair = material('04 | dark espresso hair', (.022,.013,.011), .59)
hairlight = material('05 | hair strand glints', (.040,.023,.019), .63)
beard = material('06 | short beard', (.060,.027,.020), .63)
brows = material('07 | brows and moustache', (.051,.023,.017), .65)
upper = material('08 | upper lip', (.253,.081,.063), .45, 0, .04)
lower = material('09 | lower lip', (.37,.128,.104), .45, 0, .05)
mouth = material('10 | mouth interior', (.049,.010,.013))
teeth = material('11 | enamel', (.76,.61,.49), .31)
sclera = material('12 | warm eye white', (.63,.51,.445), .28)
iris = material('13 | dark brown irises', (.069,.027,.015), .24)
pupil = material('14 | pupil', (.012,.006,.005), .18)
metal = material('15 | antique brass glasses', (.50,.26,.103), .25, .78)
glass = bpy.data.materials.new('16 | subtle violet lens sheen')
glass.use_nodes = True
n = glass.node_tree.nodes
out = n.get('Material Output')
mix = n.new('ShaderNodeMixShader')
mix.inputs[0].default_value = .075
clear = n.new('ShaderNodeBsdfTransparent')
coat = n.get('Principled BSDF')
coat.inputs['Base Color'].default_value = (.32,.25,.49,1)
coat.inputs['Metallic'].default_value = .23
coat.inputs['Roughness'].default_value = .22
for a,b in [(clear.outputs[0],mix.inputs[1]),(coat.outputs[0],mix.inputs[2]),(mix.outputs[0],out.inputs[0])]:
    glass.node_tree.links.new(a,b)
glass.surface_render_method = 'DITHERED'
shirt = material('17 | slate blue oxford', (.080,.157,.244), .72)
collar = material('18 | collar and seam', (.135,.233,.345), .68)
base = material('19 | midnight blue pedestal', (.024,.065,.095), .42, .25)
floor = material('20 | deep teal studio', (.023,.070,.078), .76)

def finish(o, name, mat, smooth=True):
    o.name = name
    o.data.materials.append(mat)
    if smooth and o.type == 'MESH':
        for face in o.data.polygons:
            face.use_smooth = True
    return o

head_parts = []
def tracking(o, attached):
    if attached:
        head_parts.append(o)
    return o

def ell(name, point, scale, mat, attached=True, tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=1, location=point)
    o = bpy.context.object
    o.scale = scale
    o.rotation_euler.y = tilt
    return tracking(finish(o,name,mat), attached)

def mesh(name, points, faces, mat, attached=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(points, [], faces)
    d.update()
    o = bpy.data.objects.new(name,d)
    scene.collection.objects.link(o)
    return tracking(finish(o,name,mat), attached)

def tube(name, points, radius, mat, attached=True, closed=False):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 3
    data.resolution_u = 10
    s = data.splines.new('BEZIER')
    s.bezier_points.add(len(points)-1)
    for bp, co in zip(s.bezier_points, points):
        bp.co = co
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    s.use_cyclic_u = closed
    obj = bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    return tracking(finish(obj,name,mat),attached)

def loft(name, rows, mat, attached=True):
    count = 64
    verts = []
    for z,xr,yr,yc in rows:
        for i in range(count):
            a = i*2*pi/count
            x = xr*cos(a)
            y = yc+yr*sin(a)
            if sin(a) < 0 and name == 'Face | sculpted silhouette':
                y -= .036*(abs(cos(a))**2)*abs(sin(a))
            verts.append((x,y,z))
    faces = [tuple(range(count-1,-1,-1))]
    for level in range(len(rows)-1):
        for i in range(count):
            a = level*count+i
            b = level*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    faces.append(tuple(range((len(rows)-1)*count,len(rows)*count)))
    o = mesh(name,verts,faces,mat,attached)
    sub = o.modifiers.new('Smooth sculpted silhouette','SUBSURF')
    sub.levels = 2
    return o

shoulders = loft('Wardrobe | shoulders', [
    (.12,.87,.42,.09),(.16,.91,.43,.09),(.32,.92,.435,.09),
    (.48,.79,.39,.09),(.63,.42,.30,.06),(.70,.29,.258,.06),
    (.74,.27,.25,.06)],shirt,False)
ell('Anatomy | neck',(0,.069,.763),(.277,.258,.43),skin,False)
for side in (-1,1):
    o = mesh('Wardrobe | collar leaf',[(side*.10,-.220,.66),(side*.25,-.15,.79),
        (side*.40,-.218,.64),(side*.235,-.315,.46)],[(0,1,2,3)],collar,False)
    m=o.modifiers.new('Fabric thickness','SOLIDIFY')
    m.thickness=.023
    m=o.modifiers.new('Rounded stitching edge','BEVEL')
    m.width=.018
    m.segments=3
tube('Wardrobe | placket',[(0,-.322,.59),(.018,-.347,.4),(.025,-.353,.19)],.009,collar,False)
ell('Wardrobe | shirt button',(.026,-.356,.294),(.019,.009,.019),metal,False)

face = loft('Face | sculpted silhouette', [
    (.83,.045,.103,-.01),(.89,.22,.231,-.09),(.99,.343,.324,-.04),
    (1.13,.425,.383,-.007),(1.29,.479,.413,.013),(1.45,.502,.422,.023),
    (1.61,.515,.405,.027),(1.75,.523,.405,.043),(1.89,.514,.392,.065),
    (2.01,.474,.345,.070),(2.12,.368,.296,.085),(2.21,.233,.193,.102),
    (2.25,.068,.076,.105)],skin,False)

for s in (-1,1):
    ell('Ear | pinna', (s*.513,-.011,1.415),(.105,.136,.185),skinwarm,tilt=s*.17)
    ell('Ear | recessed concha', (s*.565,-.123,1.423),(.044,.019,.092),earshadow,tilt=s*.22)
    tube('Ear | inner helix',[(s*.532,-.140,1.350),(s*.574,-.146,1.414),(s*.553,-.14,1.489)],.0135,skinwarm)

# Continuous nose with gentle blend into brow and cheek planes.
loft('Nose | bridge and rounded tip',[
    (1.288,.061,.041,-.423),(1.312,.101,.067,-.441),
    (1.35,.117,.114,-.447),(1.398,.088,.121,-.444),(1.46,.059,.114,-.411),
    (1.57,.055,.082,-.378),(1.685,.060,.059,-.352),(1.735,.046,.029,-.357)
],skinwarm)
for s in (-1,1):
    ell('Nose | ala',(s*.087,-.461,1.346),(.057,.046,.037),skinwarm)
    ell('Nose | nostril',(s*.070,-.496,1.323),(.033,.018,.012),earshadow,tilt=s*.14)

def controller_driver(owner, prop, rig, bone, channel, expression, index=None):
    fc = owner.driver_add(prop) if index is None else owner.driver_add(prop,index)
    d = fc.driver
    d.type='SCRIPTED'
    v=d.variables.new()
    v.name='value'
    v.type='SINGLE_PROP'
    v.targets[0].id=rig
    v.targets[0].data_path=f'pose.bones["{bone}"]["{channel}"]'
    d.expression=expression

def eye_outline(s, x, lift, top=True):
    y = -.408 + .056*(abs(x-.20)/.143)**1.7 + .036*(x-.20)
    return (s*x,y,1.604+lift+(x-.20)*.022)

eyelids = []
for s in (-1,1):
    center=.206
    # Almond-shaped exposed eye surface with an exact matching eyelid outline.
    eye_pts=[]
    for j in range(7):
        a=j/6
        for i in range(23):
            t=i/22
            x=.076+.258*t
            arc=sin(pi*t)**.76
            _,y,z=eye_outline(s,x, (a*.105-.048)*arc)
            eye_pts.append((s*x,y-.020*arc*sin(pi*a),z))
    eye_faces=[(j*23+i,j*23+i+1,(j+1)*23+i+1,(j+1)*23+i) for j in range(6) for i in range(22)]
    mesh('Eyes | almond sclera',eye_pts,eye_faces,sclera)
    ell('Eyes | brown iris',(s*center,-.431,1.609),(.045,.012,.043),iris)
    ell('Eyes | pupil',(s*center,-.441,1.609),(.020,.006,.022),pupil)
    for upper_lid in (True,False):
        edge = .058 if upper_lid else -.048
        broad = .079 if upper_lid else -.047
        points=[]; closed_points=[]
        for j in range(5):
            for i in range(25):
                t=i/24
                x=.071+.268*t
                arc=sin(pi*t)**.68
                _,y,z=eye_outline(s,x,0)
                skin_y = -.385 + .057*(abs(x-.20)/.15)**1.5 + .055*(x-.20)
                f=j/4
                oy=y-.032*arc
                points.append((s*x, oy*(1-f)+skin_y*f, z+(edge+broad*f)*arc))
                closed_points.append((s*x, (oy-.005)* (1-f)+skin_y*f, z+(-.009*(1-f)+(edge+broad)*f)*arc))
        faces=[(j*25+i,j*25+i+1,(j+1)*25+i+1,(j+1)*25+i) for j in range(4) for i in range(24)]
        obj=mesh('Eyes | '+('upper' if upper_lid else 'lower')+' lid',points,faces,skin)
        obj.shape_key_add(name='Basis')
        blink=obj.shape_key_add(name='Blink')
        for vertex, point in zip(blink.data,closed_points):
            vertex.co=point
        eyelids.append((blink,s))
    brow=[]
    for i in range(7):
        t=i/6
        x=.094+.248*t
        brow.append((s*x,-.421+.087*t*t,1.717+.041*sin(pi*t)-.019*t))
    tube('Brows | sculpted arch',brow,.016,brows)
    for i in range(19):
        t=i/19
        x=.094+.248*t
        y=-.432+.087*t*t
        z=1.717+.041*sin(pi*t)-.019*t
        tube('Brows | strand',[(s*x,y,z-.006),(s*(x+.012),y-.002,z+.009)],.0022,hairlight)

# Short swept cap with a shaped hairline and individual surface accents.
def scalp(a,t, extra=0):
    front=max(0,-sin(a))
    cutoff=1.93-.88*front+.078*sin(a*3)+.043*cos(a*5)
    th=.015+t*cutoff
    ripple=(.012*sin(29*a+7*t)+.009*cos(17*a-13*t))*sin(th)
    width=.536 + ripple + extra
    length=.463 + ripple + extra
    return (width*sin(th)*cos(a), .055+length*sin(th)*sin(a), 1.815+(.543+extra)*cos(th)+ripple)
cap=[]
for j in range(31):
    for i in range(88):
        cap.append(scalp(i*2*pi/88,j/30))
faces=[(j*88+i,j*88+(i+1)%88,(j+1)*88+(i+1)%88,(j+1)*88+i) for j in range(30) for i in range(88)]
mesh('Hair | swept short cut',cap,faces,hair)
for i in range(180):
    a=random.uniform(0,2*pi)
    t=random.uniform(.23,.96)
    extent=random.uniform(.05,.13)
    strands=[scalp(a-.16*k/3,t+extent*k/3,.006) for k in range(4)]
    tube('Hair | swept accent',strands,random.uniform(.0012,.0025),hairlight)

# Jawline stubble follows the face silhouette while leaving the lips clear.
def lower_profile(z):
    rows=[(.87,.15,.172,-.058),(.93,.274,.267,-.079),(.99,.35,.329,-.045),
          (1.13,.428,.386,-.007),(1.29,.48,.415,.013),(1.45,.50,.423,.023)]
    for lo,hi in zip(rows,rows[1:]):
        if lo[0] <= z <= hi[0]:
            t=(z-lo[0])/(hi[0]-lo[0])
            return tuple(a*(1-t)+b*t for a,b in zip(lo[1:],hi[1:]))
    return rows[-1][1:]

def beard_point(a,z,extra):
    xr,yr,yc=lower_profile(z)
    return ((xr+extra)*cos(a),yc+(yr+extra)*sin(a)-.036*cos(a)**2*abs(sin(a)),z)

def beard_top(a):
    return 1.15+.259*abs(cos(a))**2.8+.009*sin(25*a)

beard_points=[]
for j in range(22):
    for i in range(53):
        a=pi+.16+i*(pi-.32)/52
        bottom=.878+.19*abs(cos(a))**1.8
        z=bottom+(beard_top(a)-bottom)*j/21
        beard_points.append(beard_point(a,z,.011))
beard_faces=[(j*53+i,j*53+i+1,(j+1)*53+i+1,(j+1)*53+i) for j in range(21) for i in range(52)]
beard_surface = mesh('Groom | trimmed beard',beard_points,beard_faces,beard,False)
for i in range(170):
    a=random.uniform(pi+.20,2*pi-.20)
    low=.908+.19*abs(cos(a))**1.8
    z=random.uniform(low,max(low+.004,beard_top(a)-.01))
    tube('Groom | beard stubble',[beard_point(a,z,.015),beard_point(a+.014,z-.016,.015)],.0018,hairlight)
for s in (-1,1):
    tube('Groom | soft moustache',[(s*.018,-.439,1.286),(s*.073,-.435,1.280),
         (s*.127,-.419,1.259),(s*.168,-.403,1.225)],.020,brows)

for s in (-1,1):
    rim=[]
    for i in range(32):
        a=i*2*pi/32
        x=.234+.198*cos(a)*(1+.13*sin(a))
        z=1.608+.176*sin(a)+.021*cos(a)
        rim.append((s*x,-.482+.118*(x/.46)**2,z))
    tube('Eyewear | rounded brass rim',rim,.0105,metal,closed=True)
    mesh('Eyewear | translucent lens',[(s*.234,-.475,1.608)]+rim,
         [(0,1+i,1+(i+1)%32) for i in range(32)],glass)
    ell('Eyewear | hinge',(s*.439,-.356,1.666),(.028,.020,.017),metal)
    tube('Eyewear | temple arm',[(s*.431,-.361,1.666),(s*.490,-.268,1.659),(s*.530,-.044,1.625),(s*.534,.081,1.539)],.011,metal)
tube('Eyewear | narrow bridge',[(-.058,-.471,1.642),(0,-.490,1.660),(.058,-.471,1.642)],.010,metal)

arm=bpy.data.armatures.new('Avatar animation rig')
rig=bpy.data.objects.new('RIG | head and speech controls',arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name, point, endpoint, parent=None, deform=True):
    b=arm.edit_bones.new(name)
    b.head=point
    b.tail=endpoint
    b.parent=parent
    b.use_deform=deform
    return b
neck=bone('Neck',(0,.05,.36),(0,.05,.91))
head=bone('Head',(0,.04,.91),(0,.04,1.79),neck)
bone('Jaw',(0,-.04,1.36),(0,-.04,1.04),head)
bone('Face controls',(.72,0,1.2),(.72,0,1.56),head,False)
bpy.ops.object.mode_set(mode='OBJECT')
rig.show_in_front=True
rig.hide_render=True
arm.display_type='STICK'

def parent_to_bone(obj, name):
    bpy.context.view_layer.update()
    mat=obj.matrix_world.copy()
    obj.parent=rig
    obj.parent_type='BONE'
    obj.parent_bone=name
    obj.matrix_world=mat

for obj in head_parts:
    parent_to_bone(obj,'Head')
for obj in [face,beard_surface]:
    hm=obj.vertex_groups.new(name='Head')
    jm=obj.vertex_groups.new(name='Jaw')
    for v in obj.data.vertices:
        jaw=max(0,min(.86,(1.24-v.co.z)/.37)) * max(0,min(1,(.17-v.co.y)/.24))
        hm.add([v.index],1-jaw,'REPLACE')
        if jaw:
            jm.add([v.index],jaw,'REPLACE')
    mod=obj.modifiers.new('Head and jaw deformation','ARMATURE')
    mod.object=rig
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.modifier_move_up(modifier=mod.name)

ctrl=rig.pose.bones['Face controls']
for channel, desc in {
    'Open':'Open the mouth for vowels',
    'Wide':'Spread the corners for EE and IH',
    'Round':'Purse the lips for O and W',
    'Press':'Seal the lips for M, B and P',
    'Bite':'Raise the lower lip for F and V',
    'Blink L':'Close the left eye',
    'Blink R':'Close the right eye',
}.items():
    ctrl[channel]=0.0
    ctrl.id_properties_ui(channel).update(min=0,max=1,soft_min=0,soft_max=1,description=desc)

for key,s in eyelids:
    controller_driver(key,'value',rig,'Face controls','Blink L' if s==1 else 'Blink R','value')

controller_driver(rig.pose.bones['Jaw'],'rotation_euler',rig,'Face controls','Open','0.13*value',0)

# The lip geometry and the inside of the mouth share the same shape controls.
mouth_channels=['Open','Wide','Round','Press','Bite']
def lip_point(t,j,kind,shape):
    arc=max(0,1-t*t)**.64
    x=.171*t
    y=-.459+.064*abs(t)**1.8
    z=1.212+.008*(1-t*t)+.005*t
    top=.008*arc
    bottom=-.011*arc
    if shape=='Open':
        bottom-=.134*arc
        top+=.012*arc
    if shape=='Wide':
        x*=1.24
        bottom-=.036*arc
        top+=.013*arc
    if shape=='Round':
        x*=.58
        y-=.045*arc
        bottom-=.062*arc
        top+=.036*arc
    if shape=='Press':
        top-=.010*arc
        bottom+=.010*arc
        y-=.009*arc
    if shape=='Bite':
        bottom+=.009*arc
        y-=.017*arc*(1 if kind=='lower' else .3)
    if kind=='upper':
        z+=top+j*(.025+ .014*sin(pi*abs(t)))*arc
        y-=sin(pi*j)*.019*arc
    elif kind=='lower':
        z+=bottom-j*.038*arc
        y-=sin(pi*j)*.024*arc
    elif kind=='teeth':
        z+=top-.004-j*.035*arc
        y+=.009
    else:
        z+=bottom*(1-j)+top*j
        y+=.014
    return (x,y,z)

for kind,mat in [('cavity',mouth),('teeth',teeth),('upper',upper),('lower',lower)]:
    def points(shape):
        return [lip_point(-1+2*i/36,j/6,kind,shape) for j in range(7) for i in range(37)]
    faces=[(j*37+i,j*37+i+1,(j+1)*37+i+1,(j+1)*37+i) for j in range(6) for i in range(36)]
    obj=mesh('Mouth | '+kind,points('Basis'),faces,mat,False)
    obj.shape_key_add(name='Basis')
    for shape in mouth_channels:
        key=obj.shape_key_add(name=shape)
        for vertex,p in zip(key.data,points(shape)):
            vertex.co=p
        controller_driver(key,'value',rig,'Face controls',shape,'value')
    parent_to_bone(obj,'Head')

shapes={
    0:(0,0,0,0,0),1:(.72,.10,0,0,0),2:(.84,.12,0,0,0),3:(.38,0,.61,0,0),
    4:(.26,.65,0,0,0),5:(.4,0,.18,0,0),6:(.15,.78,0,0,0),
    7:(.08,0,.80,0,0),8:(.24,0,.85,0,0),9:(.65,0,.17,0,0),10:(.45,0,.38,0,0),
    11:(.66,.25,0,0,0),12:(.39,.14,0,0,0),13:(.22,0,.30,0,0),14:(.29,.30,0,0,0),
    15:(.1,.47,0,0,0),16:(.15,.23,.30,0,0),17:(.20,.42,0,0,0),18:(.04,.08,0,0,.85),
    19:(.15,.24,0,0,0),20:(.22,.14,0,0,0),21:(0,0,0,1,0),
}
fps=30
offset=13
with (root/'visemes.csv').open() as f:
    events={}
    for ts,vid,duration in csv.reader(f):
        frame=round(float(ts)*fps)+offset
        values=shapes[int(vid)]
        if frame in events:
            values=tuple(a*.67+b*.33 for a,b in zip(events[frame],values))
        events[frame]=values
for frame,values in sorted({1:shapes[0],**events,192:shapes[0]}.items()):
    for channel,value in zip(mouth_channels,values):
        ctrl[channel]=value
        ctrl.keyframe_insert(data_path=f'["{channel}"]',frame=frame,group='Visemes | speech')
for side, timings in [('L',(8,64,146)),('R',(8,64,146))]:
    for peak in timings:
        for frame,value in [(peak-3,0),(peak,1),(peak+3,0)]:
            ctrl['Blink '+side]=float(value)
            ctrl.keyframe_insert(data_path=f'["Blink {side}"]',frame=frame,group='Eyes | blink')
for frame,pitch,roll,yaw in [(1,0,-.02,.065),(20,-.018,.015,.032),(38,.042,-.01,.02),
        (67,.01,-.025,.035),(88,-.025,-.01,.056),(114,.022,.013,.02),(139,-.02,.021,-.014),
        (156,.013,.002,.026),(192,0,-.02,.065)]:
    pb=rig.pose.bones['Head']
    pb.rotation_mode='XYZ'
    pb.rotation_euler=(pitch,yaw,roll)
    pb.keyframe_insert(data_path='rotation_euler',frame=frame,group='Head | performance')
rig.animation_data.action.name='Greeting | Hi there. Welcome to my portfolio.'
scene.render.fps=fps
scene.frame_end=192
editor=scene.sequence_editor_create()
sound=editor.strips.new_sound('Greeting | synthetic demo voice','//dialogue.wav',channel=1,frame_start=offset) if bpy.data.filepath else editor.strips.new_sound('Greeting | synthetic demo voice',str(root/'dialogue.wav'),channel=1,frame_start=offset)
sound.sound.pack()
for label,f in [('Demo begins',1),('Hi there.',offset),('Welcome to my portfolio.',78),('End',192)]:
    scene.timeline_markers.new(label,frame=f)
scene.sync_mode='AUDIO_SYNC'

def cylinder(name,radius,depth,z,mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=radius,depth=depth,location=(0,.06,z))
    obj=finish(bpy.context.object,name,mat)
    obj.scale.y=.70
    mod=obj.modifiers.new('Rounded lip','BEVEL')
    mod.width=.024
    mod.segments=3
    obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')

cylinder('Display | pedestal',.99,.13,.069,base)
cylinder('Display | brass accent',.973,.033,.048,metal)
bpy.ops.mesh.primitive_plane_add(size=200)
finish(bpy.context.object,'Studio | ground',floor)
def aim(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(.59,-6.5,1.77))
cam=bpy.context.object
cam.name='Camera | portrait'
cam.data.type='ORTHO'
cam.data.ortho_scale=2.88
aim(cam,(0,0,1.19))
scene.camera=cam
for name,loc,energy,color,size,target in [
    ('Key',(-3,-4,4.6),420,(1,.81,.65),3.6,(0,0,1.45)),
    ('Fill',(3,-4,2.6),265,(.70,.82,1),3.0,(0,0,1.38)),
    ('Rim',(1.8,1.9,3.9),490,(.56,.84,1),2.8,(0,0,1.48)),
]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    o=bpy.context.object
    o.name='Studio | '+name
    o.data.energy=energy
    o.data.size=size
    o.data.color=color
    aim(o,target)
scene.world=bpy.data.worlds.new('Studio ambience')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.17,.20,.24,1)
scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.35

notes=bpy.data.texts.new('START HERE')
notes.write('SPEAKING PORTRAIT\n\nPlay the timeline to hear the packed dialogue and see the animation.\nSelect the armature and enter Pose Mode to pose Neck and Head.\nOn the Face controls bone, open Bone Properties > Custom Properties for mouth and blink controls.\nThe Open control drives the jaw bone automatically.\nThe Greeting action contains head motion, speech shapes, and blinks.\n\nDemo line: Hi there. Welcome to my portfolio.\nAudio: Windows Microsoft David Desktop, synthetic speech.\n')

scene.render.engine='BLENDER_EEVEE'
scene.eevee.taa_render_samples=20
scene.render.resolution_x=800
scene.render.resolution_y=920
scene.render.resolution_percentage=100
scene.frame_set(45)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.region_3d.view_perspective='CAMERA'
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'

scene.render.image_settings.file_format='PNG'
scene.render.use_sequencer=False
scene.render.filepath=str(root/'avatar_preview.png')
bpy.ops.render.render(write_still=True)

scene.frame_set(1)
scene.render.use_sequencer=True
scene.render.resolution_percentage=64
scene.eevee.taa_render_samples=5
scene.render.image_settings.media_type='VIDEO'
scene.render.ffmpeg.format='MPEG4'
scene.render.ffmpeg.codec='H264'
scene.render.ffmpeg.audio_codec='AAC'
scene.render.ffmpeg.constant_rate_factor='MEDIUM'
scene.render.filepath='//speaking_demo.mp4'
bpy.ops.wm.save_as_mainfile(filepath=str(root/'speaking_avatar.blend'))
assert len(rig.pose.bones)==4
assert sound.sound.packed_file
print('AVATAR SCENE SAVED', len(scene.objects), len(events), flush=True)
