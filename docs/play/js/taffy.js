// Warm sugar. A physical clearcoat base with four things added: silky strand
// highlights, light that comes through from behind, colour that deepens with
// thickness, and a slice pattern sampled across the skein.
import * as T from '../vendor/three.js'
import { K } from './layout.js'

export class SliceTexture {
  constructor(n = 64) {
    this.n = n
    this.data = new Uint8Array(n * 4)
    this.texture = new T.DataTexture(this.data, n, 1, T.RGBAFormat)
    this.texture.wrapS = T.ClampToEdgeWrapping
    this.texture.magFilter = T.LinearFilter; this.texture.minFilter = T.LinearMipmapLinearFilter
    this.texture.generateMipmaps = true
    this.key = ''
  }
  // colours: a list of linear RGB triples from one side of the skein to the other
  set(colours) {
    if (!colours.length) return
    const key = colours.map(c => c.join()).join('|')
    if (key === this.key) return
    this.key = key
    for (let i = 0; i < this.n; i++) {
      const c = colours[Math.min(colours.length - 1, Math.floor(i / this.n * colours.length))]
      for (let k = 0; k < 3; k++) this.data[i * 4 + k] = Math.round(255 * Math.sqrt(c[k]))
      this.data[i * 4 + 3] = 255
    }
    this.texture.needsUpdate = true
  }
}

export function taffyMaterial(noise, slice) {
  const uniforms = {
    tNoise: { value: noise }, tSlice: { value: slice.texture },
    uFolds: { value: 0 }, uHeat: { value: 0.6 }, uGlint: { value: -1 }, uGlintPower: { value: 0 }, uGloss: { value: 0.5 },
    uBack: { value: new T.Vector3(0.5, 0.35, -1).normalize() }, uBackColor: { value: new T.Color(.95, .92, 1.05) },
    uLamp: { value: new T.Vector3(0, 1, 0) }, uLampColor: { value: new T.Color(3, 2.2, 1.4) }, uReveal: { value: 1 }, uFlash: { value: 0 },
  }
  const m = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0, clearcoat: 0.85, clearcoatRoughness: 0.09, envMapIntensity: 0.75, ior: 1.5 })
  m.userData.uniforms = uniforms
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aRun; attribute vec3 aSkin; varying vec3 vRun; varying vec3 vSkin; varying vec3 vWorld;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      vRun = mat3(viewMatrix)*mat3(modelMatrix)*aRun; vRun /= max(length(vRun),1e-6); vSkin = aSkin; vWorld = (modelMatrix*vec4(transformed,1.)).xyz;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRun; varying vec3 vSkin; varying vec3 vWorld;
      uniform sampler2D tNoise,tSlice; uniform float uFolds,uHeat,uGlint,uGlintPower,uGloss,uReveal,uFlash; uniform vec3 uBack,uBackColor,uLamp,uLampColor;
      vec3 unit(vec3 v){ return v/max(length(v),1e-6); } float strands(vec2 p){
        float n=texture2D(tNoise,p*vec2(.35,1.)).r*.55+texture2D(tNoise,p*vec2(.12,2.3)+.37).g*.45;
        return n; }
      float hair(vec3 t,vec3 v,vec3 l,float shift,vec3 n,float e){
        vec3 q=unit(t+n*shift); float h=dot(q,unit(v+l)); return pow(max(0.,sqrt(max(0.,1.-h*h))),e); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fold=min(uFolds,7.);
        vec3 slice=texture2D(tSlice,vec2(vSkin.y,.5)).rgb; slice*=slice;
        float thick=vSkin.z;
        float cool=1.-smoothstep(.16,.36,uHeat), hot=smoothstep(.66,.92,uHeat);
        // Air folded into sugar makes it paler and more satin; thickness deepens it.
        float air=smoothstep(0.,6.,uFolds);
        vec3 deep=pow(slice,vec3(1.+thick*mix(9.,4.,air)));
        // Every strand is drawn, twice as many after each fold, until they are too
        // fine to see and only the satin is left.
        float many=exp2(min(uFolds,9.)), su=vSkin.y*many, sq=fract(su)*2.-1., sid=floor(su);
        float seen=step(.5,uFolds)*(1.-smoothstep(.30,.75,fwidth(su))), swell=sqrt(max(0.,1.-sq*sq));
        float shade=fract(sin(sid*78.233+3.1)*43758.5);
        float grain=strands(vec2(vSkin.x*.55, vSkin.y*(2.6+fold*1.9)));
        vec3 candy=mix(deep,slice,.35+.3*air);
        candy=mix(candy,vec3(dot(candy,vec3(.33)))*1.1+.05,cool*.35);
        candy*=.86+.24*grain;
        // The gaps between strands are deep and saturated, never black.
        float pale=smoothstep(.30,.62,min(slice.r,slice.g)); candy=mix(candy,mix(slice*slice*.32,slice*slice*slice*vec3(.95,.62,.42),pale),seen*(1.-smoothstep(.12,.72,swell))*.92);
        candy*=1.+seen*(shade-.5)*mix(.16,.34,air); candy=mix(candy,vec3(1.,.93,.88)*dot(candy,vec3(.5)),seen*air*.30*step(.5,fract(sid*.5)));
        candy=mix(vec3(dot(candy,vec3(.3,.5,.2))),candy,1.30)*mix(1.22,1.42,pale); candy=mix(candy,max(candy,vec3(.030,.010,.016)),1.);
        diffuseColor.rgb=clamp(candy,0.,1.);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(mix(.5,.30,uGloss),.17,hot); roughnessFactor=mix(roughnessFactor,.62,cool);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float h=grain*mix(.0012,.0042,smoothstep(0.,4.,uFolds))*(1.-.75*hot);
          h+=cool*.004*step(.62,texture2D(tNoise,vSkin.xy*vec2(1.3,2.)).b);
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
          vec3 r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1);
          vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
          vec3 bent=abs(det)*normal-g; if(dot(bent,bent)>0.) normal=normalize(bent);
          // Each strand is round.
          vec3 across=sign(det)*(dFdx(su)*r1+dFdy(su)*r2); float al=length(across);
          if(al>1e-9) normal=normalize(normal+across/al*sq*(1.05-.35*swell)*seen*mix(.95,.70,air));
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 V=normalize(vViewPosition); vec3 N=normal; vec3 R=unit(vRun-N*dot(vRun,N)*.5);
          vec3 back=normalize((viewMatrix*vec4(uBack,0.)).xyz);
          vec3 toLamp=(viewMatrix*vec4(uLamp,1.)).xyz+vViewPosition; float far=dot(toLamp,toLamp); vec3 L=unit(toLamp);
          vec3 lamp=uLampColor/(1.+far*.42);
          vec3 through=exp(-thick*mix(vec3(5.,12.,13.),vec3(8.,11.,12.),air)*(1.15-slice));
          // Light from behind, carried through the thin parts.
          float carry=pow(clamp(dot(V,-normalize(back+N*.45)),0.,1.),2.4)*2.3+.42*clamp(-dot(N,back)*.5+.5,0.,1.);
          reflectedLight.directDiffuse+=slice*through*carry*uBackColor;
          float carry2=pow(clamp(dot(V,-normalize(L+N*.5)),0.,1.),2.)*1.1+.35*pow(clamp(dot(N,L)*.5+.5,0.,1.),1.5);
          reflectedLight.directDiffuse+=slice*mix(vec3(1.),slice,.5)*through*carry2*lamp*.62;
          // Thin edges fill with light.
          float edge=pow(1.-clamp(dot(N,V),0.,1.),1.9);
          reflectedLight.directDiffuse+=pow(slice,vec3(.62))*edge*(lamp*.34+uBackColor*.42);
          // Sugar this clear is lit from inside.
          totalEmissiveRadiance+=slice*slice*(.16+.26*through)*(lamp*.18+.14);
          // Hot sugar holds a little of the kettle.
          totalEmissiveRadiance+=slice*slice*vec3(1.,.55,.3)*hot*.35*(1.-thick*4.);
          // Two lobes along the strands: a pearly one, and a coloured one under it.
          float jig=(grain-.5)*.55;
          float silk=smoothstep(.5,4.,uFolds)*(1.-cool*.8);
          float s1=hair(R,V,L,jig*.55-.05,N,260.)*2.6+hair(R,V,L,jig-.05,N,60.)*.5+hair(R,V,back,jig,N,90.)*.6;
          float s2=hair(R,V,L,jig+.14,N,18.);
          float ndl=clamp(dot(N,L)*.6+.4,0.,1.);
          vec3 pearl=mix(vec3(1.),.5+.5*cos(6.283*(vec3(0.,.33,.67)+dot(N,V)*1.4+vSkin.x*.6)),.22);
          reflectedLight.directSpecular+=(s1*pearl*1.3+s2*slice*.6)*ndl*lamp*silk*(.35+.65*uGloss);
          float rim=pow(1.-clamp(dot(N,V),0.,1.),3.2);
          reflectedLight.directSpecular+=rim*mix(slice,vec3(1.),.45)*(uBackColor*.42+lamp*.05);
          // The glint runs from the hook to the hands.
          float off=(vSkin.x-uGlint)*8.5, g=exp(-off*off);
          reflectedLight.directSpecular+=g*uGlintPower*(vec3(1.,.95,.86)*(.35+1.2*pow(clamp(dot(N,V),0.,1.),2.)*grain*2.)+slice*.5);
          reflectedLight.directDiffuse+=uFlash*(slice+.25);
        }`)
      .replace('#include <opaque_fragment>', `
        #include <opaque_fragment>`)
  }
  return m
}

export class Skein {
  constructor(engine, which, material) {
    const { SIDES, RINGS, SKIN_STRIDE } = K
    this.engine = engine; this.which = which
    this.count = 2 * RINGS * SIDES
    this.at = engine.claim(this.count * SKIN_STRIDE * 4)
    const index = []
    for (let leg = 0; leg < 2; leg++) for (let r = 0; r < RINGS - 1; r++) for (let k = 0; k < SIDES; k++) {
      const a = (leg * RINGS + r) * SIDES + k, b = (leg * RINGS + r) * SIDES + (k + 1) % SIDES
      index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES)
    }
    const g = this.geometry = new T.BufferGeometry()
    g.setIndex(index)
    this.array = new Float32Array(this.count * SKIN_STRIDE)
    this.buffer = new T.InterleavedBuffer(this.array, SKIN_STRIDE)
    this.buffer.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', new T.InterleavedBufferAttribute(this.buffer, 3, 0))
    g.setAttribute('normal', new T.InterleavedBufferAttribute(this.buffer, 3, 3))
    g.setAttribute('aSkin', new T.InterleavedBufferAttribute(this.buffer, 3, 6))
    g.setAttribute('aRun', new T.InterleavedBufferAttribute(this.buffer, 3, 9))
    this.mesh = new T.Mesh(g, material)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }
  update() {
    const { wasm, game } = this.engine
    const n = wasm.game_skin(game, this.which, this.at, this.array.length)
    this.mesh.visible = n > 0
    if (!n) return
    this.array.set(this.engine.refresh().f32.subarray(this.at / 4, this.at / 4 + this.array.length))
    this.buffer.needsUpdate = true
  }
  // Metres from hook to hands along the skin.
  length() {
    const { x, y } = this.engine.state.skein; let d = 0
    for (let i = 1; i < x.length; i++) d += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1])
    return d
  }
}
