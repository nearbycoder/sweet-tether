// The page itself, in three browsers and at many sizes, with real input.
//   node --test tests/browser.test.mjs            all browsers
//   BROWSER=webkit node --test tests/browser.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import * as playwright from 'playwright'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../tools/serve.mjs'
const { server, url } = await serve(), axe = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8')
test.after(() => server.close())
const SIZES = [[390, 844], [360, 640], [844, 390], [667, 375], [768, 1024], [1024, 768], [1280, 720], [1920, 1080], [2560, 1080]]
// Firefox insists on a home folder it can write a profile into.
const home = mkdtempSync(join(tmpdir(), 'tether-')); mkdirSync(join(home, 'Library/Application Support'), { recursive: true }); test.after(() => { try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {} })
const launch = name => playwright[name].launch(name === 'chromium' ? { args: ['--use-angle=metal', '--enable-gpu'] } : name === 'firefox' ? { env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home } } : {})
async function page(b, opt = {}, path = 'play/index.html?detail=low') {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, ...opt }), p = await c.newPage(); p.errors = []
  p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Navigated away/.test(m.text())) p.errors.push(m.text()) })
  await p.goto(url + path); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); return p
}
const drag = async (p, x, y, by) => { await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(x - by * i / 8, y + i * 3); await p.waitForTimeout(25) } await p.waitForTimeout(700); await p.mouse.up(); await p.waitForTimeout(550) }
// Skip ahead on the real rules, so that there is something on the shelves.
const ahead = (p, seconds) => p.evaluate(seconds => { const a = sweetTether, s = a.s; for (let t = 0; t < seconds; t += 1 / 30) { const h = s.hands; a.wasm.game_step(a.game, 1 / 30, h.mode === 1 && h.stretch > .93 && a.wasm.game_glint(a.game) ? 4 : 2) } }, seconds)
const check = p => p.evaluate(async src => { if (!window.axe) (0, eval)(src); const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'], rules: { 'color-contrast': { enabled: false } } }); return r.violations.map(v => v.id + ': ' + v.nodes.slice(0, 3).map(n => n.target).join(', ')) }, axe)

for (const name of (process.env.BROWSER ?? 'chromium,firefox,webkit').split(',')) test(name, { timeout: 110000 }, async t => {
  const b = await launch(name); t.after(() => b.close())
  await t.test('a first pull folds the taffy, and the save survives a reload', async () => {
    const p = await page(b); assert.equal(await p.evaluate(() => sweetTether.s.book.version), 1)
    for (let i = 0; i < 3; i++) await drag(p, 780, 380, 420)
    assert.ok(await p.evaluate(() => sweetTether.s.hands.throws + sweetTether.s.book.batches * 3) >= 2, 'the drag has to throw the taffy over the hook')
    await ahead(p, 60); await p.waitForTimeout(300); await p.locator('#shelves').click(); await p.locator('#goods .card.can').first().click()
    assert.ok(await p.evaluate(() => Array.from({ length: 101 }, (_, i) => sweetTether.s.book.own[i]).includes(1)))
    const rope = await p.evaluate(() => { sweetTether.save(); return sweetTether.s.book.rope }); await p.reload(); await p.waitForFunction(() => window.ready, null, { timeout: 60000 })
    assert.ok(await p.evaluate(() => sweetTether.s.book.rope) >= rope); assert.deepEqual(p.errors, []); await p.context().close()
  })
  await t.test('a damaged save says so and starts fresh; a copied save opens', async () => {
    const p = await page(b); await ahead(p, 80); const code = await p.evaluate(() => sweetTether.exportSave()), rope = await p.evaluate(() => sweetTether.s.book.rope)
    await p.evaluate(() => { sweetTether.save(); sweetTether.wiped = true; const k = JSON.parse(localStorage['sweet-tether']); k.cells[21] *= 2; localStorage['sweet-tether'] = JSON.stringify(k) }); await p.reload(); await p.waitForFunction(() => window.ready, null, { timeout: 60000 })
    assert.match(await p.locator('dialog').innerText(), /would not open/); await p.locator('dialog [data-go]').click()
    await p.locator('#menu').click(); await p.locator('#savetext').fill(code.slice(0, -9)); await p.locator('[data-m=load]').click(); assert.match(await p.locator('#savesays').innerText(), /damaged/)
    await p.locator('#savetext').fill(code); await p.locator('[data-m=load]').click(); assert.match(await p.locator('#savesays').innerText(), /Opened/); assert.ok(await p.evaluate(() => sweetTether.s.book.rope) >= rope); await p.context().close()
  })
  await t.test('Escape opens the menu from play, and closes it again', async () => {
    const p = await page(b), open = () => p.evaluate(() => !!document.querySelector('dialog[open] #savetext'))
    for (const from of ['a fresh page', 'the kettle room, clicked']) {
      if (from !== 'a fresh page') await p.mouse.click(700, 300)
      assert.equal(await open(), false, from); await p.keyboard.press('Escape'); await p.waitForTimeout(300); assert.equal(await open(), true, `${from}: the menu has to stay open`)
      await p.keyboard.press('Escape'); await p.waitForTimeout(300); assert.equal(await open(), false, `${from}: and close`)
    }
    assert.deepEqual(p.errors, []); await p.context().close()
  })
  await t.test('nothing runs off the page or gets too small, at nine sizes', async () => {
    const p = await page(b); await ahead(p, 500)
    for (const [width, height] of SIZES) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(250)
      for (const open of [false, true]) {
        await p.evaluate(open => { sweetTether.ui.foldShop(!open); sweetTether.ui.clock = 0 }, open); await p.waitForTimeout(260)
        const bad = await p.evaluate(() => {
          const out = [], seen = e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return r.width > 0 && s.visibility !== 'hidden' && +s.opacity > .05 && !e.closest('#floats, #batch, [hidden]') }
          if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page scrolls sideways')
          for (const e of document.querySelectorAll('button, select, input, summary')) if (seen(e)) { const r = e.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) out.push(`small target ${e.id || e.dataset.id || e.textContent.slice(0, 20)} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`); if (!e.closest('#goods') && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)) out.push(`off the page: ${e.id || e.textContent.slice(0, 20)}`) }
          for (const e of document.querySelectorAll('#game *')) if (seen(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`small text ${e.textContent.slice(0, 20)}`)
          return [...new Set(out)]
        })
        assert.deepEqual(bad, [], `${width}x${height} shelves ${open ? 'open' : 'away'}`)
      }
    }
    assert.deepEqual(p.errors, []); await p.context().close()
  })
  if (name === 'chromium') await t.test('axe finds nothing in the shop, the menu or a dialog', async () => {
    const p = await page(b); await ahead(p, 700); assert.deepEqual(await check(p), []); await p.evaluate(() => { sweetTether.ui.foldShop(false); sweetTether.ui.clock = 0 }); await p.waitForTimeout(300)
    for (const id of ['hands', 'kettle', 'brass']) { await p.evaluate(id => sweetTether.ui.open(id), id); assert.deepEqual(await check(p), [], id) }
    await p.locator('#menu').click(); assert.deepEqual(await check(p), []); await p.context().close()
  })
})
