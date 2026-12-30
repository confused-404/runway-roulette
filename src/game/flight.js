import { CurvePath, CubicBezierCurve3, Vector3 } from 'three'
import { airfield, onStrip } from '../airport/airfield.js'
import { dot, sub, normal } from '../geometry/geometry.js'
import { surfacePosition, departurePosition } from './movement.js'

// Where every aircraft is and the path it will fly. No rules, score or timing.

export const district = (seed) => (seed % 2 ? 1 : -1)
export const slots = [
  [-23, 4, 2],
  [20, 4, -6],
  [10, 4, 9],
  [-8, 4, -10],
  [24, 4, 8],
  [-19, 4, 10],
  [6, 4, -9],
  [-24, 4, -8],
]
export const maxFlights = slots.length
function place3([x, z], y = 0.38) {
  return [x, y, z]
}
function local(field, [x, z]) {
  const delta = sub([x, z], field.a)
  return [dot(delta, field.axis), dot(delta, normal(field.axis))]
}
const scaleFor = (r) => (r.id === '20' ? 0.58 : r.a[0] < -10 ? 0.87 : 1)
export function approachName(r, side) {
  const [x, z] = normal(r.axis)
  return Math.abs(z) > Math.abs(x) ? (side * z > 0 ? 'South' : 'North') : side * x > 0 ? 'East' : 'West'
}
const townSide = (seed, r) => district(seed) * (r.axis[0] < -0.5 ? -1 : 1)
export function fix(seed, side, r) {
  if (!r) r = airfield({ seed }).runways[0]
  const scale = scaleFor(r)
  return place3(
    onStrip(r, -11 * scale, side * (side === townSide(seed, r) ? 10 : 7) * scale - 0.65 * r.axis[0]),
    3,
  )
}
export const sideFor = (p, at) => (local(p.field, at)[1] < 0 ? -1 : 1)
export function detour(p, side) {
  const [x, , z] = slots[p.slot]
  const entry = sideFor(p, [x, z])
  return (side === entry ? 0 : 3) + (side === townSide(p.seed, p.field) ? 1 : 0)
}
const between = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k)
// Keep significant turns, independent of the frequency of pointer events.
export function simplify(samples, tolerance = 0.85) {
  const indices = [0, samples.length - 1]
  while (indices.length < 11) {
    let best = tolerance,
      insert,
      index
    for (let j = 1; j < indices.length; j++) {
      const [x, z] = samples[indices[j - 1]],
        end = samples[indices[j]]
      const dx = end[0] - x,
        dz = end[1] - z
      for (let i = indices[j - 1] + 1; i < indices[j]; i++) {
        const [u, v] = samples[i],
          t = Math.max(0, Math.min(1, ((u - x) * dx + (v - z) * dz) / (dx * dx + dz * dz || 1)))
        const d = Math.hypot(u - x - t * dx, v - z - t * dz)
        if (d > best) {
          best = d
          insert = j
          index = i
        }
      }
    }
    if (!insert) break
    indices.splice(insert, 0, index)
  }
  return indices.slice(1).map((i) => samples[i])
}
export const cache = new WeakMap()
export const forgetCurve = (p) => cache.delete(p)
export function curve(p) {
  if ((p.start || p.climb) && cache.has(p)) return cache.get(p)
  if (p.climb) {
    const c = new CurvePath()
    c.add(new CubicBezierCurve3(...p.climb.map((q) => new Vector3(...q))))
    cache.set(p, c)
    return c
  }
  const start = p.start || position(p),
    a = (p.entryAge ?? p.age) * 0.47 + p.slot
  const nodes = [new Vector3(...start)]
  const r = p.field,
    scale = scaleFor(r),
    entry = fix(p.seed, p.route, r)
  const via = p.path?.map(([x, z]) => [x, 3.6, z]) || [entry]
  const [forward] = local(r, [start[0], start[2]])
  if (!p.path && forward < -7 * scale) {
    const shift = Math.min(8 * scale, (-7 * scale - forward) * 1.5)
    via[0] = [entry[0] - r.axis[0] * shift, 3, entry[2] - r.axis[1] * shift]
  }
  const join = new Vector3(...place3(onStrip(r, -10 * scale), 2))
  for (const v of via) {
    const q = new Vector3(...v)
    if (q.distanceTo(nodes.at(-1)) > 1.6 && q.distanceTo(join) > 2) nodes.push(q)
  }
  // Avoid a hairpin when a stroke ends on the runway itself.
  const last = () => local(r, [nodes.at(-1).x, nodes.at(-1).z])
  if (nodes.length > 1 && last()[0] > -10 * scale && Math.abs(last()[1]) < 3 * scale) nodes.pop()
  if (last()[0] > -13 * scale)
    nodes.push(new Vector3(...place3(onStrip(r, -16 * scale, p.route * 4.5 * scale), 2.9)))
  // Round sudden direction reversals by moving the corner onto its inside arc.
  for (let i = 1; i < nodes.length - 1; i++) {
    const q = nodes[i],
      left = nodes[i - 1].clone().sub(q),
      right = nodes[i + 1].clone().sub(q)
    const cut = Math.min(3, left.length() * 0.35, right.length() * 0.35)
    const bend = left.normalize().dot(right.normalize())
    if (bend > 0.1) q.addScaledVector(left, cut * bend * 0.5).addScaledVector(right, cut * bend * 0.5)
  }
  nodes.push(join, new Vector3(...place3(r.a)))
  const tangents = nodes.map((q, i) => {
    if (!i) {
      const heading = new Vector3(6.2 * Math.cos(a), 0, -4.7 * Math.sin(a)).normalize()
      return nodes[1].clone().sub(q).normalize().lerp(heading, 0.28).normalize()
    }
    if (i >= nodes.length - 2) return new Vector3(r.axis[0], -0.162 / scale, r.axis[1]).normalize()
    const incoming = q
        .clone()
        .sub(nodes[i - 1])
        .normalize(),
      outgoing = nodes[i + 1].clone().sub(q).normalize()
    const bisector = incoming.clone().add(outgoing)
    if (bisector.length() < 0.5) return new Vector3(-r.axis[0], 0, -r.axis[1])
    return bisector.normalize()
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
  if (p.start) cache.set(p, c)
  return c
}
export function approach(p, t) {
  return curve(p)
    .getPoint(Math.max(0, Math.min(1, t)))
    .toArray()
}
export function position(p) {
  const t = p.age
  if (p.state === 'Landing') {
    const f = Math.min(1, t / p.duration)
    return f < 0.75 ? approach(p, f / 0.75) : between(place3(p.field.a), place3(p.track[0]), (f - 0.75) * 4)
  }
  if (p.state === 'Going around') return approach(p, t / p.duration)
  if (p.state === 'Taxiing') return place3(surfacePosition(p, t))
  if (p.state === 'At gate') return place3(p.park)
  if (p.state === 'Departing') return departurePosition(p, t)
  if (p.state === 'Diverting') return between(p.start, [Math.sign(p.start[0]) * 38, 6, 16], t / 3)
  const [x, y, z] = slots[p.slot],
    a = t * 0.47 + p.slot
  return [x + 6.2 * Math.sin(a), y + (p.state === 'Holding' ? 0.8 : 0), z + 4.7 * Math.cos(a)]
}
