// Maths that GLSL leaves undefined. Metal and OpenGL usually forgive it; Vulkan
// and some phones do not, and the thing it was drawing disappears.
//   node --test tests/shaders.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const files = ['../docs/play/js/', '../docs/site/'].flatMap(d => readdirSync(new URL(d, import.meta.url)).filter(f => f.endsWith('.js')).map(f => [f, readFileSync(new URL(d + f, import.meta.url), 'utf8')]))
// Every template string that holds shader code, with its comments taken out.
const shaders = files.flatMap(([f, s]) => [...s.matchAll(/`[^`]*`/g)].map(m => [f, m[0].slice(1, -1).replace(/\/\/[^\n]*/g, '')]).filter(([, t]) => /\b(vec[234]|gl_\w+|float|diffuseColor|texture2D|smoothstep|normalize)\b/.test(t)))

// Split on one of these characters wherever it is outside all brackets.
function split(t, chars) {
  const out = ['']; let deep = 0
  for (const [i, c] of [...t].entries()) {
    if ('([{'.includes(c)) deep++; if (')]}'.includes(c)) deep--
    const sign = '+-'.includes(c) && /(^|[*/+,(-]|\b\d*\.?\d*[eE])$/.test(t.slice(0, i).trim())
    if (!deep && chars.includes(c) && !sign) out.push(''); else out.at(-1).length || c.trim() ? out[out.length - 1] += c : 0
  }
  return out.map(x => x.trim())
}
function calls(t, name) {
  return [...t.matchAll(new RegExp(`(?<![\\w.])${name}\\(`, 'g'))].map(m => {
    let i = m.index + m[0].length, deep = 1; const from = i
    while (deep && i < t.length) { if (t[i] === '(') deep++; if (t[i] === ')') deep--; i++ }
    return split(t.slice(from, i - 1), ',')
  })
}
const whole = (e, name) => { const c = calls(e, name)[0]; return e.startsWith(name + '(') && c && /^\)(\.\w+)?$/.test(e.slice(name.length + 1 + e.slice(name.length + 1).lastIndexOf(')'))) && split(e, '*/+-').length === 1 ? c : null }
const number = e => /^\d*\.?\d*(e-?\d+)?$/.test(e) && e !== '' && e !== '.' ? +e : null
// Everything a name is ever given in this shader, all of which has to pass. A
// patched material is written in several strings, so then look in the others.
const given = (t, name) => [...t.matchAll(new RegExp(`(?<![\\w.])${name}\\s*\\*?=(?!=)`, 'g'))].map(m => split(t.slice(m.index + m[0].length).split(';')[0], ',')[0])
const values = (t, name) => { const own = given(t, name); return own.length ? own : given(shaders.filter(([f]) => shaders.some(([g, u]) => g === f && u === t)).map(x => x[1]).join(';'), name) }
// Is it certain that this is never above one?
function small(e, t, hops = 4) {
  if (number(e) !== null) return number(e) <= 1
  const c = whole(e, 'clamp'); if (c) return number(c[2]) !== null && number(c[2]) <= 1
  if (whole(e, 'smoothstep') || whole(e, 'fract')) return true
  if (/^\w+$/.test(e) && hops) { const v = values(t, e); return v.length > 0 && v.every(x => small(x, t, hops - 1)) }
  return false
}
// Is it certain that this is never below zero?
function safe(e, t, hops = 4) {
  e = e.trim(); if (/^\(.*\)$/.test(e) && split(e, '*/+-').length === 1) e = e.slice(1, -1)
  if (number(e) !== null) return true
  const less = e.match(/^1\.0*-(.+)$/); if (less && split(less[1], '+-').length === 1) return small(less[1].trim(), t)
  if (split(e, '-').length > 1 || e.startsWith('-')) return false
  const parts = split(e, '+*/'); if (parts.length > 1) return parts.every(x => safe(x, t, hops))
  if (['abs', 'length', 'exp', 'exp2', 'sqrt', 'texture2D', 'smoothstep', 'step', 'fract'].some(n => whole(e, n))) return true
  const power = whole(e, 'pow'); if (power) return safe(power[0], t, hops - 1)
  const top = whole(e, 'max'); if (top) return top.some(x => safe(x, t, hops))
  const c = whole(e, 'clamp'); if (c) return number(c[1]) !== null
  const name = e.match(/^(\w+)(\.\w+)?$/); if (name && hops) { const v = values(t, name[1]); return v.length > 0 && v.every(x => x === name[1] || x.startsWith(`pow(${name[1]},`) || safe(x, t, hops - 1)) }
  return false
}
const risky = t => [
  ...['pow', 'sqrt', 'log', 'log2', 'inversesqrt'].flatMap(n => calls(t, n).filter(a => !safe(a[0], t)).map(a => `${n}(${a.join(', ')})`)),
  ...['acos', 'asin'].flatMap(n => calls(t, n).filter(a => !(whole(a[0], 'clamp'))).map(a => `${n}(${a.join(', ')})`)),
  ...calls(t, 'smoothstep').filter(([a, b]) => { const n = x => number(x.replace(/^-/, '')) === null ? NaN : +x; return n(a) >= n(b) }).map(a => `smoothstep(${a.join(', ')})`),
]

test('the scan knows a bad base from a good one', () => {
  for (const bad of ['pow((vSkin.x-uGlint)*8.5,2.)', 'pow(1.-abs(dot(a,b)),2.5)', 'pow(1.-max(dot(N,V),0.),2.6)', 'float d=dot(a,b); pow(d,2.)', 'pow(-x,2.)', 'sqrt(1.-h*h)', 'acos(dot(a,b))', 'smoothstep(.010,.003,x)', 'smoothstep(.5,.5,x)', 'pow(unknown,2.)', 'vec3 slice=texture2D(t,uv).rgb; pow(slice-x,vec3(2.))', 'diffuseColor.a=pow(1.-abs(dot(a,b)),2.5)', 'pow(1.+-x,2.)', 'pow(clamp(a,0.,1.)-.5,2.)'])
    assert.equal(risky(bad).length, 1, bad)
  for (const good of ['pow(max(dot(a,b),0.),9.)', 'pow(1.-clamp(dot(a,b),0.,1.),3.)', 'float d=clamp(q,0.,1.); pow(1.-d,2.)', 'sqrt(max(0.,1.-h*h))', 'pow(abs(n)+.001,vec3(4.))', 'pow(max(x,1e-6)*2.5e-3,2.)', 'vec3 slice=texture2D(t,uv).rgb; slice*=slice; pow(slice,vec3(.62))', 'smoothstep(-.35,.45,x)', 'smoothstep(a-w,a+w,x)', 'acos(clamp(x,-1.,1.))', 'Math.pow(-x,2)'])
    assert.deepEqual(risky(good), [], good)
})
test('no shader does maths that GLSL leaves undefined', () => {
  const names = new Set(shaders.map(s => s[0])); for (const f of ['taffy.js', 'materials.js', 'stage.js', 'sky.js', 'room.js', 'land.js', 'comet.js', 'places.js', 'view.js']) assert.ok(names.has(f), `${f} was not scanned`)
  assert.ok(shaders.reduce((n, [, t]) => n + calls(t, 'pow').length, 0) > 25, 'the scan has to find the shaders')
  assert.deepEqual(shaders.flatMap(([f, t]) => risky(t).map(r => `${f}: ${r}`)), [])
})
