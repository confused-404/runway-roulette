import { add, mul, unit, cross, mix, dist, sub, dot } from '../geometry/geometry.js'
import { union, difference, offset, stroke, closing, clean, pieces } from '../geometry/shapes.js'
import { align, crossings, resample, lineDistance } from '../geometry/curves.js'
import { junctions, plot, stations } from './roads.js'
import { makeFootprint, trace, streetCrossings } from './footprint.js'

const measure = (path) => path.reduce((sum, p, i) => (i ? sum + dist(p, path[i - 1]) : 0), 0)
// A closed ring with every corner turned at one radius.
function rounded(ring, radius) {
  const start = mix(ring.at(-1), ring[0], 0.5)
  return align([start, ...ring, start], radius, 0.4).slice(0, -1)
}
// Walk a closed ring from one point to another in both directions.
function arcs(ring, a, b) {
  const near = (p) => ring.reduce((best, q, i) => (dist(q, p) < dist(ring[best], p) ? i : best), 0)
  const n = ring.length,
    i = near(a),
    j = near(b)
  const walk = (step) => {
    const out = [a]
    for (let k = i; k !== j; k = (k + step + n) % n) out.push(ring[k])
    out.push(ring[j], b)
    return out
  }
  return [walk(1), walk(-1)]
}
// The outer edge of a set of points, clockwise or not, as a closed ring.
function hull(points) {
  const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list) => {
    const out = []
    for (const p of list) {
      while (out.length > 1 && cross(sub(out.at(-1), out.at(-2)), sub(p, out.at(-1))) <= 1e-9) out.pop()
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.slice().reverse())]
}
const turning = (a, b, c) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a, b), unit(b, c)))))
// A relief road is drawn with a ruler. Pull a line tight around the obstacle,
// then drop the short sides so a few long straights remain.
function relief(from, way, to, shortest = 4.5) {
  const ring = hull([from, ...way, to])
  const [i, j] = [ring.indexOf(from), ring.indexOf(to)]
  if (i < 0 || j < 0) return
  const walk = (step) => {
    const out = []
    for (let k = i; k !== j; k = (k + step + ring.length) % ring.length) out.push(ring[k])
    return [...out, to]
  }
  const line = [walk(1), walk(-1)].sort((a, b) => b.length - a.length || measure(b) - measure(a))[0]
  for (;;) {
    let best
    for (let k = 2; k < line.length - 1; k++) {
      const [a, b, c, d] = [line[k - 2], line[k - 1], line[k], line[k + 1]]
      const side = dist(b, c)
      if (side >= shortest || (best && side >= best.side)) continue
      const den = cross(sub(b, a), sub(d, c))
      if (Math.abs(den) < 1e-6) continue
      const at = add(a, mul(sub(b, a), cross(sub(c, a), sub(d, c)) / den))
      // Only extend forward, and never into a distant spike.
      if (dot(sub(at, b), sub(b, a)) < -1e-6 || dot(sub(at, c), sub(c, d)) < -1e-6) continue
      if (dist(at, b) + dist(at, c) > 7 || turning(a, at, d) > 1.75) continue
      best = { k, at, side }
    }
    if (!best) return line
    line.splice(best.k - 1, 2, best.at)
  }
}
// Pick where a road should leave its old line. A junction is the natural place,
// since drivers expect to turn there. Otherwise it must leave early enough to
// meet a bend rather than a swerve, on a straight so the join is clean.
function relocate(path, first, last, way, radius, corners, legal) {
  const line = stations(path)
  const [near, far] = [line.locate(first), line.locate(last)]
  const places = (from, sign) => [
    ...corners
      .filter((p) => lineDistance(p, path) < 0.2)
      .map((p) => ({ s: line.locate(p), corner: true }))
      .filter(({ s }) => (s - from) * sign > 1.5 && (s - from) * sign < 17),
    ...[2, 4, 6, 8, 11, 14].map((d) => ({ s: from + sign * d })),
  ]
  const straight = (s) => turning(line.point(s - 1.5), line.point(s), line.point(s + 1.5)) < 0.06
  let best
  for (const from of places(near, -1))
    for (const to of places(far, 1)) {
      const [s, e] = [from.s, to.s]
      if (s < 3 || e > line.length - 3) continue
      const bends = relief(line.point(s), way, line.point(e))
      if (!bends || bends.length < 3) continue
      const ends = [line.point(s - 1.5), ...bends, line.point(e + 1.5)]
      const angles = bends.map((_, i) => turning(...ends.slice(i, i + 3)))
      const swerve = angles.reduce((sum, t, i) => {
        const corner = (!i && from.corner) || (i === angles.length - 1 && to.corner)
        return sum + (corner ? 14 * Math.max(0, t - 1) ** 2 : 3 + 16 * Math.max(0, t - 0.5) ** 2)
      }, 0)
      const cost =
        1.5 * (measure(bends) - (e - s)) +
        0.12 * (near - s + e - far) +
        swerve +
        (from.corner || straight(s) ? 0 : 3) +
        (to.corner || straight(e) ? 0 : 3)
      if (best && best.cost <= cost) continue
      const bend = align(ends.slice(from.corner ? 1 : 0, to.corner ? -1 : undefined), radius, 0.5)
      if (legal(bend)) best = { cost, bend, s, e, from, to }
    }
  if (!best) return
  const { bend, s, e, from, to } = best
  return {
    bend,
    path: [
      ...line.slice(0, from.corner ? s : s - 1.5).slice(0, -1),
      ...bend,
      ...line.slice(to.corner ? e : e + 1.5, line.length).slice(1),
    ],
    old: [line.slice(s, near), line.slice(far, e)],
    vacated: line.slice(s, e),
  }
}
// Close the network again after an expansion. Main roads are relocated around
// the fence if the detour is reasonable and otherwise go underneath. What is
// left of the old road serves the houses on it. Side streets end at the fence,
// joined up by a new frontage road.
export function reroute(city, footprint, { wide } = {}) {
  const ring = resample(pieces(offset(closing(footprint.region, 4), 0.95))[0].outer, 0.5, true).slice(0, -1)
  const guard = makeFootprint([ring])
  const wet = (p) => p[0] > city.riverX(p[1]) - 3.5 || lineDistance(p, city.highway) < 1.75
  const legal = (bend) => {
    const outer = trace(bend, footprint)
    return !outer.inner.length && !bend.some((p) => wet(p) || footprint.owns(p, 0.62))
  }
  const corners = city.nodes.map((n) => n.at)
  const streets = [],
    vacated = [],
    detours = [],
    tunnels = [],
    stubs = [],
    fresh = [],
    moved = []
  const mains = city.streets.filter((a) => a.kind !== 'street')
  for (const road of mains) {
    const width = wide === road.id ? 1.42 : road.width
    if (wide === road.id) fresh.push(stroke(road.path, width + 0.36))
    const hits = road.kind === 'avenue' ? crossings(road.path, [...ring, ring[0]]) : []
    if (!hits.length) {
      streets.push({ ...road, width })
      continue
    }
    const [first, last] = [hits[0], hits.at(-1)]
    const startsIn = guard.owns(road.path[0]),
      endsIn = guard.owns(road.path.at(-1))
    if (startsIn || endsIn || hits.length === 1) {
      // A branch off a relocated road simply gets shorter.
      const path = startsIn
        ? [last.at, ...road.path.slice(last.i)]
        : [...road.path.slice(0, first.i), first.at]
      if (measure(path) > 1) streets.push({ ...road, width, path })
      continue
    }
    const direct = measure([first.at, ...road.path.slice(first.i, last.i), last.at])
    let result
    for (const way of arcs(ring, first.at, last.at).sort((a, b) => measure(a) - measure(b))) {
      if (result || measure(way) > direct * 2.1 + 7) continue
      result = relocate(road.path, first.at, last.at, way, Math.max(3, road.radius ?? 4), corners, legal)
    }
    if (result) {
      streets.push({ ...road, width, path: result.path })
      moved.push({ id: road.id, path: result.path })
      detours.push({ id: road.id, points: result.bend })
      vacated.push(stroke(result.vacated, width + 1))
      fresh.push(stroke(result.bend, width + 0.3))
      for (const [k, path] of result.old.entries())
        if (measure(path) > 2.4)
          streets.push({
            id: road.id + '/old' + k,
            kind: 'street',
            width: 0.5,
            path: resample(path, 0.6),
            old: true,
          })
    } else {
      streets.push({ ...road, width })
      tunnels.push(...streetCrossings({ streets: [road] }, footprint))
    }
  }
  // Branches that met the old line now stop at the new one.
  for (const branch of streets) {
    if (branch.kind !== 'avenue') continue
    for (const { id, path } of moved) {
      if (id === branch.id) continue
      const line = stations(branch.path)
      const was = city.streets.find((s) => s.id === id).path
      const original = city.streets.find((s) => s.id === branch.id).path
      const [hit] = crossings(branch.path, path)
      if (!hit) continue
      if (lineDistance(original[0], was) < 0.3) branch.path = line.slice(line.locate(hit.at), line.length)
      else if (lineDistance(original.at(-1), was) < 0.3) branch.path = line.slice(0, line.locate(hit.at))
    }
  }
  for (const road of city.streets) {
    if (road.kind !== 'street') continue
    const { inner, outer } = trace(road.path, footprint)
    if (!inner.length) {
      streets.push(road)
      continue
    }
    for (const [i, path] of outer.entries()) {
      if (measure(path) < 0.7) continue
      streets.push({ ...road, id: road.id + '/' + i, path })
      for (const end of [path[0], path.at(-1)]) if (footprint.owns(end, 0.02)) stubs.push(end)
    }
  }
  const nodes = junctions(city, streets, (p) => footprint.owns(p, 1.7))
  for (const node of city.nodes)
    if (!nodes.some((n) => n.kind === node.kind && dist(n.at, node.at) < 0.3))
      vacated.push(offset(plot(node), 0.4))
  for (const node of nodes)
    if (!city.nodes.some((n) => n.kind === node.kind && dist(n.at, node.at) < 0.3))
      fresh.push(...[plot(node)].filter((r) => r.length))
  if (stubs.length > 1) {
    const edge = clean(offset(closing(footprint.region, 3), 0.36), 0.2)
    const line = rounded(pieces(edge)[0].outer, 0.9)
    const spot = (p) => line.reduce((best, q, i) => (dist(q, p) < dist(line[best], p) ? i : best), 0)
    const marks = [...new Set(stubs.map(spot))].sort((a, b) => a - b)
    const main = streets.filter((s) => s.kind !== 'street')
    marks.forEach((from, k) => {
      const to = marks[(k + 1) % marks.length] + (k === marks.length - 1 ? line.length : 0)
      if (to - from > 34 || to - from < 2) return
      let run = []
      const finish = () => {
        if (run.length > 2) {
          streets.push({ id: 'frontage' + streets.length, kind: 'street', width: 0.4, path: run })
          fresh.push(stroke(run, 0.62))
        }
        run = []
      }
      for (let i = from; i <= to; i++) {
        const p = line[i % line.length]
        run.push(p)
        if (wet(p) || main.some((s) => lineDistance(p, s.path) < 0.75)) finish()
      }
      finish()
    })
  }
  const region = union(...fresh)
  const blocks = city.blocks.map((b) => [b.boundary, ...b.holes])
  return {
    streets,
    nodes,
    vacated: vacated.length ? difference(union(...vacated), union(...blocks)) : [],
    detours,
    tunnels,
    works: region.length ? makeFootprint(region) : null,
  }
}
