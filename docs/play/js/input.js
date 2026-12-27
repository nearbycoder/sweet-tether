// Hands: touch, mouse, keyboard and gamepad all end up as the same few wishes.
import { K } from './engine.js'

export class Input {
  constructor(pad, { drag, scale, any, ui }) {
    Object.assign(this, { pad, drag, scale, any, ui })
    this.pointers = new Map(); this.keys = new Set(); this.press = 0; this.kind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'
    this.toggle = false; this.stuck = false; this.lean = 0; this.hurry = 0; this.buttons = []; this.padOn = false
    const down = e => {
      if (e.button) return
      this.use(e.pointerType === 'touch' ? 'touch' : 'mouse'); any()
      pad.setPointerCapture?.(e.pointerId); pad.focus({ preventScroll: true })
      if (this.toggle) { this.stuck = !this.stuck; if (!this.stuck) this.press |= K.PRESS_FOLD }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); e.preventDefault()
    }
    const move = e => {
      const p = this.pointers.get(e.pointerId); if (!p) return
      const k = scale(), all = [...this.pointers.values()], two = all.length === 2, apart = () => Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y)
      const before = two ? apart() : 0, dx = e.clientX - p.x, dy = e.clientY - p.y
      p.x = e.clientX; p.y = e.clientY
      // Two fingers apart is a pull; one finger moves the free end.
      if (two) drag(-(apart() - before) * k, 0); else drag(dx * k, -dy * k)
      this.lean = Math.max(-1, Math.min(1, this.lean + dx * .006)); this.hurry = Math.max(-1, Math.min(1, this.hurry + dy * .006))
    }
    const up = e => { this.pointers.delete(e.pointerId) }
    pad.addEventListener('pointerdown', down); pad.addEventListener('pointermove', move)
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, up)
    pad.addEventListener('contextmenu', e => e.preventDefault())
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false))
    addEventListener('blur', () => { this.keys.clear(); this.pointers.clear() })
    addEventListener('gamepadconnected', () => { this.padOn = true })
    addEventListener('gamepaddisconnected', () => { if (this.kind === 'pad') ui.lost(); this.padOn = false; this.keys.clear() })
  }
  use(kind) { if (kind !== this.kind) { this.kind = kind; this.ui.kind?.(kind) } }
  key(e, on) {
    const at = document.activeElement, typing = at && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName), busy = at && at !== document.body && at !== this.pad
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const c = e.code
    if (on && !e.repeat) { this.use('keys'); this.any() }
    if (typing) return
    if (document.querySelector('dialog[open]')) { if (on && this.ui.arrow(c)) e.preventDefault(); return }
    // With a button in focus, the arrows walk the shelves; anywhere else they pull.
    if (busy) {
      if (on && c === 'Escape') { this.pad.focus(); e.preventDefault(); return }
      if (on && this.ui.arrow(c)) { e.preventDefault(); return }
      if (c === 'Space' || c === 'Enter') return
    }
    if (on && !e.repeat) {
      if (/^Digit[1-6]$/.test(c)) return this.ui.tab(+c[5] - 1)
      if (c === 'KeyB') return this.ui.boil(); if (c === 'KeyH') return this.ui.hatch(); if (c === 'KeyM') return this.ui.mute(); if (c === 'KeyP') return this.ui.menu()
      // The browser closes a dialog on Escape, and would close this one with the press that opened it.
      if (c === 'Escape') { e.preventDefault(); if (!document.body.classList.contains('rolling')) this.ui.menu(); return }
      if (c === 'KeyE') { this.ui.enter(); return e.preventDefault() }
    }
    const pulls = ['Space', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'Enter', 'KeyF']
    if (!pulls.includes(c)) return
    e.preventDefault()
    if (on) {
      if (!e.repeat) {
        if (c === 'Enter' || c === 'ArrowUp' || c === 'KeyW') this.press |= K.PRESS_FOLD
        if (c === 'KeyF') this.press |= K.PRESS_SNAP
        if (this.toggle && (c === 'Space' || c === 'ArrowLeft')) { this.stuck = !this.stuck; if (!this.stuck) this.press |= K.PRESS_FOLD }
      }
      this.keys.add(c)
    } else this.keys.delete(c)
  }
  gamepad(dt) {
    const p = navigator.getGamepads?.().find(g => g?.connected && g.mapping === 'standard') ?? navigator.getGamepads?.().find(g => g?.connected)
    if (!p) { this.padPull = false; return }
    const was = this.buttons, now = this.buttons = p.buttons.map(b => b.pressed || b.value > .5), hit = i => now[i] && !was[i]
    const [lx = 0, ly = 0, rx = 0] = p.axes
    if (now.some((b, i) => b && !was[i]) || Math.hypot(lx, ly) > .6 || Math.abs(rx) > .6) { this.use('pad'); this.any() }
    if (this.kind !== 'pad') return
    const inUi = this.ui.busy()
    // The D-pad and shoulder buttons walk the shelves; the sticks and A pull.
    const dirs = [[12, 'ArrowUp'], [13, 'ArrowDown'], [14, 'ArrowLeft'], [15, 'ArrowRight']]
    for (const [i, c] of dirs) {
      if (hit(i)) { if (!inUi) this.ui.enter(); else this.ui.arrow(c); this.repeat = .38 }
      else if (now[i] && inUi && (this.repeat -= dt) < 0) { this.ui.arrow(c); this.repeat = .12 }
    }
    if (hit(4)) this.ui.turn(-1); if (hit(5)) this.ui.turn(1); if (hit(9)) this.ui.menu(); if (hit(8)) this.ui.first()
    if (hit(1)) this.ui.back()
    if (inUi) { if (hit(0)) document.activeElement.click(); if (Math.abs(ly) > .5) document.querySelector('#goods, dialog[open]')?.scrollBy(0, ly * 14); this.padPull = false; this.lean = 0; return }
    if (this.toggle && hit(0)) { this.stuck = !this.stuck; if (!this.stuck) this.press |= K.PRESS_FOLD }
    this.padPull = (now[0] && !this.toggle) || now[6] || now[7] || lx < -.5 || rx > .5
    if (hit(2) || (ly < -.7 && !(this.lastY < -.7))) this.press |= K.PRESS_FOLD
    if (hit(3)) this.press |= K.PRESS_SNAP
    this.lastY = ly; this.padLean = Math.abs(lx) > .2 ? lx : 0; this.padHurry = Math.abs(ly) > .2 ? ly : 0
  }
  // The bits for this frame. Presses are used up by being read.
  read(dt) {
    this.gamepad(dt)
    const k = this.keys, press = this.press; this.press = 0
    let held = press
    if (this.pointers.size && !this.toggle) held |= K.HOLD_GRAB
    if (this.stuck || this.padPull || (!this.toggle && (k.has('Space') || k.has('ArrowLeft') || k.has('KeyA')))) held |= K.HOLD_PULL
    return held
  }
  steer(dt) {
    const k = this.keys, x = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0), y = (k.has('ArrowDown') || k.has('KeyS') || k.has('Space') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0)
    if (!this.pointers.size) { this.lean *= Math.exp(-3 * dt); this.hurry *= Math.exp(-3 * dt) }
    const c = v => Math.max(-1, Math.min(1, v))
    return [c(this.lean + x + (this.padLean ?? 0)), c(this.hurry + y + (this.padHurry ?? 0))]
  }
}
