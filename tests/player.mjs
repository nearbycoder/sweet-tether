// A simulated player. It uses the shipped module through the same calls the page
// makes: it holds, waits, throws, buys and swaps. It never touches the state.
import { readFileSync } from 'node:fs'
import { RECORDS, K } from '../docs/play/js/layout.js'
export { K }

export function open(file = new URL('../docs/play/game.wasm', import.meta.url)) {
  const { exports: wasm } = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file)), {})
  wasm.__wasm_call_ctors?.()
  const size = wasm.game_size() >>> 0, game = wasm.blood_alloc(size, 16) >>> 0
  wasm.game_new(game)
  const sizes = { f64: 1, u64: 1 }
  const sizeOf = t => sizes[t] ??= RECORDS[t].reduce((n, [, u, c]) => n + sizeOf(u) * (c || 1), 0)
  const bind = (record, base) => {
    const out = {}; let cell = base
    for (const [name, type, count] of RECORDS[record]) {
      const at = cell, step = sizeOf(type)
      const one = (type, at) => type === 'f64' ? () => new Float64Array(wasm.memory.buffer, at * 8, 1)[0]
        : type === 'u64' ? () => { const v = new Uint32Array(wasm.memory.buffer, at * 8, 2); return v[0] + v[1] * 4294967296 }
        : (r => () => r)(bind(type, at))
      if (count) { const list = {}; for (let i = 0; i < count; i++) Object.defineProperty(list, i, { get: one(type, at + i * step), enumerable: true }); list.length = count; out[name] = list }
      else Object.defineProperty(out, name, { get: one(type, at), enumerable: true })
      cell += step * (count || 1)
    }
    return out
  }
  return { wasm, game, size, s: bind('Game', game / 8) }
}

const STEP = 1 / 60
const random = seed => () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 4294967296 }

/// skill: how often a throw meets the glint. wants: how much each shelf appeals.
export function play({ skill = 0.7, wants = {}, seed = 1, limit = 6 * 3600, patience = 0.25, look = 0.8, pauses = 0.05, masters = [92, 95, 98], fit = [], prefer, flavours, watch, engine, naive } = {}) {
  const e = engine ?? open(), { wasm, game, s } = e, chance = random(seed)
  const log = { events: [], buys: 0, stalls: [], bought: [], rules: [[0, 'pull, throw, glint']] }
  const note = (what, extra) => { log.events.push([s.book.played, what, extra]); watch?.(s, what, extra) }
  let grade = s.book.grade, phase = s.book.phase, nextShop = s.book.played + 6, lastBuy = s.book.played, plan = null, idle = 0, mark = 0, throwsSeen = 0
  const slack = () => s.book.slack
  const shelf = i => i < 22 ? 'hands' : i < 44 ? 'kettle' : i < 66 ? 'brass' : i < 82 ? 'rope' : i < 92 ? 'ends' : 'master'
  // On a card of three this player takes the side that suits them.
  const passed = i => { if (!prefer) return false; for (let n = 0; n < 2; n++) { const r = wasm.game_rival(i, n); if (r !== 99 && shelf(r) === prefer && shelf(i) !== prefer) return true } return false }
  const shop = () => {
    // Things that are free: the master cards and the fittings this player likes.
    for (const m of [...masters, ...fit]) if ([2, 4].includes(wasm.game_offer(game, m)) && (m >= 92 || wasm.game_offer(game, m) === 4)) if (wasm.game_buy(game, m)) note('master', m)
    // Someone who never reads the numbers buys whatever they can, in shelf order.
    if (naive) {
      for (let go = true; go;) {
        go = false
        for (let i = 0; i < 92 && !go; i++) if (wasm.game_offer(game, i) === 2 && wasm.game_cost(game, i) <= slack() && wasm.game_buy(game, i)) { bought(i); go = true }
        for (let r = 0; r < 3 && !go; r++) { const c = wasm.game_rank_cost(game, r); if (c > 0 && c <= slack() && (r < 2 || s.book.own[44] === 1) && wasm.game_rank_buy(game, r)) { bought('r' + r); go = true } }
      }
      return
    }
    for (let guard = 0; guard < 12; guard++) {
      let best = null, value = 0
      for (let i = 0; i < 92; i++) {
        if (wasm.game_offer(game, i) !== 2 || passed(i)) continue
        const cost = wasm.game_cost(game, i), gain = Math.max(1.012, wasm.game_preview(game, i))
        const v = (gain - 1) * (wants[shelf(i)] ?? 1) / cost ** 0.8
        if (v > value) { value = v; best = { i, cost } }
      }
      for (let r = 0; r < 3; r++) {
        if (r === 2 && !(s.book.own[44] === 1)) continue
        const cost = wasm.game_rank_cost(game, r) || Infinity, gain = wasm.game_rank_preview(game, r)
        const v = (gain - 1) * (wants.ranks ?? 1) / cost ** 0.8
        if (v > value) { value = v; best = { r, cost } }
      }
      // Buy the best value; settle for something cheap when it is far off.
      if (!best || best.cost > slack()) {
        if (best && s.book.pace > 0 && (best.cost - slack()) / (wasm.game_forecast(game) / 60) > 90) {
          let done = false
          for (let i = 0; i < 92; i++) if (wasm.game_offer(game, i) === 2 && !passed(i) && wasm.game_cost(game, i) < slack() * .6) { done = wasm.game_buy(game, i); if (done) { bought(i); break } }
          if (done) continue
        }
        break
      }
      if (best.i !== undefined ? wasm.game_buy(game, best.i) : wasm.game_rank_buy(game, best.r)) bought(best.i ?? 'r' + best.r)
      else break
    }
  }
  const bought = i => {
    log.buys++; log.bought.push([s.book.played, i])
    const gap = s.book.played - lastBuy
    if (gap > 150) log.stalls.push([Math.round(lastBuy), Math.round(gap), i])
    lastBuy = s.book.played
    note('buy', i)
    recipe()
  }
  const recipe = () => {
    if (naive) return
    // Stripes that react, and early enough to do it well.
    const pairs = [[2, 3], [2, 1], [1, 4], [5, 6], [3, 4], [5, 7], [6, 0]]
    const open = f => f === 0 || s.book.own[[0, 24, 25, 26, 28, 31, 35, 39][f]] === 1
    const slots = s.tune.slots; if (!slots) return
    if (flavours) { flavours(e, open, slots); return }
    const list = []
    for (const p of pairs) if (p.every(open)) for (const f of p) if (!list.includes(f)) list.push(f)
    for (const f of [2, 1, 3, 4, 5, 6, 7, 0]) if (open(f) && !list.includes(f)) list.push(f)
    if (s.book.grade >= 1) wasm.game_recipe(game, 0, list[0], 0)
    for (let k = 1; k <= slots; k++) wasm.game_recipe(game, k, list[k] ?? 99, k)
  }
  // Every new thing to do or to think about, the first time it happens.
  const rules = new Set(), rule = (name, when) => { if (when && !rules.has(name)) { rules.add(name); log.rules.push([s.book.played, name]) } }
  const learn = () => {
    const b = s.book, own = i => b.own[i] === 1
    rule('hooks', own(44)); rule('springy, stripes', b.grade >= 1); rule('parcels', s.job.kind === 1); rule('reactions, masters', b.grade >= 2); rule('double loops', b.grade >= 3); rule('frays', s.job.kind === 2)
    rule('shadow', b.rope > K.SHADOW_AT); rule('split cracks', b.grade >= 4); rule('junk', s.job.kind === 3); rule('comet', b.comet >= 1); rule('overfold', b.grade >= 5); rule('tide', wasm.game_tide(game)); rule('turn', b.phase >= 1); rule('duet', s.view === 2); rule('haul', b.phase === 3); rule('ride', b.phase === 4)
  }
  while (s.book.played < limit) {
    learn()
    if (s.book.played - lastBuy > 2400) { note("stuck"); break }
    if (s.book.phase !== phase) { phase = s.book.phase; note('phase', phase) }
    if (s.book.grade !== grade) { grade = s.book.grade; note('grade', grade); recipe() }
    if (phase === 5) break
    if (phase === 4) { wasm.game_lean(game, 0, .3); wasm.game_step(game, .1, 0); continue }
    if (phase === 3 && s.book.haul >= 7 && s.turn_time > 9) { wasm.game_ride(game); continue }
    if (phase === 1 && s.job.progress >= s.job.need && s.turn_time > 25) wasm.game_skip(game)
    const now = s.book.played
    if (now > nextShop && s.hands.mode === 1 && s.view !== 1) {
      nextShop = now + 5
      if (wasm.game_boil_ready(game) && wasm.game_boil(game)) { note('boil'); continue }
      const before = log.buys
      shop()
      if (log.buys > before) idle = look * (log.buys - before)
      if (phase === 2 && s.book.grade === 6 && s.view === 0) wasm.game_go(game, 2)
      if (s.view !== 2 && s.job.kind && s.job.wait > 4 && chance() < .6) wasm.game_go(game, 1)
    }
    if (s.view === 1 && phase !== 1 && s.job.kind === 0) wasm.game_go(game, phase === 2 ? 2 : 0)
    if (idle > 0) { idle -= STEP; wasm.game_step(game, STEP, 0); continue }
    // Decide, at full stretch, whether this throw will be a good one.
    let held = 2
    if (s.hands.mode === 1 && s.hands.stretch > .93) {
      plan ??= { good: chance() < skill, off: .22 + chance() * .3, rest: chance() < pauses ? chance() * 1.5 : 0 }
      const glint = wasm.game_glint(game), waits = (s.view === 2 && phase >= 2) || s.book.own[95] === 1
      if (plan.good ? (glint === (s.view === 2 ? 2 : 1) && (!waits || s.hands.glint > 1)) || s.hands.glint > 3.2 : s.hands.glint > .56 + plan.off + plan.rest) { held = 4; plan = null }
    } else if (s.hands.mode === 1 && s.skein.heat < s.tune.cold && s.hands.stretch < .35 && chance() < skill) held = 0
    wasm.game_step(game, STEP, held)
  }
  log.time = s.book.played; log.state = s; log.engine = e
  return log
}
