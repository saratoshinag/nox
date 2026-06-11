"""
The Spy — our own creation: a hooded wraith. Slim silhouette, deep hood with
a shadowed face, asymmetric half-cape, crouched sprint, quick dagger work.
Team color lives on the sash and belt (white mask layer, tinted in-client).

Run:  blender -b -P tools/character/spy.py -- <output_dir> [bank,bank,...]
Banks: dagger, sword, greatsword, hammer, team
"""
import math
import os
import sys

import bpy

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "/tmp/spy"
os.makedirs(OUT, exist_ok=True)

RES = 128
SAMPLES = 24
DIRS = 8
ANIMS = {"idle": 6, "run": 8, "swing": 6}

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

LEATHER = material("leather", (0.16, 0.16, 0.21), 0.8)
LEATHER_DK = material("leather_dk", (0.10, 0.10, 0.14), 0.85)
HOOD = material("hood", (0.13, 0.13, 0.18), 0.85)
CAPE = material("cape", (0.11, 0.11, 0.16), 0.9)
SHADOW_FACE = material("shadow_face", (0.012, 0.012, 0.02), 0.95)
CHIN = material("chin", (0.42, 0.30, 0.22), 0.7)  # the only skin you ever see
SASH = material("sash", (0.85, 0.85, 0.85), 0.8)  # team mask layer
STEEL = material("steel", (0.62, 0.66, 0.72), 0.35, 0.9)
BRASS = material("brass", (0.55, 0.38, 0.12), 0.5, 0.8)
WOOD = material("wood", (0.16, 0.09, 0.04), 0.85)

TEAM_OBJS = []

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
        TEAM_OBJS.append(o)
    bpy.context.view_layer.update()
    return o

sphere = bpy.ops.mesh.primitive_uv_sphere_add
cyl = bpy.ops.mesh.primitive_cylinder_add
cube = bpy.ops.mesh.primitive_cube_add

# ---------------------------------------------------------------- the wraith
# Slighter than the warrior (~1.8m), built to read as a silhouette.
root = empty("root", (0, 0, 0))
pelvis = empty("pelvis", (0, 0, 0.94), root)
spine = empty("spine", (0, 0, 1.06), pelvis)

mesh_obj(sphere, "hips", (0, 0, 0.95), (0.155, 0.13, 0.11), LEATHER_DK, pelvis, segments=14, ring_count=8)
mesh_obj(cube, "belt", (0, 0, 1.03), (0.165, 0.135, 0.022), SASH, pelvis, team=True)

# slim torso in dark leathers
mesh_obj(sphere, "chest", (0, 0, 1.30), (0.185, 0.15, 0.235), LEATHER, spine, segments=14, ring_count=8)
mesh_obj(sphere, "waist", (0, -0.005, 1.10), (0.145, 0.12, 0.13), LEATHER_DK, spine, segments=14, ring_count=8)
# diagonal sash across the chest — the team color
mesh_obj(
    cube, "sashStrap", (0.0, -0.135, 1.30), (0.045, 0.022, 0.24), SASH, spine,
    rot=(0, math.radians(28), 0), team=True,
)
# asymmetric half-cape off the left shoulder, sweeping back and down
mesh_obj(
    cube, "cape", (-0.16, 0.16, 1.18), (0.13, 0.025, 0.30), CAPE, spine,
    rot=(math.radians(-14), math.radians(10), math.radians(8)),
)
mesh_obj(sphere, "capeKnot", (-0.20, 0.02, 1.42), (0.05, 0.05, 0.05), SASH, spine, team=True, segments=10, ring_count=8)

# the hood: deep, forward-drooping, face lost in it
neck = empty("neck", (0, 0, 1.47), spine)
mesh_obj(sphere, "hoodBack", (0, 0.03, 1.62), (0.145, 0.16, 0.15), HOOD, neck, segments=16, ring_count=12)
mesh_obj(sphere, "hoodPeak", (0, -0.03, 1.70), (0.10, 0.13, 0.09), HOOD, neck, segments=12, ring_count=8)
mesh_obj(sphere, "faceVoid", (0, -0.10, 1.60), (0.085, 0.06, 0.10), SHADOW_FACE, neck, segments=12, ring_count=8)
mesh_obj(sphere, "chin", (0, -0.115, 1.52), (0.045, 0.035, 0.03), CHIN, neck, segments=10, ring_count=6)

# arms: leather sleeves, gloved hands
def arm(side, sx):
    sh = empty(f"shoulder{side}", (sx * 0.235, 0, 1.40), spine)
    mesh_obj(sphere, f"delt{side}", (sx * 0.25, 0, 1.40), (0.082, 0.075, 0.082), LEATHER, sh, segments=12, ring_count=8)
    mesh_obj(cyl, f"upperArm{side}", (sx * 0.265, 0, 1.27), (0.048, 0.048, 0.105), LEATHER, sh, vertices=12)
    el = empty(f"elbow{side}", (sx * 0.27, 0, 1.15), sh)
    mesh_obj(cyl, f"foreArm{side}", (sx * 0.275, 0, 1.03), (0.042, 0.042, 0.105), LEATHER_DK, el, vertices=12)
    mesh_obj(sphere, f"fist{side}", (sx * 0.28, -0.01, 0.91), (0.055, 0.055, 0.065), LEATHER_DK, el, segments=10, ring_count=8)
    return sh, el

shL, elL = arm("L", -1)
shR, elR = arm("R", 1)

# legs: slim, soft boots
def leg(side, sx):
    hip = empty(f"hip{side}", (sx * 0.09, 0, 0.91), pelvis)
    mesh_obj(cyl, f"thigh{side}", (sx * 0.095, 0, 0.70), (0.065, 0.065, 0.185), LEATHER, hip, vertices=12)
    knee = empty(f"knee{side}", (sx * 0.095, 0, 0.49), hip)
    mesh_obj(cyl, f"calf{side}", (sx * 0.095, 0, 0.29), (0.05, 0.05, 0.17), LEATHER_DK, knee, vertices=12)
    mesh_obj(cube, f"boot{side}", (sx * 0.095, -0.045, 0.055), (0.06, 0.115, 0.05), LEATHER_DK, knee)
    return hip, knee

hipL, kneeL = leg("L", -1)
hipR, kneeR = leg("R", 1)

# ---------------------------------------------------------------- weapons
hand = empty("hand", (0.28, -0.02, 0.91), elR)
WEAPON_OBJS = {}

def weapon_part(wname, op, name, loc, scale, mat, rot=(0, 0, 0), **kw):
    o = mesh_obj(op, name, loc, scale, mat, hand, rot=rot, **kw)
    WEAPON_OBJS.setdefault(wname, []).append(o)
    return o

HX, HY, HZ = 0.28, -0.02, 0.91

# her dagger: slim, slightly curved, wicked
weapon_part("dagger", cube, "dg_blade", (HX, HY - 0.30, HZ), (0.008, 0.16, 0.022), STEEL, rot=(0, math.radians(6), 0))
weapon_part("dagger", cube, "dg_guard", (HX, HY - 0.12, HZ), (0.022, 0.008, 0.038), BRASS)
weapon_part("dagger", cyl, "dg_grip", (HX, HY - 0.03, HZ), (0.017, 0.017, 0.055), LEATHER_DK.copy() if False else WOOD, rot=(math.radians(90), 0, 0))

# pickups, same builds as the warrior's
weapon_part("sword", cube, "ss_blade", (HX, HY - 0.42, HZ), (0.011, 0.26, 0.030), STEEL)
weapon_part("sword", cube, "ss_guard", (HX, HY - 0.14, HZ), (0.030, 0.012, 0.055), BRASS)
weapon_part("sword", cyl, "ss_grip", (HX, HY - 0.02, HZ), (0.022, 0.022, 0.075), WOOD, rot=(math.radians(90), 0, 0))
gs_blade = weapon_part("greatsword", cube, "gs_blade", (HX, HY - 0.90, HZ), (0.017, 0.70, 0.066), STEEL)
weapon_part("greatsword", cube, "gs_guard", (HX, HY - 0.17, HZ), (0.052, 0.016, 0.135), BRASS)
weapon_part("greatsword", cyl, "gs_grip", (HX, HY + 0.01, HZ), (0.025, 0.025, 0.13), WOOD, rot=(math.radians(90), 0, 0))
weapon_part("hammer", cyl, "wh_haft", (HX, HY - 0.34, HZ), (0.026, 0.026, 0.34), WOOD, rot=(math.radians(90), 0, 0))
weapon_part("hammer", cube, "wh_head", (HX, HY - 0.62, HZ), (0.075, 0.085, 0.105), STEEL)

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

sun("key", (math.radians(50), 0, math.radians(-35)), 4.0, (1.0, 0.93, 0.82))
sun("fill", (math.radians(60), 0, math.radians(140)), 1.1, (0.55, 0.65, 0.9))
scene.world = bpy.data.worlds.new("w")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.18

# ---------------------------------------------------------------- posing
def reset_pose():
    for e in (pelvis, spine, neck, shL, elL, shR, elR, hipL, kneeL, hipR, kneeR, hand):
        e.rotation_euler = (0, 0, 0)
    pelvis.location = (0, 0, 0.94)
    spine.scale = (1, 1, 1)
    # low ready: knees soft, slight forward hunch — she is never at parade rest
    spine.rotation_euler = (math.radians(8), 0, 0)
    shL.rotation_euler = (0.12, 0, math.radians(10))
    shR.rotation_euler = (0.12, 0, math.radians(-10))
    elL.rotation_euler = (-0.5, 0, 0)
    elR.rotation_euler = (-0.5, 0, 0)
    kneeL.rotation_euler = (-0.12, 0, 0)
    kneeR.rotation_euler = (-0.12, 0, 0)

def pose_idle(t):
    reset_pose()
    ph = 2 * math.pi * t
    spine.scale = (1 + 0.012 * math.sin(ph), 1 + 0.018 * math.sin(ph), 1 + 0.012 * math.sin(ph))
    spine.rotation_euler = (math.radians(8), 0, 0.05 * math.sin(ph))  # wary sway
    pelvis.location.z = 0.94 + 0.004 * math.sin(ph)

def pose_run(t):
    """A crouched sprint — long, low, silent strides."""
    reset_pose()
    ph = 2 * math.pi * t
    swing = 1.25
    hipL.rotation_euler.x = swing * math.sin(ph)
    hipR.rotation_euler.x = swing * math.sin(ph + math.pi)
    kneeL.rotation_euler.x = -max(0.1, 1.15 * max(0.0, math.sin(ph + 2.2)))
    kneeR.rotation_euler.x = -max(0.1, 1.15 * max(0.0, math.sin(ph + 2.2 + math.pi)))
    shL.rotation_euler = (-0.8 * math.sin(ph), 0, math.radians(8))
    shR.rotation_euler = (-0.8 * math.sin(ph + math.pi), 0, math.radians(-8))
    elL.rotation_euler.x = -0.85
    elR.rotation_euler.x = -0.85
    pelvis.location.z = 0.88 + 0.04 * (1 - math.cos(2 * ph)) / 2  # low to the ground
    pelvis.location.y = -0.07  # leaning into the night
    spine.rotation_euler = (math.radians(22), 0, 0.10 * math.sin(ph))

def pose_swing_dagger(t):
    """A snake-quick cross slash, gone before it's seen."""
    reset_pose()
    if t < 0.25:
        u = t / 0.25
        sweep = math.radians(-35) * u
        arm_x = -0.5 - 0.5 * u
        twist = 0.18 * u
    elif t < 0.6:
        u = (t - 0.25) / 0.35
        sweep = math.radians(-35) + math.radians(75) * u
        arm_x = -1.0 + 0.25 * u
        twist = 0.18 - 0.5 * u
    else:
        u = (t - 0.6) / 0.4
        sweep = math.radians(40) - math.radians(50) * u
        arm_x = -0.75 + 0.25 * u
        twist = -0.32 + 0.32 * u
    shR.rotation_euler = (arm_x, 0, sweep)
    elR.rotation_euler.x = -0.35
    spine.rotation_euler = (math.radians(14), 0, twist)
    shL.rotation_euler = (0.3, 0, math.radians(24))
    pelvis.location.y = -0.06 if 0.25 <= t < 0.6 else -0.02

def pose_swing_sword(t):
    reset_pose()
    if t < 0.3:
        u = t / 0.3
        arm_x = -0.15 + 0.45 * u
        elbow = -0.9 - 0.4 * u
        twist = 0.22 * u
        lunge = 0.0
    elif t < 0.65:
        u = (t - 0.3) / 0.35
        arm_x = 0.3 - 1.75 * (u * u)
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
    spine.rotation_euler = (math.radians(12), 0, twist)
    pelvis.location.y = -lunge

def pose_swing_greatsword(t):
    reset_pose()
    arm_x = -1.5
    if t < 0.4:
        u = t / 0.4
        twist = 0.95 * u
        sweep_z = math.radians(-30) * u
        lunge = -0.03 * u
        drop = 0.0
    else:
        u = (t - 0.4) / 0.6
        twist = 0.95 - 2.05 * (u * u)
        sweep_z = math.radians(-30) + math.radians(50) * u
        lunge = 0.13 * math.sin(u * math.pi)
        drop = 0.06 * math.sin(u * math.pi)
    shR.rotation_euler = (arm_x, 0, sweep_z)
    elR.rotation_euler.x = -0.1
    hand.rotation_euler.x = math.radians(-88)
    spine.rotation_euler = (math.radians(12), 0, twist)
    pelvis.rotation_euler = (0, 0, twist * 0.45)
    shL.rotation_euler = (-0.7, 0, math.radians(38))
    pelvis.location.y = -lunge
    pelvis.location.z = 0.94 - drop

def pose_swing_hammer(t):
    reset_pose()
    if t < 0.45:
        u = t / 0.45
        arm_x = -0.3 - 1.7 * u
        twist = 0.4 * u
        lunge = -0.04 * u
    else:
        u = (t - 0.45) / 0.55
        arm_x = -2.0 + 3.2 * (u * u)
        twist = 0.4 - 0.85 * u
        lunge = 0.16 * math.sin(u * math.pi)
    shR.rotation_euler = (arm_x, 0, math.radians(-10))
    elR.rotation_euler.x = -0.3
    spine.rotation_euler = (math.radians(10), 0, twist)
    shL.rotation_euler = (0.4, 0, math.radians(24))
    pelvis.location.y = -lunge

SWING_POSERS = {
    "dagger": pose_swing_dagger,
    "sword": pose_swing_sword,
    "greatsword": pose_swing_greatsword,
    "hammer": pose_swing_hammer,
}
POSERS = {"idle": pose_idle, "run": pose_run, "swing": pose_swing_dagger}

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

extra = sys.argv[sys.argv.index("--") + 2 :] if "--" in sys.argv else []
ALL_BANKS = ["dagger", "sword", "greatsword", "hammer", "team"]
BANKS = extra[0].split(",") if extra else ALL_BANKS

# splash portrait: blender ... -- <outdir> splash
if BANKS == ["splash"]:
    scene.render.resolution_x = 512
    scene.render.resolution_y = 640
    scene.cycles.samples = 160
    cam_data.type = "PERSP"
    cam_data.lens = 55
    cam.location = (-1.3, -3.0, 1.35)
    target.location = (0, 0, 1.0)
    sun("rim", (math.radians(65), 0, math.radians(150)), 2.6, (0.45, 0.6, 1.0))  # cold moon backlight
    sun("face", (math.radians(35), 0, math.radians(-8)), 2.0, (0.8, 0.85, 1.0))  # find her face
    # the hood's void glows faintly — there is something in there
    sf = SHADOW_FACE.node_tree.nodes["Principled BSDF"]
    sf.inputs["Emission Color"].default_value = (0.15, 0.3, 0.6, 1)
    sf.inputs["Emission Strength"].default_value = 0.5
    root.rotation_euler = (0, 0, math.radians(-18))  # face the lens
    show_weapon("dagger")
    pose_swing_dagger(0.18)  # blade drawn back, coiled to strike
    spine.rotation_euler = (math.radians(16), 0, 0.2)
    pelvis.location.z = 0.88  # low, hunting
    bpy.context.view_layer.update()
    scene.render.filepath = os.path.join(OUT, "spy.png")
    bpy.ops.render.render(write_still=True)
    print("SPY SPLASH DONE")
    sys.exit(0)

for wname in ("dagger", "sword", "greatsword", "hammer"):
    if wname in BANKS:
        show_weapon(wname)
        render_all(f"{wname}_", swing_poser=SWING_POSERS[wname])

if "team" in BANKS:
    white = bpy.data.materials.new("white")
    white.use_nodes = True
    wn = white.node_tree
    wn.nodes.clear()
    emit = wn.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0
    out = wn.nodes.new("ShaderNodeOutputMaterial")
    wn.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    for o in bpy.data.objects:
        if o.type == "MESH":
            if o in TEAM_OBJS:
                o.data.materials.clear()
                o.data.materials.append(white)
            else:
                o.hide_render = True
    scene.cycles.samples = 8
    render_all("team_")

print("SPY SPRITES DONE")
