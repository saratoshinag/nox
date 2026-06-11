"""
Environment props, pre-rendered with the same 3/4 overhead camera and lighting
as the characters so everything in the Vale shares one visual language.

Run:  blender -b -P tools/props/props.py -- <output_dir>
Each prop renders to <name>.png at 160px; the client scales by world size.
"""
import math
import os
import sys

import bpy

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/props"
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x = 160
scene.render.resolution_y = 160
scene.render.film_transparent = True

def material(name, color, rough=0.8, metal=0.0, emit=None, estr=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = estr
    return m

STONE = material("stone", (0.30, 0.32, 0.38), 0.85)
STONE_DK = material("stone_dk", (0.20, 0.21, 0.26), 0.9)
WOOD = material("wood", (0.23, 0.14, 0.07), 0.85)
WOOD_DK = material("wood_dk", (0.14, 0.085, 0.04), 0.9)
IRON = material("iron", (0.25, 0.26, 0.30), 0.5, 0.7)
CRYSTAL = material("crystal", (0.25, 0.55, 0.75), 0.2, 0.0, (0.3, 0.85, 1.0), 1.6)
SHROOM = material("shroom", (0.30, 0.55, 0.25), 0.6, 0.0, (0.4, 1.0, 0.35), 1.1)
SHROOM_STEM = material("shroom_stem", (0.65, 0.62, 0.52), 0.7)
ASH = material("ash", (0.10, 0.09, 0.08), 0.95)
EMBER = material("ember", (0.5, 0.15, 0.03), 0.8, 0.0, (1.0, 0.35, 0.05), 1.2)

def obj_of(op, name, loc, scale, mat, rot=(0, 0, 0), **kw):
    op(location=loc, rotation=rot, **kw)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    for poly in o.data.polygons:
        poly.use_smooth = True
    o.data.materials.append(mat)
    return o

sphere = bpy.ops.mesh.primitive_uv_sphere_add
cyl = bpy.ops.mesh.primitive_cylinder_add
cube = bpy.ops.mesh.primitive_cube_add
cone = bpy.ops.mesh.primitive_cone_add

PROPS = {}  # name -> (list of objects, ortho_scale)

def prop(name, ortho, builder):
    objs = builder()
    PROPS[name] = (objs, ortho)
    for o in objs:
        o.hide_render = True

# ---------------------------------------------------------------- builders
prop("menhir", 3.4, lambda: [
    obj_of(cone, "menhir_stone", (0, 0, 1.15), (0.5, 0.38, 1.3), STONE, rot=(0, math.radians(4), 0), vertices=7, radius1=1, radius2=0.45),
    obj_of(cube, "menhir_base", (0.1, 0.1, 0.12), (0.55, 0.45, 0.14), STONE_DK),
])

prop("statue", 3.6, lambda: [
    obj_of(cyl, "st_plinth", (0, 0, 0.25), (0.62, 0.62, 0.25), STONE_DK, vertices=10),
    obj_of(cyl, "st_robe", (0, 0, 1.15), (0.40, 0.34, 0.68), STONE, vertices=10),
    obj_of(sphere, "st_head", (0, -0.04, 1.95), (0.20, 0.20, 0.23), STONE, segments=12, ring_count=8),
    obj_of(cube, "st_arms", (0, -0.22, 1.45), (0.42, 0.10, 0.10), STONE),
    obj_of(cube, "st_sword", (0, -0.34, 1.15), (0.05, 0.05, 0.75), STONE, rot=(math.radians(6), 0, 0)),
])

prop("well", 3.2, lambda: [
    obj_of(cyl, "well_ring", (0, 0, 0.32), (0.75, 0.75, 0.32), STONE, vertices=12),
    obj_of(cyl, "well_hole", (0, 0, 0.62), (0.55, 0.55, 0.04), material("void", (0.01, 0.01, 0.02), 1.0), vertices=12),
    obj_of(cube, "well_postL", (-0.7, 0, 1.0), (0.07, 0.07, 0.62), WOOD),
    obj_of(cube, "well_postR", (0.7, 0, 1.0), (0.07, 0.07, 0.62), WOOD),
    obj_of(cube, "well_roof", (0, 0, 1.7), (1.0, 0.7, 0.06), WOOD_DK, rot=(0, math.radians(14), 0)),
])

prop("cart", 3.6, lambda: [
    obj_of(cube, "cart_bed", (0, 0, 0.62), (1.1, 0.6, 0.12), WOOD),
    obj_of(cube, "cart_sideL", (0, -0.55, 0.84), (1.1, 0.06, 0.18), WOOD_DK),
    obj_of(cube, "cart_sideR", (0, 0.55, 0.84), (1.1, 0.06, 0.18), WOOD_DK),
    obj_of(cyl, "cart_wheelL", (0.45, -0.68, 0.42), (0.42, 0.42, 0.05), WOOD_DK, rot=(math.radians(90), 0, 0), vertices=10),
    obj_of(cyl, "cart_wheelR", (0.45, 0.68, 0.42), (0.42, 0.42, 0.05), WOOD_DK, rot=(math.radians(90), 0, 0), vertices=10),
    obj_of(cube, "cart_pole", (-1.3, 0, 0.5), (0.5, 0.05, 0.05), WOOD, rot=(0, math.radians(-10), 0)),
])

prop("barrel", 2.0, lambda: [
    obj_of(cyl, "barrel_body", (0, 0, 0.5), (0.38, 0.38, 0.5), WOOD, vertices=12),
    obj_of(cyl, "barrel_band1", (0, 0, 0.25), (0.40, 0.40, 0.04), IRON, vertices=12),
    obj_of(cyl, "barrel_band2", (0, 0, 0.75), (0.40, 0.40, 0.04), IRON, vertices=12),
])

prop("crate", 2.0, lambda: [
    obj_of(cube, "crate_box", (0, 0, 0.42), (0.45, 0.45, 0.42), WOOD),
    obj_of(cube, "crate_brace1", (0, 0, 0.42), (0.49, 0.08, 0.46), WOOD_DK),
    obj_of(cube, "crate_brace2", (0, 0, 0.42), (0.08, 0.49, 0.46), WOOD_DK),
])

prop("crystal", 2.6, lambda: [
    obj_of(cone, "crys_a", (0, 0, 0.7), (0.22, 0.22, 0.75), CRYSTAL, rot=(0, math.radians(-8), 0), vertices=6),
    obj_of(cone, "crys_b", (0.35, 0.1, 0.45), (0.14, 0.14, 0.48), CRYSTAL, rot=(0, math.radians(18), math.radians(30)), vertices=6),
    obj_of(cone, "crys_c", (-0.3, -0.12, 0.4), (0.12, 0.12, 0.4), CRYSTAL, rot=(math.radians(-12), math.radians(-16), 0), vertices=6),
    obj_of(cube, "crys_rock", (0, 0, 0.1), (0.5, 0.42, 0.12), STONE_DK),
])

prop("mushrooms", 1.8, lambda: [
    obj_of(cyl, "mush_stem1", (0, 0, 0.22), (0.07, 0.07, 0.22), SHROOM_STEM, vertices=8),
    obj_of(sphere, "mush_cap1", (0, 0, 0.48), (0.26, 0.26, 0.16), SHROOM, segments=10, ring_count=6),
    obj_of(cyl, "mush_stem2", (0.4, 0.12, 0.14), (0.05, 0.05, 0.14), SHROOM_STEM, vertices=8),
    obj_of(sphere, "mush_cap2", (0.4, 0.12, 0.32), (0.17, 0.17, 0.11), SHROOM, segments=10, ring_count=6),
    obj_of(cyl, "mush_stem3", (-0.32, -0.1, 0.1), (0.04, 0.04, 0.1), SHROOM_STEM, vertices=8),
    obj_of(sphere, "mush_cap3", (-0.32, -0.1, 0.24), (0.13, 0.13, 0.09), SHROOM, segments=10, ring_count=6),
])

prop("campfire", 2.4, lambda: [
    obj_of(cyl, "fire_ash", (0, 0, 0.04), (0.5, 0.5, 0.04), ASH, vertices=12),
    obj_of(cyl, "fire_log1", (0, 0, 0.14), (0.09, 0.09, 0.5), WOOD_DK, rot=(0, math.radians(90), math.radians(20)), vertices=8),
    obj_of(cyl, "fire_log2", (0, 0, 0.16), (0.09, 0.09, 0.5), WOOD_DK, rot=(0, math.radians(90), math.radians(105)), vertices=8),
    obj_of(sphere, "fire_ember", (0, 0, 0.16), (0.2, 0.2, 0.12), EMBER, segments=10, ring_count=6),
    *[obj_of(cube, f"fire_stone{i}", (math.cos(a) * 0.62, math.sin(a) * 0.62, 0.1), (0.11, 0.09, 0.1), STONE, rot=(0, 0, a))
      for i, a in enumerate([0.4, 1.3, 2.2, 3.1, 4.0, 4.9, 5.8])],
])

prop("deadtree", 4.5, lambda: [
    obj_of(cyl, "dt_trunk", (0, 0, 1.1), (0.18, 0.18, 1.1), WOOD_DK, vertices=8),
    obj_of(cyl, "dt_branch1", (0.4, 0, 2.0), (0.07, 0.07, 0.55), WOOD_DK, rot=(0, math.radians(50), 0), vertices=6),
    obj_of(cyl, "dt_branch2", (-0.35, 0.1, 2.25), (0.05, 0.05, 0.45), WOOD_DK, rot=(0, math.radians(-40), math.radians(15)), vertices=6),
    obj_of(cyl, "dt_branch3", (0.1, -0.2, 2.5), (0.04, 0.04, 0.3), WOOD_DK, rot=(math.radians(30), 0, 0), vertices=6),
])

prop("column", 3.0, lambda: [
    obj_of(cyl, "col_shaft", (0, 0, 0.8), (0.3, 0.3, 0.8), STONE, vertices=10),
    obj_of(cube, "col_cap", (0, 0, 1.66), (0.42, 0.42, 0.09), STONE_DK),
    obj_of(cube, "col_base", (0, 0, 0.08), (0.45, 0.45, 0.1), STONE_DK),
    obj_of(cube, "col_rubble", (0.6, 0.2, 0.12), (0.2, 0.16, 0.12), STONE, rot=(0, 0, 0.5)),
])

# ---------------------------------------------------------------- camera + light
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0, -5.5, 6.5)
scene.camera = cam
target = bpy.data.objects.new("target", None)
target.location = (0, 0, 0.7)
scene.collection.objects.link(target)
con = cam.constraints.new("TRACK_TO")
con.target = target
con.track_axis = "TRACK_NEGATIVE_Z"
con.up_axis = "UP_Y"

def sun(name, rot, energy, color):
    light = bpy.data.lights.new(name, "SUN")
    light.energy = energy
    light.color = color
    light.angle = 0.3
    o = bpy.data.objects.new(name, light)
    o.rotation_euler = rot
    scene.collection.objects.link(o)

sun("key", (math.radians(50), 0, math.radians(-35)), 4.0, (1.0, 0.93, 0.82))
sun("fill", (math.radians(60), 0, math.radians(140)), 1.1, (0.55, 0.65, 0.9))
scene.world = bpy.data.worlds.new("w")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.18

# ---------------------------------------------------------------- render
for name, (objs, ortho) in PROPS.items():
    for o in objs:
        o.hide_render = False
    cam_data.ortho_scale = ortho
    target.location.z = ortho * 0.22
    scene.render.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    for o in objs:
        o.hide_render = True

print("PROPS DONE")
