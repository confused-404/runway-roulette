import { EPS, add, mul, unit, cross, mix, dist, inside, coordinate, intersections, pointDistance, corridor, rect, sub, dot } from '../geometry/geometry.js'
import { union, difference, intersect, offset, stroke, opening, closing, clean, pieces, area, signedArea, contains } from '../geometry/shapes.js'
import { align, crossings, resample, lineDistance, random } from '../geometry/curves.js'
import { junctions, plot, stations } from './roads.js'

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
    if (apart(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))) return []
    const d = sub(b, a),
      size = dot(d, d) || 1
    const cuts = [0, 1]
    for (const [u, v] of border) for (const p of intersections(a, b, u, v)) cuts.push(dot(sub(p, a), d) / size)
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
    if (polygon.some((p) => contains(region, p)) || region.some((ring) => inside(ring[0], polygon))) return true
    return polygon.some((p, i) => {
      const q = polygon[(i + 1) % polygon.length]
      return border.some(([u, v]) => intersections(p, q, u, v).length)
    })
  }
  return { region, area: area(region), border, box, owns, clip, covers, intersects }
}

// What the airport physically needs, before anyone argues about property.
export function requirements(plan) {
  return union(
    ...plan.lanes.map((lane) => stroke(lane.points, (lane.spur ? 1 : 0.92) + 0.9, 'square')),
    ...plan.runways.map((r) => [corridor(r.a, r.b, r.width + 1.3, 1.15)]),
    ...[...plan.terminals, ...plan.facilities].map((b) => offset([b.polygon], 0.42, 'miter')),
    ...plan.stands.map((g) => [rect(...g.at, g.size * 0.6 + 1.5, 2.1)]),
  )
}
// Straighten a fence without giving up any ground: fill shallow notches and
// carry the longer runs on past any short jog until they meet.
function straighten(ring, jog = 1.3, notch = 0.5) {
  let line = signedArea(ring) < 0 ? ring.slice().reverse() : ring.slice()
  const at = (i) => line[(i + line.length) % line.length]
  for (let guard = 0; guard < 400 && line.length > 4; guard++) {
    let best
    const offer = (size, apply) => {
      if (!best || size < best.size) best = { size, apply }
    }
    for (let i = 0; i < line.length; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      const turn = cross(sub(b, a), sub(c, b))
      const short = Math.min(dist(a, b), dist(b, c))
      // An inward corner can always be filled.
      if (turn <= 1e-9) {
        const fill = -turn / 2
        if (fill < notch || (short < jog && fill < notch * 2.4)) offer(fill, () => line.splice(i, 1))
        continue
      }
      // A short side between two outward corners: extend both neighbours.
      if (dist(b, c) < jog && cross(sub(c, b), sub(d, c)) > 0) {
        const den = cross(sub(b, a), sub(d, c))
        if (den < 1e-6) continue
        const tip = add(a, mul(sub(b, a), cross(sub(c, a), sub(d, c)) / den))
        const gain = Math.abs(cross(sub(c, b), sub(tip, b))) / 2
        if (gain < notch && dist(tip, b) < 1.6 && dist(tip, c) < 1.6)
          offer(gain, () => {
            const j = (i + 1) % line.length
            line[i] = tip
            line.splice(j, 1)
          })
      }
    }
    if (!best) break
    best.apply()
  }
  return line
}
// Then the bargaining. The estate squares off its own awkward gaps, buys out
// any block it would leave useless, and otherwise stops at a property line.
export function acquire(plan, city) {
  const need = requirements(plan)
  const field = city.blocks.find((b) => b.id === 'airfield')
  const r = random(city.seed + 404)
  // Odd corners inherited from the farms that sold the original field.
  const old = []
  for (const [x, z] of [[-9.6, -4.4], [9.4, -4.6], [9.6, 4.1], [-9.4, 4.2], [0.5, 4.7]]) {
    if (r() < 0.24) continue
    const w = 1.9 + r() * 2.2,
      d = 1.5 + r() * 1.4
    old.push([
      [x - w, z - d * (0.5 + r() * 0.5)],
      [x + w * (0.6 + r() * 0.4), z - d],
      [x + w, z + d * (0.6 + r() * 0.4)],
      [x - w * (0.5 + r() * 0.5), z + d],
    ])
  }
  const start = intersect(union(...old.map((p) => [p])), offset([field.boundary, ...field.holes], -0.45))
  // Fences run straight between corners. Shave off slivers and spikes.
  const settle = (region, notch, spike) =>
    union(clean(opening(closing(region, notch), spike), 0.24), need)
  let estate = settle(union(need, start), 3.4, 1.2)
  const extra = []
  for (const block of city.blocks) {
    if (block === field) continue
    const land = [block.boundary, ...block.holes]
    const taken = area(intersect(land, estate))
    if (taken < 0.05) continue
    const useful = opening(difference(land, estate), 0.62)
    if (area(useful) < 0.36 * block.area) extra.push(land)
    else extra.push(difference(land, union(estate, offset(useful, 0.03))))
  }
  estate = difference(settle(union(estate, ...extra), 1, 0.6), city.keep)
  const main = pieces(estate).find((p) => contains([p.outer], [0, 0.65])) ?? pieces(estate)[0]
  const holes = main.holes.filter((h) => area([h]) > 7)
  const fence = pieces(difference([straighten(main.outer), ...holes], city.keep)).find((p) => contains([p.outer], [0, 0.65]))
  return makeFootprint([fence.outer, ...fence.holes])
}

function trace(path, footprint) {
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
        1.5 * (measure(bends) - (e - s)) + 0.12 * (near - s + e - far) + swerve +
        (from.corner || straight(s) ? 0 : 3) + (to.corner || straight(e) ? 0 : 3)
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
      const path = startsIn ? [last.at, ...road.path.slice(last.i)] : [...road.path.slice(0, first.i), first.at]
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
        if (measure(path) > 2.4) streets.push({ id: road.id + '/old' + k, kind: 'street', width: 0.5, path: resample(path, 0.6), old: true })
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
    if (!nodes.some((n) => n.kind === node.kind && dist(n.at, node.at) < 0.3)) vacated.push(offset(plot(node), 0.4))
  for (const node of nodes)
    if (!city.nodes.some((n) => n.kind === node.kind && dist(n.at, node.at) < 0.3)) fresh.push(...[plot(node)].filter((r) => r.length))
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
  return { streets, nodes, vacated: vacated.length ? difference(union(...vacated), union(...blocks)) : [], detours, tunnels, works: region.length ? makeFootprint(region) : null }
}
// Portions of a private street or path that survive outside a region.
export const outside = (path, footprint) => trace(path, footprint).outer
