"""Shared Blender helpers for the city art pipeline (Phase 11A-3).

Everything numeric comes from render-spec.json (written by tools/render/src/spec.ts from the
shared config); nothing here repeats ASSET_SPEC.md numbers. The scene is rebuilt from factory
settings for every job, so renders never depend on local Blender preferences.

Coordinates: 1 tile = 1 Blender unit. Tile column (x) = Blender +X, tile row (y) = Blender -Y,
so the tile point (x, y) is Blender (x, -y, 0). Up is +Z.
"""

import fnmatch
import math
import os

import bpy
from mathutils import Euler, Vector


def log(*parts):
    print("[nx]", *parts, flush=True)


def check_version(spec):
    """Warn loudly when this Blender differs from the version the pipeline was made with."""
    have = bpy.app.version_string.split(" ")[0]
    want = spec["blenderVersion"]
    if have != want:
        bar = "!" * 72
        log(bar)
        log(f"WARNING: Blender {have} differs from the pipeline version {want}.")
        log("Renders may not match the committed art (docs/ASSET_PIPELINE.md, 'Versi Blender').")
        log(bar)
    return have


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(hex_color):
    h = hex_color.lstrip("#")
    return tuple(srgb_to_linear(int(h[i : i + 2], 16) / 255) for i in (0, 2, 4))


def palette_rgb(spec, name):
    if name.startswith("#"):
        return hex_rgb(name)
    return hex_rgb(spec["palette"][name])


def tile_to_world(x, y, z=0.0):
    return Vector((x, -y, z))


# ------------------------------------------------------------------ scene


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    return scene


def setup_render(spec, scene, width, height, samples=None, transparent=True, sharp=False):
    c = spec["cycles"]
    r = scene.render
    r.engine = "CYCLES"
    r.resolution_x = width
    r.resolution_y = height
    r.resolution_percentage = 100
    r.film_transparent = transparent
    r.threads_mode = "FIXED"
    r.threads = c["threads"]
    r.use_persistent_data = False
    cy = scene.cycles
    cy.device = c["device"]
    cy.samples = samples if samples is not None else c["samples"]
    cy.use_adaptive_sampling = False
    # One tile for the whole frame: Cycles tiles of 2048 px fell exactly on the background piece
    # seams, and denoising per tile left a faint step there.
    if hasattr(cy, "use_auto_tile"):
        cy.use_auto_tile = False
    cy.seed = c["seed"]
    cy.use_animated_seed = False
    cy.use_denoising = bool(c["denoise"]) and not sharp
    if cy.use_denoising:
        cy.denoiser = "OPENIMAGEDENOISE"
    if sharp:
        # Calibration: (almost) no pixel filter, so edges are exact.
        cy.filter_width = 0.01
    vs = scene.view_settings
    vs.view_transform = "Standard"
    vs.look = "None"
    vs.exposure = 0.0
    vs.gamma = 1.0
    scene.display_settings.display_device = "sRGB"
    im = r.image_settings
    im.file_format = "PNG"
    im.color_mode = "RGBA" if transparent else "RGB"
    im.color_depth = "8"
    im.compression = 15
    # No metadata stamped into the file (the normalizer drops chunks anyway).
    r.use_stamp = False
    for attr in ("use_stamp_date", "use_stamp_time", "use_stamp_render_time", "use_stamp_frame", "use_stamp_filename"):
        if hasattr(r, attr):
            setattr(r, attr, False)


def add_camera(spec, scene, target, ortho_scale, shift_y=0.0):
    cam_data = bpy.data.cameras.new("nx_camera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    cam_data.shift_x = 0.0
    cam_data.shift_y = shift_y
    cam_data.clip_start = 0.1
    cam_data.clip_end = 500.0
    cam = bpy.data.objects.new("nx_camera", cam_data)
    rot = Euler([math.radians(a) for a in spec["camera"]["rotation"]], "XYZ")
    cam.rotation_euler = rot
    look = Vector((0.0, 0.0, -1.0))
    look.rotate(rot)
    cam.location = target - look * 100.0
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def _sun(name, from_tile, elevation_deg, strength, angle_deg, shadow):
    """Sun shining from the tile direction `from_tile` at `elevation_deg` above the ground."""
    d = Vector((from_tile[0], -from_tile[1], 0.0))
    d.normalize()
    el = math.radians(elevation_deg)
    to_light = Vector((d.x * math.cos(el), d.y * math.cos(el), math.sin(el)))
    light = bpy.data.lights.new(name, "SUN")
    light.energy = strength
    light.angle = math.radians(angle_deg)
    if hasattr(light, "use_shadow"):
        light.use_shadow = shadow
    if hasattr(light, "cycles") and hasattr(light.cycles, "cast_shadow"):
        light.cycles.cast_shadow = shadow
    obj = bpy.data.objects.new(name, light)
    # A sun shines along its local -Z axis.
    obj.rotation_euler = (-to_light).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)
    return obj


def add_lights(spec, scene):
    s = spec["sun"]
    f = spec["fill"]
    _sun("nx_sun", s["fromTile"], s["elevation"], s["strength"], s["angle"], True)
    _sun("nx_fill", f["fromTile"], f["elevation"], f["strength"], 10.0, False)
    world = bpy.data.worlds.new("nx_world")
    scene.world = world
    if hasattr(world, "use_nodes"):
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is None:
        bg = world.node_tree.nodes.new("ShaderNodeBackground")
        out = world.node_tree.nodes.get("World Output") or world.node_tree.nodes.new("ShaderNodeOutputWorld")
        world.node_tree.links.new(bg.outputs[0], out.inputs[0])
    bg.inputs[0].default_value = (*spec["world"]["color"], 1.0)
    bg.inputs[1].default_value = spec["world"]["strength"]


# ------------------------------------------------------------------ materials

_MATERIALS = {}


def flat_material(spec, color_name, roughness=0.85):
    """One shared Principled material per palette colour."""
    key = (color_name, roughness)
    if key in _MATERIALS:
        return _MATERIALS[key]
    mat = bpy.data.materials.new(f"nx_{color_name}")
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*palette_rgb(spec, color_name), 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    for name in ("Specular IOR Level", "Specular"):
        if name in bsdf.inputs:
            bsdf.inputs[name].default_value = 0.2
    _MATERIALS[key] = mat
    return mat


def emission_material(spec, name, rgb_linear):
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    nodes = mat.node_tree.nodes
    for n in list(nodes):
        nodes.remove(n)
    em = nodes.new("ShaderNodeEmission")
    em.inputs[0].default_value = (*rgb_linear, 1.0)
    em.inputs[1].default_value = 1.0
    out = nodes.new("ShaderNodeOutputMaterial")
    mat.node_tree.links.new(em.outputs[0], out.inputs[0])
    return mat


def recolor(spec, objects, mapping, default):
    """Replace every material by a palette material: first matching pattern (case-insensitive), else `default`.
    `default` None keeps materials without a match. Returns {original name: palette name} for the log."""
    used = {}
    for obj in objects:
        if obj.type != "MESH":
            continue
        for slot in obj.material_slots:
            original = slot.material.name if slot.material else ""
            base = original.split(".")[0]
            target = default
            for pattern, color in mapping.items():
                if fnmatch.fnmatch(base.lower(), pattern.lower()):
                    target = color
                    break
            if target is not None:
                slot.material = flat_material(spec, target)
                used[original] = target
            else:
                used[original] = "(kept)"
    return used


# ------------------------------------------------------------------ geometry


def add_plane(name, corners_xy, material, z=0.0):
    mesh = bpy.data.meshes.new(name)
    verts = [(x, y, z) for x, y in corners_xy]
    mesh.from_pydata(verts, [], [list(range(len(verts)))])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def tile_rect_corners(x0, y0, x1, y1):
    """Blender XY corners of the tile rectangle [x0, x1) × [y0, y1)."""
    return [(x0, -y0), (x1, -y0), (x1, -y1), (x0, -y1)]


def add_shadow_catcher(size=40.0):
    mat = bpy.data.materials.new("nx_catcher")
    obj = add_plane("nx_shadow_catcher", [(-size, -size), (size, -size), (size, size), (-size, size)], mat, z=0.0)
    obj.is_shadow_catcher = True
    return obj


# ------------------------------------------------------------------ models


def import_model(path):
    """Import a model file; returns the new top-level objects."""
    before = set(bpy.data.objects)
    ext = os.path.splitext(path)[1].lower()
    if not os.path.isfile(path):
        raise FileNotFoundError(path)
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    elif ext == ".blend":
        with bpy.data.libraries.load(path, link=False) as (src, dst):
            dst.objects = list(src.objects)
        for obj in dst.objects:
            if obj is not None:
                bpy.context.scene.collection.objects.link(obj)
    else:
        raise ValueError(f"unsupported model format {ext}")
    new = [o for o in bpy.data.objects if o not in before]
    # Drop cameras and lights that come with some files.
    for o in list(new):
        if o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o, do_unlink=True)
            new.remove(o)
    return new


def world_bbox(objects):
    pts = []
    for o in objects:
        if o.type != "MESH":
            continue
        for corner in o.bound_box:
            pts.append(o.matrix_world @ Vector(corner))
    if not pts:
        return None
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def group(objects, name):
    """Parent the imported roots to an empty, so the whole model moves and scales together."""
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    for o in objects:
        if o.parent is None:
            o.parent = root
    return root


def place(root, objects, at_tile, rot_deg=0.0, fit=None, scale=None, height=None, sink=0.0, tilt=(0.0, 0.0), lift=0.0):
    """Put a model with its footprint centre on the tile point `at_tile` (relative to the plot centre),
    standing on z = 0. `fit`: largest XY size in tiles; `height`: Z size in tiles; `scale`: factor;
    `tilt`: (x, y) rotation in degrees (fallen pieces); `sink`: share of the height pushed below the
    ground (broken walls; the shadow catcher hides what is below z = 0); `lift`: BU above the ground
    (models standing on terraces or plinths, Fase Aset-1)."""
    bpy.context.view_layer.update()
    box = world_bbox(objects)
    if box is None:
        return
    lo, hi = box
    s = 1.0
    if scale is not None:
        s = scale
    elif fit is not None:
        s = fit / max(hi.x - lo.x, hi.y - lo.y, 1e-6)
    elif height is not None:
        s = height / max(hi.z - lo.z, 1e-6)
    root.scale = (s, s, s)
    root.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(rot_deg))
    bpy.context.view_layer.update()
    lo, hi = world_bbox(objects)
    centre = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    target = tile_to_world(at_tile[0], at_tile[1], 0.0)
    root.location = root.location + (target - centre)
    if sink:
        root.location.z -= sink * (hi.z - lo.z)
    root.location.z += lift
    bpy.context.view_layer.update()


def render_to(scene, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    log("wrote", path)


def cut_above(objects, height, slope_deg=(0.0, 0.0), name="cut"):
    """Breaks a model off above `height` (BU) along a slanted plane: ruined walls. The mesh is
    bisected (bmesh, works on open meshes too, unlike Boolean), the part above is removed and the
    cut is capped. `slope_deg` tilts the plane around X and Y so the broken edge is not level."""
    import bmesh

    normal = Vector((0.0, 0.0, 1.0))
    normal.rotate(Euler((math.radians(slope_deg[0]), math.radians(slope_deg[1]), 0.0), "XYZ"))
    bpy.context.view_layer.update()
    # The plane pivots over the model itself, so `height` holds at its centre.
    lo, hi = world_bbox(objects)
    point = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, height))
    for o in objects:
        if o.type != "MESH":
            continue
        o.data = o.data.copy()
        inv = o.matrix_world.inverted()
        local_point = inv @ point
        local_normal = (o.matrix_world.to_3x3().transposed() @ normal).normalized()
        bm = bmesh.new()
        bm.from_mesh(o.data)
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=local_point, plane_no=local_normal, clear_outer=True)
        edges = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.holes_fill(bm, edges=edges, sides=0)
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()
        bpy.context.view_layer.update()
        box = world_bbox([o])
        log(f"cut {o.name} at {height} BU: now z {box[0].z:.2f}..{box[1].z:.2f}" if box else f"cut {o.name}: empty")
