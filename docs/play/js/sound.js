// Sound: music that grows with the room, taffy, brass, and two people talking.
const FILES = `slap1 slap2 slap3 slap4 stretch1 stretch2 stretch3 regrip snapon1 snapon2 crack1 crack2 till tick deny arm1 arm2 arm3 radioon radiooff ping1 ping2
 chime boil pour whoosh flywheel kettle room radiohiss canister parcel fray mend tug munch1 munch2 coo knot sea gull steps whistle`.split(/\s+/)
const MUSIC = { pier: 105, brass: 105, middle: 100, two: 90, both: 0, ride: 0 }
const url = n => new URL(`../sound/${n}.mp3`, import.meta.url)

export class Sound {
  constructor() {
    this.levels = { music: .7, effects: .8, voice: 1 }; this.muted = false
    this.buffers = {}; this.pending = {}; this.loops = {}; this.now = null; this.ready = false
  }
  // Browsers only allow sound after a gesture.
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return }
    const C = window.AudioContext || window.webkitAudioContext
    if (!C) return
    const x = this.ctx = new C()
    const master = this.master = x.createDynamicsCompressor()
    master.threshold.value = -10; master.ratio.value = 5; master.attack.value = .004; master.release.value = .2
    this.out = x.createGain(); master.connect(this.out).connect(x.destination)
    this.bus = {}
    for (const k of ['music', 'effects', 'voice']) { this.bus[k] = x.createGain(); this.bus[k].connect(master) }
    this.duck = x.createGain(); this.duck.connect(this.bus.music)
    // The radio: a narrow band and a little grit.
    const hp = x.createBiquadFilter(), lp = x.createBiquadFilter(), mid = x.createBiquadFilter(), grit = x.createWaveShaper()
    hp.type = 'highpass'; hp.frequency.value = 340; lp.type = 'lowpass'; lp.frequency.value = 3300; mid.type = 'peaking'; mid.frequency.value = 1500; mid.gain.value = 5; mid.Q.value = .8
    grit.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 1.7) / 1.05)
    this.radio = hp; hp.connect(lp).connect(mid).connect(grit).connect(this.bus.voice)
    this.dryness = { hp, lp, mid }
    this.apply(); this.ready = true
    for (const f of FILES) this.load(f)
    if (this.want) this.music(this.want)
  }
  apply() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.out.gain.setTargetAtTime(this.muted ? 0 : 1, t, .02)
    this.bus.music.gain.setTargetAtTime(this.levels.music * .62, t, .05)
    this.bus.effects.gain.setTargetAtTime(this.levels.effects * .8, t, .05)
    this.bus.voice.gain.setTargetAtTime(this.levels.voice * 1.1, t, .05)
  }
  load(name) {
    return this.pending[name] ??= fetch(url(name)).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer() })
      .then(b => this.ctx.decodeAudioData(b)).then(b => this.buffers[name] = b).catch(() => null)
  }
  play(name, { gain = 1, rate = 1, pan = 0, wait = 0, bus = 'effects', wander = .04 } = {}) {
    const b = this.buffers[name]
    if (!b || !this.ctx || this.ctx.state !== 'running') return null
    const x = this.ctx, s = x.createBufferSource(), g = x.createGain()
    s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * wander); g.gain.value = gain
    let to = this.bus[bus]
    if (pan && x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = pan; p.connect(to); to = p }
    s.connect(g).connect(to); s.start(x.currentTime + wait)
    return { s, g }
  }
  any(list, opt) { return this.play(list[Math.random() * list.length | 0], opt) }
  // A bed that is always running, at whatever level it is needed now.
  loop(name, gain, rate = 1) {
    if (!this.ctx) return
    let l = this.loops[name]
    if (!l) {
      if (gain < .004 || !this.buffers[name]) return
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain()
      s.buffer = this.buffers[name]; s.loop = true; trim(s, null); g.gain.value = 0; s.connect(g).connect(this.bus.effects); s.start()
      l = this.loops[name] = { s, g }
    }
    const t = this.ctx.currentTime
    l.g.gain.setTargetAtTime(gain, t, .06); l.s.playbackRate.setTargetAtTime(rate, t, .06)
  }
  // Cross-fade to another piece. Both and Ride play once.
  async music(name) {
    this.want = name
    if (!this.ctx || this.now?.name === name) return
    const old = this.now, x = this.ctx
    this.now = { name }
    const mine = this.now
    const b = name && await this.load('music-' + name)
    if (this.now !== mine) return
    const t = x.currentTime, slow = MUSIC[name] ? 2.2 : .5
    if (old?.g) { old.g.gain.cancelScheduledValues(t); old.g.gain.setTargetAtTime(0, t, slow / 2.5); old.s.stop(t + slow * 3) }
    if (!b) return
    const s = x.createBufferSource(), g = x.createGain()
    s.buffer = b; if (MUSIC[name]) { s.loop = true; trim(s, MUSIC[name]) }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + slow); s.connect(g).connect(this.duck)
    s.start(t, s.loop ? s.loopStart : 0)
    Object.assign(mine, { s, g, began: t })
  }
  musicTime() { return this.now?.began ? this.ctx.currentTime - this.now.began : -1 }
  // Speak a line. Resolves to its length in seconds, or 0 when there is no sound.
  async say(id, radio, near = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return 0
    const b = await this.load(id)
    if (!b) return 0
    const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), g = x.createGain()
    // Close to home, the radio clears.
    this.dryness.hp.frequency.value = 340 - 260 * near; this.dryness.lp.frequency.value = 3300 + 12000 * near; this.dryness.mid.gain.value = 5 * (1 - near)
    s.buffer = b; g.gain.value = 1; s.connect(g).connect(radio ? this.radio : this.bus.voice); s.start()
    this.duck.gain.cancelScheduledValues(t); this.duck.gain.setTargetAtTime(.42, t, .12); this.duck.gain.setTargetAtTime(1, t + b.duration + .25, .5)
    this.speaking = s
    return b.duration
  }
  hush() { try { this.speaking?.stop() } catch {} }
  pause(yes) { if (this.ctx) yes ? this.ctx.suspend() : this.ctx.resume() }
}

// MP3 decoders may leave a little silence at each end. Loop inside it.
function trim(source, length) {
  const b = source.buffer, extra = length ? b.duration - length : b.duration % .5
  const start = extra > .004 && extra < .12 ? Math.min(extra, .026) : 0
  source.loopStart = start; source.loopEnd = length ? Math.min(b.duration, start + length) : b.duration - Math.max(0, extra - start)
}
