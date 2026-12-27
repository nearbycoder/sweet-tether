// The renderer: HDR scene, planar mirror, bloom, ACES and the lens.
import * as T from '../vendor/three.js'

export const TIERS = {
  low: { scale: 1, max: 1.25, samples: 0, mirrors: [0, .42], shadow: 1024, bloom: 4, room: 0 },
  medium: { scale: 1, max: 2, samples: 4, mirrors: [.3, .5], shadow: 1536, bloom: 5, room: 1 },
  high: { scale: 1, max: 2, samples: 4, mirrors: [.45, .7], shadow: 2048, bloom: 5, room: 2 },
}

const quad = new T.BufferGeometry()
quad.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
const screenVertex = `varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`
const pass = (fragmentShader, uniforms, extra = {}) => new T.Mesh(quad, new T.ShaderMaterial({
  vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra }))

export class Stage {
  // clear: leave the empty parts of the picture see-through, for laying over a page.
  constructor(canvas, tier = 'high', clear = false) {
    this.canvas = canvas
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: clear, depth: false, stencil: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace
    this.renderer.toneMapping = T.NoToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.info.autoReset = false
    this.scene = new T.Scene()
    this.camera = new T.PerspectiveCamera(34, 1, 0.05, 400)
    this.flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.mirror = new T.PerspectiveCamera()
    this.shared = { uTime: { value: 0 }, uTexel: { value: new T.Vector2() } }
    // Flat steel: the floor, then the table. Each has a height and its own image.
    this.mirrors = [0, 0.5].map(level => ({ level, on: true, hidden: [], uniforms: { tMirror: { value: null }, uMirror: { value: new T.Matrix4() }, uMirrorOn: { value: 1 } } }))
    this.look = { exposure: 1.05, bloom: 0.055, vignette: 0.28, grain: 0.018, fade: 0, tint: new T.Color(1, 1, 1), aberration: 0.0005 }
    this.down = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float knee;
      vec3 s(vec2 o){ return min(texture2D(t, vUv+o*px).rgb, vec3(24.)); }
      void main(){
        vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1));
        vec3 e=s(vec2(-2,-2)),f=s(vec2(0,-2)),g=s(vec2(2,-2)),h=s(vec2(-2,0)),i=s(vec2(0)),j=s(vec2(2,0)),k=s(vec2(-2,2)),l=s(vec2(0,2)),m=s(vec2(2,2));
        vec3 o=(a+b+c+d)*.125+(e+g+k+m)*.03125+(f+h+j+l)*.0625+i*.125;
        if(knee>0.){ float y=max(o.r,max(o.g,o.b)); o*=smoothstep(knee*.5,knee*1.6,y); }
        gl_FragColor=vec4(o,1.); }`, { t: { value: null }, px: { value: new T.Vector2() }, knee: { value: 0 } })
    this.up = pass(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      vec3 s(float x,float y){ return texture2D(t, vUv+vec2(x,y)*px).rgb; }
      void main(){ vec3 o=s(0.,0.)*4.+(s(1.,0.)+s(-1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(1.,1.)+s(-1.,1.)+s(1.,-1.)+s(-1.,-1.);
        gl_FragColor=vec4(o/16.,1.); }`, { t: { value: null }, px: { value: new T.Vector2() } },
      { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation, transparent: true })
    this.finish = pass(`varying vec2 vUv; uniform sampler2D tScene,tBloom; uniform float exposure,bloom,vignette,grain,fade,time,aberration; uniform vec3 tint; uniform vec2 size;
      vec3 aces(vec3 v){
        v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;
        vec3 a=v*(v+.0245786)-.000090537, b=v*(.983729*v+.4329510)+.238081; v=a/b;
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      // A pixel as it will look: glow, exposure, film curve, and a little of the
      // candy colour that ACES washes out put back in.
      vec3 shown(vec2 uv,vec2 o,vec3 glow,vec3 light){
        vec3 col=vec3(texture2D(tScene,uv+o).r,texture2D(tScene,uv).g,texture2D(tScene,uv-o).b);
        col=aces((col+glow)*light*1.55);
        float y=dot(col,vec3(.2126,.7152,.0722)); col=mix(vec3(y),col,1.12);
        return mix(col*12.92,1.055*pow(max(col,0.),vec3(1./2.4))-.055,step(.0031308,col)); }
      float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
      float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec2 c=vUv-.5; float r=dot(c,c);
        vec2 o=c*r*aberration*8.; vec3 glow=texture2D(tBloom,vUv).rgb*bloom, light=tint*exposure*(1.-vignette*smoothstep(.12,.62,r));
        // Bright brass against a black sky stays jagged however many samples it
        // has, because they are averaged before the exposure. So smooth the
        // edges again here, in the colours that will really be shown.
        vec2 px=1./size;
        vec3 mid=shown(vUv,o,glow,light); float m=luma(mid);
        float a=luma(shown(vUv+px*vec2(-1.,-1.),o,glow,light)),b=luma(shown(vUv+px*vec2(1.,-1.),o,glow,light)),e=luma(shown(vUv+px*vec2(-1.,1.),o,glow,light)),f=luma(shown(vUv+px*vec2(1.,1.),o,glow,light));
        float lo=min(m,min(min(a,b),min(e,f))),hi=max(m,max(max(a,b),max(e,f)));
        vec3 col=mid;
        if(hi-lo>max(.045,hi*.11)){
          vec2 d=vec2(-((a+b)-(e+f)),(a+e)-(b+f));
          d=clamp(d/(min(abs(d.x),abs(d.y))+max((a+b+e+f)*.03125,.0078)),-6.,6.)*px;
          vec3 near=.5*(shown(vUv-d*.1667,o,glow,light)+shown(vUv+d*.1667,o,glow,light));
          vec3 wide=near*.5+.25*(shown(vUv-d*.5,o,glow,light)+shown(vUv+d*.5,o,glow,light)); float w=luma(wide);
          col=w<lo||w>hi?near:wide;
        }
        col+=(hash(gl_FragCoord.xy+fract(time)*61.)-.5)*grain;
        gl_FragColor=vec4(col*(1.-fade),1.);
        #ifdef CLEAR
        // Light on its own, such as a glow, still has to cover what is behind it a little.
        gl_FragColor.a=max(clamp(texture2D(tScene,vUv).a,0.,1.),max(col.r,max(col.g,col.b)));
        #endif
      }`,
      { tScene: { value: null }, tBloom: { value: null }, exposure: { value: 1 }, bloom: { value: 1 }, vignette: { value: .3 }, grain: { value: .02 }, fade: { value: 0 }, time: { value: 0 }, aberration: { value: 0 }, tint: { value: new T.Color(1, 1, 1) }, size: { value: new T.Vector2() } }, clear ? { defines: { CLEAR: 1 }, blending: T.NoBlending } : {})
    if (clear) this.renderer.setClearColor(0, 0)
    this.setTier(tier)
  }
  setTier(name) {
    this.tierName = name
    this.tier = TIERS[name]
    this.width = 0
    this.resize()
  }
  resize() {
    const css = this.canvas.getBoundingClientRect()
    const ratio = Math.min(window.devicePixelRatio || 1, this.tier.max) * (this.dynamic ?? 1)
    const w = Math.max(2, Math.round(css.width * ratio)), h = Math.max(2, Math.round(css.height * ratio))
    if (w === this.width && h === this.height) return
    this.width = w; this.height = h; this.aspect = w / h
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(w, h, false)
    this.targets?.forEach(t => t.dispose())
    const make = (tw, th, opt = {}) => new T.WebGLRenderTarget(Math.max(2, tw | 0), Math.max(2, th | 0), { type: T.HalfFloatType, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...opt })
    this.main = make(w, h, { depthBuffer: true, samples: this.tier.samples })
    this.mirrors.forEach((m, i) => {
      const k = this.tier.mirrors[i]
      m.target = k ? make(w * k, h * k, { depthBuffer: true }) : null
      m.uniforms.tMirror.value = m.target?.texture ?? null
      m.uniforms.uMirrorOn.value = k ? 1 : 0
    })
    this.chain = Array.from({ length: this.tier.bloom }, (_, i) => make(w >> (i + 1), h >> (i + 1)))
    this.targets = [this.main, ...this.mirrors.map(m => m.target).filter(Boolean), ...this.chain]
    this.shared.uTexel.value.set(1 / w, 1 / h)
    this.camera.aspect = this.aspect
    this.camera.updateProjectionMatrix()
    this.onResize?.()
  }
  draw(mesh, target) { this.renderer.setRenderTarget(target); this.renderer.render(mesh, this.flat) }
  // Render the world upside down below the plane y = level, clipped at it.
  renderMirror(mirror) {
    const { level } = mirror
    const cam = this.camera, m = this.mirror
    cam.updateMatrixWorld()
    const flip = new T.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * level, 0, 0, 1, 0, 0, 0, 0, 1)
    m.matrixAutoUpdate = false
    m.projectionMatrix.copy(cam.projectionMatrix)
    m.matrixWorld.copy(flip).multiply(cam.matrixWorld)
    // Mirror the view across its own x as well, so that winding is unchanged.
    m.matrixWorld.multiply(new T.Matrix4().makeScale(-1, 1, 1))
    m.matrixWorldInverse.copy(m.matrixWorld).invert()
    m.matrixWorldAutoUpdate = false
    const plane = new T.Plane(new T.Vector3(0, 1, 0), -level - 0.002).applyMatrix4(m.matrixWorldInverse)
    const p = m.projectionMatrix, e = p.elements
    const q = new T.Vector4((Math.sign(plane.normal.x) + e[8]) / e[0], (Math.sign(plane.normal.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    const c = new T.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    c.multiplyScalar(2 / c.dot(q))
    e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w
    m.projectionMatrixInverse.copy(p).invert()
    // Texture coordinates come from the unclipped projection.
    mirror.uniforms.uMirror.value.copy(cam.projectionMatrix).multiply(m.matrixWorldInverse)
    const hidden = mirror.hidden.filter(o => o.visible)
    hidden.forEach(o => o.visible = false)
    this.renderer.setRenderTarget(mirror.target)
    this.renderer.clear()
    this.renderer.render(this.scene, m)
    hidden.forEach(o => o.visible = true)
  }
  render(time) {
    const r = this.renderer
    r.info.reset()
    this.shared.uTime.value = time
    r.autoClear = true
    // The first pass of the frame draws the shadow map; the rest reuse it.
    for (const m of this.mirrors) if (m.target && m.on) { this.renderMirror(m); r.shadowMap.autoUpdate = false }
    r.setRenderTarget(this.main)
    r.clear()
    r.render(this.scene, this.camera)
    r.shadowMap.autoUpdate = true
    r.autoClear = false
    let from = this.main.texture, fw = this.width, fh = this.height
    this.chain.forEach((t, i) => {
      const u = this.down.material.uniforms
      u.t.value = from; u.px.value.set(1 / fw, 1 / fh); u.knee.value = i ? 0 : 1.1
      this.draw(this.down, t)
      from = t.texture; fw = t.width; fh = t.height
    })
    for (let i = this.chain.length - 1; i > 0; i--) {
      const u = this.up.material.uniforms
      u.t.value = this.chain[i].texture; u.px.value.set(1 / this.chain[i].width, 1 / this.chain[i].height)
      this.draw(this.up, this.chain[i - 1])
    }
    const u = this.finish.material.uniforms
    u.tScene.value = this.main.texture; u.tBloom.value = this.chain[0].texture
    for (const k of ['exposure', 'bloom', 'vignette', 'grain', 'fade', 'aberration']) u[k].value = this.look[k]
    u.tint.value.copy(this.look.tint); u.time.value = time; u.size.value.set(this.width, this.height)
    this.draw(this.finish, null)
    r.autoClear = true
  }
}

// Noise shared by every material: r,g fine grain, b clouds, a scratches. Tiles.
export function noiseTexture(size = 256) {
  let s = 7
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const layer = cells => {
    const g = Float32Array.from({ length: cells * cells }, rnd)
    return (x, y) => {
      x *= cells; y *= cells
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
      const at = (i, j) => g[((yi + j) % cells) * cells + (xi + i) % cells]
      return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v
    }
  }
  const o = [8, 16, 32, 64, 128].map(layer), p = [16, 32, 64, 128].map(layer)
  const data = new Uint8Array(size * size * 4)
  const lines = Float32Array.from({ length: size }, rnd)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, at = (y * size + x) * 4
    data[at] = 255 * (o[2](u, v) * .3 + o[3](u, v) * .35 + o[4](u, v) * .35)
    data[at + 1] = 255 * (p[1](u, v) * .3 + p[2](u, v) * .35 + p[3](u, v) * .35)
    data[at + 2] = 255 * (o[0](u, v) * .5 + o[1](u, v) * .28 + o[2](u, v) * .14 + o[3](u, v) * .08)
    data[at + 3] = 255 * (lines[y] * .7 + o[4](u, v) * .3)
  }
  const t = new T.DataTexture(data, size, size, T.RGBAFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}
