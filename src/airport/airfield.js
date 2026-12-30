import { add, mul, unit, normal, dist } from '../geometry/geometry.js'
import {
  rect,
  corridor,
  inside,
  overlap,
  overSegment,
  segmentDistance,
  pointDistance,
  finite,
} from '../geometry/geometry.js'
import { reach } from '../city/zoning.js'
import { compileTaxiways, route } from './taxi.js'
import { history } from './projects.js'
import { designAirfield } from './layout.js'

export const classes = ['', 'Light', 'Medium', 'Heavy']
export const aircraftSize = (kind) => [2, 1, 2, 1, 3][kind]
export const minRoll = [0, 4.1, 7.5, 11.3]
export const onStrip = (r, offset, side = 0) => add(add(r.a, mul(r.axis, offset)), mul(normal(r.axis), side))
export const standBy = (plan, id) => plan.stands.find((g) => g.id === id)
export const stripBy = (plan, id) => plan.runways.find((r) => r.id === id)
export function runwayFits(r, size, entry = r.a) {
  return r.size >= size && dist(entry, r.b) + 1e-4 >= minRoll[size]
}
export function portalsFor(r, size, arrival) {
  return arrival
    ? r.exits.filter((p) => dist(p, r.a) + 0.0001 >= minRoll[size])
    : r.entries.filter((p) => runwayFits(r, size, p))
}
export function taxiRoute(
  plan,
  stand,
  strip,
  size,
  operation,
  { short = false, via = [], closed = [], blocked = [], avoid = [], intent } = {},
) {
  if (!stand || !strip || size > stand.size || strip.size < size) return null
  const inbound = operation === 'arrival'
  const portals = portalsFor(strip, size, inbound)
  const options = intent
    ? portals.filter((p) => dist(p, intent.portal) < 0.001)
    : inbound
      ? portals
      : short
        ? portals.slice().reverse()
        : portals
  for (const portal of options) {
    const path = route(plan.graph, inbound ? portal : stand.at, inbound ? stand.at : portal, {
      size,
      via,
      closed,
      blocked,
      avoid,
      stroke: intent ? [stand.at, ...intent.stroke, portal] : undefined,
    })
    if (path) return { ...path, portal }
  }
  return null
}
export function compileAirfield(raw) {
  const ids = new Set()
  const check = (id, test, problem) => {
    if (!test) throw Error(id + ': ' + problem)
  }
  const plan = { ...raw }
  // Stay on land the city keeps free of rivers and motorways. The property
  // boundary itself is negotiated later, against the blocks next door.
  const fits = (polygon) =>
    polygon.every(
      ([x, z]) => finite([x, z]) && x >= reach.x0 && x <= reach.x1 && z >= reach.z0 && z <= reach.z1,
    )
  check(
    'airfield',
    plan.runways.length && plan.terminals.length && plan.stands.length,
    'missing operating facilities',
  )
  for (const item of [
    ...raw.stands,
    ...raw.runways,
    ...raw.terminals,
    ...raw.facilities,
    ...raw.links,
  ]) {
    check(item.id, item.id && !ids.has(item.id), 'missing or duplicate airport ID')
    ids.add(item.id)
  }
  plan.runways = raw.runways.map((r) => {
    check(
      r.id,
      finite(r.a) &&
        finite(r.b) &&
        Number.isFinite(r.width) &&
        r.width > 0 &&
        [1, 2, 3].includes(r.size) &&
        runwayFits(r, r.size),
      'invalid strip or insufficient length',
    )
    check(r.id, r.entries.length && r.exits.length, 'missing airport access')
    const axis = unit(r.a, r.b),
      length = dist(r.a, r.b)
    const polygon = corridor(r.a, r.b, r.width, 0.48)
    for (const p of [...r.entries, ...r.exits])
      check(r.id, finite(p) && segmentDistance(p, p, r.a, r.b) < 0.0001, 'portal outside runway')
    check(
      r.id,
      r.entries.some((p) => runwayFits(r, r.size, p)),
      'no usable threshold for rated class',
    )
    check(
      r.id,
      r.exits.some((p) => dist(p, r.a) >= minRoll[r.size] - 0.001),
      'exit too early for rated class',
    )
    check(r.id, fits(polygon), 'runway outside airport land')
    return { ...r, axis, length, polygon, conflicts: [] }
  })
  for (const r of plan.runways) {
    for (const other of plan.runways) {
      if (other === r) continue
      if (overlap(r.polygon, other.polygon)) r.conflicts.push(other.id)
    }
  }
  plan.graph = compileTaxiways(raw.lanes, plan.runways)
  for (const edge of plan.graph.edges) {
    const width = [0, 0.62, 0.78, 0.92][edge.size]
    check(edge.lane, fits(corridor(edge.a, edge.b, width)), 'taxiway outside airport land')
  }
  const buildings = [...plan.terminals, ...plan.facilities]
  for (const [i, b] of buildings.entries()) {
    check(b.id, finite(b.at) && b.w > 0 && b.d > 0 && inside(b.at, b.polygon), 'invalid building')
    check(b.id, fits(b.polygon), 'building outside airport land')
    for (const other of buildings.slice(i + 1))
      check(b.id, !overlap(b.polygon, other.polygon), 'building intersects ' + other.id)
    for (const r of plan.runways) check(b.id, !overlap(b.polygon, r.polygon), 'building intersects ' + r.id)
    if (b.kind !== 'deice')
      for (const edge of plan.graph.edges) {
        if (edge.level === 0)
          check(b.id, !overSegment(b.polygon, edge.a, edge.b, 0.18), 'building on ' + edge.lane)
      }
  }
  for (const link of plan.links) {
    check(
      link.id,
      link.from !== link.to &&
        ['bridge', 'tunnel'].includes(link.mode) &&
        link.points.length >= 2 &&
        link.points.every(finite),
      'invalid passenger link',
    )
    for (const id of [link.from, link.to])
      check(
        link.id,
        plan.terminals.some((b) => b.id === id),
        'unknown terminal ' + id,
      )
  }
  for (const link of plan.links) {
    const from = plan.terminals.find((t) => t.id === link.from),
      to = plan.terminals.find((t) => t.id === link.to)
    check(
      link.id,
      inside(link.points[0], from.polygon) && inside(link.points.at(-1), to.polygon),
      'link misses terminal',
    )
    for (let i = 1; i < link.points.length; i++)
      check(link.id, fits([link.points[i - 1], link.points[i]]), 'passenger link outside land')
  }
  for (const [i, g] of plan.stands.entries()) {
    check(
      g.id,
      plan.terminals.some((b) => b.id === g.terminal),
      'missing terminal',
    )
    check(g.id, [1, 2, 3].includes(g.size) && finite(g.at), 'invalid stand')
    const clearance = [0, 0.46, 0.55, 0.63][g.size]
    check(g.id, fits(rect(...g.at, clearance * 2, clearance * 2)), 'stand outside airport')
    for (const other of plan.stands.slice(i + 1)) check(g.id, dist(g.at, other.at) > 1.35, 'stands overlap')
    for (const b of buildings) check(g.id, !overSegment(b.polygon, g.at, g.at, clearance), 'stand on ' + b.id)
    for (const r of plan.runways)
      check(g.id, !overSegment(r.polygon, g.at, g.at, clearance), 'stand on runway ' + r.id)
    for (const edge of plan.graph.edges) {
      if (edge.level || edge.lane === 'stand-' + g.id) continue
      check(g.id, pointDistance(g.at, edge.a, edge.b) > clearance + 0.31, 'stand obstructs ' + edge.lane)
    }
    check(
      g.id,
      plan.runways.some(
        (r) => taxiRoute(plan, g, r, g.size, 'arrival') && taxiRoute(plan, g, r, g.size, 'departure'),
      ),
      'no round trip for rated class',
    )
  }
  for (const r of plan.runways) {
    check(
      r.id,
      plan.stands.some(
        (g) => taxiRoute(plan, g, r, r.size, 'arrival') && taxiRoute(plan, g, r, r.size, 'departure'),
      ),
      'no compatible stand',
    )
  }
  return plan
}
// Cache compiled data locally. Only the seed and IDs go over the wire.
// Bound the cache for long-lived servers hosting many short party rooms.
const cache = new Map()
export function airfield(s) {
  const ids = history(s)
  const key = s.seed + '|' + ids.join(',')
  if (!cache.has(key)) {
    const plan = compileAirfield(designAirfield(s.seed, ids))
    plan.key = key
    if (cache.size >= 96) cache.delete(cache.keys().next().value)
    cache.set(key, plan)
  }
  return cache.get(key)
}
