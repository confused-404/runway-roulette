import { airfield } from '../airport/airfield.js'
import { has } from '../airport/projects.js'
import { luck, roll } from './chance.js'
import { nearestHold } from './airspace.js'
import { paceFactor } from './civic.js'
import { effect, fire, hasEvent } from './effects.js'
import { flightSlots, joinLoop, maxFlights, sides } from './flight.js'
import { freeStands } from './movement.js'
import { airborne, types } from './planes.js'
import {
  airPace,
  arrivalPace,
  crewGap,
  extraFlights,
  fuelShare,
  heavyOdds,
  layoverOdds,
  layoverTime,
  maydayFuel,
  maydayOdds,
  turnaround,
} from './pressure.js'

// How many planes come, how often, and which.
export function demand(s) {
  const plan = airfield(s),
    team = Math.max(1, Math.min(5, s.controllers || 1)),
    late = extraFlights(s)
  // A second runway only helps if it does not cross the first.
  const independent = plan.runways.some((r) =>
    plan.runways.some((q) => q !== r && !r.conflicts.includes(q.id)),
  )
  const capacity = Math.min(maxFlights, plan.stands.length + 2 + Math.ceil(team / 2) + late)
  const groundTime = (has(s, 'deice') ? 2 : 0) + (has(s, 'cargo') ? 1 : 0)
  const interval =
    crewGap[team] * arrivalPace(s) * (independent ? 0.92 : 1) * (has(s, 'express') ? 0.9 : 1) + groundTime
  // Arrivals come in clusters, with a longer gap after each.
  const rhythm = interval * (team > 1 ? [0.6, 1.4, 1, 1][s.count % 4] : 1)
  // The second twin follows right behind the first.
  const delay =
    hasEvent(s, 'twins') && s.count % 2
      ? 1.4
      : Math.max(Math.max(1.5, 5 - late * 0.5), rhythm * paceFactor(s) * effect(s, 'gap'))
  const limit = (team > 1 ? 3 : 2) + (independent ? 1 : 0) + late
  const stack = s.planes.filter((p) => !p.out && (airborne(p) || p.state === 'Going around'))
  const next = incoming(s)
  const blocked =
    s.planes.filter((p) => p.state !== 'Leaving').length >= capacity
      ? 'Bank full'
      : stack.length >= limit
        ? 'Stack full'
        : next.freighter && stack.some((p) => p.freighter)
          ? 'Freight hold'
          : ''
  return { capacity, delay, blocked, initial: team > 3 ? 3 : 2 }
}
export function incoming(s, n = s.count) {
  if (hasEvent(s, 'jumbo') && n % 2) return { kind: 4, freighter: false, id: 'HV' + (101 + n * 17) }
  if (hasEvent(s, 'twins')) {
    const kind = (n >> 1) % 4
    return { kind, id: ['SK', 'FL', 'BJ', 'ST'][kind] + (101 + n * 17) }
  }
  if (hasEvent(s, 'light')) {
    const kind = n % 2 ? 1 : 3
    return { kind, freighter: false, id: ['', 'FL', '', 'ST'][kind] + (101 + n * 17) }
  }
  if (n > 2 && roll(luck(s), 'heavy', n) < heavyOdds(s))
    return { kind: 4, freighter: false, id: 'HV' + (101 + n * 17) }
  const heavyInterval = has(s, 'sorting') ? 3 : 4
  const kind =
    n < 3
      ? n
      : (has(s, 'cargo') || has(s, 'wide')) && (n - 3) % heavyInterval === 0
        ? 4
        : (n + Math.floor(n / 4)) % 4
  const freighter = kind === 4 && has(s, 'cargo') && (!has(s, 'wide') || ((n - 3) / heavyInterval) % 3 !== 2)
  return { kind, freighter, id: ['SK', 'FL', 'BJ', 'ST', freighter ? 'MC' : 'HV'][kind] + (101 + n * 17) }
}
// Beyond the widest supported screen, on a side picked by the seed.
function entry(s) {
  const n = hasEvent(s, 'twins') ? s.count >> 1 : s.count,
    side = (s.seed + n * 3 + (n >> 2)) % 4,
    drift = (((s.seed * 0.37 + n * 0.618) % 1) - 0.5) * 2
  return side % 2 ? [(side === 1 ? 1 : -1) * 62, 6, 12 * drift] : [26 * drift, 6, (side ? 1 : -1) * 44]
}
// A plane at a gate that only needs its last gate job.
export function spawnParked(s) {
  const { id, kind, freighter } = incoming(s),
    [gate] = freeStands(s, { kind, freighter })
  const slot = Array.from({ length: flightSlots }, (_, i) => i).find(
    (i) => !s.planes.some((p) => p.slot === i),
  )
  if (!gate || slot === undefined) return
  const p = { id, ...(kind === 4 ? { freighter } : {}), slot, kind, state: 'At gate', gate: gate.id }
  Object.assign(p, { park: gate.at, step: 2, age: 0, arrived: s.clock, fuel: 50, tank: 50 })
  p.side = wayHome(s, id)
  p.due = p.clock = turnaround(s, p)
  s.count++
  s.planes.push(p)
}
// Where a flight wants to go afterwards, for whoever steers departures.
const wayHome = (s, id) => Object.keys(sides)[Math.floor(roll(luck(s), 'side', id) * 4)]
// `back` is a diverted flight that returns under its old name.
export function spawn(s, underway = 0, back) {
  const slot = Array.from({ length: flightSlots }, (_, i) => i).find(
    (i) => !s.planes.some((p) => p.slot === i),
  )
  if (slot === undefined) return false
  const { id, kind, freighter } = back ?? incoming(s),
    from = entry(s)
  const p = { id, ...(kind === 4 ? { freighter } : {}), slot, kind, state: 'Inbound', fresh: true }
  const at = [from[0], from[2]]
  p.orbit = nearestHold(s, p, at, true) ?? nearestHold(s, p, at)
  if (!p.orbit) return false
  if (hasEvent(s, 'twins') && !back) p.twin = s.count >> 1
  if (!back) s.count++
  p.side = wayHome(s, id)
  p.leg = joinLoop(from, p.orbit, airPace(s))
  p.age = p.leg.time * underway
  // The leg from beyond the map is a warning. It should not cost fuel.
  p.tank = types[kind][2] * fuelShare(s, p)
  p.fuel = p.tank + p.leg.time - p.age
  if (!underway && !back && roll(luck(s), 'mayday', p.id) < maydayOdds(s)) {
    p.mayday = true
    p.fuel = Math.min(p.fuel, maydayFuel + p.leg.time)
    s.notice = 'Mayday · ' + id + ' is low on fuel · Landing it earns a diversion'
    s.ttl = 4
  }
  if (!p.mayday && roll(luck(s), 'layover', id) < layoverOdds(s)) p.layover = layoverTime
  fire(s, 'spawn', p)
  s.planes.push(p)
  return true
}
