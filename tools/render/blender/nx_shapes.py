"""Procedural low-poly shapes for recipes (Fase Aset-0).

A recipe item with `"shape"` instead of `"model"` builds its mesh here. Shapes cover forms the CC0
packs do not have (caldera rims, round towers, steep thatch roofs, crystals, steam puffs).

Sizes are in tiles (= Blender units). Angles in tile space: 0° = +x (east, lower right on screen),
90° = +y (south, lower left), 180° = west (upper left), 270° = north (upper right). Every random
choice (jitter) uses a seeded PRNG, so renders stay reproducible (docs/ASSET_PIPELINE.md §6).

Shapes (common keys: at, rot, z, color, emit, copies, tilt [x°, y°]: Blender X/Y rotation as for models;
+x leans the top toward tile south, +y toward tile east; used for derrick legs and drill towers, Fase Aset-1):
  ring      r [inner, outer], h, seg, gap [direction°, width°], taper, jitter, merlons {count, size, h}
  cylinder  r, h, seg, top (top radius, default r), tip (cone height above the top)
  box       size [sx, sy], h, taper (top inset)
  gable     size [sx, sy], h (walls), roof (ridge height above the walls), overhang, roofColor
            (ridge along tile x; rot 90 turns it along tile y)
  sphere    r, squash (Z factor), seg (icosphere subdivisions)
"""

import math
import random

import bmesh
import bpy

import nx

SHAPES = ("ring", "cylinder", "box", "gable", "sphere")


def _tile_dir(deg):
    """Unit vector in Blender XY for a tile-space angle."""
    a = math.radians(deg)
    return math.cos(a), -math.sin(a)


def _material(spec, item, color_key="color"):
    color = item.get(color_key) or item.get("color") or "stone"
    emit = item.get("emit")
    if emit and color_key == "color":
        strength = 1.0 if emit is True else float(emit)
        key = f"nx_emit_{color}_{strength}"
        mat = bpy.data.materials.get(key)
        if mat is None:
            mat = nx.emission_material(spec, key, nx.palette_rgb(spec, color))
            mat.node_tree.nodes["Emission"].inputs[1].default_value = strength
        return mat
    return nx.flat_material(spec, color)


def _object(name, bm, material):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = False
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def _quad(bm, verts, idx):
    bm.faces.new([verts[i] for i in idx])


def ring(item, rng):
    r0, r1 = item["r"]
    h = float(item["h"])
    seg = int(item.get("seg", 24))
    taper = float(item.get("taper", 0.0))
    jitter = float(item.get("jitter", 0.0))
    gap = item.get("gap")
    if gap:
        start = gap[0] + gap[1] / 2
        span = 360.0 - gap[1]
        n = max(2, round(seg * span / 360.0))
        angles = [start + span * i / n for i in range(n + 1)]
        closed = False
    else:
        angles = [360.0 * i / seg for i in range(seg)]
        closed = True
    bm = bmesh.new()
    rows = []
    for a in angles:
        dx, dy = _tile_dir(a)
        top = h + (rng.uniform(-jitter, jitter) if jitter else 0.0)
        ro = r1 - taper
        rows.append(
            [
                bm.verts.new((dx * r0, dy * r0, 0.0)),
                bm.verts.new((dx * r1, dy * r1, 0.0)),
                bm.verts.new((dx * ro, dy * ro, top)),
                bm.verts.new((dx * r0, dy * r0, top)),
            ]
        )
    pairs = list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if closed else [])
    for a, b in pairs:
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new([a[i], a[j], b[j], b[i]])
    if not closed:
        bm.faces.new(rows[0])
        bm.faces.new(list(reversed(rows[-1])))
    shapes = [bm]
    m = item.get("merlons")
    if m:
        count = int(m["count"])
        size = float(m.get("size", 0.12))
        mh = float(m.get("h", 0.12))
        rm = (r0 + r1 - taper) / 2
        for i in range(count):
            a = (angles[0] + (angles[-1] - angles[0]) * (i + 0.5) / count) if gap else 360.0 * i / count
            dx, dy = _tile_dir(a)
            shapes.append(_box_bm(size, size, mh, 0.0, (dx * rm, dy * rm, h), a))
    return shapes


def _box_bm(sx, sy, h, taper, offset=(0.0, 0.0, 0.0), rot_tile_deg=0.0):
    bm = bmesh.new()
    hx, hy = sx / 2, sy / 2
    tx, ty = max(hx - taper, 0.01), max(hy - taper, 0.01)
    c, s = math.cos(math.radians(-rot_tile_deg)), math.sin(math.radians(-rot_tile_deg))
    ox, oy, oz = offset

    def v(x, y, z):
        return bm.verts.new((ox + x * c - y * s, oy + x * s + y * c, oz + z))

    b = [v(-hx, -hy, 0), v(hx, -hy, 0), v(hx, hy, 0), v(-hx, hy, 0)]
    t = [v(-tx, -ty, h), v(tx, -ty, h), v(tx, ty, h), v(-tx, ty, h)]
    bm.faces.new(b)
    bm.faces.new(t)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new([b[i], b[j], t[j], t[i]])
    return bm


def box(item, rng):
    sx, sy = item["size"]
    return [_box_bm(float(sx), float(sy), float(item["h"]), float(item.get("taper", 0.0)))]


def cylinder(item, rng):
    r = float(item["r"])
    h = float(item["h"])
    seg = int(item.get("seg", 8))
    top = float(item.get("top", r))
    tip = float(item.get("tip", 0.0))
    bm = bmesh.new()
    off = math.pi / seg
    bottom = [bm.verts.new((r * math.cos(off + 2 * math.pi * i / seg), r * math.sin(off + 2 * math.pi * i / seg), 0.0)) for i in range(seg)]
    if top > 0:
        upper = [bm.verts.new((top * math.cos(off + 2 * math.pi * i / seg), top * math.sin(off + 2 * math.pi * i / seg), h)) for i in range(seg)]
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new([bottom[i], bottom[j], upper[j], upper[i]])
        if tip > 0:
            apex = bm.verts.new((0.0, 0.0, h + tip))
            for i in range(seg):
                bm.faces.new([upper[i], upper[(i + 1) % seg], apex])
        else:
            bm.faces.new(upper)
    else:
        apex = bm.verts.new((0.0, 0.0, h))
        for i in range(seg):
            bm.faces.new([bottom[i], bottom[(i + 1) % seg], apex])
    bm.faces.new(list(reversed(bottom)))
    return [bm]


def sphere(item, rng):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=int(item.get("seg", 1)), radius=float(item["r"]))
    squash = float(item.get("squash", 1.0))
    lowest = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z = (v.co.z - lowest) * squash
    return [bm]


def gable(item, rng):
    """Walls (box) + a triangular roof prism with overhang. Returns (walls bm, roof bm)."""
    sx, sy = (float(v) for v in item["size"])
    h = float(item["h"])
    roof = float(item.get("roof", 0.5))
    o = float(item.get("overhang", 0.06))
    walls = _box_bm(sx, sy, h, 0.0)
    bm = bmesh.new()
    hx, hy = sx / 2 + o, sy / 2 + o
    drop = o * roof / max(sy / 2, 1e-6)
    e = h - drop
    a = [bm.verts.new((-hx, -hy, e)), bm.verts.new((-hx, hy, e)), bm.verts.new((-hx, 0.0, h + roof))]
    b = [bm.verts.new((hx, -hy, e)), bm.verts.new((hx, hy, e)), bm.verts.new((hx, 0.0, h + roof))]
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))
    for i in range(3):
        j = (i + 1) % 3
        bm.faces.new([a[i], a[j], b[j], b[i]])
    return [walls, bm]


BUILDERS = {"ring": ring, "cylinder": cylinder, "box": box, "gable": gable, "sphere": sphere}


def build_shape(spec, item, copy, name, seed):
    """Build one copy of a shape item, placed at its tile point. Returns the mesh objects."""
    kind = item["shape"]
    if kind not in BUILDERS:
        raise ValueError(f"unknown shape {kind}")
    merged = {**item, **{k: v for k, v in copy.items() if k not in ("at",)}}
    rng = random.Random(seed)
    parts = BUILDERS[kind](merged, rng)
    objects = []
    for i, bm in enumerate(parts):
        roof_part = kind == "gable" and i == 1
        mat = _material(spec, merged, "roofColor" if roof_part and merged.get("roofColor") else "color")
        obj = _object(f"{name}_{i}", bm, mat)
        at = copy.get("at", item.get("at", [0, 0]))
        obj.location = nx.tile_to_world(at[0], at[1], float(merged.get("z", 0.0)))
        tilt = merged.get("tilt") or (0.0, 0.0)
        # Same order as model items (nx.place): +X leans the top toward tile south, +Y toward tile east.
        obj.rotation_euler = (math.radians(float(tilt[0])), math.radians(float(tilt[1])), math.radians(float(merged.get("rot", 0.0))))
        objects.append(obj)
    bpy.context.view_layer.update()
    return objects
