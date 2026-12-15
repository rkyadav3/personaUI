import math
import os

import bpy
from mathutils import Vector


OUTPUT_DIR = os.path.dirname(os.path.abspath(__file__))
BLEND_PATH = os.path.join(OUTPUT_DIR, "circuit_guitar.blend")
RENDER_PATH = os.path.join(OUTPUT_DIR, "circuit_guitar_preview.png")


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.curves, bpy.data.meshes, bpy.data.cameras, bpy.data.lights):
        for datablock in list(datablocks):
            if datablock.users == 0:
                datablocks.remove(datablock)


def material(name, color, metallic=0.0, roughness=0.45, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if emission:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = emission
    return mat


def assign(obj, mat):
    obj.data.materials.append(mat)
    return obj


def cube(name, location, scale, mat, bevel=0.0, rotation=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if rotation:
        obj.rotation_euler = rotation
    if bevel:
        mod = obj.modifiers.new("Soft machined edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return assign(obj, mat)


def cylinder(name, location, radius, depth, mat, axis="Y", vertices=32):
    rotation = (math.pi / 2, 0, 0) if axis == "Y" else (0, 0, 0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    if axis == "Y":
        obj.rotation_euler[0] = math.pi / 2
    bevel = obj.modifiers.new("Edge glint", "BEVEL")
    bevel.width = min(radius * 0.12, 0.035)
    bevel.segments = 2
    obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return assign(obj, mat)


def rod_between(name, start, end, radius, mat, vertices=12):
    start, end = Vector(start), Vector(end)
    direction = end - start
    midpoint = (start + end) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=direction.length, location=midpoint)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
    return assign(obj, mat)


def sphere(name, location, scale, mat, segments=16, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return assign(obj, mat)


def extruded_outline(name, outline, depth, y_center, mat, bevel=0.06):
    count = len(outline)
    vertices = [(x, y_center - depth / 2, z) for x, z in outline]
    vertices += [(x, y_center + depth / 2, z) for x, z in outline]
    faces = [tuple(range(count - 1, -1, -1)), tuple(range(count, 2 * count))]
    faces.extend((i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count))
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if bevel:
        mod = obj.modifiers.new("Rounded body rim", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        obj.modifiers.new("Smooth weighted normals", "WEIGHTED_NORMAL")
    return obj


def torus(name, location, major_radius, minor_radius, mat, axis="Y"):
    rotation = (math.pi / 2, 0, 0) if axis == "Y" else (0, 0, 0)
    bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=10, major_radius=major_radius, minor_radius=minor_radius, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    return assign(obj, mat)


def build():
    clear_scene()
    mats = {
        "edge": material("Aged copper frame", (0.40, 0.17, 0.075), 0.72, 0.3),
        "dark": material("Graphite chassis", (0.035, 0.055, 0.064), 0.65, 0.32),
        "board": material("Deep green PCB", (0.075, 0.24, 0.19), 0.25, 0.38),
        "board2": material("Olive PCB", (0.26, 0.31, 0.16), 0.22, 0.44),
        "blue": material("Worn cobalt enamel", (0.035, 0.27, 0.66), 0.42, 0.3),
        "gold": material("Brass contacts", (0.83, 0.48, 0.16), 0.78, 0.24),
        "silver": material("Brushed nickel", (0.58, 0.68, 0.68), 0.82, 0.22),
        "black": material("Component black", (0.018, 0.025, 0.029), 0.25, 0.27),
        "cream": material("Ceramic component", (0.72, 0.69, 0.52), 0.18, 0.36),
        "wood": material("Warm walnut", (0.34, 0.13, 0.055), 0.12, 0.36),
        "glow": material("Signal amber", (1.0, 0.32, 0.045), 0.15, 0.22, 1.8),
        "string": material("Steel strings", (0.77, 0.84, 0.83), 0.9, 0.17),
    }

    # Thick, asymmetrical body silhouette with a dark layered rim.
    outline = [
        (-1.42, -1.15), (-1.73, -0.68), (-1.78, -0.08), (-1.52, 0.43),
        (-1.28, 0.73), (-1.37, 1.15), (-1.12, 1.52), (-0.78, 1.40),
        (-0.42, 1.18), (0.0, 1.12), (0.48, 1.23), (0.85, 1.49),
        (1.18, 1.40), (1.31, 1.05), (1.24, 0.66), (1.60, 0.28),
        (1.75, -0.24), (1.62, -0.77), (1.35, -1.15), (0.88, -1.40),
        (0.66, -1.67), (0.20, -1.77), (-0.30, -1.70), (-0.72, -1.51),
        (-1.04, -1.48),
    ]
    extruded_outline("Guitar body | copper perimeter", outline, 0.48, 0, mats["edge"], 0.09)
    inner_outline = [(x * 0.955, z) for x, z in outline]
    extruded_outline("Guitar body | graphite core", inner_outline, 0.40, -0.012, mats["dark"], 0.075)

    # Blue enamel plate on the lower bout and a patchwork of circuit boards.
    blue_panel = [(-1.47, -0.78), (-1.50, -0.18), (-1.29, 0.17), (-0.82, 0.25), (-0.66, -0.32), (-0.73, -1.13), (-1.12, -1.28)]
    extruded_outline("Blue enamel lower-bout panel", blue_panel, 0.055, -0.255, mats["blue"], 0.025)
    for index, (x, z, w, h, mat) in enumerate([
        (-0.08, 0.73, 0.72, 0.31, "board"), (0.75, 0.68, 0.66, 0.40, "board2"),
        (0.04, 0.25, 0.78, 0.35, "board2"), (0.98, 0.12, 0.50, 0.36, "board"),
        (-0.20, -0.38, 0.60, 0.32, "board"), (0.65, -0.42, 0.78, 0.48, "board2"),
        (-0.20, -1.02, 0.67, 0.36, "board2"), (1.05, -0.93, 0.38, 0.35, "board"),
        (-1.32, 0.10, 0.24, 0.30, "board2"),
    ]):
        cube(f"PCB tile {index + 1:02d}", (x, -0.285, z), (w, 0.05, h), mats[mat], 0.035)

    # Panel seams and board-trace runs.
    for index, (start, end) in enumerate([
        ((-0.42, 0.88), (0.24, 0.88)), ((0.42, 0.69), (0.42, 0.32)),
        ((0.66, 0.45), (1.10, 0.45)), ((0.22, -0.12), (0.82, -0.12)),
        ((0.90, -0.64), (1.25, -0.64)), ((-0.42, -0.76), (-0.42, -1.14)),
        ((-1.31, -0.08), (-0.98, -0.08)),
    ]):
        rod_between(f"PCB copper trace {index + 1}", (start[0], -0.326, start[1]), (end[0], -0.326, end[1]), 0.012, mats["gold"], 8)

    # Small component population gives the board face a readable scale.
    for row in range(6):
        for col in range(4):
            x = 0.52 + col * 0.16
            z = 0.82 - row * 0.14
            if x < 1.22 and z > 0.12:
                cube(f"Chip package {row + 1}-{col + 1}", (x, -0.352, z), (0.09, 0.045, 0.07), mats["black"] if (row + col) % 2 else mats["cream"], 0.012)
                for pin in (-1, 1):
                    rod_between("IC lead", (x + pin * 0.057, -0.355, z - 0.012), (x + pin * 0.074, -0.355, z - 0.012), 0.008, mats["silver"], 8)
    for index in range(34):
        x = -1.42 + (index % 9) * 0.10
        z = -0.86 + (index // 9) * 0.11
        if x < -0.58:
            cube(f"Blue-panel rivet {index:02d}", (x, -0.30, z), (0.055, 0.035, 0.055), mats["gold"], 0.008)

    # The central exposed mechanism: sprockets, pulleys and a belt.
    cube("Mechanism mounting plate", (-0.62, -0.34, 0.05), (0.66, 0.10, 1.55), mats["wood"], 0.045)
    for index, (x, z, r) in enumerate([
        (-0.83, 0.61, 0.13), (-0.47, 0.66, 0.11), (-0.83, 0.27, 0.19),
        (-0.43, 0.24, 0.16), (-0.80, -0.20, 0.12), (-0.46, -0.28, 0.22),
        (-0.78, -0.70, 0.19), (-0.43, -0.77, 0.13),
    ]):
        torus(f"Drive gear rim {index + 1}", (x, -0.414, z), r, 0.025, mats["gold"])
        cylinder(f"Gear hub {index + 1}", (x, -0.421, z), r * 0.28, 0.045, mats["dark"])
        teeth = max(8, int(r * 72))
        for tooth in range(teeth):
            angle = math.tau * tooth / teeth
            tx = x + math.cos(angle) * (r + 0.012)
            tz = z + math.sin(angle) * (r + 0.012)
            cube(f"Gear tooth {index + 1}-{tooth + 1}", (tx, -0.414, tz), (0.035, 0.055, 0.055), mats["silver"], 0.008, (0, -angle, 0))
    for x, z, r in [(-0.10, 0.25, 0.25), (-0.10, -1.02, 0.45), (0.92, -0.25, 0.17)]:
        torus("Brass-rimmed circular port", (x, -0.375, z), r, 0.045, mats["edge"])
        cylinder("Port shadow", (x, -0.36, z), r * 0.78, 0.035, mats["black"])
    torus("Pickup surround", (0.05, -0.39, -0.68), 0.20, 0.035, mats["silver"])
    cube("Six-pole pickup", (0.05, -0.405, -0.68), (0.30, 0.08, 0.075), mats["black"], 0.025)
    for index in range(6):
        cylinder("Pickup pole", (-0.075 + index * 0.05, -0.455, -0.68), 0.018, 0.025, mats["gold"])

    # Neck, fingerboard, frets and six taut strings.
    cube("Neck heel", (0, -0.10, 1.23), (0.62, 0.30, 0.60), mats["wood"], 0.10)
    cube("Maple neck", (0, -0.04, 2.85), (0.48, 0.25, 3.55), mats["wood"], 0.07)
    cube("Dark fingerboard", (0, -0.193, 2.88), (0.43, 0.055, 3.52), mats["dark"], 0.025)
    for fret in range(19):
        z = 1.22 + fret * 0.175
        width = 0.40 - fret * 0.005
        cube(f"Fret {fret + 1:02d}", (0, -0.228, z), (width, 0.023, 0.018), mats["silver"], 0.007)
        if fret in (2, 4, 6, 8, 11, 14, 17):
            sphere("Pearl fret marker", (0, -0.232, z + 0.085), (0.045, 0.018, 0.045), mats["gold"], 12, 6)
    for index in range(6):
        x = -0.155 + index * 0.062
        rod_between(f"Steel string {index + 1}", (x, -0.248, -1.44), (x, -0.248, 4.80), 0.007 if index not in (0, 5) else 0.010, mats["string"], 8)

    # Bridge and the individually adjustable saddles.
    cube("Floating bridge", (0, -0.35, -1.32), (0.70, 0.13, 0.20), mats["dark"], 0.04)
    cube("Bridge brass saddle", (0, -0.424, -1.26), (0.61, 0.035, 0.035), mats["gold"], 0.012)
    for index in range(6):
        x = -0.155 + index * 0.062
        cylinder("Bridge saddle screw", (x, -0.46, -1.31), 0.018, 0.025, mats["silver"])

    # Headstock and six tuner machines.
    head_outline = [(-0.23, 4.48), (0.23, 4.48), (0.30, 4.72), (0.25, 5.12), (0.10, 5.30), (-0.10, 5.30), (-0.25, 5.12), (-0.30, 4.72)]
    extruded_outline("Carved headstock", head_outline, 0.25, -0.04, mats["edge"], 0.045)
    extruded_outline("Headstock faceplate", [(x * 0.78, 4.87 + (z - 4.87) * 0.90) for x, z in head_outline], 0.035, -0.19, mats["wood"], 0.02)
    cube("Nut", (0, -0.25, 4.52), (0.45, 0.07, 0.055), mats["cream"], 0.012)
    for index in range(6):
        x = -0.20 + (index % 3) * 0.20
        z = 4.77 + (index // 3) * 0.28
        side = -1 if index % 2 == 0 else 1
        rod_between("Tuner shaft", (x, -0.22, z), (x + side * 0.23, -0.22, z), 0.025, mats["silver"])
        cylinder("Tuner post", (x, -0.23, z), 0.045, 0.065, mats["gold"])
        sphere("Tuner button", (x + side * 0.23, -0.22, z), (0.105, 0.035, 0.055), mats["silver"])

    # A few lit status lamps bring a subtle sci-fi glow to the circuitry.
    for index, (x, z) in enumerate([(-0.28, 0.93), (1.13, 0.30), (0.30, -0.20), (-1.22, -0.55), (0.84, -1.13)]):
        cylinder(f"Status lamp bezel {index + 1}", (x, -0.38, z), 0.055, 0.045, mats["dark"])
        sphere(f"Amber status lamp {index + 1}", (x, -0.414, z), (0.032, 0.022, 0.032), mats["glow"], 12, 6)

    # Presentation floor, camera and studio lighting.
    floor_mat = material("Midnight teal backdrop", (0.016, 0.045, 0.058), 0.25, 0.6)
    cube("Display plinth", (0, 0.42, -1.97), (3.35, 0.86, 0.18), mats["dark"], 0.10)
    cube("Plinth brass inlay", (0, -0.025, -1.91), (3.10, 0.035, 0.025), mats["gold"], 0.008)
    cube("Studio floor", (0, 0, -2.22), (200, 200, 0.18), floor_mat, 0)

    bpy.ops.object.camera_add(location=(6.7, -12.8, 6.1))
    camera = bpy.context.object
    camera.name = "Hero camera"
    target = Vector((0, -0.02, 1.55))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 8.9
    bpy.context.scene.camera = camera

    def area_light(name, location, power, color, size, aim):
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.name = name
        light.data.energy = power
        light.data.color = color
        light.data.shape = "DISK"
        light.data.size = size
        light.rotation_euler = (Vector(aim) - light.location).to_track_quat("-Z", "Y").to_euler()

    area_light("Large warm key", (1.5, -6.5, 8.0), 1050, (1.0, 0.70, 0.43), 6.0, (0, 0, 1.2))
    area_light("Cool edge light", (-5.0, 0.5, 4.2), 1250, (0.21, 0.60, 1.0), 5.0, (0, 0, 1.0))
    area_light("Soft fill", (5.0, -3.0, -0.8), 650, (0.65, 0.84, 1.0), 4.5, (0, 0, 0.7))

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 48
    scene.render.resolution_x = 1050
    scene.render.resolution_y = 1400
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.world.color = (0.025, 0.04, 0.06)
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = RENDER_PATH
    scene.camera.data.lens = 50

    # Frame the saved viewport on the instrument for immediate inspection.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_location = (0, 0, 1.45)
                area.spaces.active.region_3d.view_distance = 8.5
                area.spaces.active.region_3d.view_perspective = "CAMERA"
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    bpy.ops.render.render(write_still=True)
    print(f"BLEND_FILE={BLEND_PATH}")
    print(f"RENDER_FILE={RENDER_PATH}")
    print(f"SCENE_OBJECTS={len(scene.objects)}")


if __name__ == "__main__":
    build()
