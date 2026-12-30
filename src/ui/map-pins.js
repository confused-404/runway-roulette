import { aircraftSize, airfield, classes, stripBy } from '../airport/airfield.js'
import { rush } from '../game/civic.js'
import { communityImpact, communityLabel } from '../game/community.js'
import { approachName, detour, fix } from '../game/flight.js'
import { airborne, closedApproach, demand, incoming, typeFor } from '../game/game.js'
import { gateReason, runwayWindow } from '../game/movement.js'
import { send } from './connection.js'
import { $, placeOverlay } from './dom.js'
import { beginRoute, hover, unhover } from './routes.js'
import { session } from './session.js'

// Everything clickable on the map: approaches, gates and the runway list.
const pins = []
function pin(kind, label, click) {
  const el = document.createElement('button')
  el.className = 'pin ' + kind
  el.textContent = label
  el.onclick = click
  document.body.append(el)
  pins.push(el)
  return el
}
const routes = [-1, 1].map((side) => pin('route', '', () => send('route', session.selected, side)))
const stands = new Map()
const choices = document.createElement('section')
choices.id = 'strips'
document.body.append(choices)
let activeLayout
function rebuild(plan) {
  activeLayout = plan.key
  for (const el of stands.values()) {
    pins.splice(pins.indexOf(el), 1)
    el.remove()
  }
  stands.clear()
  for (const g of plan.stands) {
    const el = pin('stand', 'Gate ' + g.id, (e) => {
      if (e.detail && el.dragEnd && performance.now() - el.dragEnd < 300) {
        el.dragEnd = 0
        return
      }
      send('clear', session.selected, g.id)
    })
    el.onpointerdown = (e) => beginRoute(e, session.selected, g.id)
    el.onpointerenter = () => {
      hover(g.id)
    }
    el.onpointerleave = () => {
      unhover(g.id)
    }
    el.title = classes[g.size] + ' stand · ' + g.terminal + ' · ' + g.role
    el.world = [...g.at, 0.4]
    el.dataset.size = g.size
    stands.set(g.id, el)
  }
  choices.innerHTML =
    '<label>Runway <kbd>R</kbd><small id="queue"></small></label>' +
    plan.runways
      .map(
        (r) =>
          '<button data-rwy="' + r.id + '">' + r.label + '<small>' + classes[r.size] + '</small></button>',
      )
      .join('')
  choices
    .querySelectorAll('button')
    .forEach((b) => (b.onclick = () => send('runway', session.selected, b.dataset.rwy)))
}
export function updatePins(s, p) {
  const active = airborne(p)
  const plan = airfield(s)
  if (plan.key !== activeLayout) rebuild(plan)
  updateRunways(s, p, plan, active)
  routes.forEach((el, i) => {
    el.hidden = !active
    if (!active) return
    const side = i ? 1 : -1
    const [x, y, z] = fix(s.seed, side, p.field)
    el.world = [x, z, y]
    el.disabled = closedApproach(s, p, side)
    const title = approachName(p.field, side)
    el.textContent = title + (el.disabled ? ' ×' : detour(p, side) ? ' +' + detour(p, side) + 's' : '')
    el.classList.toggle('chosen', !p.path && p.route === side)
  })
  for (const g of plan.stands) {
    const el = stands.get(g.id)
    el.hidden = !active || !!gateReason(s, p, g)
    el.classList.toggle('planned', p?.taxi?.gate === g.id)
  }
}
function updateRunways(s, p, plan, active) {
  choices.hidden = (plan.runways.length < 2 && plan.runways[0].label === '09' && !rush(s)) || !p
  if (!choices.hidden) {
    const next = incoming(s)
    const event = rush(s)
    $('queue').classList.toggle('rush', !!event)
    $('queue').textContent = event
      ? (event.state === 'on' ? 'Convention rush · ' : 'Rush in ') + event.seconds + 's'
      : s.next > s.time
        ? 'Shift ending'
        : demand(s).blocked || typeFor(next) + ' · ' + Math.ceil(s.next) + 's'
    $('queue').title = 'Next arrival · ' + next.id
  }
  for (const el of choices.querySelectorAll('button')) {
    const r = stripBy(plan, el.dataset.rwy)
    el.disabled = !(active || p?.state === 'At gate') || r.size < aircraftSize(p.kind)
    el.classList.toggle('chosen', p?.runway === r.id)
    const used = s.planes.find((a) => a.runway === r.id && ['Landing', 'Departing'].includes(a.state))
    const blocked = s.planes.find(
      (a) => r.conflicts.includes(a.runway) && ['Landing', 'Departing'].includes(a.state),
    )
    const noise = !el.disabled
      ? communityLabel(s, communityImpact(s, p.kind, r.id, p.state === 'At gate'))
      : ''
    const slot = used && runwayWindow(used)
    const booking = slot && (slot.start > 0 ? 'Due ' + Math.ceil(slot.start) + 's' : used.id)
    const info =
      booking ||
      (blocked
        ? 'Crossing'
        : s.wakes[r.id] > 0
          ? 'Wake ' + Math.ceil(s.wakes[r.id])
          : noise || classes[r.size])
    el.querySelector('small').textContent = info
    el.classList.toggle('locked', !!(used || blocked || s.wakes[r.id] || noise.startsWith('−')))
    el.title =
      'Up to ' +
      classes[r.size] +
      ' · ' +
      r.length.toFixed(1) +
      ' map units' +
      (used ? ' · ' + used.id + ' until ' + Math.ceil(slot.end) + 's' : '')
  }
}
export const placePins = () => pins.forEach(placeOverlay)
export const gateShown = (id) => !stands.get(id)?.hidden
