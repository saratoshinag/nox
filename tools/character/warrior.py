"""
Pre-render the warrior to sprites, the way Nox did it: a real 3D character,
fixed 3/4 overhead orthographic camera, 8 directions per animation frame.

Run:  blender -b -P tools/character/warrior.py -- <output_dir>

Outputs <anim>_<dir>_<frame>.png (body) and team_<anim>_<dir>_<frame>.png
(white pants mask the client tints with each player's crest color).
"""
import math
import os
import sys

import bpy

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/warrior"
os.makedirs(OUT, exist_ok=True)

RES = 128
SAMPLES = 24
DIRS = 8
ANIMS = {"idle": 6, "run": 8, "swing": 6}

# ---------------------------------------------------------------- scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.render.resolution_x = RES
scene.render.resolution_y = RES
scene.render.film_transparent = True

def material(name, color, rough=0.7, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m

SKIN = material("skin", (0.55, 0.36, 0.22), 0.65)
SKIN_DK = material("skin_dk", (0.45, 0.28, 0.16), 0.7)
HAIR = material("hair", (0.07, 0.04, 0.02), 0.9)
PANTS = material("pants", (0.85, 0.85, 0.85), 0.85)  # neutral — tinted by team mask
BELT = material("belt", (0.12, 0.07, 0.03), 0.8)
SHOES = material("shoes", (0.10, 0.06, 0.03), 0.85)
EYES = material("eyes", (0.02, 0.02, 0.02), 0.4)

PANTS_OBJS = []  # rendered separately as the white team mask

def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    if parent:
        e.parent = parent
        e.matrix_parent_inverse = parent.matrix_world.inverted()
    bpy.context.view_layer.update()
    return e

def mesh_obj(op, name, loc, scale, mat, parent, rot=(0, 0, 0), team=False, **kw):
    op(location=loc, rotation=rot, **kw)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    for poly in o.data.polygons:
        poly.use_smooth = True
    o.data.materials.append(mat)
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    if team:
        PANTS_OBJS.append(o)
    bpy.context.view_layer.update()
    return o

sphere = bpy.ops.mesh.primitive_uv_sphere_add
cyl = bpy.ops.mesh.primitive_cylinder_add
cube = bpy.ops.mesh.primitive_cube_add

# ---------------------------------------------------------------- character
# Heroic proportions, ~1.95m tall. Front of the character faces -Y.
root = empty("root", (0, 0, 0))
pelvis = empty("pelvis", (0, 0, 0.98), root)
spine = empty("spine", (0, 0, 1.12), pelvis)

# hips / pants
mesh_obj(sphere, "hips", (0, 0, 0.99), (0.20, 0.16, 0.13), PANTS, pelvis, team=True, segments=16, ring_count=10)
mesh_obj(cube, "beltC", (0, 0, 1.08), (0.21, 0.165, 0.025), BELT, pelvis)

# torso: barrel chest tapering to the waist
mesh_obj(sphere, "chest", (0, 0, 1.36), (0.26, 0.185, 0.26), SKIN, spine, segments=16, ring_count=10)
mesh_obj(sphere, "abs", (0, -0.01, 1.14), (0.185, 0.15, 0.16), SKIN_DK, spine, segments=16, ring_count=10)
mesh_obj(sphere, "pecL", (-0.095, -0.13, 1.42), (0.095, 0.05, 0.075), SKIN, spine, segments=12, ring_count=8)
mesh_obj(sphere, "pecR", (0.095, -0.13, 1.42), (0.095, 0.05, 0.075), SKIN, spine, segments=12, ring_count=8)
# trapezius bulk
mesh_obj(sphere, "traps", (0, 0.05, 1.52), (0.20, 0.14, 0.10), SKIN, spine, segments=12, ring_count=8)

# head
neck = empty("neck", (0, 0, 1.55), spine)
mesh_obj(cyl, "neckM", (0, 0, 1.58), (0.07, 0.07, 0.05), SKIN_DK, neck, vertices=12)
mesh_obj(sphere, "head", (0, 0, 1.73), (0.125, 0.135, 0.145), SKIN, neck, segments=16, ring_count=12)
mesh_obj(sphere, "hairCap", (0, 0.025, 1.78), (0.125, 0.13, 0.12), HAIR, neck, segments=16, ring_count=12)
mesh_obj(sphere, "eyeL", (-0.05, -0.115, 1.74), (0.016, 0.012, 0.016), EYES, neck, segments=8, ring_count=6)
mesh_obj(sphere, "eyeR", (0.05, -0.115, 1.74), (0.016, 0.012, 0.016), EYES, neck, segments=8, ring_count=6)

# arms: shoulder empties pivot the whole arm; elbow empties bend the forearm
def arm(side, sx):
    sh = empty(f"shoulder{side}", (sx * 0.30, 0, 1.47), spine)
    mesh_obj(sphere, f"delt{side}", (sx * 0.32, 0, 1.47), (0.105, 0.095, 0.105), SKIN, sh, segments=12, ring_count=8)
    mesh_obj(cyl, f"upperArm{side}", (sx * 0.345, 0, 1.32), (0.062, 0.062, 0.115), SKIN_DK, sh, vertices=12)
    el = empty(f"elbow{side}", (sx * 0.355, 0, 1.19), sh)
    mesh_obj(cyl, f"foreArm{side}", (sx * 0.36, 0, 1.06), (0.052, 0.052, 0.115), SKIN, el, vertices=12)
    mesh_obj(sphere, f"fist{side}", (sx * 0.365, 0, 0.93), (0.07, 0.07, 0.08), SKIN_DK, el, segments=10, ring_count=8)
    return sh, el

shL, elL = arm("L", -1)
shR, elR = arm("R", 1)

# legs: hip empties pivot thighs; knee empties bend calves; boots on the feet
def leg(side, sx):
    hip = empty(f"hip{side}", (sx * 0.115, 0, 0.95), pelvis)
    mesh_obj(cyl, f"thigh{side}", (sx * 0.12, 0, 0.72), (0.085, 0.085, 0.20), PANTS, hip, team=True, vertices=12)
    knee = empty(f"knee{side}", (sx * 0.12, 0, 0.50), hip)
    mesh_obj(cyl, f"calf{side}", (sx * 0.12, 0, 0.30), (0.062, 0.062, 0.18), PANTS, knee, team=True, vertices=12)
    mesh_obj(cube, f"boot{side}", (sx * 0.12, -0.05, 0.06), (0.075, 0.13, 0.06), SHOES, knee)
    return hip, knee

hipL, kneeL = leg("L", -1)
hipR, kneeR = leg("R", 1)

# ---------------------------------------------------------------- weapons
# Held in the right fist; parented to the elbow chain so swings carry them.
STEEL = material("steel", (0.62, 0.66, 0.72), 0.35, 0.9)
BRASS = material("brass", (0.55, 0.38, 0.12), 0.5, 0.8)
WOOD = material("wood", (0.16, 0.09, 0.04), 0.85)

hand = empty("hand", (0.365, -0.02, 0.93), elR)
WEAPON_OBJS = {}

def weapon_part(wname, op, name, loc, scale, mat, rot=(0, 0, 0), **kw):
    o = mesh_obj(op, name, loc, scale, mat, hand, rot=rot, **kw)
    WEAPON_OBJS.setdefault(wname, []).append(o)
    return o

HX, HY, HZ = 0.365, -0.02, 0.93  # fist position — blades extend forward (-Y)

# short sword: compact starter blade
weapon_part("sword", cube, "ss_blade", (HX, HY - 0.42, HZ), (0.011, 0.26, 0.030), STEEL)
weapon_part("sword", cube, "ss_guard", (HX, HY - 0.14, HZ), (0.030, 0.012, 0.055), BRASS)
weapon_part("sword", cyl, "ss_grip", (HX, HY - 0.02, HZ), (0.022, 0.022, 0.075), WOOD, rot=(math.radians(90), 0, 0))
weapon_part("sword", sphere, "ss_pommel", (HX, HY + 0.075, HZ), (0.028, 0.028, 0.028), BRASS, segments=10, ring_count=8)

# greatsword: huge two-handed silhouette — the blade alone is 1.4m
gs_blade = weapon_part("greatsword", cube, "gs_blade", (HX, HY - 0.90, HZ), (0.017, 0.70, 0.066), STEEL)
weapon_part("greatsword", cube, "gs_tip", (HX, HY - 1.64, HZ), (0.015, 0.045, 0.040), STEEL, rot=(0, math.radians(45), 0))
weapon_part("greatsword", cube, "gs_guard", (HX, HY - 0.17, HZ), (0.052, 0.016, 0.135), BRASS)
weapon_part("greatsword", cyl, "gs_grip", (HX, HY + 0.01, HZ), (0.025, 0.025, 0.13), WOOD, rot=(math.radians(90), 0, 0))
weapon_part("greatsword", sphere, "gs_pommel", (HX, HY + 0.16, HZ), (0.04, 0.04, 0.04), BRASS, segments=10, ring_count=8)

# warhammer: heavy haft, brutal steel head
weapon_part("hammer", cyl, "wh_haft", (HX, HY - 0.34, HZ), (0.026, 0.026, 0.34), WOOD, rot=(math.radians(90), 0, 0))
weapon_part("hammer", cube, "wh_head", (HX, HY - 0.62, HZ), (0.075, 0.085, 0.105), STEEL)
weapon_part("hammer", cube, "wh_band", (HX, HY - 0.54, HZ), (0.080, 0.012, 0.110), BRASS)

def show_weapon(wname):
    for nm, objs in WEAPON_OBJS.items():
        for o in objs:
            o.hide_render = nm != wname

# ---------------------------------------------------------------- camera + light
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 2.8
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0, -5.5, 6.5)
scene.camera = cam
target = empty("camTarget", (0, 0, 0.85))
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

sun("key", (math.radians(50), 0, math.radians(-35)), 4.0, (1.0, 0.93, 0.82))  # warm, upper-left
sun("fill", (math.radians(60), 0, math.radians(140)), 1.1, (0.55, 0.65, 0.9))  # cool bounce
scene.world = bpy.data.worlds.new("w")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.18

# ---------------------------------------------------------------- posing
def reset_pose():
    for e in (pelvis, spine, neck, shL, elL, shR, elR, hipL, kneeL, hipR, kneeR, hand):
        e.rotation_euler = (0, 0, 0)
    pelvis.location = (0, 0, 0.98)
    spine.scale = (1, 1, 1)
    # natural stance: arms slightly out and bent
    shL.rotation_euler = (0.08, 0, math.radians(8))
    shR.rotation_euler = (0.08, 0, math.radians(-8))
    elL.rotation_euler = (-0.35, 0, 0)
    elR.rotation_euler = (-0.35, 0, 0)

def pose_idle(t):
    reset_pose()
    ph = 2 * math.pi * t
    spine.scale = (1 + 0.015 * math.sin(ph), 1 + 0.02 * math.sin(ph), 1 + 0.015 * math.sin(ph))
    shL.rotation_euler = (0.08 + 0.04 * math.sin(ph), 0, math.radians(8))
    shR.rotation_euler = (0.08 + 0.04 * math.sin(ph), 0, math.radians(-8))
    pelvis.location.z = 0.98 + 0.005 * math.sin(ph)

def pose_run(t):
    reset_pose()
    ph = 2 * math.pi * t
    swing = 1.2  # long Nox lope — the cycle covers real ground
    hipL.rotation_euler.x = swing * math.sin(ph)
    hipR.rotation_euler.x = swing * math.sin(ph + math.pi)
    # knees: bent most as the leg comes through, near-straight at full reach
    kneeL.rotation_euler.x = -max(0.08, 1.1 * max(0.0, math.sin(ph + 2.2)))
    kneeR.rotation_euler.x = -max(0.08, 1.1 * max(0.0, math.sin(ph + 2.2 + math.pi)))
    # arms pump opposite the legs, elbows driven
    shL.rotation_euler = (-0.9 * math.sin(ph), 0, math.radians(6))
    shR.rotation_euler = (-0.9 * math.sin(ph + math.pi), 0, math.radians(-6))
    elL.rotation_euler.x = -0.7
    elR.rotation_euler.x = -0.7
    pelvis.location.z = 0.96 + 0.05 * (1 - math.cos(2 * ph)) / 2
    pelvis.location.y = -0.05  # forward lean
    spine.rotation_euler = (math.radians(14), 0, 0.12 * math.sin(ph))

def pose_swing_sword(t):
    """Short sword: a quick, compact stab — chamber, thrust, recover."""
    reset_pose()
    if t < 0.3:
        u = t / 0.3
        arm_x = -0.15 + 0.45 * u  # pull the fist back to the hip
        elbow = -0.9 - 0.4 * u
        twist = 0.22 * u
        lunge = 0.0
    elif t < 0.65:
        u = (t - 0.3) / 0.35
        arm_x = 0.3 - 1.75 * (u * u)  # punch the point straight out
        elbow = -1.3 + 1.25 * u
        twist = 0.22 - 0.5 * u
        lunge = 0.12 * u
    else:
        u = (t - 0.65) / 0.35
        arm_x = -1.45 + 1.3 * u
        elbow = -0.05 - 0.85 * u
        twist = -0.28 + 0.28 * u
        lunge = 0.12 * (1 - u)
    shR.rotation_euler = (arm_x, 0, math.radians(-6))
    elR.rotation_euler.x = elbow
    spine.rotation_euler = (math.radians(10), 0, twist)
    shL.rotation_euler = (0.25, 0, math.radians(18))
    pelvis.location.y = -lunge
    hipL.rotation_euler.x = 0.3 if t >= 0.3 else 0.0
    hipR.rotation_euler.x = -0.3 if t >= 0.3 else 0.0

def pose_swing_greatsword(t):
    """Greatsword: a flat cross-body slice. The arm locks out horizontal and
    the WHOLE TORSO coils right then rips through left — the blade carves a
    level arc at chest height instead of rising like an uppercut."""
    reset_pose()
    arm_x = -1.5  # arm extended forward-horizontal, blade level
    if t < 0.4:
        u = t / 0.4
        twist = 0.95 * u  # coil the body hard right
        sweep_z = math.radians(-30) * u
        lunge = -0.03 * u  # weight rocks back
        drop = 0.0
    else:
        u = (t - 0.4) / 0.6
        twist = 0.95 - 2.05 * (u * u)  # rip through to the far left
        sweep_z = math.radians(-30) + math.radians(50) * u
        lunge = 0.13 * math.sin(u * math.pi)
        drop = 0.06 * math.sin(u * math.pi)  # sink into the cut
    shR.rotation_euler = (arm_x, 0, sweep_z)
    elR.rotation_euler.x = -0.1
    # with the arm raised, re-grip so the blade extends OUT along the arm,
    # level with the ground — a flat slice, not an upright carve
    hand.rotation_euler.x = math.radians(-88)
    spine.rotation_euler = (math.radians(10), 0, twist)
    pelvis.rotation_euler = (0, 0, twist * 0.45)  # hips follow the torso
    shL.rotation_euler = (-0.7, 0, math.radians(38))  # off-hand reaching to the haft
    pelvis.location.y = -lunge
    pelvis.location.z = 0.98 - drop
    hipL.rotation_euler.x = 0.3 if t >= 0.4 else 0.0
    hipR.rotation_euler.x = -0.3 if t >= 0.4 else 0.0

def pose_swing_hammer(t):
    """Warhammer: the slow overhead windup, then the skull-splitting drop."""
    reset_pose()
    if t < 0.45:
        u = t / 0.45
        arm_x = -0.3 - 1.7 * u  # haul it high over the shoulder
        twist = 0.4 * u
        lunge = -0.04 * u  # rock back
    else:
        u = (t - 0.45) / 0.55
        arm_x = -2.0 + 3.2 * (u * u)  # bring it DOWN
        twist = 0.4 - 0.85 * u
        lunge = 0.16 * math.sin(u * math.pi)
    shR.rotation_euler = (arm_x, 0, math.radians(-10))
    elR.rotation_euler.x = -0.3
    spine.rotation_euler = (math.radians(6) + (0.2 if t >= 0.45 else -0.1), 0, twist)
    shL.rotation_euler = (0.4, 0, math.radians(24))
    pelvis.location.y = -lunge
    pelvis.location.z = 0.98 - (0.06 * math.sin((t - 0.45) / 0.55 * math.pi) if t >= 0.45 else 0)
    hipL.rotation_euler.x = 0.35 if t >= 0.45 else 0.0
    hipR.rotation_euler.x = -0.35 if t >= 0.45 else 0.0

SWING_POSERS = {
    "sword": pose_swing_sword,
    "greatsword": pose_swing_greatsword,
    "hammer": pose_swing_hammer,
}
POSERS = {"idle": pose_idle, "run": pose_run, "swing": pose_swing_sword}

# ---------------------------------------------------------------- render
def render_all(prefix="", swing_poser=None):
    for anim, count in ANIMS.items():
        poser = swing_poser if (anim == "swing" and swing_poser) else POSERS[anim]
        for f in range(count):
            poser(f / count)
            bpy.context.view_layer.update()
            for d in range(DIRS):
                root.rotation_euler = (0, 0, math.radians(d * 45))
                scene.render.filepath = os.path.join(OUT, f"{prefix}{anim}_{d}_{f}.png")
                bpy.ops.render.render(write_still=True)

# enchanted greatsword blades: emissive elemental glow
ENCHANTS = {
    "greatsword_fire": (1.0, 0.30, 0.04),
    "greatsword_ice": (0.30, 0.75, 1.0),
    "greatsword_storm": (1.0, 0.92, 0.30),
    "greatsword_venom": (0.30, 1.0, 0.25),
}

def enchant_material(name, color):
    # darkened base in the element's hue + restrained emission so the COLOR
    # survives tone-mapping instead of blowing out to white
    m = material(name, (color[0] * 0.35, color[1] * 0.35, color[2] * 0.35), 0.4, 0.3)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Emission Color"].default_value = (*color, 1)
    bsdf.inputs["Emission Strength"].default_value = 1.4
    return m

# Optional bank filter: blender ... -- <outdir> <bank,bank,...>
extra = sys.argv[sys.argv.index("--") + 2 :] if "--" in sys.argv else []
ALL_BANKS = ["sword", "greatsword", "hammer", *ENCHANTS.keys(), "team"]
BANKS = extra[0].split(",") if extra else ALL_BANKS

# splash portrait: blender ... -- <outdir> splash
if BANKS == ["splash"]:
    scene.render.resolution_x = 512
    scene.render.resolution_y = 640
    scene.cycles.samples = 160
    cam_data.type = "PERSP"
    cam_data.lens = 55
    cam.location = (1.5, -3.1, 1.45)
    target.location = (0, 0, 1.08)
    sun("rim", (math.radians(65), 0, math.radians(160)), 2.6, (1.0, 0.75, 0.45))  # ember backlight
    PANTS.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.13, 0.15, 0.24, 1)
    root.rotation_euler = (0, 0, math.radians(-22))
    show_weapon("greatsword")
    # hero plant: blade raised high and proud beside him, off-fist clenched
    reset_pose()
    shR.rotation_euler = (-1.15, 0, math.radians(-26))
    elR.rotation_euler.x = -0.25
    # no re-grip: with the arm raised, the blade towers straight up
    shL.rotation_euler = (0.55, 0, math.radians(30))
    elL.rotation_euler.x = -1.1
    spine.rotation_euler = (math.radians(4), 0, 0.18)
    hipL.rotation_euler.x = 0.18
    hipR.rotation_euler.x = -0.14
    bpy.context.view_layer.update()
    scene.render.filepath = os.path.join(OUT, "warrior.png")
    bpy.ops.render.render(write_still=True)
    print("WARRIOR SPLASH DONE")
    sys.exit(0)

STEEL_MAT = gs_blade.data.materials[0]
for wname in ("sword", "greatsword", "hammer"):
    if wname in BANKS:
        show_weapon(wname)
        render_all(f"{wname}_", swing_poser=SWING_POSERS[wname])
for ename, ecolor in ENCHANTS.items():
    if ename in BANKS:
        gs_blade.data.materials[0] = enchant_material(ename, ecolor)
        show_weapon("greatsword")
        render_all(f"{ename}_", swing_poser=SWING_POSERS["greatsword"])
gs_blade.data.materials[0] = STEEL_MAT

# team mask pass: only the pants, flat white — the client tints this layer
white = bpy.data.materials.new("white")
white.use_nodes = True
wn = white.node_tree
wn.nodes.clear()
emit = wn.nodes.new("ShaderNodeEmission")
emit.inputs["Strength"].default_value = 1.0
out = wn.nodes.new("ShaderNodeOutputMaterial")
wn.links.new(emit.outputs["Emission"], out.inputs["Surface"])

if "team" in BANKS:
    for o in bpy.data.objects:
        if o.type == "MESH":
            if o in PANTS_OBJS:
                o.data.materials.clear()
                o.data.materials.append(white)
            else:
                o.hide_render = True
    scene.cycles.samples = 8
    render_all("team_")

print("WARRIOR SPRITES DONE")
