import { position } from '../game/flight.js'
import { screen } from '../render/scene.js'
import { $ } from './dom.js'

// Shows cards at work: the badge jumps, the card pops up over the plane that
// set it off, and a spark flies to every plane it reached.
const layer = document.createElement('div')
layer.id = 'tells'
$('flights').after(layer)
let seen
const spot = (s, id) => {
  const p = s.planes.find((q) => q.id === id)
  if (!p) return null
  const [x, y, z] = position(p),
    at = screen(x, z, y)
  return at[0] > 0 && at[1] > 0 && at[0] < innerWidth && at[1] < innerHeight ? at : null
}
const middle = (el) => {
  const { x, y, width, height } = el.getBoundingClientRect()
  return [x + width / 2, y + height / 2]
}
function float(kind, html, frames, options) {
  const el = document.createElement('div')
  el.className = kind
  el.innerHTML = html
  layer.append(el)
  el.animate(
    frames.map(({ at: [x, y], size = 1, opacity = 1, offset }) => ({
      transform: 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(' + size + ')',
      opacity,
      ...(offset === undefined ? {} : { offset }),
    })),
    { fill: 'both', ...options },
  ).onfinish = () => el.remove()
}
const rise = (at, far, opacity, offset, size) => ({ at: [at[0], at[1] - far], opacity, offset, size })
function show(s, { art, card, by, to, note }) {
  const badge = card && document.querySelector('[data-card="' + card + '"]')
  badge?.animate(
    [
      { transform: 'scale(1)' },
      { transform: 'scale(1.6) rotate(-7deg)', boxShadow: '0 0 22px 7px #ffdf57', offset: 0.3 },
      { transform: 'scale(1)' },
    ],
    { duration: 620, easing: 'ease-out' },
  )
  const from = spot(s, by) ?? (badge ? middle(badge) : [innerWidth / 2, 130])
  float(
    'tell',
    '<span>' + art + '</span>' + (note ? '<b>' + note + '</b>' : ''),
    [
      rise(from, 24, 0, 0, 0.3),
      rise(from, 52, 1, 0.16, 1.35),
      rise(from, 58, 1, 0.75, 1),
      rise(from, 84, 0, 1, 0.9),
    ],
    { duration: 1300, easing: 'ease-out' },
  )
  to.forEach(([id, text], i) => {
    const goal = spot(s, id)
    if (!goal) return
    const delay = 130 + i * 70
    if (id !== by)
      float(
        'spark',
        '',
        [
          { at: from, size: 0.5 },
          {
            at: [(from[0] + goal[0]) / 2, Math.min(from[1], goal[1]) - 60],
            size: 1.5,
          },
          { at: goal, size: 0.8 },
        ],
        { duration: 420, delay, easing: 'ease-in-out' },
      )
    float(
      'gain',
      text,
      [rise(goal, 30, 0, 0, 0.6), rise(goal, 46, 1, 0.2, 1.15), rise(goal, 52, 1, 0.7), rise(goal, 72, 0, 1)],
      { duration: 1150, delay: delay + (id === by ? 0 : 380), easing: 'ease-out' },
    )
  })
}
export function updateTells(s) {
  // Whoever has just arrived missed the old ones, and a new run counts again.
  if (seen === undefined || (s.told ?? 0) < seen) seen = s.told ?? 0
  for (const t of s.tells ?? []) if (t.n > seen) show(s, t)
  seen = s.told ?? 0
}
