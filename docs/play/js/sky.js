// The sky over the Moon: stars, and the Earth, which is a real one.
import * as T from '../vendor/three.js'

export function stars(count = 2600, radius = 180) {
  const p = new Float32Array(count * 3), c = new Float32Array(count * 3), s = new Float32Array(count)
  let seed = 9; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < count; i++) {
    const a = r() * 6.283, y = r() * 2 - 1, band = r() < .4
    const v = new T.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), band ? y * .16 : y, Math.sin(a) * Math.sqrt(1 - y * y)).normalize()
    if (band) v.applyAxisAngle(new T.Vector3(.4, .2, 1).normalize(), 1.0)
    p.set([v.x * radius, v.y * radius, v.z * radius], i * 3)
    const m = Math.pow(r(), 7) * 3.2 + .16, w = r()
    c.set([m * (.8 + .4 * w), m * .95, m * (1.25 - .4 * w)], i * 3); s[i] = 1.1 + m * .9
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('size', new T.BufferAttribute(s, 1))
  const m = new T.ShaderMaterial({ depthWrite: false, transparent: true, blending: T.AdditiveBlending, uniforms: { uScale: { value: 1 } },
    vertexShader: `attribute vec3 color; attribute float size; varying vec3 c; uniform float uScale; void main(){ c=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=size*uScale; }`,
    fragmentShader: `varying vec3 c; void main(){ vec2 q=gl_PointCoord-.5; gl_FragColor=vec4(c*exp(-dot(q,q)*14.),1.); }` })
  const o = new T.Points(g, m); o.frustumCulled = false
  return o
}

export function earth(loader, base) {
  const load = n => { const t = loader.load(new URL(n, base).href); t.wrapS = T.RepeatWrapping; t.anisotropy = 4; return t }
  const uniforms = { tDay: { value: load('earth-day.webp') }, tAir: { value: load('earth-air.webp') }, uSun: { value: new T.Vector3(-.75, .25, .6).normalize() }, uTime: { value: 0 }, uFade: { value: 1 } }
  const vertexShader = `varying vec2 vUv; varying vec3 vN,vP; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`
  const ball = new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader: `
    varying vec2 vUv; varying vec3 vN,vP; uniform sampler2D tDay,tAir; uniform vec3 uSun; uniform float uTime,uFade;
    void main(){
      vec3 N=normalize(vN),V=normalize(cameraPosition-vP); float d=dot(N,uSun);
      vec3 day=texture2D(tDay,vUv).rgb; day=pow(day,vec3(2.1));
      vec3 air=texture2D(tAir,vUv).rgb; vec2 drift=vec2(uTime*.0009,0.); float cloud=texture2D(tAir,vUv+drift).r;
      float shade=texture2D(tAir,vUv+drift+vec2(.0022,.0014)).r;
      vec3 sea=mix(vec3(.010,.045,.13),day,.35);
      vec3 col=mix(day*1.35+.01,sea,air.b);
      float lit=smoothstep(-.12,.35,d);
      vec3 H=V+uSun; H/=max(length(H),1e-6); float glint=pow(max(dot(N,H),0.),60.)*air.b*(1.-cloud);
      col*=1.-.55*shade; col=col*lit*1.5+vec3(1.,.85,.62)*glint*.8*lit;
      col=mix(col,vec3(1.05)*(.06+lit*1.35),cloud*.92*smoothstep(-.18,.2,d));
      float night=1.-smoothstep(-.22,.06,d);
      col+=vec3(1.,.62,.26)*air.g*night*1.6*(1.-cloud*.7);
      float rim=pow(1.-clamp(dot(N,V),0.,1.),2.6);
      vec3 sky=mix(vec3(.9,.42,.18),vec3(.22,.52,1.15),smoothstep(-.05,.25,d));
      col=mix(col,sky*(.25+1.1*lit),rim*.75*smoothstep(-.25,.15,d));
      gl_FragColor=vec4(col*uFade,1.);
    }` }))
  const halo = new T.Mesh(new T.SphereGeometry(1.028, 64, 40), new T.ShaderMaterial({ uniforms, vertexShader, transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending, fragmentShader: `
    varying vec3 vN,vP; uniform vec3 uSun; uniform float uFade;
    void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vP); float r=clamp(-dot(N,V),0.,1.); float d=dot(-N,-uSun);
      float a=pow(r*4.2,2.2)*smoothstep(.0,.05,r); a=min(a,1.6)*smoothstep(-.35,.45,d);
      gl_FragColor=vec4(vec3(.20,.48,1.15)*a*uFade,1.); }` }))
  const g = new T.Group(); g.add(ball, halo); g.userData.uniforms = uniforms; g.userData.ball = ball
  ball.rotation.set(.25, 0, .20)
  return g
}
