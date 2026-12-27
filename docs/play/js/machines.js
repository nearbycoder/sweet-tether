// The brass: hooks that braid in time with the player's throws, a flywheel, a
// loom, a winch, a lamp. Each appears when it is bought.
import * as T from '../vendor/three.js'
import { K } from './engine.js'
import { taffyMaterial, SliceTexture } from './taffy.js'
import { Strands, rope } from './strands.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const near = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt)
const MOST = 12
const RAIL = new T.CatmullRomCurve3([[-3.3, 2.92, -1.75], [-1.6, 3.02, -1.5], [.2, 3.04, -1.45], [1.7, 3.0, -1.6], [2.6, 2.92, -1.9]].map(p => V(...p)))
const OUT = V(2.62, 1.22, -1.62)

// Give a plain Three.js shape the paint our brass and steel expect.
export function craft(geometry, rgb = [1, 1, 1]) {
  const n = geometry.attributes.position.count, c = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) c.set([...rgb, 1], i * 4)
  geometry.setAttribute('color', new T.BufferAttribute(c, 4))
  return geometry
}
export const lathe = (profile, n = 48) => new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), n)

export class Machines {
  constructor(view) {
    this.view = view; this.s = view.s
    const { room, shop, stage } = view, scene = stage.scene, kit = room.kit
    this.slice = new SliceTexture(); this.material = taffyMaterial(view.noise, this.slice)
    // Hooks are instances: a dozen cost what one does.
    this.hooks = ['armBase', 'armUpper', 'armHook'].map(name => {
      const list = []
      kit[name].updateMatrixWorld(true)
      kit[name].traverse(o => { if (o.isMesh) { const m = new T.InstancedMesh(o.geometry, o.material, MOST); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); list.push(m) } })
      return list
    })
    this.lines = new Strands(3, 72, 10, this.material); scene.add(this.lines.mesh); this.lines.mesh.visible = false
    this.warp = this.threads(scene)
    kit.flywheel.position.set(.42, .93, -2.35); kit.flystand.position.set(.42, 0, -2.35)
    kit.loom.position.set(2.05, 0, -1.15); kit.loom.rotation.y = -.55; kit.loom.scale.setScalar(.82)
    kit.winchstand.position.set(2.2, 0, .55); kit.winch.position.set(2.2, .50, .55)
    kit.winchstand.rotation.y = kit.winch.rotation.y = -.5
    this.coil = new Strands(1, 160, 9, this.material)
    this.coil.set(0, (u, o) => { const a = u * 6.2832 * 9; o[0] = Math.cos(a) * .205; o[1] = Math.sin(a) * .205; o[2] = (u - .5) * .40 }, () => .027, .1, .9); this.coil.done()
    kit.winch.add(this.coil.mesh)
    // The heat lamp comes down over the hook.
    const brass = shop.get('brass'), lamp = this.lamp = new T.Group()
    const shade = new T.Mesh(craft(lathe([[.0, .30], [.05, .30], [.06, .22], [.11, .19], [.20, .10], [.26, .0], [.25, -.004], [.19, .09], [.10, .17], [0, .19]])), brass); shade.castShadow = true
    const pole = new T.Mesh(craft(new T.CylinderGeometry(.012, .012, 3, 8).translate(0, 1.75, 0)), brass)
    this.ember = new T.Mesh(new T.SphereGeometry(.10, 24, 12), new T.MeshBasicMaterial({ color: new T.Color(7, 2.2, .7) })); this.ember.position.y = .06; this.ember.scale.y = .5
    lamp.add(shade, pole, this.ember); lamp.position.set(.42, 4.4, .02); lamp.visible = false; scene.add(lamp)
    this.warm = new T.PointLight('#ff7a30', 0, 2.6, 1.8); this.warm.position.set(.42, 1.9, .2); scene.add(this.warm)
    stage.mirrors[0].hidden.push(lamp)
    // What hangs outside the hatch.
    this.rope = null; this.thick = 0
    this.kicks = []; this.turn = 0; this.cheer = 0; this.show = {}
    this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.one = V(1, 1, 1)
  }
  threads(scene) {
    const g = new T.BufferGeometry(), n = 31, p = new Float32Array(n * 2 * 3)
    for (let i = 0; i < n; i++) { p.set([-.66 + i * .044, 1.93, -.10], i * 6); p.set([-.66 + i * .044, .62, .21], i * 6 + 3) }
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: new T.Color(1.2, .8, .62), transparent: true, opacity: .6 }))
    this.view.room.kit.loom.add(m)
    return m
  }
  kick() { this.kicks.unshift(this.view.time); this.kicks.length = Math.min(4, this.kicks.length) }
  signal(kind) { if (kind === K.SIG_WHISTLE) this.whistle = 1 }
  rebuildRope(ply) {
    const r = .030 + .028 * Math.log2(1 + ply) / 3
    if (Math.abs(r - this.thick) < .003) return
    this.thick = r
    if (this.rope) { this.view.stage.scene.remove(this.rope.mesh); this.rope.geometry.dispose() }
    const path = new T.CatmullRomCurve3([[2.55, .70, -1.45], [2.72, 1.02, -1.62], [3.02, 1.04, -2.1], [3.7, 1.3, -3.4], [5.4, 3.2, -8], [7.5, 7, -22], [8.9, 13.5, -62]].map(p => V(...p)))
    const c = V()
    this.rope = rope(this.material, (u, o) => { path.getPoint(Math.pow(u, 1.6), c); o[0] = c.x; o[1] = c.y; o[2] = c.z }, u => r * (1 - .35 * u) + u * .10, clamp(2.6 / r, 16, 40), 520, 9)
    this.view.stage.scene.add(this.rope.mesh)
    this.view.stage.mirrors[1].hidden.push(this.rope.mesh)
  }
  // How far hook i has swung, following each throw down the line.
  swing(i, t) {
    let v = 0
    for (const k of this.kicks) { const a = t - k - i * .055; if (a > 0 && a < .9) v += Math.sin(Math.min(1, a / .32) * Math.PI) * Math.exp(-a * 1.2) }
    return v
  }
  update(dt) {
    const { s, view } = this, t = view.time, kit = view.room.kit, own = i => s.book.own[i] === 1, home = view.mode === 'inside' || view.mode === 'duet'
    const n = home ? Math.min(MOST - 1, s.tune.arms) : 0, tm = this.material.userData.uniforms
    this.slice.set(view.cells())
    tm.uFolds.value = 5; tm.uHeat.value = .5; tm.uGloss.value = .7; tm.uLamp.value.set(-.6, 2.6, .4); tm.uLampColor.value.setRGB(3.4, 2.5, 1.8)
    kit.rail.visible = n > 0
    for (const l of this.hooks) for (const m of l) m.count = n
    this.shown = near(this.shown ?? n, n, 2.5, dt)
    this.cheer = Math.max(0, this.cheer - dt * 1.4)
    const beat = s.arm_beat, lines = Math.min(3, n), tips = []
    if (n) {
      const gap = 1 / Math.max(n, 3.5), first = n < 4 ? .5 - gap * (n - 1) / 2 : .5 * gap
      for (let i = 0; i < n; i++) {
        const c = RAIL.getPoint(clamp(first + i * gap, 0, 1)), arrive = clamp((this.shown - i + .5) * 2)
        const w = this.swing(i, t), a = Math.sin(beat * 2.1 - i * 1.05) * .16 + w * .75, b = Math.sin(beat * 2.1 - i * 1.05 - .8) * .22 - w * 1.0
        c.y += (1 - arrive) * 1.6
        this.put(0, i, c, 0)
        const p = c.clone().add(V(0, -.07, 0)); this.put(1, i, p, a)
        const e = p.clone().add(V(Math.sin(a) * .42, -Math.cos(a) * .42, 0)); this.put(2, i, e, b)
        const hx = .06, hy = -.42; tips.push(V(e.x + hx * Math.cos(b) - hy * Math.sin(b), e.y + hx * Math.sin(b) + hy * Math.cos(b), c.z))
      }
      for (const l of this.hooks) for (const m of l) m.instanceMatrix.needsUpdate = true
      // Each strand hangs over every third hook, so the three lines plait.
      for (let j = 0; j < 3; j++) {
        if (j >= lines) { this.lines.hide(j); continue }
        const pts = [V(-3.25 + j * .1, 1.95 - j * .14, -1.9)]
        for (let i = j; i < n; i += lines) {
          if (i > j) { const a = tips[i - lines], b = tips[i], sag = .34 + .10 * Math.sin(beat * 2.1 - i) + .08 * Math.min(2, b.x - a.x); pts.push(V((a.x + b.x) / 2, Math.min(a.y, b.y) - sag, (a.z + b.z) / 2 + .17 * (j - 1) + .1)) }
          pts.push(tips[i].clone().add(V(0, .035, (j - 1) * .02)))
        }
        const last = pts.at(-1); pts.push(V((last.x + OUT.x) / 2, Math.min(last.y, OUT.y) - .1, -1.4 + .1 * j), OUT)
        const curve = new T.CatmullRomCurve3(pts, false, 'centripetal'), c = V(), fat = .050 + .012 * Math.sin(beat * 4.2 + j)
        this.lines.set(j, (u, o) => { curve.getPoint(u, c); o[0] = c.x; o[1] = c.y; o[2] = c.z }, u => fat * (1 + .22 * Math.sin(u * 40 - beat * 5)) * (.5 + .5 * Math.min(1, u * 8)) * (1 - .35 * u), j / 3, (j + 1) / 3, .72)
      }
      this.lines.done()
    }
    this.lines.mesh.visible = n > 0
    const fly = own(K.FLYWHEEL) && home
    kit.flywheel.visible = kit.flystand.visible = fly
    this.turn -= dt * (.35 + 9 * s.spin); kit.flywheel.rotation.z = this.turn
    kit.loom.visible = own(K.LOOM) && home
    this.warp.position.z = Math.sin(beat * 6) * .012
    kit.winch.visible = kit.winchstand.visible = own(K.WINCH) && home
    this.reel = near(this.reel ?? 0, s.fly_time < 1 ? 7 : .3, 5, dt); kit.winch.rotation.z -= dt * this.reel
    const lamp = own(K.HEAT_LAMP) && home
    this.down = near(this.down ?? (lamp ? 1 : 0), lamp ? 1 : 0, 2, dt)
    this.lamp.visible = this.down > .02; this.lamp.position.y = 4.4 - 2.25 * this.down
    const heat = lamp && s.hands.mode === 1 && s.hands.stretch < .35 && s.skein.heat < .5 ? 1 : .25
    this.warmth = near(this.warmth ?? 0, heat * this.down, 5, dt)
    this.warm.intensity = 5 * this.warmth; this.ember.material.color.setRGB(1.5 + 9 * this.warmth, .5 + 3 * this.warmth, .2 + .8 * this.warmth)
    this.rebuildRope(view.engine.wasm.game_ply(view.engine.game)); this.rope.mesh.visible = home && s.book.rope > 1
  }
  put(part, i, p, angle) {
    this.q.setFromAxisAngle(V(0, 0, 1), angle); this.m.compose(p, this.q, this.one)
    for (const m of this.hooks[part]) m.setMatrixAt(i, this.m)
  }
}
