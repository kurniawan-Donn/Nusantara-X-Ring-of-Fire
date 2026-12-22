"""2D icons rendered from recipes (Fase Aset-3, docs/RENCANA_IKON_3B.txt).

Same helpers, shapes and palette as the city sprites, but another spec file (src/iconSpec.ts): the
key light comes from the front left, there is no shadow catcher, and every layer of an icon is
rendered alone on a transparent film. Outlines, stacking and downscaling happen in TypeScript.
"""

import math
import os

import bpy
from mathutils import Matrix, Vector

import nx


def _move_layer(layer, objects, camera):
    """`roll` (degrees clockwise on screen, around the layer's origin), `scale` and `at` [right, up]
    in screen BU, for a whole layer. Layers are rendered alone, so depth does not matter."""
    roll = float(layer.get("roll", 0.0))
    scale = float(layer.get("scale", 1.0))
    right, up = layer.get("at", (0.0, 0.0))
    if roll == 0 and scale == 1 and right == 0 and up == 0:
        return
    axes = camera.rotation_euler.to_matrix()
    look = axes @ Vector((0.0, 0.0, -1.0))
    offset = axes @ Vector((float(right), float(up), 0.0))
    move = Matrix.Translation(offset) @ Matrix.Rotation(math.radians(roll), 4, look) @ Matrix.Scale(scale, 4)
    bpy.context.view_layer.update()
    # Read every matrix before writing any: some imported meshes are parents of others.
    for o, m in [(o, move @ o.matrix_world) for o in objects]:
        o.parent = None
        o.matrix_world = m
    bpy.context.view_layer.update()


def job_icon(spec, out, recipe, src, build_recipe):
    scene = nx.reset_scene()
    size = spec["camera"]["icon"]["size"]
    frame = recipe["frame"]
    # Camera elevation per icon (Blender X = 90° − elevation).
    spec["camera"]["rotation"] = [90 - frame["elevation"], 0, 45]
    nx.setup_render(spec, scene, size, size)
    camera = nx.add_camera(spec, scene, nx.tile_to_world(0, 0, frame["z"]), frame["width"])
    nx.add_lights(spec, scene)
    materials = {}
    layers = []
    for layer in recipe["layers"]:
        objects, used = build_recipe(spec, layer, src)
        _move_layer(layer, objects, camera)
        materials.update({f"{layer['name']}/{k}": v for k, v in used.items()})
        layers.append(objects)
    # One layer at a time: hidden layers neither show nor cast shadows, so a shared layer (the
    # hourglass) gives the same pixels in every icon.
    for n in range(len(layers)):
        for m, objects in enumerate(layers):
            for o in objects:
                o.hide_render = m != n
        nx.render_to(scene, os.path.join(out, f"layer_{n}.png"))
    return materials
