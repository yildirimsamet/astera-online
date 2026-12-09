import bpy


def fresh() -> None:
    """An empty scene, as every pipeline build starts from."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def tris(obj) -> int:
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)
