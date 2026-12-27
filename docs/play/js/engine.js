// Load the Blood simulation and expose its state as plain, read-only fields.
import { RECORDS, K } from './layout.js'
export { K }

const cells = { f64: 1, u64: 1 }
const sizeOf = type => cells[type] ??= RECORDS[type].reduce((n, [, t, c]) => n + sizeOf(t) * (c || 1), 0)

export async function loadEngine(url = new URL('../game.wasm', import.meta.url)) {
  const bytes = await (await fetch(url)).arrayBuffer()
  const { instance } = await WebAssembly.instantiate(bytes, {})
  const wasm = instance.exports
  wasm.__wasm_call_ctors?.()
  const claim = n => {
    const at = wasm.blood_alloc(n, 16) >>> 0
    if (!at) throw new Error('The simulation ran out of memory')
    return at
  }
  const views = {}
  const refresh = () => {
    if (views.buffer === wasm.memory.buffer) return views
    const buffer = views.buffer = wasm.memory.buffer
    views.f64 = new Float64Array(buffer); views.f32 = new Float32Array(buffer)
    views.u32 = new Uint32Array(buffer); views.u8 = new Uint8Array(buffer)
    return views
  }
  // Whole numbers are u64 in Blood. All of ours fit a double exactly.
  const whole = cell => { const v = refresh().u32; return v[cell * 2] + v[cell * 2 + 1] * 4294967296 }
  const bind = (record, base) => {
    const out = {}
    let cell = base
    for (const [name, type, count] of RECORDS[record]) {
      const at = cell, step = sizeOf(type)
      let get
      if (!count) {
        if (type === 'f64') get = () => refresh().f64[at]
        else if (type === 'u64') get = () => whole(at)
        else { const inner = bind(type, at); get = () => inner }
      } else if (type === 'f64') {
        let view
        get = () => view?.buffer === wasm.memory.buffer ? view : view = new Float64Array(wasm.memory.buffer, at * 8, count)
      } else if (type === 'u64') {
        const list = {}
        for (let i = 0; i < count; i++) Object.defineProperty(list, i, { get: () => whole(at + i), enumerable: true })
        list.length = count
        get = () => list
      } else {
        const list = Array.from({ length: count }, (_, i) => bind(type, at + i * step))
        get = () => list
      }
      Object.defineProperty(out, name, { get, enumerable: true })
      cell += step * (count || 1)
    }
    return out
  }
  const size = wasm.game_size() >>> 0
  const game = claim(size)
  wasm.game_new(game)
  return { wasm, game, size, claim, refresh, state: bind('Game', game / 8) }
}
