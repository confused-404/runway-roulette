import { turnReach, route } from '../airport/taxi.js'
import { airfield, aircraftSize, portalsFor, runwayFits, standBy } from '../airport/airfield.js'
import { traitOf } from '../airport/terminals.js'
import {
  add,
  coordinate,
  dist,
  dot,
  length,
  mix,
  mul,
  pointDistance,
  pointKey,
  unit,
} from '../geometry/geometry.js'
import { position } from './flight.js'
import { gateReason, permittedGate } from './movement.js'
import { backingTime, taxiPace } from './pressure.js'
import { manual } from './roles.js'

// Routes over the taxiways. A route is a list of node numbers, drawn by a
// player, and may end anywhere: at a gate, at a runway or on open pavement,
// where the plane stops and waits. Nothing here looks at other traffic.
export const taxiSpeed = 3.8
// A plane that waits this far from a runway's edge is clear of it.
const clearance = 0.3
const lists = new WeakMap()
export function nodesOf(graph) {
  if (!lists.has(graph)) {
    const list = [...graph.nodes.values()]
    list.forEach((node, i) => (node.index = i))
    lists.set(graph, list)
  }
  return lists.get(graph)
}
export const nodeAt = (graph, at) => graph.nodes.get('0:' + pointKey(at))
export const linkTo = (a, b) => a.out.find((way) => way.node === b)?.edge
const near = (a, b) => dist(a, b) < 0.05

// Where a new route may begin: the junction a plane stands on, or either end
// of the taxiway it is on.
export function origins(graph, at) {
  const nodes = nodesOf(graph)
  const here = nodes.find((node) => near(node.at, at))
  if (here) return [here]
  let best
  for (const edge of graph.edges) {
    const d = pointDistance(at, edge.a, edge.b)
    if (!best || d < best.d - 1e-9) best = { d, edge }
  }
  // Backing out of a one-way lane is allowed, or two planes could block each
  // other for good.
  return [best.edge.a, best.edge.b].map((q) => nodeAt(graph, q))
}
// Where a plane is on the ground. One that lands counts as standing at its exit.
export const groundAt = (p) => {
  if (p.state === 'Landing' && p.track) return p.track.at(-1)
  const [x, , z] = position(p)
  return [x, z]
}
// The runway entry at a node, for flights on their way out.
export const entryAt = (plan, at) => plan.runways.find((r) => r.entries.some((e) => near(e, at)))
export const standAt = (plan, at) => plan.stands.find((g) => near(g.at, at))

// Whether a plane may drive a list of nodes. Returns the reason it may not.
export function routeReason(s, p, list) {
  const plan = airfield(s),
    nodes = nodesOf(plan.graph),
    size = aircraftSize(p.kind)
  if (!Array.isArray(list) || !list.length || list.length > 60) return 'Invalid taxi route'
  const path = list.map((i) => (Number.isInteger(i) ? nodes[i] : undefined))
  if (path.some((node) => !node) || !origins(plan.graph, groundAt(p)).includes(path[0]))
    return 'Invalid taxi route'
  for (let i = 1; i < path.length; i++) {
    const edge = linkTo(path[i - 1], path[i])
    if (!edge) return 'Invalid taxi route'
    if (edge.closed) return 'Taxiway closed'
    if (edge.size < size) return 'Taxiway too narrow for this flight'
  }
  const { at } = path.at(-1),
    gate = standAt(plan, at),
    strip = entryAt(plan, at)
  if (path.length === 1 && near(at, groundAt(p))) return 'Draw it further'
  if (gate && !(p.out && gate.id === p.gate)) {
    if (p.out) return 'This flight is leaving · Take it to a runway'
    if (manual(s, 'ramp') && p.goal !== gate.id)
      return p.goal ? 'Ramp wants it at gate ' + p.goal : 'Ramp has not picked a gate yet'
    const why = gateReason(s, p, gate)
    if (why) return why
  }
  if (strip && p.out && !runwayFits(strip, size, at))
    return runwayFits(strip, size) ? 'Too little runway from here' : 'Runway too short'
  return ''
}
// Cut corners inside the taxiway shoulders, except where the plane stops.
export function roundTurns(line, ...stops) {
  const out = [line[0]]
  for (let i = 1; i < line.length - 1; i++) {
    const a = line[i - 1],
      b = line[i],
      c = line[i + 1]
    const turn = dot(unit(a, b), unit(b, c))
    if (turn > 0.995 || turn < -0.96 || stops.includes(i)) {
      out.push(b)
      continue
    }
    const radius = Math.min(turnReach, 0.45 * dist(a, b), 0.45 * dist(b, c))
    const start = add(b, mul(unit(b, a), radius)),
      end = add(b, mul(unit(b, c), radius))
    for (let k = 0; k <= 4; k++) {
      const t = k / 4
      out.push(coordinate(mix(mix(start, b, t), mix(b, end, t), t)))
    }
  }
  out.push(line.at(-1))
  return out
}
const clearOf = (runways, at) =>
  runways.every((r) => pointDistance(at, r.a, r.b) > r.width / 2 + clearance - 1e-6)
// The part of a line up to `d` along it.
function upTo(points, d) {
  const out = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const step = dist(points[i - 1], points[i])
    if (d <= step) {
      out.push(coordinate(mix(points[i - 1], points[i], d / (step || 1))))
      break
    }
    out.push(points[i])
    d -= step
  }
  return out
}
function pointAt(points, d) {
  return upTo(points, d).at(-1)
}
// Leaving a gate: the plane backs out to the taxiway at half speed and stands
// there before it drives on. A new route during that time does not shorten it.
function backOut(s, p, line) {
  let at, hold
  if (p.state === 'At gate') {
    const stand = standBy(airfield(s), p.gate)
    if (!stand || traitOf(stand).drivesOut) return null
    at = stand.join
    hold = backingTime(s, p)
  } else if (p.state === 'Taxiing' && p.back && p.age < p.back.roll + p.back.hold) {
    at = p.back.at
    hold = p.back.hold - Math.max(0, p.age - p.back.roll)
  }
  if (!hold) return null
  const corner = line.findIndex((q) => near(q, at))
  return corner < 0 ? null : { at, hold, corner, way: length(line.slice(0, corner + 1)) }
}
// The track of a drawn route: what to put on the flight. A route that ends at
// a runway stops short of it, and `entry` says where it will line up.
export function taxiTrack(s, p, list) {
  const plan = airfield(s),
    nodes = nodesOf(plan.graph),
    from = groundAt(p)
  const line = [from, ...list.map((i) => nodes[i].at)].filter((q, i, all) => !i || !near(q, all[i - 1]))
  const pad = p.out && plan.facilities.find((f) => f.kind === 'deice')
  const stop = pad ? line.findIndex((q) => near(q, pad.at)) : -1
  const out = backOut(s, p, line)
  let track = roundTurns(line, stop, out ? out.corner : -1)
  const end = line.at(-1),
    strip = p.out && entryAt(plan, end)
  let entry
  if (strip) {
    let d = length(track)
    while (d > 0 && !clearOf([strip], pointAt(track, d))) d -= 0.05
    track = upTo(track, Math.max(0, d))
    entry = { runway: strip.id, at: end }
  }
  if (track.length < 2) track.push(track[0])
  const speed = taxiSpeed * taxiPace(s),
    total = length(track)
  let travel = Math.max(0.05, total / speed),
    back
  if (out) {
    const { way, hold } = out,
      roll = (way / speed) * 2
    back = { at: out.at, part: Math.min(1, way / (total || 1)), roll, hold }
    travel += roll / 2 + hold
  }
  return {
    track,
    travel,
    ...(back ? { back } : {}),
    ...(stop >= 0 ? { pad: length(track.slice(0, track.findIndex((q) => near(q, pad.at)) + 1)) } : {}),
    ...(entry ? { entry } : {}),
  }
}
// How a landing leaves the runway by itself: off the pavement toward the
// nearest gate that could take it, and no further.
export function vacate(s, p, strip) {
  const plan = airfield(s),
    size = aircraftSize(p.kind)
  const [portal] = portalsFor(strip, size, true)
  if (!portal) return null
  const ways = plan.stands
    .filter((g) => permittedGate(plan, p, g))
    .map((g) => route(plan.graph, portal, g.at, { size }))
    .filter(Boolean)
    .sort((a, b) => a.distance - b.distance)
  if (!ways.length) return null
  const { points } = ways[0]
  let d = 0
  const total = length(points)
  while (d < total && !clearOf(plan.runways, pointAt(points, d))) d += 0.05
  const track = upTo(points, d)
  if (track.length < 2) track.push(track[0])
  return { track, travel: Math.max(0.1, length(track) / (taxiSpeed * taxiPace(s))) }
}
// The shortest legal list of nodes from a plane to a place, for the scripted
// dispatcher and for filling in between two points of a drag.
export function shortest(plan, froms, to, size, avoid) {
  let best = null
  for (const from of froms) {
    const path =
      from === to ? { points: [from.at], distance: 0 } : route(plan.graph, from.at, to.at, { size, avoid })
    if (path && (!best || path.distance < best.distance)) best = path
  }
  return best && best.points.map((at) => nodeAt(plan.graph, at))
}
// The part of a drawn route that is still ahead, as numbers.
export function aheadOnGround(plan, p, list) {
  if (!Array.isArray(list)) return list
  return stillAhead(
    list,
    origins(plan.graph, groundAt(p)).map((n) => n.index),
  )
}
export function stillAhead(list, starts) {
  const i = Math.max(...starts.map((n) => list.lastIndexOf(n)))
  return i > 0 ? list.slice(i) : list
}
// Extend a drawn route toward the pointer, or shorten it when dragged back.
export function extendRoute(plan, p, path, at) {
  const nodes = nodesOf(plan.graph),
    size = aircraftSize(p.kind)
  let target
  for (const node of nodes) if (!target || dist(node.at, at) < dist(target.at, at)) target = node
  if (dist(target.at, at) > 2.4) return path
  const seen = path.indexOf(target)
  if (seen >= 0) return path.slice(0, seen + 1)
  return (
    withoutLoops(path, (from) => shortest(plan, [from], target, size)) ??
    shortest(plan, origins(plan.graph, groundAt(p)), target, size) ??
    path
  )
}
// Go on from the end of a drawn line. If that would lead back over the line,
// as it does after a brush past a gate, drop the end of it first.
export function withoutLoops(path, onward) {
  for (let i = path.length - 1; i >= 0; i--) {
    const more = onward(path[i]),
      next = more && [...path.slice(0, i), ...more]
    if (next && new Set(next).size === next.length) return next
  }
  return null
}
