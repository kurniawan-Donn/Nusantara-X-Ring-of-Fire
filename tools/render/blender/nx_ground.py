"""Ground of the city (Phase 11A-3): background render, plot pads and the WebP conversion.

The ground kinds per tile come from CITY_GROUND in @nusantarax/shared (via render-spec.json), so
roads, districts and pads always match the plots in config.
"""

import os
import random

import bpy

import nx

# Plot pad: a low stone rim and an inner pad of the district's ground (tiles / BU).
PAD = {"border": 0.06, "inner": 0.16, "rimHeight": 0.05}


def ground_material(spec, color_name, name, variation=0.08, scale=2.5, roughness=0.95):
    """Palette colour with a subtle, fixed noise variation in object coordinates (identical in the
    background and in the pad sprites)."""
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    for n in ("Specular IOR Level", "Specular"):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = 0.1
    base = nx.palette_rgb(spec, color_name)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 3.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    lo = tuple(c * (1 - variation) for c in base)
    hi = tuple(min(1.0, c * (1 + variation)) for c in base)
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[0].color = (*lo, 1.0)
    ramp.color_ramp.elements[1].position = 0.7
    ramp.color_ramp.elements[1].color = (*hi, 1.0)
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def add_box(name, x0, y0, x1, y1, z0, z1, material):
    """Box over the tile rectangle [x0, x1) × [y0, y1), from z0 to z1 (BU). All boxes share the
    world origin, so object-coordinate noise lines up between objects."""
    mesh = bpy.data.meshes.new(name)
    v = []
    for z in (z0, z1):
        for x, y in ((x0, -y0), (x1, -y0), (x1, -y1), (x0, -y1)):
            v.append((x, y, z))
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    mesh.from_pydata(v, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def pad_materials(spec):
    mats = {"rim": ground_material(spec, "stone_dark", "nx_pad_rim", 0.06, 6.0)}
    for d in spec["layout"]["districts"]:
        mats[d] = ground_material(spec, spec["districtColor"][d], f"nx_pad_{d}", 0.12, 4.0)
    return mats


def add_pad(x, y, size, district, mats):
    """Plot pad at the top corner tile (x, y): stone rim with the district's ground inside."""
    b = PAD["border"]
    i = PAD["inner"]
    h = PAD["rimHeight"]
    add_box(f"pad_rim_{x}_{y}", x + b, y + b, x + size - b, y + size - b, 0.0, h, mats["rim"])
    add_box(f"pad_{x}_{y}", x + i, y + i, x + size - i, y + size - i, 0.0, h + 0.004, mats[district])


def ground_color(spec, kind):
    if kind in spec["districtColor"]:
        return spec["districtColor"][kind]
    return {"outside": "outside", "wall": "wall", "ring_road": "road", "avenue": "avenue"}[kind]


def job_background(spec, out, src):
    """The whole background (4096×2048 at 2×) in ONE render: ground per district, roads, the wall
    foundation ring (Tembok v1.2), a pad on every visible plot, rocks outside the wall. No buildings.
    Fogged at the edges and cut into pieces by tools/render (main.ts)."""
    scene = nx.reset_scene()
    bg = spec["camera"]["background"]
    nx.setup_render(spec, scene, bg["width"], bg["height"], samples=spec["cycles"]["backgroundSamples"], transparent=False)
    size = spec["layout"]["size"]
    nx.add_camera(spec, scene, nx.tile_to_world(size / 2, size / 2), bg["orthoScale"])
    nx.add_lights(spec, scene)
    mats = {}

    def mat(kind):
        if kind not in mats:
            mats[kind] = ground_material(spec, ground_color(spec, kind), f"nx_ground_{kind}")
        return mats[kind]

    # Barren ash outside the city: one large slab under the whole frame.
    add_box("outside", -60, -60, size + 60, size + 60, -0.05, 0.0, mat("outside"))
    margin = spec["layout"]["ground"]["margin"]
    by_kind = {}
    for row_i, row in enumerate(spec["layout"]["ground"]["tiles"]):
        for col_i, kind in enumerate(row):
            if kind != "outside":
                by_kind.setdefault(kind, []).append((col_i - margin, row_i - margin))
    for kind, cells in sorted(by_kind.items()):
        mesh = bpy.data.meshes.new(f"ground_{kind}")
        verts = []
        faces = []
        for x, y in cells:
            n = len(verts)
            verts += [(x, -y, 0.001), (x + 1, -y, 0.001), (x + 1, -y - 1, 0.001), (x, -y - 1, 0.001)]
            faces.append((n, n + 3, n + 2, n + 1))
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(f"ground_{kind}", mesh)
        obj.data.materials.append(mat(kind))
        scene.collection.objects.link(obj)
    # Wall foundation (Tembok v1.2): a low dark curb over the wall ring.
    curb = ground_material(spec, "wall", "nx_wall_curb", 0.1, 5.0)
    h = 0.14
    add_box("wall_n", 0, 0, size, 1, 0.0, h, curb)
    add_box("wall_s", 0, size - 1, size, size, 0.0, h, curb)
    add_box("wall_w", 0, 1, 1, size - 1, 0.0, h, curb)
    add_box("wall_e", size - 1, 1, size, size - 1, 0.0, h, curb)
    pads = pad_materials(spec)
    for p in spec["layout"]["plots"]:
        if not p["hidden"]:
            add_pad(p["x"], p["y"], p["size"], p["district"], pads)
    scatter_rocks(spec, scene, src, size)
    nx.render_to(scene, os.path.join(out, "background.png"))


def scatter_rocks(spec, scene, src, size):
    """Rocks and old stumps outside the wall (seeded: the same every render)."""
    rng = random.Random(spec["cycles"]["seed"])
    kinds = ["rock_smallA", "rock_smallB", "rock_smallC", "rock_smallFlatA", "rock_smallFlatB", "rock_largeB", "stump_old"]
    mats = {"rock": nx.flat_material(spec, "stone_dark"), "obsidian": nx.flat_material(spec, "obsidian_dark"), "wood": nx.flat_material(spec, "wood_dark")}
    templates = {}
    placed = 0
    for _ in range(900):
        x = rng.uniform(-24, size + 24)
        y = rng.uniform(-24, size + 24)
        name = rng.choice(kinds)
        scale = rng.uniform(0.5, 1.2)
        turn = rng.uniform(0.0, 6.283)
        pick = rng.random()
        if -1.5 < x < size + 1.5 and -1.5 < y < size + 1.5:
            continue
        if name not in templates:
            imported = nx.import_model(os.path.join(src, "kenney", "Nature Kit", "Models", "GLTF format", f"{name}.glb"))
            meshes = [o for o in imported if o.type == "MESH"]
            for o in imported:
                o.hide_render = True
            templates[name] = meshes
        material = mats["wood"] if name.startswith("stump") else (mats["obsidian"] if pick < 0.3 else mats["rock"])
        for o in templates[name]:
            c = bpy.data.objects.new(f"{name}_{placed}", o.data)
            c.scale = (scale, scale, scale)
            c.rotation_euler = (0.0, 0.0, turn)
            c.location = (x, -y, 0.0)
            for slot in c.material_slots:
                slot.link = "OBJECT"
                slot.material = material
            scene.collection.objects.link(c)
        placed += 1
    nx.log(f"background: {placed} rocks outside the wall")


def job_pads(spec, out):
    """Ground pad sprites (ground/<district>_<n>x<n>): the background's pad alone, same material and light."""
    for d in spec["layout"]["districts"]:
        for size in (2, 3):
            scene = nx.reset_scene()
            nx._MATERIALS.clear()
            cam = spec["camera"]["sprite"]
            nx.setup_render(spec, scene, cam["size"], cam["size"])
            nx.add_camera(spec, scene, nx.tile_to_world(0, 0), cam["orthoScale"], cam["shiftY"])
            nx.add_lights(spec, scene)
            half = size / 2
            add_pad(-half, -half, size, d, pad_materials(spec))
            nx.render_to(scene, os.path.join(out, f"{d}_{size}x{size}.png"))


def _standard_view(scene):
    """Blender 5 defaults to the AgX view transform; image conversion must not change colours."""
    vs = scene.view_settings
    vs.view_transform = "Standard"
    vs.look = "None"
    vs.exposure = 0.0
    vs.gamma = 1.0
    scene.display_settings.display_device = "sRGB"


def job_webp(out, inputs, quality):
    """PNG → WebP with Blender's encoder (quality 100 = lossless)."""
    os.makedirs(out, exist_ok=True)
    scene = bpy.context.scene
    _standard_view(scene)
    for path in inputs.split(";"):
        img = bpy.data.images.load(path)
        s = scene.render.image_settings
        s.file_format = "WEBP"
        s.color_mode = "RGB"
        s.quality = int(quality)
        target = os.path.join(out, os.path.splitext(os.path.basename(path))[0] + ".webp")
        img.save_render(target, scene=scene)
        nx.log("wrote", target)
        bpy.data.images.remove(img)


def job_decode(out, inputs):
    """WebP → PNG (8-bit RGB), to measure the lossy error in tools/render."""
    os.makedirs(out, exist_ok=True)
    scene = bpy.context.scene
    _standard_view(scene)
    for path in inputs.split(";"):
        img = bpy.data.images.load(path)
        s = scene.render.image_settings
        s.file_format = "PNG"
        s.color_mode = "RGB"
        s.color_depth = "8"
        target = os.path.join(out, os.path.basename(path) + ".png")
        img.save_render(target, scene=scene)
        nx.log("wrote", target)
        bpy.data.images.remove(img)
