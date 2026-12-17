"""Render a realistic top-down honeybee sprite (body, fur, legs, motion-blurred wings).

python tools/render_bee.py  ->  frontend/assets/bee-a.webp, bee-b.webp
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 4
BASE = 512
N = BASE * S
rng = np.random.default_rng(7)
L = np.array([-0.45, -0.6, 0.66]); L /= np.linalg.norm(L)
V = np.array([0, 0, 1.0])
H = L + V; H /= np.linalg.norm(H)

yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / S


def over(dst, src):
    a = src[..., 3:4]
    da = dst[..., 3:4]
    oa = a + da * (1 - a)
    dst[..., :3] = (src[..., :3] * a + dst[..., :3] * da * (1 - a)) / np.maximum(oa, 1e-6)
    dst[..., 3:4] = oa


def height(cx, cy, rx, ry, rz, taper=0.0, ang=0.0):
    c, s = np.cos(ang), np.sin(ang)
    x = (xx - cx) * c + (yy - cy) * s
    y = -(xx - cx) * s + (yy - cy) * c
    k = 1 - taper * np.clip(y / ry, 0, 1) ** 1.6
    q = (x / (rx * k)) ** 2 + (y / ry) ** 2
    h = rz * np.sqrt(np.clip(1 - q, 0, 1))
    alpha = np.clip((1 - q) * rx * S * 0.6, 0, 1)
    return h, alpha, y


def shade(h, base, amb=0.38, ks=0.5, p=28):
    gy, gx = np.gradient(h * S)
    n = np.stack([-gx, -gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    d = np.clip(n @ L, 0, 1)[..., None]
    sp = (np.clip(n @ H, 0, 1) ** p)[..., None]
    rim = (1 - n[..., 2:3]) ** 2
    return base * (amb + 0.85 * d) * (1 - 0.35 * rim) + ks * sp


def col(hexs):
    hexs = hexs.lstrip('#')
    return np.array([int(hexs[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def noise(scale, amp):
    n = rng.standard_normal((N // scale + 2, N // scale + 2)).astype(np.float32)
    n = np.asarray(Image.fromarray(n).resize((N, N), Image.BICUBIC))
    return 1 + amp * n[..., None]


def strokes(layer, pts, dirs, lens, cols, width):
    d = ImageDraw.Draw(layer, 'RGBA')
    for (x, y), (dx, dy), l, c in zip(pts, dirs, lens, cols):
        d.line([(x * S, y * S), ((x + dx * l) * S, (y + dy * l) * S)], fill=tuple(int(v) for v in c), width=width)


def body():
    img = np.zeros((N, N, 4), np.float32)

    # legs (under the body)
    lg = Image.new('RGBA', (N, N))
    d = ImageDraw.Draw(lg)
    legs = [
        [(24, 152), (42, 142), (50, 122), (48, 106)],
        [(32, 198), (58, 214), (64, 246), (62, 270)],
        [(28, 222), (48, 256), (46, 314), (40, 352)],
    ]
    for side in (-1, 1):
        for i, leg in enumerate(legs):
            pts = [(256 + side * x, y) for x, y in leg]
            for j in range(len(pts) - 1):
                w = [5.2, 4.2, 3.0][j] if i < 2 else [6, 5.4, 3.2][j]
                d.line([(pts[j][0] * S, pts[j][1] * S), (pts[j + 1][0] * S, pts[j + 1][1] * S)], fill=(38, 25, 12, 255), width=int(w * S))
                d.ellipse([pts[j + 1][0] * S - w * S / 2, pts[j + 1][1] * S - w * S / 2, pts[j + 1][0] * S + w * S / 2, pts[j + 1][1] * S + w * S / 2], fill=(38, 25, 12, 255))
    lga = np.asarray(lg).astype(np.float32) / 255
    over(img, lga)
    # leg hairs
    hl = Image.new('RGBA', (N, N))
    for side in (-1, 1):
        for leg in legs:
            for j in range(len(leg) - 1):
                (x0, y0), (x1, y1) = leg[j], leg[j + 1]
                for t in rng.uniform(0, 1, 26):
                    x, y = 256 + side * (x0 + (x1 - x0) * t), y0 + (y1 - y0) * t
                    a = rng.uniform(0, 2 * np.pi)
                    strokes(hl, [(x, y)], [(np.cos(a), np.sin(a))], [rng.uniform(2, 5)], [(120, 90, 50, 170)], S)
    over(img, np.asarray(hl).astype(np.float32) / 255)
    # pollen baskets on the hind legs
    for side in (-1, 1):
        h, a, _ = height(256 + side * 48, 288, 10, 16, 10, ang=side * 0.08)
        c = shade(h, col('#e8a51a') * noise(6, .06), ks=.35, p=16)
        over(img, np.concatenate([c, a[..., None]], -1))

    # abdomen
    h, a, y = height(256, 300, 47, 92, 40, taper=0.42)
    t = np.clip((y + 92) / 184, 0, 1)
    s = (t * 5.6) % 1
    amber = col('#d79a2c') * (1 - .35 * t[..., None]) + col('#c07a12') * .0
    dark = col('#3a240d')
    band = np.clip((s - .5) / .12, 0, 1) - np.clip((s - .97) / .03, 0, 1)
    band = band[..., None]
    base = amber * (1 - band) + dark * band
    pale = (np.clip(1 - s / .1, 0, 1) * (t > .08))[..., None]
    base = base * (1 - .5 * pale) + col('#e9d6a4') * .5 * pale
    tail = np.clip((t - .82) / .18, 0, 1)[..., None]
    base = base * (1 - .7 * tail) + dark * .7 * tail
    base = base * noise(5, .05)
    c = shade(h, base, ks=.75, p=40)
    over(img, np.concatenate([c, a[..., None]], -1))

    # thorax
    h, a, _ = height(256, 190, 52, 50, 44)
    base = col('#8d6128') * noise(4, .12)
    c = shade(h, base, ks=.12, p=10)
    over(img, np.concatenate([c, a[..., None]], -1))

    # head + eyes
    h, a, _ = height(256, 128, 34, 27, 24)
    c = shade(h, col('#241a10') * noise(4, .08), ks=.25, p=20)
    over(img, np.concatenate([c, a[..., None]], -1))
    for side in (-1, 1):
        h, a, _ = height(256 + side * 23, 124, 10, 19, 11, ang=side * 0.26)
        c = shade(h, col('#18110c'), ks=1.1, p=60, amb=.3)
        over(img, np.concatenate([c, a[..., None]], -1))

    # fur
    fur = Image.new('RGBA', (N, N))
    n = 5200
    r = np.sqrt(rng.uniform(0, 1, n)) * 1.02
    th = rng.uniform(0, 2 * np.pi, n)
    px, py = 256 + np.cos(th) * r * 52, 190 + np.sin(th) * r * 50
    dx, dy = np.cos(th) + rng.normal(0, .5, n), np.sin(th) + .45 + rng.normal(0, .5, n)
    nn = np.hypot(dx, dy); dx, dy = dx / nn, dy / nn
    lit = np.clip(.82 - (np.cos(th) * .45 + np.sin(th) * .6) * r * .38, .45, 1.15)
    tone = rng.uniform(0, 1, n)
    cs = np.stack([(160 + 90 * tone) * lit, (112 + 88 * tone) * lit, (44 + 56 * tone) * lit, rng.uniform(150, 240, n)], -1)
    strokes(fur, zip(px, py), zip(dx, dy), rng.uniform(5, 14, n) * (0.5 + .5 * r), np.clip(cs, 0, 255), S)
    # pale facial hair and abdomen fuzz
    n = 380
    th = rng.uniform(0, 2 * np.pi, n); r = np.sqrt(rng.uniform(0, 1, n))
    px, py = 256 + np.cos(th) * r * 30, 132 + np.sin(th) * r * 24
    strokes(fur, zip(px, py), zip(np.cos(th), np.sin(th) - .3), rng.uniform(3, 8, n), [(200, 178, 130, 80)] * n, S)
    n = 1600
    ty = rng.uniform(0, 1, n); yv = 212 + ty * 175
    k = 1 - .42 * np.clip((yv - 300) / 92, 0, 1) ** 1.6
    half = 47 * k * np.sqrt(np.clip(1 - ((yv - 300) / 92) ** 2, 0, 1))
    side = rng.choice([-1, 1], n); xv = 256 + side * half * rng.uniform(.55, 1.02, n)
    strokes(fur, zip(xv, yv), zip(side * .9, np.full(n, .45)), rng.uniform(2, 6, n), [(200, 165, 105, 120)] * n, S)
    over(img, np.asarray(fur.filter(ImageFilter.GaussianBlur(S * .35))).astype(np.float32) / 255)

    # antennae
    an = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(an)
    for side in (-1, 1):
        p = [(256 + side * 9, 106), (256 + side * 16, 76), (256 + side * 34, 52), (256 + side * 44, 34)]
        for j in range(3):
            d.line([(p[j][0] * S, p[j][1] * S), (p[j + 1][0] * S, p[j + 1][1] * S)], fill=(30, 20, 10, 255), width=int((3.2 - j * .5) * S))
    over(img, np.asarray(an).astype(np.float32) / 255)
    return img


def wing_poly(root, ang, length, hind=False):
    if hind:
        pts = [(0, -2), (30, -6), (70, -6), (95, 0), (88, 12), (62, 24), (25, 20), (0, 8)]
    else:
        pts = [(0, -5), (40, -12), (100, -14), (146, -6), (150, 6), (128, 26), (80, 36), (36, 28), (0, 9)]
    sc = length / (95 if hind else 150)
    c, s = np.cos(ang), np.sin(ang)
    return [(root[0] + (x * c - y * s) * sc, root[1] + (x * s + y * c) * sc) for x, y in pts]


def wings(phase):
    acc = np.zeros((N, N, 4), np.float32)
    samples = 16
    for side in (-1, 1):
        for hind, root, lo, hi, ln in ((False, (38, 168), -0.62, 0.66, 150), (True, (36, 190), -0.2, 0.78, 98)):
            lo2, hi2 = lo + phase * .12, hi + phase * .08
            for i in range(samples):
                a = lo2 + (hi2 - lo2) * i / (samples - 1)
                poly = wing_poly((0, 0), a, ln, hind)
                poly = [(256 + side * (root[0] + x), root[1] + y) for x, y in poly]
                lay = Image.new('RGBA', (N, N))
                d = ImageDraw.Draw(lay)
                tint = (246, 250, 255) if i % 2 else (255, 250, 246)
                d.polygon([(x * S, y * S) for x, y in poly], fill=tint + (int(255 * .05),), outline=(255, 255, 255, int(255 * .09)))
                for v in (2, 4, 6):
                    d.line([(poly[0][0] * S, poly[0][1] * S), (poly[v][0] * S, poly[v][1] * S)], fill=(90, 75, 55, int(255 * .025)), width=S)
                over(acc, np.asarray(lay).astype(np.float32) / 255)
    return Image.fromarray((np.clip(acc, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(S * 1.4))


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = os.path.join(root, 'frontend', 'assets')
    b = body()
    bim = Image.fromarray((np.clip(b, 0, 1) * 255).astype(np.uint8))
    for name, ph in (('bee-a', 0.0), ('bee-b', 1.0)):
        im = bim.copy()
        im.alpha_composite(wings(ph))
        im = im.crop((0, 8 * S, N, N - 104 * S))
        im = im.resize((im.width * 200 // N, im.height * 200 // N), Image.LANCZOS)
        im.save(os.path.join(out, name + '.webp'), quality=92, method=6)
        print(name, im.size)


if __name__ == '__main__':
    main()
