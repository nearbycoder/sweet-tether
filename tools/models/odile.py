"""Odile Quince, in jointed parts. Run: blender -b --python tools/models/odile.py
Faces +z. The browser poses the parts; see docs/play/js/odile.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import kit
clear()
CORAL = (.60, .085, .095); SKIN = (.46, .205, .115)
S = math.sin; C = math.cos
parts = []
def keep(o): parts.append(o); return o
def sm(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t)

# ---- Skirt, bib, belt and shirt: one body, bent by height in the browser.
def skirt(u, v):
    t = u * TAU; h = .80 - v * .585
    base = [(.80, .200), (.74, .238), (.64, .300), (.50, .362), (.36, .410), (.26, .436), (.215, .444)]
    for (h0, r0), (h1, r1) in zip(base, base[1:]):
        if h <= h0 + 1e-6 and h >= h1 - 1e-6:
            r = r0 + (r1 - r0) * (h0 - h) / (h0 - h1); break
    k = sm(0, .8, v)
    pleat = .013 * S(11 * t + .6 * S(3 * t)) * k + .010 * S(5 * t + 1.1) * k
    gather = .006 * S(34 * t) * (1 - sm(.0, .28, v))
    return ((r + pleat + gather) * S(t), h + .008 * S(5 * t + .7) * k, (r * .94 + pleat + gather) * C(t))
sk = grid('skirt', skirt, 96, 30, 'skirt', wrap_u=True)
hem = grid('hem', lambda u, v: (lambda p, a: (p[0] * (1 + .016 * C(a)), p[1] + .009 * S(a) - .002, p[2] * (1 + .016 * C(a))))(skirt(u, 1), v * TAU), 96, 8, 'canvas', wrap_u=True, wrap_v=True)
inner = grid('inner', lambda u, v: (lambda p: (p[0] * (.985 - v * .5), p[1] + .004 + v * .1, p[2] * (.985 - v * .5)))(skirt(u, 1)), 96, 3, 'canvas', wrap_u=True)
for o in (hem, inner): paint(o, lambda p: CORAL)
torso = melt('shirt', [
    ball('a', (0, .90, 0), (.205, .20, .170), 'linen'), ball('b', (0, 1.02, -.005), (.190, .135, .150), 'linen'),
    ball('c', (0, .985, .085), (.170, .10, .100), 'linen'), ball('d', (.13, 1.06, 0), (.085, .07, .085), 'linen'), ball('e', (-.13, 1.06, 0), (.085, .07, .085), 'linen'),
    ball('f', (0, 1.115, 0), (.085, .06, .080), 'linen')], .014, 'linen', smooth=10, ratio=.4)
def bib(u, v):
    a = (u - .5) * 1.75; h = .79 + v * .235
    w = 1 - .10 * sm(.4, 1, v)
    r = .213 - .012 * v + (.030 * S(v * 3.0))
    return (r * 1.02 * S(a * w), h, .905 * r * C(a * w) + .028 * S(v * 2.8))
bibo = grid('bib', bib, 34, 22, 'canvas')
m = bibo.modifiers.new('t', 'SOLIDIFY'); m.thickness = .014; m.offset = 0
b2 = bibo.modifiers.new('b', 'BEVEL'); b2.width = .004; b2.segments = 2; b2.limit_method = 'ANGLE'; apply(bibo)
straps = [tube('strap', [(s * .125, 1.00, .178), (s * .128, 1.075, .125), (s * .118, 1.120, .03), (s * .098, 1.085, -.105), (s * .05, .93, -.170), (s * .02, .82, -.18)], .029, 'canvas', n=14, steps=30, flat=.28, up=(0, 0, 1)) for s in (-1, 1)]
collar = lathe('collar', [(.088, 1.10), (.108, 1.118), (.104, 1.150), (.094, 1.158), (.088, 1.14)], 'linen', 40, smooth_profile=1, wobble=lambda r, h, t: r * (1 - .10 * max(0, C(t)) * (h > 1.13)))
belt = lathe('belt', [(.205, .765), (.226, .768), (.231, .795), (.226, .822), (.205, .826)], 'canvas', 72, smooth_profile=1, wobble=lambda r, h, t: r * (1 - .055 * abs(C(t))))
for o in [bibo, belt] + straps: paint(o, lambda p: CORAL)
buckle = [tube('buckle', [(-.058, .752, .212), (.058, .752, .212), (.058, .838, .212), (-.058, .838, .212), (-.058, .752, .212)], .0105, 'brass', n=10, steps=72),
          tube('tongue', [(-.055, .795, .216), (.0, .797, .224), (.05, .795, .220)], .007, 'brass', n=8, steps=10)]
def ringpath(o):  # straighten the buckle's rounded sides a little
    for v in o.data.vertices:
        v.co.x = max(-.070, min(.070, v.co.x)); v.co.z = max(.742, min(.848, v.co.z))
ringpath(buckle[0])
buttons = [ball('btn', (s * .124, .998, .188), (.021, .021, .010), 'brass', 20, 10) for s in (-1, 1)]
keep(join('body', [sk, hem, inner, torso, bibo, *straps, collar, belt, *buckle, *buttons]))

# ---- Head.
head = melt('head', [
    ball('skull', (0, 1.325, -.008), (.150, .165, .150), 'skin', 48, 32), ball('jaw', (0, 1.245, .018), (.138, .098, .126), 'skin', 40, 24),
    ball('chin', (0, 1.190, .070), (.060, .040, .050), 'skin'), ball('chin2', (0, 1.172, .025), (.092, .040, .085), 'skin'),
    ball('cl', (.082, 1.262, .092), (.060, .054, .050), 'skin'), ball('cr', (-.082, 1.262, .092), (.060, .054, .050), 'skin'),
    ball('neck', (0, 1.14, -.005), (.078, .085, .074), 'skin'),
    ball('el', (.150, 1.290, -.015), (.018, .038, .028), 'skin'), ball('er', (-.150, 1.290, -.015), (.018, .038, .028), 'skin'),
    ball('bridge', (0, 1.330, .130), (.026, .045, .026), 'skin')], .0085, 'skin', smooth=9, ratio=.3)
nose = ball('nose', (0, 1.288, .168), (.047, .040, .042), 'skin', 32, 20)
nw = [ball('nw', (s * .032, 1.280, .148), (.023, .021, .026), 'skin', 20, 12) for s in (-1, 1)]
nose = melt('nose', [nose, *nw], .007, 'skin', smooth=5)
def flush(p):
    x, y, z = p
    cheek = math.exp(-((abs(x) - .085) ** 2 + (y - 1.268) ** 2) / .0022) * (z > .03)
    tip = math.exp(-(x * x + (y - 1.286) ** 2 + (z - .20) ** 2) / .0022)
    ear = sm(.140, .165, abs(x)) * .5
    k = min(1, cheek * .6 + tip * .8 + ear)
    base = SKIN; warm = (.60, .165, .115)
    return tuple(a + (b - a) * k for a, b in zip(base, warm))
for o in (head, nose): paint(o, flush)
rings = [ball('ear', (s * .158, 1.232, -.010), .0175, 'brass', 20, 14) for s in (-1, 1)]
keep(join('head', [head, nose, *rings], (0, 1.17, 0)))
for s, n in ((1, 'L'), (-1, 'R')):
    # A bright dark eye under a heavy lash, and a brow with a mind of its own.
    keep(join('eye' + n, [ball('e', (s * .057, 1.330, .1385), (.0150, .0180, .0115), 'eye', 24, 16)], (s * .057, 1.330, .1385)))
    lid = tube('lid', [(s * .034, 1.333, .1505), (s * .046, 1.350, .1555), (s * .060, 1.354, .1525), (s * .074, 1.345, .1425), (s * .083, 1.349, .131)], lambda t: .0042 * (1 - .55 * t), 'brow', n=8, steps=20)
    keep(join('lash' + n, [lid], (s * .057, 1.330, .1385)))
    brow = tube('brow', [(s * .022, 1.379, .1570), (s * .042, 1.390, .1560), (s * .066, 1.391, .1450), (s * .092, 1.374, .1210)], lambda t: .0165 * (S(min(1, t * 1.15 + .12) * math.pi) ** .5) * (1 - .30 * t), 'brow', n=12, steps=24, flat=.62, up=(0, 0, 1))
    keep(join('brow' + n, [brow], (s * .055, 1.382, .148)))

# ---- Hair: fat locks that climb from the hairline and wind into one peak.
def shell(h):
    P = [(-.03, .172), (.03, .206), (.10, .228), (.17, .216), (.25, .168), (.32, .120), (.39, .080), (.45, .046), (.52, .016)]
    for (a, r0), (b, r1) in zip(P, P[1:]):
        if h <= b: return r0 + (r1 - r0) * sm(0, 1, (h - a) / (b - a))
    return .006
locks = []
def hairline(a):
    a = (a + math.pi) % TAU - math.pi
    return -.075 + .238 * math.exp(-(a / .92) ** 2)
def lock(i, n, a0, start, end, turns, size, material, lift=0, push=1):
    pts = []
    for k in range(15):
        t = k / 14
        h = start + (end - start) * (t ** .92)
        a = a0 + turns * TAU * (t ** 1.15)
        r = (shell(h) - size * .55 * (1 - t * .6)) * push + lift
        # The peak leans back and flicks over at the tip.
        bend = sm(.30, .58, h); tip = sm(.50, .58, h)
        x = r * S(a) + .012 * bend + .030 * tip
        z = r * C(a) * .97 - .020 - .035 * bend + .05 * tip
        pts.append((x, 1.335 + h, z))
    rad = lambda t: size * (.62 + .38 * S(min(1, t * 1.6 + .15) * math.pi * .5)) * (1 - .86 * sm(.45, 1, t))
    o = tube('lock', pts, rad, material, n=12, steps=40, flat=.72, up=(S(a0), 0, C(a0)), ridges=0)
    return o
for i in range(9):
    a = i / 9 * TAU + .22
    front = max(0, C(a))
    locks.append(lock(i, 9, a, hairline(a) + .025, .50 - .012 * (i % 3), .74 + .05 * S(i * 2.1), .078 + .008 * S(i * 1.7), 'streak' if i == 7 else 'hair'))
for i in range(7):
    a = i / 7 * TAU + .55
    front = max(0, C(a))
    locks.append(lock(i, 7, a, hairline(a) - .012, .30, .42, .058, 'hair', push=.93))
fringe = [tube('fr', [(-.075, 1.455, .142), (-.010, 1.478, .168), (.065, 1.462, .164), (.128, 1.410, .122), (.166, 1.345, .058), (.172, 1.300, .010)], lambda t: .036 * S((.12 + .80 * t) * math.pi) ** .6, 'hair', n=14, steps=34, flat=.8, up=(0, 0, 1)),
    tube('fr2', [(.02, 1.500, .160), (.085, 1.500, .168), (.150, 1.455, .128), (.188, 1.390, .060), (.192, 1.330, -.01)], lambda t: .034 * S((.12 + .80 * t) * math.pi) ** .6, 'hair', n=14, steps=30, flat=.8, up=(0, 0, 1))]
wisps = [tube('w', [(s * .158, 1.335, .035), (s * .170, 1.280, .045), (s * .160, 1.225, .052), (s * .172, 1.196, .062)], lambda t: .013 * (1 - .85 * t), 'hair', n=8, steps=20) for s in (-1, 1)]
core = lathe('core', [(.140, 1.40), (.172, 1.44), (.190, 1.45), (.165, 1.53), (.115, 1.62), (.07, 1.70), (.03, 1.78), (.002, 1.81)], 'hair', 40, center=(0, 0, -.02), smooth_profile=1)
back = ball('back', (0, 1.335, -.070), (.165, .125, .118), 'hair', 36, 24)
curl = tube('curl', [(.02, 1.76, -.05), (.035, 1.83, -.055), (.028, 1.885, -.035), (-.012, 1.915, -.005), (-.050, 1.900, .012), (-.055, 1.870, .014)], lambda t: .040 * (1 - t) ** .8 + .003, 'hair', n=14, steps=36)
hair = join('hair', [curl, *locks, *fringe, *wisps, core, back], (0, 1.40, -.01))
keep(hair)
pin = tube('pin', [(.09, 1.52, .02), (.16, 1.60, .03), (.226, 1.675, .035), (.240, 1.722, .036), (.268, 1.742, .037), (.300, 1.728, .037), (.303, 1.690, .036), (.283, 1.674, .036)], .0085, 'brass', n=12, steps=54)
keep(join('pin', [pin, ball('knob', (.283, 1.674, .036), .0115, 'brass', 14, 10)], (0, 1.40, -.01)))

# ---- Arms. Each part hangs down -y from its joint.
def arm(side):
    n = 'L' if side > 0 else 'R'
    def puff(u, v):
        t = u * TAU; h = .055 - v * .265
        r = .052 + .078 * S(min(1, v * 1.06 + .06) * math.pi) ** .62
        fold = .0075 * S(9 * t + 2.0 * v) * S(v * math.pi) + .004 * S(17 * t)
        return ((r + fold) * S(t), h, (r + fold) * C(t))
    p = grid('puff', puff, 66, 26, 'linen', wrap_u=True, caps=True)
    roll = grid('roll', lambda u, v: (lambda a, t: ((.074 + .021 * C(a) + .003 * S(6 * t)) * S(t), -.205 + .026 * S(a) + .004 * S(3 * t), (.074 + .021 * C(a) + .003 * S(6 * t)) * C(t)))(v * TAU, u * TAU), 48, 14, 'linen', wrap_u=True, wrap_v=True)
    roll2 = grid('roll2', lambda u, v: (lambda a, t: ((.069 + .014 * C(a)) * S(t), -.238 + .018 * S(a) + .003 * S(4 * t + 1), (.069 + .014 * C(a)) * C(t)))(v * TAU, u * TAU), 48, 12, 'linen', wrap_u=True, wrap_v=True)
    keep(join('sleeve' + n, [p, roll, roll2]))
    fore = lathe('fore', [(.001, .03), (.050, .02), (.058, -.03), (.056, -.09), (.047, -.16), (.042, -.23), (.001, -.25)], 'skin', 28, smooth_profile=2)
    paint(fore, lambda p: SKIN)
    keep(join('fore' + n, [fore]))
    # Mitten: a palm, a round tip and a thumb, quilted.
    mit = melt('mit', [ball('p', (0, -.085, 0), (.062, .085, .043), 'quilt', 36, 24), ball('q', (0, -.150, .006), (.060, .060, .041), 'quilt', 36, 24),
        ball('t', (side * -.058, -.082, .012), (.027, .050, .027), 'quilt'), ball('t2', (side * -.070, -.115, .016), (.023, .032, .023), 'quilt')], .0062, 'quilt', smooth=6)
    def quilt(p, k):
        a, b = (p[0] + p[1]) * 42, (p[0] - p[1]) * 42
        g = max(math.exp(-(S(a) / .16) ** 2), math.exp(-(S(b) / .16) ** 2))
        return -.0042 * g * sm(-.03, -.06, p[1])
    displace(mit, quilt)
    d = mit.modifiers.new('d', 'DECIMATE'); d.ratio = .35; apply(mit)
    cuff = grid('cuff', lambda u, v: (lambda a, t: ((.054 + .013 * C(a)) * S(t), -.002 + .034 * S(a), (.049 + .013 * C(a)) * C(t)))(v * TAU, u * TAU), 40, 14, 'quilt', wrap_u=True, wrap_v=True)
    for o in (mit, cuff): paint(o, lambda p: CORAL)
    keep(join('mitt' + n, [mit, cuff]))
    boot = melt('boot', [ball('toe', (0, .075, .085), (.076, .066, .098), 'leather', 36, 24), ball('heel', (0, .075, -.02), (.066, .062, .074), 'leather'),
        ball('shaft', (0, .165, -.022), (.070, .10, .070), 'leather'), ball('sh2', (0, .24, -.022), (.066, .06, .066), 'leather')], .0105, 'leather', smooth=5, ratio=.45)
    band = grid('band', lambda u, v: (lambda a, t: ((.071 + .008 * C(a)) * S(t), .262 + .014 * S(a), -.022 + (.071 + .008 * C(a)) * C(t)))(v * TAU, u * TAU), 32, 8, 'leather', wrap_u=True, wrap_v=True)
    strap = tube('st', [(-.078, .075, .03), (-.060, .118, .045), (0, .142, .055), (.060, .118, .045), (.078, .075, .03)], .016, 'leather', n=10, steps=24, flat=.45, up=(0, 0, 1))
    def sole(u, v):
        t = u * TAU; k = (.082 + .018 * max(0, C(t)) ** 2)
        prof = [(.0, .004), (.96, .0), (1.02, .006), (1.02, .032), (.97, .038), (.0, .04)]
        r, h = prof[round(v * 5)]
        tread = 1 - .05 * (S(14 * t) > .4) * (h < .02)
        return (k * r * tread * S(t), h, .034 + (.128) * r * tread * C(t))
    so = grid('sole', sole, 84, 5, 'rubber', wrap_u=True); sharp(so, 35)
    keep(join('boot' + n, [boot, band, strap, so]))
arm(1); arm(-1)

# ---- The bow at her back, and its two tails.
def loop(s):
    def f(u, v):
        a = u * TAU; t = v
        w = .024 + .078 * S(t * math.pi * .5) ** .8 * (1 - .25 * sm(.85, 1, t))
        x = s * (.012 + .165 * t); r = .012 + .036 * S(min(1, t * 1.1) * math.pi) ** .7 * (t < .985)
        return (x, .02 * S(t * 3) + w * S(a), -.02 - .030 * t + r * C(a) + .010 * S(3 * a))
    return grid('loop', f, 40, 24, 'canvas', wrap_u=True, caps=True)
bow = [loop(1), loop(-1), ball('kn', (0, 0, -.018), (.034, .040, .030), 'canvas', 24, 16)]
for o in bow: paint(o, lambda p: CORAL)
keep(join('bow', bow))
for s, n in ((1, 'L'), (-1, 'R')):
    def tail(u, v, s=s):
        w = .022 + .042 * v
        cut = .030 * abs(u - .5) * 2 * (v > .97)
        return (s * (.012 + .055 * v) + (u - .5) * 2 * w, -.30 * v - .01 - cut, -.022 - .040 * S(v * 2.4) + .010 * S(u * 7 + v * 5) * v)
    t = grid('tail', tail, 10, 24, 'canvas')
    m = t.modifiers.new('t', 'SOLIDIFY'); m.thickness = .008; apply(t)
    paint(t, lambda p: CORAL)
    keep(join('tail' + n, [t]))

# Occlusion is baked with the body assembled, then the parts go home.
home = {o.name: o.location.copy() for o in parts}
at = {'sleeve': (.17, 1.10, 0), 'fore': (.75, 1, 0), 'mitt': (1.2, 1, 0), 'boot': (.11, 0, 0), 'bow': (0, .80, -.215), 'tail': (0, .80, -.215)}
for o in parts:
    for k, p in at.items():
        if o.name.startswith(k):
            o.location = B((p[0] * (-1 if o.name.endswith('R') else 1), p[1], p[2]))
            if k == 'sleeve': o.rotation_euler = (0, -.7 if o.name.endswith('L') else .7, 0)
bpy.context.view_layer.update()
bake_ao(parts, 64, .22)
for o in parts: o.location = home[o.name]; o.rotation_euler = (0, 0, 0)
finish(parts)
out = os.path.join(os.path.dirname(__file__), '../../docs/play/models/odile.glb')
export(os.path.abspath(out))
for o in parts: print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
print('parts', len(parts), 'triangles', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in parts), 'bytes', os.path.getsize(out))
