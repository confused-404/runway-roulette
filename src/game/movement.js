import { airfield, aircraftSize, standBy, stripBy, runwayFits } from '../airport/airfield.js'
import { mainId } from '../airport/ids.js'
import { has } from '../airport/projects.js'
import { traitOf } from '../airport/terminals.js'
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
// A bigger airport has more crews, so that gates run out before trucks do.
export const serviceCapacity = (s, pool) =>
  ((pool === 'loader' && has(s, 'sorting')) || (pool === 'fuel' && has(s, 'maintenance')) ? 2 : 1) +
  (pool === 'loader' ? 0 : Math.floor((airfield(s).stands.length - 1) / 4)) +
  extra(s, 'crews')
// One crew for the whole airport.
export const oneCrew = (s) => hasEvent(s, 'skeleton')
export const serviceSeconds = (s, p) => Math.max(0.3, baseSeconds(s, p) * jobPace(s, p))
export const jobTime = 7
function baseSeconds(s, p) {
  if (p.step === 0 && p.freighter) return has(s, 'sorting') ? 5 : 9
  const stand = p.gate && standBy(airfield(s), p.gate),
    trait = traitOf(stand)
  if (p.step === 1 && trait.fuel) return trait.fuel
  const usual = jobTime * (has(s, 'casino') ? 0.5 : 1) * (trait.jobs ?? 1)
  if (p.step !== 0 || !trait.bags) return usual
  return stand.terminal === 'T3' && has(s, 'transfer') ? Math.min(3, usual) : usual * trait.bags
}
