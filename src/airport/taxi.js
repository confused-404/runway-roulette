import {
  EPS,
  coordinate,
  dist,
  finite,
  intersections,
  pointKey,
  pointDistance,
  mix,
  project,
  segmentDistance,
} from '../geometry/geometry.js'

// Split the authored polylines at every ground-level crossing, including
// junctions in the middle of a lane. A runway is a protected resource,
// never an implicit taxi shortcut. Different levels can cross without joining.
export function compileTaxiways(lanes, runways = []) {
  const segments = [],
    ids = new Set()
  for (const lane of lanes) {
    if (!lane.id || ids.has(lane.id)) throw Error('Duplicate or missing taxiway ID: ' + lane.id)
    ids.add(lane.id)
    if (lane.points.length < 2 || !lane.points.every(finite)) throw Error('Invalid taxiway ' + lane.id)
    for (let i = 1; i < lane.points.length; i++) {
      const a = coordinate(lane.points[i - 1]),
        b = coordinate(lane.points[i])
      if (dist(a, b) < EPS) throw Error('Zero length on ' + lane.id)
      segments.push({ lane, a, b, level: lane.level ?? 0, cuts: [a, b] })
    }
  }
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]
    for (let j = 0; j < i; j++) {
      const t = segments[j]
      if (s.level !== t.level) continue
      const hits = intersections(s.a, s.b, t.a, t.b)
      if (hits.length > 1) throw Error('Overlapping lanes ' + s.lane.id + ' and ' + t.lane.id)
      s.cuts.push(...hits)
      t.cuts.push(...hits)
    }
  }
  const nodes = new Map(),
    edges = []
  function node(at, level) {
    const id = key(at, level)
    if (!nodes.has(id)) nodes.set(id, { id, at, level, out: [] })
    return nodes.get(id)
  }
  for (const { lane, a, b, level, cuts } of segments) {
    cuts.sort((u, v) => project(u, a, b) - project(v, a, b))
    for (let i = 1; i < cuts.length; i++) {
      const start = node(cuts[i - 1], level),
        end = node(cuts[i], level)
      if (start === end) continue
      const meters = dist(start.at, end.at)
      const crosses = level
        ? []
        : runways
            .filter((r) => segmentDistance(start.at, end.at, r.a, r.b) <= r.width / 2 + 0.08)
            .map((r) => r.id)
      const edge = {
        id: [start.id, end.id].sort().join('|'),
        lane: lane.id,
        a: start.at,
        b: end.at,
        level,
        size: lane.size ?? 3,
        oneWay: !!lane.oneWay,
        closed: !!lane.closed,
        cost: meters * (lane.weight ?? 1),
        length: meters,
        crosses,
      }
      if (!Number.isFinite(edge.cost) || edge.cost <= 0 || ![1, 2, 3].includes(edge.size))
        throw Error('Invalid lane cost or class: ' + lane.id)
      edges.push(edge)
      start.out.push({ node: end, edge })
      if (!edge.oneWay) end.out.push({ node: start, edge })
    }
  }
  return { nodes, edges }
}
const key = (p, level = 0) => level + ':' + pointKey(p)

// Non-negative shortest paths. Allow an operational closure by lane ID,
// resource-based detours by edge ID, and an ordered list of required stops.
function strokeFactors(graph, stroke) {
  const weights = new Map()
  if (!stroke || stroke.length < 2) return weights
  function deviation(at) {
    let d = 2
    for (let i = 1; i < stroke.length && d > 0.08; i++)
      d = Math.min(d, pointDistance(at, stroke[i - 1], stroke[i]))
    return Math.max(0, d - 0.28) ** 2
  }
  for (const edge of graph.edges) {
    // A stroke biases the cost of legal edges. It cannot create an edge,
    // reverse a one-way lane or waive a mandatory stop.
    const n = Math.min(12, Math.ceil(edge.length))
    let score = 0
    for (let i = 0; i < n; i++) score += deviation(mix(edge.a, edge.b, (i + 0.5) / n))
    weights.set(edge, 1 + (score * 3.5) / n)
  }
  return weights
}

export function route(
  graph,
  from,
  to,
  { size = 1, via = [], closed = [], blocked = [], avoid = [], level = 0, stroke } = {},
) {
  const factors = strokeFactors(graph, stroke)
  const unavailable = new Set([...closed, ...blocked])
  const forbidden = new Set(avoid)
  const points = [from],
    edges = []
  let cost = 0,
    distance = 0
  for (const destination of [...via, to]) {
    const start = graph.nodes.get(key(points.at(-1), level))
    const end = graph.nodes.get(key(destination, level))
    if (!start || !end) return null
    const best = new Map([[start, 0]]),
      prev = new Map(),
      frontier = new Set([start])
    while (frontier.size) {
      let current
      for (const n of frontier) if (!current || best.get(n) < best.get(current)) current = n
      if (current === end) break
      frontier.delete(current)
      for (const { node, edge } of current.out) {
        if (
          edge.closed ||
          edge.size < size ||
          unavailable.has(edge.id) ||
          unavailable.has(edge.lane) ||
          edge.crosses.some((id) => forbidden.has(id))
        )
          continue
        const next = best.get(current) + edge.cost * (factors.get(edge) ?? 1)
        if (next + EPS >= (best.get(node) ?? Infinity)) continue
        best.set(node, next)
        prev.set(node, { current, edge })
        frontier.add(node)
      }
    }
    if (!best.has(end)) return null
    const path = []
    for (let n = end; n !== start;) {
      const { current, edge } = prev.get(n)
      path.push({ point: n.at, edge })
      n = current
    }
    for (const { point, edge } of path.reverse()) {
      points.push(point)
      edges.push(edge)
      cost += edge.cost
      distance += edge.length
    }
  }
  return { points, edges, cost, distance, crossings: [...new Set(edges.flatMap((e) => e.crosses))] }
}
export const turnReach = 0.9
