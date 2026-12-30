import ClipperLib from 'clipper-lib'

const SCALE = 10000
const NZ = ClipperLib.PolyFillType.pftNonZero

function toClip(ring) {
  return ring.map(([x, z]) => new ClipperLib.IntPoint2(Math.round(x * SCALE), Math.round(z * SCALE)))
}

function fromClip(paths) {
  const out = []
  for (const path of paths) {
    if (path.length < 3) continue
    const ring = path.map((p) => [p.X / SCALE, p.Y / SCALE])
    // Clipper sometimes repeats the first point at the end
    if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1])
      ring.pop()
    if (ring.length >= 3) out.push(ring)
  }
  return out
}

function clippedRings(region) {
  return region.filter((ring) => ring.length >= 3).map(toClip)
}

function boolOp(type, subj, clip) {
  const s = clippedRings(subj)
  const c = clippedRings(clip)
  if (s.length === 0) return []
  if (type !== ClipperLib.ClipType.ctUnion && c.length === 0) {
    // difference with nothing: return subj unioned; intersect with nothing: []
    return type === ClipperLib.ClipType.ctDifference ? union(subj) : []
  }
  const cl = new ClipperLib.Clipper()
  cl.AddPaths(s, ClipperLib.PolyType.ptSubject, true)
  if (c.length) cl.AddPaths(c, ClipperLib.PolyType.ptClip, true)
  const solution = new ClipperLib.Paths()
  cl.Execute(type, solution, NZ, NZ)
  return fromClip(solution)
}

export function union(...regions) {
  const all = []
  for (const region of regions) all.push(...clippedRings(region))
  if (all.length === 0) return []
  const cl = new ClipperLib.Clipper()
  cl.AddPaths(all, ClipperLib.PolyType.ptSubject, true)
  const solution = new ClipperLib.Paths()
  cl.Execute(ClipperLib.ClipType.ctUnion, solution, NZ, NZ)
  return fromClip(solution)
}

export function difference(a, b) {
  return boolOp(ClipperLib.ClipType.ctDifference, a, b)
}

export function intersect(a, b) {
  return boolOp(ClipperLib.ClipType.ctIntersection, a, b)
}

const JOINS = {
  round: ClipperLib.JoinType.jtRound,
  miter: ClipperLib.JoinType.jtMiter,
  square: ClipperLib.JoinType.jtSquare,
}

export function offset(region, d, join = 'round') {
  if (d === 0) return union(region)
  const paths = clippedRings(region)
  if (paths.length === 0) return []
  const co = new ClipperLib.ClipperOffset(2, 0.01 * SCALE)
  co.AddPaths(paths, JOINS[join] ?? JOINS.round, ClipperLib.EndType.etClosedPolygon)
  const solution = new ClipperLib.Paths()
  co.Execute(solution, Math.round(d * SCALE))
  return fromClip(solution)
}

const CAPS = {
  round: ClipperLib.EndType.etOpenRound,
  butt: ClipperLib.EndType.etOpenButt,
  square: ClipperLib.EndType.etOpenSquare,
}

export function stroke(line, width, cap = 'round') {
  if (line.length < 2 || width === 0) return []
  const co = new ClipperLib.ClipperOffset(2, 0.01 * SCALE)
  co.AddPath(toClip(line), ClipperLib.JoinType.jtRound, CAPS[cap] ?? CAPS.round)
  const solution = new ClipperLib.Paths()
  co.Execute(solution, Math.round((width / 2) * SCALE))
  return fromClip(solution)
}

export function closing(region, r) {
  return offset(offset(region, r, 'round'), -r, 'round')
}

export function opening(region, r) {
  return offset(offset(region, -r, 'round'), r, 'round')
}

export function signedArea(ring) {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i]
    const [x2, z2] = ring[(i + 1) % ring.length]
    sum += x1 * z2 - x2 * z1
  }
  return sum / 2
}

export function area(region) {
  return Math.abs(region.reduce((sum, ring) => sum + signedArea(ring), 0))
}

export function clean(region, tolerance = 0.01) {
  const paths = clippedRings(region)
  if (paths.length === 0) return []
  const cleaned = ClipperLib.Clipper.CleanPolygons(paths, tolerance * SCALE)
  return fromClip(cleaned).filter((ring) => Math.abs(signedArea(ring)) >= 1e-4)
}

export function pieces(region) {
  const paths = clippedRings(region)
  if (paths.length === 0) return []
  const cl = new ClipperLib.Clipper()
  cl.AddPaths(paths, ClipperLib.PolyType.ptSubject, true)
  const tree = new ClipperLib.PolyTree()
  cl.Execute(ClipperLib.ClipType.ctUnion, tree, NZ, NZ)
  const result = []
  const walk = (node) => {
    if (!node.IsOpen && node.m_polygon.length >= 3 && !node.IsHole()) {
      const holes = node
        .Childs()
        .filter((c) => !c.IsOpen && c.m_polygon.length >= 3)
        .map((c) => fromClip([c.m_polygon])[0])
      result.push({ outer: fromClip([node.m_polygon])[0], holes })
    }
    for (const child of node.Childs()) walk(child)
  }
  walk(tree)
  const pieceArea = (p) =>
    Math.abs(signedArea(p.outer)) - p.holes.reduce((s, h) => s + Math.abs(signedArea(h)), 0)
  return result.sort((a, b) => pieceArea(b) - pieceArea(a))
}

function onSegment(p, a, b) {
  const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  if (Math.abs(cross) > 1e-9) return false
  return (
    p[0] >= Math.min(a[0], b[0]) - 1e-9 &&
    p[0] <= Math.max(a[0], b[0]) + 1e-9 &&
    p[1] >= Math.min(a[1], b[1]) - 1e-9 &&
    p[1] <= Math.max(a[1], b[1]) + 1e-9
  )
}

export function contains(region, p) {
  let crossings = 0
  for (const ring of region) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]
      const b = ring[(i + 1) % ring.length]
      if (onSegment(p, a, b)) return true
      if (a[1] > p[1] !== b[1] > p[1]) {
        const x = a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])
        if (x > p[0]) crossings++
      }
    }
  }
  return crossings % 2 === 1
}

export function centroid(ring) {
  if (ring.length === 0) return [0, 0]
  let cx = 0
  let cy = 0
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i]
    const [x2, z2] = ring[(i + 1) % ring.length]
    const cross = x1 * z2 - x2 * z1
    sum += cross
    cx += (x1 + x2) * cross
    cy += (z1 + z2) * cross
  }
  if (sum === 0)
    return [
      ring.reduce((s, p) => s + p[0], 0) / ring.length,
      ring.reduce((s, p) => s + p[1], 0) / ring.length,
    ]
  return [cx / (3 * sum), cy / (3 * sum)]
}
