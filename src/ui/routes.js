import { aircraftSize, airfield, portalsFor } from '../airport/airfield.js'
import { curve, sideFor, simplify } from '../game/flight.js'
import { airborne, towerConflict } from '../game/game.js'
import { chosenRunway, dispatchPlan, taxiIntent } from '../game/movement.js'
import { coordinate, dist } from '../geometry/geometry.js'
import { cameraVersion, ground, screen } from '../render/scene.js'
import { select, send } from './connection.js'
import { $ } from './dom.js'
import { openPanel } from './panels.js'
import { session } from './session.js'

// The line a flight will follow, in the air and on the ground, and the
// gestures that draw a new one.
const sketch = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
sketch.id = 'sketch'
document.body.append(sketch)
sketch.innerHTML = '<path class="outline"/><path class="line"/><path class="flow"/>'
$('flights').before(sketch)
function showRoute(d = '') {
  if (sketch.firstChild.getAttribute('d') === d) return
  for (const path of sketch.children) path.setAttribute('d', d)
}
const project = (v) =>
  screen(v.x, v.z, v.y)
    .map((n) => n.toFixed(1))
    .join(' ')
function showFlight(p) {
  const course = curve(p)
  const blocked = !!(p.path && airborne(p) && towerConflict(session.state, p, course))
  sketch.classList.toggle('blocked', blocked)
  const segments = course.curves
  let d = 'M' + project(segments[0].v0)
  for (const { v1, v2, v3 } of segments) d += ' C' + [v1, v2, v3].map(project).join(' ')
  showRoute(d)
}
const groundTrace = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
groundTrace.id = 'ground-trace'
groundTrace.innerHTML =
  '<defs><mask id="plane-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="white"/><circle id="plane-cut" fill="black"/></mask></defs><g mask="url(#plane-mask)"><path class="outline"/><path class="line"/><path class="flow"/></g><g/>'
const cut = groundTrace.querySelector('#plane-cut')
sketch.before(groundTrace)
let hoverGate = null,
  taxiKey = '',
  drawing = false
export const hover = (gate) => {
  hoverGate = gate
}
export const unhover = (gate) => {
  if (hoverGate === gate) hoverGate = null
}
function clearTrace() {
  if (!taxiKey) return
  taxiKey = ''
  groundTrace.hidden = true
  groundTrace.style.display = 'none'
  $('taxi-eta').hidden = true
}
function showTaxi(p, intent, arrival = false, gate = p.gate, sketching = false) {
  const frozen = ['Landing', 'Taxiing', 'Departing'].includes(p.state)
  const key = JSON.stringify([
    airfield(session.state).key,
    p.id,
    p.runway,
    p.state,
    p.short,
    gate,
    intent,
    sketching,
    cameraVersion(),
  ])
  if (key === taxiKey) return
  const path = frozen
    ? { points: p.track, taxiTime: p.travel, dwell: p.wait }
    : dispatchPlan(session.state, p, arrival, gate, p.short, [], intent)
  if (!path?.points?.length) {
    clearTrace()
    return
  }
  taxiKey = key
  const d =
    'M' +
    path.points
      .map(([x, z]) =>
        screen(x, z, 0.2)
          .map((v) => v.toFixed(1))
          .join(' '),
      )
      .join(' L')
  for (const el of groundTrace.querySelectorAll('path')) el.setAttribute('d', d)
  groundTrace.style.display = ''
  groundTrace.hidden = false
  const r = chosenRunway(airfield(session.state), p)
  const portals = portalsFor(r, aircraftSize(p.kind), arrival)
  groundTrace.lastChild.innerHTML = sketching
    ? portals
        .map((at) => {
          const [x, y] = screen(...at, 0.3)
          return (
            '<circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="6" fill="' +
            (dist(at, path.portal) < 0.001 ? '#fff3ca' : '#152e42') +
            '" stroke="#ffd66d" stroke-width="2"/>'
          )
        })
        .join('')
    : ''
  const eta = $('taxi-eta')
  eta.hidden = frozen
  if (!frozen) {
    const label = arrival ? 'Gate ' + gate : path.fast ? 'Inner junction' : 'Full length'
    eta.textContent =
      label +
      ' · ' +
      (path.taxiTime + path.dwell).toFixed(1) +
      's taxi' +
      (path.dwell ? ' incl. de-ice' : '') +
      (sketching ? ' · Release to plan' : '')
  }
}
export function beginRoute(e, id, gate = null) {
  const p = session.state.planes.find((a) => a.id === id)
  if (!p || e.button !== 0 || !['At gate', 'Inbound', 'Holding'].includes(p.state)) return
  const el = e.currentTarget,
    points = [[e.clientX, e.clientY]]
  let plan
  el.setPointerCapture(e.pointerId)
  el.onpointermove = (ev) => {
    const last = points.at(-1)
    if (Math.hypot(ev.clientX - last[0], ev.clientY - last[1]) < (drawing ? 3 : 7)) return
    drawing = true
    points.push([ev.clientX, ev.clientY])
    const current = session.state.planes.find((a) => a.id === id)
    if (!current) return
    if (p.state === 'At gate' || gate) {
      const stroke = simplify(points, 5).map((a) => {
        const [x, z] = ground(...a)
        return coordinate([Math.max(-38, Math.min(38, x)), Math.max(-23, Math.min(23, z))])
      })
      plan = taxiIntent(airfield(session.state), current, !!gate, gate || p.gate, stroke)
      showTaxi(current, plan, !!gate, gate || p.gate, true)
      if (!gate) showRoute()
    } else {
      plan = simplify(points, 15).map((a) => {
        const [x, z] = ground(...a)
        return [Math.max(-34, Math.min(34, x)), Math.max(-19, Math.min(19, z + 1.08))]
      })
      showFlight({ ...current, path: plan, route: sideFor(current, plan.at(-1)) })
    }
  }
  el.onpointercancel = () => {
    plan = undefined
  }
  el.onlostpointercapture = () => {
    el.onpointermove = null
    el.onlostpointercapture = null
    drawing = false
    if (plan === undefined || openPanel()) return
    if (gate) {
      el.dragEnd = performance.now()
      hoverGate = null
    }
    select(id)
    send(gate || p.state === 'At gate' ? 'taxi' : 'draw', id, plan)
  }
}
// Cut the taxi line where it passes under the selected aircraft.
export function maskPlane(p, x, y, r) {
  cut.setAttribute('cx', x)
  cut.setAttribute('cy', y)
  cut.setAttribute('r', airborne(p) ? 0 : r * 0.95)
}
export function updateRoutes(plane, gateShown) {
  if (drawing) return
  if (plane && ['Inbound', 'Holding', 'Landing', 'Going around'].includes(plane.state)) showFlight(plane)
  else showRoute()
  if (plane?.state === 'At gate') showTaxi(plane, plane.taxi)
  else if (airborne(plane) && (hoverGate || plane.taxi)) {
    const gate = hoverGate || plane.taxi.gate
    if (gateShown(gate)) showTaxi(plane, plane.taxi, true, gate)
    else clearTrace()
  } else if (plane?.track) showTaxi(plane, null)
  else clearTrace()
}
