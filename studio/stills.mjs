// Pictures for the site, taken from the running game.
//   node studio/stills.mjs back     the empty shop behind the live taffy, wide and tall
//   node studio/stills.mjs sea      the water at the bottom of the page
//   node studio/stills.mjs shots    screenshots, early to late
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { serve } from '../tools/serve.mjs'
const what = process.argv[2], TMP = process.env.OUT ?? '.work/stills', only = process.argv[3]; mkdirSync(TMP, { recursive: true }); mkdirSync('docs/media', { recursive: true })
const { server, url } = await serve(), b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] })
// The browser writes WebP itself, so nothing else has to be installed.
async function webp(from, to, q = .82, width = 0) {
  const p = await b.newPage(), data = await p.evaluate(async ([src, q, width]) => { const i = new Image(); i.src = src; await i.decode(); const k = width ? width / i.width : 1, c = Object.assign(document.createElement('canvas'), { width: Math.round(i.width * k), height: Math.round(i.height * k) }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', q) }, ['data:image/png;base64,' + readFileSync(from).toString('base64'), q, width])
  writeFileSync(`docs/media/${to}`, Buffer.from(data.split(',')[1], 'base64')); await p.close()
}
async function game([w, h, k = 1], save) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: k })).newPage(); p.on('pageerror', e => console.log(e.message))
  await p.goto(url + 'play/index.html?detail=high'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 })
  await p.evaluate(cells => { const a = window.A = sweetTether; a.manual = true; document.querySelector('#cover').remove(); if (cells) { a.open(cells); a.fresh() } a.settings.captions = false; a.view.calm = true; a.input.read = () => 0; a.view.stage.look.grain = 0; window.go = (n, keys) => { for (let i = 0; i < n; i++) { if (keys) a.input.read = () => { const h = a.s.hands; return h.mode === 1 && h.stretch > .93 && a.wasm.game_glint(a.game) ? 4 : 2 }; a.step(1 / 60) } } }, save ? JSON.parse(readFileSync(`studio/saves/${save}.json`)) : null)
  return p
}
if (what === 'back') for (const [name, size, shot] of [
  ['shop-wide', [1280, 720, 2], { fov: 30, aim: [-.80, 1.86, 0], from: [.03, .04, 1], far: 6.5, cut: true }],
  ['shop-tall', [450, 900, 2.4], { fov: 38, aim: [-.33, 2.55, 0], from: [.06, .05, 1], far: 10, cut: true }]]) {
  const p = await game(size, 'g1start')
  await p.evaluate(shot => { A.ui.foldShop(true); document.querySelector('#game').style.visibility = 'hidden'; const v = A.view, was = v.shots.bind(v); v.shots = () => new Proxy(was(), { get: () => shot }); v.free = { left: 0, right: 0, top: 0, bottom: 0 }; v.layout = () => {}; go(120)
    v.odile.group.visible = false; v.skein.mesh.visible = v.tail.mesh.visible = false; v.machines.lines.mesh.visible = false; if (shot.fov > 35) for (const n of ['table', 'tabletop']) v.room.parts[n].visible = false; v.render() }, shot)
  await p.screenshot({ path: `${TMP}/${name}.png` }); await webp(`${TMP}/${name}.png`, `${name}.webp`, .8); await p.context().close()
}
if (what === 'sea') {
  const p = await game([1440, 900, 1.5], 'home')
  await p.waitForFunction(() => { go(1); return A.view.places.ready }, null, { timeout: 60000 })
  await p.evaluate(shot => { A.ui.foldShop(true); document.querySelector('#game').style.visibility = 'hidden'; document.querySelector('#credits').hidden = true; const v = A.view, was = v.shots.bind(v); v.shots = () => new Proxy(was(), { get: () => shot }); v.layout = () => {}; v.free = { left: 0, right: 0, top: 0, bottom: 0 }; go(30); const P = v.places; P.got.pier.pier.visible = false; P.down.mesh.visible = P.got.bea.group.visible = v.odile.group.visible = v.skein.mesh.visible = v.tail.mesh.visible = false; v.room.parts.hook.visible = false; v.render() }, { fov: 46, aim: [4.4, 5, -14], from: [.1, -.12, 1], far: 14, cut: true })
  await p.screenshot({ path: `${TMP}/sea.png` }); await webp(`${TMP}/sea.png`, 'sea.webp', .74, 1920)
}
if (what === 'bits') { // Things that float about the page, cut out.
  const p = await (await b.newContext({ viewport: { width: 700, height: 700 } })).newPage(); p.on('pageerror', e => console.log(e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text()))
  await p.goto(url + 'studio-blank.html').catch(() => {}); await p.setContent('<style>*{margin:0;background:transparent}</style><canvas id=c style="width:700px;height:700px;display:block"></canvas>')
  await p.evaluate(async root => {
    const [T, { Stage, noiseTexture }, { environment }, { Workshop }, { Comet }, sky] = await Promise.all(['vendor/three.js', 'js/stage.js', 'js/room.js', 'js/materials.js', 'js/comet.js', 'js/sky.js'].map(f => import(root + 'play/' + f)))
    const st = new Stage(document.querySelector('#c'), 'high', true), noise = noiseTexture(), shop = new Workshop(noise), load = f => new T.GLTFLoader().loadAsync(root + 'play/models/' + f + '.glb').then(g => { shop.dress(g.scene); return Object.fromEntries([...g.scene.children].map(c => [c.name, c])) })
    st.look.grain = st.look.vignette = 0; st.scene.environment = environment(st.renderer); st.scene.environmentIntensity = .6
    const sun = new T.DirectionalLight('#fff1dc', 3.4), cool = new T.DirectionalLight('#6f97ff', 1.6); sun.position.set(4, 4, 5); cool.position.set(-4, 2, -3); st.scene.add(sun, cool)
    const moon = await load('moon'), comet = new Comet({ shop, stage: st }, moon, shop); st.scene.add(comet.group)
    Object.assign(comet.tail.material, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })
    const cam = st.camera, at = new T.Vector3(), all = {}
    all.comet = comet.group; for (const [n, o] of [['junk', moon.junk]]) { all[n] = new T.Group(); all[n].add(o); st.scene.add(all[n]) }
    const world = sky.earth(new T.TextureLoader(), root + 'play/art/'); all.earth = new T.Group(); all.earth.add(world); st.scene.add(all.earth); 
    Object.assign(world.children[1].material, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); await new Promise(r => setTimeout(r, 900))
    window.pose = async (n, o) => { for (const k in all) all[k].visible = k === n
      if (n === 'comet') { comet.at.set(0, 0, 0); for (let i = 0; i < 90; i++) { if (o.gulp) { comet.gulp = o.gulp; comet.joy = 1.6 } comet.at.set(0, 0, 0); comet.update(1 / 60, at.set(0, 0, 0), 1, o.hungry, new T.Vector3()) } comet.group.position.set(0, 0, 0); cam.fov = 24; cam.position.set(.1, .05, 6.2); cam.lookAt(-.62, .12, 0) }
      else { const g = all[n]; g.rotation.set(...(o.turn ?? [0, 0, 0])); g.children[0].position.set(0, 0, 0); g.children[0].visible = true; const box = new T.Box3().setFromObject(g), c = box.getCenter(new T.Vector3()), r = box.getSize(new T.Vector3()).length() / 2; cam.fov = 24; cam.position.set(c.x, c.y + r * .5, c.z + r / Math.sin(.21) * .92); cam.lookAt(c) }
      cam.updateProjectionMatrix(); st.render(1.2) }
  }, url)
  for (const [n, o, file, w] of [['comet', { hungry: true }, 'comet-hungry', 520], ['comet', { gulp: .8 }, 'comet-bite', 520], ['comet', {}, 'comet-happy', 520], ['earth', {}, 'earth', 900], ['junk', { turn: [.4, .7, .2] }, 'junk', 300]]) {
    await p.evaluate(([n, o]) => new Promise(r => requestAnimationFrame(async () => { await pose(n, o); r() })), [n, o]); await p.screenshot({ path: `${TMP}/${file}.png`, omitBackground: true }); await webp(`${TMP}/${file}.png`, `${file}.webp`, .85, w)
  }
}
if (what === 'shots') for (const [name, save, o] of [
  ['1-first-pull', null, { secs: .95 }], ['2-the-glint', 'g0end', { secs: 11.9 }], ['3-the-recipe', 'g3start', { secs: 16, shelf: 'kettle' }], ['4-the-brass', 'g2end', { secs: 13 }],
  ['5-outside', 'g3end', { secs: .7, view: 1, job: 2 }], ['6-the-braid', 'g4end', { secs: 9.2 }], ['7-far-out', 'g5end', { secs: 6.2, view: 1 }]].filter(x => !only || x[0].startsWith(only))) {
  const p = await game([1280, 720, 1.5], save)
  await p.evaluate(async o => {
    const a = A, G = a.s; go(2); for (let i = 0; i < 300 && !a.view.places.ready && G.book.grade; i++) { await new Promise(r => setTimeout(r, 25)); go(1) }
    if (o.job) for (let i = 0; i < 60000 && G.job.kind !== o.job; i++) { if (G.job.kind) { a.wasm.game_go(a.game, 1); for (let k = 0; k < 900 && G.job.kind; k++) a.wasm.game_step(a.game, 1 / 20, G.hands.mode === 1 && G.hands.stretch > .93 ? 4 : 2); a.wasm.game_go(a.game, 0) } a.wasm.game_step(a.game, 1 / 20, 0) }
    a.seen = G.signal_count; if (o.view) a.wasm.game_go(a.game, o.view); go(o.secs * 60, true); document.querySelector('#hint').style.display = 'none'
    if (o.shelf) { a.ui.pulling = () => {}; a.ui.foldShop(false); a.ui.open(o.shelf); a.ui.clock = 0; go(48, true); await new Promise(r => setTimeout(r, 700)) } a.view.render()
  }, o)
  await p.screenshot({ path: `${TMP}/${name}.png` }); await webp(`${TMP}/${name}.png`, `${name}.webp`, .84, 1600); await p.context().close()
}
await b.close(); server.close()
