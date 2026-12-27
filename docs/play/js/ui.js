// The page around the picture: counters, shelves, recipe, menus and messages.
import { K } from './engine.js'
import { ITEMS, SHELVES } from './shelves.js'
import { FLAVOURS, REACTIONS, GRADES, JOBS, TRIALS } from './script.js'
import { css, COLOURS } from './colours.js'

const $ = s => document.querySelector(s)
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k in e ? e[k] = props[k] : e.setAttribute(k, props[k]); e.append(...kids); return e }

// Lengths, always in real metres and kilometres.
export function length(m, short) {
  if (!(m > 0)) return '0 m'
  if (m < 10) return m.toFixed(1) + ' m'
  if (m < 1000) return Math.floor(m) + ' m'
  const km = m / 1000
  if (km < 10) return km.toFixed(2) + ' km'
  if (km < 100) return km.toFixed(1) + ' km'
  if (km < 1e6) return Math.floor(km).toLocaleString('en') + ' km'
  for (const [n, w] of [[1e18, 'quintillion'], [1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (km >= n) return (km / n < 100 ? (km / n).toFixed(km / n < 10 ? 2 : 1) : Math.floor(km / n)) + (short ? ' ' + { quintillion: 'Qi', quadrillion: 'Qa', trillion: 'T', billion: 'B', million: 'M' }[w] : ' ' + w) + ' km'
  return ''
}
export const count = n => n < 1e6 ? Math.floor(n).toLocaleString('en') : (n / 1e6).toFixed(2) + ' million'

const icon = {
  hands: '<path d="M7 11V6.5a1.5 1.5 0 013 0V10m0-1V4.8a1.5 1.5 0 013 0V10m0-.6V6a1.5 1.5 0 013 0v6m0-2a1.5 1.5 0 013 0v4.5C19 18.5 16.500 21 13 21c-3 0-4.600-1.300-6-3.500L4.300 13.200c-.8-1.500 1-2.500 2-1.400L7 12.700"/>',
  kettle: '<path d="M4 9h16l-1.200 8.500A3 3 0 0115.800 20H8.200a3 3 0 01-3-2.500zM2.500 9h19M9 5.500c0-1 1-1 1-2.200M14 5.500c0-1 1-1 1-2.200"/>',
  brass: '<path d="M12 3v9a4 4 0 104 4v-1.500M9.500 3h5"/><circle cx="12" cy="6.500" r=".6"/>',
  rope: '<path d="M8 3c0 3 8 3 8 6s-8 3-8 6 8 3 8 6M16 3c0 3-8 3-8 6s8 3 8 6-8 3-8 6"/>',
  ends: '<path d="M2 12h5c3 0 3-5 6-5s4 2.500 4 5-1 5-4 5-3-5-6-5M22 12h-5"/>',
  master: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>',
  orders: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  flame: '<path d="M12 3c1 4 5 5.500 5 10a5 5 0 01-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.500 2C11 9 10.500 6 12 3z"/>',
  hatch: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.500"/><path d="M12 9.500v5M9.500 12h5"/>',
  comet: '<circle cx="8" cy="16" r="4.500"/><path d="M11 12L20 4M13 15l7-5M9 11l4-7"/>',
  sound: '<path d="M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 010 6"/>',
}
export const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${icon[n]}</svg>`
const num = (a, b, c) => Math.min(c, Math.max(b, a))

export class UI {
  constructor(app) {
    this.app = app; const { engine } = app
    this.e = engine; this.s = engine.state; this.w = engine.wasm; this.g = engine.game
    this.shelf = 'hands'; this.key = ''; this.floatList = []; this.clock = 0; this.hintAt = ''; this.seenHint = {}
    $('#menu').onclick = () => this.menu()
    $('#fold').onclick = () => { this.foldShop(true); $('#pull').focus({ preventScroll: true }) }
    $('#shelves').onclick = () => { app.sound.unlock(); this.foldShop(false); this.best() }
    $('#pin').onclick = () => { app.settings.pin = !app.settings.pin; this.pin(); app.save() }
    document.body.classList.add('folded')
    $('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.open(b.dataset.id) })
    $('#goods').addEventListener('click', e => this.click(e)); $('#ranks').addEventListener('click', e => this.click(e))
    $('#acts').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.act(b.dataset.act) })
    $('#box').addEventListener('close', () => { this.app.pause(false); $('#pull').focus({ preventScroll: true }) })
    $('#box').addEventListener('click', e => { if (e.target === e.currentTarget) this.close(); if (e.target.closest('.close')) this.close() })
    // Scrolling the shelves with a wheel or a finger never moves the taffy.
    $('#shop').addEventListener('wheel', e => e.stopPropagation(), { passive: true })
    addEventListener('resize', () => this.measure()); this.measure()
  }
  measure() {
    const shop = $('#shop').getBoundingClientRect(), side = shop.height > innerHeight * .9, hidden = document.body.classList.contains('alone')
    this.tucked = document.body.classList.contains('folded')
    this.app.view.layout(hidden || this.tucked ? { right: 0, bottom: 0 } : side ? { right: shop.width, bottom: 0 } : { right: 0, bottom: shop.height })
    if (this.tucked && !side) this.app.view.layout({ right: 0, bottom: 0 })
  }
  foldShop(on = !document.body.classList.contains('folded')) {
    if (on === document.body.classList.contains('folded')) return
    if (on && $('#shop').contains(document.activeElement)) $('#pull').focus({ preventScroll: true })
    document.body.classList.toggle('folded', on); $('#floats').replaceChildren(); $('#shelves').setAttribute('aria-expanded', !on); this.clock = 0; this.measure()
  }
  pin() { $('#pin').setAttribute('aria-pressed', !!this.app.settings.pin) }
  // Open on a shelf where there is something to buy.
  best() { const t = this.tabs().find(t => t.id !== 'master' && this.can?.[t.id]); if (t && !this.can?.[this.shelf]) this.open(t.id) }
  // Starting to pull puts the shelves away, unless they are pinned.
  pulling() { if (!this.app.settings.pin && !document.body.classList.contains('folded')) this.foldShop(true) }
  // Shelves -----------------------------------------------------------------
  tabs() {
    const S = this.s, offers = id => { const at = SHELVES.find(x => x.id === id), next = SHELVES[SHELVES.indexOf(at) + 1]?.from ?? ITEMS.length; return Array.from({ length: next - at.from }, (_, i) => at.from + i) }
    this.groups = Object.fromEntries(SHELVES.map(x => [x.id, offers(x.id)]))
    const list = SHELVES.filter(x => this.groups[x.id].some(i => this.w.game_offer(this.g, i) > 1)).map(x => ({ id: x.id, name: x.id === 'master' ? 'Masters' : x.name }))
    if (S.book.phase === K.HOME) list.push({ id: 'orders', name: 'Orders' })
    return list
  }
  offer(i) { return this.w.game_offer(this.g, i) }
  open(id) { this.shelf = id; this.key = ''; this.refresh(); $('#goods').scrollTop = 0 }
  tab(n) { const t = this.tabs()[n]; if (t) { this.foldShop(false); this.open(t.id); this.enter() } }
  turn(by) { const t = this.tabs(), i = t.findIndex(x => x.id === this.shelf); this.open(t[(i + by + t.length) % t.length].id); this.enter() }
  enter() { this.foldShop(false); this.best(); ($('#goods .card.can[data-buy]:not(.on)') ?? $('#ranks .can') ?? $('#goods button') ?? $('#tabs [aria-selected=true]'))?.focus() }
  busy() { const a = document.activeElement; return !!$('dialog[open]') || (a && a !== document.body && a.id !== 'pull') }
  back() { if ($('dialog[open]')) this.close(); else $('#pull').focus() }
  // Move the focus to the nearest control in a direction.
  arrow(code) {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[code]; if (!d) return false
    const root = $('dialog[open]') ?? document, a = document.activeElement
    if (/^(range|select-one)$/.test(a?.type) && d[0]) { if (a.type === 'range') { a.stepUp(d[0] * 5); a.dispatchEvent(new Event('input', { bubbles: true })) } else { a.selectedIndex = num(a.selectedIndex + d[0], 0, a.options.length - 1); a.dispatchEvent(new Event('change', { bubbles: true })) } return true }
    const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; let best, score = 1e9
    for (const b of root.querySelectorAll('button:not(:disabled), input, select, a[href], summary, textarea')) {
      const q = b.getBoundingClientRect(); if (b === a || !q.width || b.closest('[hidden]')) continue
      const dx = q.left + q.width / 2 - x, dy = q.top + q.height / 2 - y, go = dx * d[0] + dy * d[1], off = Math.abs(dx * d[1]) + Math.abs(dy * d[0])
      if (go < 6) continue
      const k = go + off * 2.2; if (k < score) { score = k; best = b }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }) }
    return true
  }
  // `mate`: shown beside the rest of its card, even if its own shelf has not got that far.
  card(i, mate) {
    let o = this.offer(i); const it = ITEMS[i]; if (mate && !o) o = this.s.book.grade >= this.w.game_grade(i) ? K.OFFERED : K.TEASED; if (!o) return ''
    if (o === K.TEASED) return `<div class="card later" data-tease="${i}"><span class="name">${it.name}</span><span class="tag"></span><span class="about">Needs ${GRADES[this.w.game_grade(i)].name} sugar.</span></div>`
    const master = i >= K.MASTER_AT, own = o === K.FITTED || o === K.AWAY
    const tag = o === K.FITTED ? 'Fitted' : o === K.AWAY ? 'Swap in' : master ? 'Choose' : length(this.w.game_cost(this.g, i), true)
    const gain = o === K.FITTED ? 0 : this.w.game_preview(this.g, i)
    return `<button class="card ${o === K.FITTED ? 'on' : o === K.AWAY || master ? 'can' : ''}" data-buy="${i}" ${o === K.FITTED ? 'aria-pressed="true"' : ''}><span class="name">${mate ? `<i class="from">${svg(SHELVES.findLast(x => x.from <= i).id)}</i>` : ''}${it.name}</span><span class="tag">${tag}</span><span class="about">${esc(it.about)}</span>${gain > 1.02 || (own && gain && gain < .98) ? `<span class="gain">${gain > 1 ? '+' : '−'}${Math.abs(gain * 100 - 100).toFixed(0)}% taffy a minute</span>` : ''}<i class="need"></i></button>`
  }
  goods() {
    const id = this.shelf, S = this.s
    if (id === 'orders') return this.orders()
    const list = this.groups[id], out = []
    if (id === 'kettle' && S.book.grade >= 1) out.push(this.recipe())
    if (id === 'master') {
      for (let k = 0; k < 3; k++) { const c = [0, 1, 2].map(j => K.MASTER_AT + k * 3 + j); if (this.offer(c[0])) out.push(`<div class="pair"><p>${['For hands, slice or hooks', 'A second secret', 'The last page'][k]}. One at a time, swap freely.</p>${c.map(i => this.card(i)).join('')}</div>`) }
      return out.join('')
    }
    const done = new Set(), pairs = [], next = []
    for (const i of list) {
      if (done.has(i)) continue
      // Things that share a card stay together, whichever shelf they came from.
      const r = [0, 1].map(n => this.w.game_rival(i, n)).filter(x => x !== K.EMPTY), o = this.offer(i)
      if (r.length) {
        const all = [i, ...r].sort((a, b) => a - b); all.forEach(x => done.add(x)); if (!o) continue
        if (o === K.TEASED) { const names = all.map(x => ITEMS[x].name); next.push(`<div class="card later"><span class="name">${names.slice(0, -1).join(', ')} or ${names.at(-1)}</span><span class="tag"></span><span class="about">A choice. Needs ${GRADES[this.w.game_grade(i)].name} sugar.</span></div>`); continue }
        const had = o >= K.FITTED, html = all.map(x => this.card(x, true)).join('')
        ;(had ? pairs : next).push(`<div class="pair"><p>${had ? 'Swap whenever you like' : `One of these ${all.length === 3 ? 'three' : 'two'}, for ${length(this.w.game_cost(this.g, i), true)}. Swapping later is free`}</p>${html}</div>`)
      }
      else if (o && o !== K.FITTED) next.push(this.card(i))
    }
    out.push(...next)
    if (!next.length) out.push(`<p class="shelf">${S.book.grade < 6 ? 'Nothing more here until the sugar is hotter.' : 'This shelf is empty. You bought the lot.'}</p>`)
    out.push(...pairs)
    const had = list.filter(i => this.offer(i) === K.FITTED && this.w.game_rival(i, 0) === K.EMPTY)
    if (had.length) out.push(`<details ${this.showHad ? 'open' : ''}><summary>${had.length} fitted</summary><div class="had">${had.map(i => `<div><b>${ITEMS[i].name}.</b> ${esc(ITEMS[i].about)}</div>`).join('')}</div></details>`)
    return out.join('')
  }
  recipe() {
    const S = this.s, r = S.book.recipe, slots = S.tune.slots, name = f => f < 8 ? FLAVOURS[f].name : 'Empty'
    const pick = (slot, f) => `<button class="pick" data-slot="${slot}"><i class="dot" style="background:${f < 8 ? css(f) : 'none'}"></i><span><small>${slot ? 'Stripe ' + slot : 'The taffy'}</small>${name(f)}</span></button>`
    let rows = `<div class="slot">${pick(0, r.base)}</div>`
    for (let i = 0; i < slots; i++) rows += `<div class="slot">${pick(i + 1, r.stripes[i])}${r.stripes[i] < 8 ? `<div class="step" role="group" aria-label="Fold it in at"><button data-fold="${i}" data-by="-1" aria-label="Earlier">−</button><span>fold <b>${r.folds[i]}</b></span><button data-fold="${i}" data-by="1" aria-label="Later">+</button></div>` : ''}</div>`
    return `<section class="recipe" aria-label="Recipe"><header><canvas width="216" height="216" role="img" aria-label="The slice"></canvas><div><h3>Your recipe</h3><p id="reacts"></p></div></header>${rows}</section>`
  }
  // The picture inside: the folded colours, seen end-on.
  drawSlice() {
    const c = $('.recipe canvas'); if (!c) return
    this.out ??= this.e.claim(4 * 96)
    const n = this.w.game_picture(this.g, this.out, 96), u = this.e.refresh().u32, cells = [...u.subarray(this.out / 4, this.out / 4 + n)], power = [...u.subarray(this.out / 4 + n, this.out / 4 + n + 8)]
    const x = c.getContext('2d'), W = 216, im = x.createImageData(W, W), heart = this.s.book.own[K.ROCK_HEART] === 1
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const px = i / W * 2 - 1, py = j / W * 2 - 1, r = Math.hypot(px, py), at = (j * W + i) * 4; if (r > .985) continue
      const bend = .10 * Math.sin(py * 4 + 1) + .05 * Math.sin(py * 11 + px * 3), u = num((px + bend) * .5 / Math.max(.3, Math.sqrt(1 - py * py * .8)) + .5, 0, .999)
      let col = COLOURS[cells[Math.floor(u * n)]] ?? COLOURS[0]
      if (heart) { const hx = px * 2.6, hy = -(py + .05) * 2.6 + .1; if (Math.pow(hx * hx + hy * hy - .5, 3) - hx * hx * hy * hy * hy < 0) col = COLOURS[1] }
      if (r > .90) col = COLOURS[cells[0]]
      const light = .80 + .30 * (-px * .5 - py * .6) - .5 * Math.pow(r, 9) + .05 * Math.sin((px + bend) * 90 + py * 6)
      for (let k = 0; k < 3; k++) im.data[at + k] = 255 * Math.pow(num(col[k] * light * 1.05, 0, 1), 1 / 2.2)
      im.data[at + 3] = 255 * num((.985 - r) * 70, 0, 1)
    }
    x.putImageData(im, 0, 0)
    const on = power.map((v, i) => v ? i : -1).filter(i => i >= 0)
    $('#reacts').innerHTML = this.s.book.grade < 2 ? 'Add a stripe early for fine threads, late for a bold taste.' : on.length ? on.map(i => `<b>${REACTIONS[i][0]}</b> +${power[i]}%`).join('<br>') : 'Nothing reacts yet. Try two flavours that go together.'
  }
  choose(slot) {
    const S = this.s, r = S.book.recipe, now = slot ? r.stripes[slot - 1] : r.base, open = [0, 1, 2, 3, 4, 5, 6, 7].filter(f => !f || S.book.own[[0, K.JAR_VANILLA, K.JAR_MINT, K.JAR_CHILLI, K.JAR_LIQUORICE, K.JAR_LEMON, K.JAR_HONEY, K.JAR_VIOLET][f]] === 1)
    const others = [r.base, ...Array.from({ length: S.tune.slots }, (_, i) => r.stripes[i])].filter((f, i) => i !== slot && f < 8)
    const with_ = f => REACTIONS.filter((_, i) => S.book.grade >= 2 && others.some(o => pairOf(i, f, o))).map(x => x[0])
    this.dialog(`<h2>${slot ? 'Stripe ' + slot : 'The taffy itself'}</h2><div class="jars">${open.map(f => `<button class="pick" data-f="${f}" aria-pressed="${f === now}"><i class="dot" style="background:${css(f)}"></i><span>${FLAVOURS[f].name}<small>${esc(FLAVOURS[f].about)}${with_(f).length ? ' <b>' + with_(f).join(', ') + '.</b>' : ''}</small></span></button>`).join('')}${slot ? `<button class="pick" data-f="99" aria-pressed="${now > 8}"><i class="dot"></i><span>Leave it out</span></button>` : ''}</div>`,
      e => { const b = e.target.closest('[data-f]'); if (!b) return; this.w.game_recipe(this.g, slot, +b.dataset.f, slot ? r.folds[slot - 1] : 0); this.app.sound.play('pour'); this.key = ''; this.close(); this.refresh() })
  }
  orders() {
    const S = this.s, done = TRIALS.filter((_, i) => S.book.trials[i]).length
    return `<p class="shelf">Orders from people who have heard. ${done} of ${TRIALS.length} filled. Take all the time you like.</p>` + TRIALS.map(([who, what, rule], i) => `<button class="card ${S.trial === i ? 'on' : 'can'}" data-order="${i}"><span class="name">${who}</span><span class="tag">${S.trial === i ? 'Making it' : S.book.trials[i] ? 'Filled' : 'Take it'}</span><span class="about">“${what}”</span><span class="gain">${esc(rule)}</span></button>`).join('')
  }
  rankCards() {
    if (this.s.book.rope < 20 && !this.s.book.grade) return ''
    const names = ['Slow Sugar', 'Finer Sugar', 'Brisk Brass'], does = ['+1 fold', '+20% taffy', 'hooks +40%']
    return `<p>${this.s.book.grade < 6 ? "These melt at the next boil" : "As often as you can pay"}</p>` + names.map((n, r) => r === 2 && this.s.book.own[K.ALBERT] !== 1 ? '' : `<button data-rank="${r}"><b>${n}</b>${does[r]}<br><i></i></button>`).join('')
  }
  click(e) {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) { if (e.target.closest('summary')) this.showHad = !this.showHad; return }
    const { sound } = this.app; sound.unlock()
    if (d.buy !== undefined) this.did(this.w.game_buy(this.g, +d.buy), b)
    else if (d.rank !== undefined) this.did(this.w.game_rank_buy(this.g, +d.rank), b)
    else if (d.slot !== undefined) this.choose(+d.slot)
    else if (d.fold !== undefined) { const r = this.s.book.recipe, i = +d.fold; this.w.game_recipe(this.g, i + 1, r.stripes[i], num(r.folds[i] + +d.by, 1, 20)); sound.play('tick'); this.key = ''; this.refresh() }
    else if (d.order !== undefined) { this.w.game_trial(this.g, this.s.trial === +d.order ? K.NO_TRIAL : +d.order); sound.play('ping1'); this.key = ''; this.refresh() }
  }
  did(ok, b) {
    if (!ok) { if (b.classList.contains('on')) return; this.app.sound.play('deny', { gain: .5 }); return }
    this.app.save(); this.key = ''; this.refresh()
  }
  refresh() {
    const S = this.s, b = S.book, tabs = this.tabs()
    if (!tabs.some(t => t.id === this.shelf)) this.shelf = tabs[0].id
    const own = []; for (let i = 0; i < K.ITEMS; i++) own.push(b.own[i])
    const key = [this.shelf, own.join(''), b.grade, b.phase, S.trial, b.ranks[0], b.ranks[1], b.ranks[2], b.rope > 20, tabs.length, [0, 1, 2, 3].map(i => b.recipe.stripes[i] + '.' + b.recipe.folds[i]).join(), b.recipe.base].join('|')
    if (key !== this.key) {
      this.key = key
      const at = document.activeElement?.dataset, mark = at && ['buy', 'rank', 'slot', 'fold', 'order', 'id'].filter(k => at[k] !== undefined).map(k => `[data-${k}="${at[k]}"]${at.by ? `[data-by="${at.by}"]` : ''}`)[0], inGoods = $('#goods').contains(document.activeElement)
      $('#tabs').innerHTML = tabs.map(t => `<button role="tab" data-id="${t.id}" aria-selected="${t.id === this.shelf}">${svg(t.id)}${t.name}</button>`).join('')
      $('#goods').innerHTML = this.goods(); $('#ranks').innerHTML = this.rankCards(); this.drawSlice()
      if (mark) ($(mark) ?? (inGoods ? $('#goods .can, #goods button') : null))?.focus({ preventScroll: true })
    }
    this.afford()
  }
  afford() {
    const slack = this.s.book.slack, can = this.can = {}
    for (const id in this.groups) can[id] = this.groups[id].some(i => i < K.MASTER_AT ? this.offer(i) === K.OFFERED && this.w.game_cost(this.g, i) <= slack : false)
    if (this.s.book.grade >= 2) can.master = this.groups.master.some((i, k) => k % 3 === 0 && this.offer(i) === K.OFFERED)
    // The tab says when there is something to open it for.
    let n = 0
    for (const id in this.groups) for (const i of this.groups[id]) if (i < K.MASTER_AT && this.offer(i) === K.OFFERED && this.w.game_cost(this.g, i) <= slack && !this.sharing(i)) n++
    for (let r = 0; r < 3; r++) { const c = this.w.game_rank_cost(this.g, r); if (c > 0 && c <= slack && (r < 2 ? this.s.book.rope > 30 : this.s.book.own[K.ALBERT] === 1)) n++ }
    if (can.master) n++
    const tab = $('#shelves'), dot = $('#shelves em'); if (this.badge !== n) { if (n > (this.badge ?? 0)) { tab.classList.remove('ring'); tab.offsetWidth; tab.classList.add('ring') } this.badge = n; dot.hidden = !n; dot.textContent = n; tab.classList.toggle('can', n > 0); $('#tabnote').textContent = n ? n === 1 ? 'One thing to buy' : n + ' things to buy' : 'Taffy to spend'; tab.setAttribute('aria-label', `Shelves. ${n ? $('#tabnote').textContent : 'Nothing to buy yet'}`) }
    for (const t of document.querySelectorAll('#tabs button')) t.classList.toggle('can', !!can[t.dataset.id])
    for (const c of document.querySelectorAll('#goods [data-buy]')) {
      const i = +c.dataset.buy; if (this.offer(i) !== K.OFFERED || i >= K.MASTER_AT) continue
      const cost = this.w.game_cost(this.g, i), ok = cost <= slack
      c.classList.toggle('can', ok); c.setAttribute('aria-disabled', !ok); c.querySelector('.need').style.width = Math.min(100, slack / cost * 100) + '%'
    }
    for (const c of document.querySelectorAll('#ranks [data-rank]')) { const cost = this.w.game_rank_cost(this.g, +c.dataset.rank), ok = cost > 0 && cost <= slack; c.classList.toggle('can', ok); c.setAttribute('aria-disabled', !ok); c.querySelector('i').textContent = cost ? length(cost, true) : 'as far as it goes' }
  }
  // The rest of a card is counted once.
  sharing(i) { for (let n = 0; n < 2; n++) if (this.w.game_rival(i, n) < i) return true; return false }
  // Counters ----------------------------------------------------------------
  update(dt) {
    this.place(); this.clock -= dt; if (this.clock > 0) return
    this.clock = .1
    const S = this.s, b = S.book, set = (q, t) => { const e = $(q); if (e.textContent !== t) e.textContent = t }
    const need = this.w.game_boil_need(this.g), at = [0, 3e4, 2e5, 1.5e6, 1.2e7, 6e7][b.grade] ?? 0
    // The upper line is to scale, Moon to Earth. The lower one is only the next stretch.
    const share = b.phase >= 2 ? 1 : b.rope / K.MOON_TO_EARTH, tied = b.phase === K.TOGETHER || b.phase === K.HAULING
    const ride = this.app.riding(); document.body.classList.toggle('riding', ride || b.phase === K.TURNING)
    if (ride) { set('#rope', length(K.MOON_TO_EARTH * (S.ride.back ? 1 - S.ride.place : S.ride.place))); set('#togo', 'of 384,400 km') }
    else if (tied) { set('#rope', count(b.splice) + (b.splice < 2 ? ' strand' : ' strands')); set('#togo', b.phase === K.HAULING ? '' : 'of 1.05 million') }
    else { set('#rope', length(b.phase >= 4 ? K.MOON_TO_EARTH : b.rope)); set('#togo', b.phase >= 4 ? 'from door to door' : 'of 384,400 km') }
    document.body.classList.toggle('both', b.phase >= 2)
    $('#way i').style.width = (ride ? (S.ride.back ? 1 - S.ride.place : S.ride.place) : share) * 100 + '%'
    const pc = share * 100, ply = this.w.game_ply(this.g); set('#share', b.phase >= 2 ? '' : pc < .0001 ? 'The line above is to scale. You will need more rope.' : `${pc < .01 ? pc.toFixed(4) : pc < 1 ? pc.toFixed(2) : pc.toFixed(1)}% of the way${ply > 1 ? ', ' + ply.toLocaleString('en') + ' strands thick' : ''}`)
    $('#way').setAttribute('aria-label', `${$('#rope').textContent} ${$('#togo').textContent}`)
    const leg = b.phase === K.TOGETHER ? Math.log2(b.splice) / 20 : b.phase === K.HAULING ? b.haul / K.HAUL_GOAL : b.phase === 0 && need ? (b.rope - at) / (need - at) : b.phase === 0 ? (b.rope - 6e7) / 1.322e8 : 1
    $('#leg').hidden = b.phase >= 4 || b.phase === 1; $('#leg i').style.width = num(leg, 0, 1) * 100 + '%'
    set('#slack', length(b.slack)); set('#tabslack', length(b.slack, true))
    // Your own pace and the hooks', which add up to the total.
    const hands = b.pace * 60, hooks = S.tune.arms ? this.w.game_hook_rate(this.g) * 60 : 0
    set('#rate', !b.pace ? '' : length(hands + hooks, true) + ' a minute' + (hooks ? `, ${Math.round(hooks / (hands + hooks) * 100)}% from hooks` : ''))
    const head = $('#head'), top = head.offsetTop + head.offsetHeight + 12; if (top !== this.actTop) $('#acts').style.top = (this.actTop = top) + 'px'
    if (S.hands.mode === 1 && S.hands.held && S.hands.stretch > .12) this.pulling()
    this.along(b.rope); set('#goal', this.goal(need)); this.acts(); this.batch(); this.refresh(); this.hints()
  }
  // Places along the rope where something changes, announced as it passes them.
  along(rope) {
    const was = this.was ?? rope; this.was = rope; if (this.s.book.phase) return
    if (was < K.SHADOW_AT && rope >= K.SHADOW_AT) this.tell("The Moon's shadow", 'From here the rope swings through it. In the dark every glint is easier to catch and half as bright again, and taffy cools faster.')
    if (was < K.TIDE_AT && rope >= K.TIDE_AT) this.tell('The rope is moving', 'Now and then it tugs, all by itself. A batch snapped on while it does is worth double.')
  }
  goal(need) {
    const S = this.s, b = S.book
    if (S.trial !== K.NO_TRIAL) return TRIALS[S.trial][0] + ': ' + TRIALS[S.trial][2]
    if (b.phase === K.TOGETHER) return b.grade < 6 ? 'One more boil.' : S.view === K.DUET ? 'Every throw you make together lays more in.' : 'The rope is outside.'
    if (b.phase === K.HAULING) return b.haul >= K.HAUL_GOAL ? '' : 'Everything you have left.'
    if (b.phase >= 4) return ''
    if (this.w.game_boil_ready(this.g)) return ''
    return (need && b.rope < need && b.grade < 5 ? `Hotter sugar at ${length(need)}` : b.grade === 5 ? 'Halfway is 192,200 km' : '')
  }
  acts() {
    const S = this.s, b = S.book, list = []
    if (this.w.game_boil_ready(this.g) && S.view !== K.OUTSIDE) list.push(['boil', 'hot', 'flame', 'Boil it hotter', GRADES[b.grade + 1].name + ' sugar'])
    const job = S.job.kind, j = JOBS[job]
    if (S.view === K.OUTSIDE && b.phase !== K.TURNING) list.push(['in', '', 'hatch', 'Back inside', job ? '' : 'Nothing to do out here'])
    else if (S.view !== K.OUTSIDE && job && j?.name) list.push(['out', '', 'hatch', j.name, j.act + ' for ' + length(this.w.game_job_pay ? this.w.game_job_pay(this.g) : 0, true)])
    if (b.phase === K.TOGETHER && b.grade === 6) { if (S.view === K.INSIDE) list.push(['duet', 'hot', 'ends', 'Pull together', 'At the splice']); else if (S.view === K.DUET) list.push(['in', '', 'hatch', 'Back to the shop', '']) }
    if (b.phase === K.HAULING && b.haul >= K.HAUL_GOAL && S.turn_time > 7) list.push(['ride', 'hot', 'brass', 'Take hold', '']) 
    if (b.phase === K.HOME && !(S.ride.time > 0 && S.ride.place < 1)) list.push(['ride', '', 'rope', S.book.rides % 2 ? 'Ride back up to the Moon' : 'Ride down to the pier', 'As often as you like'])
    if (b.phase === K.TURNING && S.job.progress >= S.job.need) list.push(['skip', '', 'ends', 'Skip ahead', ''])
    if (S.trial !== K.NO_TRIAL) list.push(['drop', '', 'orders', 'Put the order down', ''])
    if (this.w.game_tide(this.g) && S.view === K.INSIDE && S.skein.folds > 0 && S.hands.mode === 1) list.push(['snap', 'hot', 'rope', 'The rope is tugging', 'Snap this on now for double'])
    const worn = this.w.game_seasoned(this.g), wish = (worn > 1 && S.view === K.INSIDE ? `<div class="wish"><i class="dot" style="background:#c9793a"></i><span>Seasoned kettle: batches ×${worn < 10 ? worn.toFixed(1) : Math.round(worn)} until you boil</span></div>` : '') + (this.app.view.shade > .5 && S.view !== K.DUET && b.rope < K.SHADOW_AT * 4 ? `<div class="wish"><i class="dot" style="background:#26304a"></i><span>In the Moon's shadow. Glints are bright, taffy cools fast</span></div>` : '') + (S.comet_wants < 8 && S.view !== K.DUET && b.phase === 0 ? `<div class="wish"><i class="dot" style="background:${css(S.comet_wants)}"></i><span>The comet would like some ${FLAVOURS[S.comet_wants].name.toLowerCase().replace("dad's stripe", "of Dad's Stripe")}. ${b.comet_fed}/3</span></div>` : '')
    const html = list.map(([a, c, i, t, s]) => `<button data-act="${a}" class="${c}">${svg(i)}<span>${t}${s ? `<small>${s}</small>` : ''}</span></button>`).join('') + wish
    if (html !== this.actHtml) { const at = document.activeElement?.dataset?.act; $('#acts').innerHTML = this.actHtml = html; if (at) ($(`#acts [data-act="${at}"]`) ?? $('#pull')).focus() }
  }
  act(a) {
    const { app } = this, go = v => app.wipe(() => this.w.game_go(this.g, v)); app.sound.unlock()
    if (a === 'boil') this.boil(); else if (a === 'out') go(K.OUTSIDE); else if (a === 'in') go(K.INSIDE); else if (a === 'duet') go(K.DUET); else if (a === 'snap') this.app.input.press |= K.PRESS_SNAP; else if (a === 'skip') this.w.game_skip(this.g)
    else if (a === 'ride') app.wipe(() => this.w.game_ride(this.g)); else if (a === 'drop') this.w.game_trial(this.g, K.NO_TRIAL)
    $('#pull').focus({ preventScroll: true })
  }
  // One button for whatever is offered beside the counters.
  first() { if (this.w.game_boil_ready(this.g) && this.s.view !== K.OUTSIDE) this.boil(); else this.hatch() }
  hatch() { const b = $('#acts [data-act=out], #acts [data-act=in], #acts [data-act=duet], #acts [data-act=ride]'); if (b) this.act(b.dataset.act) }
  boil() {
    const S = this.s, b = S.book; if (!this.w.game_boil_ready(this.g)) return
    const n = GRADES[b.grade + 1], last = b.grade === 5
    this.dialog(`<h2>${n.name} sugar</h2><p>${n.rule}</p><ul class="keep"><li><b>Batches</b> are half as long again, from now on.</li><li><b>Keeps</b> the rope, everything on the shelves, and every recipe.</li><li><b>Melts</b> your ${length(b.slack)} of spare taffy, and this boil's Slow Sugar, Finer Sugar and Brisk Brass.</li>${last ? '' : '<li><b>New things</b> come down onto the shelves.</li>'}</ul><div class="btns"><button class="btn hot" data-go>Boil it</button><button class="btn quiet close2">Not yet</button></div>`,
      e => { if (e.target.closest('[data-go]')) { this.close(); this.app.sound.play('boil'); this.app.wipe(() => { this.w.game_boil(this.g); this.app.save() }) } if (e.target.closest('.close2')) this.close() })
  }
  batch() {
    const S = this.s, k = S.skein, h = S.hands, box = $('#batch'), out = S.view === K.OUTSIDE, haul = S.book.phase === K.HAULING, riding = this.app.riding()
    const show = h.mode > 0 && !riding && !(haul && S.book.haul >= K.HAUL_GOAL) && !(S.book.phase === K.TURNING && S.job.progress >= S.job.need) && (k.folds > 0 || out); box.style.opacity = show ? 1 : 0; if (!show) return
    if (out || haul) {
      const at = haul ? S.book.haul : S.job.progress, need = haul ? K.HAUL_GOAL : S.job.need; box.children[0].textContent = haul ? 'Haul' : ''; box.children[1].textContent = haul ? '' : JOBS[S.job.kind]?.name || (S.job.kind ? 'Pull' : '')
      this.pips(Math.ceil(need), Math.floor(at), 0); return
    }
    box.children[0].textContent = '×' + (2 ** k.folds).toLocaleString('en'); box.children[1].textContent = length(this.w.game_batch(this.g))
    this.pips(S.tune.cap, k.folds, h.over)
  }
  pips(cap, on, extra) {
    const r = this.s.book.recipe, at = this.s.view === K.OUTSIDE ? [] : Array.from({ length: this.s.tune.slots }, (_, i) => r.stripes[i] < 8 ? r.folds[i] : 0), key = [cap, on, extra, at].join()
    if (key === this.pipKey) return; this.pipKey = key
    $('#batch .pips').innerHTML = Array.from({ length: Math.max(cap, on) }, (_, i) => `<i class="${i < on ? (i >= cap ? 'extra' : 'on') : ''} ${at.includes(i + 1) ? 'stripe' : ''}"></i>`).join('')
  }
  // Labels that ride on the picture.
  place() {
    const { view } = this.app, [x, y] = view.project(...(view.places?.batchAt?.() ?? [K.HOOK_X + .02, K.HOOK_Y + .52, 0])), b = $('#batch'), w = b.offsetWidth, W = innerWidth - view.free.right
    b.style.transform = `translate(${num(x - w / 2, 8, W - w - 8)}px, ${Math.max(y - b.offsetHeight / 2, 70)}px)`
  }
  // Words that rise from the work. Each finds a clear line, so none cover each other.
  float(text, kind = '', x = this.s.hands.x, y = this.s.hands.y + .25) {
    const box = $('#floats'), p = this.app.view.project(x, y, .1); for (const o of [...box.children]) if (o.textContent === text || text.startsWith('Glint') && o.textContent.startsWith('Glint')) o.remove(); if (box.children.length > 5) box.firstChild.remove()
    const e = el('span', { className: kind, textContent: text }); box.append(e)
    const w = e.offsetWidth, h = e.offsetHeight * .92, left = num(p[0] - w / 2, 8, innerWidth - this.app.view.free.right - w - 8), taken = [...box.children].slice(0, -1).map(o => o.spot), b = $('#batch'), m = +b.style.opacity ? b.getBoundingClientRect() : null
    if (m) taken.push([m.left, m.top - 4, m.width, m.height + 4])
    let top = p[1]; for (let n = 0; n < 8; n++) { const hit = taken.find(([X, Y, W, H]) => left < X + W && left + w > X && top < Y + H && top + h > Y); if (!hit) break; top = hit[1] - h }
    e.spot = [left, top, w, h]; e.style.transform = `translate(${left}px, ${top}px)`; setTimeout(() => e.remove(), 1200)
  }
  // Teaching happens in the act, one sentence at a time.
  hints() {
    if ((this.telling = (this.telling ?? 0) - .1) > 0) return
    const S = this.s, b = S.book, h = S.hands, k = this.app.input.kind, full = h.stretch > .93; let t = ''
    const key = x => `<kbd>${x}</kbd>`, pull = { touch: 'Press anywhere and drag away from the hook', mouse: 'Hold the mouse down and drag away from the hook', keys: `Hold ${key('Space')} to pull`, pad: `Hold ${key('A')} or push the stick left to pull` }[k], thrown = { touch: 'let go', mouse: 'let go', keys: 'let go', pad: 'let go' }[k]
    if (b.phase === K.HAULING && b.haul < K.HAUL_GOAL) t = b.haul < 1 ? 'Pull. Throw when the two glints meet.' : ''
    else if (this.app.riding()) t = S.ride.time < 9 && b.rides < 1 ? { touch: 'Drag to lean. Down to hurry, up to linger.', mouse: 'Drag to lean. Down to hurry, up to linger.', keys: 'Arrows to lean. Down to hurry, up to linger.', pad: 'Stick to lean. Down to hurry, up to linger.' }[k] : ''
    else if (b.phase === K.TURNING) t = S.job.progress < S.job.need ? (S.job.progress ? 'Again.' : 'Pull on the rope.') : ''
    else if (S.view === K.OUTSIDE && b.parcels + b.mended < 1) t = 'Same as ever: pull it tight, and throw. A throw on the glint does twice the work.'
    else if (S.view === K.DUET && b.duets < 3) t = 'There are two glints now. Throw as they meet at the hook.'
    else if (b.phase === 0 && b.batches < 1 && h.throws < 1) t = full ? `Now ${thrown}, and it goes over the hook` : pull
    else if (b.phase === 0 && b.glints < 3 && b.batches < 6) t = full ? "Wait for the glint to reach her mittens, then throw" : ''
    else if (b.phase === 0 && b.batches < 4 && b.slack > 45 && !b.ranks[0] && !b.own[0]) t = k === 'keys' ? `Spend taffy on the shelves: ${key('E')}` : k === 'pad' ? 'Spend taffy on the shelves: D-pad' : 'There is something you can afford on the shelves'
    else if (S.skein.heat < S.tune.cold && h.stretch < .3 && h.mode === 1 && b.batches < 40 && !b.calm) t = 'It has gone cold. Rest a moment under the lamp, or pull and risk a crack.'
    if (this.app.radio.live && t && b.batches > 0 && S.view === 0) t = ''
    if (t !== this.hintAt) { this.hintAt = t; const e = $('#hint'); if (t) e.innerHTML = t; e.classList.toggle('on', !!t) }
  }
  signal(kind, v, x, y) {
    const S = this.s
    if (kind === K.SIG_PERFECT && S.view !== K.DUET) this.float(S.view === K.OUTSIDE ? 'On the glint' : v > 1 ? `Glint ×${v}` : 'Glint')
    if (kind === K.SIG_CRACK) this.float(S.book.grade >= 4 && S.hands.cracks === 1 ? 'Split! Twice the strands' : 'Crack', 'bad')
    if (kind === K.SIG_SNAP && v) this.float('+' + length(v), 'big', .6, 1.95)
    if (kind === K.SIG_MIRROR) this.float('Mirror batch', 'big', -.2, 2.15)
    if (kind === K.SIG_GOLD) this.float('Golden thread', 'big')
    if (kind === K.SIG_REACT) this.float(REACTIONS[v][0] + '!', 'big', 0, 1.8)
    if (kind === K.SIG_DUET) this.float('Together', 'big')
    if (kind === K.SIG_SEASONED && v === 1) this.tell('The kettle is seasoned', 'It has held this sugar long enough to know it. Batches grow by a third, and again every two minutes, until the next boil scours it clean.')
    if (kind === K.SIG_BREATH) this.float('Breath +25%')
    if (kind === K.SIG_JOB_DONE) this.float(JOBS[S.job.last]?.done ? `${JOBS[S.job.last].done}: +${length(v)}` : '+' + length(v), 'big', .6, 1.7)
    if (kind === K.SIG_WHISTLE) this.float('Whistle!', '', .4, 2.4)
    if (kind === K.SIG_TRIAL) { this.float(v ? 'Order filled!' : 'Not quite. Have another go', v ? 'big' : 'bad', 0, 1.9); this.key = ''; if (v) setTimeout(() => this.w.game_trial(this.g, K.NO_TRIAL), 900) }
    if (kind === K.SIG_COMET && v && v < 9) this.float('Munch', 'big', 0, 2)
    if (kind === K.SIG_BUY && y !== undefined && x) { const b = document.querySelector(`[data-buy="${v}"]`); b?.classList.add('just') }
    if ((kind === K.SIG_PHASE || kind === K.SIG_BOIL)) { this.key = ''; this.measure() }
    if (kind === K.SIG_BOIL) this.tell(GRADES[v].name + ' sugar', GRADES[v].rule)
  }
  // A short notice that never blocks the hands.
  tell(title, text) { const h = $('#hint'); h.innerHTML = `<b>${title}.</b> ${text}`; h.classList.add('on'); this.hintAt = '*'; this.telling = 7; $('#say').textContent = title + '. ' + text }
  // Dialogs -----------------------------------------------------------------
  dialog(html, onclick) {
    const d = $('#box'); d.innerHTML = `<div class="sheet"><button class="round close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${html}</div>`
    d.firstChild.onclick = onclick ?? null; if (!d.open) d.showModal(); d.scrollTop = 0; this.app.pause(true); (d.querySelector('[data-go], [aria-pressed=true], .jars button, input, .btn') ?? d.querySelector('.close')).focus()
  }
  close() { if ($('#box').open) $('#box').close() }
  mute() { const s = this.app.settings; s.muted = !s.muted; this.app.applySettings(); this.app.save() }
  lost() { this.dialog('<h2>Controller unplugged</h2><p>The kettle is off the heat. Plug it back in, or carry on with anything else.</p><div class="btns"><button class="btn hot close" style="position:static">Carry on</button></div>') }
  kind(k) { document.body.dataset.kind = k; this.clock = 0 }
  menu() {
    if ($('#box').open) return this.close()
    const { settings: t, sound } = this.app, S = this.s, b = S.book
    const range = (k, label) => `<label class="row"><span>${label}</span><input type="range" min="0" max="100" value="${Math.round(t[k] * 100)}" data-k="${k}"></label>`
    const check = (k, label, about = '') => `<label class="row"><span>${label}${about ? `<small>${about}</small>` : ''}</span><input type="checkbox" data-k="${k}" ${t[k] ? 'checked' : ''}></label>`
    const select = (k, label, options, about = '') => `<label class="row"><span>${label}${about ? `<small>${about}</small>` : ''}</span><select data-k="${k}">${options.map(([v, n]) => `<option value="${v}" ${String(t[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`
    this.dialog(`<h2>Sweet Tether</h2>
      <p>${b.batches.toLocaleString('en')} batches, ${b.glints.toLocaleString('en')} glints, ${b.mirrors.toLocaleString('en')} mirrors. Longest batch ${length(b.best)}. ${Math.floor(b.played / 3600)} h ${Math.floor(b.played / 60) % 60} min at the hook.</p>
      <h3>Sound</h3>${range('music', 'Music')}${range('effects', 'Taffy and brass')}${range('voice', 'Voices')}${check('muted', 'Mute everything')}${check('captions', 'Captions')}
      <h3>Hands</h3>${check('toggle', 'Tap instead of hold', 'One tap starts the pull, the next one throws.')}${select('help', 'Catching the glint', [[0, 'As it comes'], [1, 'Easier'], [2, 'Much easier']])}${check('calm', 'Steady heat', 'The taffy never goes cold.')}${check('auto', 'Throw for me', 'Keep pulling, and the throw is made on the glint.')}${check('pin', 'Leave the shelves open', 'Otherwise they tuck away as soon as you pull.')}
      <h3>Picture</h3>${select('quality', 'Detail', [['auto', 'Automatic'], ['low', 'Light'], ['medium', 'Middling'], ['high', 'Full']])}${check('still', 'Less motion')}${check('noflash', 'Fewer flashes')}${check('contrast', 'Stronger contrast')}
      <h3>Keys and buttons</h3><div class="keys"><b>Pull</b><span>Drag, hold anywhere, <kbd>Space</kbd>, <kbd>←</kbd>, or gamepad A or left stick</span><b>Throw</b><span>Let go, swing back, <kbd>Enter</kbd> or X</span><b>Snap early</b><span><kbd>F</kbd> or Y</span><b>Shelves</b><span><kbd>E</kbd> or <kbd>1</kbd>–<kbd>6</kbd>, arrows, <kbd>Esc</kbd>; D-pad, LB, RB, B</span><b>Boil, hatch, mute, menu</b><span><kbd>B</kbd> <kbd>H</kbd> <kbd>M</kbd> <kbd>P</kbd>; View does whatever is offered at the top, Menu opens this</span></div>
      <h3>Your save</h3><p>It is kept in this browser. Take a copy if you like.</p><textarea id="savetext" aria-label="Save code" spellcheck="false" placeholder="Paste a save here"></textarea><div class="btns"><button class="btn" data-m="copy">Copy my save</button><button class="btn quiet" data-m="load">Open this save</button><button class="btn quiet" data-m="wipe">Start again</button></div><p id="savesays" role="status"></p>
      <h3>With thanks</h3><p>Made by <a href="https://github.com/nearbycoder/sweet-tether" target="_blank" rel="noopener">nearbycoder</a> with Claude, Blood, Three.js and Blender. <a href="https://buymeacoffee.com/nearbycoder" target="_blank" rel="noopener">Buy me a coffee</a>. ${b.phase === K.HOME ? '<button class="btn quiet" data-m="credits">Credits</button>' : ''}</p>`, e => this.menuClick(e))
    const box = $('#box'); box.oninput = e => { const k = e.target.dataset.k; if (!k) return; t[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? e.target.value / 100 : k === 'help' ? +e.target.value : e.target.value; this.pin(); this.app.applySettings(); if (e.target.type !== 'range') sound.play('tick') }
  }
  menuClick(e) {
    const m = e.target.closest('[data-m]')?.dataset.m, box = $('#savetext'), say = t => $('#savesays').textContent = t; if (!m) return
    if (m === 'copy') { box.value = this.app.exportSave(); box.select(); navigator.clipboard?.writeText(box.value).then(() => say('Copied.'), () => say('Select the code and copy it.')) }
    if (m === 'load') say(this.app.importSave(box.value) ? 'Opened.' : 'That code is damaged or not one of ours. Nothing was changed.')
    if (m === 'wipe') { if (this.sure) { this.app.reset(); this.close() } else { this.sure = true; say('This lets go of the whole rope. Press Start again once more if you mean it.'); setTimeout(() => this.sure = false, 6000) } }
    if (m === 'credits') { this.close(); this.app.rollCredits() }
  }
}
const pairs = [[2, 3], [2, 1], [1, 4], [5, 6], [0, 7], [3, 4], [5, 7], [6, 0]]
const pairOf = (i, a, b) => (pairs[i][0] === a && pairs[i][1] === b) || (pairs[i][1] === a && pairs[i][0] === b)
