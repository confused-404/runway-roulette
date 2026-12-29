import { EPS, add, sub, mul, mix, dist, finite, inside, overlap, coordinate } from './geometry.js'

// Parcels are a union of rectangular leases. Compute the exterior once,
// including the inside edges of any protected islands. Spatial tests use the
// same decomposition as fences, tunnels and the board's land estimates.
function extents({ id, polygon }) {
  if (polygon.length !== 4 || !polygon.every(finite)) throw Error(id + ': invalid land parcel')
  const [[l, t], [x, y], [r, b], [u, v]] = polygon
  if (l >= r || t >= b || x !== r || y !== t || u !== l || v !== b)
    throw Error(id + ': expected rectangular land parcel')
  return [l, t, r, b]
}
function interval(a, b, box, margin = 0) {
  let first = 0,
    last = 1
  for (let i = 0; i < 2; i++) {
    const d = b[i] - a[i],
      lo = box[i] - margin,
      hi = box[i + 2] + margin
    if (Math.abs(d) < EPS) {
      if (a[i] < lo - EPS || a[i] > hi + EPS) return null
      continue
    }
    const t = (lo - a[i]) / d,
      u = (hi - a[i]) / d
    first = Math.max(first, Math.min(t, u))
    last = Math.min(last, Math.max(t, u))
    if (first > last + EPS) return null
  }
  return [first, last]
}
export function makeFootprint(land) {
  if (!land.length) throw Error('Missing airport land')
  const boxes = land.map(extents)
  const xs = [...new Set(boxes.flatMap((b) => [b[0], b[2]]))].sort((a, b) => a - b)
  const zs = [...new Set(boxes.flatMap((b) => [b[1], b[3]]))].sort((a, b) => a - b)
  const owns = ([x, z], margin = 0) =>
    boxes.some(
      ([l, t, r, b]) =>
        x >= l - margin - EPS && x <= r + margin + EPS && z >= t - margin - EPS && z <= b + margin + EPS,
    )
  const cells = [],
    border = [],
    unowned = []
  let area = 0
  for (let i = 1; i < xs.length; i++)
    for (let j = 1; j < zs.length; j++) {
      const x = xs[i - 1],
        u = xs[i],
        z = zs[j - 1],
        v = zs[j]
      const center = [(x + u) / 2, (z + v) / 2]
      const polygon = [
        [x, z],
        [u, z],
        [u, v],
        [x, v],
      ]
      if (!owns(center)) {
        unowned.push(center)
        continue
      }
      area += (u - x) * (v - z)
      cells.push(polygon)
      for (let k = 0; k < 4; k++) {
        const a = polygon[k],
          b = polygon[(k + 1) % 4],
          mid = mix(a, b, 0.5)
        if (!owns(add(mid, mul(sub(mid, center), 0.001)))) border.push([a, b])
      }
    }
  // Clip a complete edge, even if both ends are outside or happen to be
  // inside separate leases. Coalesce adjacent intervals at internal seams.
  function clip(a, b, margin = 0) {
    const intervals = []
    for (const box of boxes) {
      const hit = interval(a, b, box, margin)
      if (hit) intervals.push(hit)
    }
    const result = []
    for (const [lo, hi] of intervals.sort((a, b) => a[0] - b[0])) {
      const prev = result.at(-1)
      if (prev && prev[1] >= lo - EPS) prev[1] = Math.max(prev[1], hi)
      else result.push([lo, hi])
    }
    return result
  }
  function coversEdge(a, b) {
    const ranges = clip(a, b)
    return ranges.length === 1 && ranges[0][0] < EPS && ranges[0][1] > 1 - EPS
  }
  function covers(polygon) {
    if (polygon.length < 3 || !polygon.every(finite)) return false
    if (
      boxes.some(([l, t, r, b]) =>
        polygon.every(([x, z]) => x >= l - EPS && x <= r + EPS && z >= t - EPS && z <= b + EPS),
      )
    )
      return true
    if (!polygon.every((p, i) => coversEdge(p, polygon[(i + 1) % polygon.length]))) return false
    // An enclosed courtyard could otherwise escape a perimeter-only check.
    return !unowned.some((p) => inside(p, polygon))
  }
  function intersects(polygon) {
    let x1 = Infinity,
      x2 = -Infinity,
      z1 = Infinity,
      z2 = -Infinity
    for (const [x, z] of polygon) {
      if (x < x1) x1 = x
      if (x > x2) x2 = x
      if (z < z1) z1 = z
      if (z > z2) z2 = z
    }
    return boxes.some(
      ([l, t, r, b], i) => x2 >= l && x1 <= r && z2 >= t && z1 <= b && overlap(polygon, land[i].polygon),
    )
  }
  return { area, owns, boxes, cells, border, clip, covers, coversEdge, intersects }
}

export function streetCrossings(city, footprint) {
  const tunnels = []
  for (const { path, kind } of city.streets) {
    let current
    const finish = () => {
      if (!current) return
      if (current.points.length < 2) {
        current = null
        return
      }
      if (kind === 'bridge') throw Error('Expansion would remove a river crossing')
      current.start = current.points[0]
      current.end = current.points.at(-1)
      current.portals = []
      if (dist(current.start, path[0]) > EPS) current.portals.push([current.start, current.points[1]])
      if (dist(current.end, path.at(-1)) > EPS) current.portals.push([current.end, current.points.at(-2)])
      tunnels.push(current)
      current = null
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      for (const [lo, hi] of footprint.clip(a, b)) {
        if (hi - lo < EPS) continue
        const start = coordinate(mix(a, b, lo)),
          end = coordinate(mix(a, b, hi))
        if (current && dist(start, current.points.at(-1)) > EPS) finish()
        if (!current) current = { kind, points: [start] }
        if (dist(start, end) > EPS) current.points.push(end)
        if (hi < 1 - EPS) finish()
      }
    }
    finish()
  }
  return tunnels
}
