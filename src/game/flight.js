import { CurvePath, CubicBezierCurve3, Vector3 } from 'three'
import { along, add, clamp, dist, mul } from '../geometry/geometry.js'
import { center } from './airspace.js'

// Where every aircraft is and the path it will fly. No rules, score or timing.
// A position depends only on the state of the flight and its age, so asking for
// a later age tells where it will be if nobody touches it.

export const district = (seed) => (seed % 2 ? 1 : -1)
export const maxFlights = 16
// Room for those that are on their way out as well.
export const flightSlots = 26
// Beyond the widest screen.
export const beyond = ([x, , z]) => Math.abs(x) > 62 || Math.abs(z) > 44
// Map units per second in the air, by aircraft kind.
export const approachSpeed = [3.8, 3.4, 3.8, 3, 3.4]
export const transitSpeed = 4.2
export const rollout = 3
export const takeoff = 4
export const divertTime = 6
export const loop = { radius: 1.9, rate: 1.05, height: 4.4 }
const cruise = 4
const place3 = ([x, z], y = 0.38) => [x, y, z]
const between = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k)

export function onLoop(tile, angle) {
  const [x, z] = center(tile)
  return [x + loop.radius * Math.sin(angle), loop.height, z + loop.radius * Math.cos(angle)]
}
// A straight leg from anywhere outside a loop that meets it on its tangent.
export function joinLoop(from, tile, pace = 1) {
  const [x, z] = center(tile),
    dx = x - from[0],
    dz = z - from[2],
    d = Math.hypot(dx, dz)
  const phase = d > loop.radius ? Math.atan2(dx, dz) - Math.acos(-loop.radius / d) : Math.atan2(-dx, -dz)
  const to = onLoop(tile, phase)
  return {
    from,
    phase,
    time: Math.max(0.5, Math.hypot(to[0] - from[0], to[2] - from[2]) / (transitSpeed * pace)),
  }
}
// Which way the aircraft is moving over the ground right now.
export function facing(p) {
  const a = position(p),
    b = position(p, 0.05)
  const x = b[0] - a[0],
    z = b[2] - a[2],
    n = Math.hypot(x, z) || 1
  return [x / n, z / n]
}
// Which way off the map a side lies.
export const sides = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

const cache = new WeakMap()
export const forgetCurve = (p) => cache.delete(p)
// The path of a flight that is following tiles or climbing away. A line that
// ends at a runway goes on to its threshold. Any other joins a loop on its last
// tile, or leaves the map there.
export function curve(p) {
  if (cache.has(p)) return cache.get(p)
  const c = p.climb ? climbOut(p) : course(p)
  cache.set(p, c)
  return c
}
function climbOut(p) {
  const c = new CurvePath()
  c.add(new CubicBezierCurve3(...p.climb.map((q) => new Vector3(...q))))
  return c
}
function course(p) {
  const { start, heading: way, field: r, tiles } = p,
    landing = p.state === 'Landing'
  const nodes = [new Vector3(...start)]
  let phase
  for (const [i, tile] of tiles.entries()) {
    const last = i === tiles.length - 1
    if (last && !landing && !p.leave) {
      ;({ phase } = joinLoop(nodes.at(-1).toArray(), tile))
      nodes.push(new Vector3(...onLoop(tile, phase)))
      break
    }
    const q = new Vector3(...place3(center(tile), last && landing ? 2.7 : cruise))
    // The aircraft may already be in the first tile, or past its center.
    if (!last && i < 2 && q.distanceTo(nodes[0]) < 3) continue
    nodes.push(q)
  }
  if (landing)
    nodes.push(new Vector3(r.a[0] - 3 * r.axis[0], 1.15, r.a[1] - 3 * r.axis[1]), new Vector3(...place3(r.a)))
  const tangents = nodes.map((q, i) => {
    if (!i) {
      const ahead = nodes[1].clone().sub(q).normalize()
      return ahead.lerp(new Vector3(way[0], 0, way[1]), 0.45).normalize()
    }
    if (landing && i >= nodes.length - 2) return new Vector3(r.axis[0], -0.26, r.axis[1]).normalize()
    if (i === nodes.length - 1) {
      if (p.leave) return new Vector3(sides[p.leave][0], 0, sides[p.leave][1])
      return new Vector3(Math.cos(phase), 0, -Math.sin(phase))
    }
    const before = q
        .clone()
        .sub(nodes[i - 1])
        .normalize(),
      after = nodes[i + 1].clone().sub(q).normalize()
    const middle = before.clone().add(after)
    return middle.length() < 0.3 ? after : middle.normalize()
  })
  const c = new CurvePath()
  for (let i = 1; i < nodes.length; i++) {
    const u = nodes[i - 1],
      v = nodes[i],
      h = Math.min(7, u.distanceTo(v) * 0.39)
    const seg = new CubicBezierCurve3(
      u,
      u.clone().addScaledVector(tangents[i - 1], h),
      v.clone().addScaledVector(tangents[i], -h),
      v,
    )
    seg.arcLengthDivisions = 36
    c.add(seg)
  }
  c.phase = phase
  return c
}
export function approach(p, t) {
  return curve(p).getPoint(clamp(t)).toArray()
}
// How fast a departure moves over the ground when its takeoff is complete.
export function takeoffSpeed(p) {
  const run = dist(p.track.at(-1), p.field.b)
  return mul(p.field.axis, ((run + 9) * 1.38) / takeoff)
}
// Rolling along the pavement, `t` seconds after setting off.
export const surfacePosition = (p, t) => along(p.track, progress(p, t))
// How much of its track a plane has covered. One that leaves a gate backs out
// slowly over the first `part` of it, then stands there for `hold` seconds.
export function progress(p, t) {
  if (!p.back) return t / p.travel
  const { part, roll, hold } = p.back
  if (t < roll) return (part * t) / roll
  const left = p.travel - roll - hold
  if (t < roll + hold || left < 1e-6) return part
  return part + ((1 - part) * (t - roll - hold)) / left
}
export const backing = (p) => p.state === 'Taxiing' && !!p.back && p.age < p.back.roll + p.back.hold
function departurePosition(p, t) {
  if (t < p.travel) return place3(surfacePosition(p, t))
  const k = clamp((t - p.travel) / takeoff)
  const a = p.track.at(-1),
    run = dist(a, p.field.b)
  const [x, z] = add(a, mul(p.field.axis, (run + 9) * k * (0.62 + 0.38 * k)))
  // Flights that somebody steers level off among the others. The rest climb
  // over them.
  const height = p.steer ? loop.height - 0.38 : 7
  return [x, 0.38 + height * Math.max(0, (k - 0.51) / 0.49) ** 2, z]
}
// Which way a plane on a taxiway points, also when it stands still. Its nose
// is toward the terminal while it backs out.
export function rollingWay(p) {
  const a = surfacePosition(p, Math.max(0, Math.min(p.age, p.travel) - 0.05)),
    b = surfacePosition(p, Math.min(p.travel, p.age + 0.05))
  const x = b[0] - a[0],
    z = b[1] - a[1],
    n = Math.hypot(x, z)
  const way = p.back && p.age <= p.back.roll + 0.05 ? -1 : 1
  return n > 1e-4 ? [(way * x) / n, (way * z) / n] : null
}
// Whether a plane on the ground stands still.
export const still = (p) => !!(p.stop || p.stuck || p.pause) && p.state === 'Taxiing'
// Where a flight is, or will be in `later` seconds.
export function position(p, later = 0) {
  const t = p.age + (later && still(p) ? 0 : later)
  switch (p.state) {
    case 'Landing': {
      if (t < p.flight) return approach(p, t / p.flight)
      const done = p.flight + rollout
      if (t >= done) return place3(surfacePosition(p, t - done))
      const k = (t - p.flight) / rollout
      return between(place3(p.field.a), place3(p.track[0]), k * (1.35 - 0.35 * k))
    }
    case 'Flying':
      if (t < p.flight || p.leave) return approach(p, t / p.flight)
      return onLoop(p.orbit, p.phase + (t - p.flight) * loop.rate)
    case 'Going around':
      if (t < p.duration) return approach(p, t / p.duration)
      return onLoop(p.orbit, p.phase + (t - p.duration) * loop.rate)
    case 'Taxiing':
      return place3(p.track ? surfacePosition(p, t) : p.park)
    case 'At gate':
      return place3(p.park)
    case 'Departing':
      return departurePosition(p, t)
    case 'Diverting':
    case 'Leaving': {
      const [x, y, z] = p.start
      // Straight on after takeoff, still climbing and picking up speed.
      if (p.away) {
        const far = t + 0.12 * t * t
        return [x + p.away[0] * far, y + 4 * (1 - Math.exp(-1.6 * t)), z + p.away[1] * far]
      }
      const far = p.leave
        ? [x + sides[p.leave][0] * 26, z + sides[p.leave][1] * 26]
        : Math.abs(x) * 0.6 > Math.abs(z)
          ? [Math.sign(x) * 58, z]
          : [x, Math.sign(z || 1) * 38]
      return between(p.start, place3(far, 6), t / divertTime)
    }
    case 'Inbound': {
      const { from, phase, time } = p.leg
      if (t < time) return between(from, onLoop(p.orbit, phase), t / time)
      return onLoop(p.orbit, phase + (t - time) * loop.rate)
    }
  }
  return onLoop(p.orbit, (p.phase ?? 0) + t * loop.rate)
}
