"""The boardwalk stand, the rail, the lights and what Bea has been hiding.
Run: blender -b --python tools/models/pier.py"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from kit import *
clear()
MINT = (.19, .50, .33); CREAM = (.90, .78, .58); CORAL = (.70, .10, .085); PLANK = (.40, .25, .15)
S = math.sin; C = math.cos
out = []
def keep(o): out.append(o); return o
def painted(o, c): paint(o, lambda p: c); return o
random.seed(5)
# ---- Boards run toward the sea.
deck = []
for i in range(40):
    x = -6.6 + i * .335; k = random.uniform(.72, 1.1)
    deck.append(painted(box('b', (x, -.045 + random.uniform(-.006, .006), 2.1), (.318, .09, 13.4), 'wood', .012, 2), tuple(c * k for c in PLANK)))
for z in (-4.4, -1.4, 1.6, 4.6, 7.6): deck.append(painted(box('beam', (0, -.17, z), (13.4, .18, .20), 'wood', .02), (.20, .13, .09)))
for x in (-5, -1.7, 1.7, 5):
    for z in (-4.3, 3.4): deck.append(painted(tube('pile', [(x, -.1, z), (x + .04, -5, z)], .14, 'wood', n=12, steps=6), (.16, .11, .08)))
keep(join('deck', deck))
# ---- Rail, white iron with brass caps.
rail = []
for i in range(12):
    x = -5.5 + i * 1.0
    rail.append(painted(tube('p', [(x, 0, -4.35), (x, 1.0, -4.35)], .032, 'enamel', n=10, steps=3), CREAM)); rail.append(ball('cap', (x, 1.05, -4.35), .055, 'brass', 16, 10))
    if i < 11:
        for s in (0, 1):
            rail.append(painted(tube('c', [(x + s * 1.0, .16 + .0, -4.35), (x + .5, .52, -4.35), (x + (1 - s) * 1.0, .88, -4.35)], .012, 'enamel', n=6, steps=14), CREAM))
for y in (.14, .92): rail.append(painted(tube('r', [(-5.6, y, -4.35), (5.6, y, -4.35)], .024, 'enamel', n=8, steps=3), CREAM))
keep(join('seaRail', rail))
# ---- The stand.
X, Z = .85, -2.75
st = []
for i in range(14): st.append(painted(box('pl', (X - 1.30 + i * .20, .50, Z + .62), (.19, .94, .05), 'wood', .008), CREAM if i % 2 else MINT))
for s in (-1, 1): st.append(painted(box('sd', (X + s * 1.38, .50, Z), (.06, .94, 1.24), 'wood', .01), MINT))
st.append(painted(box('ct', (X, 1.0, Z + .52), (3.0, .07, .52), 'wood', .02, 3), (.55, .34, .20)))
for s in (-1, 1):
    for z in (.62, -.60): st.append(painted(tube('ps', [(X + s * 1.40, .95, Z + z), (X + s * 1.40, 2.42, Z + z)], .038, 'enamel', n=12, steps=3), CREAM)); st.append(ball('kb', (X + s * 1.40, 2.50 if z < 0 else 2.44, Z + z), .05, 'brass', 14, 10))
st.append(painted(box('bk', (X, 1.25, Z - .66), (2.86, 2.4, .05), 'wood', .01), (.30, .42, .33)))
for y in (1.30, 1.75):
    st.append(painted(box('sh', (X, y, Z - .50), (2.7, .035, .26), 'wood', .008), (.55, .34, .20)))
    for i in range(12):
        c = [CORAL, MINT, CREAM, (.85, .55, .10)][(i * 7 + int(y * 10)) % 4]; x = X - 1.22 + i * .222
        st.append(painted(lathe('tin', [(.0, .0), (.075, .0), (.078, .015), (.078, .19), (.070, .205), (.0, .21)], 'enamel', 24, (x, y + .018, Z - .50)), c)); st.append(ball('k', (x, y + .235, Z - .50), .014, 'brass', 10, 6))
keep(join('stand', st))
aw = []
def awning(u, v, k=0):
    t = v; x = X - 1.62 + 3.24 * u; y = 2.62 - .52 * t ** 1.35; z = Z - .62 + 1.75 * t
    if v > .985: y -= .10 * abs(S(u * 13 * math.pi)) ** .55 + .03
    return (x, y, z)
cloth = grid('cl', awning, 260, 40, 'canvas'); paint(cloth, lambda p: CORAL if S((p[0] - X + 1.62) / 3.24 * 13 * math.pi) * (1 if int((p[0] - X + 1.62) / 3.24 * 13) % 2 == 0 else -1) > 0 and int((p[0] - X + 1.6201) / 3.24 * 13) % 2 == 0 else CREAM)
m = cloth.modifiers.new('t', 'SOLIDIFY'); m.thickness = .012; apply(cloth); aw.append(cloth)
for s in (-1, 1): aw.append(tube('am', [(X + s * 1.55, 1.9, Z + .62), (X + s * 1.58, 2.12, Z + 1.05)], .014, 'brass', n=8, steps=3))
keep(join('awning', aw))
# A sign board; the letters are added in the browser.
sg = [painted(box('sg', (X, 2.92, Z - .42), (2.1, .48, .07), 'wood', .03, 3), CORAL), tube('fr', [(X - 1.0, 2.71, Z - .378), (X + 1.0, 2.71, Z - .378), (X + 1.0, 3.13, Z - .378), (X - 1.0, 3.13, Z - .378), (X - 1.0, 2.71, Z - .378)], .014, 'brass', n=8, steps=90)]
for v in sg[1].data.vertices: v.co.x = max(X - 1.02, min(X + 1.02, v.co.x)); v.co.z = max(2.70, min(3.14, v.co.z))
keep(join('sign', sg))
# ---- Sugar. A great deal of it.
cr = []
for i, (x, y, z, r) in enumerate([(-3.3, 0, -3.3, .1), (-2.6, 0, -3.5, -.15), (-3.0, .56, -3.4, .3), (-3.9, 0, -3.0, -.2), (3.6, 0, -3.4, .2), (3.55, .56, -3.35, -.1), (4.3, 0, -3.2, .5), (3.9, 1.12, -3.35, .2)]):
    for k in range(5): cr.append(painted(box('s', (x, y + .06 + k * .108, z), (.62, .096, .50), 'wood', .008, 2, Matrix.Rotation(r, 3, 'Y')), tuple(c * random.uniform(.8, 1.15) for c in (.50, .33, .19))))
    for s in (-1, 1): cr.append(painted(box('u', (x + s * .27 * C(r) + .26 * S(r), y + .275, z - s * .27 * S(r) + .26 * C(r)), (.07, .54, .03), 'wood', .006, 2, Matrix.Rotation(r, 3, 'Y')), (.40, .26, .15)))
for x, z, y in ((-1.95, -3.35, 0), (-1.6, -3.1, 0), (-1.75, -3.25, .30), (2.9, -2.9, 0)):
    cr.append(painted(melt('bag', [ball('a', (x, y + .15, z), (.20, .16, .16), 'linen'), ball('b', (x, y + .27, z), (.13, .10, .11), 'linen'), ball('c', (x, y + .345, z), (.07, .04, .06), 'linen')], .02, 'linen', smooth=6), (.90, .82, .68)))
keep(join('sugar', cr))
# ---- Lamp posts and a line of bulbs.
lp, bl = [], []
for x in (-2.3, 4.6):
    lp.append(lathe('post', [(.0, .0), (.13, .0), (.13, .05), (.08, .10), (.055, .22), (.040, .5), (.034, 2.6), (.05, 2.66), (.03, 2.72), (.0, 2.74)], 'iron', 24, (x, 0, -4.0), smooth_profile=1))
    for s in (-1, 0, 1): lp.append(tube('am', [(x, 2.5, -4.0), (x + s * .17, 2.52, -4.0), (x + s * .28, 2.66, -4.0)] if s else [(x, 2.6, -4.0), (x, 2.95, -4.0)], .018, 'iron', n=8, steps=12)); bl.append(ball('gl', (x + s * .28, 2.78 if s else 3.06, -4.0), .095, 'bulb', 20, 14))
def bulbs(a, b, sag, n):
    pts = [(a[0] + (b[0] - a[0]) * i / 20, a[1] + (b[1] - a[1]) * i / 20 - sag * S(i / 20 * math.pi), a[2] + (b[2] - a[2]) * i / 20) for i in range(21)]
    lp.append(tube('wire', pts, .006, 'iron', n=5, steps=40))
    for i in range(n): p = catmull(pts, (i + .5) / n); bl.append(ball('bu', (p[0], p[1] - .045, p[2]), (.030, .038, .030), 'bulb', 12, 8))
bulbs((-5.4, 2.7, -4.2), (-2.3, 3.0, -4.0), .32, 9); bulbs((-2.3, 3.0, -4.0), (-.78, 2.62, -3.3), .25, 6); bulbs((2.5, 2.62, -3.3), (4.6, 3.0, -4.0), .28, 7); bulbs((4.6, 3.0, -4.0), (6.4, 2.7, -4.2), .22, 5)
keep(join('posts', lp)); keep(join('bulbs', bl))
# ---- A gull, on the rail as they are.
g = melt('gull', [ball('b', (0, .10, 0), (.060, .055, .110), 'sugar'), ball('h', (0, .185, .085), (.038, .038, .042), 'sugar'), ball('n', (0, .150, .062), (.034, .045, .036), 'sugar'), ball('t', (0, .11, -.13), (.030, .015, .060), 'sugar')], .009, 'sugar', smooth=6)
paint(g, lambda p: (.80, .80, .80) if p[2] > .02 or p[1] < .10 else (.28, .31, .36))
bits = [g, painted(tube('bk', [(0, .182, .120), (0, .178, .150), (0, .168, .170)], lambda t: .010 * (1 - .7 * t), 'enamel', n=8, steps=8), (.95, .50, .06))] + [ball('e', (s * .033, .196, .098), .0065, 'eye', 10, 8) for s in (-1, 1)] + [painted(tube('l', [(s * .022, .06, 0), (s * .024, 0, .005)], .005, 'enamel', n=6, steps=3), (.90, .45, .08)) for s in (-1, 1)]
keep(join('gull', bits))
bpy.context.view_layer.update()
bake_ao([o for o in out if o.name not in ('bulbs',)], 32, .5)
finish(out)
f = os.path.join(os.path.dirname(__file__), '../../docs/play/models/pier.glb'); export(os.path.abspath(f)); print('parts', len(out), 'bytes', os.path.getsize(f))
