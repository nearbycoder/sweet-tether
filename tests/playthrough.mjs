// Plays the whole game in a real browser, first second to credits, with one kind
// of input. Every pull, throw, purchase, dialog and lean is a real event sent to
// the page. Only the clock is hurried: frames are stepped as fast as they compute.
//
//   node tests/playthrough.mjs mouse|touch|keys|pad [chromium|firefox|webkit] [WxH]
import * as playwright from 'playwright'
import { mkdirSync } from 'node:fs'
import { serve } from '../tools/serve.mjs'

const how = process.argv[2] ?? 'mouse', browser = process.argv[3] ?? 'chromium', touch = how === 'touch'
const [W, H] = (process.argv[4] ?? (touch ? '390x844' : '1280x720')).split('x').map(Number)
const shots = new URL(`../.work/walk/${how}/`, import.meta.url).pathname; mkdirSync(shots, { recursive: true })
const { server, url } = await serve()
const b = await playwright[browser].launch(browser === 'chromium' ? { args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] } : {})
const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: touch, ...(browser !== 'firefox' && touch ? { isMobile: true } : {}) })
const p = await c.newPage(), errors = []
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
// A gamepad cannot be plugged into a headless browser, so one is described to the page.
if (how === 'pad') await p.addInitScript(() => {
  const pad = window.fakePad = { connected: true, mapping: 'standard', id: 'test', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
  navigator.getGamepads = () => [pad]
})
await p.goto(url + 'play/index.html?detail=low'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 })
await p.evaluate(() => {
  const a = sweetTether; a.manual = true; a.settings.quality = 'low'; a.settings.muted = true; a.settings.still = true; document.head.append(Object.assign(document.createElement('style'), { textContent: '*{transition-duration:0s!important;animation-duration:0s!important}' })); a.applySettings()
  let n = 0
  window.tick = (dt = 1 / 30) => { a.step(dt); if (++n % 150 === 0) a.view.render() }
  window.gone = 0
  // Run until something needs the player.
  window.run = (want, most = 8) => {
    const s = a.s, h = s.hands
    for (let t = 0; t < most; t += 1 / 30) {
      tick()
      if (document.querySelector('dialog[open]')) return 'dialog'
      if (!document.querySelector('#credits').hidden) return 'credits'
      if (a.riding()) return 'ride'
      if (want === 'glint' && h.mode === 1 && h.stretch > .93 && (a.wasm.game_glint(a.game) >= (s.view === 2 ? 2 : 1) || h.glint > 4)) return 'glint'
      if (want === 'grab' && h.mode === 1 && (h.stretch < .6 || t > .15)) return 'grab'
    }
    return 'time'
  }
  window.look = () => { const s = a.s, b = s.book; return { t: b.played, grade: b.grade, phase: b.phase, rope: b.rope, splice: b.splice, haul: b.haul, view: s.view, job: s.job.kind, turn: s.turn_time, mode: s.hands.mode, folded: document.body.classList.contains('folded'), badge: a.ui.badge, acts: [...document.querySelectorAll('#acts [data-act]')].map(x => x.dataset.act), box: !!document.querySelector('dialog[open]'), focus: document.activeElement?.dataset?.buy ?? document.activeElement?.id } }
})
const cdp = touch && browser === 'chromium' ? await c.newCDPSession(p) : null
const point = (x, y) => ({ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 })
const at = { x: W * .62, y: H * .5 }
const button = async (i, on) => p.evaluate(([i, on]) => { fakePad.buttons[i] = { pressed: on, value: +on }; tick(1 / 60) }, [i, on])
const tap = async i => { await button(i, true); await button(i, false) }

const hand = {
  mouse: {
    async pull() { await p.mouse.move(at.x, at.y); await p.mouse.down(); for (let i = 1; i <= 3; i++) { await p.mouse.move(at.x - i * W * .17, at.y + i * 8); await p.evaluate(() => { for (let i = 0; i < 6; i++) tick() }) } },
    async go() { await p.mouse.up() },
    async press(q) { await p.locator(q).first().click({ timeout: 4000 }) },
    async lean(x, y) { await p.mouse.down(); await p.mouse.move(at.x + x * 60, at.y + y * 90, { steps: 2 }); await p.mouse.up() },
  },
  touch: {
    async pull() {
      const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
      await send('touchStart', [point(at.x, at.y)]); for (let i = 1; i <= 3; i++) { await send('touchMove', [point(at.x - i * W * .19, at.y + i * 8)]); await p.evaluate(() => { for (let i = 0; i < 6; i++) tick() }) }
    },
    async go() { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) },
    async press(q) { await p.locator(q).first().tap({ timeout: 4000 }) },
    async lean(x, y) { for (const [type, pts] of [['touchStart', [point(at.x, at.y)]], ['touchMove', [point(at.x + x * 60, at.y + y * 90)]], ['touchEnd', []]]) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }) },
  },
  keys: {
    async pull() { await p.keyboard.down('Space') }, async go() { await p.keyboard.up('Space') },
    async press() {}, async lean(x, y) { const k = y > 0 ? 'ArrowDown' : 'ArrowUp'; await p.keyboard.down(k); await p.evaluate(() => { for (let i = 0; i < 20; i++) tick() }); await p.keyboard.up(k) },
  },
  pad: {
    async pull() { await button(0, true) }, async go() { await button(0, false) },
    async press() {}, async lean(x, y) { await p.evaluate(([x, y]) => { fakePad.axes = [x, y, 0, 0]; for (let i = 0; i < 20; i++) tick(); fakePad.axes = [0, 0, 0, 0] }, [x, y]) },
  },
}[how]
const act = async a => {
  if (how === 'keys') await p.keyboard.press({ boil: 'KeyB', out: 'KeyH', in: 'KeyH', duet: 'KeyH', ride: 'KeyH' }[a] ?? 'KeyH')
  else if (how === 'pad') await tap(8)
  else await hand.press(`#acts [data-act=${a}]`)
  await p.waitForTimeout(420); await p.evaluate(() => { for (let i = 0; i < 6; i++) tick() })
}
const settle = async () => { // Answer a dialog.
  if (how === 'keys') await p.keyboard.press('Enter'); else if (how === 'pad') await tap(0); else await hand.press(await p.evaluate(() => ['[data-go]', '.btn', '.close'].map(x => 'dialog ' + x).find(x => document.querySelector(x))))
  await p.waitForTimeout(420); await p.evaluate(() => { for (let i = 0; i < 6; i++) tick() })
}
const log = (...x) => console.log(how.padEnd(5), ...x)
let bought = 0
const shop = async () => {
  if (how === 'mouse' || how === 'touch') {
    if (!await p.locator('#shelves').isVisible()) return // Put away while a scene plays.
    await hand.press('#shelves')
    for (let n = 0; n < 12; n++) {
      await p.evaluate(() => { sweetTether.ui.clock = 0; tick(1 / 60) })
      const next = await p.evaluate(() => { const v = e => { const r = e.getBoundingClientRect(); return r.width > 0 }, card = [...document.querySelectorAll('#goods .card.can[data-buy]')].find(e => v(e) && e.querySelector('.tag').textContent !== 'Swap in' && (+e.dataset.buy < 92 || sweetTether.wasm.game_offer(sweetTether.game, +e.dataset.buy) === 2)); if (card) return `#goods [data-buy="${card.dataset.buy}"]`; const r = document.querySelector('#ranks .can'); if (r) return `#ranks [data-rank="${r.dataset.rank}"]`; const t = [...document.querySelectorAll('#tabs .can')].find(t => t.getAttribute('aria-selected') !== 'true'); return t ? `#tabs [data-id="${t.dataset.id}"]` : null })
      if (!next) break
      await hand.press(next); if (!next.startsWith('#tabs')) bought++
    }
    await hand.press('#fold')
  } else {
    for (let n = 0; n < 12; n++) {
      if (how === 'keys') await p.keyboard.press('KeyE'); else await tap(n ? 5 : 12)
      await p.evaluate(() => { sweetTether.ui.clock = 0; tick(1 / 60) })
      const can = await p.evaluate(() => { const e = document.activeElement; return !!e?.classList.contains('can') && (e.dataset.rank !== undefined || e.dataset.buy !== undefined && sweetTether.wasm.game_offer(sweetTether.game, +e.dataset.buy) === 2) })
      if (can) { if (how === 'keys') await p.keyboard.press('Enter'); else await tap(0); bought++ } else if (how === 'keys' || n > 6) break
    }
    if (how === 'keys') await p.keyboard.press('Escape'); else await tap(1)
    if (await p.evaluate(() => sweetTether.ui.busy())) { if (how === 'keys') await p.keyboard.press('Escape'); else await tap(1) }
  }
}
const picture = async n => { await p.evaluate(() => sweetTether.view.render()); await p.screenshot({ path: `${shots}${n}.png` }) }
let beat = Date.now(), was = '', next = 12, ended = false; const began = Date.now(), limit = +(process.env.LIMIT ?? 1200) * 1000
while (Date.now() - began < limit) {
  const s = await p.evaluate(() => look()), key = s.phase + '.' + s.grade
  if (key !== was) { was = key; log(`${(s.t / 60).toFixed(1)} min, phase ${s.phase}, grade ${s.grade}, bought ${bought}, ${((Date.now() - began) / 1000).toFixed(0)} s`); await picture(`${s.phase}-${s.grade}`) }
  if (process.env.BEAT && Date.now() - beat > 10000) { beat = Date.now(); log(JSON.stringify(s)); await picture('beat') }
  if (s.box) { await settle(); continue }
  if (s.phase === 5) { ended = true; break }
  if (s.phase === 4) { await hand.lean(.4, 1); await p.evaluate(() => { for (let i = 0; i < 40; i++) tick() }); continue }
  if (s.phase === 1 && s.acts.includes('skip')) { await p.evaluate(() => { for (let i = 0; i < 900 && sweetTether.s.book.phase === 1; i++) tick() }); continue }
  if (s.acts.includes('ride')) { await act('ride'); continue }
  if (s.acts.includes('boil')) { await act('boil'); continue }
  if (s.acts.includes('duet')) { await act('duet'); continue }
  if (s.view === 1 && s.phase !== 1 && !s.job) { await act('in'); continue }
  if (s.t > next) {
    next = s.t + 14
    if (s.acts.includes('out')) { await act('out'); continue }
    if (s.badge && s.phase !== 1) { await shop(); continue }
  }
  const ready = await p.evaluate(() => run('grab', 6)); if (ready !== 'grab') { if (ready === 'time' && s.phase === 3) await p.evaluate(() => { for (let i = 0; i < 60; i++) tick() }); continue }
  await hand.pull(); const got = await p.evaluate(() => run('glint', 7)); await hand.go(); if (got === 'glint') await p.evaluate(() => { for (let i = 0; i < 4; i++) tick() })
}
const end = await p.evaluate(() => { const s = look(), k = sweetTether.s.book; return { ...s, batches: k.batches, glints: k.glints, pace: k.pace, slack: k.slack, credits: !document.querySelector('#credits').hidden, own: Array.from({ length: 101 }, (_, i) => sweetTether.s.book.own[i]).filter(Boolean).length } })
await p.evaluate(() => sweetTether.view.render()); await p.waitForTimeout(1500); await picture('credits')
log(ended ? 'REACHED THE CREDITS' : 'DID NOT FINISH', `${(end.t / 60).toFixed(1)} game minutes, ${bought} bought by hand, ${end.own} owned, credits showing ${end.credits}, ${errors.length} page errors, ${end.batches} batches, ${end.glints} glints, ${end.rope.toFixed(0)} m`, errors.slice(0, 3).join(' | '))
await b.close(); server.close(); process.exit(ended && !errors.length ? 0 : 1)
