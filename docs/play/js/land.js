// Ground and sea: the Moon's dust, and the water under the pier.
import * as T from '../vendor/three.js'

let seed = 77; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const lattice = Float32Array.from({ length: 4096 }, rnd)
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), at = (a, b) => lattice[((b & 63) << 6) + (a & 63)]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v }
const CRATERS = [[4.6, -7.5, 1.7, .42], [-7.5, -11, 2.2, .5], [1.2, -14, 2.6, .6], [9.5, -15, 3.2, .8], [-1.6, 2.7, .55, .10], [3.4, 1.7, .42, .09], [2.2, -5.3, .55, .12], [-13, -20, 4.5, 1.1], [14, -27, 6, 1.4], [-1, -27, 5, 1.1], [6.2, -3.8, .8, .17], [-6.4, 1.5, .9, .16]]
export function ground(x, z) {
  let h = 0
  const far = smooth(6, 34, -z) + smooth(8, 30, Math.abs(x))
  h += (noise(x * .11 + 9, z * .11) - .42) * 7.5 * far + (noise(x * .31, z * .31) - .5) * 1.5 * far + (noise(x * 1.1, z * 1.1) - .5) * .10 + (noise(x * 3, z * 3) - .5) * .030
  for (const [cx, cz, r, d] of CRATERS) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 2.2) h += q < 1 ? d * (q * q * 1.35 - 1) : d * .35 * Math.exp(-(q - 1) * 3.2) }
  // Swept flat where the work is done.
  const calm = Math.max(smooth(2.6, 4.6, Math.hypot((x - .4) * .8, z + .2)), 0)
  return h * calm
}
export function moonGround(shop) {
  const nx = 170, nz = 150, g = new T.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, c = new Float32Array(p.count * 4)
  for (let j = 0, i = 0; j <= nz; j++) for (let k = 0; k <= nx; k++, i++) {
    const a = k / nx * 2 - 1, b = j / nz, x = a * 8 + Math.sign(a) * Math.pow(Math.abs(a), 3.2) * 46, z = 6.5 - b * 13 - Math.pow(b, 3.2) * 62
    p.setXYZ(i, x, ground(x, z), z)
    const e = .25, bump = (ground(x + e, z) + ground(x - e, z) + ground(x, z + e) + ground(x, z - e)) / 4 - ground(x, z)
    const ao = Math.min(1, Math.max(.35, 1 - bump * 9)), w = .92 + .16 * noise(x * .5, z * .5); c.set([w, w * .985, w * .97, ao], i * 4)
  }
  { const q = g.index.array; for (let i = 0; i < q.length; i += 3) { const t = q[i]; q[i] = q[i + 1]; q[i + 1] = t } }
  g.setAttribute('color', new T.BufferAttribute(c, 4)); g.computeVertexNormals()
  const m = new T.Mesh(g, shop.get('dust', { color: '#a5a2a4' }, 'moonland')); m.receiveShadow = true; m.frustumCulled = false
  return m
}
export function boulders(shop) {
  const g = new T.SphereGeometry(1, 40, 28), p = g.attributes.position, c = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = noise(x * 1.6 + 7, z * 1.6 + y * 2.1) * .55 + noise(x * 4 + y * 3, z * 4) * .22 + noise(x * 9, z * 9 + y * 9) * .09
    const k = .62 + n * .75; p.setXYZ(i, x * k, y * k * .74, z * k); const a = Math.min(1, .45 + n * .75 + y * .2); c.set([a, a, a, Math.min(1, .6 + y * .5)], i * 4)
  }
  g.setAttribute('color', new T.BufferAttribute(c, 4)); g.computeVertexNormals()
  const spots = [[4.7, 1.6, .50], [5.4, 1.9, .26], [4.2, 2.3, .16], [-5.5, 1.9, .55], [-4.6, 2.5, .22], [5.6, -3.2, .8], [6.7, -2.6, .45], [-7.8, -4.5, 1.0], [-1.4, -8.8, .7], [-.4, -9.4, .4], [3.6, -9.7, .55], [10, -9, 1.3], [-11, -8, 1.5], [2.9, 2.5, .10], [-2.6, 2.1, .12], [-3.4, 1.7, .07], [1.7, 2.2, .06], [6.8, -13, 1.0], [-5, -16, 1.4], [15, -18, 2.2]]
  const m = new T.InstancedMesh(g, shop.get('dust', { color: '#a5a2a4' }, 'moonland'), spots.length), q = new T.Quaternion(), e = new T.Euler(), x = new T.Matrix4()
  spots.forEach(([a, b, s], i) => { q.setFromEuler(e.set(i, i * 2.3, i * .7)); m.setMatrixAt(i, x.compose(new T.Vector3(a, ground(a, b) + s * .22, b), q, new T.Vector3(s, s, s))) })
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false
  return m
}

// Night water. Two layers of ripple, the Moon's road, and the pier lights in it.
export function sea(noiseUniform, time, lights) {
  const g = new T.PlaneGeometry(260, 170, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -70)
  return new T.Mesh(g, new T.ShaderMaterial({ clipping: true, uniforms: { tNoise: noiseUniform, t: time, uMoon: { value: new T.Vector3(-.25, .42, -1).normalize() }, uLight: { value: lights }, uFade: { value: 1 } },
    vertexShader: `#include <clipping_planes_pars_vertex>\nvarying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}`,
    fragmentShader: `#include <clipping_planes_pars_fragment>\nvarying vec3 vP; uniform sampler2D tNoise; uniform float t,uFade; uniform vec3 uMoon; uniform vec4 uLight[4];
      void main(){
        #include <clipping_planes_fragment>
        vec3 V=normalize(cameraPosition-vP); float d=length(cameraPosition-vP);
        vec2 q=vP.xz; vec2 a=texture2D(tNoise,q*.035+vec2(t*.006,t*.010)).rb-.5, b=texture2D(tNoise,q*.11-vec2(t*.013,-t*.017)).gr-.5, c=texture2D(tNoise,q*.42+vec2(-t*.05,t*.04)).rg-.5;
        vec2 s=(a*1.1+b*.8+c*.42*exp(-d*.05)); vec3 N=normalize(vec3(s.x*.42,1.,s.y*.42)); vec3 R=reflect(-V,N); R.y=abs(R.y);
        float f=.02+.98*pow(1.-clamp(dot(N,V),0.,1.),5.);
        vec3 sky=mix(vec3(.040,.065,.135),vec3(.006,.010,.030),smoothstep(0.,.5,R.y)); vec3 col=vec3(.002,.010,.016)+sky*f*1.2;
        float road=pow(max(dot(R,uMoon),0.),180.)*2.6+pow(max(dot(R,uMoon),0.),30.)*.30; col+=vec3(.80,.88,1.05)*road*f*3.2;
        for(int i=0;i<4;i++){ vec3 L=uLight[i].xyz-vP; float g=max(dot(R,normalize(L)),0.); col+=vec3(1.,.62,.28)*pow(g,90.)*uLight[i].w*f*2.4; }
        col=mix(col,vec3(.034,.055,.115),smoothstep(30.,130.,d)*.9); gl_FragColor=vec4(col*uFade,1.); }` }))
}

// The Moon as seen from a beach, painted once.
export function moonTexture() {
  const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d'), im = x.createImageData(w, h), H = new Float32Array(w * h), wrap = (a, b, s) => { const u = a / w; return noise(u * s, b / h * s * .5) * (1 - smooth(.9, 1, u)) + noise((u - 1) * s + 64, b / h * s * .5) * smooth(.9, 1, u) }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) H[j * w + i] = wrap(i, j, 9) * .5 + wrap(i, j, 26) * .3 + wrap(i, j, 90) * .2
  const pits = Array.from({ length: 420 }, () => [rnd() * w, h * (.06 + .88 * rnd()), 2 + 26 * Math.pow(rnd(), 5), rnd()])
  const L = new Float32Array(w * h).map((_, k) => { const sea = smooth(.50, .60, H[k]); return .70 - .30 * sea + (H[k] - .5) * .35 })
  for (const [cx, cy, r, b] of pits) for (let j = Math.floor(cy - r * 3); j <= cy + r * 3; j++) for (let i = Math.floor(cx - r * 3); i <= cx + r * 3; i++) { if (j < 0 || j >= h) continue; const q = Math.hypot(i - cx, j - cy) / r, k = j * w + (i + w) % w; if (q < 1) L[k] += -.10 + .16 * ((i - cx) / r) * -1 * q; else if (q < 1.35) L[k] += .12; else L[k] += b > .86 && r > 7 ? .16 * Math.exp(-(q - 1.3) * 1.1) * (.5 + .5 * Math.sin(Math.atan2(j - cy, i - cx) * 13 + b * 40)) : 0 }
  for (let k = 0; k < w * h; k++) { const v = 255 * Math.min(1, Math.max(.05, L[k])); im.data.set([v, v * .985, v * .95, 255], k * 4) }
  x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.anisotropy = 4; t.wrapS = T.RepeatWrapping
  return t
}
