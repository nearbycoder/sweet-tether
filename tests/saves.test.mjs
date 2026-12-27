// Saves come back whole or not at all, and time away is counted fairly.
import test from 'node:test'
import assert from 'node:assert/strict'
import { open, play, K } from './player.mjs'
const fresh = () => { const e = open(); e.box = e.wasm.blood_alloc(K.SAVE_CELLS * 8, 16) >>> 0; e.save = () => { const n = e.wasm.game_save(e.game, e.box, K.SAVE_CELLS); return [...new Float64Array(e.wasm.memory.buffer, e.box, n)] }; e.load = list => { new Float64Array(e.wasm.memory.buffer, e.box, K.SAVE_CELLS).set(list.slice(0, K.SAVE_CELLS)); return e.wasm.game_load(e.game, e.box, list.length) }; return e }
const half = fresh(); play({ engine: half, limit: 40 * 60, skill: .8 })
const saved = half.save()
test('a save from the middle of a game comes back the same', () => {
  const e = fresh(); assert.equal(e.load(saved), 1); assert.deepEqual(e.save(), saved)
  assert.equal(e.s.book.rope, half.s.book.rope); assert.equal(e.s.tune.cap, half.s.tune.cap); assert.equal(e.s.book.grade, half.s.book.grade)
})
test('play carries on after opening a save', () => { const e = fresh(); e.load(saved); const r = play({ engine: e, limit: e.s.book.played + 600, skill: .8 }); assert.ok(r.state.book.rope > half.s.book.rope * 1.01) })
test('a damaged save is refused and changes nothing', () => {
  const e = fresh(); e.wasm.game_step(e.game, .1, 2); const before = e.save(); let seed = 9; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let n = 0; n < 4000; n++) {
    const bad = saved.slice(); const at = rnd() * bad.length | 0, how = n % 6
    bad[at] = how === 0 ? NaN : how === 1 ? Infinity : how === 2 ? -1 : how === 3 ? bad[at] + 1 : how === 4 ? bad[at] * 1.5 + .25 : 1e300
    if (Object.is(bad[at], saved[at])) continue
    assert.equal(e.load(bad), 0, `cell ${at} set to ${bad[at]}`)
  }
  for (const n of [0, 1, 50, 199, saved.length - 1]) assert.equal(e.load(saved.slice(0, n)), 0)
  assert.deepEqual(e.save(), before)
})
test('time away is paid for at half pace and capped', () => {
  const at = s => { const e = fresh(); e.load(saved); return e.wasm.game_away(e.game, s) }
  assert.ok(at(1800) > 0); assert.equal(at(30), 0); assert.equal(at(-5), 0); assert.equal(at(NaN), 0)
  assert.ok(Math.abs(at(3600) / at(1800) - 2) < 1e-9); assert.equal(at(3600), at(1e7))
  const e = fresh(); e.load(saved); const hour = e.wasm.game_hook_rate(e.game) * 3600; assert.ok(at(3600) <= hour * .75)
})
test('time away never carries the rope past the middle by itself', () => { const e = fresh(); e.load(saved); for (let i = 0; i < 5000; i++) e.wasm.game_away(e.game, 1e6); assert.ok(e.s.book.rope < K.MOON_TO_EARTH / 2); assert.equal(e.s.book.phase, 0) })
