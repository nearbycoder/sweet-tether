"""The confectionery on the Moon. Run: blender -b --python tools/models/room.py
Fixed scenery is grouped by how early a phone may drop it; moving machines keep
their joints at their own origins."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
from kit import *
clear(); random.seed(11)
S, C = math.sin, math.cos
out = []
CORAL = (.60, .085, .095); MINT = (.24, .58, .40); CREAM = (.86, .70, .48)
def keep(o): out.append(o); return o
def turned(objs, ry, at):
    for o in objs:
        for v in o.data.vertices:
            x, y, z = v.co.x, v.co.z, -v.co.y
            v.co = B((x * C(ry) + z * S(ry) + at[0], y + at[1], -x * S(ry) + z * C(ry) + at[2]))
    return objs
def painted(o, c): paint(o, lambda p: c); return o
def sm(a, b, x):
    t = min(max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t)
def bolts(n, r, center, axis, size=.018, m='brass'):
    o = []
    for i in range(n):
        a = i / n * TAU
        p = {'y': (r * S(a), 0, r * C(a)), 'z': (r * S(a), r * C(a), 0)}[axis]
        o.append(ball('bolt', tuple(p[k] + center[k] for k in range(3)), size, m, 10, 6))
    return o

# ---- The dome, only the half that can be seen.
R, Z0 = 6.3, -.6
ribs = []
for i in range(11):
    a = math.pi + (i - 5) * .335
    def f(u, v, a=a):
        e = .10 + v * 1.45
        r = R + [-.05, .07, .07, -.05][round(u * 4) % 4] * 1.0
        w = [-.045, -.060, .060, .045][round(u * 4) % 4]
        x, y, z = r * C(e) * S(a), r * S(e) * .98 + .15, r * C(e) * C(a)
        return (x + w * C(a), y, z - w * S(a) + Z0)
    o = grid('rib', f, 4, 30, 'brass', wrap_u=True, smooth=False); ribs.append(o)
    for k in range(5):
        e = .22 + k * .24
        ribs.append(ball('rivet', ((R - .06) * C(e) * S(a), (R - .06) * S(e) * .98 + .15, (R - .06) * C(e) * C(a) + Z0), .022, 'brass', 8, 6))
for e, w in ((.36, .030), (.66, .028), (.96, .026), (1.24, .024)):
    pts = [((R - .01) * C(e) * S(math.pi + t * 1.85), (R - .01) * S(e) * .98 + .15, (R - .01) * C(e) * C(math.pi + t * 1.85) + Z0) for t in [k / 12 - 1 for k in range(25)]]
    ribs.append(tube('ring', pts, w, 'brass', n=8, steps=84))
keep(join('ribs', ribs))
glass = grid('glass', lambda u, v: ((R + .02) * C(.05 + v * 1.5) * S(math.pi + (u - .5) * 3.8), (R + .02) * S(.05 + v * 1.5) * .98 + .15, (R + .02) * C(.05 + v * 1.5) * C(math.pi + (u - .5) * 3.8) + Z0), 40, 16, 'glass')
keep(glass)
# A low panelled wall with a brass rail runs around the bottom.
wall = []
def ring_wall(prof, m, seg=96):
    return grid('w', lambda u, v: (prof[round(v * (len(prof) - 1))][0] * S(math.pi + (u - .5) * 3.8), prof[round(v * (len(prof) - 1))][1], prof[round(v * (len(prof) - 1))][0] * C(math.pi + (u - .5) * 3.8) + Z0), seg, len(prof) - 1, m)
w = painted(ring_wall([(R - .02, .0), (R - .12, .0), (R - .12, .10), (R - .06, .12), (R - .06, .56), (R - .12, .60), (R - .14, .66), (R + .10, .68)], 'enamel'), CREAM); sharp(w); wall.append(w)
for i in range(26):
    a = math.pi + (i - 12.5) * .143
    wall += turned([painted(box('panel', (0, .345, 0), (.62, .33, .03), 'enamel', .012), CORAL if i % 2 else MINT)], a, ((R - .075) * S(a), 0, (R - .075) * C(a) + Z0))
pts = [((R - .22) * S(math.pi + t * 1.85), .80, (R - .22) * C(math.pi + t * 1.85) + Z0) for t in [k / 12 - 1 for k in range(25)]]
wall.append(tube('rail', pts, .024, 'brass', n=10, steps=110))
for i in range(13):
    a = math.pi + (i - 6) * .29
    wall.append(tube('post', [((R - .22) * S(a), .60, (R - .22) * C(a) + Z0), ((R - .22) * S(a), .80, (R - .22) * C(a) + Z0)], .016, 'brass', n=8, steps=3))
keep(join('wall', wall))
# Brass rings let into the floor.
inlay = [lathe('in', [(r - w, .001), (r - w * .8, .005), (r + w * .8, .005), (r + w, .001)], 'brass', 120) for r, w in ((1.75, .018), (1.86, .008), (3.7, .016))]
for i in range(16):
    a = i / 16 * TAU
    inlay += turned([box('ray', (0, .001, 0), (.012, .008, 1.72), 'brass', .002, 1)], a, (2.78 * S(a), 0, 2.78 * C(a)))
keep(join('inlay', inlay))

# ---- The hook that everything hangs from.
px = 1.42
post = [lathe('post', [(.0, .0), (.34, .0), (.34, .035), (.31, .055), (.20, .065), (.18, .10), (.135, .16), (.120, .22), (.105, .26), (.105, .70), (.125, .72), (.125, .76), (.105, .78), (.098, 1.18), (.120, 1.20), (.128, 1.25), (.120, 1.30), (.096, 1.32), (.092, 1.56), (.118, 1.585), (.118, 1.66), (.09, 1.68), (.06, 1.72), (.05, 1.75)], 'brass', 56, (px, 0, 0)),
        ball('knob', (px, 1.86, 0), .125, 'brass', 40, 26), *bolts(8, .275, (px, .05, 0), 'y', .022)]
sharp(post[0], 50)
collarx = tube('arm', [(px, 1.25, 0), (px - .14, 1.265, 0), (px - .25, 1.225, 0), (px - .33, 1.165, 0), (px - .425, 1.170, 0), (px - .47, 1.265, 0), (px - .470, 1.42, 0), (px - .478, 1.58, 0), (px - .515, 1.70, 0), (px - .585, 1.745, 0)], lambda t: .060 - .018 * sm(.15, .55, t), 'brass', n=22, steps=80)
tip = ball('tip', (px - .600, 1.752, 0), .056, 'brass', 24, 16)
scroll = tube('scroll', [(px - .02, 1.05, .0), (px - .16, 1.06, 0), (px - .25, 1.13, 0), (px - .235, 1.20, 0), (px - .17, 1.195, 0), (px - .165, 1.145, 0), (px - .195, 1.135, 0)], lambda t: .024 * (1 - .5 * t), 'brass', n=12, steps=50)
keep(join('hook', [*post, collarx, tip, scroll]))

# ---- The sugar kettle, on its stand, with a gauge and a valve.
kx, kz = -.95, -2.75
ket = [lathe('pot', [(.0, .42), (.30, .43), (.52, .50), (.64, .64), (.68, .82), (.67, 1.02), (.70, 1.06), (.73, 1.08), (.73, 1.11), (.70, 1.13), (.655, 1.11), (.64, 1.02), (.64, .98)], 'copper', 72, (kx, 0, kz), smooth_profile=1),
       lathe('band', [(.685, .78), (.70, .79), (.70, .85), (.685, .86)], 'brass', 72, (kx, 0, kz)),
       lathe('stand', [(.50, .0), (.56, .0), (.56, .05), (.50, .06)], 'brass', 56, (kx, 0, kz)), lathe('stand2', [(.50, .40), (.60, .40), (.60, .46), (.50, .47)], 'brass', 56, (kx, 0, kz)),
       lathe('burner', [(.0, .10), (.34, .10), (.36, .14), (.34, .20), (.0, .20)], 'iron', 40, (kx, 0, kz))]
for i in range(6):
    a = i / 6 * TAU + .3
    ket.append(tube('leg', [(kx + .53 * S(a), 0, kz + .53 * C(a)), (kx + .50 * S(a), .22, kz + .50 * C(a)), (kx + .55 * S(a), .43, kz + .55 * C(a))], .026, 'brass', n=10, steps=8))
for s in (-1, 1): ket.append(tube('handle', [(kx + s * .69, .90, kz + .1), (kx + s * .83, .93, kz + .1), (kx + s * .85, 1.03, kz + .1), (kx + s * .71, 1.05, kz + .1)], .024, 'brass', n=10, steps=20))
ket += bolts(18, .71, (kx, 1.095, kz), 'y', .015)
ket += [tube('pipe', [(kx - .62, .70, kz), (kx - 1.0, .70, kz), (kx - 1.08, .80, kz), (kx - 1.08, 2.0, kz), (kx - 1.0, 2.12, kz), (kx - .3, 2.12, kz), (kx - .18, 2.02, kz), (kx - .18, 1.5, kz)], .048, 'copper', n=14, steps=90)]
for y in (.95, 1.45, 1.9): ket.append(lathe('joint', [(.048, 0), (.066, .008), (.066, .05), (.048, .058)], 'brass', 20, (kx - 1.08, y, kz)))
g = [lathe('gauge', [(.0, .0), (.105, .0), (.118, .012), (.118, .05), (.10, .056), (.092, .04), (.0, .04)], 'brass', 40)]
face = painted(lathe('dial', [(.0, .042), (.092, .042)], 'enamel', 32), CREAM); needle = painted(box('needle', (.0, .046, -.03), (.008, .004, .075), 'enamel', 0), (.02, .02, .02))
for o in (g[0], face, needle):
    for v in o.data.vertices: x, y, z = v.co.x, v.co.z, -v.co.y; v.co = B((x + kx - .30, -z + .72, y + kz + .60))
ket += [g[0], face, needle]
wheel = [tube('wh', [(.11 * S(a / 10 * TAU), .11 * C(a / 10 * TAU), 0) for a in range(11)], .013, 'brass', n=8, steps=50)] + [tube('sp', [(0, 0, 0), (.11 * S(a / 5 * TAU), .11 * C(a / 5 * TAU), 0)], .009, 'brass', n=6, steps=2) for a in range(5)] + [ball('hub', (0, 0, .005), .026, 'brass', 12, 8)]
keep(join('kettle', ket))
keep(join('valve', wheel)); out[-1].location = B((kx - 1.08, 1.22, kz + .10))
keep(painted(lathe('syrup', [(.0, 1.0), (.3, 1.0), (.645, .995)], 'syrup', 48, (kx, 0, kz)), (.9, .35, .12)))

# ---- Shelves of sweets.
def sweets(cx, cy, cz, r, h, n, size, colours, square=False):
    o = []
    for i in range(n):
        a = random.random() * TAU; q = r * math.sqrt(random.random()); y = cy + size + (h - size * 2) * (i / n) + random.random() * size * .5
        p = (cx + q * S(a), y, cz + q * C(a)); c = random.choice(colours)
        if square: b = box('cube', p, (size * 1.6,) * 3, 'candy', size * .3, 2, Matrix.Rotation(random.random() * 3, 3, Vector((random.random(), random.random(), 1))))
        else: b = ball('b', p, size, 'candy', 10, 7)
        o.append(painted(b, c))
    return o
def jar(cx, cy, cz, r, h):
    g = lathe('jar', [(.0, .004), (r * .92, .004), (r, .02), (r, h * .78), (r * .86, h * .90), (r * .80, h * .95), (r * .80, h)], 'jar', 26, (cx, cy, cz), smooth_profile=1)
    lid = lathe('lid', [(r * .84, h), (r * .88, h + .008), (r * .88, h + .035), (r * .55, h + .062), (.018, h + .075), (.014, h + .092), (.030, h + .105), (.032, h + .125), (.0, h + .145)], 'brass', 26, (cx, cy, cz))
    return g, lid
shelf, jars = [], []
sx, sz = -3.15, -2.15
for y in (.62, 1.18, 1.74, 2.28):
    shelf.append(box('board', (0, y, 0), (1.75, .045, .42), 'wood', .012))
    shelf.append(tube('gal', [(-.86, y + .09, .20), (.86, y + .09, .20)], .008, 'brass', n=8, steps=2))
    for k in range(6): shelf.append(tube('gp', [(-.86 + k * .344, y + .02, .20), (-.86 + k * .344, y + .09, .20)], .006, 'brass', n=6, steps=1))
for x in (-.88, .88):
    for z in (-.18, .18): shelf.append(tube('up', [(x, 0, z), (x, 2.55, z)], .022, 'brass', n=10, steps=2)); shelf.append(ball('fin', (x, 2.58, z), .036, 'brass', 14, 10))
pal = [[CORAL, CREAM], [MINT], [CREAM, MINT], [CORAL], [CORAL, MINT, CREAM], [(.75, .30, .06), CREAM], [(.05, .03, .04)], [MINT, CREAM]]
n = 0
for y in (.645, 1.205, 1.765):
    for k in range(4):
        x = -.62 + k * .415 + random.uniform(-.02, .02); r = random.uniform(.115, .15); h = random.uniform(.24, .36)
        g, lid = jar(x, y, 0, r, h); jars.append(g); shelf.append(lid)
        shelf += sweets(x, y, 0, r * .80, h * .80, 24, .031, pal[n % 8], n % 5 == 3); n += 1
# A plinth of lollipops and a frosted cake up top.
for k in range(5):
    x = -.5 + k * .09; y = 2.31
    shelf.append(tube('st', [(x, y, 0), (x + (k - 2) * .02, y + .26, 0)], .006, 'candy', n=6, steps=2)); painted(shelf[-1], CREAM)
    c = lathe('lol', [(.0, -.014), (.055, -.014), (.066, 0), (.055, .014), (.0, .014)], 'candy', 24)
    paint(c, lambda p, k=k: (CORAL if k % 2 else MINT) if S(math.atan2(p[0], p[2]) * 3 + math.hypot(p[0], p[2]) * 90) > 0 else CREAM)
    for v in c.data.vertices: a, b, d = v.co.x, v.co.z, -v.co.y; v.co = B((a + x + (k - 2) * .024, d + y + .31, b))
    shelf.append(c)
for i, (r, h) in enumerate(((.20, .10), (.15, .09), (.10, .08))):
    y = 2.31 + [0, .10, .19][i]
    shelf.append(painted(lathe('tier', [(.0, 0), (r, 0), (r + .008, .01), (r, h - .012), (r - .02, h), (.0, h)], 'candy', 32, (.42, y, 0)), [CREAM, CORAL, CREAM][i]))
    shelf += [painted(ball('p', (.42 + r * S(a / 12 * TAU), y + h - .01, r * C(a / 12 * TAU)), .020, 'candy', 8, 6), [CORAL, CREAM, MINT][i]) for a in range(12)]
turned(shelf + jars, .52, (sx, 0, sz))
keep(join('shelf', shelf)); keep(join('jars', jars))

# ---- The hatch, its round door, and the winch beyond.
hx, hz, ha = 3.05, -2.15, -.55
hat = []
def ring3(prof, m, seg=64, squash=1): # profile of (radius, depth) about z
    return grid('r', lambda u, v: (prof[round(v * (len(prof) - 1))][0] * S(u * TAU), prof[round(v * (len(prof) - 1))][0] * C(u * TAU) * squash, prof[round(v * (len(prof) - 1))][1]), seg, len(prof) - 1, m, wrap_u=True)
frame = ring3([(.70, -.75), (.70, .06), (.74, .10), (.82, .12), (.94, .12), (1.0, .08), (1.0, -.02), (.94, -.06), (.94, -.75)], 'steel'); sharp(frame, 30)
hat += [frame, ring3([(.735, .115), (.745, .135), (.775, .135), (.785, .115)], 'brass'), ring3([(.955, .10), (.965, .125), (.985, .125), (.995, .09)], 'brass')]
hat += bolts(20, .87, (0, 0, .125), 'z', .026)
for i in range(10):
    a = i / 10 * TAU + .3
    lampx = box('lamp', (0, 0, 0), (.15, .045, .05), 'glow', .012, 2, Matrix.Rotation(-a, 3, 'Z')); 
    for v in lampx.data.vertices: v.co += B((.685 * S(a), .685 * C(a), -.22 if i % 2 else -.5)) 
    hat.append(lampx)
hat += [box('step', (0, -1.05, .12), (1.5, .10, .60), 'steel', .02), box('step2', (0, -1.10, .36), (1.7, .06, .50), 'brass', .015)]
hat.append(tube('fair', [(-.10, -.40, .10), (-.12, -.26, .12), (.0, -.20, .12), (.12, -.26, .12), (.10, -.40, .10)], .024, 'brass', n=10, steps=30))
turned(hat, ha, (hx, 1.12, hz)); keep(join('hatch', hat))
dr = [ring3([(.0, .0), (.50, .02), (.66, .03), (.72, .02), (.74, -.02), (.72, -.07), (.66, -.09), (.0, -.09)], 'steel'), ring3([(.655, .03), (.665, .05), (.70, .045), (.71, .02)], 'brass'),
      ring3([(.135, .03), (.145, .055), (.185, .055), (.195, .03)], 'brass')] + bolts(14, .59, (0, 0, .03), 'z', .022)
sharp(dr[0], 40)
for v in dr[2].data.vertices: v.co += B((0, .32, 0))
dw = [tube('w', [(.17 * S(a / 12 * TAU), .17 * C(a / 12 * TAU) - .12, .10) for a in range(13)], .017, 'brass', n=8, steps=60)] + [tube('s', [(0, -.12, .085), (.17 * S(a / 6 * TAU), .17 * C(a / 6 * TAU) - .12, .10)], .011, 'brass', n=6, steps=2) for a in range(6)] + [ball('h', (0, -.12, .09), .038, 'brass', 14, 10)]
door = dr + dw
for o in door:
    for v in o.data.vertices: v.co += B((-.78, 0, 0))
hinge = [box('hg', (-.06, y, -.02), (.14, .10, .09), 'brass', .015) for y in (-.38, .38)]
keep(join('door', door + hinge)); out[-1].location = B((hx - .86 * C(ha), 1.12, hz + .86 * S(ha) + .10))
out[-1].rotation_euler = (0, 0, ha - .35)

# ---- Lamps. The bulbs are separate, because they glow.
lamps, bulbs = [], []
for x, y, z, k in ((-1.55, 2.62, -.55, 1), (.62, 2.92, -1.05, .85), (-2.9, 3.0, -1.6, .8), (2.35, 2.75, -1.7, .75)):
    lamps.append(lathe('shade', [(.03, .26), (.055, .25), (.065, .19), (.10, .165), (.22, .10), (.33, .015), (.345, .0), (.335, -.004), (.32, .010), (.21, .085), (.09, .145), (.0, .155)], 'brass', 44, (x, y, z)))
    lamps.append(tube('cord', [(x, y + .25, z), (x, y + 3.2, z)], .012, 'iron', n=6, steps=2))
    lamps.append(lathe('cap', [(.0, .30), (.035, .30), (.04, .26), (.03, .25)], 'brass', 16, (x, y, z)))
    bulbs.append(ball('bulb', (x, y + .035, z), (.062, .072, .062), 'bulb', 18, 12))
keep(join('lamps', lamps)); keep(join('bulbs', bulbs))

# ---- The steel table in front, and what is left out on it.
tz, ty = 2.75, .50
def slab(u, v):
    prof = [(1, -.10), (1, -.02), (.996, -.004), (.985, .0)]
    k, h = prof[round(v * 3)]; a = u * TAU
    ex = 7
    x = abs(C(a)) ** (2 / ex) * math.copysign(1, C(a)); z = abs(S(a)) ** (2 / ex) * math.copysign(1, S(a))
    return (x * (2.05 - .8 * (1 - k)), ty + h, tz + z * (.62 - .8 * (1 - k)))
edge = grid('edge', slab, 160, 3, 'steel', wrap_u=True)
top = grid('top', lambda u, v: (lambda p: (p[0] * v, ty, tz + (p[2] - tz) * v))(slab(u, 1)), 160, 6, 'steel', wrap_u=True)
apron = grid('ap', lambda u, v: (lambda p: (p[0] * .96, ty - .10 - v * .12, tz + (p[2] - tz) * .92))(slab(u, 0)), 120, 1, 'brass', wrap_u=True)
keep(join('table', [top, edge, apron]))
bits = []
bits.append(lathe('bowl', [(.0, .0), (.09, .002), (.17, .04), (.215, .11), (.225, .145), (.215, .15), (.205, .13), (.16, .055), (.0, .02)], 'copper', 44, (1.42, ty, tz - .20), smooth_profile=1))
bits.append(painted(lathe('sugar', [(.0, .175), (.06, .165), (.13, .13), (.20, .118)], 'sugar', 32, (1.42, ty, tz - .20), wobble=lambda r, h, t: r * (1 + .06 * S(5 * t))), (1, .97, .92)))
bits.append(tube('scoop', [(1.44, ty + .14, tz - .20), (1.56, ty + .24, tz - .16), (1.66, ty + .33, tz - .12)], .016, 'wood', n=10, steps=8))
stand = lathe('stand', [(.0, .0), (.10, .0), (.10, .012), (.03, .03), (.022, .10), (.05, .125), (.20, .135), (.205, .15), (.0, .15)], 'enamel', 44, (-1.55, ty, tz - .16)); bits.append(painted(stand, CREAM))
for i in range(9):
    a = i / 6 * TAU; r = .11 if i < 6 else .045; y = ty + .20 if i < 6 else ty + .275
    if i >= 6: a = i / 3 * TAU
    bits.append(painted(box('tq', (-1.55 + r * S(a), y, tz - .16 + r * C(a)), (.085, .075, .085), 'sugar', .016, 3, Matrix.Rotation(a, 3, 'Y')), [CORAL, MINT, CREAM][i % 3]))
keep(join('tabletop', bits))

# ---- A trolley of meringues under the window, and crates.
tr = []
for y in (.30, .72): tr += [box('t', (0, y, 0), (1.05, .035, .42), 'wood', .01), tube('g', [(-.52, y + .08, .2), (.52, y + .08, .2)], .008, 'brass', n=6, steps=2)]
for x in (-.5, .5):
    for z in (-.19, .19): tr += [tube('u', [(x, .06, z), (x, .92, z)], .016, 'brass', n=8, steps=2), ball('c', (x, .045, z), .045, 'rubber', 14, 10)]
for i in range(10):
    x, y, z = -.40 + (i % 5) * .20, .74 if i < 5 else .32, random.uniform(-.06, .06); c = [CREAM, CORAL, MINT][i % 3]
    m = lathe('mer', [(.0, .0), (.075, .004), (.085, .03), (.066, .055), (.072, .068), (.050, .095), (.050, .104), (.024, .135), (.0, .17)], 'sugar', 24, (x, y, z), smooth_profile=1, wobble=lambda r, h, t: r * (1 + .05 * S(6 * t + h * 60)))
    tr.append(painted(m, tuple(.3 + .7 * k for k in c)))
turned(tr, -.25, (1.05, 0, -3.35)); keep(join('trolley', tr))

# ---- Machines. Hook arms hang from a rail; joints sit at each part's origin.
rail = [tube('rail', [(-3.3, 2.92, -1.75), (-1.6, 3.02, -1.5), (.2, 3.04, -1.45), (1.7, 3.0, -1.6), (2.6, 2.92, -1.9)], .036, 'brass', n=12, steps=70)]
for t in (0, .25, .5, .75, 1):
    p = catmull([(-3.3, 2.92, -1.75), (-1.6, 3.02, -1.5), (.2, 3.04, -1.45), (1.7, 3.0, -1.6), (2.6, 2.92, -1.9)], t); rail.append(tube('hang', [p, (p[0] * 1.1, p[1] + 2.4, p[2] - .6)], .018, 'brass', n=8, steps=2))
keep(join('rail', rail))
keep(join('armBase', [box('car', (0, .0, 0), (.13, .10, .11), 'brass', .02), ball('piv', (0, -.07, 0), (.045, .045, .06), 'brass', 18, 12), *[ball('wh', (s * .05, .055, 0), (.03, .03, .035), 'iron', 14, 8) for s in (-1, 1)]]))
up = tube('u', [(0, 0, 0), (.035, -.14, 0), (.03, -.30, 0), (0, -.42, 0)], lambda t: .026 + .012 * abs(t - .5) * 2, 'brass', n=12, steps=20, flat=.7, up=(0, 0, 1))
keep(join('armUpper', [up, ball('j', (0, -.42, 0), (.045, .045, .05), 'brass', 18, 12), ball('j2', (0, 0, 0), (.040, .040, .045), 'brass', 18, 12)]))
hk = tube('h', [(0, 0, 0), (-.03, -.14, 0), (-.045, -.28, 0), (-.01, -.40, 0), (.07, -.445, 0), (.145, -.40, 0), (.165, -.31, 0), (.185, -.26, 0)], lambda t: .025 - .008 * t, 'brass', n=12, steps=50)
keep(join('armHook', [hk, ball('t', (.189, -.252, 0), .026, 'brass', 14, 10), ball('j', (0, 0, 0), (.038, .038, .046), 'brass', 16, 10)]))
fw = [ring3([(.62, -.05), (.74, -.06), (.76, -.045), (.76, .045), (.74, .06), (.62, .05), (.60, .03), (.60, -.03)], 'brass', 80), ring3([(.0, -.09), (.10, -.09), (.12, -.07), (.12, .07), (.10, .09), (.0, .09)], 'brass', 32)]
fw[0].data.vertices.foreach_get; sharp(fw[0], 30)
for i in range(7):
    a = i / 7 * TAU
    fw.append(tube('sp', [(.08 * S(a), .08 * C(a), 0), (.36 * S(a + .16), .36 * C(a + .16), 0), (.62 * S(a), .62 * C(a), 0)], lambda t: .034 - .012 * S(t * math.pi), 'brass', n=10, steps=14))
fw += [ball('wt', (.0, .52, 0), (.09, .06, .05), 'copper', 18, 12)]
keep(join('flywheel', fw))
fs = []
for z in (-.17, .17): fs += [tube('f', [(-.34, 0, z), (-.10, .55, z), (0, .92, z)], .034, 'iron', n=10, steps=12), tube('f', [(.34, 0, z), (.10, .55, z), (0, .92, z)], .034, 'iron', n=10, steps=12), ball('b', (0, .92, z), (.075, .075, .05), 'brass', 18, 12)]
fs += [box('base', (0, .03, 0), (.95, .06, .55), 'iron', .015)]
keep(join('flystand', fs))
lm = []
for s in (-1, 1):
    lm += [tube('side', [(s * .72, 0, .22), (s * .72, .6, .16), (s * .72, 1.35, -.10), (s * .72, 1.95, -.16)], .034, 'brass', n=10, steps=24), tube('side2', [(s * .72, 0, -.28), (s * .72, .55, -.10), (s * .72, .95, .02)], .028, 'brass', n=10, steps=12), ball('k', (s * .72, 1.99, -.16), .05, 'brass', 16, 12)]
for y, z, r in ((.62, .16, .040), (1.35, -.10, .030), (1.93, -.16, .040), (.22, .10, .055)): lm.append(tube('bar', [(-.74, y, z), (.74, y, z)], r, 'wood' if r > .05 else 'brass', n=14, steps=2))
for k in range(31): lm.append(ball('peg', (-.66 + k * .044, 1.93, -.115), .011, 'brass', 8, 6)); lm.append(ball('peg', (-.66 + k * .044, .62, .205), .011, 'brass', 8, 6))
keep(join('loom', lm))
can = [lathe('cup', [(.0, -.13), (.05, -.13), (.085, -.11), (.095, -.07), (.095, .0), (.10, .005), (.10, .02), (.09, .025), (.0, .022)], 'brass', 28), lathe('cdome', [(.088, .025), (.088, .07), (.07, .115), (.035, .14), (.0, .148)], 'jar', 24), ball('ring', (0, .16, 0), .018, 'brass', 12, 8),
       tube('clip', [(-.05, .10, .0), (-.055, .19, .0), (0, .235, 0), (.055, .19, 0), (.05, .10, 0)], .012, 'brass', n=8, steps=20)] + sweets(0, -.02, 0, .055, .12, 10, .026, [CORAL, MINT, CREAM])
keep(join('canister', can))
wn = [ring3([(.0, -.30), (.34, -.30), (.36, -.28), (.36, -.24), (.34, -.22), (.17, -.22), (.17, .22), (.34, .22), (.36, .24), (.36, .28), (.34, .30), (.0, .30)], 'brass', 48)]
sharp(wn[0], 35)
wn += [tube('cr', [(0, 0, .30), (0, 0, .38), (.16, .10, .40), (.22, .14, .40), (.22, .14, .56)], .020, 'brass', n=10, steps=24)]
keep(join('winch', wn))
ws = [box('b', (0, .03, 0), (1.0, .06, .85), 'brass', .015)]
for z in (-.36, .36): ws.append(tube('l', [(-.30, .05, z), (0, .48, z), (.30, .05, z)], .035, 'brass', n=10, steps=20))
keep(join('winchstand', ws))

bpy.context.view_layer.update()
bake_ao([o for o in out if o.name not in ('glass', 'bulbs', 'jars', 'syrup')], 40, .45)

# ---- The Moon outside: hills, craters and one low sun, baked into the colour.
def ground(x, z):
    d = math.hypot(x, z)
    h = noise.fractal(Vector((x * .045, z * .045, 3.1)), 1.0, 2.1, 5) * 2.6 * sm(9, 34, d)
    h += noise.fractal(Vector((x * .22, z * .22, 7.7)), 1.0, 2.0, 5) * .16 * sm(6.4, 9, d)
    ridge = abs(noise.fractal(Vector((x * .021 + 4, z * .021, 1.3)), 1.0, 2.0, 4))
    h += sm(26, 62, d) * (3.2 + 9.5 * ridge)
    for cx, cz, r in ((-6, -17, 3.4), (7.5, -13.5, 2.2), (2.0, -24, 4.6), (-15, -28, 6.0), (17, -27, 5.2), (11, -40, 7.5), (-3.2, -11.2, 1.1), (5.0, -9.3, .8), (-9.5, -10.5, 1.5)):
        q = math.hypot(x - cx, z - cz) / r
        if q < 1.6: h += r * (.16 * math.exp(-((q - 1) / .22) ** 2) - .26 * (1 - sm(.0, .95, q)))
    return h - .15 - .9 * sm(6.3, 8.5, d) * 0
sun = Vector((-.72, .30, .46)).normalized()
def terr(u, v):
    a = math.pi + (u - .5) * 3.3; r = 6.35 + 78 * v ** 2.1
    x, z = r * S(a), r * C(a) + Z0
    return (x, ground(x, z), z)
land = grid('land', terr, 190, 110, 'land')
norms = [v.normal.copy() for v in land.data.vertices]
def lit(i, p):
    n = norms[i]; n = Vector((n.x, n.z, -n.y))
    if n.y < 0: n = -n
    d = max(0, n.dot(sun)); shade = 1
    for k in range(1, 26): # march toward the sun for long shadows
        q = Vector(p) + sun * (.18 * k * (1 + k * .09))
        if ground(q.x, q.z) > q.y: shade = 0; break
    f = .75 + .35 * noise.fractal(Vector((p[0] * .3, 0, p[2] * .3)), 1.0, 2.0, 4)
    return tuple(c * f for c in (.020 + 1.10 * d * shade, .023 + 1.06 * d * shade, .036 + 1.0 * d * shade))
a = land.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
for i, v in enumerate(land.data.vertices): a.data[i].color = (*lit(i, (v.co.x, v.co.z, -v.co.y)), 1)
keep(land)
rocks = []
for i in range(46):
    a = math.pi + random.uniform(-1.2, 1.2); r = random.uniform(7.6, 26); x, z = r * S(a), r * C(a) + Z0; s = random.uniform(.06, .42) * (1 if r > 12 else .5)
    o = ball('rock', (0, 0, 0), (s, s * .7, s * .9), 'land', 12, 8)
    for v in o.data.vertices: v.co *= 1 + .45 * noise.noise(v.co / s * 1.3 + Vector((i, 0, 0))); v.co += B((x, ground(x, z) + s * .2, z))
    o.data.update(); ns = [v.normal.copy() for v in o.data.vertices]
    c = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for k, n in enumerate(ns): d = max(0, Vector((n.x, n.z, -n.y)).dot(sun)); c.data[k].color = (.02 + .95 * d, .023 + .92 * d, .036 + .87 * d, 1)
    rocks.append(o)
keep(join('rocks', rocks))
finish(out)
path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../docs/play/models/room.glb'))
export(path)
for o in out: print(f'{o.name:10}', sum(len(p.vertices) - 2 for p in o.data.polygons))
print('total', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in out), os.path.getsize(path))
