// One simulated campaign, start to credits, as JSON. Used by campaigns.test.mjs.
import { play } from './player.mjs'
import { styles } from './styles.mjs'
const r = play({ ...styles[process.argv[2]], limit: 6 * 3600 }), fitted = []
for (let i = 0; i < 101; i++) if (r.state.book.own[i] === 1) fitted.push(i)
const cards = fitted.filter(i => i >= 92 || r.engine.wasm.game_rival(i, 0) !== 99)
const gaps = r.rules.map((x, i) => [((r.rules[i + 1]?.[0] ?? r.time) - x[0]) / 60, x[1]])
console.log(JSON.stringify({ minutes: r.time / 60, phase: r.state.book.phase, buys: r.buys, firstBuy: r.bought[0][0], hooks: r.rules.find(x => x[1] === 'hooks')?.[0] / 60, boil: r.events.find(e => e[1] === 'grade')?.[0] / 60, fitted, cards, gap: gaps.reduce((a, b) => a[0] > b[0] ? a : b), rules: r.rules.map(([t, n]) => [+(t / 60).toFixed(1), n]) }))
