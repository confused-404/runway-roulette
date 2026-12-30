// Ground coordinates are [east, south]. Keep geometry independent of WebGL so
// the server and the client can compile exactly the same airport.
export const EPS = 1e-6
export const add = ([x, z], [u, v]) => [x + u, z + v]
export const sub = ([x, z], [u, v]) => [x - u, z - v]
export const mul = ([x, z], k) => [x * k, z * k]
export const dot = ([x, z], [u, v]) => x * u + z * v
export const cross = ([x, z], [u, v]) => x * v - z * u
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const unit = (a, b) => mul(sub(b, a), 1 / (dist(a, b) || 1))
export const normal = ([x, z]) => [-z, x]
export const mix = (a, b, t) => add(a, mul(sub(b, a), t))
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi))
export const coordinate = (p) => p.map((n) => Math.round(n * 1e5) / 1e5)
export const pointKey = (p) => coordinate(p).join(',')
export const finite = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
export const length = (points) => points.reduce((d, p, i) => (i ? d + dist(p, points[i - 1]) : 0), 0)

export function project(p, a, b) {
  const d = sub(b, a)
  return dot(sub(p, a), d) / (dot(d, d) || 1)
}
export function pointDistance(p, a, b) {
  return dist(p, mix(a, b, clamp(project(p, a, b))))
}

// Return one junction for an ordinary cross or T and both ends of
// a shared interval for collinear segments.
export function intersections(a, b, c, d) {
  const v = sub(b, a),
    w = sub(d, c),
    offset = sub(c, a)
  const den = cross(v, w)
  if (Math.abs(den) > EPS) {
    const t = cross(offset, w) / den,
      u = cross(offset, v) / den
    return t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS ? [coordinate(mix(a, b, clamp(t)))] : []
  }
  if (Math.abs(cross(offset, v)) > EPS) return []
  if (dist(a, b) < EPS) return pointDistance(a, c, d) < EPS ? [a] : []
  const t = project(c, a, b),
    u = project(d, a, b)
  const lo = Math.max(0, Math.min(t, u)),
    hi = Math.min(1, Math.max(t, u))
  if (lo > hi + EPS) return []
  const first = coordinate(mix(a, b, lo))
  return hi - lo < EPS ? [first] : [first, coordinate(mix(a, b, hi))]
}

export function segmentDistance(a, b, c, d) {
  return intersections(a, b, c, d).length
    ? 0
    : Math.min(pointDistance(a, c, d), pointDistance(b, c, d), pointDistance(c, a, b), pointDistance(d, a, b))
}
export function rect(x, z, w, h) {
  return [
    [x - w / 2, z - h / 2],
    [x + w / 2, z - h / 2],
    [x + w / 2, z + h / 2],
    [x - w / 2, z + h / 2],
  ]
}
export function corridor(a, b, width, extra = 0) {
  const f = unit(a, b),
    offset = mul(normal(f), width / 2)
  const start = add(a, mul(f, -extra)),
    end = add(b, mul(f, extra))
  return [sub(start, offset), sub(end, offset), add(end, offset), add(start, offset)]
}
export function inside(p, polygon) {
  let inShape = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j]
    if (pointDistance(p, a, b) < EPS) return true
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0])
      inShape = !inShape
  }
  return inShape
}
export function overlap(a, b) {
  if (inside(a[0], b) || inside(b[0], a)) return true
  return a.some((p, i) =>
    b.some((q, j) => intersections(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length]).length),
  )
}
export function overSegment(polygon, a, b, radius = 0) {
  return (
    inside(a, polygon) ||
    inside(b, polygon) ||
    polygon.some((p, i) => segmentDistance(p, polygon[(i + 1) % polygon.length], a, b) < radius + EPS)
  )
}

export function along(points, t) {
  let remaining = length(points) * clamp(t)
  for (let i = 1; i < points.length; i++) {
    const span = dist(points[i - 1], points[i])
    if (remaining <= span) return mix(points[i - 1], points[i], remaining / (span || 1))
    remaining -= span
  }
  return points.at(-1)
}
