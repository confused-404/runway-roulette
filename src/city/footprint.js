import {
  EPS,
  mix,
  dist,
  inside,
  coordinate,
  intersections,
  pointDistance,
  sub,
  dot,
} from '../geometry/geometry.js'
import { difference, area, contains } from '../geometry/shapes.js'

// Spatial queries over any region, holes included. Fences, tunnels, lots and
// the board's land estimates all ask the same object.
export function makeFootprint(region) {
  if (!region.length) throw Error('Missing airport land')
  const border = region.flatMap((ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]))
  const xs = region.flat().map((p) => p[0]),
    zs = region.flat().map((p) => p[1])
  const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
  const apart = (a, b, c, d) => c < box[0] || a > box[2] || d < box[1] || b > box[3]
  const owns = (p, margin = 0) => {
    if (apart(p[0] - margin, p[1] - margin, p[0] + margin, p[1] + margin)) return false
    const within = contains(region, p)
    if (margin <= 0 ? !within : within) return within
    if (!margin) return true
    const near = border.some(([a, b]) => pointDistance(p, a, b) < Math.abs(margin) - EPS)
    return margin > 0 ? near : !near
  }
  // Clip an edge to the land as intervals along it.
  function clip(a, b) {
    if (apart(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])))
      return []
    const d = sub(b, a),
      size = dot(d, d) || 1
    const cuts = [0, 1]
    for (const [u, v] of border)
      for (const p of intersections(a, b, u, v)) cuts.push(dot(sub(p, a), d) / size)
    cuts.sort((x, y) => x - y)
    const result = []
    for (let i = 1; i < cuts.length; i++) {
      const [lo, hi] = [cuts[i - 1], cuts[i]]
      if (hi - lo < 1e-5 || !contains(region, mix(a, b, (lo + hi) / 2))) continue
      if (result.length && lo - result.at(-1)[1] < 1e-5) result.at(-1)[1] = hi
      else result.push([lo, hi])
    }
    return result
  }
  const covers = (polygon) => area(difference([polygon], region)) < 1e-3
  function intersects(polygon) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const [x, z] of polygon) {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
    }
    if (apart(x0, z0, x1, z1)) return false
    if (polygon.some((p) => contains(region, p)) || region.some((ring) => inside(ring[0], polygon)))
      return true
    return polygon.some((p, i) => {
      const q = polygon[(i + 1) % polygon.length]
      return border.some(([u, v]) => intersections(p, q, u, v).length)
    })
  }
  return { region, area: area(region), border, box, owns, clip, covers, intersects }
}
export function trace(path, footprint) {
  const inner = [],
    outer = []
  let mode, current
  const push = (kind, a, b) => {
    if (dist(a, b) < 1e-4) return
    if (mode !== kind || !current || dist(current.at(-1), a) > 1e-3) {
      current = [coordinate(a)]
      ;(kind ? inner : outer).push(current)
      mode = kind
    }
    current.push(coordinate(b))
  }
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    let at = 0
    for (const [lo, hi] of footprint.clip(a, b)) {
      push(false, mix(a, b, at), mix(a, b, lo))
      push(true, mix(a, b, lo), mix(a, b, hi))
      at = hi
    }
    push(false, mix(a, b, at), b)
  }
  return { inner, outer }
}
export function streetCrossings(city, footprint) {
  return city.streets.flatMap(({ path, kind }) =>
    trace(path, footprint).inner.map((points) => {
      if (kind === 'bridge') throw Error('Expansion would remove a river crossing')
      const tunnel = { kind, points, start: points[0], end: points.at(-1), portals: [] }
      if (dist(tunnel.start, path[0]) > 0.01) tunnel.portals.push([tunnel.start, points[1]])
      if (dist(tunnel.end, path.at(-1)) > 0.01) tunnel.portals.push([tunnel.end, points.at(-2)])
      return tunnel
    }),
  )
}
// Portions of a private street or path that survive outside a region.
export const outside = (path, footprint) => trace(path, footprint).outer
