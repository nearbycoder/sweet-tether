// The end titles, over the pier.
const ROLL = [
  ['h2', 'Sweet Tether'], ['p', '384,400 kilometres of taffy'],
  ['h3', 'Odile and Bea Quince'], ['p', 'as themselves'],
  ['h3', 'Design, code, models and words'], ['p', 'Claude, for nearbycoder'],
  ['h3', 'Simulation'], ['p', 'written in Blood'],
  ['h3', 'Picture'], ['p', 'Three.js and Blender'], ['p', 'Concept paintings by OpenAI image generation'], ['p', 'Earth by NASA, Blue Marble and Black Marble'],
  ['h3', 'Music, voices and every slap'], ['p', 'OpenAI audio generation'],
  ['h3', 'Lettering'], ['p', 'Sansita Swashed and Alegreya Sans'],
  ['h3', 'Quality control'], ['p', 'One comet'],
  ['h3', 'No hooks were replaced'], ['p', 'in the making of this rope'],
  ['h2', 'Mind the shop'],
]
export function credits(root, app) {
  root.replaceChildren(document.createElement('div')); root.hidden = false; document.body.classList.add('rolling')
  const box = root.firstChild
  for (const [tag, text] of ROLL) { const e = document.createElement(tag); e.textContent = text; box.append(e) }
  // A press, once they have started, puts them away.
  let y = 0; const skip = e => { if (y > 160 && (e.type === 'pointerdown' || e.code === 'Escape')) root.hidden = true }
  addEventListener('pointerdown', skip); addEventListener('keydown', skip)
  const go = t0 => t => {
    y += Math.min(.05, (t - t0) / 1000) * (app.settings.still ? 45 : 58); box.style.transform = `translateY(${-y}px)`
    if (y < innerHeight + box.offsetHeight && !root.hidden) requestAnimationFrame(go(t)); else { root.hidden = true; document.body.classList.remove('rolling'); removeEventListener('pointerdown', skip); removeEventListener('keydown', skip) }
  }
  requestAnimationFrame(t => go(t)(t))
}
