import { position } from '../game/flight.js'
import { types } from '../game/game.js'
import { hasEvent } from '../game/effects.js'
import { screen } from '../render/scene.js'
import { select } from './connection.js'
import { $ } from './dom.js'
import { beginRoute, dragging } from './routes.js'
import { session } from './session.js'
import { planeBadge } from './size-badge.js'

// Arrows on the border for flights outside the view, on their way in or left
// behind by a zoom. They work as handles: click to select, drag to draw.
const arrows = new Map()
const inside = ([x, y], pad = 0) => x > -pad && y > -pad && x < innerWidth + pad && y < innerHeight + pad
const at = (p, wait = 0) => {
  const [x, y, z] = position(p, wait)
  return screen(x, z, y)
}
// Seconds until the flight comes into view on its current path.
function untilSeen(p) {
  if (!['Inbound', 'Flying', 'Landing'].includes(p.state)) return null
  for (let t = 0.5; t <= 25; t += 0.5) if (inside(at(p, t))) return t
  return null
}
function make(p) {
  const el = document.createElement('button')
  el.className = 'edge'
  el.style.setProperty('--color', types[p.kind][1])
  el.innerHTML = '<svg viewBox="-10 -10 20 20"><path d="M9 0L-5 -7L-2 0L-5 7Z"/></svg><span></span>'
  el.onclick = () => select(p.id)
  el.onpointerdown = (e) => beginRoute(e, p.id)
  $('flights').append(el)
  arrows.set(p.id, el)
  return el
}
export function placeEdges(s) {
  const seen = new Set()
  const blind = hasEvent(s ?? {}, 'radar')
  for (const p of s?.planes ?? []) {
    // A radar outage hides them, except the one you already picked out.
    if (p.state === 'Diverting' || p.state === 'Leaving' || (blind && p.id !== session.selected)) continue
    const [x, y] = at(p)
    if (inside([x, y], 12)) continue
    seen.add(p.id)
    const el = arrows.get(p.id) ?? make(p)
    const wait = untilSeen(p)
    const left = 54,
      top = 84,
      bottom = 34
    const px = Math.max(left, Math.min(innerWidth - left, x)),
      // Stay clear of the panels in the top corners.
      py = Math.max(px < 190 ? 205 : px > innerWidth - 400 ? 165 : top, Math.min(innerHeight - bottom, y))
    const angle = (Math.atan2(y - py, x - px) * 180) / Math.PI
    // Point the way it is flying: into the screen for arrivals.
    const turn = wait === null ? angle : angle + 180
    const near = wait === null ? 0.9 : Math.max(0.85, 1.35 - wait * 0.06)
    el.style.transform =
      'translate(' + px + 'px,' + py + 'px) translate(-50%,-50%) scale(' + near.toFixed(2) + ')'
    el.firstChild.style.rotate = turn + 'deg'
    el.classList.toggle('selected', p.id === session.selected)
    const text = planeBadge(p) + p.id + (wait === null ? '' : ' · ' + Math.ceil(wait) + 's')
    if (el.dataset.text !== text) el.lastChild.innerHTML = el.dataset.text = text
  }
  for (const [id, el] of arrows)
    // Removing the arrow would end a drag that began on it.
    if (dragging() === id) el.style.opacity = seen.has(id) ? 1 : 0
    else if (!seen.has(id)) {
      el.remove()
      arrows.delete(id)
    }
}
export const onScreen = (p) => inside(at(p), 12)
