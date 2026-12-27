// Every upgrade can be bought on the real rules, and changes what happens next.
import test from 'node:test'
import assert from 'node:assert/strict'
import { open, K } from './player.mjs'
import { ITEMS } from '../docs/play/js/shelves.js'

const OWN = 30, CELLS = K.SAVE_CELLS
const e = open(), { wasm, game, s } = e, box = wasm.blood_alloc(CELLS * 8, 16) >>> 0
const cells = () => new Float64Array(wasm.memory.buffer, box, CELLS)
const mask = 0xffffffffffffffffn, dv = new DataView(new ArrayBuffer(8))
// The same checksum the simulation keeps, so a test can write down a situation.
function seal(list) {
  let a = 17n, b = 29n
  for (const v of list) { dv.setFloat64(0, v); const bits = dv.getBigUint64(0); a = (a + bits % 1000003n + (bits / 1000003n) % 998244353n) % 4294967291n; b = (b * 31n + a) % 4294967291n }
  return Number((b * 65536n + a % 65536n) & mask)
}
const read = () => { const n = wasm.game_save(game, box, CELLS); return [...cells().subarray(0, n)] }
const load = list => { const body = list.slice(0, -1); cells().set([...body, seal(body)]); return wasm.game_load(game, box, list.length) }

const rivals = i => [0, 1].map(n => wasm.game_rival(i, n)).filter(r => r !== 99)
const gradeAt = i => wasm.game_grade(i)
// A rich player at a given boil with everything that boil allows, except one thing.
function rich(i, fitted, view = 0, extra = {}) {
  wasm.game_new(game); const c = read(), at = { phase: 2, grade: 3, base: 18, rope: 21, slack: 22, pace: 26, splice: 27, stride: 29 }
  const own = Array(101).fill(0), g = extra.grade ?? Math.max(gradeAt(i), 5), taken = new Set([i, ...rivals(i)])
  for (let k = 0; k < 101; k++) if (gradeAt(k) <= g && !taken.has(k) && !extra.without?.includes(k)) { const r = rivals(k); own[k] = r.some(x => own[x] === 1) || r.includes(i) ? 2 : 1 }
  for (const r of rivals(i)) own[r] = fitted ? 2 : 0
  own[i] = fitted ? 1 : 0
  // A card is owned whole or not at all.
  for (let k = 0; k < 92; k++) if (own[k] === 1) for (const r of rivals(k)) own[r] = 2
  for (let k = 0; k < 101; k++) if (own[k] === 2 && !rivals(k).length && k < 92) own[k] = 1
  c[at.grade] = g; c[at.rope] = extra.rope ?? 1.2e8; c[at.slack] = extra.slack ?? 1e17; c[at.pace] = extra.pace ?? 4000; c[at.stride] = 4000
  if (extra.phase) { c[at.phase] = extra.phase; c[at.rope] = K.MOON_TO_EARTH / 2; c[at.grade] = 6; c[at.splice] = 2; c[at.stride] = extra.stride ?? 4000 }
  own.forEach((v, k) => c[OWN + k] = v)
  const stripes = extra.stripes ?? [2, 3, 7, 5]; stripes.forEach((f, k) => { c[OWN + 104 + k] = f; c[OWN + 108 + k] = k + 1 })
  assert.equal(load(c), 1, `${ITEMS[i].name}: the test situation has to be a legal save`)
  if (view) wasm.game_go(game, view)
}
// Play for a while in a fixed way and write down everything that matters.
function outcome(seconds, sloppy = false) {
  const note = []
  for (let t = 0, n = 0; t < seconds; t += 1 / 30, n++) {
    const h = s.hands; let held = 2
    if (h.mode === 1 && h.stretch > .93) { const want = s.view === 2 ? 2 : 1; if (sloppy && h.throws % 3 === 1 ? h.glint > .95 : wasm.game_glint(game) >= want || h.glint > 3) held = 4 }
    wasm.game_step(game, 1 / 30, held)
    if (n % 30 === 0) note.push(s.book.earned.toPrecision(9), s.skein.folds, s.job.wait.toFixed(2), s.hands.streak, s.book.splice.toPrecision(8), s.book.comet_fed, s.boost.toFixed(1))
  }
  return note.join(' ')
}

test('there are at least eighty named upgrades, each described in its own words', () => {
  assert.ok(ITEMS.length >= 80); assert.equal(new Set(ITEMS.map(i => i.name)).size, ITEMS.length)
  for (const i of ITEMS) assert.ok(i.about.length > 10 && i.about.length < 120, i.name)
})
test('every upgrade can be bought', () => {
  for (let i = 0; i < 101; i++) {
    const ends = i >= 82 && i < 92; rich(i, false, 0, ends ? { phase: 2 } : {})
    assert.equal(wasm.game_offer(game, i), 2, ITEMS[i].name + ' is on offer'); const cost = wasm.game_cost(game, i), had = s.book.slack
    assert.ok(cost >= 0 && cost <= had); assert.equal(wasm.game_buy(game, i), 1, ITEMS[i].name)
    assert.equal(s.book.own[i], 1); assert.ok(Math.abs(had - s.book.slack - cost) <= had * 1e-9)
    // Its rivals come with it, and swapping is free.
    for (const r of rivals(i)) { const left = s.book.slack; assert.equal(s.book.own[r], i >= 92 ? s.book.own[r] : 2, ITEMS[r].name); if (wasm.game_offer(game, r) === 4) { assert.equal(wasm.game_buy(game, r), 1); assert.equal(s.book.own[r], 1); assert.equal(s.book.own[i], 2); assert.equal(s.book.slack, left); wasm.game_buy(game, i) } }
  }
})
test('nothing can be bought without the taffy for it', () => {
  for (let i = 0; i < 82; i++) { rich(i, false, 0, { slack: 0 }); if (wasm.game_cost(game, i) > 0) { assert.equal(wasm.game_buy(game, i), 0); assert.equal(s.book.own[i], 0) } }
})
// These only matter in one situation each, so each gets that situation.
const SPECIAL = [52, 68, 69, 71, 74, 80, 81, 86, 90]
const until = (when, most = 400, held = 0) => { for (let t = 0; t < most; t += 1 / 20) { if (when()) return true; wasm.game_step(game, 1 / 20, typeof held === 'function' ? held() : held) } return false }
const both = (i, view, extra, look) => [false, true].map(on => { rich(i, on, view, extra); return look() })
const heave = () => { const h = s.hands; return h.mode === 1 && h.stretch > .93 && (wasm.game_glint(game) > 0 || h.glint > 3) ? 4 : 2 }
const jobOf = kind => { const seen = []; const ok = until(() => { if (s.job.kind && s.job.kind !== kind) { seen.push(s.job.kind); wasm.game_go(game, 1); until(() => !s.job.kind, 60, heave); wasm.game_go(game, 0) } return s.job.kind === kind }, 1500); if (!ok) console.log('never saw', kind, 'only', seen.join(), 'grade', s.book.grade, 'rope', s.book.rope, 'done', s.book.parcels, s.book.mended, 'wait', s.job.wait, 'phase', s.book.phase); return ok }
test('upgrades for one situation each do what they say', () => {
  const near = (a, b) => assert.ok(Math.abs(a / b - 1) < .02, `${a} is not ${b}`), calm = { rope: 2e7, pace: .01 }, quiet = { ...calm, without: [71, 74, 81, 76] }
  let [a, b] = both(52, 0, { rope: 7e7 }, () => wasm.game_away(game, 9 * 3600)); near(b / a, 8)
  ;[a, b] = both(68, 0, quiet, () => { assert.ok(jobOf(1)); return wasm.game_job_pay(game) / s.book.pace }); near(b / a, 2)
  ;[a, b] = both(69, 0, quiet, () => { assert.ok(jobOf(3)); wasm.game_go(game, 1); const n = s.signal_count; until(() => s.job.progress > 0 || !s.job.kind, 30, heave); return s.job.kind ? s.job.progress : 4 }); assert.deepEqual([a, b], [2, 4])
  for (const [i, kind] of [[71, 2], [74, 3]]) { [a, b] = both(i, 0, { ...calm, without: [71, 74, 81].filter(x => x !== i) }, () => { assert.ok(jobOf(kind)); return until(() => !s.job.kind, 30) }); assert.deepEqual([a, b], [false, true], ITEMS[i].name) }
  ;[a, b] = both(80, 0, quiet, () => { assert.ok(jobOf(1)); wasm.game_go(game, 1); until(() => !s.job.kind, 60, heave); return s.book.postcards }); assert.equal(a, 0); assert.ok(b >= 1)
  ;[a, b] = both(81, 0, { ...calm, without: [71, 74] }, () => { assert.ok(jobOf(3)); const pay = wasm.game_job_pay(game) / s.book.pace; wasm.game_go(game, 1); until(() => !s.job.kind, 60, heave); return [pay, s.job.wait] }); near(b[0] / a[0], 2); near(b[1] / a[1], 2)
  ;[a, b] = both(86, 2, { phase: 2, without: [98] }, () => { const was = s.book.splice; until(() => false, 30); return s.book.splice / was }); assert.ok(a < 1.0001 && b > 1.0001, `the splice grew ${a} without and ${b} with`)
  const patient = () => { const h = s.hands; return h.mode === 1 && h.stretch > .93 && (h.glint > .56 + 2.6 * s.tune.glint_every && wasm.game_glint(game) === 2 || h.glint > 9) ? 4 : 2 }
  ;[a, b] = both(90, 2, { phase: 2, stride: 1e15 }, () => { until(() => s.book.batches > 6, 90, patient); return s.book.splice }); assert.ok(b > a, `splice ${a} without and ${b} with`)
})
test('every upgrade changes what happens', t => {
  const idle = []
  const looks = [{}, { stripes: [4, 5, 6, 99] }, { stripes: [2, 1, 3, 4] }, { stripes: [99, 99, 99, 99] }, { rope: 2e6, grade: 4 }]
  for (let i = 0; i < 101; i++) {
    if (SPECIAL.includes(i)) continue
    let changed = false, ends = i >= 82 && i < 92
    const ways = ends ? [[2, {}], [0, {}]] : [[0, {}], [1, {}]]
    for (const extra of looks) for (const [view] of ways) for (const sloppy of [false, true]) {
      if (changed) break
      if (extra.grade && gradeAt(i) > extra.grade) continue
      const x = { ...extra, ...(ends ? { phase: 2, grade: undefined } : {}) }; if (ends) delete x.grade
      // On its own first: a full shop can hide a small thing behind a large one.
      const alone = { ...x, without: Array.from({ length: 92 }, (_, k) => k).filter(k => k !== 44 && k !== i && !(k >= 24 && k < 40 && [24, 25, 26, 28, 31, 35, 39].includes(k)) && ![49, 53, 66, 67].includes(k)) }
      for (const y of [x, alone]) { rich(i, false, view, y); const a = outcome(70, sloppy); rich(i, true, view, y); if (outcome(70, sloppy) !== a) { changed = true; break } }
    }
    if (!changed) idle.push(`${i} ${ITEMS[i].name}: ${ITEMS[i].about}`)
  }
  t.diagnostic('no visible difference yet: ' + (idle.join(' | ') || 'none')); assert.deepEqual(idle, [])
})
