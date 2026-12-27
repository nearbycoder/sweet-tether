// Six people play the whole game on the shipped rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { styles } from './styles.mjs'
const run = promisify(execFile), names = Object.keys(styles), done = {}
await test('campaigns', { concurrency: 3 }, async t => {
  await Promise.all(names.map(name => t.test(`${name} reaches the credits`, async t => {
    const r = done[name] = JSON.parse((await run(process.execPath, [new URL('campaign.mjs', import.meta.url).pathname, name])).stdout)
    t.diagnostic(`${r.minutes.toFixed(0)} min, first boil ${r.boil.toFixed(1)}, longest wait for something new ${r.gap[0].toFixed(1)} min after ${r.gap[1]}, ${r.buys} bought`)
    assert.equal(r.phase, 5)
    assert.ok(r.minutes > 80 && r.minutes < 240, 'between eighty minutes and four hours, with no time spent reading')
    assert.ok(r.firstBuy < 40, 'first purchase inside forty seconds')
    assert.ok(r.hooks < 6, 'first automation in the first minutes')
    assert.ok(r.boil > 9 && r.boil < 21, 'first boil in ten to twenty minutes')
    assert.ok(r.gap[0] < 21, 'something new at least every twenty minutes or so')
  })))
})
test('every style ends with a different shop', t => {
  const table = []
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = new Set(done[names[i]].cards), b = new Set(done[names[j]].cards), both = [...a].filter(x => b.has(x)).length, share = both / new Set([...a, ...b]).size
    table.push([names[i], names[j], share]); t.diagnostic(`${names[i]} and ${names[j]} share ${(share * 100).toFixed(0)}% of their choices`)
  }
  const main = ['gloss', 'stripe', 'machine']
  for (const [a, b, share] of table) assert.ok(share < (main.includes(a) && main.includes(b) ? .34 : .72), `${a} and ${b} overlap ${share.toFixed(2)}`)
  for (const n of names) assert.ok(done[n].fitted.length <= 70, 'a third of the shelves always has to be left out')
})
