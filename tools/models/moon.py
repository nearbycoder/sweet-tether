"""Outside the hatch: the shop from the front, the great winch, a stray
satellite and the comet's face. Run: blender -b --python tools/models/moon.py"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from kit import *
clear()
S = math.sin; C = math.cos
MINT = (.19, .50, .33); CREAM = (.90, .78, .58); CORAL = (.70, .10, .085); TIMBER = (.36, .20, .11)
out = []
def keep(o): out.append(o); return o
def painted(o, c): paint(o, lambda p: c); return o
def turned(o, a, about):
    c, s = C(a), S(a)
    for v in o.data.vertices:
        x, z = v.co.x - about[0], -v.co.y - about[2]
        v.co.x = about[0] + x * c + z * s; v.co.y = -(about[2] - x * s + z * c)
    return o
random.seed(3)
# ---- The shop. Built round the origin, door toward +z; the page puts it in place.
R, H = 2.3, 1.05
wall, brass, lamps, goods, glassy = [], [], [], [], []
DOOR = .40                                   # half the doorway, in radians
N = 20
for i in range(N):
    a = (i + .5) / N * TAU
    if abs((a + math.pi) % TAU - math.pi) < DOOR: continue
    w = TAU * R / N
    for y, h, c in ((.09, .18, TIMBER), (.50, .60, MINT if i % 2 else CREAM), (.86, .10, TIMBER)):
        wall.append(turned(painted(box('w', (0, y, R), (w * 1.02, h, .10 if h < .5 else .06), 'wood' if h < .5 else 'enamel', .012, 2), c), a, (0, 0, 0)))
    wall.append(turned(painted(box('pn', (0, .50, R + .035), (w * .62, .38, .02), 'enamel', .008, 2), tuple(k * .82 for k in (MINT if i % 2 else CREAM))), a, (0, 0, 0)))
wall.append(painted(lathe('step', [(0, -.2), (R + .42, -.2), (R + .42, -.02), (R + .38, .02), (R + .02, .025), (0, .025)], 'dust', 96), (.95, .90, .88)))
wall.append(painted(box('mat', (0, .035, R + .20), (.95, .03, .42), 'canvas', .01), CORAL))
def dome(a, e, r=R): return (r * C(e) * S(a), H + r * .94 * S(e), r * C(e) * C(a))
for i in range(N):
    a = i / N * TAU
    e0 = 0 if abs((a + math.pi) % TAU - math.pi) > DOOR else .42
    brass.append(tube('rib', [dome(a, e0 + (1.45 - e0) * k / 8) for k in range(9)], .026, 'brass', n=8, steps=20))
    if abs((a + math.pi) % TAU - math.pi) > DOOR - .01: brass.append(tube('post', [dome(a, 0), (R * S(a), .0, R * C(a))], .034, 'brass', n=8, steps=2))
for e in (.0, .42, .84, 1.18):
    pts = [dome(DOOR + (TAU - 2 * DOOR) * k / 72, e) for k in range(73)] if e < .3 else [dome(k / 72 * TAU, e) for k in range(73)]
    brass.append(tube('ring', pts, .024 if e else .046, 'brass', n=8, steps=144, closed=False))
brass.append(lathe('cap', [(.42, -.03), (.44, .02), (.36, .06), (.30, .16), (.16, .22), (.10, .24), (.09, .30), (.17, .38), (.17, .46), (.06, .54), (.03, .60), (.02, .86), (0, .88)], 'brass', 40, (0, H + R * .94 * S(1.40), 0), smooth_profile=1))
glassy.append(grid('pane', lambda u, v: dome(u * TAU, .0 + v * 1.45, R - .02), 60, 16, 'glass', wrap_u=True))
# The doorway: an arch, a striped awning, and the light inside.
zf = R * C(DOOR); hw = R * S(DOOR)
brass.append(tube('arch', [(-hw, 0, zf), (-hw, 1.3, zf), (-hw * .82, 1.82, zf + .02), (0, 2.12, zf + .03), (hw * .82, 1.82, zf + .02), (hw, 1.3, zf), (hw, 0, zf)], .050, 'brass', n=10, steps=60))
def awn(u, v):
    a = (u - .5) * 2.5; r = .10 + .95 * v; x = 1.42 * S(a) * (.80 + .24 * v); y = 2.26 - .10 * abs(S(a)) ** 2 - .62 * v ** 1.3 - .36 * (1 - C(a))
    if v > .98: y -= .10 * abs(S(u * 11 * math.pi)) ** .55 + .02
    return (x, y, zf - .05 + r * (.55 + .45 * C(a)))
cloth = grid('cl', awn, 220, 24, 'canvas'); flat = [int(min(10.99, (i % 221) / 220 * 11)) for i in range(len(cloth.data.vertices))]
att = cloth.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
for i, k in enumerate(flat): att.data[i].color = (*(CORAL if k % 2 == 0 else CREAM), 1)
m = cloth.modifiers.new('t', 'SOLIDIFY'); m.thickness = .014; apply(cloth)
awning = keep(join('awningM', [cloth, tube('b1', [(-1.36, 1.35, zf), (-1.42, 1.42, zf + .55)], .014, 'brass', n=8, steps=3), tube('b2', [(1.36, 1.35, zf), (1.42, 1.42, zf + .55)], .014, 'brass', n=8, steps=3)]))
# Shelves of jars, seen through the glass.
CANDY = [(.80, .10, .09), (.90, .75, .45), (.14, .55, .34), (.85, .45, .05), (.75, .20, .30), (.92, .86, .74)]
goods.append(painted(lathe('fl', [(0, .03), (R - .06, .03)], 'wood', 48), (.55, .32, .18)))
for sx in (-1, 1):
    for a in (.62, .92, 1.24, 1.56):
        for y in (1.02, 1.50):
            r = R - .34 - (.22 if y > 1.2 else 0); x, z = sx * r * S(a), r * C(a)
            goods.append(turned(painted(box('sh', (0, y, r), (.62, .03, .26), 'wood', .008), (.55, .33, .19)), sx * a, (0, 0, 0)))
            for q in (-1, 0, 1):
                xx, zz = x + q * .19 * C(sx * a), z - q * .19 * S(sx * a); c = random.choice(CANDY)
                goods.append(painted(ball('cj', (xx, y + .115, zz), (.070, .085, .070), 'candy', 14, 10), c)); goods.append(painted(lathe('ld', [(.0, .245), (.052, .245), (.056, .225), (.05, .21)], 'brass', 16, (xx, y, zz)), (1, 1, 1)))
goods.append(painted(box('ct', (0, .55, -.55), (2.3, 1.05, .5), 'wood', .02), (.42, .22, .12))); goods.append(painted(box('ct2', (0, 1.09, -.55), (2.42, .05, .6), 'wood', .015), (.60, .38, .22)))
for i, x in enumerate((-.8, -.3, .3, .85)):
    goods.append(painted(lathe('ks', [(0, 0), (.14, 0), (.03, .03), (.025, .16), (.17, .18), (.17, .20), (0, .20)], 'brass', 28, (x, 1.115, -.55)), (1, 1, 1)))
    for k in range(5): goods.append(painted(ball('mc', (x + .10 * S(k * 1.257), 1.35, -.55 + .10 * C(k * 1.257)), (.055, .042, .055), 'candy', 14, 8), CANDY[(i + k) % 6]))
for x, y, z, r in ((0, 2.35, .2, .21), (-.95, 2.1, -.3, .16), (.95, 2.1, -.3, .16), (-.5, 1.95, .95, .12), (.55, 1.95, .95, .12)):
    lamps.append(ball('gl', (x, y, z), (r, r * .8, r), 'glow', 24, 14)); goods.append(tube('ch', [(x, y + r * .7, z), (x * .6, H + R * .9, z * .5)], .010, 'brass', n=6, steps=3)); goods.append(lathe('cp', [(.0, .09), (.06, .08), (.09, .0)], 'brass', 20, (x, y + r * .72, z)))
# Rock candy by the step.
for sx, cs in ((-1, CORAL), (1, (.14, .52, .36))):
    x0, z0 = sx * 1.45, R + .02
    goods.append(lathe('tub', [(0, 0), (.17, 0), (.20, .06), (.20, .22), (.22, .26), (.19, .28), (.16, .24), (0, .24)], 'brass', 30, (x0, .02, z0), smooth_profile=1))
    for k in range(5):
        a = k * 1.257; tx, tz = x0 + .11 * S(a) + .06 * S(a), z0 + .11 * C(a); h = .62 + .13 * S(k * 2.1)
        goods.append(painted(tube('sk', [(x0 + .07 * S(a), .2, z0 + .07 * C(a)), (tx, h, tz)], .008, 'wood', n=6, steps=2), (.8, .65, .45)))
        for j in range(9): b = j * 2.4; goods.append(painted(box('ry', (tx + .034 * S(b), h - .10 + j * .034, tz + .034 * C(b)), (.062, .066, .062), 'candy', .010, 1, Matrix.Rotation(b, 3, 'X') @ Matrix.Rotation(j, 3, 'Y')), cs))
keep(join('shopWall', wall)); keep(join('shopBrass', brass)); keep(join('shopGoods', goods)); keep(join('shopLamps', lamps)); keep(join('shopGlass', glassy))

# ---- The great winch, its axle along x, built round its own middle.
wb = [box('bed', (0, .06, 0), (2.0, .12, 1.0), 'brass', .03), box('bed2', (0, .14, 0), (1.8, .06, .82), 'iron', .02)]
for s in (-1, 1):
    wb.append(tube('leg', [(s * .72, .14, .34), (s * .72, .50, .10), (s * .72, .72, 0)], .060, 'brass', n=12, steps=12)); wb.append(tube('leg', [(s * .72, .14, -.34), (s * .72, .50, -.10), (s * .72, .72, 0)], .060, 'brass', n=12, steps=12))
    wb.append(ball('br', (s * .72, .72, 0), (.085, .12, .12), 'brass', 20, 14))
    for z in (-.40, .40): wb.append(ball('bo', (s * .88, .13, z), (.045, .035, .045), 'iron', 12, 8))
for z in (.30, -.30): wb.append(lathe('bol', [(.11, .0), (.12, .05), (.075, .10), (.065, .42), (.10, .48), (.10, .53), (.05, .57), (.04, .60), (.085, .66), (.085, .72), (.0, .78)], 'brass', 28, (1.18, .0, z), smooth_profile=1))
keep(join('bigStand', wb))
def wheel(x, r, teeth=0):
    q = []
    for g in (lathe('rim', [(r - .10, -.035), (r - .02, -.05), (r, -.03), (r, .03), (r - .02, .05), (r - .10, .035), (r - .10, -.035)], 'brass', 72), lathe('hub', [(.0, -.07), (.11, -.07), (.13, -.04), (.13, .04), (.11, .07), (0, .07)], 'brass', 32)): q.append(g)
    for k in range(6): a = k / 6 * TAU; q.append(tube('sp', [(.1 * S(a), 0, .1 * C(a)), ((r - .06) * S(a), 0, (r - .06) * C(a))], .030, 'brass', n=8, steps=3))
    for k in range(teeth): a = k / teeth * TAU; q.append(turned(box('t', (0, 0, r + .02), (.045, .07, .06), 'brass', .008, 1), a, (0, 0, 0)))
    o = join('wh', q)
    for v in o.data.vertices: h = v.co.z; v.co.z = -v.co.x; v.co.x = x + h     # stand it on its edge
    return o
keep(join('bigDrum', [wheel(-.52, .52), wheel(.52, .52), tube('ax', [(-.98, 0, 0), (.80, 0, 0)], .045, 'iron', n=14, steps=3), tube('core', [(-.5, 0, 0), (.5, 0, 0)], .22, 'wood', n=24, steps=3), wheel(-.90, .38, 28),
    tube('ck', [(-1.0, 0, 0), (-1.06, .0, 0), (-1.08, .20, 0), (-1.08, .40, 0)], .032, 'brass', n=10, steps=14), tube('hd', [(-1.08, .40, 0), (-1.18, .40, 0), (-1.30, .40, 0), (-1.38, .40, 0)], lambda t: .040 + .014 * S(t * math.pi), 'wood', n=14, steps=12)], (0, 0, 0)))
# ---- A satellite that has lost its way.
sat = [lathe('can', [(0, -.20), (.15, -.20), (.17, -.17), (.17, .17), (.15, .20), (0, .20)], 'brass', 32), lathe('dish', [(.0, .30), (.05, .30), (.16, .35), (.24, .44), (.25, .44), (.17, .335), (.05, .28), (0, .28)], 'enamel', 36), tube('ho', [(0, .3, 0), (0, .50, 0)], .008, 'iron', n=6, steps=2), ball('tp', (0, .50, 0), .02, 'candy', 10, 8)]
for s in (-1, 1):
    sat.append(tube('am', [(s * .16, 0, 0), (s * .34, 0, 0)], .014, 'iron', n=6, steps=2))
    for k in range(3): sat.append(painted(box('pv', (s * (.46 + k * .235), 0, 0), (.22, .34, .015), 'enamel', .004, 1), (.05, .09, .26))); sat.append(box('pf', (s * (.46 + k * .235), 0, -.004), (.235, .355, .012), 'brass', .003, 1))
sat.append(tube('bent', [(.05, -.18, .1), (.08, -.32, .14), (.16, -.38, .16)], .007, 'iron', n=6, steps=8))
keep(join('junk', sat))
# ---- The comet's face: cheeks, mitten paws, mouth, open and happy eyes. Fur is grown in the browser.
def on(x, y, r=.505):
    return (x, y, math.sqrt(max(.01, r * r - x * x - y * y)))
face = []
for s in (-1, 1): p = on(s * .25, -.05); face.append(painted(ball('ck', p, (.085, .060, .035), 'sugar', 24, 14), (.95, .22, .20)))
keep(join('cometCheeks', face))
for s, n in ((1, 'L'), (-1, 'R')):
    p = on(s * .16, .07); keep(join('cometEye' + n, [ball('e', p, (.040, .060, .030), 'eye', 20, 14), ball('g', (p[0] + .012, p[1] + .022, p[2] + .026), (.012, .014, .008), 'glow', 10, 8)], p))
    keep(join('cometSmile' + n, [tube('sm', [on(s * .10, .05), on(s * .13, .105), on(s * .16, .12), on(s * .19, .105), on(s * .22, .05)], .013, 'eye', n=10, steps=20)], p))
    keep(join('cometPaw' + n, [ball('pw', (0, 0, 0), (.095, .080, .080), 'sugar', 24, 16)]))
mth = on(0, -.10); keep(join('cometMouth', [ball('mo', (0, 0, 0), (.095, .085, .030), 'plain', 28, 18), painted(ball('tg', (0, -.040, .012), (.055, .032, .022), 'plain', 20, 12), (.90, .22, .20))], (0, 0, 0)))
o = out[-1]
ca = o.data.color_attributes['Color']
for i, v in enumerate(o.data.vertices):
    if ca.data[i].color[0] > .95: ca.data[i].color = (.10, .012, .015, 1)
bpy.context.view_layer.update()
bake_ao([o for o in out if o.name in ('shopWall', 'shopBrass', 'shopGoods', 'awningM', 'junk')], 20, .45)
bake_ao([o for o in out if o.name in ('bigStand', 'bigDrum')], 20, .10)
finish(out)
f = os.path.join(os.path.dirname(__file__), '../../docs/play/models/moon.glb'); export(os.path.abspath(f)); print('parts', len(out), 'bytes', os.path.getsize(f))
