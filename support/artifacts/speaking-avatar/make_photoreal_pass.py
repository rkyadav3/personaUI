import bpy, math
from pathlib import Path

root=Path(__file__).resolve().parent
source=root/'speaking_avatar.blend'
bpy.ops.wm.open_mainfile(filepath=str(source))
scene=bpy.context.scene
face=bpy.data.objects['Face | sculpted silhouette']
beard=bpy.data.objects['Groom | trimmed beard']
texture_path=root/'face_projection_clean.png'
image=bpy.data.images.load(str(texture_path),check_existing=False)
image.name='Portrait projection | cleaned for rigged features'
image.pack()

mat=bpy.data.materials.new('Photoreal face | portrait projection')
mat.diffuse_color=(.42,.23,.16,1)
mat.use_nodes=True
nodes=mat.node_tree.nodes
links=mat.node_tree.links
principled=nodes.get('Principled BSDF')
principled.inputs['Roughness'].default_value=.48
principled.inputs['Specular IOR Level'].default_value=.34
principled.inputs['Subsurface Weight'].default_value=.055
principled.inputs['Subsurface Radius'].default_value=(1.0,.48,.26)
principled.inputs['Subsurface Scale'].default_value=.06
uv=nodes.new('ShaderNodeUVMap')
uv.uv_map='PortraitProjection'
tex=nodes.new('ShaderNodeTexImage')
tex.image=image
tex.interpolation='Cubic'
tex.extension='EXTEND'
links.new(uv.outputs['UV'],tex.inputs['Vector'])
links.new(tex.outputs['Color'],principled.inputs['Base Color'])
noise=nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value=390
noise.inputs['Detail'].default_value=2
noise.inputs['Roughness'].default_value=.73
bump=nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.12
bump.inputs['Distance'].default_value=.012
links.new(noise.outputs['Fac'],bump.inputs['Height'])
links.new(bump.outputs['Normal'],principled.inputs['Normal'])
mat.surface_render_method='DITHERED'

def uv_for(obj, front_only=False):
    if not obj.data.uv_layers:
        layer=obj.data.uv_layers.new(name='PortraitProjection')
    else:
        layer=obj.data.uv_layers[0]
        layer.name='PortraitProjection'
    verts=obj.data.vertices
    width,height=image.size
    for poly in obj.data.polygons:
        mean_y=sum(verts[i].co.y for i in poly.vertices)/len(poly.vertices)
        if front_only and mean_y>-.12:
            continue
        for loop_index in poly.loop_indices:
            co=verts[obj.data.loops[loop_index].vertex_index].co
            x,z=co.x,co.z
            # Match the supplied front portrait to the facial proportions.
            u=.500+(x/.98)*.30
            v=.020+((z-.83)/(2.25-.83))*.78
            layer.data[loop_index].uv=(u,v)
    return layer

uv_for(face,front_only=True)
face.data.materials.append(mat)
for poly in face.data.polygons:
    mean_y=sum(face.data.vertices[i].co.y for i in poly.vertices)/len(poly.vertices)
    if mean_y<=-.12:
        poly.material_index=len(face.data.materials)-1

uv_for(beard,front_only=True)
beard.data.materials.append(mat)
for poly in beard.data.polygons:
    poly.material_index=len(beard.data.materials)-1

# Remove the hand-painted hair flicks so the silhouette reads as short, natural hair.
for obj in list(bpy.data.objects):
    if obj.name.startswith('Hair | swept accent'):
        bpy.data.objects.remove(obj,do_unlink=True)
hairmat=bpy.data.materials.get('04 | dark espresso hair')
if hairmat and hairmat.use_nodes:
    hair_shader=hairmat.node_tree.nodes.get('Principled BSDF')
    hair_shader.inputs['Roughness'].default_value=.41
    hair_shader.inputs['Metallic'].default_value=.0
    hn=hairmat.node_tree.nodes.new('ShaderNodeTexNoise')
    hn.inputs['Scale'].default_value=165
    hn.inputs['Detail'].default_value=3
    hb=hairmat.node_tree.nodes.new('ShaderNodeBump')
    hb.inputs['Strength'].default_value=.19
    hb.inputs['Distance'].default_value=.016
    hairmat.node_tree.links.new(hn.outputs['Fac'],hb.inputs['Height'])
    hairmat.node_tree.links.new(hb.outputs['Normal'],hair_shader.inputs['Normal'])

skin=bpy.data.materials.get('01 | warm umber skin')
if skin and skin.use_nodes:
    ps=skin.node_tree.nodes.get('Principled BSDF')
    ps.inputs['Roughness'].default_value=.47
    ps.inputs['Subsurface Weight'].default_value=.08
    ps.inputs['Subsurface Radius'].default_value=(1,.5,.3)
    ps.inputs['Subsurface Scale'].default_value=.065
    n=skin.node_tree.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value=510
    n.inputs['Detail'].default_value=2
    b=skin.node_tree.nodes.new('ShaderNodeBump')
    b.inputs['Strength'].default_value=.1
    b.inputs['Distance'].default_value=.009
    skin.node_tree.links.new(n.outputs['Fac'],b.inputs['Height'])
    skin.node_tree.links.new(b.outputs['Normal'],ps.inputs['Normal'])

for name,energy,size in [('Key',520,3.4),('Fill',220,3.0),('Rim',650,2.6)]:
    light=bpy.data.objects.get('Studio | '+name)
    if light:
        light.data.energy=energy
        light.data.shape='DISK'
        light.data.size=size

scene.render.engine='CYCLES'
scene.cycles.samples=28
scene.cycles.use_denoising=True
scene.render.resolution_x=1200
scene.render.resolution_y=1380
scene.render.resolution_percentage=100
scene.render.image_settings.media_type='IMAGE'
scene.render.image_settings.file_format='PNG'
scene.render.use_sequencer=False
scene.render.filepath=str(root/'photoreal_preview.png')
scene.frame_set(21)
scene.camera.data.lens=58
# Keep the existing action, packed audio, rig, and timeline sequence intact.
bpy.ops.wm.save_as_mainfile(filepath=str(root/'speaking_avatar_photoreal.blend'))
bpy.ops.render.render(write_still=True)
assert len(bpy.data.objects['RIG | head and speech controls'].pose.bones)==4
assert scene.sequence_editor.strips[0].sound.packed_file
print('PHOTOREAL_PASS',len(scene.objects),scene.render.engine,scene.frame_current)
