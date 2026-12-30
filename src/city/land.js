import { add, mul, cross, dist, corridor, rect, sub } from '../geometry/geometry.js'
import {
  union,
  difference,
  intersect,
  offset,
  stroke,
  opening,
  closing,
  clean,
  pieces,
  area,
  signedArea,
  contains,
} from '../geometry/shapes.js'
import { random } from '../geometry/curves.js'
import { makeFootprint } from './footprint.js'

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
  for (const [x, z] of [
    [-9.6, -4.4],
    [9.4, -4.6],
    [9.6, 4.1],
    [-9.4, 4.2],
    [0.5, 4.7],
  ]) {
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
  const settle = (region, notch, spike) => union(clean(opening(closing(region, notch), spike), 0.24), need)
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
  const fence = pieces(difference([straighten(main.outer), ...holes], city.keep)).find((p) =>
    contains([p.outer], [0, 0.65]),
  )
  return makeFootprint([fence.outer, ...fence.holes])
}
