import { add, mul, unit, dot, dist, corridor, pointDistance } from '../geometry/geometry.js'
import { bezier } from '../geometry/curves.js'
import { union, difference, closing, offset, stroke, pieces, signedArea } from '../geometry/shapes.js'
import { turnReach } from '../game/movement.js'

export const laneWidth = [0, 0.62, 0.78, 0.92]
// Every taxiway, apron throat and runway becomes one continuous surface.
// Each junction gets the same curves the aircraft steer, so nothing overlaps
// and no turn is left with a square corner.
export function pavement(plan) {
  const nodes = new Map()
  const reach = (p, dir, size, span) => {
    const key = p.join()
    if (!nodes.has(key)) nodes.set(key, { p, arms: [] })
    nodes.get(key).arms.push({ dir, width: laneWidth[size], span })
  }
  for (const e of plan.graph.edges) {
    if (e.level) continue
    reach(e.a, unit(e.a, e.b), e.size, e.length)
    reach(e.b, unit(e.b, e.a), e.size, e.length)
  }
  const curves = [],
    corners = []
  for (const { p, arms } of nodes.values()) {
    const strip = plan.runways.find((r) => pointDistance(p, r.a, r.b) < 0.02)
    if (strip)
      for (const sign of [-1, 1]) {
        const dir = mul(strip.axis, sign)
        const span = sign > 0 ? dist(p, strip.b) : dist(p, strip.a)
        if (span > 1.4) arms.push({ dir, width: 0.92, span: Math.max(2.6, span), strip: true })
      }
    if (arms.length === 2 && -dot(arms[0].dir, arms[1].dir) < 0.985)
      corners.push({ p, r: Math.min(turnReach, 0.45 * arms[0].span, 0.45 * arms[1].span) })
    for (const [i, a] of arms.entries())
      for (const b of arms.slice(i + 1)) {
        const bend = -dot(a.dir, b.dir)
        if ((a.strip && b.strip) || bend > 0.985 || bend < -0.8) continue
        const r = a.strip || b.strip ? 1.45 : turnReach
        const line = bezier(
          add(p, mul(a.dir, Math.min(r, 0.45 * a.span))),
          p,
          add(p, mul(b.dir, Math.min(r, 0.45 * b.span))),
          10,
        )
        curves.push({ line, width: Math.min(a.width, b.width), strip: !!(a.strip || b.strip) })
      }
  }
  const strips = union(...plan.runways.map((r) => [corridor(r.a, r.b, r.width, 0.48)]))
  const taxi = union(
    ...plan.lanes.filter((l) => !l.spur).map((l) => stroke(l.points, laneWidth[l.size ?? 3])),
    ...plan.lanes.filter((l) => l.spur).map((l) => stroke(l.points, laneWidth[l.size ?? 3], 'butt')),
    ...curves.map((c) => stroke(c.line, c.width, 'butt')),
  )
  const surface = closing(union(taxi, strips), 0.16)
  // Cutting out the runways leaves rounding specks along their edges.
  const taxiways = pieces(difference(surface, strips))
    .filter((piece) => Math.abs(signedArea(piece.outer)) > 0.002)
    .flatMap((piece) => [piece.outer, ...piece.holes])
  return { taxi: taxiways, strips, shoulder: offset(surface, 0.13), curves, corners }
}
