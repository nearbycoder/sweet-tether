// The confectionery: assembles the Blender scenery, lights it, and moves the
// parts that move. Nothing here decides anything about the game.
import * as T from '../vendor/three.js'
import { stars, earth } from './sky.js'

const V = (x, y, z) => new T.Vector3(x, y, z)

// What shiny things see: lamps, window panes, warm brass and a dark sky.
export function environment(renderer) {
  const s = new T.Scene()
  const box = (w, h, d, x, y, z, colour, power) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m)
  }
  s.background = new T.Color(0.05, 0.048, 0.06)
  box(16, 16, .1, 0, -5, 0, '#6b5c50', .42)
  box(3.4, 1.4, .1, -3, 5, 3, '#ffd6a2', 10)
  box(1.6, 1.6, .1, 3.5, 5, 1.5, '#ffcf98', 9)
  box(1, 1, .1, -5, 3.5, -2, '#ffcf98', 6)
  for (let i = 0; i < 5; i++) box(1.9, 3.4, .1, -6 + i * 3.1, 2.6, -7, '#8fb4ff', .55 + .25 * (i % 2))
  for (let i = 0; i < 6; i++) box(.35, 6, .1, -7.4 + i * 3.0, 2, -6.8, '#c98d3f', .9)
  box(6, 1.6, .1, 0, 3.0, 8, '#ffe4c4', 1.7)
  box(.8, 5, .1, 7, 1.5, 3, '#ffcfa0', 1.1)
  box(.8, 5, .1, -7, 1.5, 3, '#cfe0ff', .7)
  const p = new T.PMREMGenerator(renderer)
  const t = p.fromScene(s, 0.015).texture
  p.dispose()
  return t
}

const mirrorPatch = (workshop, mirror, kind) => ({
  key: 'mirror' + kind, uniforms: mirror.uniforms,
  vertex: v => v.replace('#include <common>', '#include <common>\nuniform mat4 uMirror; varying vec4 vMirror;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvMirror=uMirror*(modelMatrix*vec4(transformed,1.));'),
  fragment: f => f.replace('#include <common>', '#include <common>\nuniform sampler2D tMirror; uniform float uMirrorOn; varying vec4 vMirror;')
    .replace('#include <opaque_fragment>', `
      #ifdef MIRROR_TOP
      if(vObjN.y>.5)
      #endif
      if(uMirrorOn>.5){
        vec2 q=vMirror.xy/vMirror.w*.5+.5;
        vec2 bend=(vec2(tri(1.7).r,tri(1.1).g)-.5)*MIRROR_WARP; q+=bend;
        // Brushed steel smears a reflection toward you.
        float j=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5)-.5)*MIRROR_JITTER;
        vec3 sum=vec3(0.); float w=0.; float rough=clamp(roughnessFactor*2.2,.25,1.6);
        for(int i=-4;i<=4;i++){ float a=(float(i)+j)*.25; float k=exp(-a*a*2.2); vec2 o=vec2(sin(float(i)*2.4)*.22,a)*MIRROR_BLUR*rough; sum+=min(texture2D(tMirror,q+o).rgb,vec3(6.))*k; w+=k; }
        float fres=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
        outgoingLight+=sum/w*mix(vec3(MIRROR_BASE),vec3(MIRROR_EDGE),fres)*mix(vec3(1.),diffuseColor.rgb*1.6,.4)*craftAO;
      }
      #include <opaque_fragment>`),
})

export class Room {
  constructor(stage, workshop, glb, loader) {
    this.stage = stage; this.workshop = workshop
    const scene = stage.scene, parts = this.parts = {}
    for (const c of [...glb.children]) parts[c.name] = c
    scene.environment = environment(stage.renderer)
    scene.environmentIntensity = .50
    scene.background = new T.Color(.0035, .004, .0075)

    // Special cases first, then dress the rest by name.
    const glass = new T.MeshPhysicalMaterial({ color: '#bcd3ff', roughness: .08, metalness: 0, transparent: true, opacity: .055, side: T.DoubleSide, depthWrite: false, envMapIntensity: 1.6 })
    const jar = new T.MeshPhysicalMaterial({ color: '#dff0ff', roughness: .06, transparent: true, opacity: .17, envMapIntensity: 2.4, depthWrite: false, clearcoat: 1 })
    jar.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a=mix(.10,.75,pow(1.-abs(dot(normalize(vViewPosition),normal)),2.5));\n#include <opaque_fragment>`) }
    workshop.cache.glass = glass; workshop.cache.jar = jar
    workshop.cache.land = new T.MeshBasicMaterial({ vertexColors: true })
    workshop.cache.land.onBeforeCompile = s => {
      s.uniforms.tNoise = workshop.noise
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D tNoise;').replace('#include <color_fragment>', `#include <color_fragment>
        float g=texture2D(tNoise,vW.xz*.9).r*.5+texture2D(tNoise,vW.xz*.21).b*.6+texture2D(tNoise,vW.xz*3.1).g*.3;
        float g2=texture2D(tNoise,vW.xz*.9+vec2(.012,-.008)).r-texture2D(tNoise,vW.xz*.9).r+(texture2D(tNoise,vW.xz*.21+vec2(.02,-.012)).b-texture2D(tNoise,vW.xz*.21).b)*1.6;
        diffuseColor.rgb*=(.45+.75*g)*(1.+g2*2.6);`)
    }
    this.bulb = workshop.cache.bulb = new T.MeshBasicMaterial({ color: new T.Color(5.2, 3.5, 1.9) })
    this.glow = workshop.cache.glow = new T.MeshBasicMaterial({ color: new T.Color(2.2, 1.75, 1.1) })
    this.syrup = workshop.cache.syrup = new T.MeshPhysicalMaterial({ color: '#c9531a', roughness: .12, clearcoat: 1, emissive: '#ff6a1c', emissiveIntensity: .7 })
    workshop.get('sugar'); workshop.cache.sugar.roughness = .8
    workshop.dress(glb)
    for (const n of ['glass', 'jars', 'bulbs', 'land', 'rocks']) parts[n].traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = false })
    for (const n of ['ribs', 'wall', 'rail']) parts[n].traverse(o => { o.castShadow = false })
    // Lamps hang between the key light and the work; their shades would hide it.
    parts.lamps.traverse(o => { o.castShadow = false })

    // Floor and table are mirrors.
    const floorMat = workshop.get('steel', { color: '#5d5a63', roughness: .52 }, 'floor')
    floorMat.defines.MIRROR_JITTER = '.35'; floorMat.defines.MIRROR_BASE = '.10'; floorMat.defines.MIRROR_EDGE = '.40'; floorMat.defines.MIRROR_BLUR = '.085'; floorMat.defines.MIRROR_WARP = '.003'
    const fp = mirrorPatch(workshop, stage.mirrors[0], 'floor')
    const plates = fp.fragment
    fp.fragment = f => plates(f).replace('vec4 n1=tri(1.7), n2=tri(7.);', `vec4 n1=mix(vec4(.5),tri(.9),.30), n2=mix(vec4(.5),tri(6.),.5);
      { vec2 g=vec2(atan(vObj.x,vObj.z)*8./3.14159*.5*2.,length(vObj.xz)); 
        float seam=min(abs(g.y-2.78),abs(g.y-4.7)); float line=smoothstep(.010,.003,seam);
        diffuseColor.rgb*=1.-.55*line; 
        // Icing sugar has settled near the hook, scuffed thin by boots.
        vec2 fc=vObj.xz-vec2(-.25,.75); float fall=exp(-dot(fc*vec2(.75,1.),fc*vec2(.75,1.))*.55);
        craftSugar=smoothstep(.1,1.,fall)*.34; }`)
      .replace('float craftH;', 'float craftSugar=0.; float craftH;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-craftSugar; roughnessFactor=mix(roughnessFactor,.95,craftSugar); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.80,.76),craftSugar*.55);')
      .replace('*craftAO;', '*craftAO*(1.-craftSugar);')
    workshop.patch(floorMat, 5, fp)
    const floor = this.floor = new T.Mesh(new T.CircleGeometry(6.4, 96), floorMat)
    const fg = floor.geometry; fg.rotateX(-Math.PI / 2); for (let i = 0, q = fg.attributes.position; i < q.count; i++) if (q.getZ(i) > 0) q.setZ(i, q.getZ(i) * 2.2)
    fg.computeBoundingSphere(); fg.setAttribute('color', new T.BufferAttribute(new Float32Array(fg.attributes.position.count * 4).fill(1), 4))
    floor.position.set(0, 0, -.6); floor.receiveShadow = true
    scene.add(floor)
    const tableMat = workshop.get('steel', { color: '#b9bcc4', roughness: .26 }, 'tabletop')
    Object.assign(tableMat.defines, { MIRROR_JITTER: '1.', MIRROR_BASE: '.42', MIRROR_EDGE: '.88', MIRROR_BLUR: '.022', MIRROR_WARP: '.004', MIRROR_TOP: '' })
    workshop.patch(tableMat, 5, mirrorPatch(workshop, stage.mirrors[1], 'table'))
    parts.table.traverse(o => { if (o.isMesh && o.material.name === 'steel') o.material = tableMat })

    scene.add(glb); this.root = glb
    stage.mirrors[0].hidden.push(floor, parts.table, parts.tabletop, parts.inlay, parts.land, parts.rocks)
    stage.mirrors[1].hidden.push(parts.table, floor, parts.inlay)

    // Machines stay packed away until they are bought.
    this.kit = {}
    for (const n of ['armBase', 'armUpper', 'armHook', 'flywheel', 'flystand', 'loom', 'canister', 'winch', 'winchstand', 'rail']) { this.kit[n] = parts[n]; parts[n].visible = false }

    this.lights(scene)
    // Sky.
    this.stars = stars(); scene.add(this.stars)
    this.earth = earth(loader, new URL('../art/', import.meta.url)); scene.add(this.earth)
    this.setEarth(0)
    this.steam(scene); this.motes(scene)
  }
  lights(scene) {
    const key = this.key = new T.DirectionalLight('#ffdcae', 2.7)
    key.position.set(-2.4, 5.2, 3.6); key.target.position.set(0, .7, 0); key.castShadow = true
    key.shadow.mapSize.set(this.stage.tier.shadow, this.stage.tier.shadow)
    Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 3.0, bottom: -2.4, near: .5, far: 13 })
    key.shadow.bias = -.0005; key.shadow.normalBias = .012; key.shadow.radius = 5
    const cool = this.cool = new T.DirectionalLight('#8db4ff', 1.15); cool.position.set(2.2, 3.0, -5)
    const a = this.lampA = new T.PointLight('#ffbf7a', 9, 9, 1.8); a.position.set(-1.55, 2.35, -.4)
    const b = this.lampB = new T.PointLight('#ffc284', 7, 9, 1.8); b.position.set(.62, 2.65, -.9)
    const h = this.hatchLight = new T.PointLight('#ffdcae', 3.2, 4, 1.8); h.position.set(2.75, 1.3, -.8)
    scene.add(key, key.target, cool, a, b, h)
  }
  steam(scene) {
    const n = 14, g = new T.PlaneGeometry(1, 1), m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: this.stage.shared.uTime, tNoise: this.workshop.noise, uAmount: { value: 1 } },
      vertexShader: `attribute float k; varying vec2 vUv; varying float vA; varying float vK; uniform float t; void main(){ vUv=uv; vK=k; float a=fract(t*.10+k); vA=a; float s=.35+a*1.25; vec4 c=viewMatrix*vec4(-.95+sin(k*40.+t*.3)*.18*a+a*a*.45,1.05+a*2.0,-2.75,1.); c.xy+=position.xy*s; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `varying vec2 vUv; varying float vA; varying float vK; uniform sampler2D tNoise; uniform float t,uAmount; void main(){ vec2 q=vUv-.5; float d=exp(-dot(q,q)*16.); float n=texture2D(tNoise,vUv*.32+vec2(vK*7.3,-t*.03+vK)).b; float a=d*smoothstep(.34,.72,n)*sin(vA*3.1416)*.26*uAmount; gl_FragColor=vec4(vec3(1.,.90,.80)*.85,a); }` })
    const ig = new T.InstancedBufferGeometry(); ig.index = g.index; ig.attributes.position = g.attributes.position; ig.attributes.uv = g.attributes.uv
    ig.setAttribute('k', new T.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i / n), 1)); ig.instanceCount = n
    this.steamMesh = new T.Mesh(ig, m); this.steamMesh.frustumCulled = false; this.steamMesh.renderOrder = 5; scene.add(this.steamMesh)
    this.stage.mirrors.forEach(x => x.hidden.push(this.steamMesh))
  }
  // Sugar hanging in the lamplight.
  motes(scene) {
    const n = 130, p = new Float32Array(n * 3).map(Math.random), g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: this.stage.shared.uTime, h: { value: 900 } },
      vertexShader: `uniform float t,h; varying float a; void main(){ vec3 q=position; vec3 w=vec3(q.x*6.-3.,mod(q.y*3.2-t*.012*(1.+q.z),3.2),q.z*4.2-2.6); w.x+=sin(t*.17+q.y*30.)*.2; w.z+=cos(t*.13+q.x*30.)*.2; vec4 c=viewMatrix*vec4(w,1.); a=(.35+.65*sin(t*.9+q.x*90.)*sin(t*.37+q.y*70.)); gl_Position=projectionMatrix*c; gl_PointSize=h*.0065/-c.z; }`,
      fragmentShader: `varying float a; void main(){ vec2 q=gl_PointCoord-.5; gl_FragColor=vec4(vec3(1.,.82,.56)*max(a,0.)*exp(-dot(q,q)*18.)*.42,1.); }` })
    this.moteMesh = new T.Points(g, m); this.moteMesh.frustumCulled = false; scene.add(this.moteMesh)
    this.stage.mirrors.forEach(x => x.hidden.push(this.moteMesh))
  }
  // near: 0 at the start, 1 when the rope is home.
  setEarth(near) {
    const e = this.earth, r = 4.4 + 15 * near
    e.position.set(9 - 3 * near, 15.5 + 3 * near, -86); e.scale.setScalar(r)
  }
  update(time, dt, view) {
    this.earth.userData.uniforms.uTime.value = time
    this.earth.userData.ball.rotation.y = time * .006 + 2.2
    const flick = 1 + .025 * Math.sin(time * 9.1) * Math.sin(time * 5.3)
    this.lampA.intensity = 9 * flick; this.lampB.intensity = 7 * (2 - flick)
    this.syrup.emissiveIntensity = .7 + .15 * Math.sin(time * 2.3)
    this.moteMesh.material.uniforms.h.value = this.stage.height
    // In the Moon's shadow the cool light goes and the lamps have the room.
    const shade = view?.shade ?? 0, surge = view?.surge ?? 0
    this.cool.intensity = 1.15 * (1 - .8 * shade); this.key.intensity = 2.7 * (1 - .32 * shade)
    this.steamMesh.material.uniforms.uAmount.value = 1 + 3 * surge; this.syrup.emissiveIntensity += surge * 2.5
  }
}
