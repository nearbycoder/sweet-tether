// A comet with a sweet tooth. Fur in shells, a tail of ice, and a face that
// is mostly mouth when somebody opens the hatch.
import * as T from '../vendor/three.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const near = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt)

export class Comet {
  constructor(view, parts, shop) {
    this.view = view
    const g = this.group = new T.Group(), noise = view.shop.noise, time = view.stage.shared.uTime
    const body = this.body = new T.Group(); g.add(body)
    const core = new T.Mesh(new T.SphereGeometry(.5, 48, 32), new T.MeshStandardMaterial({ color: '#dfe8f6', roughness: .9 })); body.add(core)
    const shells = 20, geo = new T.InstancedBufferGeometry().copy(new T.SphereGeometry(.5, 72, 48))
    geo.instanceCount = shells; geo.setAttribute('k', new T.InstancedBufferAttribute(Float32Array.from({ length: shells }, (_, i) => (i + 1) / shells), 1))
    this.fur = { t: time, tNoise: noise, uSun: { value: V(.6, .5, .6).normalize() }, uSunColor: { value: new T.Color(1.5, 1.35, 1.15) }, uWind: { value: V(-1, .35, -.2) } }
    const fur = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: this.fur,
      vertexShader: `attribute float k; uniform float t; uniform vec3 uWind; varying vec2 vUv; varying float vK; varying vec3 vN,vP; void main(){ vUv=uv; vK=k; vN=normalize(mat3(modelMatrix)*normal);
        vec3 q=position+normal*k*.15; float face=smoothstep(.30,.50,position.z)*(1.-smoothstep(.22,.36,length(position.xy-vec2(0.,-.01)))); q-=normal*k*.115*face;
        vec4 w=modelMatrix*vec4(q,1.); w.xyz+=(uWind*(.10+.035*sin(t*3.+position.y*9.+position.x*7.))+vec3(0.,-.03,0.))*k*k*(1.-face*.8); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D tNoise; uniform vec3 uSun,uSunColor; varying vec2 vUv; varying float vK; varying vec3 vN,vP; void main(){ float s=max(.25,sin(vUv.y*3.1416));
        vec2 q=vec2(vUv.x*floor(6.*s+.5)*1.0,vUv.y*3.4); float n=texture2D(tNoise,q*1.7).r*.6+texture2D(tNoise,q*.8+.3).g*.4; if(n<.30+.36*vK) discard;
        vec3 N=normalize(vN),W=normalize(cameraPosition-vP); float d=clamp(dot(N,uSun)*.5+.5,0.,1.); float rim=pow(1.-clamp(dot(N,W),0.,1.),2.5);
        vec3 c=mix(vec3(.34,.46,.70),vec3(.95,.97,1.),vK*.75+.25*n)*(.16+uSunColor*d*d*.62)*(.45+.55*vK)+vec3(.35,.60,1.1)*rim*.55; gl_FragColor=vec4(c,1.); }` }))
    fur.frustumCulled = false; body.add(fur)
    this.face = {}
    for (const n of ['cometCheeks', 'cometEyeL', 'cometEyeR', 'cometSmileL', 'cometSmileR', 'cometPawL', 'cometPawR', 'cometMouth']) { const o = this.face[n.slice(5)] = parts[n]; o.traverse(m => { m.castShadow = false }); body.add(o); o.userData.home = o.position.clone() }
    this.face.Mouth.position.set(0, -.11, .512)
    // The tail streams away from the Sun, as they do.
    const tail = this.tail = new T.Mesh(new T.CylinderGeometry(.50, 1.05, 4.6, 40, 24, true).rotateZ(Math.PI / 2).translate(-2.1, 0, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: time, tNoise: noise },
      vertexShader: `uniform float t; varying vec2 vUv; varying vec3 vN,vP; void main(){ float a=clamp(-position.x/4.4,0.,1.); vUv=vec2(uv.x,a); vec3 q=position; q.yz*=mix(1.,.75+.4*sin(a*5.-t*1.3),a); q.y+=sin(a*4.-t*1.6)*.26*a; q.z+=cos(a*3.-t*1.1)*.2*a; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(q,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D tNoise; uniform float t; varying vec2 vUv; varying vec3 vN,vP; void main(){ float a=clamp(vUv.y,0.,1.); float n=texture2D(tNoise,vec2(vUv.x*1.5,a*.22-t*.10)).b*.9+texture2D(tNoise,vec2(vUv.x*5.,a*.16-t*.16)).r*.7; float e=abs(dot(normalize(vN),normalize(cameraPosition-vP)));
        float k=smoothstep(.62,1.25,n)*pow(1.-a,1.5)*smoothstep(0.,.10,a)*(.35+.65*e); vec3 c=mix(vec3(.55,.80,1.4),vec3(.45,.30,1.0),a); gl_FragColor=vec4(c*k*.62,1.); }` }))
    tail.frustumCulled = false; g.add(tail)
    // Lumps of ice that fell off and are keeping up.
    const n = 46, ice = this.ice = new T.InstancedMesh(new T.OctahedronGeometry(.030, 0), new T.MeshPhysicalMaterial({ color: '#cfe6ff', roughness: .1, clearcoat: 1, flatShading: true, emissive: '#5d86c8', emissiveIntensity: .35 }), n); ice.frustumCulled = false; g.add(ice)
    this.lumps = Array.from({ length: n }, (_, i) => ({ a: i * 2.4, r: .3 + .5 * ((i * .618) % 1), x: (i * .377) % 1, s: .4 + 1.5 * ((i * .73) % 1) }))
    this.time = 0; this.joy = 0; this.open = 0; this.gulp = 0; this.at = V(6, 6, -12); this.place = V(); this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.v = V(); this.sz = V()
    g.visible = false
  }
  // It has been given something it likes.
  feed(big) { this.gulp = 1; this.joy = big ? 1.6 : 1 }
  update(dt, home, size, hungry, look) {
    this.time += dt; const t = this.time, F = this.face
    this.gulp = Math.max(0, this.gulp - dt * .9); this.joy = Math.max(0, this.joy - dt * .32)
    this.place.copy(home); this.place.x += Math.sin(t * .37) * .55 * size; this.place.y += Math.sin(t * .61 + 1) * .26 * size; this.place.z += Math.sin(t * .29) * .3
    if (this.gulp > 0) this.place.lerp(look, .34 * Math.sin(Math.min(1, this.gulp) * Math.PI))
    this.at.lerp(this.place, 1 - Math.exp(-1.8 * dt)); this.group.position.copy(this.at); this.group.scale.setScalar(size)
    this.open = near(this.open, this.gulp > .45 ? 1 : this.gulp > 0 ? .25 + .5 * Math.abs(Math.sin(t * 13)) : hungry ? .55 + .12 * Math.sin(t * 2.2) : .28, 12, dt)
    F.Mouth.scale.set(.75 + .45 * this.open, .22 + 1.05 * this.open, 1)
    const happy = this.joy > .1 || !hungry && Math.sin(t * .23) > .35, blink = Math.sin(t * 1.3) > .985
    for (const s of ['L', 'R']) { F['Smile' + s].visible = happy || blink; F['Eye' + s].visible = !happy && !blink; const k = s === 'L' ? 1 : -1, wave = this.joy > .1 ? Math.sin(t * 9) * .05 : 0; F['Paw' + s].position.set(k * (.27 - .10 * this.open), -.27 + .04 * Math.sin(t * 2 + k) + wave * k + .06 * this.open, .53) }
    this.body.rotation.set(.06 * Math.sin(t * .8), -.12 + .16 * Math.sin(t * .5), .10 * Math.sin(t * .7) + .35 * Math.sin(this.joy * 6) * Math.min(1, this.joy))
    this.tail.rotation.z = -.22 + .05 * Math.sin(t * .6)
    this.lumps.forEach((l, i) => { const x = (l.x + t * .09) % 1; this.v.set(-.3 - x * 3.8, Math.sin(l.a + t * .4) * l.r * (.6 + x) + x * .8, Math.cos(l.a + t * .4) * l.r * (.6 + x)); this.q.setFromAxisAngle(V(.6, .7, .3).normalize(), t * (1 + l.s) + l.a); this.sz.setScalar(l.s * (1 - x)); this.ice.setMatrixAt(i, this.m.compose(this.v, this.q, this.sz)) }); this.ice.instanceMatrix.needsUpdate = true
  }
}
