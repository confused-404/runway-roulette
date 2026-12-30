import { turnReach } from '../airport/taxi.js'
import {
  airfield,
  aircraftSize,
  standBy,
  stripBy,
  taxiRoute,
  runwayFits,
  portalsFor,
} from '../airport/airfield.js'
import { mainId } from '../airport/ids.js'
import {
  dist,
  segmentDistance,
  pointDistance,
  sub,
  add,
  mul,
  along,
  length,
  clamp,
  finite,
  mix,
  coordinate,
  dot,
  unit,
} from '../geometry/geometry.js'
import { has } from '../airport/projects.js'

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
export function freeStands(s, p) {
  const plan = airfield(s)
  return plan.stands.filter((g) => permittedGate(plan, p, g) && !s.planes.some((q) => q.gate === g.id))
}
export function gateReason(s, p, gate) {
  const plan = airfield(s)
  if (!gate) return 'Gate unavailable'
  if (!permittedGate(plan, p, gate))
    return gate.size < aircraftSize(p.kind)
      ? 'Stand too small for this flight'
      : gate.role === 'cargo'
        ? 'Cargo flights only'
        : 'Use the cargo stand'
  if (s.planes.some((q) => q.gate === gate.id)) return 'Gate occupied'
  return ''
}
export function validIntent(plan, p, arrival, value) {
  if (
    !value ||
    typeof value !== 'object' ||
    !Array.isArray(value.stroke) ||
    !value.stroke.length ||
    value.stroke.length > 12
  )
    return false
  if (!value.stroke.every((q) => finite(q) && Math.abs(q[0]) <= 38 && Math.abs(q[1]) <= 23)) return false
  const strip = chosenRunway(plan, p)
  const stand = standBy(plan, value.gate)
  if (!stand || !finite(value.portal) || (!arrival && stand.id !== p.gate)) return false
  const options = portalsFor(strip, aircraftSize(p.kind), arrival)
  return options.some((q) => dist(q, value.portal) < 0.001)
}
export function taxiIntent(plan, p, arrival, gate, stroke) {
  const strip = chosenRunway(plan, p)
  const options = portalsFor(strip, aircraftSize(p.kind), arrival)
  const last = stroke.at(-1)
  const portal = options.slice().sort((a, b) => dist(a, last) - dist(b, last))[0]
  return { gate, portal, stroke }
}
// Cut corners inside the taxiway shoulders. Each clearance keeps this
// exact centerline for drawing, conflict windows and movement.
export function roundTurns(line, stop) {
  const out = [line[0]]
  for (let i = 1; i < line.length - 1; i++) {
    const a = line[i - 1],
      b = line[i],
      c = line[i + 1]
    const turn = dot(unit(a, b), unit(b, c))
    if (turn > 0.995 || turn < -0.96 || i === stop) {
      out.push(b)
      continue
    }
    const radius = Math.min(turnReach, 0.45 * dist(a, b), 0.45 * dist(b, c))
    const start = add(b, mul(unit(b, a), radius)),
      end = add(b, mul(unit(b, c), radius))
    for (let k = 0; k <= 6; k++) {
      const t = k / 6
      out.push(coordinate(mix(mix(start, b, t), mix(b, end, t), t)))
    }
  }
  out.push(line.at(-1))
  return out
}
export function dispatchPlan(s, p, arrival, gate, short = p.short, closed = [], intent = p.taxi) {
  const plan = airfield(s),
    strip = chosenRunway(plan, p)
  const size = aircraftSize(p.kind),
    stand = standBy(plan, gate)
  const pad = !arrival && size > 1 && plan.facilities.find((f) => f.kind === 'deice')
  const via = pad ? [pad.at] : []
  if (!pad) closed = [...closed, 'ice-in', 'ice-out']
  if (intent?.gate !== gate) intent = null
  const path = taxiRoute(plan, stand, strip, size, arrival ? 'arrival' : 'departure', {
    short,
    via,
    closed,
    intent,
  })
  if (!path) return null
  const stop = pad ? path.points.findIndex((q) => dist(q, pad.at) < 0.001) : -1
  const points = roundTurns(path.points, stop)
  const padIndex = pad ? points.findIndex((q) => dist(q, pad.at) < 0.001) : -1
  const distance = length(points)
  // Align the timing of the plan and the simulation. A short midfield entry
  // speeds up departure only when there is enough pavement left for the aircraft.
  const fast = !arrival && dist(path.portal, strip.a) > 0.1
  const express =
    fast && has(s, 'express') && Math.abs(path.portal[0] - (strip.axis[0] > 0 ? -2 : 2.4)) < 0.01
  const base = arrival ? 4 : express ? 1 : fast ? 2.5 : 4
  const taxiTime = Math.max(base, distance / (express ? 6 : 4.6))
  const dwell = pad ? 3 : 0
  return {
    points,
    portal: path.portal,
    padIndex,
    dwell,
    taxiTime,
    crossings: path.crossings,
    fast,
    distance,
  }
}
export function taxiSnapshot(path) {
  return { track: path.points, travel: path.taxiTime, wait: path.dwell, padIndex: path.padIndex }
}
function distanceAtPad(p) {
  return p.padIndex >= 0 ? length(p.track.slice(0, p.padIndex + 1)) / length(p.track) : Infinity
}
export function treating(p) {
  if (!p.wait || p.state !== 'Departing') return 0
  const t = p.age - distanceAtPad(p) * p.travel
  return t < 0 ? 0 : Math.max(0, p.wait - t)
}
export function surfacePosition(p, t) {
  const pause = p.wait ? clamp(t - distanceAtPad(p) * p.travel, 0, p.wait) : 0
  return along(p.track, (t - pause) / p.travel)
}
export function departurePosition(p, t) {
  const travel = p.travel + p.wait
  if (t < travel) {
    const [x, z] = surfacePosition(p, t)
    return [x, 0.38, z]
  }
  const k = clamp((t - travel) / 4)
  const a = p.track.at(-1),
    run = dist(a, p.field.b)
  const [x, z] = add(a, mul(p.field.axis, (run + 9) * k * (0.62 + 0.38 * k)))
  return [x, 0.38 + 4 * Math.max(0, (k - 0.51) / 0.49) ** 2, z]
}

// A commitment freezes its ground polyline and runway geometry. A board
// decision may extend the pavement while these time windows are still live.
export function runwayWindow(p) {
  if (p.state !== 'Landing' && p.state !== 'Departing') return null
  const inbound = p.state === 'Landing'
  // Protect final approach and the departure roll. Restrict crossings near
  // the runway separately by their exact taxi times, including any pad wait.
  const start = inbound ? Math.max(0, p.duration * 0.75 - 6) : Math.max(0, p.travel + p.wait - 0.75)
  return { start: start - p.age, end: p.duration - p.age }
}
export function schedule(p) {
  const landing = p.state === 'Landing',
    departing = p.state === 'Departing'
  if (!landing && !departing && p.state !== 'Taxiing') return []
  const slots = [],
    r = p.field
  if (landing || departing)
    slots.push({
      type: 'strip',
      id: r.id,
      a: r.a,
      b: r.b,
      ...runwayWindow(p),
      width: r.width,
    })
  let time = (landing ? p.duration : 0) - p.age
  const total = length(p.track)
  for (let i = 1; i < p.track.length; i++) {
    const a = p.track[i - 1],
      b = p.track[i]
    const end = time + (p.travel * dist(a, b)) / total
    if (end > 0) slots.push({ type: 'taxi', a, b, start: time, end })
    time = end
    if (i === p.padIndex && p.wait) {
      if (time + p.wait > 0) slots.push({ type: 'pad', a: b, b, start: time, end: time + p.wait })
      time += p.wait
    }
  }
  return slots
}
function overlapAt(slot, t) {
  return mix(slot.a, slot.b, clamp((t - slot.start) / (slot.end - slot.start || 1)))
}
export function near(a, b) {
  const lo = Math.max(a.start, b.start),
    hi = Math.min(a.end, b.end)
  if (hi <= lo) return false
  const margin = (a.width ? a.width / 2 : 0.44) + (b.width ? b.width / 2 : 0.44)
  if (a.type === 'strip' && b.type === 'strip')
    return a.id === b.id || segmentDistance(a.a, a.b, b.a, b.b) < margin
  if (b.type === 'strip') return near(b, a)
  if (a.type === 'strip') return segmentDistance(a.a, a.b, overlapAt(b, lo), overlapAt(b, hi)) < margin
  // Relative motion is linear over the shared part of two timed segments.
  // Opposite ends of the same long taxiway are allowed to move independently.
  const start = sub(overlapAt(a, lo), overlapAt(b, lo))
  const end = sub(overlapAt(a, hi), overlapAt(b, hi))
  return pointDistance([0, 0], start, end) < margin
}
export function conflict(s, candidate) {
  const windows = schedule(candidate)
  for (const plane of s.planes) {
    if (plane.id === candidate.id) continue
    const a = runwayWindow(candidate),
      b = runwayWindow(plane)
    if (a && b && plane.runway === candidate.runway) {
      if (plane.kind === 4 && candidate.kind !== 4 && a.start >= b.end && a.start < b.end + 6)
        return 'Heavy wake expected · ' + plane.id
      if (candidate.kind === 4 && plane.kind !== 4 && b.start >= a.end && b.start < a.end + 6)
        return 'Heavy wake would block · ' + plane.id
    }
    for (const other of schedule(plane))
      for (const next of windows) {
        if (!near(other, next)) continue
        if (other.type === 'strip' && next.type === 'strip') {
          return other.id === next.id ? 'Runway occupied' : 'Intersecting runway · ' + plane.id
        }
        if (other.type === 'pad' || next.type === 'pad') return 'De-icing pad reserved · ' + plane.id
        if (other.type === 'strip' || next.type === 'strip') return 'Runway crossing reserved · ' + plane.id
        return 'Taxiway occupied · ' + plane.id
      }
  }
  return ''
}
export function servicePool(s, p) {
  if (p.step === 0 && p.freighter) return 'loader'
  return ['bags', 'fuel', 'tug'][p.step]
}
export function serviceCapacity(s, p) {
  const pool = servicePool(s, p)
  return (pool === 'loader' && has(s, 'sorting')) || (pool === 'fuel' && has(s, 'maintenance')) ? 2 : 1
}
export function serviceSeconds(s, p) {
  if (p.step === 0 && p.freighter) return has(s, 'sorting') ? 2 : 4
  if (p.step === 0 && p.gate?.startsWith('S') && has(s, 'transfer')) return 1
  if (p.step === 0 && p.gate?.startsWith('W')) return 4.5
  return has(s, 'casino') ? 1.5 : 3
}
