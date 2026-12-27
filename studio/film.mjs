// The trailer, shot from the running game one frame at a time.
//   node studio/film.mjs still 0.5        one frame of every shot, at that share of its length
//   node studio/film.mjs shoot [n ...]    all shots (or some) to $OUT/shot-n.mp4 and shot-n.json
//   node studio/film.mjs cut              join them, mix the sound, write docs/media
// Narration and music are read from studio/audio, effects from docs/play/sound, saves from studio/saves.
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { serve } from '../tools/serve.mjs'
const OUT = process.env.OUT ?? '.work/film', AUDIO = process.env.AUDIO ?? 'studio/audio', SAVES = process.env.SAVES ?? 'studio/saves', FPS = 60, W = 1920, H = 1080
mkdirSync(OUT, { recursive: true })

// save: where in the game. warm: seconds played before the camera rolls. cam: u goes 0 to 1.
// hud: the real interface is on screen. say: words on the picture. held: a player who only rests.
const inside = (from, to, o = {}) => `u=>{const e=u*u*(3-2*u),m=(a,b)=>a+(b-a)*e,L=(a,b)=>a.map((x,i)=>m(x,b[i]));return {fov:m(${from.fov ?? 30},${to.fov ?? from.fov ?? 30}),aim:L(${JSON.stringify(from.aim)},${JSON.stringify(to.aim ?? from.aim)}),from:L(${JSON.stringify(from.dir)},${JSON.stringify(to.dir ?? from.dir)}),far:m(${from.far},${to.far ?? from.far}),cut:true}}`
export const SHOTS = [
  { name: 'moon', secs: 6.6, save: 'g1start', view: 1, warm: 2, idle: true, cam: inside({ aim: [-1.2, 3.1, -3], dir: [.10, .02, 1], far: 15, fov: 34 }, { aim: [-1.7, 1.9, -2], far: 10.5 }) },
  { name: 'first', secs: 3.4, save: null, warm: .9, cam: inside({ aim: [-.85, 1.32, 0], dir: [.38, .05, 1], far: 3.7, fov: 30 }, { aim: [-1.05, 1.34, 0], far: 3.2 }) },
  { name: 'fold', secs: 6.2, save: 'g0end', warm: 1.2, cam: inside({ aim: [-.15, 1.30, 0], dir: [-.30, .10, 1], far: 3.0, fov: 30 }, { aim: [-.05, 1.36, 0], dir: [-.10, .06, 1], far: 2.55 }) },
  { name: 'rope', secs: 3.4, save: 'g1start', view: 1, warm: 5, cam: inside({ aim: [2.1, 1.0, -1], dir: [-.55, .22, 1], far: 5.2, fov: 34 }, { aim: [2.3, 2.6, -1.4], dir: [-.42, -.10, 1], far: 5.6 }) },
  { name: 'glint', secs: 3.8, save: 'g0end', warm: 9, hud: true, say: 'Pull. Wait for the glint. Throw.' },
  { name: 'stripe', secs: 3.6, save: 'g3start', warm: 14, hud: true, shelf: 'kettle', say: 'Choose what goes in it' },
  { name: 'hooks', secs: 3.4, save: 'g2start', warm: 16, hud: true, say: 'Let the brass join in' },
  { name: 'braid', secs: 4.0, save: 'g4end', warm: 8, cam: inside({ aim: [-1.4, 1.95, -.8], dir: [.55, -.10, 1], far: 3.4, fov: 38 }, { aim: [.3, 1.85, -.8], dir: [.20, -.06, 1], far: 3.5 }) },
  { name: 'comet', secs: 4.4, save: 'g4end', view: 1, warm: 4, eats: 1.2, cam: inside({ aim: [.55, 3.35, -4.4], dir: [-.10, -.10, 1], far: 5.6, fov: 34 }, { aim: [.25, 3.35, -4.4], dir: [-.02, -.08, 1], far: 4.3 }) },
  { name: 'job', secs: 3.6, save: 'g3end', view: 1, job: 2, warm: .25, hud: true, say: 'Look after the rope' },
  { name: 'night', secs: 7.4, save: 'g5start', warm: 10, dark: true, cam: inside({ aim: [-.9, 1.35, 0], dir: [.45, .06, 1], far: 3.3, fov: 30 }, { aim: [-1.0, 1.42, 0], dir: [.62, .03, 1], far: 2.7 }) },
  { name: 'far', secs: 8.0, save: 'g5end', view: 1, warm: 6, cam: inside({ aim: [1.9, 1.3, -1], dir: [-.38, .16, 1], far: 6.4, fov: 36 }, { aim: [2.6, 5.9, -6], dir: [-.12, -.22, 1], far: 7.6 }) },
  { name: 'title', secs: 8.2, save: 'g4end', warm: 5, title: true, cam: inside({ aim: [-.30, 1.62, 0], dir: [.05, .05, 1], far: 5.0, fov: 30 }, { aim: [-.30, 1.66, 0], far: 5.5 }) },
]
const LINES = [['n_one', .9], ['n_two', 10.1], ['n_three', 16.9], ['n_four', 30.7], ['n_five', 42.0], ['n_six', 50.4], ['n_seven', 58.9]]

async function set(b, url, s) {
  const p = await (await b.newContext({ viewport: { width: W / 1.5, height: H / 1.5 }, deviceScaleFactor: 1.5 })).newPage(); p.on('pageerror', e => console.log(s.name, e.message))
  await p.goto(url + 'play/index.html?detail=high'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 })
  await p.evaluate(async ([s, cells]) => {
    const a = window.A = sweetTether, G = a.s; a.manual = true; document.querySelector('#cover').remove(); if (cells) { a.open(cells); a.fresh() }
    document.head.append(Object.assign(document.createElement('style'), { textContent: `body.film #field, body.film #shop { visibility: hidden !important } #hint, #menu, #talk, #pin, #fold { display: none !important }
      #say2 { position: fixed; left: 0; right: 0; bottom: 46px; text-align: center; font: 700 42px Sansita; color: #fff0d2; text-shadow: 0 3px 22px #000c, 0 1px 3px #000; z-index: 90; opacity: 0 }
      #name2 { position: fixed; inset: 0; z-index: 90; text-align: center; color: #fff0d2; text-shadow: 0 6px 40px #000d, 0 2px 5px #000a; opacity: 0 } #name2 b { position: absolute; left: 0; right: 0; top: 72px; font: 700 128px/1 "Sansita Swashed", Sansita } #name2 i { position: absolute; left: 0; right: 0; bottom: 52px; font: 700 35px Sansita; font-style: normal }` }))
    document.body.insertAdjacentHTML('beforeend', `<div id="say2">${s.say ?? ''}</div><div id="name2"><b>Sweet Tether</b><i>Play it free, in your browser</i></div>`)
    document.body.classList.toggle('film', !s.hud); await document.fonts.load('700 100px "Sansita Swashed"').catch(() => {})
    a.view.calm = true; a.settings.captions = false; let late = 0
    a.input.read = () => { const h = G.hands; if (s.idle) return 0; return h.mode === 1 && h.stretch > .93 && a.wasm.game_glint(a.game) && ++late > 5 ? (late = 0, 4) : 2 }
    // Write down every sound the game asks for, instead of playing it.
    window.heard = []; window.T0 = null
    a.sound.play = (name, o = {}) => { if (T0 !== null) heard.push([+(clock - T0).toFixed(3), name, o.gain ?? 1, o.rate ?? 1, o.pan ?? 0, o.wait ?? 0]) }; a.sound.loop = a.sound.music = () => {}; a.sound.say = async () => 0; a.radio.play = () => {}
    window.clock = 0; window.go = n => { for (let i = 0; i < n; i++) { clock += 1 / 60; a.step(1 / 60) } }
    go(2); for (let i = 0; i < 400 && !a.view.places.ready && (s.view || G.book.grade); i++) { await new Promise(r => setTimeout(r, 25)); go(1) }
    if (s.dark) { for (let i = 0; i < 9000 && a.wasm.game_shade(a.game) < .5; i++) a.wasm.game_step(a.game, 1 / 60, 2) }
    if (s.view) a.wasm.game_go(a.game, s.view)
    if (s.job) { a.wasm.game_go(a.game, 0); for (let i = 0; i < 60000 && G.job.kind !== s.job; i++) { if (G.job.kind) { a.wasm.game_go(a.game, 1); for (let k = 0; k < 900 && G.job.kind; k++) a.wasm.game_step(a.game, 1 / 20, G.hands.mode === 1 && G.hands.stretch > .93 ? 4 : 2); a.wasm.game_go(a.game, 0) } a.wasm.game_step(a.game, 1 / 20, 0) } a.seen = G.signal_count; a.wasm.game_go(a.game, 1) }
    go(Math.round(s.warm * 60)); if (s.shelf) { a.ui.pulling = () => {}; a.ui.foldShop(false); a.ui.open(s.shelf); a.ui.clock = 0; go(50) }
    if (s.cam) { const cam = eval(s.cam), was = a.view.shots.bind(a.view); a.view.shots = () => { const shot = cam(Math.min(1, window.U ?? 0)); return new Proxy(was(), { get: () => shot }) } }
    T0 = clock; go(1)
  }, [s, s.save ? JSON.parse(readFileSync(`${SAVES}/${s.save}.json`)) : null])
  return p
}
const draw = (p, u, n, s) => p.evaluate(([u, n, t, s]) => {
  window.U = u; if (s.eats && !window.ate && t >= s.eats) { window.ate = true; A.view.places.got.comet.feed(true); heard.push([t, 'munch1', 1, 1, 0, .1], [t, 'munch2', 1, 1, 0, .55], [t, 'coo', .9, 1, 0, 1.1]) } go(n); const k = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
  document.querySelector('#say2').style.opacity = s.say ? k(.2, .5, t) * (1 - k(s.secs - .3, s.secs, t)) : 0
  if (s.title) { document.querySelector('#name2').style.opacity = k(.3, 1.1, t); document.querySelector('#name2 i').style.opacity = k(2.6, 3.4, t) }
  A.view.render()
}, [u, n, u * s.secs, s])
const pick = process.argv.slice(3).map(Number), what = process.argv[2]
if (what === 'still' || what === 'shoot') {
  const { server, url } = await serve(), b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] })
  const list = SHOTS.map((s, i) => [i, s]).filter(([i]) => what === 'still' ? !process.env.ONLY || process.env.ONLY.split(',').includes(String(i)) : !pick.length || pick.includes(i))
  for (const [i, s] of list) {
    const p = await set(b, url, s), n = Math.round(s.secs * FPS)
    if (what === 'still') { const u = pick[0] ?? .5; await draw(p, u, Math.max(1, Math.round(u * n)), s); await p.screenshot({ path: `${OUT}/still-${String(i).padStart(2, 0)}.jpg`, type: 'jpeg', quality: 88 }) }
    else {
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p', `${OUT}/shot-${i}.mp4`].map(String), { stdio: ['pipe', 'inherit', 'inherit'] })
      for (let f = 0; f < n; f++) { await draw(p, f / n, 1, s); if (!ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 95 }))) await new Promise(r => ff.stdin.once('drain', r)) }
      ff.stdin.end(); await new Promise(r => ff.on('close', r)); writeFileSync(`${OUT}/shot-${i}.json`, JSON.stringify(await p.evaluate(() => heard))); console.log('shot', i, s.name)
    }
    await p.context().close()
  }
  await b.close(); server.close()
}
if (what === 'cut') await (await import('./mix.mjs')).cut({ SHOTS, LINES, OUT, AUDIO, FPS })
