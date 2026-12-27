// Odile. Her parts come from tools/models/odile.py; everything she does is
// worked out here from where the taffy is: she leans against its weight, takes
// small planted steps, reaches with two-bone arms, and her hair arrives late.
import * as T from '../vendor/three.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
const DOWN = V(0, -1, 0), Z = V(0, 0, 1), REACH = .28

class Spring {
  constructor(x = 0, k = 120, d = 14) { this.x = x; this.v = 0; this.k = k; this.d = d }
  to(target, dt) {
    for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n--;) { this.v += ((target - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h }
    return this.x
  }
}

export class Performer {
  // opts: scale, yaw toward the work, and which side of the hook to stand on
  constructor(gltf, workshop, opts = {}) {
    this.o = { side: 1, turn: 0.72, shoulder: [0.165, 1.075, 0], upper: 0.235, fore: 0.205, stand: 0.50, waist: 0.80, hem: 0.24, chest: 1.0, head: 1.17, face: { y: 1.226, w: 0.052 }, bow: [0, 0.80, -0.205], ...opts }
    workshop.dress(gltf)
    const parts = this.parts = {}
    for (const c of [...gltf.children]) parts[c.name] = c
    this.root = new T.Group()
    this.yaw = new T.Group()
    this.root.add(this.yaw)
    // The body bends: hem, waist and chest, weighted by height.
    this.bones = ['hem', 'waist', 'chest'].map(() => new T.Bone())
    const pivot = [V(0, this.o.hem, 0), V(0, this.o.waist, 0), V(0, this.o.chest, 0)]
    this.pivot = pivot
    this.bones.forEach((b, i) => { b.position.copy(pivot[i]); this.yaw.add(b) })
    this.yaw.updateMatrixWorld(true)
    const skeleton = new T.Skeleton(this.bones)
    parts.body.updateMatrixWorld(true)
    const meshes = []
    parts.body.traverse(m => { if (m.isMesh) meshes.push(m) })
    meshes.forEach(m => this.skin(m, skeleton))
    this.head = new T.Group(); this.head.position.set(0, this.o.head, 0)
    this.yaw.add(this.head)
    const lift = V(0, -this.o.head, 0)
    for (const n of ['head', 'eyeL', 'eyeR', 'lashL', 'lashR', 'browL', 'browR', 'hair', 'pin', 'scarf']) if (parts[n]) { parts[n].position.add(lift); parts[n].userData.home = parts[n].position.clone(); this.head.add(parts[n]) }
    this.arms = ['L', 'R'].map((n, i) => {
      const s = i ? -1 : 1
      const arm = { s, sleeve: parts['sleeve' + n], fore: parts['fore' + n], mitt: parts['mitt' + n], shoulder: V(this.o.shoulder[0] * s, this.o.shoulder[1], this.o.shoulder[2]) }
      this.root.parent
      return arm
    })
    this.limbs = new T.Group()
    for (const a of this.arms) this.limbs.add(a.sleeve, a.fore, a.mitt)
    this.feet = ['L', 'R'].map((n, i) => { const o = parts['boot' + n]; this.limbs.add(o); return { o, s: i ? -1 : 1, x: 0, z: 0, from: 0, t: 1, lift: 0 } })
    if (parts.bow) { parts.bow.position.set(...this.o.bow); this.bowHome = V(...this.o.bow); this.yaw.add(parts.bow, parts.tailL, parts.tailR) }
    this.x = new Spring(-1, 150, 21); this.lean = new Spring(0, 90, 13); this.dip = new Spring(0, 130, 13)
    this.hairX = new Spring(0, 95, 7); this.hairY = new Spring(0, 160, 9); this.nod = new Spring(0, 80, 12); this.look = new Spring(0, 60, 12)
    this.tail = new Spring(0, 50, 5)
    this.mood = { effort: 0, joy: 0, shock: 0, blink: 0, talk: 0 }
    this.blinkAt = 2
    this.mouth()
    this.group = new T.Group(); this.group.add(this.root, this.limbs)
    this.time = 0; this.placed = false
  }
  skin(m, skeleton) {
    const g = m.geometry, p = g.attributes.position, idx = new Uint16Array(p.count * 4), w = new Float32Array(p.count * 4)
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), { hem, waist, chest } = this.o
      const a = y < waist ? smooth(hem - .02, waist, y) : 1, b = smooth(waist - .02, chest + .02, y)
      idx.set([0, 1, 2, 0], i * 4)
      w.set([(1 - a), a * (1 - b), a * b, 0], i * 4)
    }
    g.setAttribute('skinIndex', new T.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(w, 4))
    const s = new T.SkinnedMesh(g, m.material)
    s.castShadow = s.receiveShadow = true; s.frustumCulled = false
    this.yaw.add(s); s.updateMatrixWorld(true); s.bind(skeleton)
    if (m.parent) m.parent.remove(m)
  }
  // The mouth is a small patch of rows laid over the face and reshaped live.
  mouth() {
    const nx = 17, ny = 7, { y: my } = this.o.face, head = this.parts.head
    this.head.updateMatrixWorld(true)
    // The front of the face, as flat triangles. Casting a ray for every point
    // of the mouth took half a second.
    const toLocal = this.head.matrixWorld.clone().invert(), tris = [], [A, B, C] = [V(), V(), V()], cy = my - this.o.head
    head.traverse(o => {
      if (!o.isMesh) return
      const m = toLocal.clone().multiply(o.matrixWorld), p = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : p.count
      for (let i = 0; i < n; i += 3) {
        [A, B, C].forEach((v, k) => v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(m))
        const lx = Math.min(A.x, B.x, C.x), hx = Math.max(A.x, B.x, C.x), ly = Math.min(A.y, B.y, C.y), hy = Math.max(A.y, B.y, C.y), d = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y)
        if (Math.max(A.z, B.z, C.z) > 0 && lx < .12 && hx > -.12 && ly < cy + .08 && hy > cy - .09 && Math.abs(d) > 1e-12) tris.push([lx, hx, ly, hy, A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, d])
      }
    })
    const cast = (x, y) => {
      let z = -1
      for (const [lx, hx, ly, hy, ax, ay, az, bx, by, bz, qx, qy, qz, d] of tris) if (x >= lx && x <= hx && y >= ly && y <= hy) {
        const u = ((by - qy) * (x - qx) + (qx - bx) * (y - qy)) / d, v = ((qy - ay) * (x - qx) + (ax - qx) * (y - qy)) / d, w = 1 - u - v
        if (u > -1e-6 && v > -1e-6 && w > -1e-6) z = Math.max(z, u * az + v * bz + w * qz)
      }
      return z > 0 ? z : .12
    }
    // Looked up every 4 mm and smoothed between, or the skin shows through the mouth.
    const zs = {}, at = (i, j) => zs[i * 1000 + j] ??= cast(i / 250, j / 250)
    this.faceZ = (x, y) => {
      const i = Math.floor(x * 250), j = Math.floor(y * 250), u = x * 250 - i, v = y * 250 - j
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    }
    const g = new T.BufferGeometry(), index = []
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1) }
    g.setIndex(index)
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(nx * ny * 3), 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nx * ny * 3).map((_, i) => i % 3 === 2 ? 1 : 0), 3))
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(nx * ny * 3), 3).setUsage(T.DynamicDrawUsage))
    this.lips = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: T.DoubleSide }))
    this.lips.frustumCulled = false
    this.head.add(this.lips)
    this.mouthGrid = { nx, ny, my: my - this.o.head }
    // Fill the surface lookup before anything moves.
    for (let x = -.10; x <= .10; x += .004) for (let y = -.07; y <= .06; y += .004) this.faceZ(x, y + this.mouthGrid.my)
  }
  shapeMouth(open, wide, curl, teeth) {
    const { nx, ny, my } = this.mouthGrid, p = this.lips.geometry.attributes.position, c = this.lips.geometry.attributes.color
    const w = this.o.face.w * wide
    for (let i = 0; i < nx; i++) {
      const u = i / (nx - 1) * 2 - 1, x = u * w, arch = Math.sqrt(Math.max(0, 1 - u * u))
      const mid = my + curl * .020 * (u * u - .35)
      const top = mid + arch * (.0016 + open * .010), low = mid - arch * (.0022 + open * .036)
      const rows = [top + .0018 * arch, top, top - (top - low) * .30, top - (top - low) * .34, low + (top - low) * .24, low, low - .0026 * arch]
      for (let j = 0; j < ny; j++) {
        const y = rows[j], k = j * nx + i
        const deep = j > 0 && j < ny - 1 ? .0014 : .0024
        p.setXYZ(k, x, y, this.faceZ(x, y) + deep)
        const lip = j === 0 || j === ny - 1
        if (lip) c.setXYZ(k, .20, .055, .040)
        else if (j <= 2) c.setXYZ(k, .05 + .80 * teeth, .02 + .74 * teeth, .02 + .62 * teeth)
        else if (j === 3) c.setXYZ(k, .045, .008, .008)
        else c.setXYZ(k, .30 * open + .05, .045 * open + .01, .04 * open + .01)
      }
    }
    p.needsUpdate = c.needsUpdate = true
  }
  react(kind) { this.mood[kind] = 1 }
  // hand: where the free end of the taffy is. pull: 0..1 effort. dir: along the taffy toward the hook.
  update(dt, hand, pull, state = {}) {
    dt = Math.min(dt, .05)
    this.time += dt
    const { side, stand } = this.o, t = this.time, m = this.mood
    const lead = side * hand.x
    const reachUp = clamp((hand.y - 1.25) / .9)
    // Against a taut skein she sits back; to throw it she steps in and rises.
    // Near the hook her arms are out in front; at full stretch they are at her chest.
    const near = clamp((lead + 1.45) / 1.8)
    const lean = clamp(.40 * pull - .27 * near * near - .10 * reachUp, -.34, .42)
    this.lean.to(lean, dt)
    this.x.to(lead - .40 - (stand - .06) * near - .10 * pull, dt)
    if (!this.placed) { this.x.x = lead - stand; this.placed = true; for (const f of this.feet) f.x = this.x.x * side }
    const breathe = Math.sin(t * 1.9) * .006
    this.dip.to(-.055 * pull + .05 * reachUp, dt)
    const rx = this.x.x * side, z = state.z ?? .02
    // Moon gravity: a quick step is a small hop.
    this.hop = (this.hop ?? 0) + (Math.min(.06, Math.abs(this.x.v) * .012) - (this.hop ?? 0)) * Math.min(1, dt * 14)
    this.root.position.set(rx, this.hop, z)
    const yaw = side * (Math.PI / 2 - this.o.turn)
    this.yaw.rotation.y = yaw
    const tilt = new T.Quaternion().setFromAxisAngle(Z, this.lean.x * side)
    const undo = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -yaw), redo = undo.clone().invert()
    const local = tilt.clone().premultiply(undo).multiply(redo)
    const half = new T.Quaternion().slerp(local, .5)
    const [hem, waist, chest] = this.bones
    const sway = clamp(this.x.v * side * -.05, -.10, .10)
    const shove = V(-Math.sin(this.lean.x) * side * .16, 0, 0).applyQuaternion(undo)
    const drag = V(sway, 0, 0).applyQuaternion(undo)
    waist.position.copy(this.pivot[1]).add(shove).y += this.dip.x + breathe * .4
    hem.position.copy(this.pivot[0]).add(drag).y += this.dip.x * .25 + Math.abs(sway) * .06
    hem.quaternion.setFromAxisAngle(Z, sway * 1.1).premultiply(undo).multiply(redo)
    waist.quaternion.copy(half)
    chest.quaternion.copy(local)
    const up = this.pivot[2].clone().sub(this.pivot[1]).applyQuaternion(half)
    chest.position.copy(waist.position).add(up).y += breathe
    // The head stays level and watches the work.
    const neck = V(0, this.o.head - this.o.chest, 0).applyQuaternion(local).add(chest.position)
    this.head.position.copy(neck)
    this.look.to((state.lookX ?? 0) - .20 * reachUp * side, dt); this.nod.to((state.lookY ?? 0) + .05 - .16 * pull + .25 * reachUp, dt)
    this.head.quaternion.setFromEuler(new T.Euler(-this.nod.x * .7, this.look.x + Math.sin(t * .7) * .03, (this.lean.x * .45 + Math.sin(t * 1.1) * .015) * side, 'YXZ'))
    // Hair, pin and bow trail behind.
    const hx = this.hairX.to(clamp(-(this.x.v * .055 + this.lean.v * .10) * side, -.3, .3), dt), hy = this.hairY.to(clamp(-this.dip.v * .16 - breathe, -.12, .12), dt)
    for (const n of ['hair', 'pin', 'scarf']) if (this.parts[n]) {
      const o = this.parts[n]
      o.rotation.set(0, 0, 0); o.quaternion.setFromAxisAngle(Z, hx * .55).premultiply(undo).multiply(redo)
      o.scale.set(1 - hy * .35, 1 + hy * .8, 1 - hy * .35)
    }
    if (this.parts.bow) {
      const at = this.bowHome.clone().sub(this.pivot[1]).applyQuaternion(half).add(waist.position)
      for (const n of ['bow', 'tailL', 'tailR']) { this.parts[n].position.copy(at); this.parts[n].quaternion.copy(half) }
      const sw = this.tail.to(clamp(this.x.v * .35, -.7, .7), dt)
      this.parts.tailL.rotateX(-.12 - sw * .5 + Math.sin(t * 2.1) * .02); this.parts.tailR.rotateX(-.10 - sw * .6 + Math.sin(t * 1.8 + 1) * .02)
    }
    this.root.updateMatrixWorld(true)
    this.reach(hand, state, chest)
    if (state.hang) this.dangle(dt, state.hang); else this.walk(dt, rx, z, pull)
    this.express(dt, pull, state)
  }
  reach(hand, state, chest) {
    const { upper, fore, side } = this.o
    const toHook = state.dir ?? V(side, .2, 0)
    this.group.updateWorldMatrix(true, false); const local = this.group.matrixWorld.clone().invert().multiply(chest.matrixWorld)
    for (const a of this.arms) {
      const S = a.shoulder.clone().sub(this.pivot[2]).applyMatrix4(local)
      // One mitten ahead of the other, wrapped around the taffy.
      const front = a.s * side > 0 ? 0 : 1
      let grip = V(hand.x, hand.y, .02).addScaledVector(toHook, front ? .03 : -.085)
      grip.z += front ? .045 : -.02
      if (state.grips?.[a.s > 0 ? 0 : 1]) grip = state.grips[a.s > 0 ? 0 : 1]
      const palm = .115
      const d = grip.clone().sub(S), far = d.length()
      const wrist = grip.clone().addScaledVector(d.normalize(), -palm)
      let D = wrist.distanceTo(S)
      const k = clamp(D / ((upper + fore) * .985), 1, 1.42), U = upper * k, F = fore * k
      D = Math.min(D, (U + F) * .9999)
      const along = wrist.clone().sub(S).normalize()
      const c = (U * U + D * D - F * F) / (2 * U * D), s = Math.sqrt(Math.max(0, 1 - c * c))
      const hint = V(-side * .35, -1, a.s * side * -.55); hint.addScaledVector(along, -hint.dot(along)).normalize()
      const E = S.clone().addScaledVector(along, U * c).addScaledVector(hint, U * s)
      const aim = (o, from, to, scale) => { o.position.copy(from); o.quaternion.setFromUnitVectors(DOWN, to.clone().sub(from).normalize()); o.scale.set(1 / Math.sqrt(scale), scale, 1 / Math.sqrt(scale)) }
      aim(a.sleeve, S, E, k)
      aim(a.fore, E, S.clone().addScaledVector(along, D), k)
      // Out of reach, she lets it fly.
      const at = S.clone().addScaledVector(along, D)
      aim(a.mitt, at, D < wrist.distanceTo(S) - .02 ? at.clone().add(along) : grip, 1)
      a.mitt.rotateY((a.s > 0 ? -1 : 1) * 1.1 * side)
    }
  }
  // Off the ground: boots trail, knees loose.
  dangle(dt, hang) {
    this.trail ??= [new Spring(0, 46, 5), new Spring(0, 38, 4.4)]
    this.feet.forEach((f, i) => {
      const a = this.trail[i].to(hang.swing + (i ? 1 : -1) * (.10 + hang.kick), dt), s = this.o.side
      f.o.position.set(this.root.position.x + s * a * .34 + f.s * .02, .10 + Math.abs(a) * .10, f.s * .085); f.o.rotation.set(0, this.yaw.rotation.y, 0); f.o.rotateX(.45 - a * s * .9); f.x = f.o.position.x
    })
  }
  walk(dt, rx, z, pull) {
    const { side } = this.o
    for (const [i, f] of this.feet.entries()) {
      // A wide stance under load: one boot braced toward the hook.
      const near = f.s * side > 0 ? 1 : -1
      const want = rx + side * (near * (.10 + .07 * pull) + .04 * pull) * (this.o.stance ?? 1), other = this.feet[1 - i]
      const off = want - f.x
      if (f.t >= 1 && (other.t > .55 && Math.abs(off) > .11 || Math.abs(off) > .22)) { f.t = 0; f.from = f.x }
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / (Math.abs(off) > .4 ? .13 : .19))
        const e = f.t * f.t * (3 - 2 * f.t)
        f.x = f.from + (want - f.from) * e; f.lift = Math.sin(f.t * Math.PI) * .055
        if (f.t >= 1) this.onStep?.()
      } else f.lift = 0
      // However fast she backs away, both boots stay under the skirt.
      const far = clamp(f.x - rx, -REACH, REACH); if (rx + far !== f.x) { f.from += rx + far - f.x; f.x = rx + far }
      f.o.position.set(f.x, f.lift, z + (near > 0 ? -.07 : .12))
      f.o.rotation.set(0, this.yaw.rotation.y - side * near * .16, 0)
      f.o.rotateX(f.lift * 4)
      if (this.o.stance) f.o.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(Z, (f.x - rx) * .9))
    }
  }
  express(dt, pull, state) {
    const m = this.mood, P = this.parts
    m.joy = Math.max(0, m.joy - dt * .85); m.shock = Math.max(0, m.shock - dt * 1.1)
    m.effort += (smooth(.25, .95, pull) * (state.strain ?? 1) - m.effort) * Math.min(1, dt * 9)
    this.blinkAt -= dt
    if (this.blinkAt < 0) { m.blink = 1; this.blinkAt = 1.8 + Math.random() * 3.6 }
    m.blink = Math.max(0, m.blink - dt * 7.5)
    const joy = smooth(0, .5, m.joy), shock = smooth(0, .5, m.shock), e = m.effort * (1 - joy)
    const talk = state.talk ? .5 + .5 * Math.sin(this.time * 17) * Math.sin(this.time * 7.3 + 1) : 0
    const lids = clamp(1 - Math.sin(clamp(m.blink) * Math.PI) - .42 * e - .78 * joy + .25 * shock, .10, 1.25)
    for (const s of ['L', 'R']) {
      const k = s === 'L' ? 1 : -1, brow = P['brow' + s]
      P['eye' + s].scale.set(1 + .15 * joy, lids, 1)
      P['lash' + s].position.copy(P['lash' + s].userData.home).y -= (1 - Math.min(1, lids)) * .017
      brow.position.copy(brow.userData.home); brow.position.y += .012 * shock + .009 * joy - .010 * e + talk * .003; brow.position.z += .002
      brow.rotation.z = k * (-.10 - .30 * e * -1 - .22 * joy - .30 * shock) * 1
    }
    this.shapeMouth(clamp(.05 + .22 * e + .85 * joy + .6 * shock + .55 * talk), 1 + .12 * e + .22 * joy - .38 * shock - .15 * talk, 1.0 - 1.1 * e + .5 * joy - .9 * shock, clamp(.2 + .75 * e + .6 * joy - shock))
  }
}
