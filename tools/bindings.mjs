// Read the flat records in src/*.blood and write the matching JavaScript reader.
// The browser never guesses an offset: the sizes are checked against the module.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const text = readdirSync('src').filter(f => f.endsWith('.blood')).sort()
  .map(f => readFileSync('src/' + f, 'utf8')).join('\n')
const records = {}
for (const [, name, body] of text.matchAll(/@repr\(C\)[^\n]*\n(?:\/\/[^\n]*\n)*pub struct (\w+) \{([^]*?)\n\}/g)) {
  records[name] = []
  for (let line of body.split('\n')) {
    line = line.replace(/\/\/.*/, '').trim()
    if (!line) continue
    const m = line.match(/^(\w+): (?:\[(\w+); (\d+)\]|(\w+)) = /)
    assert(m, `${name}: cannot read field "${line}"`)
    records[name].push([m[1], m[2] ?? m[4], m[3] ? Number(m[3]) : 0])
  }
}
const size = {}
const measure = name => {
  if (name === 'f64' || name === 'u64') return 1
  assert(records[name], 'Unknown type ' + name)
  return size[name] ??= records[name].reduce((sum, [, type, n]) => sum + measure(type) * (n || 1), 0)
}
for (const name in records) measure(name)

const module = await WebAssembly.compile(readFileSync(process.argv[2]))
assert.deepEqual(WebAssembly.Module.imports(module), [], 'The simulation must not import anything')
const { exports: wasm } = await WebAssembly.instantiate(module)
wasm.__wasm_call_ctors?.()
assert.equal(wasm.game_size(), size.Game * 8, 'Record layout differs from the compiled module')

const constants = {}
for (const [, name, value] of text.matchAll(/^pub const (\w+): (?:u64|f64) = (-?[\d._]+)$/gm)) {
  constants[name] = Number(value.replaceAll('_', ''))
}
writeFileSync('docs/play/js/layout.js',
  '// Generated from src/*.blood by tools/bindings.mjs.\n' +
  `export const RECORDS = ${JSON.stringify(records)}\n` +
  `export const K = ${JSON.stringify(constants)}\n`)
// The shelves: each constant with `/// Name | what it does` above it is a thing to buy.
const items = [], shelves = []
for (const line of readFileSync('src/catalogue.blood', 'utf8').split('\n')) {
  const shelf = line.match(/^\/\/ Shelf (\w+) \| (.+?) \| (.+)$/), words = line.match(/^\/\/\/ (.+?) \| (.+)$/), id = line.match(/^pub const (\w+): u64 = (\d+)$/)
  if (shelf) shelves.push({ id: shelf[1], name: shelf[2], about: shelf[3], from: items.length })
  if (words) items.push({ name: words[1], about: words[2], shelf: shelves.at(-1).id })
  if (id && items.length && !items.at(-1).key) { assert.equal(Number(id[2]), items.length - 1, 'Shelf order: ' + id[1]); items.at(-1).key = id[1] }
}
assert.equal(items.length, constants.ITEMS)
writeFileSync('docs/play/js/shelves.js', '// Generated from src/catalogue.blood by tools/bindings.mjs.\n' +
  `export const SHELVES = ${JSON.stringify(shelves)}\nexport const ITEMS = ${JSON.stringify(items, null, 1)}\n`)
console.log(`Bound ${size.Game * 8} bytes of state, ${Object.keys(constants).length} constants, no imports.`)
