"""Blender 4.5: blender -b -t 6 -P kirche.py -- <output directory>"""
import bpy
import sys
from pathlib import Path
from math import sin, cos, pi, copysign, radians
from mathutils import Vector

# --game erzeugt die drei Detailstufen für public/models.
game = '--game' in sys.argv
out = Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.render.resolution_x = 820
scene.render.resolution_y = 940
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new("Winterabend")
scene.world.color = (.23,.29,.49)
scene.render.film_transparent = True
bpy.context.preferences.filepaths.save_version = 0

def material(name, color, glow=0, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    rgba = tuple((int(color[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    m.diffuse_color = rgba
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = .42
    b.inputs['Emission Color'].default_value = rgba
    b.inputs['Emission Strength'].default_value = glow
    return m

ivory = material('Elfenbein','ffe5bf')
brown = material('Kastanie','78391e')
trim = material('Honig','d97c2e')
wood = material('Nussbaum','934522')
snow = material('Neuschnee','ebf3ff')
stone = material('Stufen','c5b3a5')
gold = material('Messing','ed8c07',.03,.54)
light = material('Kerzenschein','ffb731',2.4)
star = material('Stern','ffc52e',.86,.22)
dial = material('Zifferblatt','ffda8b',.62)
blue = material('Petrol','174969')
dark = material('Schatten','381c1a')

def finish(o,name,m,r=0):
    o.name = name
    o.data.materials.append(m)
    if r:
        bevel = o.modifiers.new('Rundung','BEVEL')
        bevel.width = r
        bevel.segments = 2
        bevel.harden_normals = True
        o.modifiers.new('Flächennormalen','WEIGHTED_NORMAL')
    return o

def geo(name,points,faces,m,r=0,smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points,[],faces)
    data.update()
    o = bpy.data.objects.new(name,data)
    scene.collection.objects.link(o)
    if smooth:
        for p in data.polygons:
            p.use_smooth = len(p.vertices)==4
    return finish(o,name,m,r)

def box(name,p,d,m,r=.025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p)
    o = bpy.context.object
    o.dimensions = d
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,m,r)

def ball(name,p,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=r,location=p)
    bpy.ops.object.shade_smooth()
    return finish(bpy.context.object,name,m)

def tube(name,p,r,h,m,axis='z',edge=.015):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r,depth=h,location=p)
    o=bpy.context.object
    if axis=='y':
        o.rotation_euler.x=pi/2
    if axis=='x':
        o.rotation_euler.y=pi/2
    return finish(o,name,m,edge)

def rings(name,rows,m,closed=False):
    count=len(rows[0])
    faces=[]
    for i in range(len(rows)-1+int(closed)):
        a,b=i*count,(i+1)%len(rows)*count
        for j in range(count):
            k=(j+1)%count
            faces.append((a+j,a+k,b+k,b+j))
    if not closed:
        faces.extend([list(reversed(range(count))),list(range(b,b+count))])
    return geo(name,[p for row in rows for p in row],faces,m,smooth=True)

def signed(v,k):
    return copysign(abs(v)**k,v)

def shell(name,profile,m,power=1):
    return rings(name,[[(r*signed(cos(a),power),r*signed(sin(a),power),z)
                       for a in angles] for z,r in profile],m)

def plate(name,outline,depth,m,r=.02):
    n=len(outline)
    pts=[(x,y,z) for y in (-depth/2,depth/2) for x,z in outline]
    faces=[list(range(n)),list(reversed(range(n,2*n)))]
    for i in range(n):
        j=(i+1)%n
        faces.append((i,i+n,j+n,j))
    return geo(name,pts,faces,m,r)

def arch(name,x,y,z,width,height,depth,m,r=.025,side=0):
    rad=width/2
    outline=[(-rad,0),(rad,0)]+[(rad*cos(pi*i/24),height-rad+rad*sin(pi*i/24)) for i in range(25)]
    o=plate(name,outline,depth,m,r)
    o.location=(x,y,z)
    o.rotation_euler.z=side*pi/2
    return o

def cut(o,cutter):
    mod=o.modifiers.new('Öffnung','BOOLEAN')
    mod.operation='DIFFERENCE'
    mod.object=cutter
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)

angles=[2*pi*i/64 for i in range(64)]
# Portalhöhe 2,70 m. Glockensohle 3,45 und Spitze 5,96 Portalhöhen.
tower=shell('Turm',[(0,2.38),(.25,2.36),(2,2.2),(4,2.04),(6,1.9),
                     (8,1.78),(10,1.68),(11.64,1.64)],ivory,.7)
cut(tower,arch('Glockenbogen',0,0,9.42,2.32,1.97,6,ivory,0))
cut(tower,arch('Seitlicher Glockenbogen',0,0,9.44,1.78,1.89,6,ivory,0,1))
cut(tower,arch('Eingang',0,-2.16,-.1 if game else .47,1.76,3.3 if game else 2.73,2.34 if game else 1.12,ivory,0))
cut(tower,arch('Balkonnische',0,-1.92,4.32,1.42,2.23,.84,ivory,0))
if game:
    # Die Turmhalle führt durch die Rückwand ins Schiff. Auch der Treppenschacht
    # muss bis zur Glockenstube offen sein.
    cut(tower,box('Schacht',(0,0,4.7),(2.12,3.08,9.85),ivory,0))
    cut(tower,arch('Durchgang',0,2,-.12,1.84,2.59,2.0,ivory,0))
for face in tower.data.polygons:
    face.use_smooth = abs(face.normal.y)<.999 and abs(face.normal.z)<.1
bevel=tower.modifiers.new('Laibung','BEVEL')
bevel.width=.058
bevel.segments=3
bevel.angle_limit=.46
tower.modifiers.new('Putz','WEIGHTED_NORMAL').keep_sharp=True
shell('Turmhelm Holz',[(11.47,1.6),(11.5,1.84),(11.59,1.96),(11.74,2),(11.96,2),(12,1.85)],brown,.81)
shell('Turmhelm Schnee',[(11.73,1.93),(11.78,2.03),(11.9,2.07),(12.08,2.03),
    (12.27,1.92),(12.55,1.68),(12.91,1.35),(13.32,1.02),(13.8,.71),
    (14.32,.42),(14.91,.145),(15,.08)],snow,.81)
tube('Spitze',(0,0,15.09),.066,.42,gold)
pts=[]
for i in range(10):
    a=pi/2+i*pi/5
    r=.48 if i%2==0 else .233
    pts.append((r*cos(a),r*sin(a)))
plate('Turmstern',pts,.18,star,.05).location=(0,0,15.61)
tube('Glockenjoch',(0,0,10.93),.09,1.56,brown,'x')
for side in (-1,1):
    tube('Aufhängung',(side*.63,0,11.21),.056,.63,brown)
bell=shell('Glocke',[(-1.25,.04),(-1.32,.54),(-1.35,.61),(-1.31,.66),(-1.23,.66),
    (-1.12,.54),(-.98,.47),(-.53,.39),(-.37,.35),(-.25,.25),(-.2,.09),(.03,.085)],gold)
bell.location=(0,0,10.98)
ball('Klöppel',(0,0,-1.37),.108,gold).parent=bell
# Zifferblatt mit unabhängigen Zeigern.
tube('Uhr',(0,-1.926,8.22),.73,.27,trim,'y',.055)
tube('Zifferblatt',(0,-2.066,8.22),.614,.04,dial,'y')
for i in range(12):
    a=i*pi/6
    tick=box('Index',(.51*sin(a),-2.095,8.22+.51*cos(a)),(.032,.025,.095),dark,.01)
    tick.rotation_euler.y=a
for name,length,angle in [('Stunde',.29,.94),('Minute',.43,-.94)]:
    hand=box(name,(0,-2.122,8.22),(.07,.04,length),dark,0 if game else .013)
    for v in hand.data.vertices:
        v.co.z+=length/2
    hand.rotation_euler.y=angle
ball('Nabe',(0,-2.15,8.22),.066,brown)

def double_door(name,y,z,width,height,m):
    rad=width/2
    for s in (-1,1):
        outline=[(0,0),(rad,0)]+[(rad*cos(i*pi/40),height-rad+rad*sin(i*pi/40)) for i in range(21)]
        outline=[(s*(x-rad),h) for x,h in outline]
        if s<0:
            outline.reverse()
        leaf=plate(name+(' links' if s<0 else ' rechts'),outline,.105,m,.02)
        leaf.location=(s*rad,y,z)
        ball('Knauf',(-s*rad*.79,-.092,height*.41),width*.064,gold).parent=leaf
        box('Fuge',(-s*rad*.49,-.054,(height-.18)*.5),(.016,.01,height-.18),dark,.003).parent=leaf

def arch_frame(name,x,y,z,width,height,band,depth,side=0):
    # Der Falz bleibt offen. Türblatt oder Glas sitzen hinter der Vorderkante.
    radius=width/2
    spring=height-radius
    outer=radius+band
    path=[(radius,0),(outer,0)]
    for i in range(33):
        a=pi*i/32
        path.append((outer*cos(a),spring+outer*sin(a)))
    path.extend([(-outer,0),(-radius,0)])
    for i in reversed(range(33)):
        a=pi*i/32
        path.append((radius*cos(a),spring+radius*sin(a)))
    frame=plate(name,path,depth,trim,band*.23)
    frame.location=(x,y,z)
    frame.rotation_euler.z=side*pi/2

arch_frame('Portalrahmen',0,-2.22,.51,1.67,2.68,.25,.66)
double_door('Portal',-2.16,.51,1.71,2.7,wood)
# Drei halbrunde Stufen, an der Turmwand gerade abgeschlossen.
for i in range(3):
    radius=1.89-.29*i
    arc=[(radius*cos(j*pi/48),radius*sin(j*pi/48)) for j in range(49)]
    step=plate('Stufe',arc,(i+1)*.17,stone,.045)
    step.rotation_euler.x=pi/2
    step.location=(0,-1.91,(i+1)*.085)

arch_frame('Balkonrahmen',0,-1.945,4.36,1.32,2.14,.167,.49)
double_door('Spieluhr',-1.865,4.36,1.355,2.16,wood)
deck=tube('Balkon',(0,-2.05,4.25),1.15,.26,wood,edge=.068)
deck.scale.y=.61
rail_outline=[(1.15*cos(j*pi/32),1.15*.61*sin(j*pi/32)) for j in range(33)]
rail_outline.extend((.98*cos(j*pi/32),.98*.61*sin(j*pi/32)) for j in reversed(range(33)))
handrail=plate('Handlauf',rail_outline,.16,wood,.052)
handrail.rotation_euler.x=pi/2
handrail.location=(0,-2.05,4.94)
for i in range(9):
    a=pi*i/8
    tube('Baluster',(1.06*cos(a),-2.05-.63*sin(a),4.61),.065,.55,wood)
for s in (-1,1):
    box('Konsole',(s*.68,-2.21,4.01),(.22,.55,.49),brown,.08).rotation_euler.x=.25
    x=s*1.52
    tube('Wandhaken',(x,-2.07,2.81),.072,.53,brown,'y')
    tube('Leuchte',(x,-2.39,2.34),.211,.44,light,edge=.055)
    bpy.ops.mesh.primitive_cone_add(vertices=8,radius1=.342,radius2=.071,depth=.2,location=(x,-2.39,2.66))
    finish(bpy.context.object,'Laternenhaube',brown,.025)
    tube('Fuß',(x,-2.39,2.1),.213,.072,brown)
    for dx in [-.185,.185]:
        box('Steg',(x+dx,-2.49,2.34),(.032,.045,.45),brown)
# Ein durchgehender Satteldachquerschnitt entlang des Kirchenschiffs.
wall_half=2.83
ridge=6.57
pitch=.69
def roof_height(x):
    return ridge-pitch*abs(x)

wall_profile=[(-wall_half,0),(wall_half,0),(wall_half,roof_height(wall_half)+.1),
              (0,ridge+.1),(-wall_half,roof_height(wall_half)+.1)]
walls=plate('Kirchenschiff',wall_profile,8.54,ivory,0)
walls.location.y=4.74
glass = material('Fensterglas','ffca65',1.5) if game else light
window_axes=(2.31,4.98,7.63)
for s in (-1,1):
    for y in window_axes:
        cut(walls,arch('Fensternische',s*wall_half,y,1.24,1.19,2.39,.8,ivory,0,s))
if not game:
    cut(walls,tube('Rundfensternische',(0,9,2.77),.79,.98,ivory,'y',0))
if game:
    cut(walls,box('Innenraum',(0,4.74,3.26),(5.13,8.06,6.85),ivory,0))
    cut(walls,arch('Turmhalle',0,.52,-.1,1.56,2.53,1,ivory,0))
    cut(walls,arch('Apsis',0,8.97,-.1,2.82,4.25,1,ivory,0))
edge=walls.modifiers.new('Weiche Mauerkanten','BEVEL')
edge.width=.105
edge.segments=4
walls.modifiers.new('Putz','WEIGHTED_NORMAL')

def gable(name,span,base,thickness,length,m,rounding):
    eaves=roof_height(span)+base
    top=ridge+base
    profile=[(-span,eaves),(0,top),(span,eaves),
             (span,eaves+thickness),(0,top+thickness),(-span,eaves+thickness)]
    panel=plate(name,profile,length,m,rounding)
    panel.location.y=4.74
    if game:
        cut(panel,box('Aussparung Turm',(0,0,5),(1.88,.75,6),ivory,0))

gable('Dachholz',3.24,0,.39,9.33,brown,.112)
gable('Dachschnee',3.35,.305,.60,9.55,snow,.24)
for s in (-1,1):
    for y in window_axes:
        arch_frame('Fensterrahmen',s*2.813,y,1.28,1.11,2.31,.153,.44,s)
        arch('Fensterglas',s*2.74,y,1.26,1.16,2.36,.055,glass,.012,s)
        box('Sprosse',(s*2.802,y,2.435),(.086,.068,2.31),trim)
        for z in [2.03,2.86]:
            box('Sprosse',(s*2.802,y,z),(.086,1.14,.074),trim)
        box('Sohlbank',(s*2.88,y,1.195),(.65,1.57,.22),brown,.09)
        box('Fensterschnee',(s*2.88,y,1.33),(.68,1.62,.24),snow,.115)

def aim(o,target):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()

# Die im Bild verdeckte Rückwand übernimmt das Motiv der Turmuhr.
if not game:
    bpy.ops.mesh.primitive_torus_add(major_radius=.855,minor_radius=.109,
        major_segments=48,minor_segments=12,location=(0,9.052,2.77),rotation=(pi/2,0,0))
    finish(bpy.context.object,'Rundfenster Rahmen',trim)
    tube('Rundfenster Glas',(0,8.915,2.77),.774,.06,light,'y')
    box('Rundsprosse',(0,8.982,2.77),(1.57,.082,.084),trim)
    box('Rundsprosse',(0,8.982,2.77),(.084,.082,1.57),trim)

def export_game():
    """Spielkoordinaten in church.js, vor dem gemeinsamen Maßstab K."""
    import bmesh
    from mathutils import Matrix

    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    moving={'Portal links':'portalL','Portal rechts':'portalR',
            'Spieluhr links':'stageL','Spieluhr rechts':'stageR','Glocke':'bell'}
    small={'Fuge','Knauf','Steg','Index','Nabe','Aufhängung','Klöppel'}
    nave={'Kirchenschiff','Dachholz','Dachschnee','Sprosse','Fensterrahmen','Fensterglas',
          'Sohlbank','Fensterschnee','Rundfenster Rahmen','Rundfenster Glas','Rundsprosse'}
    # Fensterachsen und Giebel an das begehbare Schiff anpassen.
    hall_matrix=Matrix.Translation((0,-2.16,0)) @ Matrix.Diagonal((1.10,.966,1,1))
    tower_matrix=Matrix.Translation((0,-3,0)) @ Matrix.Diagonal((.94,.665,1,1))
    sources=[]
    for obj in list(scene.objects):
        if obj.type!='MESH':
            continue
        name=obj.name.split('.')[0]
        parent=obj.parent or obj
        part=moving.get(parent.name,'static')
        transform=hall_matrix if name in nave else tower_matrix
        mesh=bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
        mesh.transform(transform @ obj.matrix_world)
        origin=transform @ parent.matrix_world.translation
        sources.append((name,part,origin,mesh,obj.active_material))

    # Beim Export verschweißen wir räumlich zusammengehörige Teile je Material.
    # Drehpunkte der Türflügel und Glocke bleiben im Nahmodell erhalten.
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    for level,ratio in [('near',.66),('mid',.19),('far',.055)]:
        root=bpy.data.objects.new(level,None)
        scene.collection.objects.link(root)
        groups={'static':root}
        batches={}
        for name,part,origin,mesh,mat in sources:
            if level!='near':
                part='static'
                if name in small or (level=='far' and name in {'Baluster','Konsole','Sprosse','Rundsprosse','Wandhaken'}):
                    continue
            if part not in groups:
                pivot=bpy.data.objects.new(part,None)
                scene.collection.objects.link(pivot)
                pivot.parent=root
                pivot.location=origin
                groups[part]=pivot
            key=(part,mat)
            if key not in batches:
                batches[key]=bmesh.new()
            bm=batches[key]
            data=mesh.copy()
            if part!='static':
                data.transform(Matrix.Translation(-origin))
            bm.from_mesh(data)
            bpy.data.meshes.remove(data)
        for (part,mat),bm in batches.items():
            bmesh.ops.triangulate(bm,faces=list(bm.faces))
            data=bpy.data.meshes.new(level+'_'+part+'_'+mat.name)
            bm.to_mesh(data)
            bm.free()
            obj=bpy.data.objects.new(data.name,data)
            scene.collection.objects.link(obj)
            obj.parent=groups[part]
            data.materials.append(mat)
            simplify=obj.modifiers.new('Detailstufe','DECIMATE')
            simplify.ratio=max(.115,ratio) if mat == snow else ratio
            simplify.use_collapse_triangulate=True
    bpy.ops.export_scene.gltf(filepath=str(out/'kirche.glb'),export_apply=True,
                              export_format='GLB',export_yup=True,export_texcoords=False)

if game:
    export_game()
    sys.exit(0)

for pos,energy,size,tint in [((-6,-9,16),1600,9,(1,.84,.68)),((8,2,18),1800,8,(.72,.81,1)),((2,-5,9),200,6,(1,.72,.49))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp=bpy.context.object
    lamp.data.energy=energy
    lamp.data.shape='DISK'
    lamp.data.size=size
    lamp.data.color=tint
    aim(lamp,(0,1.5,6))

bpy.ops.object.camera_add(location=(13,-33,10.75))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=17.75
aim(cam,(0,2.8,8.03))
scene.camera=cam
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Kirche.blend'))
bpy.ops.export_scene.gltf(filepath=str(out/'Kirche.glb'),export_apply=True,export_format='GLB',export_yup=True)
scene.render.filepath=str(out/'Kirche.png')
bpy.ops.render.render(write_still=True)

