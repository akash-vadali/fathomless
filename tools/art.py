#!/usr/bin/env python3
"""Renders the scenery in art/. Only needed if you want to change it (pip install numpy pillow).

Every wall is a field of rocks (Voronoi cells) given height, lit from the open water,
shaded, then cut down to a few colours with ordered dithering. Walls tile vertically.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
OUT = Path(__file__).resolve().parent.parent / "art"
W, H = 220, 640
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - .47

def noise(rng, w, h, cells_x, cells_y):
    """Smooth noise that repeats vertically."""
    g = rng.random((cells_y, cells_x + 2)); g = np.vstack([g, g[:1]])
    y = np.linspace(0, cells_y, h, endpoint=False); x = np.linspace(0, cells_x, w, endpoint=False)
    yi, xi = y.astype(int), x.astype(int); fy, fx = (y - yi)[:, None], (x - xi)[None]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a, b, c, d = g[yi][:, xi], g[yi][:, xi + 1], g[yi + 1][:, xi], g[yi + 1][:, xi + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
def fbm(rng, w, h, x, y, n=4):
    return sum(noise(rng, w, h, x * 2 ** i, y * 2 ** i) / 2 ** i for i in range(n)) / sum(1 / 2 ** i for i in range(n))
def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

def wall(name, seed, cw, ch, ramp, reach=(95, 70), rough=.5, warp=10, cracks=None, specks=(), tufts=None):
    rng = np.random.default_rng(seed)
    Y, X = np.mgrid[0:H, 0:W].astype(float)
    Xw = X + (fbm(rng, W, H, 4, 12) - .5) * warp * 2; Yw = Y + (fbm(rng, W, H, 4, 12) - .5) * warp * 2
    rows = max(2, round(H / ch)); pts = []
    for r in range(rows):
        for c in range(-1, W // cw + 2):
            pts.append(((c + .5 * (r % 2) + rng.uniform(-.32, .32)) * cw, (r + rng.uniform(-.32, .32)) * H / rows))
    f1 = np.full((H, W), 1e9); f2 = f1.copy(); who = np.zeros((H, W), int)
    for i, (px, py) in enumerate(pts):
        dy = np.abs(Yw - py) % H; dy = np.minimum(dy, H - dy)
        d = (np.abs((Xw - px) / cw) ** 2.6 + (dy / (H / rows)) ** 2.6) ** (1 / 2.6)     # squarish, so rocks look like rocks
        near = d < f1; f2 = np.where(near, f1, np.minimum(f2, d)); f1 = np.where(near, d, f1); who = np.where(near, i, who)
    gap = f2 - f1
    prof = reach[0] + reach[1] * (fbm(rng, 1, H, 1, 5, 3)[:, 0] - .35) * 1.6
    centre = np.array([p[0] for p in pts]); jut = rng.uniform(-10, 14, len(pts))
    py = np.array([int(p[1]) % H for p in pts])
    keep = (centre + jut) < prof[py]
    solid = keep[who]
    dome = np.clip(gap / .42, 0, 1); dome = 1 - (1 - dome) ** 2.2
    detail = fbm(rng, W, H, 14, 40, 3)
    height = dome * 13 + detail * 9 * rough + rng.uniform(0, 5, len(pts))[who]
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2; gx = np.gradient(height, axis=1)
    nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    light = np.clip((-gx * .495 + gy * .75 + .42) * nz, 0, 1.3)       # from above, and from open water
    edge = np.where(solid, prof[:, None] + 26 - X, 0)
    facing = np.clip(1.12 - edge / 150, .16, 1)                                            # brightest where it meets open water
    lum = (.12 + light * .95) * facing * np.clip(gap / .10, .12, 1) * rng.uniform(.72, 1.12, len(pts))[who] * (.82 + detail * .36)
    n = len(ramp); q = np.clip(np.round(np.clip(lum, 0, .999) * (n - 1) + np.tile(BAYER, (H // 4, W // 4)) * .8), 0, n - 1).astype(int)
    img = np.zeros((H, W, 4), np.uint8); img[..., :3] = np.array([rgb(c) for c in ramp])[q]; img[..., 3] = solid * 255
    glow = np.zeros((H, W, 3))
    if cracks is not None:
        hot = np.clip(1 - gap / .13, 0, 1) * solid * np.clip(fbm(rng, W, H, 5, 14, 3) * 3.4 - 1.35, 0, 1)
        glow += hot[..., None] * rgb(cracks)
    for colour, clusters in specks:
        for _ in range(clusters):
            i = rng.integers(len(pts)); cx, cy = pts[i]
            if not keep[i] or not 12 < cx < W: continue
            for _ in range(rng.integers(5, 16)):
                x, y = int(cx + rng.normal(0, cw * .2)), int(cy + rng.normal(0, ch * .2)) % H
                if 1 <= x < W - 3 and solid[y, x]:
                    glow[y, x:x + rng.integers(1, 3)] = rgb(colour)
                    if rng.random() < .5: glow[(y + 1) % H, x:x + 2] = rgb(colour) * .7
    if tufts:
        for _ in range(tufts[1]):
            y = rng.integers(H); xs = np.flatnonzero(solid[y]);
            if not len(xs): continue
            x0 = xs[-1]; tall = rng.integers(10, 26)
            for s in range(rng.integers(4, 8)):
                lean = rng.uniform(-.15, .9)
                for k in range(tall):
                    x, yy = int(x0 - 3 + lean * k + np.sin(k * .3 + s) * 1.2), (y - k) % H
                    if 0 <= x < W: img[yy, x] = [*(rgb(ramp[-3]) * (.55 + .45 * k / tall)), 255]
                    if k == tall - 1 and 0 <= x < W - 1: glow[yy, x] = rgb(tufts[0])
    Image.fromarray(img).save(OUT / f"{name}.webp", lossless=True, method=6)
    core = Image.fromarray(np.uint8(np.clip(glow, 0, 255)))
    pad = Image.new("RGB", (W, H + 40)); pad.paste(core, (0, 20)); pad.paste(core.crop((0, H - 20, W, H)), (0, 0)); pad.paste(core.crop((0, 0, W, 20)), (0, H + 20))
    halo = np.asarray(pad.filter(ImageFilter.GaussianBlur(5)).crop((0, 20, W, H + 20)), float) * 2.1
    out = np.clip(np.asarray(core, float) + halo, 0, 255); a = out.max(2)
    rgba = np.dstack([out / np.maximum(a, 1)[..., None] * 255, a]).astype(np.uint8)
    Image.fromarray(rgba).save(OUT / f"{name}-glow.webp", quality=82, method=6)

def kelp(name, seed, dark, mid, lit):
    """One tall plant: a wandering stalk with blades that taper and curl, lit along the top edge."""
    rng = np.random.default_rng(seed); w, h = 120, 300; S = 3
    from PIL import ImageDraw
    im = Image.new("RGBA", (w * S, h * S)); d = ImageDraw.Draw(im); x = w * S / 2; pts = []
    for y in range(h * S, 0, -S * 2):
        x += np.sin(y / 90 + seed) * .8 + rng.normal(0, .5); pts.append((x, y))
    d.line(pts, fill=mid + (255,), width=S * 3)
    for i, (px, py) in enumerate(pts[6:], 6):
        if i % 5: continue
        side = 1 if (i // 5) % 2 else -1; t = py / (h * S); L = (20 + 26 * np.sin(np.pi * min(1, (1 - t) * .9 + .12)) + rng.uniform(-4, 5)) * S; up = rng.uniform(.35, .75)
        top, bot = [], []
        for k in np.linspace(0, 1, 14):
            cx = px + side * L * k; cy = py - L * up * k ** 1.3 + np.sin(k * 5 + i) * 2 * S; wd = np.sin(np.pi * min(1, k * .92 + .08)) * 6.2 * S
            top.append((cx, cy - wd)); bot.append((cx, cy + wd * .8))
        d.polygon(top + bot[::-1], fill=dark + (255,)); d.line(top, fill=lit + (255,), width=S); d.line([(px, py), *[((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(top, bot)]], fill=mid + (255,), width=S)
    im = im.resize((w, h), Image.BOX); a = np.array(im); a[..., 3] = np.where(a[..., 3] > 110, 255, 0); Image.fromarray(a).save(OUT / f"{name}.webp", lossless=True, method=6)

def rays():
    """Shafts of light fanning down from the surface."""
    rng = np.random.default_rng(4); w, h = 640, 420; Y, X = np.mgrid[0:h, 0:w].astype(float)
    ang = np.arctan2(X - w * .5, Y + 260); n = noise(rng, 1, 2048, 1, 34)[:, 0] * .6 + noise(rng, 1, 2048, 1, 90)[:, 0] * .4
    v = np.interp(ang, np.linspace(-1, 1, 2048), n); v = np.clip((v - .5) * 2.6, 0, 1) ** 1.4 * np.clip(1 - Y / h, 0, 1) ** 1.25 * np.clip(Y / 14, 0, 1)
    v *= np.clip(np.minimum(X, w - X) / 90, 0, 1)
    a = np.dstack([np.full((h, w), 190), np.full((h, w), 232), np.full((h, w), 255), v * 255]).astype(np.uint8)
    Image.fromarray(a).save(OUT / "rays.webp", quality=80, method=6)

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    wall("reef", 11, 38, 34, ["#04080f", "#071120", "#0b1a2e", "#11263f", "#193654", "#25496b", "#386384"], rough=.7, specks=[("#4fd8d0", 7)], tufts=("#8ff0e0", 40))
    wall("spire", 5, 30, 210, ["#03060d", "#050b17", "#081222", "#0d1b30", "#142740", "#1e3854", "#2c4c6a"], reach=(80, 110), rough=1.1, warp=16, specks=[("#5aa8ff", 5)])
    wall("boulder", 8, 46, 42, ["#02050b", "#050b16", "#091424", "#0f1f34", "#182e48", "#26435f", "#3a5c78"], specks=[("#3fd6d8", 15), ("#ff4f86", 17)])
    wall("basalt", 21, 20, 120, ["#04040b", "#080916", "#0e1023", "#161a33", "#212746", "#30395d", "#455178"], reach=(90, 90), rough=.5, warp=6, cracks="#ff8a3a", specks=[("#8d7bff", 6)])
    wall("strata", 33, 74, 24, ["#0a0508", "#160b10", "#24131a", "#361e25", "#4b2c31", "#653f40", "#835654"], reach=(105, 70), rough=.9, warp=14, specks=[("#ffd36a", 12), ("#7af0d2", 9)])
    wall("magma", 44, 48, 44, ["#080304", "#13070a", "#210c0f", "#331315", "#48201c", "#623127", "#804736"], cracks="#ff6a1f", specks=[("#ffc04a", 8)])
    for i in range(3):
        kelp(f"kelp{i}", 3 + i * 7, (8, 30, 46), (12, 42, 58), (24, 74, 92))
    rays()
    print(*(f"{p.name} {p.stat().st_size // 1024} KB" for p in sorted(OUT.glob("*.webp"))), sep="\n")
