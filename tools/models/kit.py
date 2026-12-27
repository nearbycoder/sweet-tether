"""Shared modelling helpers. Everything is written in game space: x right,
y up, z toward the camera. Blender's own axes appear only in `B`."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise

TAU = math.tau
def B(p): return Vector((p[0], -p[2], p[1]))

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

MATS = {}
def mat(name):
    if name not in MATS:
        m = bpy.data.materials.new(name); MATS[name] = m
    return MATS[name]

def add(name, verts, faces, material, uvs=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(v) for v in verts], [], faces)
    me.materials.append(mat(material))
    if uvs:
        layer = me.uv_layers.new(name='UVMap')
        for loop in me.loops: layer.data[loop.index].uv = uvs[loop.vertex_index]
    for p in me.polygons: p.use_smooth = smooth
    me.validate(); me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return o

def grid(name, f, nu, nv, material, wrap_u=False, wrap_v=False, caps=False, smooth=True):
    """Surface from f(u, v) with u, v in 0..1; u runs around, v runs along."""
    verts, uvs, faces = [], [], []
    cu, cv = (nu if wrap_u else nu + 1), (nv if wrap_v else nv + 1)
    for j in range(cv):
        for i in range(cu):
            verts.append(f(i / nu, j / nv)); uvs.append((i / nu, j / nv))
    for j in range(nv):
        for i in range(nu):
            a = j * cu + i; b = j * cu + (i + 1) % cu
            c = ((j + 1) % cv) * cu + (i + 1) % cu; d = ((j + 1) % cv) * cu + i
            faces.append((a, b, c, d))
    if caps and wrap_u:
        for j in (0, cv - 1):
            ring = [verts[j * cu + i] for i in range(cu)]
            verts.append(tuple(sum(p[k] for p in ring) / cu for k in range(3))); uvs.append((.5, j / nv))
            c = len(verts) - 1
            for i in range(cu):
                a, b = j * cu + i, j * cu + (i + 1) % cu
                faces.append((a, b, c))
    return add(name, verts, faces, material, uvs, smooth)

def lathe(name, profile, material, n=48, center=(0, 0, 0), wobble=None, smooth_profile=0):
    """Spin a list of (radius, height) about the vertical axis."""
    pts = profile
    for _ in range(smooth_profile):
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            out += [(a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25), (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75)]
        pts = out + [pts[-1]]
    def f(u, v):
        r, h = pts[round(v * (len(pts) - 1))]
        t = u * TAU
        if wobble: r = wobble(r, h, t)
        return (center[0] + r * math.sin(t), center[1] + h, center[2] + r * math.cos(t))
    return grid(name, f, n, len(pts) - 1, material, wrap_u=True)

def catmull(points, t):
    n = len(points) - 1; x = min(max(t, 0), 1) * n; i = min(int(x), n - 1); f = x - i
    p = [points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, n)]]
    return tuple(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3) for a, b, c, d in zip(*p))

def tube(name, points, radius, material, n=16, steps=40, flat=1.0, up=(0, 1, 0), ridges=0, closed=False, caps=True):
    """Sweep a round or flattened section along a smooth path."""
    rad = radius if callable(radius) else (lambda t: radius)
    frames = []
    last = Vector(up)
    for j in range(steps + 1):
        t = j / steps
        a, b = Vector(catmull(points, max(0, t - .004))), Vector(catmull(points, min(1, t + .004)))
        d = (b - a).normalized() if (b - a).length > 1e-9 else Vector((0, 1, 0))
        s = d.cross(last)
        s = s.normalized() if s.length > 1e-6 else d.orthogonal().normalized()
        last = s.cross(d).normalized()
        frames.append((Vector(catmull(points, t)), s, last))
    def f(u, v):
        c, s, w = frames[round(v * steps)]
        r = rad(v); t = u * TAU
        k = 1 + (ridges and .06 * math.cos(ridges * t))
        return tuple(c + s * math.cos(t) * r * k + w * math.sin(t) * r * flat * k)
    return grid(name, f, n, steps, material, wrap_u=True, caps=caps)

def ball(name, center, size, material, seg=32, rings=20):
    sx, sy, sz = size if hasattr(size, '__len__') else (size,) * 3
    def f(u, v):
        t, p = u * TAU, (v - .5) * math.pi * .9999
        return (center[0] + sx * math.cos(p) * math.sin(t), center[1] + sy * math.sin(p), center[2] + sz * math.cos(p) * math.cos(t))
    return grid(name, f, seg, rings, material, wrap_u=True)

def box(name, center, size, material, bevel=.01, segs=3, rot=None):
    x, y, z = (s / 2 for s in size)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    fs = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 3, 7, 4)]
    o = add(name, v, fs, material)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'
        apply(o)
    R = rot or Matrix.Identity(3)
    for vert in o.data.vertices:
        p = R @ Vector((vert.co.x, vert.co.z, -vert.co.y))
        vert.co = B(p + Vector(center))
    sharp(o)
    return o

def sharp(o, angle=40):
    o.data.set_sharp_from_angle(angle=math.radians(angle)) if hasattr(o.data, 'set_sharp_from_angle') else None

def apply(o):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects: x.select_set(False)
    o.select_set(True)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)

def join(name, objects, origin=(0, 0, 0)):
    # Joining fills missing colours with black, so give every part some paint.
    if any('Color' in o.data.color_attributes for o in objects):
        for o in objects:
            if 'Color' not in o.data.color_attributes: paint(o, lambda p: (1, 1, 1))
    for x in bpy.context.selected_objects: x.select_set(False)
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name; o.data.name = name
    set_origin(o, origin)
    return o

def set_origin(o, p):
    d = B(p) - o.location
    o.data.transform(Matrix.Translation(-d)); o.location = B(p)

def melt(name, objects, voxel, material, smooth=8, ratio=None, factor=.5):
    """Fuse overlapping shapes into one soft skin."""
    o = join(name, objects)
    o.data.materials.clear(); o.data.materials.append(mat(material))
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.use_smooth_shade = True
    s = o.modifiers.new('s', 'SMOOTH'); s.iterations = smooth; s.factor = factor
    if ratio: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio
    apply(o)
    return o

def displace(o, f):
    """Move each vertex along its normal by f(game position, game normal)."""
    n = [v.normal.copy() for v in o.data.vertices]
    for v, k in zip(o.data.vertices, n):
        p = (v.co.x, v.co.z, -v.co.y)
        v.co += k * f(p, (k.x, k.z, -k.y))
    o.data.update()

def paint(o, f):
    """Vertex colour from f(game position)."""
    a = o.data.color_attributes.get('Color') or o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(o.data.vertices): a.data[i].color = (*f((v.co.x, v.co.z, -v.co.y)), 1)

def bake_ao(objects, samples=48, distance=.35):
    """Ambient occlusion into a vertex colour, multiplied into any paint."""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.device = 'CPU'
    if s.world is None: s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = distance
    for o in objects:
        a = o.data.color_attributes.get('AO') or o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        o.data.color_attributes.active_color = a
        for x in bpy.context.selected_objects: x.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')

def finish(objects):
    """Pack paint (rgb) and occlusion (alpha) into the one exported colour."""
    for o in objects:
        ca = o.data.color_attributes
        n = len(o.data.vertices)
        ao = [ca['AO'].data[i].color[0] for i in range(n)] if 'AO' in ca else [1] * n
        rgb = [tuple(ca['Color'].data[i].color[:3]) for i in range(n)] if 'Color' in ca else [(1, 1, 1)] * n
        for x in list(ca): ca.remove(x)
        out = ca.new('Color', 'FLOAT_COLOR', 'POINT')
        for i in range(n): out.data[i].color = (*rgb[i], ao[i])
        ca.active_color = out; ca.render_color_index = 0

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
        export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_tangents=False)
