// Soft tubes that follow points: braids, ropes, and anything else spun from
// taffy that the simulation does not need to know about.
import * as T from '../vendor/three.js'

export class Strands {
  constructor(count, rings, sides, material) {
    Object.assign(this, { count, rings, sides })
    const n = count * rings * sides, index = []
    for (let s = 0; s < count; s++) for (let r = 0; r < rings - 1; r++) for (let k = 0; k < sides; k++) {
      const o = s * rings * sides, a = o + r * sides + k, b = o + r * sides + (k + 1) % sides
      index.push(a, a + sides, b, b, a + sides, b + sides)
    }
    const g = this.geometry = new T.BufferGeometry(), attr = (name, size) => { const a = new T.BufferAttribute(new Float32Array(n * size), size); a.setUsage(T.DynamicDrawUsage); g.setAttribute(name, a); return a }
    this.p = attr('position', 3); this.n = attr('normal', 3); this.k = attr('aSkin', 3); this.t = attr('aRun', 3)
    g.setIndex(index)
    this.mesh = new T.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true
    this.path = new Float32Array(rings * 3)
    this.ring = Array.from({ length: sides + 1 }, (_, k) => [Math.cos(k / sides * Math.PI * 2), Math.sin(k / sides * Math.PI * 2)])
  }
  // point(u, out) gives the middle of the strand, radius(u) its half-thickness.
  // v0 and v1 are where across the slice its colours come from.
  set(s, point, radius, v0 = 0, v1 = 1, flat = 1) {
    const { rings, sides, path: q } = this, o = [0, 0, 0]
    for (let r = 0; r < rings; r++) { point(r / (rings - 1), o); q[r * 3] = o[0]; q[r * 3 + 1] = o[1]; q[r * 3 + 2] = o[2] }
    let at = s * rings * sides, along = 0
    const P = this.p.array, N = this.n.array, K = this.k.array, R = this.t.array
    for (let r = 0; r < rings; r++) {
      const a = Math.max(0, r - 1) * 3, b = Math.min(rings - 1, r + 1) * 3
      let tx = q[b] - q[a], ty = q[b + 1] - q[a + 1], tz = q[b + 2] - q[a + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l
      if (r) along += Math.hypot(q[r * 3] - q[r * 3 - 3], q[r * 3 + 1] - q[r * 3 - 2], q[r * 3 + 2] - q[r * 3 - 1])
      // A frame that never spins: across is horizontal, and out completes it.
      let ax = tz, ay = 0, az = -tx; const m = Math.hypot(ax, az) || 1e-5; if (m < .05) { ax = 1; az = 0 } else { ax /= m; az /= m }
      const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax
      const rad = radius(r / (rings - 1))
      for (let k = 0; k < sides; k++, at++) {
        const [c, d] = this.ring[k], i = at * 3
        const nx = ax * c + bx * d, ny = ay * c + by * d, nz = az * c + bz * d
        P[i] = q[r * 3] + (ax * c * flat + bx * d) * rad; P[i + 1] = q[r * 3 + 1] + (ay * c * flat + by * d) * rad; P[i + 2] = q[r * 3 + 2] + (az * c * flat + bz * d) * rad
        N[i] = nx; N[i + 1] = ny; N[i + 2] = nz; R[i] = tx; R[i + 1] = ty; R[i + 2] = tz
        K[i] = along; K[i + 1] = v0 + (v1 - v0) * (d * .5 + .5); K[i + 2] = rad
      }
    }
  }
  hide(s) { const n = this.rings * this.sides * 3; this.p.array.fill(0, s * n, (s + 1) * n) }
  done() { for (const a of [this.p, this.n, this.k, this.t]) a.needsUpdate = true }
}

// A laid rope: three strands wound around a path. Built once.
export function rope(material, path, radius, turns, rings = 220, sides = 12, colours = 3) {
  const s = new Strands(colours, rings, sides, material), c = [0, 0, 0], d = [0, 0, 0]
  for (let i = 0; i < colours; i++) s.set(i, (u, o) => {
    path(u, c); path(Math.min(1, u + .004), d); let tx = d[0] - c[0], ty = d[1] - c[1], tz = d[2] - c[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l
    let ax = tz, az = -tx; const m = Math.hypot(ax, az) || 1; ax /= m; az /= m
    const bx = ty * az, by = tz * ax - tx * az, bz = -ty * ax, a = u * turns * 6.2832 + i / colours * 6.2832, r = radius(u) * .56
    o[0] = c[0] + (ax * Math.cos(a) + bx * Math.sin(a)) * r; o[1] = c[1] + by * Math.sin(a) * r; o[2] = c[2] + (az * Math.cos(a) + bz * Math.sin(a)) * r
  }, u => radius(u) * .54, (i + .5) / colours, (i + .5) / colours)
  s.done()
  return s
}
