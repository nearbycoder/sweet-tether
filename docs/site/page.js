// The page: a climb down the rope, from the Moon to the sea.
const $ = q => document.querySelector(q), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const FAR = 384400, KEY = 'sweet-tether'
const sound = (name, volume = .5) => { const a = new Audio(`play/sound/${name}.mp3`); a.volume = volume; return a.play().then(() => a).catch(() => null) }
let noteTimer; const note = text => { const n = $('#note'); n.textContent = text; n.classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('on'), 3800) }
const long = m => m < 1000 ? `${m.toFixed(m < 10 ? 1 : 0)} m` : `${(m / 1000).toFixed(m < 1e5 ? 2 : 0)} km`

// ---- The rope, and the stars behind it ---------------------------------------
const sky = $('#sky'), x2 = sky.getContext('2d')
const FLAVOURS = [['Strawberry, cream and mint', '#f07a70', '#fff0d2', '#8be0b4'], ['Liquorice and lemon', '#40303a', '#ffe08a', '#fff0d2'], ['Violet and cream', '#a688ea', '#fff0d2', '#f5b8d6'], ['Mint and chilli', '#8be0b4', '#ec4a35', '#fff0d2']]
let W = 0, H = 0, D = 1, ropeX = 0, wide = 46, tile, flavour = 0, stars = []
// One full twist of three round strands, worked out pixel by pixel.
function twist() {
  const w = Math.round(wide * D), P = Math.round(wide * 3.1 * D), c = document.createElement('canvas'); c.width = w; c.height = P
  const g = c.getContext('2d'), im = g.createImageData(w, P), R = w / 2, r = R * .56, off = R * .43, col = FLAVOURS[flavour].slice(1).map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255))
  for (let y = 0; y < P; y++) for (let x = 0; x < w; x++) {
    let best = -1e9, k = -1, u = 0; const px = x + .5 - R
    for (let i = 0; i < 3; i++) { const a = y / P * 6.2832 + i * 2.0944, d = (px - Math.sin(a) * off) / r; if (Math.abs(d) >= 1) continue; const z = Math.cos(a) * off + Math.sqrt(1 - d * d) * r; if (z > best) { best = z; k = i; u = d } }
    if (k < 0) continue
    const slope = Math.cos(y / P * 6.2832 + k * 2.0944) * off * 6.2832 / P, v = u + slope * .2, nz = Math.sqrt(Math.max(0, 1 - u * u)), at = (y * w + x) * 4
    const fine = .9 + .1 * Math.sin((u * 9 + k * 2) * 2.4), light = (.30 + .62 * clamp(nz * .75 - v * .55)) * fine * (.62 + .38 * clamp(best / (R * .9))), shine = Math.exp(-((v + .42) ** 2) * 42) * .62 + Math.exp(-((v - .62) ** 2) * 60) * .16
    for (let j = 0; j < 3; j++) im.data[at + j] = 255 * clamp((col[k][j] * light + shine * (.6 + .4 * col[k][j])) ** .92)
    im.data[at + 3] = 255 * clamp((1 - Math.abs(u)) * r * .9)
  }
  g.putImageData(im, 0, 0); tile = c
}
function size() {
  D = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = sky.clientHeight || innerHeight; sky.width = W * D; sky.height = H * D
  ropeX = W > 860 ? document.documentElement.clientWidth / 2 : 22; wide = W > 860 ? 46 : 22; twist()
  let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647
  stars = Array.from({ length: Math.round(W * H / 9000) }, () => [r() * W, r() * H * 1.4, .4 + r() ** 5 * 1.7, .05 + r() * .16, .35 + r() * .65])
}
const tug = { y: 0, d: 0, v: 0, held: false, count: 0 }
let wind = 0, lastScroll = scrollY, top = 0, end = 0, time = 0
const sway = y => 7 * Math.sin(y * .0021 + time * .35) * (W > 860 ? 1 : .3) + wind * Math.sin(y * .006) + tug.d * Math.exp(-(((y - tug.y) / 260) ** 2))
function draw() {
  const y0 = scrollY, down = clamp(y0 / Math.max(1, end - H))
  x2.setTransform(D, 0, 0, D, 0, 0); x2.clearRect(0, 0, W, H)
  const night = 1 - clamp((down - .55) / .5) * .75
  if (y0 > top * .3) for (const [x, y, r, k, a] of stars) { const q = ((y - y0 * k) % (H * 1.4) + H * 1.4) % (H * 1.4); x2.globalAlpha = a * night * clamp((y0 - top * .3) / 300); x2.fillStyle = '#fff4e4'; x2.beginPath(); x2.arc(x, q, r, 0, 7); x2.fill() }
  // It comes out of the shop and goes into the sea.
  const from = Math.max(0, top - 90 - y0), to = Math.min(H, end + innerHeight * .74 - y0), step = 3, P = tile.height
  for (let y = from; y < to; y += step) {
    const p = y + y0, q = Math.floor(p * D) % P, h = Math.min(step * D, P - q), a = clamp((p - top + 90) / 110) * clamp((end + innerHeight * .74 - p) / 60)
    x2.globalAlpha = a; x2.drawImage(tile, 0, q, tile.width, h, ropeX - wide / 2 + sway(p), y, wide, h / D + .4)
    if (h < step * D) x2.drawImage(tile, 0, 0, tile.width, step * D - h, ropeX - wide / 2 + sway(p), y + h / D, wide, step - h / D + .4)
  }
  x2.globalAlpha = 1
}
const mark = $('#mark'), km = $('#mark b')
function measure() { top = $('#top').offsetHeight; end = $('footer').offsetTop; size() }
measure(); addEventListener('resize', () => { measure(); live?.frame() }); addEventListener('load', measure); new ResizeObserver(() => { top = $('#top').offsetHeight; end = $('footer').offsetTop }).observe($('main'))
function scrolled() {
  const s = scrollY, k = clamp((s - top * .35) / Math.max(1, end + $('footer').offsetHeight - innerHeight - top * .35)), left = Math.round(FAR * (1 - k)); km.textContent = left.toLocaleString('en') + ' km'
  mark.lastElementChild.textContent = left ? 'to go' : 'to go. Mind the water.'; mark.classList.toggle('on', s > top * .55)
  if (W > 860) { // Keep the tag on whichever side of the rope is empty, and away over anything that spans it.
    const y = innerHeight / 2; let side = '', full = false
    for (const e of document.querySelectorAll('main > section')) { const r = e.getBoundingClientRect(); if (r.top - 50 < y && r.bottom + 50 > y) { full = e.classList.contains('wide'); side = e.classList.contains('right') ? 'flip' : '' } }
    if (full) mark.classList.remove('on'); else mark.classList.toggle('flip', side === 'flip')
  }
}
addEventListener('scroll', scrolled, { passive: true }); scrolled()

// The rope can be pulled about, and it doesn't always stay the same flavour.
const onRope = e => e.pageY > top && e.pageY < end + innerHeight * .7 && Math.abs(e.clientX - ropeX - sway(e.pageY)) < (W > 860 ? 34 : 20) && !e.target.closest('a,button,video,summary,.wide')
function twang(flip) { tug.held = false; tug.count++; document.body.style.cursor = ''; if (flip) { flavour = (flavour + 1) % FLAVOURS.length; twist(); note(FLAVOURS[flavour][0]); sound('slap' + (1 + tug.count % 4), .5) } }
addEventListener('pointerdown', e => { if (e.button || !onRope(e)) return; tug.y = e.pageY; if (e.pointerType === 'touch') { tug.v = 900; if (tug.count % 3 === 2) twang(true); else tug.count++; return } tug.held = true; document.body.style.cursor = 'grabbing'; e.preventDefault() })
addEventListener('pointermove', e => { if (tug.held) { tug.d = Math.sign(e.clientX - ropeX) * Math.min(300, Math.abs(e.clientX - ropeX)) * .9; tug.y += (e.pageY - tug.y) * .2; tug.v = 0 } else if (e.pointerType === 'mouse') document.body.style.cursor = onRope(e) ? 'grab' : '' })
addEventListener('pointerup', () => { if (tug.held) twang(Math.abs(tug.d) > 110) })

// ---- The taffy ---------------------------------------------------------------
let live = null, folds = 0, best = 0
const pulled = $('#pulled')
const tell = (what, v) => {
  if (what === 'hold' && !folds) pulled.textContent = 'Wait for the glint, then let go.'
  if (what === 'fold') { folds++; best = Math.max(best, v); pulled.textContent = `${2 ** v} strands` }
  if (what === 'crack') pulled.textContent = 'It went cold. Another lump is on its way.'
  if (what === 'snap') pulled.textContent = `That's ${long(v)} of rope. It goes with you when you press Play.`
}
import('./hero.js').then(m => m.hero($('#taffy'), $('#pad'), tell)).then(h => { live = h; $('#taffy').classList.add('on'); window.live = h; h.tick(1 / 60) }).catch(e => { console.warn('The live taffy could not start:', e.message); pulled.textContent = ''; $('#pad').remove() })
let kept = null; try { kept = localStorage.getItem(KEY) } catch {}
if (kept) for (const a of document.querySelectorAll('[data-play]')) a.textContent = 'Carry on pulling'
for (const a of document.querySelectorAll('[data-play]')) a.addEventListener('click', () => { try { const cells = !localStorage.getItem(KEY) && live?.save(); if (cells) localStorage.setItem(KEY, JSON.stringify({ cells, at: Date.now() })) } catch {} })

let last = 0
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden || window.still) return
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; time += calm ? 0 : dt
  if (live && scrollY < top * .92) live.tick(dt)
  const v = clamp((scrollY - lastScroll) * .5, -26, 26); lastScroll = scrollY; wind += ((calm ? 0 : v) - wind) * Math.min(1, dt * 5)
  if (!tug.held) for (let i = 0; i < 4; i++) { tug.v += (-tug.d * 420 - tug.v * 5) * dt / 4; tug.d += tug.v * dt / 4 }
  if (scrollY > top * .1) draw(); else x2.clearRect(0, 0, W * D, H * D)
}
requestAnimationFrame(frame)

// ---- Along the way -----------------------------------------------------------
const film = $('#film'); document.querySelector('[data-watch]').addEventListener('click', () => film.play().catch(() => {}))
const h1 = $('h1'), word = h1.textContent; h1.setAttribute('aria-label', word); h1.innerHTML = word.split(' ').map(w => `<span aria-hidden="true" style="white-space:nowrap">${[...w].map(c => `<span>${c}</span>`).join('')}</span>`).join(' ')
const letters = [...h1.querySelectorAll('span span')]; h1.addEventListener('pointermove', e => letters.forEach(l => { const r = l.getBoundingClientRect(), k = Math.exp(-(((e.clientX - r.x - r.width / 2) / 90) ** 2)); l.style.setProperty('--w', 700 + 200 * k | 0); l.style.setProperty('--y', -9 * k + 'px') })); h1.addEventListener('pointerleave', () => letters.forEach(l => l.removeAttribute('style')))

const comet = $('#comet'), face = n => comet.firstElementChild.src = `media/comet-${n}.webp`; let fed = 0
for (const n of ['bite', 'happy']) comet.addEventListener('pointerenter', () => { new Image().src = `media/comet-${n}.webp` }, { once: true })
comet.addEventListener('click', () => { fed++; face('bite'); comet.classList.add('bite'); sound('munch' + (1 + fed % 2), .6); setTimeout(() => { comet.classList.remove('bite'); face('happy'); if (fed % 3 === 0) sound('coo', .5) }, 480); note(['It liked that.', 'It would like another.', 'It has decided you are friends.', 'That was somebody’s breakfast.', 'It is now slightly rounder.'][Math.min(4, fed - 1)]); if (fed > 4) comet.style.scale = Math.min(1.5, 1 + (fed - 4) * .05); clearTimeout(comet.t); comet.t = setTimeout(() => face('hungry'), 6000) })
$('#junk').addEventListener('click', e => { e.currentTarget.classList.add('sold'); e.currentTarget.disabled = true; sound('ping1', .4); note('Sold. Somebody will want it.') })

const LAG = 1280, wait = ms => new Promise(r => setTimeout(r, ms)), TALK = [['b_knock', 'Bea', 'Knock knock.'], ['o_who', 'Odile', 'Who’s there?'], ['b_supposed', 'Bea', 'You’re supposed to say, who’s there.'], ['o_did', 'Odile', 'I did. It’s the Moon, Bea. Give it a second.']]
$('#hello').addEventListener('click', async e => {
  const b = e.currentTarget, dot = $('#dot'), said = $('#said'); if (b.disabled) return; b.disabled = true; sound('radioon', .4)
  for (const [i, [id, who, words]] of TALK.entries()) {
    if (i) { const up = who === 'Odile'; dot.style.opacity = 1; dot.animate([{ left: up ? '0%' : '100%' }, { left: up ? '100%' : '0%' }], { duration: LAG, fill: 'forwards' }); await wait(LAG); dot.style.opacity = 0 }
    said.innerHTML = `<b class="${who[0].toLowerCase()}">${who}</b>`; said.append(words); const a = await sound(id, .9); await (a ? new Promise(r => { a.onended = r; setTimeout(r, 6000) }) : wait(1600))
  }
  sound('radiooff', .3); b.disabled = false
})
// Dad said everything needs it.
let typed = ''; addEventListener('keydown', e => { if (e.key.length !== 1) return; typed = (typed + e.key.toLowerCase()).slice(-4); if (typed !== 'salt') return; typed = ''; sound('o_salt', .9); note('Dad said everything needs salt.'); if (!calm) for (let i = 0; i < 90; i++) { const s = document.createElement('i'); s.style.cssText = `position:fixed;z-index:40;pointer-events:none;top:-10px;left:${Math.random() * 100}vw;width:5px;height:5px;background:#fff;rotate:${Math.random() * 90}deg`; document.body.append(s); s.animate([{ transform: 'none' }, { transform: `translate(${Math.random() * 60 - 30}px, 110vh) rotate(500deg)` }], { duration: 1300 + Math.random() * 1500, delay: Math.random() * 900, easing: 'ease-in' }).onfinish = () => s.remove() } })
console.log('%cSweet Tether', 'font: 700 34px Georgia; color: #e4573f', '\nYou are 384,400 km from the bottom of this page. The rope can be pulled. The kettle could use some salt.')
