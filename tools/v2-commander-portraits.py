"""
THE THREE COMMANDER SHIPS' PORTRAITS (tabs, battle card, raid's result, launch sheet, arrivals): each drawn by Blender from
the ship's own full model, nose to the lower right, cut to the ship and squared to 256 px. Run after
`tools/v2-commander-lods.mjs`, so a picture never shows a colour the ship does not wear.

    ~/Desktop/Blender-5.2.2/blender -b -P tools/v2-commander-portraits.py -- <dir>
    python3 -I tools/v2-commander-portraits.py <dir>
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHIPS = ROOT / 'apps/web/public/assets/v2base/commander'
HULLS = ('akinci', 'hisar', 'kilavuz')
PX, MARGIN = 256, 0.02


def draw(out: Path) -> None:
    import bpy
    from mathutils import Vector
    for hull in HULLS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(SHIPS / f'commander_{hull}.glb'))
        scene = bpy.context.scene
        scene.render.engine = 'BLENDER_EEVEE'
        scene.render.resolution_x = scene.render.resolution_y = 1024
        scene.render.film_transparent = True
        scene.view_settings.view_transform = 'Standard'
        scene.world = bpy.data.worlds.new('sky')
        scene.world.use_nodes = True
        sky = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
        sky.inputs[0].default_value, sky.inputs[1].default_value = (0.5, 0.62, 0.8, 1), 0.75
        for name, turn, energy in (('key', (0.5, 0.35, 0.2), 4.2), ('rim', (1.15, 0, 3.4), 2.4)):
            light = bpy.data.objects.new(name, bpy.data.lights.new(name, 'SUN'))
            light.data.energy, light.rotation_euler = energy, turn
            scene.collection.objects.link(light)
        camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
        camera.data.type, camera.data.ortho_scale = 'ORTHO', 3.2
        camera.location = Vector((3.1, 3.0, 3.4))
        camera.rotation_euler = (-camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(camera)
        scene.camera = camera
        scene.render.filepath = str(out / f'{hull}.png')
        bpy.ops.render.render(write_still=True)


def cut(out: Path) -> None:
    from PIL import Image
    for hull in HULLS:
        im = Image.open(out / f'{hull}.png').convert('RGBA')
        ship = im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
        side = round(max(ship.size) * (1 + 2 * MARGIN))
        square = Image.new('RGBA', (side, side))
        square.paste(ship, ((side - ship.width) // 2, (side - ship.height) // 2))
        square.resize((PX, PX), Image.LANCZOS).save(SHIPS / f'commander_{hull}.webp', 'WEBP', quality=90, method=6)


frames = Path(sys.argv[-1]).resolve()
if 'bpy' in sys.modules or '--' in sys.argv:
    draw(frames)
else:
    cut(frames)
