// Linear colours, in the order of the flavour constants, then Dad's cream and mint, and gold.
export const COLOURS = [
  [.93, .155, .135], [.96, .80, .48], [.20, .74, .47], [.80, .045, .012], [.030, .014, .022], [.98, .74, .045], [.90, .36, .035], [.36, .11, .72],
  [.98, .83, .60], [.27, .80, .50], [1.0, .62, .13],
]
export const css = i => '#' + COLOURS[i].map(c => Math.round(255 * Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2)).toString(16).padStart(2, '0')).join('')
