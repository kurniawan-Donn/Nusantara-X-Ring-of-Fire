"""Entry point run by tools/render (npm run render:assets):

    blender -b --factory-startup -P tools/render/blender/render.py -- \
        --spec build/render/render-spec.json --job <job> --out <dir> [--recipe file] [--src dir]

Jobs:
  inspect               list materials and sizes of the models of a recipe (no render)
  calibrate-sprite      flat 2×2 and 3×3 diamonds at the plot centre (checks camera and anchor)
  calibrate-background  every plot as a flat, uniquely coloured diamond on the whole background
  sprite                a recipe: color.png (art + shadow) and shadow.png (shadow only)
  background            the whole city background (ground, roads, wall ring, plot pads), one render
  icon                  a 2D icon: one transparent PNG per layer, back to front (nx_icons.py)
  webp / decode         PNG → WebP with Blender's encoder, and back (lossy error checks)

Writes <out>/<job outputs> and <out>/info.json (Blender version, recipe, material mapping).
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402

import nx  # noqa: E402
import nx_ground  # noqa: E402
import nx_icons  # noqa: E402
import nx_shapes  # noqa: E402


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    args = {}
    i = 0
    while i < len(argv):
        key = argv[i].lstrip("-")
        args[key] = argv[i + 1] if i + 1 < len(argv) else ""
        i += 2
    return args


def write_info(out, info):
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "info.json"), "w", encoding="utf-8") as f:
        json.dump(info, f, indent=2, sort_keys=True)


def calibration_colors(n):
    """Distinct sRGB colours for n plots (index → colour), shared with calibrate.ts."""
    return [((40 + i * 7) % 256, (250 - i * 7) % 256, (i * 53 + 17) % 256) for i in range(n)]


def job_calibrate_sprite(spec, out):
    for size in (2, 3):
        scene = nx.reset_scene()
        nx.setup_render(spec, scene, 512, 512, samples=1, sharp=True)
        cam = spec["camera"]["sprite"]
        nx.add_camera(spec, scene, nx.tile_to_world(0, 0), cam["orthoScale"], cam["shiftY"])
        mat = nx.emission_material(spec, "nx_cal", (1.0, 0.0, 0.0))
        h = size / 2
        nx.add_plane("cal", nx.tile_rect_corners(-h, -h, h, h), mat)
        nx.render_to(scene, os.path.join(out, f"diamond_{size}.png"))


def job_calibrate_background(spec, out):
    scene = nx.reset_scene()
    bg = spec["camera"]["background"]
    nx.setup_render(spec, scene, bg["width"], bg["height"], samples=1, sharp=True)
    size = spec["layout"]["size"]
    nx.add_camera(spec, scene, nx.tile_to_world(size / 2, size / 2), bg["orthoScale"])
    plots = spec["layout"]["plots"]
    for plot, rgb in zip(plots, calibration_colors(len(plots))):
        lin = tuple(nx.srgb_to_linear(c / 255) for c in rgb)
        mat = nx.emission_material(spec, f"cal_{plot['id']}", lin)
        nx.add_plane(f"cal_{plot['id']}", nx.tile_rect_corners(plot["x"], plot["y"], plot["x"] + plot["size"], plot["y"] + plot["size"]), mat)
    nx.render_to(scene, os.path.join(out, "background.png"))


def load_recipe(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def build_recipe(spec, recipe, src):
    """Import, recolour and place every item of a recipe. Returns (model objects, material log)."""
    objects = []
    materials = {}
    for n, item in enumerate(recipe["items"]):
        copies = item.get("copies") or [{"at": item.get("at", [0, 0]), "rot": item.get("rot", 0)}]
        if "shape" in item:
            # Procedural shape (Fase Aset-0, blender/nx_shapes.py); the seed keeps jitter reproducible.
            for k, copy in enumerate(copies):
                objects.extend(nx_shapes.build_shape(spec, item, copy, f"shape_{n}_{k}", f"{recipe['name']}:{n}:{k}"))
            materials[f"shape:{n}:{item['shape']}"] = item.get("color", "stone") + (" (emit)" if item.get("emit") else "")
            continue
        for k, copy in enumerate(copies):
            imported = nx.import_model(os.path.join(src, item["model"]))
            root = nx.group(imported, f"item_{n}_{k}")
            used = nx.recolor(spec, imported, item.get("materials", {}), item.get("default"))
            for orig, target in used.items():
                materials[f"{os.path.basename(item['model'])}:{orig}"] = target
            nx.place(
                root,
                imported,
                copy["at"],
                copy.get("rot", item.get("rot", 0)),
                item.get("fit"),
                copy.get("scale", item.get("scale")),
                item.get("height"),
                copy.get("sink", item.get("sink", 0.0)),
                tuple(copy.get("tilt", item.get("tilt", (0.0, 0.0)))),
                float(copy.get("z", item.get("z", 0.0))),
            )
            cut = copy.get("cut", item.get("cut"))
            if cut:
                # [height in BU, slope X, slope Y]: ruined walls broken off at an angle.
                nx.cut_above(imported, cut[0], (cut[1], cut[2]), f"cut_{n}_{k}")
            objects.extend(o for o in imported if o.type == "MESH")
    return objects, materials


def job_inspect(spec, out, recipe, src):
    nx.reset_scene()
    report = {}
    for n, item in enumerate(recipe["items"]):
        if "shape" in item:
            copies = item.get("copies") or [{"at": item.get("at", [0, 0]), "rot": item.get("rot", 0)}]
            built = nx_shapes.build_shape(spec, item, copies[0], f"shape_{n}", f"{recipe['name']}:{n}:0")
            lo, hi = nx.world_bbox(built)
            report[f"shape:{n}:{item['shape']}"] = {"size": [round(hi.x - lo.x, 3), round(hi.y - lo.y, 3), round(hi.z - lo.z, 3)], "copies": len(copies)}
            for o in built:
                bpy.data.objects.remove(o, do_unlink=True)
            continue
        imported = nx.import_model(os.path.join(src, item["model"]))
        bpy.context.view_layer.update()
        lo, hi = nx.world_bbox(imported)
        mats = sorted({s.material.name for o in imported if o.type == "MESH" for s in o.material_slots if s.material})
        report[item["model"]] = {"size": [round(hi.x - lo.x, 3), round(hi.y - lo.y, 3), round(hi.z - lo.z, 3)], "materials": mats}
        for o in imported:
            bpy.data.objects.remove(o, do_unlink=True)
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "inspect.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    nx.log(json.dumps(report, indent=2))


def job_sprite(spec, out, recipe, src):
    scene = nx.reset_scene()
    cam = spec["camera"]["sprite"]
    nx.setup_render(spec, scene, cam["size"], cam["size"])
    nx.add_camera(spec, scene, nx.tile_to_world(0, 0), cam["orthoScale"], cam["shiftY"])
    nx.add_lights(spec, scene)
    nx.add_shadow_catcher()
    objects, materials = build_recipe(spec, recipe, src)
    nx.render_to(scene, os.path.join(out, "color.png"))
    # Shadow pass: the models stay in the scene (they still cast shadows) but are hidden from the camera.
    for o in objects:
        o.visible_camera = False
    nx.render_to(scene, os.path.join(out, "shadow.png"))
    return materials


def main():
    args = parse_args()
    with open(args["spec"], encoding="utf-8") as f:
        spec = json.load(f)
    out = os.path.abspath(args["out"])
    version = nx.check_version(spec)
    job = args["job"]
    info = {"blender": version, "job": job, "sunElevation": spec["sun"]["elevation"]}
    if job == "calibrate-sprite":
        job_calibrate_sprite(spec, out)
    elif job == "calibrate-background":
        job_calibrate_background(spec, out)
    elif job == "background":
        nx_ground.job_background(spec, out, args["src"], args.get("preview") == "1")
    elif job == "webp":
        nx_ground.job_webp(out, args["inputs"], args["quality"])
    elif job == "decode":
        nx_ground.job_decode(out, args["inputs"])
    elif job == "icon":
        recipe = load_recipe(args["recipe"])
        info["recipe"] = recipe["name"]
        info["materials"] = nx_icons.job_icon(spec, out, recipe, args["src"], build_recipe)
    elif job in ("sprite", "inspect"):
        recipe = load_recipe(args["recipe"])
        info["recipe"] = recipe["name"]
        if job == "inspect":
            job_inspect(spec, out, recipe, args["src"])
        else:
            info["materials"] = job_sprite(spec, out, recipe, args["src"])
    else:
        raise SystemExit(f"unknown job {job}")
    write_info(out, info)
    nx.check_version(spec)


main()
