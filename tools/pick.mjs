// Copy one named part out of a .glb into a file of its own.
//   node tools/pick.mjs docs/play/models/room.glb hook docs/media/hook.glb
import { readFileSync, writeFileSync } from 'node:fs'
const [, , from, name, to] = process.argv, b = readFileSync(from), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n)
const node = j.nodes.find(x => x.name === name), mesh = structuredClone(j.meshes[node.mesh]), size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, wide = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const out = [], views = [], accessors = [], materials = []; let at = 0
const take = i => { const a = structuredClone(j.accessors[i]), v = j.bufferViews[a.bufferView], len = a.count * size[a.componentType] * wide[a.type]; if (v.byteStride && v.byteStride !== len / a.count) throw new Error('interleaved'); const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), pad = (4 - len % 4) % 4; out.push(bin.subarray(start, start + len), Buffer.alloc(pad)); views.push({ buffer: 0, byteOffset: at, byteLength: len, ...(v.target ? { target: v.target } : {}) }); at += len + pad; a.bufferView = views.length - 1; delete a.byteOffset; accessors.push(a); return accessors.length - 1 }
for (const p of mesh.primitives) { for (const k in p.attributes) p.attributes[k] = take(p.attributes[k]); p.indices = take(p.indices); materials.push(j.materials[p.material]); p.material = materials.length - 1 }
let json = Buffer.from(JSON.stringify({ asset: j.asset, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ ...node, mesh: 0 }], meshes: [mesh], materials, accessors, bufferViews: views, buffers: [{ byteLength: at }] })); json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)])
const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4)
writeFileSync(to, Buffer.concat([head, json, mid, ...out])); console.log(to, 28 + json.length + at)
