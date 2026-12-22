"""Painted ground inside the city wall (Fase Aset-3): one albedo and one height image, made with
numpy from the tile kinds in render-spec.json. No texture files, no Blender needed for the maths.

Every district has its own grain, the borders between districts are wide and wavy, the borders of
roads narrow, so roads stay readable at the farthest zoom. Everything is seeded.
"""

import numpy as np

# Texture px per tile (the background shows a tile side at ~90 file px).
RES = 96
# Softness (Gaussian sigma) and waviness of borders, in tiles.
DISTRICT_SOFT, DISTRICT_WAVE = 0.42, 0.85
ROAD_SOFT, ROAD_WAVE = 0.05, 0.10
DISTRICTS = ("center", "north", "east", "south", "west")


def _smooth(t):
    return t * t * (3.0 - 2.0 * t)


def step(a, b, v):
    """0 below a, 1 above b, smooth between (a > b turns it around)."""
    return _smooth(np.clip((v - a) / (b - a), 0.0, 1.0))


class Ground:
    def __init__(self, size, seed, res):
        self.size = size
        self.seed = seed
        self.res = res
        n = size * res
        c = (np.arange(n, dtype=np.float32) + 0.5) / res
        self.x, self.y = np.meshgrid(c, c)  # row = tile y (south), column = tile x (east)

    # ------------------------------------------------------------ noise

    def _lattice(self, salt, shape):
        return np.random.Generator(np.random.PCG64([self.seed, salt])).random(shape, dtype=np.float32)

    def noise(self, scale, salt, x=None, y=None):
        """Value noise in [0, 1]; one cell = `scale` tiles."""
        x = (self.x if x is None else x) / scale + 4.0
        y = (self.y if y is None else y) / scale + 4.0
        m = int(self.size / scale) + 12
        g = self._lattice(salt, (m, m))
        x0 = np.clip(np.floor(x).astype(np.int32), 0, m - 2)
        y0 = np.clip(np.floor(y).astype(np.int32), 0, m - 2)
        fx, fy = _smooth((x - x0).astype(np.float32)), _smooth((y - y0).astype(np.float32))
        top = g[y0, x0] * (1 - fx) + g[y0, x0 + 1] * fx
        low = g[y0 + 1, x0] * (1 - fx) + g[y0 + 1, x0 + 1] * fx
        return top * (1 - fy) + low * fy

    def fbm(self, scale, salt, octaves=3):
        total = np.zeros_like(self.x)
        amp, norm = 1.0, 0.0
        for i in range(octaves):
            total += amp * self.noise(scale / 2**i, salt * 16 + i)
            norm += amp
            amp *= 0.5
        return total / norm

    def cells(self, scale, salt, stretch=1.0):
        """Jittered cells: distance to the nearest point, to the second nearest (in cells), id in [0, 1)."""
        x = self.x / scale + 2.0
        y = self.y * stretch / scale + 2.0
        m = int(self.size * max(1.0, stretch) / scale) + 6
        jx, jy, ids = self._lattice(salt, (m, m)), self._lattice(salt + 1, (m, m)), self._lattice(salt + 2, (m, m))
        cx, cy = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
        f1 = np.full_like(x, 9.0)
        f2 = np.full_like(x, 9.0)
        near = np.zeros_like(x)
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                gx, gy = np.clip(cx + ox, 0, m - 1), np.clip(cy + oy, 0, m - 1)
                dx = (gx - x).astype(np.float32) + 0.15 + 0.7 * jx[gy, gx]
                dy = (gy - y).astype(np.float32) + 0.15 + 0.7 * jy[gy, gx]
                d = np.sqrt(dx * dx + dy * dy)
                closer = d < f1
                f2 = np.where(closer, f1, np.minimum(f2, d))
                near = np.where(closer, ids[gy, gx], near)
                f1 = np.where(closer, d, f1)
        return f1, f2, near

    def pebbles(self, scale, salt, share):
        """Stones on a share of the cells: (mask, dome height, shade id)."""
        f1, _, ident = self.cells(scale, salt)
        radius = 0.18 + 0.2 * ((ident * 57.0) % 1.0)
        on = ident < share
        mask = np.where(on, step(radius, radius * 0.75, f1), 0.0)
        dome = np.where(on, np.sqrt(np.clip(1.0 - (f1 / radius) ** 2, 0.0, 1.0)), 0.0)
        return mask, dome * scale, (ident * 131.0) % 1.0

    # ------------------------------------------------------------ masks

    def warp(self, wave, salt):
        """Tile coordinates pushed around by a slow noise."""
        return (
            self.x + wave * 2 * (self.fbm(1.7, salt) - 0.5),
            self.y + wave * 2 * (self.fbm(1.7, salt + 50) - 0.5),
        )

    def mask(self, tiles, soft, warped):
        """Tile mask (row y, column x) as a soft field in [0, 1], read at warped coordinates."""
        res = min(self.res, int(6 / soft))  # enough samples for the softness
        big = np.repeat(np.repeat(tiles.astype(np.float32), res, 0), res, 1)
        big = self.blur(self.blur(big, soft * res).T, soft * res).T
        m = big.shape[0]
        x = np.clip(warped[0] * res - 0.5, 0, m - 1.001)
        y = np.clip(warped[1] * res - 0.5, 0, m - 1.001)
        x0, y0 = x.astype(np.int32), y.astype(np.int32)
        fx, fy = x - x0.astype(np.float32), y - y0.astype(np.float32)
        top = big[y0, x0] * (1 - fx) + big[y0, x0 + 1] * fx
        low = big[y0 + 1, x0] * (1 - fx) + big[y0 + 1, x0 + 1] * fx
        return np.clip(top * (1 - fy) + low * fy, 0.0, 1.0)

    @staticmethod
    def blur(a, sigma):
        """Gaussian along the rows (axis 0), edges repeated."""
        r = int(sigma * 3) + 1
        k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
        k = (k / k.sum()).astype(np.float32)
        p = np.pad(a, ((r, r), (0, 0)), mode="edge")
        return sum(k[i] * p[i : i + a.shape[0]] for i in range(2 * r + 1))


def paint(tiles, size, seed, rgb, res=RES):
    """tiles: list of rows of ground kinds (inside the grid); rgb(name) → linear colour of the palette.
    Returns (albedo H×W×3 linear, height H×W in BU), row 0 = tile row 0 (north)."""
    g = Ground(size, seed, res)
    kinds = np.array(tiles)
    col = lambda name: np.array(rgb(name), dtype=np.float32)

    def mix(a, b, t):
        t = np.asarray(t, dtype=np.float32)[..., None]
        return a * (1 - t) + b * t

    def tone(a, v):
        return a * np.asarray(v, dtype=np.float32)[..., None]

    height = np.zeros_like(g.x)
    broad = g.fbm(3.2, 1)
    grain = g.noise(0.05, 2)
    fine = g.fbm(0.35, 3)
    shade = 1.0 + 0.30 * (broad - 0.5) + 0.22 * (fine - 0.5) + 0.12 * (grain - 0.5)

    ground = {}
    relief = {}
    flat = np.ones_like(g.x)[..., None]

    # Districts: road tiles count for no district, so the neighbours grow under the road.
    wavy = g.warp(DISTRICT_WAVE, 200)
    weights = {d: g.mask(kinds == d, DISTRICT_SOFT, wavy) + 1e-6 * (d == "center") for d in DISTRICTS}
    # A little contrast on the weights keeps the middle of a district pure.
    weights = {d: w**1.6 for d, w in weights.items()}
    total = sum(weights.values())

    # Centre: packed earth with the remains of a tuff pavement.
    base = flat * col("ground_center")
    f1, f2, ident = g.cells(0.62, 100)
    slab = step(0.04, 0.10, f2 - f1) * step(0.50, 0.60, g.fbm(1.8, 103)) * (ident < 0.8)
    ground["center"] = mix(base, tone(flat * col("tuff_dark"), 0.62 + 0.2 * ident), 0.62 * slab)
    relief["center"] = 0.018 * slab

    # North: dark ash with basalt gravel and a few violet chips.
    base = flat * col("ground_north")
    m1, d1, i1 = g.pebbles(0.16, 110, 0.42)
    m2, d2, i2 = g.pebbles(0.30, 114, 0.10)
    patch = 0.35 + 0.65 * step(0.4, 0.6, g.fbm(1.5, 118))
    # Gravel ends before the ash colour does: hard specks in the fading rim read as noise (11F).
    core = step(0.60, 0.95, weights["north"] / total)
    m1, d1, m2, d2 = m1 * core, d1 * core, m2 * core, d2 * core
    ground["north"] = mix(base, tone(flat * col("stone_dark"), 0.55 + 0.5 * i1), 0.75 * m1 * patch)
    ground["north"] = mix(ground["north"], tone(flat * col("obsidian"), 0.55 + 0.4 * i2), 0.85 * m2)
    relief["north"] = np.maximum(d1 * 0.35 * patch, d2 * 0.4)

    # East: baked red earth, dry cracks (no glow: that belongs to buildings of level 7–10).
    base = flat * col("ground_east")
    f1, f2, ident = g.cells(0.85, 120)
    s1, s2, _ = g.cells(0.34, 124)
    dry = step(0.38, 0.55, g.fbm(2.0, 128))
    crack = np.maximum(step(0.055, 0.02, f2 - f1), 0.6 * step(0.09, 0.03, s2 - s1) * dry)
    crack = crack * (0.45 + 0.55 * dry)
    ground["east"] = mix(tone(base, 0.92 + 0.18 * ident), base * 0.50, 0.85 * crack)
    relief["east"] = -0.02 * crack

    # South: fertile ash with irregular moss.
    base = flat * col("ground_south")
    moss = step(0.47, 0.60, g.fbm(1.3, 130, 4))
    tuft = step(0.40, 0.70, g.fbm(0.16, 135))
    ground["south"] = mix(mix(base, flat * col("ash_soil_dark"), 0.45 * step(0.52, 0.38, g.fbm(1.6, 133))), flat * col("moss_dark"), moss * (0.18 + 0.20 * tuft))
    relief["south"] = 0.02 * moss * (0.4 + tuft)

    # West: trodden earth with loose gravel.
    base = flat * col("ground_west")
    m1, d1, i1 = g.pebbles(0.13, 140, 0.25)
    worn = step(0.42, 0.62, g.fbm(1.9, 144))
    ground["west"] = mix(mix(base, flat * col("ash_soil_dark"), 0.55 * worn), tone(flat * col("stone"), 0.45 + 0.4 * i1), 0.6 * m1 * (1 - 0.6 * worn))
    relief["west"] = d1 * 0.3 * (1 - 0.6 * worn)

    albedo = sum(ground[d] * (weights[d] / total)[..., None] for d in DISTRICTS)
    height = sum(relief[d] * (weights[d] / total) for d in DISTRICTS)

    # Ring road: packed earth with two wheel ruts.
    wavy = g.warp(ROAD_WAVE, 300)
    ring = g.mask((kinds == "ring_road") | (kinds == "wall"), ROAD_SOFT, wavy)
    edge = np.minimum(np.minimum(g.x, g.y), np.minimum(size - g.x, size - g.y))
    wobble = 0.10 * (g.fbm(1.4, 304) - 0.5)
    rut = step(0.075, 0.03, np.abs(np.abs(edge - 1.5 + wobble) - 0.2)) * (0.6 + 0.4 * step(0.35, 0.5, g.fbm(0.9, 306)))
    road = mix(flat * col("road"), flat * col("ash_soil_dark"), 0.35 * step(0.45, 0.6, g.fbm(0.8, 308)))
    road = mix(road, flat * col("road") * 0.55, 0.75 * rut)
    # Avenues: uneven slabs, a little lighter than everything around them.
    avenue = g.mask(kinds == "avenue", ROAD_SOFT, wavy)
    f1, f2, ident = g.cells(0.46, 312, 1.35)
    slab = step(0.05, 0.13, f2 - f1)
    lost = step(0.46, 0.60, g.fbm(1.1, 316))  # paving buried under trodden ash
    paving = mix(flat * col("avenue") * 0.80, tone(flat * col("avenue"), 0.94 + 0.24 * ident), slab * (1 - 0.9 * lost))
    # The west gate road carries the carts: ruts across the slabs.
    west = (g.y > 10) & (g.y < 13) & (g.x < 10)
    cart = step(0.10, 0.04, np.abs(np.abs(g.y - 11.5 + 1.6 * wobble) - 0.42)) * west
    paving = mix(paving, flat * col("avenue") * 0.6, 0.6 * cart)
    albedo = mix(mix(albedo, road, ring), paving, avenue)
    height = height * (1 - ring) * (1 - avenue) - 0.02 * rut * ring + avenue * (0.02 * slab * (1 - 0.8 * lost) - 0.012 * cart)
    # Loose stones along the road edges.
    m, d, ident = g.pebbles(0.15, 320, 0.5)
    border = np.maximum(4 * ring * (1 - ring), 4 * avenue * (1 - avenue))
    border = np.clip(border * 1.5, 0, 1) * step(0.40, 0.55, g.fbm(0.7, 324))
    albedo = mix(albedo, tone(flat * col("stone"), 0.55 + 0.4 * ident), 0.8 * m * border)
    height = height + 0.4 * d * border
    return np.clip(tone(albedo, shade), 0.0, 1.0), height
