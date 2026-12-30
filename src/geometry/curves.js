import {
  add,
  sub,
  mul,
  mix,
  dist,
  unit,
  normal,
  dot,
  cross,
  intersections,
  pointDistance,
} from './geometry.js'

// Seeded stream. Give each block its own so one change never reshuffles a city.
export function random(seed) {
  let value = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ (seed >>> 13)) >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let t = Math.imul(value ^ (value >>> 15), 1 | value)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Evenly spaced points on an open or closed line.
export function resample(line, step, closed = false) {
  const path = closed ? [...line, line[0]] : line
  let total = 0
  for (let i = 1; i < path.length; i++) total += dist(path[i - 1], path[i])
  const n = Math.max(closed ? 3 : 1, Math.round(total / step))
  const out = [path[0]]
  let done = 0,
    k = 1
  for (let i = 1; i < path.length; i++) {
    const span = dist(path[i - 1], path[i])
    while (k < n && (k * total) / n <= done + span) {
      out.push(mix(path[i - 1], path[i], ((k * total) / n - done) / (span || 1)))
      k++
    }
    done += span
  }
  if (!closed) out.push(path.at(-1))
  return out
}
// Catmull-Rom through a few surveyed points: long, calm bends.
export function smooth(controls, step = 0.8) {
  const at = (i) => controls[Math.max(0, Math.min(controls.length - 1, i))]
  const fine = [controls[0]]
  for (let i = 1; i < controls.length; i++) {
    const [p, a, b, q] = [at(i - 2), at(i - 1), at(i), at(i + 1)]
    for (let k = 1; k <= 16; k++) {
      const t = k / 16
      fine.push(
        [0, 1].map(
          (j) =>
            0.5 *
            (2 * a[j] +
              (b[j] - p[j]) * t +
              (2 * p[j] - 5 * a[j] + 4 * b[j] - q[j]) * t * t +
              (3 * a[j] - p[j] - 3 * b[j] + q[j]) * t * t * t),
        ),
      )
    }
  }
  return resample(fine, step)
}
// Lay a road out the way it is staked: straights joined by circular arcs of
// one radius, eased only where the straights are too short to fit it.
export function align(points, radius, step = 0.6) {
  const out = [points[0]]
  const tangents = points.map((b, i) => {
    if (!i || i === points.length - 1) return 0
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(unit(points[i - 1], b), unit(b, points[i + 1])))))
    return turn < 0.01 || turn > 3 ? 0 : radius * Math.tan(turn / 2)
  })
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
    if (!tangents[i]) {
      out.push(b)
      continue
    }
    const room = (j) => (dist(b, points[j]) * tangents[i]) / Math.max(1e-6, tangents[i] + tangents[j])
    const t = Math.min(tangents[i], room(i - 1) * 0.98, room(i + 1) * 0.98)
    const [u, v] = [unit(a, b), unit(b, c)]
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(u, v)))),
      r = t / Math.tan(turn / 2)
    const start = sub(b, mul(u, t)),
      inward = mul(normal(u), Math.sign(cross(u, v)))
    const n = Math.max(2, Math.ceil(turn / 0.1))
    for (let k = 0; k <= n; k++) {
      const s = (turn * k) / n
      out.push(add(start, add(mul(u, r * Math.sin(s)), mul(inward, r * (1 - Math.cos(s))))))
    }
  }
  out.push(points.at(-1))
  return resample(out, step)
}
// Replace each corner with a tangent curve.
export function fillet(line, radius) {
  const out = [line[0]]
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b, c] = [line[i - 1], line[i], line[i + 1]]
    const bend = dot(unit(a, b), unit(b, c))
    if (bend > 0.985) {
      out.push(b)
      continue
    }
    const r = Math.min(radius, 0.48 * dist(a, b), 0.48 * dist(b, c))
    out.push(...bezier(add(b, mul(unit(b, a), r)), b, add(b, mul(unit(b, c), r)), 6))
  }
  out.push(line.at(-1))
  return out
}
export function bezier(a, b, c, n = 8) {
  return Array.from({ length: n + 1 }, (_, i) => mix(mix(a, b, i / n), mix(b, c, i / n), i / n))
}
export function tangent(line, i) {
  return unit(line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)])
}
export function lineDistance(p, line) {
  let best = Infinity
  for (let i = 1; i < line.length; i++) best = Math.min(best, pointDistance(p, line[i - 1], line[i]))
  return best
}
// Crossings of two open lines as { at, i, j }, in order along the first.
export function crossings(a, b) {
  const hits = []
  for (let i = 1; i < a.length; i++) {
    const [p, q] = [a[i - 1], a[i]]
    for (let j = 1; j < b.length; j++) {
      const [u, v] = [b[j - 1], b[j]]
      if (Math.max(p[0], q[0]) < Math.min(u[0], v[0]) || Math.min(p[0], q[0]) > Math.max(u[0], v[0])) continue
      if (Math.max(p[1], q[1]) < Math.min(u[1], v[1]) || Math.min(p[1], q[1]) > Math.max(u[1], v[1])) continue
      const [at] = intersections(p, q, u, v)
      if (at && !hits.some((h) => dist(h.at, at) < 0.01)) hits.push({ at, i, j })
    }
  }
  return hits.sort((x, y) => x.i - y.i || dist(a[x.i - 1], x.at) - dist(a[y.i - 1], y.at))
}
// Portions of an infinite line inside a region, as distance intervals.
export function chords(region, origin, dir) {
  const cuts = []
  for (const ring of region)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length]
      const u = cross(dir, sub(a, origin)),
        v = cross(dir, sub(b, origin))
      if (u > 0 === v > 0) continue
      cuts.push(dot(sub(mix(a, b, u / (u - v)), origin), dir))
    }
  cuts.sort((a, b) => a - b)
  const out = []
  for (let i = 1; i < cuts.length; i += 2) if (cuts[i] - cuts[i - 1] > 1e-3) out.push([cuts[i - 1], cuts[i]])
  return out
}
// Smallest rectangle around a ring, aligned with one of its own sides.
// Streets inherit the bearing of whatever road the land already faces.
export function frame(ring) {
  let best
  const seen = new Set()
  for (let i = 0; i < ring.length; i++) {
    const b = ring[(i + 1) % ring.length]
    if (dist(ring[i], b) < 0.3) continue
    const axis = unit(ring[i], b),
      side = normal(axis)
    const bearing = Math.round((Math.atan2(axis[1], axis[0]) * 60) / Math.PI) % 30
    if (seen.has(bearing)) continue
    seen.add(bearing)
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const p of ring) {
      const x = dot(p, axis),
        z = dot(p, side)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
    }
    const w = x1 - x0,
      d = z1 - z0
    if (best && best.long * best.short <= w * d) continue
    const center = add(mul(axis, (x0 + x1) / 2), mul(side, (z0 + z1) / 2))
    best = w >= d ? { axis, long: w, short: d, center } : { axis: side, long: d, short: w, center }
  }
  return best ?? { axis: [1, 0], long: 0, short: 0, center: ring[0] }
}
