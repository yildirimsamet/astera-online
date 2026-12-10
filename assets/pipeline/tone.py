"""Every shipped building glb rendered the same way (iso ortho, fixed sun + sky, transparent), its seen pixels'
mean luminance and saturation, to find the dull, dim, too-bright or too-saturated ones (takes.py TONES).
Run: blender --background --factory-startup --python assets/pipeline/tone.py -- <out folder>; it writes tone.json and
prints each against the median of the buildings (the traps and the wall are their own family)."""
import sys, os, math, glob, json
import bpy, numpy as np
from mathutils import Vector
DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "apps/web/public/assets/v2base/buildings")
OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)
res = {}
for path in sorted(glob.glob(f"{DIR}/*.glb")):
    name = os.path.basename(path)[:-4]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"; sc.render.resolution_x = sc.render.resolution_y = 400
    sc.render.film_transparent = True; sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.65, 0.75, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(35)); sc.collection.objects.link(sun)
    pts = [o.matrix_world @ Vector(c) for o in sc.objects if o.type == "MESH" for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
    mid = (lo + hi) / 2; size = max(hi - lo)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = "ORTHO"; cam.data.ortho_scale = size * 1.6
    d = Vector((1, -1, 1.1)).normalized()
    cam.location = mid + d * 10; cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(sc.render.filepath); px = np.array(img.pixels[:]).reshape(-1, 4)
    seen = px[px[:, 3] > 0.9][:, :3]
    mx, mn = seen.max(1), seen.min(1)
    lum = 0.2126 * seen[:, 0] + 0.7152 * seen[:, 1] + 0.0722 * seen[:, 2]
    sat = np.where(mx > 0.02, (mx - mn) / np.maximum(mx, 1e-6), 0)
    res[name] = dict(lum=round(float(lum.mean()), 3), lum90=round(float(np.percentile(lum, 90)), 3), sat=round(float(sat.mean()), 3), sat90=round(float(np.percentile(sat, 90)), 3))
json.dump(res, open(f"{OUT}/tone.json", "w"), indent=1)
FAMILY = {k: v for k, v in res.items() if k not in ("energy_wall", "plasma_mine", "pulse_spring", "emp_trap")}
L = float(np.median([v["lum"] for v in FAMILY.values()])); S = float(np.median([v["sat"] for v in FAMILY.values()]))
print(f"TONE median light {L:.3f} saturation {S:.3f}")
for k, v in sorted(res.items(), key=lambda kv: kv[1]["lum"]):
    print(f"TONE {k:20s} light {v['lum'] / L:4.2f}x  saturation {v['sat'] / S:4.2f}x")
