"""Bea Quince, in jointed parts. Run: blender -b --python tools/models/bea.py
Tall where her sister is wide. Posed by the same code, docs/play/js/odile.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from kit import *
clear()
MINT = (.19, .46, .30); CREAM = (.86, .72, .52); CORAL = (.66, .13, .095); SKIN = (.465, .215, .125)
S = math.sin; C = math.cos
parts = []
def keep(o): parts.append(o); return o
def sm(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t)
def stripes(n, off=0):
    def f(p):
        k = S(n * math.atan2(p[0], p[2]) + off); return MINT if k > 0 else CREAM
    return f

# ---- One long waistcoat dress.
PROF = [(1.262, .098), (1.235, .150), (1.17, .176), (1.09, .172), (1.02, .143), (.975, .130), (.94, .136), (.86, .176), (.74, .208), (.60, .232), (.46, .256), (.36, .276), (.345, .278)]
def dress(u, v):
    t = u * TAU; h = PROF[0][0] + (PROF[-1][0] - PROF[0][0]) * v
    for (h0, r0), (h1, r1) in zip(PROF, PROF[1:]):
        if h <= h0 + 1e-6 and h >= h1 - 1e-6: r = r0 + (r1 - r0) * sm(0, 1, (h0 - h) / (h0 - h1)); break
    k = sm(.45, 1, v); sway = .012 * S(4 * t + .8) * k
    return ((r + sway) * S(t), h, (r * (.80 + .10 * k) + sway) * C(t))
dr = grid('dress', dress, 252, 44, 'canvas', wrap_u=True); paint(dr, stripes(10, math.pi / 2))
hem = grid('hem', lambda u, v: (lambda p, a: (p[0] * (1 + .020 * C(a)), p[1] + .009 * S(a), p[2] * (1 + .020 * C(a))))(dress(u, 1), v * TAU), 160, 8, 'canvas', wrap_u=True, wrap_v=True); paint(hem, stripes(10, math.pi / 2))
under = grid('under', lambda u, v: (lambda p: (p[0] * (.98 - v * .6), p[1] + .004 + v * .12, p[2] * (.98 - v * .6)))(dress(u, 1)), 96, 3, 'canvas', wrap_u=True); paint(under, lambda p: tuple(c * .5 for c in MINT))
shirt = melt('shirt', [ball('a', (0, 1.225, 0), (.140, .055, .105), 'linen'), ball('b', (.120, 1.245, 0), (.062, .050, .062), 'linen'), ball('c', (-.120, 1.245, 0), (.062, .050, .062), 'linen'), ball('d', (0, 1.275, 0), (.070, .045, .066), 'linen')], .011, 'linen', smooth=8, ratio=.45)
collar = lathe('collar', [(.066, 1.27), (.088, 1.285), (.092, 1.310), (.080, 1.325), (.068, 1.315)], 'linen', 40, smooth_profile=1)
belt = lathe('belt', [(.132, .955), (.150, .958), (.154, .978), (.150, .998), (.132, 1.001)], 'canvas', 72, smooth_profile=1, wobble=lambda r, h, t: r * (1 - .12 * abs(C(t)))); paint(belt, lambda p: tuple(c * .55 for c in MINT))
buckle = tube('buckle', [(-.036, .950, .140), (.036, .950, .140), (.036, 1.006, .140), (-.036, 1.006, .140), (-.036, .950, .140)], .0085, 'brass', n=10, steps=60)
buttons = [ball('btn', (0, h, dress(0, (PROF[0][0] - h) / (PROF[0][0] - PROF[-1][0]))[2] + .004), (.0145, .0145, .008), 'brass', 18, 10) for h in (1.15, 1.07, .88, .78, .68, .58, .48)]
lapel = [tube('lap', [(s * .070, 1.275, .070), (s * .088, 1.20, .118), (s * .058, 1.12, .140), (s * .006, 1.055, .134)], lambda t: .030 * S((.15 + .8 * t) * math.pi) ** .5, 'canvas', n=12, steps=26, flat=.24, up=(0, 0, 1)) for s in (-1, 1)]
for o in lapel: paint(o, lambda p: MINT)
pockets = []
for s in (-1, 1):
    z = .176; pk = box('pk', (s * .115, .80, z - .035), (.085, .115, .030), 'canvas', .010, 3, Matrix.Rotation(-s * .55, 3, 'Z')); fl = box('fl', (s * .117, .862, z - .028), (.094, .030, .034), 'canvas', .010, 3, Matrix.Rotation(-s * .55, 3, 'Z'))
    paint(pk, lambda p: CREAM); paint(fl, lambda p: MINT); pockets += [pk, fl]
# A coral neckerchief, and a hook brooch.
ker = [tube('k', [(.0, 1.335, -.078), (.075, 1.325, -.03), (.082, 1.305, .035), (.030, 1.280, .098), (0, 1.268, .112)], lambda t: .026, 'canvas', n=12, steps=24, flat=.6), tube('k', [(.0, 1.335, -.078), (-.075, 1.325, -.03), (-.082, 1.305, .035), (-.030, 1.280, .098), (0, 1.268, .112)], lambda t: .026, 'canvas', n=12, steps=24, flat=.6), ball('kn', (0, 1.268, .118), (.024, .022, .020), 'canvas', 18, 12)] + \
    [tube('kt', [(0, 1.262, .122), (s * .032, 1.215, .140), (s * .050, 1.150, .146), (s * .056, 1.108, .140)], lambda t: .010 + .026 * S(min(1, t * 1.05) * math.pi) ** .8, 'canvas', n=12, steps=24, flat=.3, up=(0, 0, 1)) for s in (-1, 1)]
for o in ker: paint(o, lambda p: CORAL)
brooch = tube('br', [(.098, 1.205, .128), (.103, 1.175, .134), (.098, 1.140, .137), (.080, 1.130, .141), (.068, 1.146, .144), (.074, 1.160, .144)], .0062, 'brass', n=10, steps=30)
keep(join('body', [dr, hem, under, shirt, collar, belt, buckle, *buttons, *lapel, *pockets, *ker, brooch]))

# ---- Head: long, with a generous nose.
Y = 1.585
head = melt('head', [ball('skull', (0, Y + .030, -.010), (.112, .130, .118), 'skin', 48, 32), ball('jaw', (0, Y - .060, .022), (.090, .095, .092), 'skin', 40, 24), ball('chin', (0, Y - .128, .052), (.042, .034, .040), 'skin'),
    ball('cl', (.056, Y - .035, .076), (.044, .042, .036), 'skin'), ball('cr', (-.056, Y - .035, .076), (.044, .042, .036), 'skin'), ball('neck', (0, Y - .20, -.012), (.050, .13, .048), 'skin'), ball('neck2', (0, Y - .29, -.008), (.058, .05, .054), 'skin'),
    ball('el', (.112, Y - .010, -.010), (.014, .032, .022), 'skin'), ball('er', (-.112, Y - .010, -.010), (.014, .032, .022), 'skin'), ball('bridge', (0, Y + .025, .100), (.022, .050, .024), 'skin')], .0078, 'skin', smooth=9, ratio=.32)
nose = melt('nose', [ball('n', (0, Y - .012, .142), (.038, .034, .046), 'skin', 32, 20), ball('n1', (.024, Y - .020, .124), (.020, .019, .024), 'skin', 20, 12), ball('n2', (-.024, Y - .020, .124), (.020, .019, .024), 'skin', 20, 12), ball('n3', (0, Y + .020, .118), (.020, .034, .024), 'skin', 20, 12)], .0065, 'skin', smooth=5)
random.seed(4); FRECK = [(s * random.uniform(.028, .085), Y - random.uniform(-.004, .046)) for _ in range(13) for s in (-1, 1)]
def flush(p):
    x, y, z = p
    k = .55 * math.exp(-((abs(x) - .062) ** 2 + (y - Y + .034) ** 2) / .0016) * (z > .03) + .9 * math.exp(-(x * x + (y - Y + .014) ** 2 + (z - .185) ** 2) / .0022) + .4 * sm(.10, .125, abs(x))
    f = max((math.exp(-((x - a) ** 2 + (y - b) ** 2) / .0000085) for a, b in FRECK), default=0) * (z > .05) * .45
    return tuple((a + (b - a) * min(1, k)) * (1 - f) for a, b in zip(SKIN, (.62, .170, .115)))
for o in (head, nose): paint(o, flush)
rings = [ball('ear', (s * .118, Y - .066, -.004), .0165, 'brass', 20, 14) for s in (-1, 1)]
keep(join('head', [head, nose, *rings], (0, 1.41, 0)))
for s, n in ((1, 'L'), (-1, 'R')):
    keep(join('eye' + n, [ball('e', (s * .043, Y + .024, .1065), (.0122, .0150, .0100), 'eye', 24, 16)], (s * .043, Y + .024, .1065)))
    lid = tube('lid', [(s * .026, Y + .027, .1165), (s * .036, Y + .041, .1195), (s * .047, Y + .044, .1165), (s * .058, Y + .037, .1085), (s * .066, Y + .041, .099)], lambda t: .0036 * (1 - .55 * t), 'brow', n=8, steps=20)
    keep(join('lash' + n, [lid], (s * .043, Y + .024, .1065)))
    brow = tube('brow', [(s * .018, Y + .080, .1200), (s * .036, Y + .089, .1170), (s * .055, Y + .083, .1085), (s * .076, Y + .062, .0900)], lambda t: .0125 * (S(min(1, t * 1.15 + .12) * math.pi) ** .5) * (1 - .30 * t), 'brow', n=12, steps=24, flat=.62, up=(0, 0, 1))
    keep(join('brow' + n, [brow], (s * .044, Y + .078, .115)))

# ---- A brown cloud of hair behind a striped scarf, and one silver wave.
HAIR = 'dark'
curls = []
random.seed(11)
for i in range(46):
    a = i * 2.39996; k = (i + .5) / 46; py = 1 - 2 * k; rr = math.sqrt(1 - py * py)
    cx, cy, cz = .205 * rr * S(a), .175 * py, .150 * rr * C(a)
    cx, cy, cz = cx, Y + .070 + cy, -.105 + cz
    if cz > .015 and cy < Y + .14: continue
    q = []; r0 = .058 + random.uniform(-.010, .014); tilt = random.uniform(-.7, .7); hand = 1 if cx > 0 else -1
    for j in range(13):
        t = j / 12; w = hand * (t * 5.4 + a); r = r0 * (1 - .62 * t)
        q.append((cx + r * C(w), cy + r * S(w) * C(tilt), cz + r * S(w) * S(tilt) + .012 * t))
    curls.append(tube('c', q, lambda t: .038 * (1 - .45 * t) * min(1, .45 + t * 3), HAIR, n=10, steps=22))
curls.append(ball('mass', (0, Y + .065, -.105), (.185, .160, .135), HAIR, 40, 26)); curls.append(ball('cap', (0, Y + .055, -.030), (.124, .116, .108), HAIR, 36, 24))
fringe = [tube('f', [(s * .010, Y + .142, .080), (s * .050, Y + .140, .098), (s * .092, Y + .098, .080), (s * .116, Y + .040, .044), (s * .122, Y - .010, .018), (s * .112, Y - .050, .020)], lambda t: .026 * S((.12 + .80 * t) * math.pi) ** .6, HAIR, n=12, steps=32, flat=.8, up=(0, 0, 1)) for s in (1, -1)]
silver = tube('sv', [(.020, Y + .165, .070), (-.030, Y + .172, .112), (-.082, Y + .130, .112), (-.092, Y + .080, .098), (-.120, Y + .040, .076), (-.150, Y + .052, .060)], lambda t: .031 * S((.10 + .80 * t) * math.pi) ** .6, 'streak2', n=14, steps=40, flat=.75, up=(0, 0, 1))
keep(join('hair', [*curls, *fringe, silver], (0, Y + .05, -.02)))
band = grid('band', lambda u, v: (lambda a, w: ((.130 + .010 * S(v * math.pi)) * S(a), Y + .052 + .122 * C(a) + .004 * S(9 * a), -.012 + (w - .5) * .088 - .055 * abs(C(a)) * .2))(-2.05 + 4.10 * u, v), 120, 12, 'canvas')
m = band.modifiers.new('t', 'SOLIDIFY'); m.thickness = .010; apply(band)
def scarf(p): return MINT if S(62 * (p[2] + .25 * p[0])) > 0 else CREAM
knot = ball('kt', (.030, Y + .192, .012), (.026, .022, .026), 'canvas', 20, 14)
ears = [tube('er', [(.030, Y + .190, .012), (.030 + s * .036, Y + .240, .014), (.030 + s * .075, Y + .292, .010), (.030 + s * .100, Y + .330, .000)], lambda t: .006 + .031 * S(min(1, t * 1.02) * math.pi) ** .75, 'canvas', n=16, steps=34, flat=.34, up=(0, 0, 1)) for s in (-1, 1)]
for o in (band, knot, *ears): paint(o, scarf)
keep(join('scarf', [band, knot, *ears], (0, Y + .05, -.02)))

# ---- Arms and boots.
for side, n in ((1, 'L'), (-1, 'R')):
    def sleeve(u, v):
        t = u * TAU; h = .035 - v * .225; r = .046 + .016 * S(min(1, v * 1.1) * math.pi) ** .7 + .0045 * S(5 * t + 3 * v) * S(v * math.pi)
        return (r * S(t), h, r * C(t))
    sl = grid('sl', sleeve, 48, 20, 'linen', wrap_u=True, caps=True)
    rolls = [grid('rl', lambda u, v, q=q: (lambda a, t: ((.052 + .015 * C(a) + .002 * S(5 * t + q)) * S(t), -.180 - q * .026 + .018 * S(a), (.052 + .015 * C(a) + .002 * S(5 * t + q)) * C(t)))(v * TAU, u * TAU), 44, 12, 'linen', wrap_u=True, wrap_v=True) for q in (0, 1)]
    keep(join('sleeve' + n, [sl, *rolls]))
    fore = lathe('fore', [(.001, .03), (.034, .02), (.038, -.03), (.037, -.10), (.032, -.18), (.030, -.255), (.001, -.27)], 'skin', 28, smooth_profile=2); paint(fore, lambda p: SKIN); keep(join('fore' + n, [fore]))
    mit = melt('mit', [ball('p', (0, -.085, 0), (.056, .088, .040), 'quilt', 36, 24), ball('q', (0, -.155, .006), (.054, .060, .038), 'quilt', 36, 24), ball('t', (side * -.053, -.082, .012), (.025, .048, .025), 'quilt'), ball('t2', (side * -.064, -.115, .016), (.021, .031, .021), 'quilt')], .0062, 'quilt', smooth=6)
    def quilt(p, k):
        a, b = (p[0] + p[1]) * 42, (p[0] - p[1]) * 42; g = max(math.exp(-(S(a) / .16) ** 2), math.exp(-(S(b) / .16) ** 2)); return -.0042 * g * sm(-.03, -.06, p[1])
    displace(mit, quilt); d = mit.modifiers.new('d', 'DECIMATE'); d.ratio = .35; apply(mit)
    cuff = grid('cuff', lambda u, v: (lambda a, t: ((.046 + .012 * C(a)) * S(t), -.002 + .036 * S(a), (.042 + .012 * C(a)) * C(t)))(v * TAU, u * TAU), 40, 14, 'quilt', wrap_u=True, wrap_v=True)
    for o in (mit, cuff): paint(o, lambda p: MINT)
    keep(join('mitt' + n, [mit, cuff]))
    boot = melt('boot', [ball('toe', (0, .070, .085), (.066, .058, .092), 'rubber', 36, 24), ball('heel', (0, .070, -.015), (.058, .058, .066), 'rubber'), ball('s1', (0, .17, -.018), (.060, .10, .062), 'rubber'), ball('s2', (0, .28, -.018), (.062, .085, .064), 'rubber')], .0100, 'rubber', smooth=5, ratio=.45)
    rim = grid('rim', lambda u, v: (lambda a, t: ((.062 + .008 * C(a)) * S(t), .345 + .012 * S(a), -.018 + (.064 + .008 * C(a)) * C(t)))(v * TAU, u * TAU), 32, 8, 'rubber', wrap_u=True, wrap_v=True)
    leg = lathe('leg', [(.001, .44), (.036, .43), (.036, .34), (.001, .33)], 'skin', 20, (0, 0, -.018)); paint(leg, lambda p: SKIN)
    def sole(u, v):
        t = u * TAU; k = .072 + .014 * max(0, C(t)) ** 2; r, h = [(.0, .004), (.96, .0), (1.02, .006), (1.02, .030), (.97, .036), (.0, .038)][round(v * 5)]; tread = 1 - .05 * (S(14 * t) > .4) * (h < .02)
        return (k * r * tread * S(t), h, .034 + .118 * r * tread * C(t))
    so = grid('sole', sole, 84, 5, 'rubber', wrap_u=True); sharp(so, 35)
    for o in (boot, rim): paint(o, lambda p: (.60, .40, .20))
    paint(so, lambda p: (.42, .27, .13))
    keep(join('boot' + n, [boot, rim, leg, so]))

home = {o.name: o.location.copy() for o in parts}
at = {'sleeve': (.145, 1.255, 0), 'fore': (.75, 1, 0), 'mitt': (1.2, 1, 0), 'boot': (.075, 0, 0)}
for o in parts:
    for k, p in at.items():
        if o.name.startswith(k): o.location = B((p[0] * (-1 if o.name.endswith('R') else 1), p[1], p[2]))
bpy.context.view_layer.update()
bake_ao(parts, 56, .20)
for o in parts: o.location = home[o.name]; o.rotation_euler = (0, 0, 0)
finish(parts)
out = os.path.join(os.path.dirname(__file__), '../../docs/play/models/bea.glb')
export(os.path.abspath(out)); print('parts', len(parts), 'bytes', os.path.getsize(out))
