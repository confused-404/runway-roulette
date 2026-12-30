import { aircraftSize, airfield } from '../airport/airfield.js'
import { dist, pointDistance } from '../geometry/geometry.js'
import { extra, hasEvent } from './effects.js'
import { position, rollout, takeoff, transitSpeed } from './flight.js'
import { airPace } from './pressure.js'
import { truckAt } from './trucks.js'

// Which planes touch, and which are about to. Every order is allowed, so this
// is where a bad one shows.
const inAir = [0, 0.5, 0.6, 0.75],
  onGround = [0, 0.36, 0.42, 0.46],
  truckSize = 0.2
// Planes this far apart in height pass each other.
const layer = 1.2
export const crashWarning = 4
export const bumpTime = 10

const reach = (s, p, air) => {
  if (!air) return onGround[aircraftSize(p.kind)]
  const puffed = hasEvent(s, 'inflated') ? 1.6 : 1
  return (inAir[aircraftSize(p.kind)] * puffed) / (1 + extra(s, 'slim') / 100)
}
export const flying = (p) =>
  ['Inbound', 'Flying', 'Holding', 'Going around'].includes(p.state) ||
  (p.state === 'Landing' && p.age < p.flight)
// Moving too fast to get away with a bump.
const fast = (p) =>
  p.state === 'Departing' || flying(p) || (p.state === 'Landing' && p.age < p.flight + rollout)
// New arrivals keep out of everybody's way until somebody moves them, and
// flights that leave are above it all.
const solid = (p) =>
  !p.fresh && p.state !== 'Diverting' && p.state !== 'Leaving' && !(p.state === 'Departing' && lifted(p))
const lifted = (p) => !p.steer && p.age > p.travel + takeoff * 0.62
// How far two places are from touching. Infinity if they are at different heights.
function gap(s, a, b, at, to) {
  if (Math.abs(at[1] - to[1]) > layer) return Infinity
  const high = at[1] > 0.9 && to[1] > 0.9
  if (high && hasEvent(s, 'ghosts')) return Infinity
  return Math.hypot(at[0] - to[0], at[2] - to[2]) - reach(s, a, high) - reach(s, b, high)
}
const pairOf = (a, b) => (a.id < b.id ? a.id + '+' + b.id : b.id + '+' + a.id)
function* pairs(s) {
  const list = s.planes.filter(solid)
  for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) yield [list[i], list[j]]
}

// Everything that touches right now and did not a moment ago:
//   { planes, truck, at, crash }   a crash is one that somebody loses a life for
// `s.touching` remembers pairs until they have come apart again.
export function contacts(s) {
  const found = [],
    before = s.touching ?? [],
    touching = []
  const note = (key, hit, distance) => {
    if (distance > (before.includes(key) ? 0.12 : 0)) return
    touching.push(key)
    if (!before.includes(key)) found.push(hit)
  }
  for (const [a, b] of pairs(s)) {
    const at = position(a),
      to = position(b)
    note(
      pairOf(a, b),
      { planes: [a, b], at: [(at[0] + to[0]) / 2, (at[2] + to[2]) / 2], crash: fast(a) || fast(b) },
      gap(s, a, b, at, to),
    )
  }
  for (const t of s.trucks ?? []) {
    const { at, on } = truckAt(t)
    if (on !== 'taxi' && on !== 'link') continue
    for (const p of s.planes) {
      if (!solid(p) || p.state === 'At gate') continue
      const [x, y, z] = position(p)
      if (y > 0.9) continue
      note(
        t.id + '+' + p.id,
        { planes: [p], truck: t, at, crash: fast(p) },
        dist([x, z], at) - onGround[aircraftSize(p.kind)] - truckSize,
      )
    }
  }
  s.touching = touching
  return found
}
export const warningTime = (s) => (hasEvent(s, 'fog') ? 0 : Math.max(1.5, crashWarning + extra(s, 'warning')))
// Pairs that will touch soon if nobody does anything, the soonest first.
export function warnings(s, within = warningTime(s)) {
  const out = [],
    places = new Map()
  if (!within) return out
  const place = (p, i) => {
    if (!places.has(p)) places.set(p, [])
    return (places.get(p)[i] ??= position(p, i * 0.25))
  }
  const steps = Math.ceil(within / 0.25),
    // Two flights cannot close in faster than this.
    far = (2 * transitSpeed * Math.max(1, airPace(s)) + 1) * within
  for (const [a, b] of pairs(s)) {
    if (s.touching?.includes(pairOf(a, b))) continue
    if (dist([place(a, 0)[0], place(a, 0)[2]], [place(b, 0)[0], place(b, 0)[2]]) > far) continue
    for (let i = 0; i <= steps; i++) {
      const at = place(a, i),
        to = place(b, i)
      if (gap(s, a, b, at, to) > 0) continue
      out.push({
        ids: [a.id, b.id],
        at: at.map((n, k) => (n + to[k]) / 2),
        time: i * 0.25,
        crash: fast(a) || fast(b),
      })
      break
    }
  }
  for (const t of s.trucks ?? []) {
    if (!['taxi', 'link'].includes(truckAt(t).on) && !t.kinds?.some((k) => k === 'taxi' || k === 'link'))
      continue
    for (const p of s.planes) {
      if (!solid(p) || p.state === 'At gate' || s.touching?.includes(t.id + '+' + p.id)) continue
      for (let i = 0; i <= steps; i++) {
        const q = truckAt(t, i * 0.25),
          to = place(p, i)
        if (to[1] > 0.9 || (q.on !== 'taxi' && q.on !== 'link')) continue
        if (dist(q.at, [to[0], to[2]]) > onGround[aircraftSize(p.kind)] + truckSize) continue
        out.push({ ids: [t.id, p.id], at: to, time: i * 0.25, crash: fast(p) })
        break
      }
    }
  }
  return out.sort((a, b) => a.time - b.time)
}
// Two planes that pass this close in the air, without touching, were lucky.
export const closeCall = 0.7
export function closeCalls(s) {
  const found = []
  s.now.close ??= []
  for (const [a, b] of pairs(s)) {
    if (!flying(a) || !flying(b) || (a.state === 'Holding' && b.state === 'Holding')) continue
    const key = pairOf(a, b)
    if (s.now.close.includes(key)) continue
    const now = gap(s, a, b, position(a), position(b))
    // Only once they are past each other.
    if (now > closeCall || now < 0 || gap(s, a, b, position(a, 0.3), position(b, 0.3)) < now) continue
    s.now.close.push(key)
    found.push([a, b])
  }
  return found
}
// Whether a flight could follow its path to the end without touching anybody.
// Only the scripted dispatcher asks. Players find out.
export function pathClear(s, candidate, time, room = 0.25) {
  // Two that touch already have to be let apart.
  const others = s.planes.filter(
    (q) => q.id !== candidate.id && solid(q) && !s.touching?.includes(pairOf(q, candidate)),
  )
  for (let t = 0; t <= time; t += 0.25) {
    const at = position(candidate, t)
    for (const q of others) if (gap(s, candidate, q, at, position(q, t)) < room) return false
  }
  return true
}
// Which runway a point lies on, if any.
export const runwayUnder = (s, at) =>
  airfield(s).runways.find((r) => pointDistance(at, r.a, r.b) < r.width / 2 + 0.3)?.id
