// The live taffy at the top of the page. This is the game's own simulation,
// character and material, drawn over a still of the shop.
import * as T from '../play/vendor/three.js'
import { loadEngine, K } from '../play/js/engine.js'
import { COLOURS } from '../play/js/colours.js'
import { Stage, noiseTexture } from '../play/js/stage.js'
import { taffyMaterial, Skein, SliceTexture } from '../play/js/taffy.js'
import { Workshop } from '../play/js/materials.js'
import { Performer } from '../play/js/odile.js'
import { environment } from '../play/js/room.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
// The same cameras that took the two stills. See studio/stills.mjs.
const SHOTS = { wide: { w: 1280, h: 720, fov: 30, aim: [-.80, 1.86, 0], from: [.03, .04, 1], far: 6.5 }, tall: { w: 450, h: 900, fov: 38, aim: [-.33, 2.55, 0], from: [.06, .05, 1], far: 10 } }

export async function hero(canvas, pad, tell) {
  const base = new URL('../', import.meta.url).href, loader = new T.GLTFLoader()
  const [engine, odile, hook] = await Promise.all([loadEngine(), loader.loadAsync(base + 'play/models/odile.glb'), loader.loadAsync(base + 'media/hook.glb')])
  const { wasm, game, state: s } = engine, small = Math.min(innerWidth, innerHeight) < 600
  const stage = new Stage(canvas, small ? 'low' : 'medium', true), scene = stage.scene, noise = noiseTexture(), shop = new Workshop(noise)
  stage.look.grain = 0; stage.look.vignette = 0; stage.mirrors.forEach(m => m.on = false)
  scene.environment = environment(stage.renderer); scene.environmentIntensity = .5
  const key = new T.DirectionalLight('#ffdcae', 2.7), cool = new T.DirectionalLight('#8db4ff', 1.15), a = new T.PointLight('#ffbf7a', 9, 9, 1.8), b = new T.PointLight('#ffc284', 7, 9, 1.8)
  key.position.set(-2.4, 5.2, 3.6); key.target.position.set(0, .7, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3, bottom: -2.4, near: .5, far: 13 }); key.shadow.bias = -.0005; key.shadow.normalBias = .012
  cool.position.set(2.2, 3, -5); a.position.set(-1.55, 2.35, -.4); b.position.set(.62, 2.65, -.9); scene.add(key, key.target, cool, a, b)
  shop.dress(hook.scene); scene.add(hook.scene)
  const her = new Performer(odile.scene, shop); scene.add(her.group)
  // Her shadow falls on a floor that is only there to catch it.
  const floor = new T.Mesh(new T.PlaneGeometry(12, 8).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: .5 })); floor.receiveShadow = true; scene.add(floor)
  const slice = new SliceTexture(), last = new SliceTexture(), warm = taffyMaterial(noise, slice), flying = taffyMaterial(noise, last), skein = new Skein(engine, 0, warm), tail = new Skein(engine, 1, flying); scene.add(skein.mesh, tail.mesh)
  for (const m of [warm, flying]) { m.userData.uniforms.uLamp.value.set(-.5, 2.6, 1.2); m.userData.uniforms.uLampColor.value.setRGB(3.6, 2.7, 1.9) }
  wasm.game_help(game, 1, 1, 0)

  let shot = SHOTS.wide, scale = 1
  const frame = () => {
    stage.resize()
    const r = canvas.getBoundingClientRect(), W = r.width, H = r.height; shot = W / H < .8 ? SHOTS.tall : SHOTS.wide
    // The still is laid with object-fit: cover, so crop the lens the same way.
    const k = Math.max(W / shot.w, H / shot.h), fw = shot.w * k, fh = shot.h * k, cam = stage.camera, aim = V(...shot.aim)
    cam.position.copy(aim).addScaledVector(V(...shot.from).normalize(), shot.far); cam.fov = shot.fov; cam.aspect = fw / fh; cam.lookAt(aim)
    const x = +getComputedStyle(canvas).getPropertyValue('--at') || .5
    cam.setViewOffset(fw, fh, (fw - W) * x, (fh - H) * .5, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    scale = 2 * Math.tan(shot.fov * Math.PI / 360) * shot.far / fh
  }
  const cells = () => { const n = Math.min(12, s.slice.count), out = []; for (let i = 0; i < n; i++) out.push(COLOURS[s.slice.cells[i]] ?? COLOURS[0]); return out }

  let held = false, press = 0, seen = s.signal_count, gleam = 0, demo = 2.2, mine = false, at = null
  const down = e => { if (e.button) return; held = mine = true; at = [e.clientX, e.clientY]; pad.setPointerCapture?.(e.pointerId); tell('hold') }
  const move = e => { if (!held || !at) return; wasm.game_drag(game, (e.clientX - at[0]) * scale * 1.3, -(e.clientY - at[1]) * scale * 1.3); at = [e.clientX, e.clientY] }
  const up = () => { if (held) { held = false; at = null } }
  pad.addEventListener('pointerdown', down); pad.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, up)
  pad.addEventListener('contextmenu', e => e.preventDefault())
  pad.addEventListener('keydown', e => { if (e.code === 'Space') { e.preventDefault(); held = mine = true; at = null } }); pad.addEventListener('keyup', e => { if (e.code === 'Space') { e.preventDefault(); held = false } }); pad.addEventListener('blur', up)

  const step = dt => {
    // Until somebody takes hold, she shows how it is done.
    let hold = held ? (at ? K.HOLD_GRAB : K.HOLD_PULL) : 0
    if (!mine) hold = s.hands.mode === 1 && s.hands.stretch > .93 && wasm.game_glint(game) ? 4 : 2
    wasm.game_step(game, dt, hold | press); press = 0
    for (let i = Math.max(seen, s.signal_count - K.SIGNALS); i < s.signal_count; i++) {
      const q = s.signals[i % K.SIGNALS], k = q.kind
      if (k === K.SIG_PERFECT) { her.react('joy'); gleam = 1; if (mine) tell('glint', q.value) }
      if (k === K.SIG_SNAP) { last.set(cells()); if (mine) tell('snap', s.book.rope) }
      if (k === K.SIG_FOLD && mine) tell('fold', s.skein.folds)
      if (k === K.SIG_CRACK) { her.react('shock'); if (mine) tell('crack') }
    }
    seen = s.signal_count; slice.set(cells()); gleam = Math.max(0, gleam - dt * 3.2)
    const h = s.hands, k = s.skein
    for (const [m, x] of [[warm, k], [flying, s.flying]]) { const u = m.userData.uniforms; u.uFolds.value = x.folds; u.uHeat.value = x.heat; u.uGloss.value = clamp(.55 + h.shine * .06) }
    const u = warm.userData.uniforms, g = h.glint % s.tune.glint_every, shiny = h.mode === 1 && h.glint > 0
    u.uGlint.value = Math.min(g / K.GLINT_RUN, 1) * skein.length(); u.uGlintPower.value = shiny ? 3 * (1 - clamp((g - K.GLINT_RUN) * 4)) : 0; u.uFlash.value = gleam * .3
    skein.update(); tail.update()
    const dir = V(k.x[31] - h.x, k.y[31] - h.y); if (dir.lengthSq() < 1e-6) dir.set(1, .2, 0)
    her.update(dt, { x: h.x, y: h.y }, h.mode === 1 ? h.stretch : .1, { dir: dir.normalize(), lookX: h.mode !== 1 || h.stretch < .3 ? -.32 : -.08, lookY: 0 })
  }
  const box = engine.claim(8 * K.SAVE_CELLS)
  let time = 0; frame(); step(1 / 60); stage.render(0)
  return {
    frame, state: s, step,
    tick(dt) { time += dt; step(Math.min(dt, .05)); stage.render(time) },
    // What the visitor pulled here goes with them into the game.
    save: () => mine && s.book.batches > 0 ? Array.from(engine.refresh().f64.subarray(box / 8, box / 8 + wasm.game_save(game, box, K.SAVE_CELLS))) : null,
  }
}
