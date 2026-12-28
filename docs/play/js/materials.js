// Made things, not smooth ones. Every surface shares one patch over three's
// physical material: baked occlusion in the vertex alpha, triplanar grain in
// object space, and a rim of light from the window.
import * as T from '../vendor/three.js'

const KINDS = {
  //           kind id, base settings
  linen: [1, { color: '#f7e7cf', roughness: .92, sheen: .5, sheenColor: '#fff2dd', sheenRoughness: .5 }],
  canvas: [1, { color: '#ffffff', roughness: .86, sheen: .7, sheenColor: '#ff9f8c', sheenRoughness: .45 }],
  skirt: [1, { color: '#ffffff', roughness: .86, sheen: .7, sheenColor: '#ff9f8c', sheenRoughness: .45 }],
  quilt: [1, { color: '#ffffff', roughness: .88, sheen: .8, sheenColor: '#ffa794', sheenRoughness: .5 }],
  skin: [2, { color: '#ffffff', roughness: .52, clearcoat: .12, clearcoatRoughness: .45 }],
  hair: [3, { color: '#e2dfe4', roughness: .48 }],
  dark: [3, { color: '#4a2a1c', roughness: .5 }],
  streak2: [3, { color: '#d9d4d2', roughness: .42 }],
  bulb: [0, { color: '#ffd9a0', roughness: .4, emissive: '#ffb45e', emissiveIntensity: 5 }],
  streak: [3, { color: '#f0523f', roughness: .45 }],
  brow: [0, { color: '#17100f', roughness: .7 }],
  eye: [0, { color: '#0c0807', roughness: .08, clearcoat: 1, clearcoatRoughness: .03 }],
  brass: [4, { color: '#e0a548', roughness: .27, metalness: 1 }],
  copper: [4, { color: '#e07a4c', roughness: .25, metalness: 1 }],
  steel: [5, { color: '#a3a6ad', roughness: .34, metalness: 1 }],
  iron: [5, { color: '#55565c', roughness: .55, metalness: .9 }],
  leather: [6, { color: '#3c2017', roughness: .58, clearcoat: .15, clearcoatRoughness: .4 }],
  rubber: [6, { color: '#241510', roughness: .85 }],
  wood: [7, { color: '#7c4a2b', roughness: .62 }],
  enamel: [6, { color: '#ffffff', roughness: .32, clearcoat: .7, clearcoatRoughness: .15 }],
  candy: [8, { color: '#ffffff', roughness: .3, clearcoat: .9, clearcoatRoughness: .12 }],
  dust: [9, { color: '#8d8c90', roughness: 1 }],
  plain: [0, { color: '#ffffff', roughness: .6 }],
}

export class Workshop {
  constructor(noise) {
    this.noise = { value: noise }
    this.rim = { value: new T.Color(.34, .46, .70) }
    this.rimFrom = { value: new T.Vector3(.35, .35, -1).normalize() }
    this.cache = {}
  }
  get(kind, extra = {}, key = kind) {
    if (this.cache[key]) return this.cache[key]
    const [id, base] = KINDS[kind] ?? KINDS.plain
    const m = new T.MeshPhysicalMaterial({ ...base, vertexColors: true, ...extra })
    m.name = key
    this.patch(m, id)
    return this.cache[key] = m
  }
  patch(m, id, more) {
    m.defines = { ...m.defines, CRAFT: id }
    m.customProgramCacheKey = () => 'craft' + id + (more?.key ?? '')
    m.onBeforeCompile = s => {
      s.uniforms.tNoise = this.noise; s.uniforms.uRim = this.rim; s.uniforms.uRimFrom = this.rimFrom
      Object.assign(s.uniforms, more?.uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        varying vec3 vObj; varying vec3 vObjN; varying vec2 vTex; varying vec3 vWorld;
        #if CRAFT==3
        attribute vec3 aTan; varying vec3 vTan;
        #endif`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj=position; vObjN=normal;
        #ifdef CRAFT_UV
        vTex=uv;
        #endif
        #if CRAFT==3
        vTan=normalMatrix*aTan;
        #endif`)
        .replace('#include <fog_vertex>', `#include <fog_vertex>
        #ifdef USE_INSTANCING
        vWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vObj+=instanceMatrix[3].xyz*3.7;
        #else
        vWorld=(modelMatrix*vec4(transformed,1.)).xyz;
        #endif`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vObj; varying vec3 vObjN; varying vec2 vTex; varying vec3 vWorld; uniform sampler2D tNoise; uniform vec3 uRim,uRimFrom;
        vec3 unit(vec3 v){ return v/max(length(v),1e-6); } vec4 tri(float s){ vec3 w=pow(abs(vObjN)+.001,vec3(4.)); w/=w.x+w.y+w.z; return texture2D(tNoise,vObj.zy*s)*w.x+texture2D(tNoise,vObj.xz*s)*w.y+texture2D(tNoise,vObj.xy*s)*w.z; }
        float craftH; float craftAO=1.; vec3 craftT;
        #if CRAFT==3
        varying vec3 vTan;
        #endif`)
        .replace('#include <color_fragment>', `
        #if defined(USE_COLOR_ALPHA)
          diffuseColor.rgb*=vColor.rgb; craftAO=vColor.a;
        #elif defined(USE_COLOR)
          diffuseColor.rgb*=vColor.rgb;
        #endif
        #ifdef CRAFT_STRIPES
          float sv=1.-vTex.y, sw=max(fwidth(sv)*.75,1e-5);
          #define BAND(a,b) (smoothstep(a-sw,a+sw,sv)*(1.-smoothstep(b-sw,b+sw,sv)))
          diffuseColor.rgb=mix(mix(vec3(.60,.085,.095),vec3(.88,.72,.50),BAND(.655,.905)),vec3(.20,.50,.34),BAND(.735,.825));
          // Stitching along each stripe, and down the panels.
          float st=(BAND(.640,.646)+BAND(.914,.920))*step(.35,fract(vTex.x*150.)); diffuseColor.rgb*=1.-.35*st;
        #endif
        vec4 n1=tri(1.7), n2=tri(7.);
        float px=length(fwidth(vObj));
        craftH=0.;
        #if CRAFT==1
          float near=1.-smoothstep(.0006,.0022,px);
          vec3 q=vObj*1500.; float weave=(sin(q.x)*sin(q.y)+sin(q.y+1.)*sin(q.z)+sin(q.z)*sin(q.x))*.33;
          craftH=weave*.00035*near+(n2.r-.5)*.0016+(n1.b-.5)*.004;
          diffuseColor.rgb*=.80+.34*n2.r+.10*(n1.b-.5)+weave*.06*near;
          diffuseColor.rgb=mix(diffuseColor.rgb*diffuseColor.rgb*.9,diffuseColor.rgb,smoothstep(.1,.75,craftAO));
        #elif CRAFT==2
          craftH=(n2.r-.5)*.0010;
          float fr=smoothstep(.70,.80,tri(9.).g)*smoothstep(.35,.65,n1.b);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.50,.46),fr*.7); diffuseColor.rgb*=.93+.14*n1.g;
        #elif CRAFT==3
          float f=texture2D(tNoise,vec2(vTex.x*.55,vTex.y*.10)).r*.55+texture2D(tNoise,vec2(vTex.x*1.3,vTex.y*.16)).g*.45;
          craftH=(f-.5)*.0085; diffuseColor.rgb*=.50+1.0*f; diffuseColor.rgb*=mix(.42,1.,craftAO);
        #elif CRAFT==4
          float worn=smoothstep(.25,.95,craftAO);
          diffuseColor.rgb*=mix(vec3(.50,.35,.22),vec3(1.),worn*(.72+.45*n1.b)); craftH=(n2.r-.5)*.0009+(n1.b-.5)*.0022;
        #elif CRAFT==5
          craftH=(n2.g-.5)*.0006+(n1.b-.5)*.0016; diffuseColor.rgb*=.72+.5*n1.b;
        #elif CRAFT==6
          craftH=(n2.r-.5)*.0014+(tri(22.).g-.5)*.0005; diffuseColor.rgb*=.75+.5*n1.b;
        #elif CRAFT==7
          float ring=texture2D(tNoise,vec2(vObj.y*.5+vObj.x*3.,vObj.z*3.+vObj.x*.4)).a; craftH=(ring-.5)*.002; diffuseColor.rgb*=.55+.8*ring;
        #elif CRAFT==8
          craftH=(n2.r-.5)*.0012; diffuseColor.rgb*=.9+.2*n1.b;
        #elif CRAFT==9
          vec4 n0=tri(.13); float nr=1.-smoothstep(.003,.016,px); craftH=(n1.r-.5)*.022*nr+(n0.b-.5)*.25+(n2.r-.5)*.006*nr; diffuseColor.rgb*=.55+.55*n0.b+.35*(n1.r-.5);
        #endif`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #if CRAFT==4 || CRAFT==5
          roughnessFactor=clamp(roughnessFactor*(.62+.95*n1.b)+.30*(1.-smoothstep(.3,.9,craftAO))+.10*(n2.g-.5),.06,1.);
        #elif CRAFT>0
          roughnessFactor=clamp(roughnessFactor*(.82+.4*n2.g),.05,1.);
        #endif`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #if CRAFT>0
        {
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1);
          vec3 bent=abs(det)*normal-sign(det)*(dFdx(craftH)*r1+dFdy(craftH)*r2)*CRAFT_BUMP; if(dot(bent,bent)>0.) normal=normalize(bent);
          #if CRAFT==3
          craftT=unit(vTan-normal*dot(vTan,normal));
          #endif
        }
        #endif`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          float ao=craftAO; float ao2=mix(ao,1.,.25);
          reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=mix(ao*ao,1.,.1); reflectedLight.directDiffuse*=ao2; reflectedLight.directSpecular*=ao2;
          vec3 V=normalize(vViewPosition); vec3 back=normalize((viewMatrix*vec4(uRimFrom,0.)).xyz);
          float edge=pow(1.-clamp(dot(normal,V),0.,1.),3.)*clamp(dot(normal,back)*.7+.55,0.,1.)*ao;
          #if CRAFT==1 || CRAFT==2 || CRAFT==3 || CRAFT==6 || CRAFT==0
          reflectedLight.directDiffuse+=edge*uRim*(diffuseColor.rgb*.7+.3);
          #endif
          #if CRAFT==2 && NUM_DIR_LIGHTS>0
          // Light bleeds under skin: past the shadow line, and redder.
          vec3 L=directionalLights[0].direction; float w=dot(normal,L);
          reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.32,.20)*directionalLights[0].color*.09*smoothstep(-.55,.15,w)*(1.-smoothstep(.0,.6,w))*ao;
          #endif
          #if CRAFT==2 || CRAFT==3 || CRAFT==0
          // A soft light on faces, from beside whoever is watching.
          float soft=clamp(dot(normal,normalize(vec3(.30,.42,.86)))*.75+.25,0.,1.);
          reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.86,.72)*soft*soft*mix(ao,1.,.4)*FACE_LIGHT;
          #endif
          #if CRAFT==3 && NUM_DIR_LIGHTS>0
          vec3 H=unit(V+directionalLights[0].direction); float th=dot(unit(craftT+normal*(f-.5)*.7),H);
          float th2=dot(unit(craftT+normal*((f-.5)*.7+.16)),H);
          reflectedLight.directSpecular+=ao*directionalLights[0].color*(pow(max(0.,1.-th*th),70.)*.20+pow(max(0.,1.-th2*th2),16.)*.10*diffuseColor.rgb);
          vec3 H2=unit(V+back); float t3=dot(craftT,H2); reflectedLight.directSpecular+=ao*uRim*pow(max(0.,1.-t3*t3),40.)*.16;
          #endif
        }
        ${more?.lights ?? ''}`)
      if (more?.fragment) s.fragmentShader = more.fragment(s.fragmentShader)
      if (more?.vertex) s.vertexShader = more.vertex(s.vertexShader)
    }
    m.defines.CRAFT_BUMP = '1.0'; m.defines.FACE_LIGHT = id === 2 ? '1.15' : '.18'
    if (m.name === 'skirt') { m.defines.CRAFT_STRIPES = ''; m.defines.CRAFT_UV = ''; m.defines.USE_UV = ''; m.customProgramCacheKey = () => 'skirt' }
    if (id === 3) { m.defines.CRAFT_UV = ''; m.defines.USE_UV = '' }
    return m
  }
  // Swap the exporter's placeholder materials for ours, by name.
  dress(root) {
    root.traverse(o => { if (o.isMesh) { o.material = this.get(o.material.name.replace(/\.\d+$/, '')); o.castShadow = o.receiveShadow = true; if (o.material.defines?.CRAFT === 3) runs(o.geometry) } })
    return root
  }
}

// Which way the hair runs: the surface direction along v, averaged per vertex.
function runs(g) {
  if (g.attributes.aTan) return
  const p = g.attributes.position, uv = g.attributes.uv, ix = g.index, out = new Float32Array(p.count * 3)
  for (let t = 0; t < ix.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => ix.getX(t + k))
    const u1 = uv.getX(b) - uv.getX(a), v1 = uv.getY(b) - uv.getY(a), u2 = uv.getX(c) - uv.getX(a), v2 = uv.getY(c) - uv.getY(a)
    const det = u1 * v2 - u2 * v1
    if (Math.abs(det) < 1e-9) continue
    const d = ['getX', 'getY', 'getZ'].map(k => ((p[k](c) - p[k](a)) * u1 - (p[k](b) - p[k](a)) * u2) / det)
    const l = Math.hypot(...d) || 1
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) out[i * 3 + k] += d[k] / l
  }
  g.setAttribute('aTan', new T.BufferAttribute(out, 3))
}
