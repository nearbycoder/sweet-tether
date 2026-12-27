// Everywhere that is not the shop: the ground outside, the pier, the place
// where the two ropes meet, and the long way home between them.
import * as T from '../vendor/three.js'
import { K } from './engine.js'
import { taffyMaterial, SliceTexture } from './taffy.js'
import { Strands } from './strands.js'
import { Performer } from './odile.js'
import { Workshop } from './materials.js'
import { craft, lathe } from './machines.js'
import { COLOURS } from './colours.js'
import { Comet } from './comet.js'
import { moonGround, boulders, sea, moonTexture } from './land.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
const near = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt)
const mix = (a, b, t) => a + (b - a) * t
const DAD = [COLOURS[0], COLOURS[8], COLOURS[9]]
const PIECE = 8, PIECES = 96, SPAN = PIECE * PIECES      // the whole rope, in ride metres
const BEA = { side: -1, turn: .72, shoulder: [.145, 1.255, 0], upper: .215, fore: .250, stand: .50, waist: .975, hem: .345, chest: 1.15, head: 1.41, face: { y: 1.500, w: .046 }, stance: .55 }

// What a mark on the rope was made of.
export function flavoursOf(key) {
  if (!key) return DAD
  key -= 1; const out = []
  for (let i = 0; i < 4; i++) { const f = Math.floor(key % 320 / 32); if (f) out.unshift(COLOURS[f - 1]); key = Math.floor(key / 320) }
  if (key === 0) return out.length ? [COLOURS[0], COLOURS[8], ...out, COLOURS[9]] : DAD
  return [COLOURS[key], ...out]
}

export class Places {
  constructor(view) {
    this.view = view; this.s = view.s; this.mode = 'inside'; this.sea = 0; this.got = {}; this.asked = {}
    this.black = 0; this.time = 0; this.kick = 0; this.spin = 0; this.hauled = 0; this.mid = 0; this.hop = 0
    const { stage } = view, scene = stage.scene
    this.stage = stage; this.scene = scene
    this.home = [view.room.root, view.room.floor, view.room.steamMesh, view.room.moteMesh]
    this.dadSlice = new SliceTexture(); this.dadSlice.set(DAD)
    this.bea2 = new SliceTexture(); this.taffy = taffyMaterial(view.noise, this.bea2)
    this.own = new SliceTexture(); this.ropes = taffyMaterial(view.noise, this.own); this.dads = taffyMaterial(view.noise, this.dadSlice)
    this.bindA = taffyMaterial(view.noise, this.own); this.bindB = taffyMaterial(view.noise, this.dadSlice)      // the knot, which is never cut
    // Two panels of one picture. Everything on the Moon is cut along one line, everything on the pier along the other.
    this.cutMoon = [new T.Plane(V(1, 0, 0), 1e6)]; this.cutPier = [new T.Plane(V(1, 0, 0), 1e6)]
  }
  // Scenery is fetched long before it is needed, never at the start.
  need(name, build) {
    if (this.asked[name]) return
    this.asked[name] = true
    this.view.load(name).then(async g => { // One at a time, with a breath between, so that no frame has to wait for two.
      const turn = this.turn; let done; this.turn = new Promise(r => done = r); await turn; await new Promise(r => setTimeout(r, 50))
      try { this.got[name] = build(g.scene); this.view.fresh = true } finally { done() }
    }).catch(() => { this.asked[name] = false })
  }
  ahead() {
    const b = this.s.book
    if (b.grade >= 1 || b.rope > 9000) this.need('moon', g => this.buildMoon(g))
    if (b.phase >= 1 || b.rope > 6e7) { this.need('pier', g => this.buildPier(g)); this.need('bea', g => this.buildBea(g)) }
  }
  // Compile what a scene will need before anyone walks into it, in the
  // background, so that the first look at it does not stutter.
  rehearse() {
    const { stage, view } = this, want = [this.got.moon && 'outside', this.got.pier && this.got.bea && 'duet', this.got.pier && this.got.bea && 'ride', this.got.pier && this.got.bea && 'pier'].filter(Boolean), m = want.find(m => !(this.warm ??= new Set()).has(m))
    if (!m || this.warming || this.mode === m && this.warm.add(m) || this.black > .01) return
    this.warm.add(m); this.warming = true
    const was = this.mode, keep = [this.black, view.placed, stage.look.fade]
    if (m === 'ride') this.buildWay()
    const r = stage.renderer, seen = []; this.enter(m); r.setRenderTarget(stage.main)
    stage.scene.traverseVisible(o => { for (const x of [o.material].flat()) if (x) for (const k of ['map', 'normalMap', 'emissiveMap']) if (x[k]) seen.push(x[k]) })
    const done = r.compileAsync(stage.scene, stage.camera); r.setRenderTarget(null); seen.forEach(t => r.initTexture(t))
    this.enter(was); [this.black, view.placed, stage.look.fade] = keep
    done.catch(() => {}).finally(() => this.warming = false)
  }
  get ready() { return !!(this.got.moon && (this.s.book.phase === 0 || (this.got.pier && this.got.bea))) }
  pick() {
    this.ahead(); this.rehearse()
    const s = this.s, p = s.book.phase
    let m = 'inside'
    if (p === K.RIDING || (p === K.HOME && s.ride.time > 0 && s.ride.place < 1)) m = 'ride'
    else if (p === K.TURNING && s.job.progress >= s.job.need && s.turn_time > 1.4) m = 'middle'
    else if (s.view === K.DUET || p === K.HAULING) m = 'duet'
    else if (s.view === K.OUTSIDE) m = 'outside'
    else if (p === K.HOME && s.book.rides % 2 === 1) m = 'pier'
    if (m !== 'inside' && !this.ready) m = 'inside'
    if (m === 'ride' || m === 'middle') this.buildWay()
    if (m !== this.mode) this.enter(m)
    return m
  }
  enter(m) {
    const { view, got } = this, was = this.mode; this.mode = view.mode = m
    const inside = m === 'inside', duet = m === 'duet', out = m === 'outside', way = m === 'ride' || m === 'middle', pier = m === 'pier'
    // Cuts the simulation makes by itself come up out of the dark.
    this.black = 1; view.placed = false; view.odile.placed = false
    for (const o of this.home) o.visible = inside || duet
    view.room.parts.hook.visible = !way
    if (pier || out) { view.room.root.visible = true; for (const n in view.room.parts) if (!view.room.kit[n]) { view.room.parts[n].userData.was ??= view.room.parts[n].visible; view.room.parts[n].visible = n === 'hook' } } else if (inside || duet) for (const n in view.room.parts) if (!view.room.kit[n]) view.room.parts[n].visible = true
    view.stage.mirrors.forEach(x => x.on = inside || duet)
    for (const x of view.stage.mirrors) x.uniforms.uMirrorOn.value = x.on && x.target ? 1 : 0
    if (got.moon) { got.moon.root.position.set(0, 0, 0); got.moon.winch.visible = !way; got.moon.root.visible = out; got.moon.near.visible = out || way; got.moon.rope.mesh.visible = got.moon.coil.mesh.visible = out }
    if (got.pier) got.pier.root.visible = duet || pier || way
    if (got.bea) got.bea.group.visible = duet || pier
    if (this.way) this.way.root.visible = way
    if (this.twin) for (const o of Object.values(this.twin)) o.visible = duet
    view.skein.mesh.visible = view.tail.mesh.visible = !way; view.hideTaffy = way
    view.odile.group.visible = m !== 'middle'
    if (this.helmet) this.helmet.visible = out || (m === 'ride')
    this.renderer(duet)
    // The rider hangs from the hook; everyone else stands on something.
    const o = view.odile.group
    if (m === 'ride') this.way.rider.add(o); else { view.stage.scene.add(o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0) }
    this.mid = 0; this.light(m)
    if (got.comet) got.comet.at.set(8, 6, -14)
  }
  renderer(cut) { this.stage.renderer.localClippingEnabled = cut }
  light(m) {
    const { key, cool, lampA, lampB, hatchLight } = this.view.room, S = this.stage, L = S.look
    const set = (o, c, x, y, z) => { o.color.set(c); o.position.set(x, y, z) }, way = m === 'ride' || m === 'middle'
    const cam = key.shadow.camera
    if (m === 'outside') {
      set(key, '#fff1dc', 5.2, 4.3, 4.6); set(cool, '#6f97ff', -3, 4, -5); set(lampA, '#ffb469', -2.9, 1.5, -1.9); set(lampB, '#ffb469', -3.2, 2.2, -3.6); set(hatchLight, '#ffc890', -1.9, 1.1, -1.2)
      Object.assign(cam, { left: -7, right: 6, top: 5, bottom: -5, near: .5, far: 22 }); key.shadow.radius = 2
    } else if (way) {
      set(key, '#fff0da', 3, 6, 7); set(cool, '#6f9dff', 4, 1, -6); set(lampA, '#ffbf7a', 0, 1.6, 1.6); set(lampB, '#ffbf7a', 60, 5, 0); set(hatchLight, '#ffbf7a', 60, 5, 0)
      Object.assign(cam, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: .5, far: 16 }); key.shadow.radius = 3
    } else {
      set(key, '#ffdcae', -2.4, 5.2, 3.6); set(cool, '#8db4ff', 2.2, 3, -5); set(lampA, '#ffbf7a', -1.55, 2.35, -.4); set(lampB, '#ffc284', .62, 2.65, -.9); set(hatchLight, '#ffdcae', 2.75, 1.3, -.8)
      const wide = m === 'duet'; Object.assign(cam, { left: wide ? -4.6 : -3.6, right: wide ? 5 : 3.6, top: 3.0, bottom: wide ? -4.4 : -2.4, near: .5, far: 15 }); key.shadow.radius = 5
      if (m === 'pier') { set(key, '#ffd9ac', -1.2, 4.4, 4.2); set(lampA, '#ffb25e', -.6, 2.5, -1.8); set(lampB, '#ffb25e', 1.8, 2.3, -1.7); set(hatchLight, '#ffb25e', 3.4, 2.4, -1.6) }
    }
    cam.updateProjectionMatrix()
    S.look.exposure = m === 'outside' ? 1.0 : 1.05; L.vignette = way ? .34 : .28
    S.scene.environmentIntensity = m === 'outside' ? .5 : way ? .40 : .50
  }
  // ---- Outside the hatch ----------------------------------------------------
  buildMoon(glb) {
    const { view } = this, shop = view.shop, root = new T.Group(), land = new T.Group(), parts = {}
    for (const c of [...glb.children]) parts[c.name] = c
    const glow = shop.cache.glow
    shop.dress(glb); shop.cache.glow = glow
    const house = new T.Group(); for (const n of ['shopWall', 'shopBrass', 'shopGoods', 'shopLamps', 'shopGlass', 'awningM']) house.add(parts[n])
    for (const n of ['shopLamps', 'shopGlass']) parts[n].traverse(o => { o.castShadow = o.receiveShadow = false })
    house.position.set(-3.15, 0, -4.3); house.rotation.y = .42; house.scale.setScalar(1.12)
    const winch = new T.Group(), drum = parts.bigDrum; winch.add(parts.bigStand, drum); drum.position.y = .72
    root.add(moonGround(shop), boulders(shop), house, winch);
    this.scene.add(root, land)
    const coil = new Strands(3, 220, 9, this.ropes)
    for (let j = 0; j < 3; j++) coil.set(j, (u, o) => { const a = (u * 7 + j / 3) * 6.2832; o[0] = (u - .5) * .84 + (j - 1) * .035; o[1] = Math.cos(a) * .325; o[2] = Math.sin(a) * .325 }, () => .056, j / 3, (j + 1) / 3)
    coil.done(); drum.add(coil.mesh)
    const rope = new Strands(3, 200, 11, this.ropes); root.add(rope.mesh)
    // What a parcel travels in, and the ones already on their way.
    const tin = new T.MeshStandardMaterial({ color: '#ffc46a', metalness: .55, roughness: .34, emissive: '#7a3c10', emissiveIntensity: .35 })
    const can = view.room.kit.canister, cans = Array.from({ length: 7 }, () => { const c = can.clone(); c.traverse(o => { if (o.isMesh && o.material.name === 'brass' || o.material === shop.get('brass')) o.material = tin }); c.visible = false; c.scale.setScalar(1.7); root.add(c); return c })
    const fray = new Strands(7, 26, 7, this.ropes); fray.mesh.visible = false; root.add(fray.mesh)
    const junk = parts.junk; junk.visible = false; root.add(junk)
    // A sweet jar does for a helmet.
    const h = this.helmet = new T.Group(), glass = new T.Mesh(new T.SphereGeometry(.405, 48, 32), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `varying vec3 vN,vP; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `varying vec3 vN,vP; void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vP); float r=pow(1.-clamp(dot(N,V),0.,1.),2.6); vec3 R=reflect(-V,N); vec3 c=vec3(.42,.58,.95)*r*.75;
        c+=vec3(1.,.92,.8)*(pow(max(dot(R,normalize(vec3(.75,.55,.6))),0.),220.)*7.+smoothstep(.90,.93,dot(R,normalize(vec3(-.55,.62,.55))))*(1.-smoothstep(.0,.05,abs(fract(R.x*4.)-.5)-.42))*.16)+vec3(1.,.55,.25)*pow(max(dot(R,normalize(vec3(-.8,.0,-.3))),0.),14.)*.35; gl_FragColor=vec4(c,1.); }` }))
    glass.position.y = .225; glass.renderOrder = 6
    const collar = new T.Mesh(craft(lathe([[.20, -.02], [.250, -.02], [.262, .0], [.250, .03], [.232, .035], [.226, .055], [.20, .05]])), shop.get('brass')); collar.position.y = -.115
    const knob = new T.Mesh(craft(new T.SphereGeometry(.035, 20, 14)), shop.get('brass')); knob.position.y = .655
    h.add(glass, collar, knob); view.odile.head.add(h); h.visible = false
    const comet = this.got.comet = new Comet(view, parts, shop); this.scene.add(comet.group)
    root.visible = false
    const m = { root, near: land, house, winch, drum, coil, rope, cans, fray, junk, path: null }
    this.lay(m)
    return m
  }
  // The great rope, from the winch to the Earth. Tall pages see it climb more steeply.
  lay(m) {
    const tall = this.tall; m.tall = tall
    m.winch.position.set(tall ? 1.55 : 2.75, 0, tall ? -1.75 : -1.35); m.winch.rotation.y = tall ? .25 : .42
    const s = m.winch.position, e = this.sky = tall ? V(1.5, 27, -86) : V(17, 21.5, -86)
    m.path = new T.CatmullRomCurve3([V(s.x - .05, .98, s.z + .24), V(s.x + .02, 1.16, s.z - .22), V(s.x + .42, 1.75, s.z - 1.5), V(mix(s.x, e.x, .08) + .5, mix(1, e.y, .13), mix(s.z, e.z, .07)), V(mix(s.x, e.x, .28) + .8, mix(1, e.y, .29), mix(s.z, e.z, .22)), V(mix(s.x, e.x, .62) + .6, mix(1, e.y, .60), mix(s.z, e.z, .55)), e], false, 'centripetal')
    m.points = Array.from({ length: 201 }, (_, i) => m.path.getPoint(Math.pow(i / 200, 1.7)))
    m.house.position.set(tall ? -2.55 : -3.15, 0, tall ? -5.6 : -4.3)
  }
  along(m, u, o) { const x = clamp(u) * 200, i = Math.min(199, Math.floor(x)), f = x - i, a = m.points[i], b = m.points[i + 1]; o.set(mix(a.x, b.x, f), mix(a.y, b.y, f), mix(a.z, b.z, f)); const w = this.kick * .05 * Math.sin(u * 46 - this.time * 26) * Math.min(1, u * 9) * (1 + u * 9) + (.012 + this.tide * .05) * Math.sin(u * 17 - this.time * 1.7) * Math.min(1, u * 9) * (1 + 24 * u); o.y += w; o.x += w * .4; return o }
  outside(dt) {
    const m = this.got.moon, s = this.s, t = this.time, job = s.job
    if (m.tall !== this.tall) this.lay(m)
    this.spin = near(this.spin, 0, 1.7, dt); m.drum.rotation.x -= this.spin * dt
    const c = V(), d = V(), rad = u => (.115 + .10 * u) * (1 + .12 * this.kick * Math.sin(u * 60 - t * 20))
    for (let j = 0; j < 3; j++) m.rope.set(j, (u, o) => {
      this.along(m, u, c); this.along(m, Math.min(1, u + .004), d); d.sub(c).normalize()
      let ax = d.z, az = -d.x; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; const bx = d.y * az, by = d.z * ax - d.x * az, bz = -d.y * ax
      const a = u * 13 * 6.2832 + j / 3 * 6.2832, r = rad(u) * .58 * Math.min(1, .25 + u * 22); o[0] = c.x + (ax * Math.cos(a) + bx * Math.sin(a)) * r; o[1] = c.y + by * Math.sin(a) * r; o[2] = c.z + (az * Math.cos(a) + bz * Math.sin(a)) * r
    }, u => rad(u) * .60, j / 3, (j + 1) / 3)
    m.rope.done()
    // Parcels.
    const sit = (o, u, size) => { this.along(m, u, c); this.along(m, u + .01, d); d.sub(c).normalize(); o.position.copy(c); o.position.y += rad(u) + .20 * size; o.scale.setScalar(1.7 * size); o.rotation.set(0, Math.atan2(-d.z, d.x), 0); o.rotateZ(Math.asin(clamp(d.y, -1, 1)) * .6); o.visible = true }
    const sending = job.kind === K.JOB_CANISTER, gone = job.last === K.JOB_CANISTER && job.done > 0
    this.go = sending ? near(this.go ?? .10, .115 + .045 * job.progress, 4, dt) : gone ? Math.min(1, (this.go ?? .2) + dt * .42) : .10
    if (sending || gone && this.go < .96) sit(m.cans[0], this.go, 1); else m.cans[0].visible = false
    const n = Math.min(6, s.book.parcels); for (let i = 0; i < 6; i++) if (i < n) sit(m.cans[i + 1], .27 + ((i * .115 + t * .0018) % .66), 1); else m.cans[i + 1].visible = false
    // A frayed strand curls away from the rope and is laid back in, throw by throw.
    const torn = job.kind === K.JOB_FRAY ? 1 - job.progress / job.need : 0; this.torn = near(this.torn ?? 0, torn, 5, dt); m.fray.mesh.visible = this.torn > .02
    if (m.fray.mesh.visible) { const u0 = this.tall ? .15 : .12; this.along(m, u0, c); this.along(m, u0 + .02, d); d.sub(c).normalize()
      for (let j = 0; j < 7; j++) { const a0 = j * .9 + .5, L = (.42 + .22 * ((j * .37) % 1)) * this.torn; m.fray.set(j, (u, o) => { const r = rad(u0) * (.9 + 1.1 * u * this.torn) + .30 * u * u * this.torn, a = a0 + u * (2.6 + j * .3) + Math.sin(t * 1.6 + j) * .22 * u; o[0] = c.x + d.x * (u - .4) * L * 1.7 + Math.cos(a) * r * .8; o[1] = c.y + d.y * (u - .4) * L * 1.7 + Math.sin(a) * r + .10 * u * this.torn; o[2] = c.z + d.z * (u - .4) * L * 1.7 + Math.sin(a) * r * .5 + .06 }, u => .026 * (1 - u * .8), (j % 3 + .5) / 3, (j % 3 + .8) / 3) } m.fray.done() }
    // A satellite, tangled up.
    const jk = job.kind === K.JOB_JUNK, sold = job.last === K.JOB_JUNK && job.done > 0; m.junk.visible = jk || sold
    if (m.junk.visible) { const pull = jk ? job.progress / job.need : 1; this.reel = near(this.reel ?? 0, pull, 3, dt); const u0 = mix(this.tall ? .30 : .26, .06, this.reel); this.along(m, u0, c); m.junk.position.copy(c).add(V(-.1, .42 + .1 * Math.sin(t * 1.3), .25)); m.junk.scale.setScalar(sold ? clamp(job.done * 1.2) * 1.1 : 1.1); m.junk.rotation.set(Math.sin(t * .7) * .5 + .3, t * .6, Math.sin(t * .9) * .4) } else this.reel = 0
    const e = this.view.room.earth; e.position.copy(this.sky); e.position.z -= 1; e.scale.setScalar(5.2 + 9 * Math.pow(s.book.rope / K.MOON_TO_EARTH, .6))
    const shade = this.view.shade ?? 0, R = this.view.room; R.key.intensity = 4.3 * (1 - .93 * shade); R.cool.intensity = .95 + .55 * shade
    R.lampA.intensity = 10 + 6 * shade; R.lampB.intensity = 16; R.hatchLight.intensity = 3.5
  }
  // ---- Bea, and the pier ----------------------------------------------------
  buildBea(glb) {
    const shop = this.shopBea = new Workshop(this.view.noise), bea = new Performer(glb, shop, BEA)
    this.scene.add(bea.group); bea.group.visible = false
    // Her taffy is yours in a mirror, in her own colours.
    const twin = this.twin = { skein: new T.Mesh(this.view.skein.geometry, this.taffy), tail: new T.Mesh(this.view.tail.geometry, this.taffy) }
    const brass = shop.get('brass'); twin.hook = this.view.room.parts.hook.clone(); twin.hook.traverse(o => { if (o.isMesh) o.material = brass })
    for (const o of Object.values(twin)) { o.scale.x = -1; o.frustumCulled = false; o.visible = false; o.castShadow = o.receiveShadow = true; this.scene.add(o) }
    // The hook on this side is never cut either.
    this.view.room.parts.hook.traverse(o => { if (o.isMesh) { o.material = brass; o.userData.whole = true } })
    this.splice = new Strands(1, 90, 44, this.taffy); this.ropeA = new Strands(1, 130, 26, this.bindA); this.ropeB = new Strands(1, 130, 26, this.bindB); this.wrap = new Strands(2, 200, 8, this.bindB)
    for (const [n, x] of Object.entries({ splice: this.splice, knotA: this.ropeA, knotB: this.ropeB, wrap: this.wrap })) { x.mesh.visible = false; this.scene.add(x.mesh); twin[n] = x.mesh }
    // The seam: a line of light on either side of the gap.
    const seam = this.seam = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: new T.Color(1.5, 1.05, .62), side: T.DoubleSide })); seam.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(24), 3)); seam.geometry.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]); seam.frustumCulled = false; this.scene.add(seam); twin.seam = seam; seam.visible = false
    return bea
  }
  buildPier(glb) {
    const shop = this.shopPier = new Workshop(this.view.noise), root = new T.Group(), parts = {}, view = this.view
    shop.cache.bulb = new T.MeshBasicMaterial({ color: new T.Color(6, 3.7, 1.7) }); shop.get('wood', { color: '#e6d6c6' })
    for (const c of [...glb.children]) parts[c.name] = c
    shop.dress(glb); parts.bulbs.traverse(o => { o.castShadow = o.receiveShadow = false })
    const pier = new T.Group(); for (const c of Object.values(parts)) pier.add(c)
    root.add(pier)
    const lights = this.lights = [V(.2, 2.4, -1.6), V(-2.3, 2.9, -4), V(4.6, 2.9, -4), V(-5, 2.6, -4.2)].map((p, i) => new T.Vector4(p.x, p.y, p.z, i ? .5 : .9))
    const water = this.water = sea(view.shop.noise, view.stage.shared.uTime, lights); water.position.y = -2.6; root.add(water)
    // Night, and the Moon with a line hanging from it.
    const sky = this.night = new T.Mesh(new T.SphereGeometry(320, 32, 24), new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, transparent: true, depthWrite: false, fog: false })), p = sky.geometry.attributes.position, c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 320, k = Math.pow(clamp(1 - Math.max(0, h) * 1.5), 2.2); c.set([.004 + .042 * k, .008 + .066 * k, .028 + .128 * k], i * 3) }
    sky.geometry.setAttribute('color', new T.BufferAttribute(c, 3)); sky.renderOrder = -10; root.add(sky)
    this.moonMap = moonTexture()
    const moon = this.moon = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.MeshBasicMaterial({ map: this.moonMap, color: new T.Color(1.55, 1.5, 1.38) })); root.add(moon)
    const halo = this.halo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: this.dot(), color: new T.Color(.22, .27, .42) })); root.add(halo)
    // The rope, coming down out of the sky to the hook.
    const down = this.down = new Strands(3, 90, 8, this.dads); root.add(down.mesh)
    // Letters on the board.
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 210; const x = cv.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 132px Sansita, "Sansita Swashed", serif'; x.fillStyle = '#7d3a10'; x.fillText('Quince & Quince', 512, 118); x.fillStyle = '#fff0cf'; x.fillText('Quince & Quince', 512, 109)
    const tx = new T.CanvasTexture(cv); tx.anisotropy = 4; const board = new T.Mesh(new T.PlaneGeometry(1.86, .38), new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: .5, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: .16 })); board.position.set(.85, 2.92, -3.128); pier.add(board)
    parts.gull.position.set(-1.45, 1.09, -4.35); parts.gull.rotation.y = .5
    this.scene.add(root); root.visible = false
    return { root, pier, parts, board }
  }
  dot() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#777'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c) }
  skyOver(x, y, z, dx, dy, size, foot) {
    this.moon.position.set(x + dx, y + dy, z - 150); this.moon.scale.setScalar(size); this.moon.rotation.set(.1, -.6, .1); this.halo.position.copy(this.moon.position).z += 2; this.halo.scale.setScalar(size * 7)
    this.night.position.set(x, 0, 0); this.water.material.uniforms.uMoon.value.set(dx, dy, -150).normalize()
    const a = this.moon.position, t = this.time
    for (let j = 0; j < 3; j++) this.down.set(j, (u, o) => { const k = Math.pow(u, 1.8), r = .055 + .5 * k, w = u * 200 + j * 2.0944; o[0] = mix(foot.x, a.x, k) + Math.cos(w) * r * .55 - Math.sin(u * 3.14) * 1.2 * (1 - u); o[1] = mix(foot.y, a.y, k) - 5 * Math.sin(k * 3.1416) + Math.sin(u * 30 - t * 2) * .01; o[2] = mix(foot.z, a.z, k) + Math.sin(w) * r * .55 }, u => (.055 + .5 * Math.pow(u, 1.8)) * .56, (j + .4) / 3, (j + .6) / 3)
    this.down.done()
  }
  // ---- Two hooks ------------------------------------------------------------
  frame() {
    const s = this.s, q = this.hauled = near(this.hauled, s.book.phase === K.HAULING ? s.book.haul / K.HAUL_GOAL : 0, 2.2, .016), tied = ease(.9, 1, q)
    return this.tall ? { q, tied, c: (1.72 + this.edge) / 2, dy: mix(-3.0, -2.75, q), gap: mix(.19, .035, q) } : { q, tied, c: mix(1.90, 1.52, q), dy: 0, gap: mix(.34, .02, q) }
  }
  duet(dt) {
    const { view, s } = this, { pier } = this.got.pier, bea = this.got.bea, f = this.f = this.frame(), E = view.stage.camera.position, tw = this.twin, h = s.hands, k = s.skein, t = this.time, H = s.book.phase === K.HAULING
    // Cut the picture in two, along lines that run through the eye.
    const L = (a, b, away, plane) => { const n = a.clone().sub(E).cross(b.clone().sub(E)).normalize(); if (n.dot(away.clone().sub(E)) < 0) n.negate(); plane.setFromNormalAndCoplanarPoint(n, E); return plane }
    const line = this.tall ? d => [V(-4, -.48 - .30 + d * f.gap, 0), V(4, -.48 + .30 + d * f.gap, 0)] : d => [V(f.c - .30 + d * f.gap, -2, 0), V(f.c + .42 + d * f.gap, 4.5, 0)]
    const [m0, m1] = line(this.tall ? 1 : -1), [p0, p1] = line(this.tall ? -1 : 1)
    L(m0, m1, this.tall ? V(0, 3, 0) : V(-5, 1, 0), this.cutMoon[0]); L(p0, p1, this.tall ? V(0, -5, 0) : V(9, 1, 0), this.cutPier[0])
    const sp = this.seam.geometry.attributes.position, back = p => { const kz = (-1.0 - E.z) / (p.z - E.z); return p.clone().sub(E).multiplyScalar(kz).add(E) }, wd = this.tall ? V(0, .022, 0) : V(.022, 0, 0)
    ;[[m0, m1, 1], [p0, p1, -1]].forEach(([a, b, sg], i) => { const A = back(a), B = back(b), w = wd.clone().multiplyScalar(this.tall ? -sg : sg); [A, B, A.clone().add(w), B.clone().add(w)].forEach((q, j) => sp.setXYZ(i * 4 + j, q.x, q.y, q.z)) }); sp.needsUpdate = true
    this.seam.material.color.setRGB(1.5 + 2 * f.q, 1.05 + 1.3 * f.q, .62 + .6 * f.q)
    // Bea, the other way round.
    for (const n of ['skein', 'tail', 'hook']) tw[n].position.set(2 * f.c, f.dy, 0)
    tw.skein.visible = view.skein.mesh.visible; tw.tail.visible = view.tail.mesh.visible; tw.hook.visible = true
    const uA = view.taffy.userData.uniforms, uB = this.taffy.userData.uniforms; for (const n of ['uFolds', 'uHeat', 'uGloss', 'uGlint', 'uGlintPower', 'uFlash']) uB[n].value = uA[n].value
    uB.uLamp.value.set(2 * f.c + .5, 2.6 + f.dy, 1.2); uB.uLampColor.value.setRGB(3.6, 2.7, 1.9)
    const n = Math.max(3, s.slice.count); if (n !== this.cellsB) { this.cellsB = n; this.bea2.set(Array.from({ length: n }, (_, i) => DAD[[0, 1, 0, 2][i % 4]])) }
    bea.group.position.set(2 * f.c, f.dy, 0); const dir = V(-(k.x[31] - h.x), k.y[31] - h.y, 0); if (dir.lengthSq() < 1e-6) dir.set(-1, .2, 0); dir.normalize()
    const talk = view.talking === 'b'; bea.update(dt, { x: -h.x, y: h.y }, h.mode === 1 ? clamp(h.stretch * (H ? 1.15 : 1)) : .1, { dir, lookX: talk ? -.35 : 0, lookY: talk ? .08 : 0, talk })
    pier.position.set(this.tall ? 2 * f.c + .5 : f.c + 1.6, f.dy, this.tall ? -.2 : 0); this.water.position.y = f.dy - 2.6
    this.lights.forEach((l, i) => l.set(pier.position.x + [.2, -2.3, 4.6, 7][i], f.dy + 2.7, -3.6, i ? .5 : .9))
    this.skyOver(pier.position.x, f.dy, 0, this.tall ? 34 : 30, this.tall ? 26 : 56, this.tall ? 7 : 10, V(2 * f.c - 1.42, f.dy + 1.86, 0))
    // What has been tied so far. Every strand of it is drawn.
    const share = Math.log2(Math.max(1, s.book.splice)) / 20, A = V(1.42, 1.84, 0), B = V(2 * f.c - 1.42, 1.84 + f.dy, 0), c = V(), pts = this.tall ? [V(1.42, .06, -.05), V(1.30, -.20, .05), V(.7, -.42, .1), V(f.c, -.48, .12), V(f.c - .8, -.54, .1), V(B.x + .17, -.72, .05), B] : [A, A.clone().lerp(B, .25).add(V(0, -.10, .05)), A.clone().lerp(B, .5).add(V(0, -.16, .08)), A.clone().lerp(B, .75).add(V(0, -.10, .05)), B]
    const path = new T.CatmullRomCurve3(pts, false, 'centripetal'), beat = this.kick * .02 * Math.sin(t * 40)
    tw.splice.visible = !H
    if (!H) { const r = .030 + .095 * share + .010 * this.pulse; this.splice.set(0, (u, o) => { path.getPoint(u, c); o[0] = c.x; o[1] = c.y + beat; o[2] = c.z }, u => r * (.72 + .28 * Math.pow(Math.abs(Math.cos(u * 3.1416)), 1.4)) * (1 + .5 * Math.exp(-Math.pow((u - .5) * 9, 2)) * share), 0, 1); this.splice.done() }
    for (const x of ['knotA', 'knotB', 'wrap']) tw[x].visible = H
    if (H) this.tie(this.tall ? V(f.c, -.48, 0).lerp(E, .24) : V(f.c, 2.30, .34), this.tall ? .05 : 0, f.q, this.tall ? .62 : mix(.80, .66, f.q), .058, this.tall ? .02 : .34)
    const R = view.room; R.hatchLight.position.set(2 * f.c + (this.tall ? .2 : .6), f.dy + 2.5, -1.1); R.hatchLight.intensity = 9; R.hatchLight.color.set('#ffb25e')
    R.key.intensity = 2.5; R.cool.intensity = 1.1
  }
  // A reef knot: two bights, each lying over the legs of the other, drawn
  // tight as q goes to one and then bound on both sides.
  tie(at, turn, q, half, r, droop = 0) {
    const c = Math.cos(turn), sn = Math.sin(turn), wide = mix(3.9, 2.5, q) * r, tip = mix(6.5, 2.7, q) * r, pair = 1.12 * r, legs = half + tip, bend = Math.PI * wide, all = 2 * legs + bend
    const put = (o, side, x0, y0, z0) => { const x = side ? -x0 : x0, y = y0 * .94 - z0 * .34, z = y0 * .34 + z0 * .94; o[0] = at.x + x * c - y * sn; o[1] = at.y + x * sn + y * c - droop * Math.pow(clamp((Math.abs(x) - tip - wide) / (half - tip - wide)), 1.7); o[2] = at.z + z }
    const bight = (u, side, o) => {
      const l = u * all, leg = Math.min(l, all - l); let x, y; const sg = l < all / 2 ? 1 : -1
      if (leg < legs) { x = -half + leg; y = sg * mix(pair, wide, ease(-tip - wide * .6, tip * .7, x)) } else { const a = (l - legs) / bend * Math.PI; x = tip + Math.sin(a) * wide * .8; y = Math.cos(a) * wide }
      const over = side ? -sg : sg, z = 1.15 * r * (2 * ease(-tip, tip, x) - 1) * ease(half, half * .7, -x) + over * 1.0 * r * Math.exp(-Math.pow(x / (1.3 * r), 2)); put(o, side, x, y, z) }
    this.ropeA.set(0, (u, o) => bight(u, 0, o), () => r, 0, 1); this.ropeB.set(0, (u, o) => bight(u, 1, o), () => r, 0, 1); this.ropeA.done(); this.ropeB.done()
    const w = ease(.55, 1, q), at0 = tip + wide + 1.6 * r, th = .30 * r
    for (let j = 0; j < 2; j++) this.wrap.set(j, (u, o) => { const a = u * w * 7 * 6.2832; put(o, j, -at0 - u * w * 7 * th * 1.9, Math.cos(a) * (pair + r + th * .5), Math.sin(a) * (r + th * .6)) }, () => th * Math.min(1, w * 6), .35 + j * .3, .45 + j * .3)
    this.wrap.done(); this.wrap.mesh.visible = w > .02
  }
  // ---- The way home -----------------------------------------------------------
  buildWay() {
    if (this.way) return
    const root = new T.Group(), { view } = this, shop = view.shop; this.scene.add(root)
    const pieces = Array.from({ length: 11 }, () => { const slice = new SliceTexture(), m = taffyMaterial(view.noise, slice), s = new Strands(3, 72, 9, m); m.userData.uniforms.uFolds.value = 4; m.userData.uniforms.uHeat.value = .5; m.userData.uniforms.uGloss.value = .75; root.add(s.mesh); s.mesh.castShadow = false; return { slice, m, s, at: -1 } })
    const brass = shop.get('brass'), ring = new T.InstancedMesh(craft(new T.TorusGeometry(.150, .028, 12, 36).rotateY(Math.PI / 2)), brass, 13), lamp = new T.InstancedMesh(new T.SphereGeometry(.105, 20, 14).scale(1, 1.18, 1).translate(0, -.34, 0), shop.cache.glow, 26), cap = new T.InstancedMesh(craft(lathe([[0, -.13], [.012, -.13], [.012, -.21], [.05, -.215], [.06, -.235], [0, -.235]], 18)), brass, 26)
    for (const m of [ring, lamp, cap]) { m.frustumCulled = false; root.add(m) }
    // The hook she hangs from, and the bar under it.
    const rider = this.pivot = new T.Group(), gear = new T.Group(), hookPath = new T.CatmullRomCurve3([[0, -.42], [0, -.30], [.0, -.20], [-.13, -.10], [-.165, .03], [-.09, .155], [.05, .165], [.135, .07], [.14, -.02]].map(p => V(0, p[1], -p[0])))
    const hook = new T.Mesh(craft(new T.TubeGeometry(hookPath, 60, .026, 12)), brass), bar = new T.Mesh(craft(new T.CylinderGeometry(.020, .020, .56, 16).rotateX(Math.PI / 2).translate(0, -.43, 0)), shop.get('brass')), hub = new T.Mesh(craft(new T.SphereGeometry(.045, 20, 14).translate(0, -.42, 0)), brass)
    for (const m of [hook, bar, hub]) m.castShadow = true
    gear.add(hook, bar, hub); const turn = new T.Group(); turn.add(gear); rider.add(turn); root.add(rider)
    const moon = new T.Mesh(new T.SphereGeometry(1, 64, 40), new T.MeshStandardMaterial({ map: null, roughness: 1, color: '#d8d4cc', envMapIntensity: .05 })); root.add(moon)
    // Dust, so that speed can be seen.
    const n = 420, dp = new Float32Array(n * 3).map(Math.random), dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(dp, 3))
    const dust = new T.LineSegments(new T.BufferGeometry(), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { go: { value: 0 }, len: { value: .2 }, bright: { value: 1 } },
      vertexShader: `attribute float e; uniform float go,len; varying float a; void main(){ vec3 q=vec3(mod(position.x*70.-go,70.)-22.,position.y*22.-10.,position.z*30.-20.); a=smoothstep(-22.,-8.,q.x)*(1.-smoothstep(26.,48.,q.x))*(1.-e*.9); float r=length(q.yz-vec2(1.4,0.)); a*=smoothstep(.8,2.2,r); q.x+=e*len; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,
      fragmentShader: `varying float a; uniform float bright; void main(){ gl_FragColor=vec4(vec3(.75,.82,1.)*a*.34*bright,1.); }` }))
    const q = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { q.set(dp.subarray(i * 3, i * 3 + 3), i * 6); q.set(dp.subarray(i * 3, i * 3 + 3), i * 6 + 3); e[i * 2 + 1] = 1 } dust.geometry.setAttribute('position', new T.BufferAttribute(q, 3)); dust.geometry.setAttribute('e', new T.BufferAttribute(e, 1)); dust.frustumCulled = false; root.add(dust)
    // A layer of cloud to come down through.
    const cloud = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tNoise: shop.noise, uDense: { value: 0 }, go: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying float k; uniform float go; void main(){ vUv=uv; vec4 c=instanceMatrix*vec4(0.,0.,0.,1.); k=c.x*.071+c.z*.13; float z=mod(c.x-go,90.)-14.; vec4 w=viewMatrix*vec4(z,c.y,c.z,1.); float s=length(instanceMatrix[0].xyz); w.xy+=position.xy*vec2(s,s*.55); k+=step(0.,z)*.0; gl_Position=projectionMatrix*w; }`,
      fragmentShader: `varying vec2 vUv; varying float k; uniform sampler2D tNoise; uniform float uDense; void main(){ vec2 q=vUv-.5; float n=texture2D(tNoise,vUv*.42+k).b*.8+texture2D(tNoise,vUv*1.1+k*2.).b*.35; float a=smoothstep(.40,.80,n)*(1.-smoothstep(.02,.235,dot(q,q)))*uDense; vec3 c=mix(vec3(.030,.045,.095),vec3(.22,.27,.42),smoothstep(-.35,.45,q.y+n*.4-.2)); gl_FragColor=vec4(c,a*.85); }` }), 46)
    const m4 = new T.Matrix4(); for (let i = 0; i < 46; i++) m4.makeScale(18 + 14 * ((i * .37) % 1), 1, 1).setPosition((i * 37.7) % 90, -2 + 13 * ((i * .618) % 1), -34 + 46 * ((i * .431) % 1)), cloud.setMatrixAt(i, m4); cloud.frustumCulled = false; cloud.renderOrder = 7; root.add(cloud)
    // Her scarf, or anyway somebody's.
    const ribbon = new T.Mesh(new T.PlaneGeometry(1, 1, 24, 2), shop.get('canvas', { side: T.DoubleSide, color: '#e0503f' }, 'ribbon')); ribbon.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(75 * 4).fill(1), 4)); ribbon.frustumCulled = false; ribbon.castShadow = true; turn.add(ribbon)
    this.way = { root, pieces, ring, lamp, cap, rider: turn, pivot: rider, moon, dust, cloud, ribbon }
    this.lean = 0
  }
  // Metres ahead of the rider to a place in the picture.
  spot(s, go, o) { const w = Math.sin((s + go) * .043) * .8 + Math.sin((s + go) * .017 + 2) * 1.6, w0 = Math.sin(go * .043) * .8 + Math.sin(go * .017 + 2) * 1.6, v = Math.sin((s + go) * .031 + 1) * 1.1, v0 = Math.sin(go * .031 + 1) * 1.1, k = Math.min(1, Math.abs(s) / 14); return o.set(s * .985, 2.02 - s * .030 + (w - w0) * k * .55, -s * .17 + (v - v0) * k) }
  pathway(place, back) {
    const w = this.way, go = place * SPAN, c = V(), d = V(), m = new T.Matrix4(), q = new T.Quaternion(), one = V(1, 1, 1), first = Math.floor(go / PIECE) - 3, X = V(1, 0, 0)
    let rings = 0, lamps = 0; this.moonTo(place)
    const hist = this.s.book.history, meet = (.5 - place) * SPAN
    w.pieces.forEach((p, i) => {
      const n = first + i, on = n >= 0 && n < PIECES; p.s.mesh.visible = on; if (!on) return
      if (p.at !== n) { p.at = n; if (n < PIECES / 2) { let k = 0; for (let j = n; j >= 0 && !k; j--) k = hist[j]; for (let j = n; j < 48 && !k; j++) k = hist[j]; p.slice.set(flavoursOf(k)) } else p.slice.set(DAD) }
      const s0 = n * PIECE - go; p.m.userData.uniforms.uLamp.value.set(s0 > -6 && s0 < 4 ? .3 : s0 + 4, 3.4, 2.2); p.m.userData.uniforms.uLampColor.value.setRGB(4.2, 3.6, 2.9)
      for (let j = 0; j < 3; j++) p.s.set(j, (u, o) => { const s = s0 + u * PIECE; this.spot(s, go, c); const a = (s + go) * 2.3 + j * 2.0944; o[0] = c.x; o[1] = c.y + Math.cos(a) * .062; o[2] = c.z + Math.sin(a) * .062 }, u => { const k = Math.abs(s0 + u * PIECE - meet); return k < 1.12 ? .0001 : .070 }, j / 3, (j + 1) / 3); p.s.done()
      const mark = (list, k, s, y = 0) => { this.spot(s, go, c); this.spot(s + .3, go, d); q.setFromUnitVectors(X, d.sub(c).normalize()); c.y += y; list.setMatrixAt(k, m.compose(c, q, one)) }
      if (n < PIECES / 2) mark(w.ring, rings++, s0); else for (const k of [.2, .7]) { this.spot(s0 + k * PIECE, go, c); q.setFromAxisAngle(X, Math.sin(this.time * 1.7 + n + k * 9) * .22); m.compose(c, q, one); w.lamp.setMatrixAt(lamps, m); w.cap.setMatrixAt(lamps++, m) }
    })
    w.ring.count = rings; w.lamp.count = w.cap.count = lamps; for (const l of [w.ring, w.lamp, w.cap]) l.instanceMatrix.needsUpdate = true
    // Where the two ropes meet.
    const s = (.5 - place) * SPAN, seen = Math.abs(s) < 78, tw = this.twin; for (const n of ['knotA', 'knotB', 'wrap']) if (tw?.[n]) tw[n].visible = seen
    if (seen && tw) { this.spot(s, go, c); this.tie(c, 0, this.mode === 'middle' ? 0 : 1, 1.3, this.mode === 'middle' ? .12 : .15) }
    return { go, s }
  }
  moonTo(p) {
    const w = this.way, e = this.view.room.earth, far = (d, k) => d * k / (k + 300 * p), r = 190 * 10 / (10 + p * 330), g = 230 * 11 / (11 + (1 - p) * 330)
    w.moon.material.map ??= (w.moon.material.needsUpdate = true, this.moonMap ?? moonTexture()); w.moon.position.set(-190 * .98, -r * .62 - 4, 190 * .17 - 30); w.moon.scale.setScalar(r); w.moon.rotation.y = 1.1
    e.position.set(232 * .97, -g * .42 + 4, -232 * .20 - 8); e.scale.setScalar(g)
  }
  ride(dt) {
    const s = this.s, w = this.way, { view } = this, odile = view.odile, back = s.ride.back === 1, place = back ? 1 - s.ride.place : s.ride.place, t = this.time, face = back ? -1 : 1
    const { s: knot } = this.pathway(place)
    const speed = s.ride.speed, near01 = ease(.86, .93, place), low = ease(.90, .985, place)
    // Over the knot with a hop.
    if (Math.abs(knot) < 1.6 && !this.hopped) { this.hop = 1; this.hopped = true; view.burst(0, 2, .2, 40, DAD, 2) } if (Math.abs(knot) > 8) this.hopped = false
    this.hop = Math.max(0, this.hop - dt * 1.5); const hop = Math.sin(this.hop * Math.PI) * .22
    this.lean = near(this.lean, s.ride.lean, 4, dt)
    w.pivot.position.set(0, 2.02 + hop, 0); w.pivot.rotation.set(this.lean * .75 + Math.sin(t * 1.4) * .05, 0, 0)
    w.rider.rotation.y = s.ride.twirl + (back ? Math.PI : 0)
    odile.group.position.set(0, -2.03, 0); odile.group.rotation.set(0, 0, 0)
    // She holds on with both hands and swings from the shoulders.
    const g = [V(.0, 1.60, .16), V(.0, 1.60, -.16)]
    odile.update(dt, { x: .42, y: 1.5 }, .1 + .25 * Math.max(0, speed - 1), { grips: g, hang: { swing: clamp(-(speed - .9) * .5 + Math.sin(t * 1.7) * .10, -.6, .5), kick: Math.sin(t * 2.3) * .10 + this.hop * .5 }, talk: view.talking === 'o', lookY: .10, lookX: .15 * Math.sin(t * .5), glee: Math.max(0, speed - 1.2) })
    const rp = w.ribbon.geometry.attributes.position; for (let i = 0; i < 25; i++) for (let j = 0; j < 3; j++) { const u = i / 24, a = u * 7 - t * (6 + 5 * speed); rp.setXYZ(j * 25 + i, -.10 - u * .95, -.88 + Math.sin(a) * .10 * u + (j - 1) * .055 * (1 - .3 * u) - .12 * u * (1.3 - speed), .07 + Math.cos(a * .8) * .10 * u) } rp.needsUpdate = true; w.ribbon.geometry.computeVertexNormals()
    w.dust.material.uniforms.go.value = place * SPAN * 1.6; w.dust.material.uniforms.len.value = .15 + speed * .75; w.dust.material.uniforms.bright.value = 1 - low * .8
    this.approach(place, near01, low)
    // The ground drops away.
    const g0 = this.got.moon, go = place * SPAN; g0.root.visible = place < .06; g0.root.position.set(-go * .985, -go * (.10 + place * 9), go * .17); w.moon.visible = place > .035 && place < .90
    // The comet comes along for the middle of it.
    const c = this.got.comet, with_ = s.book.comet > 0 && place > .10 && place < .44; if (c) { c.group.visible = with_ || c.at.x > -30 && place < .5 && place > .1; if (c.group.visible) c.update(dt, with_ ? V(1.9, 2.5 + .4 * Math.sin(t), -1.5) : V(-40, 9, -20), .62, false, V(.4, 1.7, 0)) }
    const R = view.room; R.key.intensity = mix(4.2, .7, near01); R.cool.intensity = 1.6 + 1.2 * low; R.lampA.intensity = 3 + 7 * near01; R.earth.visible = place < .925; view.room.stars.visible = true
    this.sea = low * .30
  }
  approach(place, near01, low) {
    const w = this.way, P = this.got.pier; if (!P) return
    const left = (1 - place) * SPAN, c = this.spot(left, place * SPAN, V()), on = place > .90
    w.cloud.visible = place > .84 && place < .985; w.cloud.material.uniforms.uDense.value = ease(.85, .905, place) * (1 - ease(.925, .965, place)); w.cloud.material.uniforms.go.value = place * SPAN
    P.root.visible = place > .875; P.pier.visible = on; this.water.visible = on; this.night.material.opacity = ease(.875, .915, place)
    if (!P.root.visible) return
    P.pier.position.set(c.x - .2, c.y - 2.02, c.z); this.water.position.y = c.y - 2.02 - 2.6; this.water.material.uniforms.uFade.value = ease(.905, .93, place)
    this.lights.forEach((l, i) => l.set(P.pier.position.x + [.2, -2.3, 4.6, 7][i], P.pier.position.y + 2.7, P.pier.position.z - 3.6, i ? 1.2 : 2))
    this.moon.visible = this.halo.visible = place > .92; this.down.mesh.visible = false
    this.moon.position.set(-60, 62, -140); this.moon.scale.setScalar(7); this.halo.position.copy(this.moon.position); this.halo.scale.setScalar(50); this.night.position.set(0, this.water.position.y, 0); this.water.material.uniforms.uMoon.value.set(.5, .30, -.8).normalize()
    const R = this.view.room; R.lampB.position.set(P.pier.position.x + .4, P.pier.position.y + 2.4, P.pier.position.z - 1.6); R.lampB.intensity = 12; R.hatchLight.position.set(P.pier.position.x + 2, P.pier.position.y + 2.4, P.pier.position.z - 1.6); R.hatchLight.intensity = 9
  }
  // After the third pull: up the rope, to see who is on the other end.
  middle(dt) {
    const s = this.s; this.mid = near(this.mid, 1, .55, dt); this.mid = Math.min(1, this.mid + dt * .012)
    const place = .02 + .478 * ease(0, .985, this.mid), w = this.way; this.pathway(place); w.pivot.visible = false; w.cloud.visible = false
    w.dust.material.uniforms.go.value = place * SPAN * 1.6; w.dust.material.uniforms.len.value = .2 + 9 * Math.max(0, .9 - this.mid)
    if (this.got.pier) this.got.pier.root.visible = false
    const R = this.view.room; R.key.intensity = 4; R.cool.intensity = 1.8; R.lampA.intensity = 5; R.lampA.position.set((.5 - place) * SPAN + .5, 2.7, 1.4); R.earth.visible = true; this.at = (.5 - place) * SPAN
    if (this.got.comet) this.got.comet.group.visible = false
  }
  // ---- Afterwards: working beside her --------------------------------------
  pier(dt) {
    const { view, s } = this, P = this.got.pier, bea = this.got.bea, t = this.time, R = view.room, end = this.ending
    P.pier.position.set(.3, 0, -.1); P.pier.visible = this.water.visible = this.moon.visible = this.halo.visible = this.down.mesh.visible = true; this.water.position.y = -2.6; this.water.material.uniforms.uFade.value = 1; this.night.material.opacity = 1
    this.lights.forEach((l, i) => l.set(.3 + [.2, -2.3, 4.6, -6][i], 2.7, -3.6, i ? .5 : .9)); this.skyOver(0, 0, 0, -44, 60, 11, V(1.42, 1.86, 0))
    this.cheerB = Math.max(0, (this.cheerB ?? 0) - dt); const c = this.cheerB, wave = Math.sin(t * 9) * .10 * Math.min(1, c)
    // She minds the counter, facing the page.
    bea.group.position.set(-.62, 0, -2.95); bea.update(dt, { x: .62, y: 1.12 }, .04, { grips: [V(-.44 - wave, 1.16 + .56 * Math.min(1, c), .30), V(-.80, 1.12 + .02 * Math.sin(t * 1.1), .34)], lookX: .55 + .22 * Math.sin(t * .31), lookY: .02, talk: view.talking === 'b' })
    R.key.intensity = 2.0; R.cool.intensity = 1.3; R.lampA.intensity = 6; R.lampB.intensity = 5; R.hatchLight.intensity = 5; R.earth.visible = false
  }
  // ---- Shared ----------------------------------------------------------------
  shots(tall) {
    this.tall = tall; const edge = this.edge = K.HOOK_X - Math.max(2.5, this.s.tune.reach) * .97 - .92
    const s = this.s, H = s.book.phase === K.HAULING, q = this.hauled, turn = this.mode === 'middle', p = s.ride.back ? 1 - s.ride.place : s.ride.place
    const out = {
      outside: tall ? { fov: 50, aim: [(edge + 1.75) / 2, 1.72, -.4], from: [.04, .035, 1], wide: 1.85 - edge, high: 4.9 } : { fov: 38, aim: [(edge + 3.4) / 2, 1.60, 0], from: [.02, .05, 1], wide: 3.9 - edge, high: 3.7 },
      duet: tall ? { fov: 34, aim: [(edge + 1.72) / 2, -.34 + .1 * q, 0], from: [0, .20, 1], wide: 1.85 - edge, high: 5.1 - .2 * q } : { fov: 32, aim: [this.f?.c ?? 1.9, 1.16, 0], from: [0, .07, 1], wide: 2 * ((this.f?.c ?? 1.9) - edge) + .2, high: 2.75, rate: 2 },
      pier: tall ? { fov: 42, aim: [(edge + 1.8) / 2, 1.24, -.3], from: [.02, .07, 1], wide: 1.9 - edge, high: 3.3 } : { fov: 34, aim: [(edge + 2.6) / 2, 1.28, 0], from: [-.02, .05, 1], wide: 2.8 - edge, high: 2.95 },
    }
    if (this.mode === 'ride') out.ride = this.rideShot(p, tall)
    if (turn) { const k = ease(.75, 1, this.mid); out.middle = { fov: tall ? 58 : 44, aim: [mix(5, (this.at ?? 0) + .1, k), mix(1.6, 2.0, k), mix(-1, -.05, k)], from: [mix(-.72, .10, k), mix(.10, .06, k), 1], far: mix(5.2, tall ? 5.2 : 3.5, k), rate: 2.2 } }
    return out
  }
  rideShot(p, tall) {
    // where the eye is, what it looks at, and the lens, from the Moon to the pier
    const KEYS = [[0, 2.9, 1.7, 2.6, -.6, 1.35, -.2, 46], [.07, 2.5, 1.5, 2.3, -.4, 1.35, -.1, 44], [.15, .7, 1.7, 3.3, .3, 1.45, -.1, 42], [.24, -2.0, 1.9, 2.9, .8, 1.6, -.5, 44], [.38, -1.4, 1.2, 3.2, .7, 1.7, -.4, 44], [.46, -2.9, 2.6, 1.9, 1.8, 1.5, -.3, 46], [.495, -.2, 1.9, 3.3, .3, 1.7, 0, 42], [.53, 1.6, 1.4, 3.0, -.2, 1.5, 0, 42], [.64, -2.5, 1.6, 2.5, 1.0, 1.4, -.4, 46], [.80, -3.1, 2.3, 1.7, 1.6, 1.0, -.4, 50], [.91, -3.3, 2.7, 1.9, 2.0, .7, -.4, 50], [.97, -2.6, 2.4, 3.0, 1.2, 1.1, -.5, 46], [1, -1.6, 1.9, 4.2, .7, 1.3, -.6, 42]]
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] < p) i++
    const a = KEYS[i], b = KEYS[i + 1], k = ease(a[0], b[0], p), v = a.map((x, j) => mix(x, b[j], k)), eye = V(v[1], v[2], v[3]), aim = V(v[4], v[5], v[6]), d = eye.clone().sub(aim)
    return { fov: (tall ? v[7] * 1.28 : v[7]) + 5 * clamp(this.s.ride.speed - 1), aim: tall ? [aim.x * .3, aim.y * .5 + .5, aim.z * .5] : [aim.x, aim.y - .22, aim.z], from: d.toArray(), far: d.length() * (tall ? 1.4 : 1.18), rate: 3 }
  }
  batchAt() { return this.mode === 'duet' ? (this.tall ? [.95, 2.05, 0] : [this.f?.c ?? 1.9, this.s.book.phase === K.HAULING ? 2.92 : 2.42, 0]) : [K.HOOK_X + .02, K.HOOK_Y + .52, 0] }
  signal(kind, v) {
    if (kind === K.SIG_HEAVE) { this.kick = 1; this.spin = 7; if (this.mode === 'duet') this.got.bea?.react('joy') }
    if (kind === K.SIG_TUG) { this.kick = 1.6; this.spin = -9; this.view.shake = 1; this.view.odile.react('shock') }
    if (kind === K.SIG_DUET) { this.pulse = 1; this.got.bea?.react('joy'); const f = this.f; if (f) this.view.burst(f.c, this.tall ? -.4 : 1.7, .2, 34, [...DAD, [1, .95, .8]], 1.4) }
    if (kind === K.SIG_SNAP && this.mode === 'duet') this.kick = .7
    if (kind === K.SIG_PERFECT && this.mode === 'pier') { this.got.bea?.react('joy'); this.cheerB = 1.4 }
    if (kind === K.SIG_COMET && v) { this.got.comet?.feed(v !== 9); if (this.got.comet && this.mode !== 'duet') { const p = this.got.comet.at; this.view.burst(p.x, p.y, p.z + .6, 24, [COLOURS[this.s.comet_wants] ?? COLOURS[0], [1, 1, 1]], 1.6) } }
    if (kind === K.SIG_PHASE && v === K.HAULING + .5) { this.view.shake = 1; this.pulse = 2; for (const o of [this.view.odile, this.got.bea]) o?.react('joy'); const f = this.f; if (f) this.view.burst(f.c, this.tall ? -.4 : 1.7, .2, 120, [...DAD, [1, .95, .8]], 2.6) }
  }
  update(dt) {
    this.time += dt; this.kick = Math.max(0, this.kick - dt * 1.6); this.pulse = Math.max(0, (this.pulse ?? 0) - dt * 1.5)
    this.black = Math.max(0, this.black - dt * (this.mode === 'middle' ? 1.2 : 2.4)); this.stage.look.fade = this.black
    const s = this.s, { view } = this; this.tide = near(this.tide ?? 0, s.book.phase === 0 && view.engine.wasm.game_tide(view.engine.game) ? 1 : 0, 2, dt)
    this.own.set(view.blend()); for (const m of [this.ropes, this.dads, this.bindA, this.bindB]) { const u = m.userData.uniforms; u.uFolds.value = 4; u.uHeat.value = .5; u.uGloss.value = .7; u.uLamp.value.set(2.4, 3.2, 1.6); u.uLampColor.value.setRGB(4.4, 3.8, 3.2) }
    this.sea = 0
    if (this.mode !== 'ride' && this.mode !== 'middle' && this.way) this.way.root.visible = false
    if (this.mode === 'inside' || this.mode === 'duet') view.room.earth.visible = this.mode === 'inside'
    if (this.mode === 'outside') this.outside(dt); else if (this.mode === 'duet') { this.duet(dt); this.sea = .16 } else if (this.mode === 'pier') { this.pier(dt); this.sea = .24 } else if (this.mode === 'ride') { this.way.pivot.visible = true; this.ride(dt) } else if (this.mode === 'middle') this.middle(dt)
    // The comet looks in at the windows, too.
    const c = this.got.comet, near0 = s.book.comet > 0 && s.book.phase < K.TOGETHER
    if (c && (this.mode === 'inside' || this.mode === 'outside')) { c.group.visible = near0; if (near0) c.update(dt, this.mode === 'outside' ? (this.tall ? V(-.85, 3.35, -3) : V(-.35, 3.25, -4.4)) : this.tall ? V(-.5, 3.7, -8.6) : V(-1.5, 3.25, -8.8), this.mode === 'outside' ? .85 : 1.15, s.book.comet === K.COMET_HUNGRY, V(K.HOOK_X, 2, .5)) }
    else if (c && this.mode !== 'ride') c.group.visible = false
  }
  // Two sets of materials, cut along two lines. Called once both halves exist.
  tailor() {
    if (this.sewn || !this.got.pier || !this.got.bea) return
    this.sewn = true; const { view } = this, mats = (root, planes) => root.traverse(o => { if (o.material && !o.userData.whole) for (const m of [o.material].flat()) if (!m.isShaderMaterial || m.clipping) m.clippingPlanes = planes })
    const keep = new Set([view.odile.group, this.got.bea.group])
    mats(view.room.root, this.cutMoon); mats(view.room.floor, this.cutMoon); for (const m of [view.machines.material]) m.clippingPlanes = this.cutMoon
    for (const m of Object.values(view.shop.cache)) if (m.isMaterial) m.clippingPlanes = this.cutMoon
    mats(this.got.pier.root, this.cutPier)
  }
}
