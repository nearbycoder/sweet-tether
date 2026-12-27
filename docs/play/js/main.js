// Start up, the loop, saving, and the radio.
import { loadEngine, K } from './engine.js'
import { View } from './view.js'
import { Input } from './input.js'
import { UI, length, el } from './ui.js'
import { Sound } from './sound.js'
import { LINES, SCENES, SPEAKERS } from './script.js'
import { credits } from './credits.js'

const $ = s => document.querySelector(s), KEY = 'sweet-tether', reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const DEFAULTS = { music: .7, effects: .8, voice: 1, muted: false, captions: true, toggle: false, help: 0, calm: false, auto: false, quality: 'auto', still: reduce, noflash: false, contrast: matchMedia('(prefers-contrast: more)').matches, pin: false }

class Radio {
  constructor(app) { this.app = app; this.queue = []; this.live = false }
  play(scene) { if (SCENES[scene]) { this.queue.push(...SCENES[scene].map((id, i) => ({ id, last: i === SCENES[scene].length - 1 }))); this.next() } }
  // Light needs 1.28 seconds to cross. On the way home it needs less and less.
  lag() { const { ride, book } = this.app.s; return book.phase >= 4 && ride.time > 0 ? 1.28 * (ride.back ? ride.place : 1 - ride.place) : 1.28 }
  wait(s) { return new Promise(r => { this.timer = { left: s, r } }) }
  tick(dt) { if (this.timer && (this.timer.left -= dt) <= 0) { const { r } = this.timer; this.timer = null; r() } }
  async next() {
    if (this.live) return
    this.live = true
    const talk = $('#talk'), cap = $('#caption'), radio = $('#radio'), dot = $('#radio i'), { sound, view, settings } = this.app
    sound.play('radioon', { gain: .5 })
    let from = ''
    while (this.queue.length) {
      const { id, last } = this.queue.shift(), who = id[0], lag = this.lag()
      if (from === 'o' && who === 'b' && lag > .12) {
        // Out to Earth, and back again.
        radio.classList.add('on'); dot.style.transition = 'none'; dot.style.left = '4px'; dot.getBoundingClientRect(); dot.style.transition = `left ${lag}s linear`; dot.style.left = '166px'
        await this.wait(lag); dot.style.left = '4px'; await this.wait(lag + .15); radio.classList.remove('on')
      } else if (from) await this.wait(.4)
      from = who
      cap.className = who; cap.innerHTML = `<b>${SPEAKERS[who]}</b>`; cap.append(LINES[id]); talk.classList.toggle('on', settings.captions)
      view.talking = who
      const heard = await sound.say(id, who !== 'o', 1 - lag / 1.28)
      await this.wait(Math.max(heard + .25, heard ? 1.3 : 1.1 + LINES[id].length * .055))
      view.talking = ''
      if (last) { await this.wait(.7); talk.classList.remove('on'); from = '' }
    }
    talk.classList.remove('on'); sound.play('radiooff', { gain: .4 }); this.live = false
  }
}

const app = window.sweetTether = {
  settings: { ...DEFAULTS }, paused: false, seen: 0,
  pause(yes) { this.paused = yes; if (yes) this.sound.loop('stretch1', 0) },
  riding() { const s = this.s; return s.book.phase === K.RIDING || (s.book.phase === K.HOME && s.ride.time > 0 && s.ride.place < 1) },
  wipe(done) { const w = $('#wipe'); if (this.wiping) return; this.wiping = true; w.classList.add('on'); setTimeout(() => { done(); this.view.placed = false; this.ui.measure(); setTimeout(() => { w.classList.remove('on'); this.wiping = false }, 120) }, this.settings.still ? 60 : 340) },
  // Saves: the numbers come out of the simulation, and only it can read them back.
  cells() { const n = this.wasm.game_save(this.game, this.box, K.SAVE_CELLS); return Array.from(this.engine.refresh().f64.subarray(this.box / 8, this.box / 8 + n)) },
  open(cells) { if (!Array.isArray(cells) || cells.length > K.SAVE_CELLS || !cells.every(c => typeof c === 'number')) return 0; this.engine.refresh().f64.set(cells, this.box / 8); return this.wasm.game_load(this.game, this.box, cells.length) },
  save() { if (this.wiped) return; try { localStorage.setItem(KEY, JSON.stringify({ cells: this.cells(), at: Date.now(), settings: this.settings })) } catch {} },
  exportSave() { const b = new Uint8Array(new Float64Array(this.cells()).buffer); let t = ''; for (const c of b) t += String.fromCharCode(c); return 'TETHER1.' + btoa(t) },
  importSave(text) {
    try { const t = text.trim(); if (!t.startsWith('TETHER1.')) return false; const raw = atob(t.slice(8)), b = Uint8Array.from(raw, c => c.charCodeAt(0)); if (b.length % 8) return false; if (!this.open(Array.from(new Float64Array(b.buffer)))) return false } catch { return false }
    this.seen = 0; this.fresh(); this.save(); return true
  },
  reset() { this.wasm.game_new(this.game); this.seen = 0; this.fresh(); this.save() },
  fresh() { this.seen = this.s.signal_count; this.ui.key = ''; this.ui.was = undefined; this.ui.shelf = 'hands'; this.help(); this.view.placed = false; this.ui.measure(); $('#credits').hidden = true },
  help() { const t = this.settings; this.wasm.game_help(this.game, t.help, t.calm ? 1 : 0, t.auto ? 1 : 0) },
  applySettings() {
    const t = this.settings, { sound, view, input } = this
    Object.assign(sound.levels, { music: t.music, effects: t.effects, voice: t.voice }); sound.muted = t.muted; sound.apply()
    view.calm = t.still; view.flash = !t.noflash; input.toggle = t.toggle; if (!t.toggle) input.stuck = false
    document.body.classList.toggle('still', t.still); document.body.classList.toggle('contrast', t.contrast); if (!t.captions) $('#talk').classList.remove('on')
    const tier = t.quality === 'auto' ? this.autoTier : t.quality; if (view.stage.tierName !== tier) view.stage.setTier(tier)
    this.help(); this.save()
  },
  rollCredits() { credits($('#credits'), this) },
}

function music(s) {
  const p = s.book.phase
  if (p === K.HAULING) return s.book.haul >= K.HAUL_GOAL && s.turn_time > 8 ? null : 'both'
  if (p === K.RIDING) return 'ride'
  if (p === K.TOGETHER || p === K.HOME) return 'two'
  if (p === K.TURNING) return s.job.progress >= s.job.need ? 'two' : null
  if (s.book.rope > 15e6 && s.book.rope < 60e6 && s.view === K.INSIDE && s.tune.arms < 40) return 'middle'
  return s.tune.arms >= 2 ? 'brass' : 'pier'
}

function hear(kind, v, x) {
  const { sound: a, s } = app, pan = Math.max(-1, Math.min(1, (x ?? 0) * .4))
  const h = s.hands
  if (kind === K.SIG_GRAB) a.play('regrip', { gain: .35, pan })
  if (kind === K.SIG_FULL) a.play('tick', { gain: .25, pan: -.5 })
  if (kind === K.SIG_SWING) a.any(['stretch2', 'stretch3'], { gain: .28, rate: 1.5, pan })
  if (kind === K.SIG_FOLD) { a.any(['slap1', 'slap2', 'slap3', 'slap4'], { gain: .75, rate: 1.12 - Math.min(10, v) * .035, pan: .4 }); if (s.tune.arms) a.any(['arm1', 'arm2', 'arm3'], { gain: .10 + .02 * Math.min(8, s.tune.arms), wait: .09, pan: -.2, wander: .12 }) }
  // The glint climbs the scale of the waltz, one note for each in a row.
  if (kind === K.SIG_PERFECT) { const n = [0, 4, 7, 9, 12, 16, 19, 21, 24][Math.min(8, v - 1)] ?? 0; a.play('ping' + (1 + v % 2), { gain: .42, rate: 2 ** ((n - 12) / 12), pan: -.3, wander: 0 }) }
  if (kind === K.SIG_CRACK) a.any(['crack1', 'crack2'], { gain: .8, pan })
  if (kind === K.SIG_SNAP) a.any(['snapon1', 'snapon2'], { gain: .6, pan: .5 })
  if (kind === K.SIG_MIRROR || kind === K.SIG_GOLD) a.play('chime', { gain: .5 })
  if (kind === K.SIG_BUY) a.play('till', { gain: .5 })
  if (kind === K.SIG_REACT) a.play('chime', { gain: .6, rate: 1.26 })
  if (kind === K.SIG_STRIPE) a.play('pour', { gain: .4, rate: 1.3 })
  if (kind === K.SIG_BREATH) a.play('ping2', { gain: .25, rate: .5 })
  if (kind === K.SIG_WHISTLE) { a.play('kettle', { gain: .0 }); a.play('coo', { gain: .5, rate: 1.7 }) }
  if (kind === K.SIG_JOB) a.play(v === K.JOB_CANISTER ? 'canister' : v === K.JOB_FRAY ? 'fray' : v === K.JOB_JUNK ? 'ping1' : 'tug', { gain: .5, pan: .7 })
  if (kind === K.SIG_HEAVE) a.play('mend', { gain: .5 })
  if (kind === K.SIG_JOB_DONE) a.play('parcel', { gain: .6, pan: .5 })
  if (kind === K.SIG_COMET) a.any(['munch1', 'munch2'], { gain: v === 9 ? .3 : .6 })
  if (kind === K.SIG_TUG) a.play('tug', { gain: 1 })
  if (kind === K.SIG_DUET) { a.play('ping1', { gain: .35, rate: 1.0, pan: -.4, wander: 0 }); a.play('ping2', { gain: .35, rate: 1.26, pan: .4, wander: 0 }) }
  if (kind === K.SIG_TRIAL) a.play(v ? 'chime' : 'deny', { gain: .6 })
  if (kind === K.SIG_PHASE && v === K.HAULING + .5) a.play('knot', { gain: 1 })
}

function signals() {
  const { s } = app, n = s.signal_count
  for (let i = Math.max(app.seen, n - K.SIGNALS); i < n; i++) {
    const q = s.signals[i % K.SIGNALS], { kind, value, x, y } = q
    app.view.signal(kind, value, x, y); app.ui.signal(kind, value, x, y); hear(kind, value, x)
    if (kind === K.SIG_SCENE) app.radio.play(value)
    if (kind === K.SIG_BOIL || kind === K.SIG_PHASE || kind === K.SIG_JOB_DONE) app.save()
    if (kind === K.SIG_PHASE && value === K.HOME && s.book.rides === 1) app.rollCredits()
  }
  app.seen = n
}

let last = 0, slow = 0, frames = 0, spent = 0, saved = 0
function step(dt) {
  const { s, input, view, ui, sound } = app
  const held = input.read(dt)
  if (!app.paused) {
    if (app.riding()) { const [x, y] = input.steer(dt); app.wasm.game_lean(app.game, x, y) }
    app.wasm.game_step(app.game, dt, held); signals(); app.radio.tick(dt)
    // The taffy creaks as it is drawn, and the wheel hums.
    const h = s.hands, v = h.mode === 1 ? Math.max(0, h.speed) : 0
    sound.loop('stretch1', Math.min(.5, v * .10) * (h.stretch > .02 ? 1 : 0), .7 + h.stretch * .5 + .1 * s.skein.folds)
    const ride = app.riding(), out = s.view === K.OUTSIDE
    sound.loop('flywheel', s.book.own[K.FLYWHEEL] === 1 && !ride && !out ? .05 + .16 * s.spin : 0, .6 + .7 * s.spin); sound.loop('kettle', ride || out ? 0 : .10); sound.loop('room', ride || out ? .02 : .12)
    sound.loop('whoosh', ride ? .10 + .22 * s.ride.speed : out ? .02 : 0, .6 + .3 * s.ride.speed); sound.loop('sea', view.places?.sea ?? 0); sound.loop('radiohiss', app.radio.live && !ride ? .035 : 0)
    sound.music(music(s))
    view.update(dt)
    if ((saved += dt) > 12) { saved = 0; app.save() }
  }
  ui.update(dt)
}
function frame(now) {
  requestAnimationFrame(frame)
  if (app.manual) return
  const dt = Math.min(.1, (now - last) / 1000 || 0); last = now
  if (document.hidden) return
  try { step(dt) } catch (e) { return stumble(e) }
  app.view.render()
  // Step the detail down when the machine cannot keep up. Never up again by itself.
  if (app.settings.quality === 'auto' && dt < .1 && !app.paused) {
    frames++; spent += dt
    if (spent > 4) { const fps = frames / spent; frames = spent = 0; slow = fps < 46 ? slow + 1 : 0; if (slow >= 2) { slow = 0; const next = { high: 'medium', medium: 'low' }[app.autoTier]; if (next) { app.autoTier = next; app.view.stage.setTier(next); app.view.placed = false } else if ((app.view.stage.dynamic ?? 1) > .7) { app.view.stage.dynamic = (app.view.stage.dynamic ?? 1) - .15; app.view.stage.resize() } } }
  }
}

// If the simulation ever stops dead, go back to the last save instead of leaving a still picture.
function stumble(e) {
  console.error(e); app.manual = true; app.wiped = true
  const n = +(sessionStorage.stumbles ?? 0); sessionStorage.stumbles = n + 1
  if (n < 2) return location.reload()
  app.ui.dialog('<h2>Something snapped</h2><p>The shop stopped working, and starting it again did not help. Your last save is safe in this browser: copy it from the menu after reloading, and please report it on GitHub.</p><div class="btns"><button class="btn hot" onclick="sessionStorage.clear();location.reload()">Reload</button></div>')
}

async function start() {
  const bar = $('.bar i'); bar.style.width = '8%'
  if (!document.createElement('canvas').getContext('webgl2')) { $('#loading').textContent = 'This browser cannot draw the shop: it needs WebGL 2.'; return }
  let kept = null; try { kept = JSON.parse(localStorage.getItem(KEY)) } catch {}
  Object.assign(app.settings, kept?.settings)
  app.engine = await loadEngine(); app.wasm = app.engine.wasm; app.game = app.engine.game; app.s = app.engine.state; app.box = app.engine.claim(8 * K.SAVE_CELLS)
  const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.deviceMemory ?? 8) < 4
  app.autoTier = new URLSearchParams(location.search).get('detail') ?? (small ? 'medium' : 'high')
  const quality = app.settings.quality === 'auto' ? app.autoTier : app.settings.quality
  app.view = await View.make($('#scene'), app.engine, quality, n => bar.style.width = Math.min(92, 8 + n / 9.2e6 * 84) + '%')
  app.sound = new Sound()
  app.input = new Input($('#pull'), { drag: (x, y) => app.wasm.game_drag(app.game, x, y), scale: () => app.view.perPixel(), any: () => app.sound.unlock(), ui: null })
  app.ui = app.input.ui = new UI(app); app.radio = new Radio(app)
  $('#game').hidden = false; app.ui.measure()
  const back = kept?.cells && app.open(kept.cells)
  app.seen = app.s.signal_count
  app.applySettings(); app.ui.pin(); app.input.ui.kind(app.input.kind)
  if (back) {
    const away = (Date.now() - kept.at) / 1000, made = app.wasm.game_away(app.game, away)
    if (made > 0) app.ui.dialog(`<h2>The hooks kept going</h2><p>${away < 5400 ? Math.round(away / 60) + ' minutes' : (away / 3600).toFixed(away < 36000 ? 1 : 0) + ' hours'} away. Between them, they made another <b>${length(made)}</b> of taffy.</p>${app.s.book.own[K.NIGHT_SHIFT] === 1 ? '' : '<p>They stop after an hour. A Night Shift would last eight.</p>'}<div class="btns"><button class="btn hot" data-go>Back to work</button></div>`, e => { if (e.target.closest('[data-go]')) app.ui.close() })
  } else if (kept?.cells) app.ui.dialog('<h2>That save would not open</h2><p>Something damaged it, so this is a fresh start. If you kept a copy, you can open it from the menu.</p><div class="btns"><button class="btn hot" data-go>Start pulling</button></div>', e => { if (e.target.closest('[data-go]')) app.ui.close() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) { app.save(); app.hid = Date.now(); app.sound.pause(true) } else { app.sound.pause(app.settings.muted && false); if (app.hid && Date.now() - app.hid > 120000) app.wasm.game_away(app.game, (Date.now() - app.hid) / 1000); last = performance.now() } })
  addEventListener('pagehide', () => app.save())
  addEventListener('resize', () => { app.view.stage.resize(); app.view.placed = false })
  $('#scene').addEventListener('webglcontextlost', e => { e.preventDefault(); app.save(); app.ui.dialog('<h2>The picture stopped</h2><p>The browser took back the graphics. Your rope is saved.</p><div class="btns"><button class="btn hot" onclick="location.reload()">Reload</button></div>') })
  app.step = step; view0(); requestAnimationFrame(frame)
}
function view0() {
  step(.016); app.view.render(); $('.bar i').style.width = '100%'
  $('#cover').classList.add('gone'); $('#pull').focus({ preventScroll: true }); window.ready = 1
}
start().catch(e => { console.error(e); $('#loading').textContent = 'The kettle would not light. Please reload the page.' })
