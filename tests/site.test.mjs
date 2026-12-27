// The landing page: its live taffy, its surprises, its links and its files.
//   BROWSER=webkit node --test tests/site.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import * as playwright from 'playwright'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../tools/serve.mjs'
const docs = new URL('../docs/', import.meta.url).pathname, { server, url } = await serve(), axe = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8'); test.after(() => server.close())
const home = mkdtempSync(join(tmpdir(), 'tether-')); mkdirSync(join(home, 'Library/Application Support'), { recursive: true }); test.after(() => { try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {} })
const launch = name => playwright[name].launch(name === 'chromium' ? { args: ['--use-angle=metal', '--enable-gpu'] } : name === 'firefox' ? { env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home } } : {})

test('every file the release and the page name is there', () => {
  const r = JSON.parse(readFileSync(docs + 'release.json')), files = [r.play + 'index.html', r.cover, ...r.screenshots, r.trailer, r.trailerHD, r.poster, r.captions, r.transcript, r.voice, r.wasm]
  for (const f of files) assert.ok(existsSync(docs + f), f)
  assert.ok(r.screenshots.length >= 5); for (const f of [r.trailer, r.trailerHD]) assert.ok(statSync(docs + f).size < 50e6, `${f} has to stay under 50 MB`)
  const html = readFileSync(docs + 'index.html', 'utf8'); for (const [, f] of html.matchAll(/(?:src|href|srcset|poster)="(?!https?:|#)([^"]+)"/g)) assert.ok(existsSync(docs + f), f)
})
for (const name of (process.env.BROWSER ?? 'chromium,firefox,webkit').split(',')) test(name, { timeout: 110000 }, async t => {
  const b = await launch(name), errors = []; t.after(() => b.close())
  const open = async (opt = {}) => { const c = await b.newContext({ viewport: { width: 1280, height: 800 }, ...opt }), p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Navigated away/.test(m.text())) errors.push(m.text()) }); await p.goto(url); await p.waitForFunction(() => window.live, null, { timeout: 40000 }); return p }
  await t.test('taffy pulled here goes into the game', async () => {
    const p = await open(); await p.waitForFunction(() => live.state.hands.mode === 1); const r = await p.evaluate(() => { const r = document.querySelector('#pad').getBoundingClientRect(); return [r.x + r.width * .7, r.y + r.height * .4] })
    await p.mouse.move(...r); await p.mouse.down(); await p.mouse.move(r[0] - 300, r[1] + 20, { steps: 6 }); await p.waitForTimeout(600); await p.mouse.up(); await p.waitForTimeout(500)
    assert.ok(await p.evaluate(() => live.state.skein.folds + live.state.hands.throws) > 0, 'a drag has to throw it')
    await p.locator('#pad').focus(); await p.keyboard.down('Space'); await p.waitForTimeout(500); assert.equal(await p.evaluate(() => live.state.hands.mode), 1); await p.keyboard.up('Space')
    await p.evaluate(() => { for (let i = 0; i < 9000 && live.state.book.batches < 2; i++) live.step(1 / 60) })
    // Finish two batches by hand, with the clock hurried.
    for (let i = 0; i < 40 && await p.evaluate(() => live.state.book.batches < 2); i++) { await p.keyboard.down('Space'); await p.evaluate(() => { for (let i = 0; i < 90; i++) live.step(1 / 60) }); await p.keyboard.up('Space'); await p.evaluate(() => { for (let i = 0; i < 40; i++) live.step(1 / 60) }) }
    const made = await p.evaluate(() => live.state.book.rope); assert.ok(made > 0)
    await p.locator('.title [data-play]').click(); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); assert.ok(Math.abs(await p.evaluate(() => sweetTether.s.book.rope) - made) < made * .2 + 1); await p.context().close()
  })
  await t.test('everything along the way answers', async () => {
    const p = await open(), note = () => p.locator('#note').innerText()
    await p.locator('#comet').click({ force: true }); assert.match(await note(), /liked/)
    await p.locator('#junk').click({ force: true }); assert.match(await note(), /Sold/)
    await p.locator('#hello').click(); await p.waitForFunction(() => /there/.test(document.querySelector('#said').textContent), null, { timeout: 15000 })
    await p.keyboard.type('salt'); assert.match(await note(), /salt/)
    await p.locator('.story').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(900); const y = 300; await p.mouse.move(640, y); await p.mouse.down(); await p.mouse.move(820, y, { steps: 5 }); await p.mouse.up(); assert.match(await note(), /Liquorice/)
    await p.locator('summary').click(); assert.ok(await p.getByText('synthetic and belong to nobody').isVisible()); await p.context().close()
  })
  await t.test('it fits, and it is accessible', async () => {
    const p = await open({ reducedMotion: 'reduce' })
    for (const [width, height] of [[360, 640], [390, 844], [844, 390], [820, 1180], [1280, 720], [2560, 1080]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(150); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `sideways at ${width}`); const play = await p.locator('.title [data-play]').boundingBox(); assert.ok(play.y > 0 && play.y + play.height < height && play.height >= 44, `Play in view at ${width}`) }
    if (name === 'chromium') { await p.setViewportSize({ width: 1280, height: 800 }); const bad = await p.evaluate(async src => { (0, eval)(src); return (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] })).violations.map(v => v.id + ': ' + v.nodes.slice(0, 4).map(n => n.target).join(', ')) }, axe); assert.deepEqual(bad, []) }
    await p.context().close()
  })
  await t.test('the trailer plays, with captions', async () => {
    const p = await open(), can = await p.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.64001f, mp4a.40.2"')); if (!can) return t.diagnostic(name + ' as tested has no H.264')
    await p.evaluate(() => { const v = document.querySelector('#film'); v.muted = true; v.textTracks[0].mode = 'showing'; return v.play() }); await p.waitForFunction(() => document.querySelector('#film').currentTime > 1.5, null, { timeout: 20000 })
    const v = await p.evaluate(() => { const v = document.querySelector('#film'); return [v.duration, v.videoWidth, v.textTracks[0].cues.length] }); assert.ok(v[0] > 45 && v[0] < 75); assert.equal(v[1], 1280); assert.equal(v[2], 11); await p.context().close()
  })
  assert.deepEqual(errors, [])
})
