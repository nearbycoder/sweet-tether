// The picture. Reads the simulation's state each frame and never changes it.
import * as T from '../vendor/three.js'
import { K } from './engine.js'
import { COLOURS } from './colours.js'
import { Stage, noiseTexture } from './stage.js'
import { taffyMaterial, Skein, SliceTexture } from './taffy.js'
import { Workshop } from './materials.js'
import { Performer } from './odile.js'
import { Room } from './room.js'
import { Strands, rope } from './strands.js'
import { Machines } from './machines.js'
import { Places } from './places.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
const near = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt)

export class View {
  static async make(canvas, engine, tier, progress = () => {}) {
    const loader = new T.GLTFLoader(), names = ['room', 'odile'], got = {}
    const load = name => new Promise((yes, no) => loader.load(new URL(`../models/${name}.glb`, import.meta.url).href, yes, e => { got[name] = e.loaded; progress(Object.values(got).reduce((a, b) => a + b, 0)) }, no))
    const [room, odile] = await Promise.all(names.map(load))
    return new View(canvas, engine, tier, room.scene, odile.scene, load)
  }
  constructor(canvas, engine, tier, room, odile, load) {
    this.engine = engine; this.s = engine.state; this.load = load
    const stage = this.stage = new Stage(canvas, tier), scene = stage.scene
    const noise = this.noise = noiseTexture()
    this.shop = new Workshop(noise); this.textures = new T.TextureLoader()
    this.room = new Room(stage, this.shop, room, this.textures)
    this.inside = new T.Group(); scene.add(this.inside)
    this.odile = new Performer(odile, this.shop); scene.add(this.odile.group)
    this.slice = new SliceTexture(); this.lastSlice = new SliceTexture()
    this.taffy = taffyMaterial(noise, this.slice); this.flying = taffyMaterial(noise, this.lastSlice)
    this.skein = new Skein(engine, 0, this.taffy); this.tail = new Skein(engine, 1, this.flying)
    scene.add(this.skein.mesh, this.tail.mesh)
    this.machines = new Machines(this)
    this.sparks()
    this.places = new Places(this)
    this.free = { left: 0, right: 0, top: 0, bottom: 0 }
    this.calm = false; this.flash = true
    this.shake = 0; this.gleam = 0; this.time = 0; this.talking = ''
    this.look = { x: 0, y: 0 }
    this.eye = V(); this.aim = V(); this.fov = 32; this.placed = false
    stage.onResize = () => this.placed = false
    this.ropeRadius = 0
  }
  // Parts of the page the interface covers, in CSS pixels.
  layout(free) { this.free = { ...this.free, ...free }; this.placed = false }
  // Metres of taffy for one CSS pixel, for a comfortable drag.
  perPixel() {
    const w = innerWidth - this.free.left - this.free.right, h = innerHeight - this.free.top - this.free.bottom
    return 2.75 / clamp(Math.min(w, h * 1.5) * .52, 150, 430)
  }
  shots() {
    const w = Math.max(80, innerWidth - this.free.left - this.free.right), h = Math.max(80, innerHeight - this.free.top - this.free.bottom), tall = w / h < .95
    const far = this.s.tune.arms > 2 ? .35 : 0, long = this.s.tune.reach - 2.5
    return {
      inside: { fov: tall ? 38 : 30, aim: [(tall ? -.60 : -.24) - long * .7, tall ? 1.22 : 1.20 + far * .25, 0], from: [tall ? .10 : .03, tall ? .13 : .06, 1], wide: (tall ? 3.72 : 4.2) + long * 1.9, high: tall ? 2.6 : 2.62 + far * .8 },
      ...this.places?.shots(tall),
    }
  }
  camera(dt) {
    const st = this.stage, cam = st.camera, W = innerWidth, H = innerHeight, f = this.free
    const w = Math.max(80, W - f.left - f.right), h = Math.max(80, H - f.top - f.bottom)
    const shot = this.shots()[this.mode ?? 'inside'] ?? this.shots().inside
    const half = Math.tan(shot.fov * Math.PI / 360)
    // Far enough back that what matters fits the part of the page left free.
    const d = shot.far ?? Math.max(shot.high / (2 * half) * (H / h), shot.wide / (2 * half * (W / H)) * (W / w))
    const from = V(...shot.from).normalize()
    const aim = V(...shot.aim), eye = aim.clone().addScaledVector(from, d)
    const k = this.placed && !shot.cut ? dt : 9
    const rate = shot.rate ?? 2.6
    this.aim.set(near(this.aim.x, aim.x, rate, k), near(this.aim.y, aim.y, rate, k), near(this.aim.z, aim.z, rate, k))
    this.eye.set(near(this.eye.x, eye.x, rate, k), near(this.eye.y, eye.y, rate, k), near(this.eye.z, eye.z, rate, k))
    this.fov = near(this.fov, shot.fov, rate, k); this.placed = true
    const t = this.time, sway = this.calm ? 0 : 1
    this.shake = Math.max(0, this.shake - dt * 3)
    const q = this.shake * this.shake * .05 * sway
    cam.position.copy(this.eye).add(V(Math.sin(t * .31) * .035 * sway + (Math.random() - .5) * q, Math.sin(t * .23 + 1) * .022 * sway + (Math.random() - .5) * q, 0))
    cam.fov = this.fov; cam.lookAt(this.aim)
    if (shot.roll) cam.rotateZ(shot.roll)
    cam.setViewOffset(W, H, (f.right - f.left) / 2, (f.bottom - f.top) / 2, W, H)
    cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  }
  // Where a point of the scene is on the page.
  project(x, y, z = 0) {
    const p = V(x, y, z).project(this.stage.camera)
    return [(p.x * .5 + .5) * innerWidth, (-p.y * .5 + .5) * innerHeight]
  }
  sparks() {
    const n = this.sparkCount = 260, g = new T.BufferGeometry()
    this.spark = { at: 0, p: new Float32Array(n * 3), v: new Float32Array(n * 3), c: new Float32Array(n * 4), life: new Float32Array(n), fall: new Float32Array(n) }
    g.setAttribute('position', new T.BufferAttribute(this.spark.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('tint', new T.BufferAttribute(this.spark.c, 4).setUsage(T.DynamicDrawUsage))
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { h: { value: 900 } },
      vertexShader: `attribute vec4 tint; varying vec4 c; uniform float h; void main(){ c=tint; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(40.,h*.026*(.4+tint.a)/max(-p.z,.01)); }`,
      fragmentShader: `varying vec4 c; void main(){ vec2 q=gl_PointCoord-.5; float d=exp(-dot(q,q)*22.)*c.a; gl_FragColor=vec4(c.rgb*d,d*.35); }` })
    this.sparkMesh = new T.Points(g, m); this.sparkMesh.frustumCulled = false; this.sparkMesh.renderOrder = 8; this.stage.scene.add(this.sparkMesh)
    this.stage.mirrors.forEach(x => x.hidden.push(this.sparkMesh))
  }
  burst(x, y, z, count, colours, speed = 1, fall = 1.2) {
    const s = this.spark; if (this.calm) count = Math.ceil(count / 3)
    for (let i = 0; i < count; i++) {
      const k = s.at = (s.at + 1) % this.sparkCount, a = Math.random() * 6.28, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), sp = speed * (.3 + Math.random())
      s.p.set([x + Math.cos(a) * .04, y + u * .04, z], k * 3); s.v.set([Math.cos(a) * r * sp, u * sp + .5 * speed, Math.sin(a) * r * sp * .7], k * 3)
      const c = colours[Math.random() * colours.length | 0], b = 1.4 + Math.random() * 1.6
      s.c.set([c[0] * b, c[1] * b, c[2] * b, 1], k * 4); s.life[k] = .5 + Math.random() * .7; s.fall[k] = fall
    }
  }
  moveSparks(dt) {
    const s = this.spark
    for (let i = 0; i < this.sparkCount; i++) if (s.life[i] > 0) {
      s.life[i] -= dt; s.v[i * 3 + 1] -= s.fall[i] * dt
      for (let k = 0; k < 3; k++) { s.v[i * 3 + k] *= Math.exp(-1.2 * dt); s.p[i * 3 + k] += s.v[i * 3 + k] * dt }
      s.c[i * 4 + 3] = clamp(s.life[i] * 2.2)
    } else s.c[i * 4 + 3] = 0
    this.sparkMesh.geometry.attributes.position.needsUpdate = this.sparkMesh.geometry.attributes.tint.needsUpdate = true
    this.sparkMesh.material.uniforms.h.value = this.stage.height
  }
  cells() {
    // Never more than a dozen bands: finer ones would blur into one dull grey.
    // The strands drawn over them do the counting.
    const n = this.s.slice.count, m = Math.min(n, 12), list = []
    for (let i = 0; i < m; i++) list.push(COLOURS[this.s.slice.cells[m === n ? i : Math.floor((i + (i * .618 + .3) % 1) * n / m)]] ?? COLOURS[0])
    return list
  }
  // Every colour in the recipe, for the rope and for work done out on it.
  blend() {
    const r = this.s.book.recipe, list = r.base ? [COLOURS[r.base], COLOURS[8]] : [COLOURS[0], COLOURS[8], COLOURS[9]]
    for (let i = 0; i < this.s.tune.slots; i++) if (r.stripes[i] < 8) list.push(COLOURS[r.stripes[i]])
    return list
  }
  // The simulation says what just happened.
  signal(kind, value, x, y) {
    const S = this.s, own = this.cells().filter((_, i) => i % 3 === 0)
    if (kind === K.SIG_PERFECT) { this.odile.react('joy'); this.gleam = 1; this.burst(x, y, .12, 14 + Math.min(20, value), [...own, [1, .9, .7]], 1.1) }
    if (kind === K.SIG_FOLD) this.burst(K.HOOK_X, K.HOOK_Y + .1, .08, 6, [[1, .93, .85]], .6)
    if (kind === K.SIG_CRACK) { this.odile.react('shock'); this.shake = 1; this.burst(x, y, .1, 26, own, 1.6, 2.4) }
    if (kind === K.SIG_SNAP) { this.lastSlice.set(this.cells()); this.machines.cheer = 1 }
    if (kind === K.SIG_MIRROR || kind === K.SIG_GOLD) this.burst(K.HOOK_X, K.HOOK_Y, .15, 40, [[1, .85, .4], [1, 1, 1], ...own], 1.9)
    if (kind === K.SIG_REACT) this.burst(K.HOOK_X, K.HOOK_Y, .15, 60, own, 2.2)
    if (kind === K.SIG_STRIPE) this.burst(K.HOOK_X, K.HOOK_Y + .15, .1, 18, [COLOURS[value]], .9)
    if (kind === K.SIG_BOIL) { this.odile.react('joy'); this.surge = 1; this.shake = .8 }
    if (kind === K.SIG_SWING) this.machines.kick()
    this.machines.signal(kind, value)
    this.places?.signal(kind, value)
  }
  skeinLook(material, k, glint, dt) {
    const u = material.userData.uniforms
    u.uFolds.value = k.folds; u.uHeat.value = k.heat
    u.uGloss.value = clamp(.45 + this.s.hands.shine * .06 + (glint ? .1 : 0))
    return u
  }
  update(dt) {
    this.time += dt
    this.mode = this.places.pick(); if (this.fresh) { this.fresh = false; this.places.tailor() }
    const s = this.s, h = s.hands, k = s.skein, t = this.time
    this.gleam = Math.max(0, this.gleam - dt * 3.2)
    this.slice.set(s.view === K.OUTSIDE ? this.blend() : this.cells())
    const u = this.skeinLook(this.taffy, k, true, dt); this.skeinLook(this.flying, s.flying, false, dt)
    const lit = this.places?.lamp ?? V(-.5, 2.6, 1.2)
    for (const m of [this.taffy, this.flying]) { m.userData.uniforms.uLamp.value.copy(lit); m.userData.uniforms.uLampColor.value.setRGB(3.6, 2.7, 1.9) }
    // The glint leaves the hook at full stretch and reaches the hands on the beat.
    const every = s.trial === 8 ? 2.4 : s.tune.glint_every, g = h.glint % every, shiny = h.mode === 1 && h.glint > 0 && k.heat > s.tune.cold && k.heat < .76
    const span = this.skein.length()
    u.uGlint.value = Math.min(g / K.GLINT_RUN, 1) * span; u.uGlintPower.value = shiny ? (this.flash ? 3.4 : 1.8) * (1 - clamp((g - K.GLINT_RUN) * 4)) : 0
    u.uFlash.value = this.flash ? this.gleam * .35 : this.gleam * .1
    this.shiny = shiny
    this.skein.update(); this.tail.update(); if (this.hideTaffy) this.skein.mesh.visible = this.tail.mesh.visible = false
    // Odile holds the free end, and looks at whatever matters.
    const dir = V(k.x[31] - h.x, k.y[31] - h.y, 0); if (dir.lengthSq() < 1e-6) dir.set(1, .2, 0); dir.normalize()
    const talk = this.talking === 'o'
    this.look.x = near(this.look.x, talk ? -.34 : h.mode === 2 ? -.12 : h.stretch < .3 ? -.32 : -.08, 5, dt); this.look.y = near(this.look.y, talk ? .08 : 0, 5, dt)
    if (this.mode !== 'ride') this.odile.update(dt, { x: h.x, y: h.y }, h.mode === 1 ? h.stretch : .1, { dir, lookX: this.look.x, lookY: this.look.y, talk })
    // The room.
    const goal = s.book.phase >= 2 ? .5 : Math.pow(s.book.rope / K.MOON_TO_EARTH, .55)
    this.room.setEarth(this.earthNear = near(this.earthNear ?? goal, goal, .6, dt))
    this.shade = near(this.shade ?? 0, this.engine.wasm.game_shade(this.engine.game), 3, dt)
    this.surge = Math.max(0, (this.surge ?? 0) - dt * .35)
    this.room.update(t, dt, this)
    this.machines.update(dt)
    this.places?.update(dt)
    this.moveSparks(dt)
    this.camera(dt)
  }
  render() { this.stage.render(this.time) }
}
