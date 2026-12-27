// Joins the trailer's shots and lays the sound under them. Every effect is one
// the game asked for on that exact frame; film.mjs wrote the list while it shot.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
const RATE = 48000
export const TEXT = {
  n_one: 'When the last ferry stopped running, Odile Quince had one kettle, one hook, and a very long way to go.',
  n_two: 'So she pulled. And she folded. And two became four, and four became eight.',
  n_three: 'Eight became a rope.', n_four: 'She taught the brass to dance. She fed a comet.',
  n_five: 'And every night, one and a third seconds late, her sister said goodnight.',
  n_six: 'Three hundred and eighty-four thousand, four hundred kilometres of taffy.', n_seven: 'Sweet Tether. Start pulling.',
}
// Two lines of captions at most, split where the reader breathes.
const PARTS = { n_one: [['When the last ferry stopped running,', .33], ['Odile Quince had one kettle, one hook,\nand a very long way to go.', 1]], n_two: [['So she pulled. And she folded.', .45], ['And two became four,\nand four became eight.', 1]], n_four: [['She taught the brass to dance.', .56], ['She fed a comet.', 1]], n_five: [['And every night,\none and a third seconds late,', .56], ['her sister said goodnight.', 1]], n_six: [['Three hundred and eighty-four thousand,\nfour hundred kilometres of taffy.', 1]] }
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a.map(String)], { maxBuffer: 1 << 29 })
const wave = (f, more = []) => { const b = ff('-i', f, ...more, '-f', 'f32le', '-ac', 2, '-ar', RATE, '-'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }
const stamp = t => `00:${String(Math.floor(t / 60)).padStart(2, 0)}:${(t % 60).toFixed(3).padStart(6, 0)}`

// Phrases that trail off too softly to be heard over the music: from this second, by this much.
const LIFT = { n_five: [4.8, 3.2] }
export async function cut({ SHOTS, LINES, OUT, AUDIO, FPS }) {
  const total = SHOTS.reduce((t, s) => t + s.secs, 0), n = Math.ceil(total * RATE), voice = new Float32Array(n * 2), rest = new Float32Array(n * 2), seen = {}
  const load = f => seen[f] ??= wave(f)
  const lay = (to, w, at, gain = 1, rate = 1, pan = 0) => { const a = Math.round(at * RATE), len = w.length / 2 / rate | 0, L = gain * Math.min(1, 1 - pan), R = gain * Math.min(1, 1 + pan); for (let i = 0; i < len && a + i < n; i++) { if (a + i < 0) continue; const x = i * rate, k = x | 0, f = x - k, j = Math.min(k + 1, w.length / 2 - 1); to[(a + i) * 2] += L * (w[k * 2] * (1 - f) + w[j * 2] * f); to[(a + i) * 2 + 1] += R * (w[k * 2 + 1] * (1 - f) + w[j * 2 + 1] * f) } }
  const cues = []
  for (const [name, at] of LINES) {
    const w = wave(`${AUDIO}/${name}.mp3`, ['-af', 'highpass=f=110,acompressor=threshold=-26dB:ratio=3.5:attack=4:release=90:makeup=5dB,alimiter=limit=0.8,equalizer=f=3200:t=q:w=1:g=3']), secs = w.length / 2 / RATE, [soft, lift] = LIFT[name] ?? [secs, 1]
    for (let i = Math.round(soft * RATE) * 2; i < w.length; i++) w[i] *= 1 + (lift - 1) * Math.min(1, (i / 2 / RATE - soft) / .12)
    lay(voice, w, at, 1.25); let from = at
    for (const [text, share] of PARTS[name] ?? [[TEXT[name], 1]]) { const to = at + secs * share; cues.push([from, Math.max(to, from + 1), text]); from = to }
  }
  // The music steps back while somebody is speaking.
  const music = load(`${AUDIO}/trailer-music.mp3`), duck = new Float32Array(n); let env = 0
  for (let i = 0; i < n; i++) { const v = Math.abs(voice[Math.min(n - 1, i + RATE * .16 | 0) * 2]) > .008 ? 1 : 0; env += (v - env) * (v ? 1 / (.06 * RATE) : 1 / (.8 * RATE)); duck[i] = 1 - .8 * Math.min(1, env * 1.6) }
  for (let i = 0; i < n * 2 && i < music.length; i++) rest[i] += music[i] * .9 * duck[i >> 1]
  let start = 0, count = 0
  SHOTS.forEach((s, i) => { for (const [t, name, gain, rate, pan, wait] of JSON.parse(readFileSync(`${OUT}/shot-${i}.json`))) { const f = `docs/play/sound/${name}.mp3`; if (t < s.secs && existsSync(f)) { lay(rest, load(f), start + t + wait, gain * .38 * (duck[Math.min(n - 1, (start + t) * RATE | 0)]), rate, pan); count++ } } start += s.secs })
  const mix = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) mix[i] = voice[i] + rest[i]
  writeFileSync(`${OUT}/mix.f32`, Buffer.from(mix.buffer))
  writeFileSync(`${OUT}/list.txt`, SHOTS.map((_, i) => `file 'shot-${i}.mp4'`).join('\n'))
  const raw = ['-f', 'f32le', '-ar', RATE, '-ac', 2, '-i', `${OUT}/mix.f32`], aim = 'loudnorm=I=-16:TP=-2:LRA=11'
  const heard = JSON.parse(execFileSync('bash', ['-c', `ffmpeg -hide_banner ${raw.join(' ')} -af ${aim}:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p'`]).toString())
  const level = `${aim}:measured_I=${heard.input_i}:measured_TP=${heard.input_tp}:measured_LRA=${heard.input_lra}:measured_thresh=${heard.input_thresh}:offset=${heard.target_offset}:linear=true,aresample=${RATE}`
  const video = ['-f', 'concat', '-safe', 0, '-i', `${OUT}/list.txt`], fade = `fade=in:0:${FPS * .7},fade=out:st=${total - .9}:d=0.9`
  // SOUND=1 keeps the pictures of the last cut and replaces only the sound.
  if (process.env.SOUND) { for (const name of ['trailer-1080.mp4', 'trailer.mp4']) { ff('-i', `docs/media/${name}`, ...raw, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', level, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-map_metadata', -1, '-t', total, `${OUT}/${name}`); copyFileSync(`${OUT}/${name}`, `docs/media/${name}`) } return }
  for (const [name, h, crf] of [['trailer-1080.mp4', 1080, 24], ['trailer.mp4', 720, 24]])
    ff(...video, ...raw, '-map', '0:v', '-map', '1:a', '-vf', `${fade},hqdn3d=1.2:1:5:5,scale=-2:${h}:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p`, '-af', level, '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-maxrate', h > 800 ? '6M' : '2600k', '-bufsize', h > 800 ? '12M' : '5M', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', FPS, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-map_metadata', -1, '-t', total, `docs/media/${name}`)
  writeFileSync('docs/media/trailer.vtt', 'WEBVTT\n\n' + cues.map(([a, b, t], i) => `${i + 1}\n${stamp(a)} --> ${stamp(b)}\n${t}\n`).join('\n'))
  console.log(total, 'seconds,', count, 'effects, was', heard.input_i, 'LUFS')
}
