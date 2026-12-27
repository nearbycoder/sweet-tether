"""Pack NASA's Blue Marble (July) and night lights into two small maps, with
procedural cloud in the red channel of the second. Usage: earth.py DAY NIGHT OUT"""
import sys
import numpy as np
from PIL import Image
day, night, out = sys.argv[1:4]
W, H = 2048, 1024
d = Image.open(day).convert('RGB').resize((W, H), Image.LANCZOS)
d.save(f'{out}/earth-day.webp', quality=84, method=6)
a = np.asarray(d, float) / 255
ocean = np.clip((a[..., 2] - a[..., 0] * 1.15 - .03) * 14, 0, 1) * (a.sum(-1) < 1.1)
n = np.asarray(Image.open(night).convert('L').resize((W, H), Image.LANCZOS), float) / 255
n = np.clip((n - .16) / .6, 0, 1) ** .8
rng = np.random.default_rng(5)
lat, lon = np.meshgrid(np.linspace(np.pi / 2, -np.pi / 2, H), np.linspace(-np.pi, np.pi, W), indexing='ij')
p = np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], -1)
def noise3(q, g):
    i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); n = g.shape[0]; r = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1):
                w = np.abs(1 - x - f[..., 0]) * np.abs(1 - y - f[..., 1]) * np.abs(1 - z - f[..., 2])
                r = r + w * g[(i[..., 0] + x) % n, (i[..., 1] + y) % n, (i[..., 2] + z) % n]
    return r
G = [rng.random((32, 32, 32)) for _ in range(8)]
fbm = lambda q, o, k=0: sum(noise3(q * 2 ** j + 11.3 * j, G[(j + k) % 8]) * .5 ** (j + 1) for j in range(o))
warp = np.stack([fbm(p * 2.2 + s, 4, k) for k, s in enumerate((3, 9, 17))], -1) - .5
q = p * np.array([2.3, 4.6, 2.3]) + warp * 3.4 + 7
c = fbm(q, 7)
band = .055 * np.cos(lat * 6) + .05 * np.abs(np.sin(lat)) ** 2
c = np.clip((c + band - .50) * 5.2, 0, 1) ** 1.2
c *= .55 + .75 * fbm(p * 22 + warp * 6, 4, 3)
Image.fromarray((np.clip(np.stack([c, n, ocean], -1), 0, 1) * 255).astype('uint8')).save(f'{out}/earth-air.webp', quality=82, method=6)
