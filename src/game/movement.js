import { airfield, aircraftSize, standBy, stripBy, runwayFits } from '../airport/airfield.js'
import { mainId } from '../airport/ids.js'
import { has } from '../airport/projects.js'
import { closedGates } from './cards/tools.js'
import { extra, hasEvent } from './effects.js'
import { jobPace } from './pressure.js'

// Which runway, gate and crew a flight may use, and how long gate jobs take.
export function compatibleRunways(plan, p) {
  return plan.runways.filter((r) => runwayFits(r, aircraftSize(p.kind)))
}
export function chosenRunway(plan, p) {
  return stripBy(plan, p?.runway || mainId)
}
export function permittedGate(plan, p, gate) {
  const size = aircraftSize(p.kind)
  if (!gate || gate.size < size) return false
  const freight = p.kind === 4 && p.freighter !== false && plan.stands.some((g) => g.role === 'cargo')
  if (freight || gate.role === 'cargo') return freight && gate.role === 'cargo'
  return true
}
// Why no plane may enter a gate right now, or an empty string.
export function gateClosed(s, id) {
  if (s.cleaning?.[id] > 0) return 'Gate being cleaned · ' + Math.ceil(s.cleaning[id]) + 's'
  return closedGates(s).includes(id) ? 'Gate closed for now' : ''
}
export const gateTaken = (s, id) => s.planes.some((q) => q.gate === id)
// Gates that would take this flight, leaving out those that others are heading for.
export function freeStands(s, p) {
  const plan = airfield(s)
  return plan.stands.filter(
    (g) =>
      permittedGate(plan, p, g) &&
      !gateClosed(s, g.id) &&
      !s.planes.some((q) => q !== p && (q.gate === g.id || q.goal === g.id)),
  )
}
export function gateReason(s, p, gate) {
  const plan = airfield(s)
  if (!gate) return 'Gate unavailable'
  if (!permittedGate(plan, p, gate))
    return gate.size < aircraftSize(p.kind)
      ? 'Gate too small for this flight'
      : gate.role === 'cargo'
        ? 'Cargo flights only'
        : 'Use the cargo gate'
  return gateClosed(s, gate.id)
}

// The kinds of trucks that do gate jobs.
export function servicePool(p) {
  if (p.step === 0 && p.freighter) return 'loader'
  return ['bags', 'fuel', 'tug'][p.step]
}
export const serviceCapacity = (s, pool) =>
  ((pool === 'loader' && has(s, 'sorting')) || (pool === 'fuel' && has(s, 'maintenance')) ? 2 : 1) +
  extra(s, 'crews')
// One crew for the whole airport.
export const oneCrew = (s) => hasEvent(s, 'skeleton')
export const serviceSeconds = (s, p) => Math.max(0.3, baseSeconds(s, p) * jobPace(s, p))
function baseSeconds(s, p) {
  if (p.step === 0 && p.freighter) return has(s, 'sorting') ? 2 : 4
  if (p.step === 0 && p.gate && standBy(airfield(s), p.gate)?.terminal === 'T3' && has(s, 'transfer'))
    return 1
  if (p.step === 0 && p.gate?.startsWith('W')) return 4.5
  return has(s, 'casino') ? 1.5 : 3
}
