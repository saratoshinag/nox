"""
Wall tileset with real height — the Nox 3/4 look. Each piece is a 2.2m-tall
wall segment rendered from the same camera as the characters, showing its top
surface AND its south face, so walls occlude whatever stands behind them.

Run:  blender -b -P tools/props/walls.py -- <output_dir>
Pieces: <style>_h.png (4m east-west run), <style>_v.png (4m north-south run).
Styles: stone, vault, timber, rock.
"""
import math
import os
import sys

import bpy

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/walls"
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x = 256
scene.render.resolution_y = 256
scene.render.film_transparent = True

def material(name, color, rough=0.85, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m

STONE = material("stone", (0.32, 0.34, 0.40))
STONE_DK = material("stone_dk", (0.22, 0.23, 0.28))
VAULT = material("vault", (0.30, 0.25, 0.42))
VAULT_DK = material("vault_dk", (0.20, 0.16, 0.30))
PLASTER = material("plaster", (0.50, 0.44, 0.34))
BEAM = material("beam", (0.16, 0.10, 0.05))
ROCK = material("rock", (0.26, 0.28, 0.33), 0.95)

def obj_of(op, name, loc, scale, mat, rot=(0, 0, 0), **kw):
    op(location=loc, rotation=rot, **kw)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    for poly in o.data.polygons:
        poly.use_smooth = False  # walls want hard masonry edges
    o.data.materials.append(mat)
    return o

cube = bpy.ops.mesh.primitive_cube_add
sphere = bpy.ops.mesh.primitive_uv_sphere_add

H = 2.2  # wall height in meters
PIECES = {}

def piece(name, builder):
    objs = builder()
    PIECES[name] = objs
    for o in objs:
        o.hide_render = True

def masonry_run(mat, mat_dk, along_x=True):
    """A 4m wall run built from offset blocks, so courses read in the render."""
    objs = []
    block = 1.0
    for layer in range(4):
        z = 0.3 + layer * 0.55
        offset = (layer % 2) * 0.5
        n = 5 if along_x else 5
        for i in range(n):
            d = -2.0 + offset + i * block
            if d > 2.0:
                continue
            loc = (d, 0, z) if along_x else (0, d, z)
            sc = (block / 2 - 0.02, 0.6, 0.28) if along_x else (0.6, block / 2 - 0.02, 0.28)
            objs.append(obj_of(cube, f"blk{layer}_{i}", loc, sc, mat if (i + layer) % 3 else mat_dk))
    # cap course
    cap_sc = (2.05, 0.66, 0.07) if along_x else (0.66, 2.05, 0.07)
    objs.append(obj_of(cube, "cap", (0, 0, H + 0.05), cap_sc, mat_dk))
    return objs

piece("stone_h", lambda: masonry_run(STONE, STONE_DK, True))
piece("stone_v", lambda: masonry_run(STONE, STONE_DK, False))
piece("vault_h", lambda: masonry_run(VAULT, VAULT_DK, True))
piece("vault_v", lambda: masonry_run(VAULT, VAULT_DK, False))

def timber_run(along_x=True):
    objs = []
    body_sc = (2.0, 0.5, H / 2) if along_x else (0.5, 2.0, H / 2)
    objs.append(obj_of(cube, "plaster", (0, 0, H / 2), body_sc, PLASTER))
    # dark beams: posts + rails on the visible faces
    if along_x:
        for d in (-1.9, -0.65, 0.65, 1.9):
            objs.append(obj_of(cube, f"post{d}", (d, 0, H / 2), (0.09, 0.54, H / 2 + 0.02), BEAM))
        for z in (0.25, H - 0.25):
            objs.append(obj_of(cube, f"rail{z}", (0, 0, z), (2.02, 0.54, 0.08), BEAM))
    else:
        for d in (-1.9, -0.65, 0.65, 1.9):
            objs.append(obj_of(cube, f"post{d}", (0, d, H / 2), (0.54, 0.09, H / 2 + 0.02), BEAM))
        for z in (0.25, H - 0.25):
            objs.append(obj_of(cube, f"rail{z}", (0, 0, z), (0.54, 2.02, 0.08), BEAM))
    return objs

piece("timber_h", lambda: timber_run(True))
piece("timber_v", lambda: timber_run(False))

def rock_run(along_x=True):
    """Rough cave rock: a jumble of boulders forming a ragged 2m wall."""
    objs = []
    import random
    rng = random.Random(7)
    for i in range(6):
        d = -1.8 + i * 0.72 + rng.uniform(-0.1, 0.1)
        for z, r in ((0.5, 0.78), (1.3, 0.62), (1.9, 0.45)):
            rr = r * rng.uniform(0.85, 1.15)
            loc = (d, rng.uniform(-0.1, 0.1), z) if along_x else (rng.uniform(-0.1, 0.1), d, z)
            objs.append(obj_of(sphere, f"rk{i}_{z}", loc, (rr, rr * 0.9, rr * 0.85), ROCK, segments=8, ring_count=6))
    return objs

piece("rock_h", lambda: rock_run(True))
piece("rock_v", lambda: rock_run(False))

# ---------------------------------------------------------------- camera + light
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0, -5.5, 6.5)
scene.camera = cam
target = bpy.data.objects.new("target", None)
target.location = (0, 0, 0.9)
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

for name, objs in PIECES.items():
    for o in objs:
        o.hide_render = False
    cam_data.ortho_scale = 5.6
    scene.render.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    for o in objs:
        o.hide_render = True

print("WALLS DONE")
