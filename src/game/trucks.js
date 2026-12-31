import { airfield } from '../airport/airfield.js'
import {
  add,
  coordinate,
  dist,
  mix,
  mul,
  pointDistance,
  pointKey,
  project,
  unit,
} from '../geometry/geometry.js'
import { has } from '../airport/projects.js'
import { oneCrew, serviceCapacity, servicePool, serviceSeconds } from './movement.js'
import { jobPace } from './pressure.js'
import { manual } from './roles.js'
import { stillAhead, withoutLoops } from './taxiing.js'
import { tell } from './tells.js'

// The trucks that do gate jobs and the network they drive on: a service road
// behind the gates of each terminal, slow tunnels between terminals, and the
// taxiways, which are quick and full of planes.
const roadSpeed = 3.4,
  tunnelSpeed = 1.3
export const depotReach = 0.35
// Jobs before a truck has to go back to the depot, when somebody drives it.
export const loads = { bags: 4, loader: 2, fuel: 3, tug: 0, rescue: 0 }
const refillTime = 1.2
export const truckNames = {
  bags: 'Bags',
  loader: 'Pallets',
  fuel: 'Fuel',
  tug: 'Tug',
  rescue: 'Rescue',
}
const nets = new WeakMap()
// Nodes are { at, out: [{ node, kind, length }] }, with a number in `index`.
export function network(plan) {
  if (nets.has(plan)) return nets.get(plan)
  const nodes = [],
    byKey = new Map(),
    links = []
  const node = (at) => {
    const key = pointKey(at)
    if (!byKey.has(key)) {
      byKey.set(key, { at, out: [], index: nodes.length })
      nodes.push(byKey.get(key))
    }
    return byKey.get(key)
  }
  const join = (a, b, kind) => {
    if (a === b) return
    const length = dist(a.at, b.at)
    a.out.push({ node: b, kind, length })
    b.out.push({ node: a, kind, length })
    links.push({ a: a.at, b: b.at, kind })
  }
  // Where trucks turn onto a taxiway, the taxiway needs a junction.
  const lanes = plan.graph.edges
    .filter((e) => !e.lane.startsWith('stand-') && !e.closed)
    .map((e) => ({ a: e.a, b: e.b, cuts: [e.a, e.b] }))
  const onto = (at) => {
    let best
    for (const lane of lanes) {
      const d = pointDistance(at, lane.a, lane.b)
      if (!best || d < best.d) best = { d, lane }
    }
    const { a, b, cuts } = best.lane
    const k = Math.max(0, Math.min(1, project(at, a, b)))
    const q = mix(a, b, k)
    cuts.push(q)
    return q
  }
  const bays = new Map(),
    roads = []
  for (const t of plan.terminals) {
    const stands = plan.stands.filter((g) => g.terminal === t.id).sort((a, b) => a.at[0] - b.at[0])
    if (!stands.length) continue
    const spots = stands.map((g) => add(g.at, mul(unit(g.join, g.at), 0.58)))
    spots.forEach((at, i) => bays.set(stands[i].id, at))
    const ends = [add(spots[0], [-1.1, 0]), add(spots.at(-1), [1.1, 0])]
    const line = [ends[0], ...spots, ends[1]]
    for (let i = 1; i < line.length; i++) join(node(line[i - 1]), node(line[i]), 'road')
    for (const end of ends) roads.push([end, onto([end[0], stands[0].join[1]])])
    roads.at(-1).terminal = roads.at(-2).terminal = t.id
  }
  for (const [end, lane] of roads) join(node(end), node(lane), 'link')
  for (const { a, b, cuts } of lanes) {
    cuts.sort((u, v) => project(u, a, b) - project(v, a, b))
    for (let i = 1; i < cuts.length; i++)
      if (dist(cuts[i - 1], cuts[i]) > 1e-4) join(node(cuts[i - 1]), node(cuts[i]), 'taxi')
  }
  const depot = roads[0][0]
  const seen = new Set([plan.terminals[0].id])
  for (const road of roads) {
    if (seen.has(road.terminal)) continue
    seen.add(road.terminal)
    const ends = roads.filter((r) => r.terminal === road.terminal).map((r) => r[0])
    ends.sort((a, b) => dist(a, depot) - dist(b, depot))
    join(node(depot), node(ends[0]), 'tunnel')
  }
  const net = { nodes, links, bays, depot, node: (at) => byKey.get(pointKey(at)) }
  nets.set(plan, net)
  return net
}
const speedOn = (kind, auto) => (kind === 'tunnel' && !auto ? tunnelSpeed : roadSpeed)

// The quickest way between two nodes. Trucks that drive themselves keep off
// the taxiways.
export function wayTo(from, to, auto = false) {
  const best = new Map([[from, 0]]),
    prev = new Map(),
    open = new Set([from])
  while (open.size) {
    let at
    for (const n of open) if (!at || best.get(n) < best.get(at)) at = n
    if (at === to) break
    open.delete(at)
    for (const { node, kind, length } of at.out) {
      if (auto && (kind === 'taxi' || kind === 'link')) continue
      const cost = best.get(at) + length / speedOn(kind, auto)
      if (cost >= (best.get(node) ?? Infinity)) continue
      best.set(node, cost)
      prev.set(node, at)
      open.add(node)
    }
  }
  if (!best.has(to)) return null
  const path = [to]
  while (path[0] !== from) path.unshift(prev.get(path[0]))
  return path
}
const linkOf = (a, b) => a.out.filter((l) => l.node === b).sort((u, v) => u.length - v.length)[0]
// Where a truck is after `later` more seconds, and what it is driving on.
export function truckAt(t, later = 0) {
  if (!t.track) return { at: t.at, on: t.on ?? 'road' }
  const age = t.age + (t.stop || t.stuck ? 0 : later)
  for (let i = 1; i < t.track.length; i++) {
    if (age > t.times[i] && i < t.track.length - 1) continue
    const k = Math.min(1, (age - t.times[i - 1]) / (t.times[i] - t.times[i - 1] || 1))
    return {
      at: mix(t.track[i - 1], t.track[i], k),
      on: t.kinds[i - 1],
      toward: t.track[i],
      from: t.track[i - 1],
    }
  }
  return { at: t.at, on: t.on ?? 'road' }
}
// Where a new route for a truck may begin.
export function truckOrigins(net, t) {
  const { at, from, toward, on } = truckAt(t)
  const [here] = net.nodes
    .filter((n) => dist(n.at, at) < 0.05)
    .sort((a, b) => dist(a.at, at) - dist(b.at, at))
  if (here) return [here]
  // Nobody turns around inside a tunnel.
  // After a turn halfway along a road, `behind` is the end it turned away from.
  const ends = on === 'tunnel' ? [toward] : [toward, (from === t.track?.[0] && t.behind) || from]
  return ends.map((q) => q && net.node(q)).filter(Boolean)
}
export function sendTruck(s, t, path, auto = false) {
  const { at, on } = truckAt(t)
  const behind = truckOrigins(network(airfield(s)), t).find((n) => n !== path[0])?.at
  const track = [at],
    kinds = [],
    times = [0]
  const pace = Math.max(0.6, Math.min(2.5, 1 / jobPace(s)))
  path.forEach((node, i) => {
    const from = track.at(-1),
      length = dist(from, node.at)
    if (length < 0.02) return
    const kind = i ? linkOf(path[i - 1], node).kind : on
    kinds.push(kind)
    track.push(coordinate(node.at))
    times.push(times.at(-1) + length / (speedOn(kind, auto) * pace))
  })
  if (track.length < 2) return
  Object.assign(t, { track, kinds, times, age: 0 })
  delete t.stop
  if (behind) t.behind = behind
  else delete t.behind
}
export const aheadOfTruck = (net, t, list) =>
  Array.isArray(list)
    ? stillAhead(
        list,
        truckOrigins(net, t).map((n) => n.index),
      )
    : list
export function truckReason(s, t, list) {
  const net = network(airfield(s))
  if (t.job) return truckNames[t.kind] + ' truck is working'
  if (t.stuck) return 'Clear the crash first'
  if (!Array.isArray(list) || !list.length || list.length > 60) return 'Invalid route'
  const path = list.map((i) => (Number.isInteger(i) ? net.nodes[i] : undefined))
  if (path.some((n) => !n) || !truckOrigins(net, t).includes(path[0])) return 'Invalid route'
  for (let i = 1; i < path.length; i++) if (!linkOf(path[i - 1], path[i])) return 'Invalid route'
  return ''
}
// Extend a drawn truck route toward the pointer.
export function extendTruck(plan, t, path, at) {
  const net = network(plan)
  let target
  for (const node of net.nodes) if (!target || dist(node.at, at) < dist(target.at, at)) target = node
  if (dist(target.at, at) > 2.4) return path
  const seen = path.indexOf(target)
  if (seen >= 0) return path.slice(0, seen + 1)
  const [straight] = truckOrigins(net, t)
    .map((from) => wayTo(from, target))
    .filter(Boolean)
    .sort((a, b) => cost(a) - cost(b))
  return withoutLoops(path, (from) => wayTo(from, target)) ?? straight ?? path
}
const cost = (path) =>
  path.reduce((n, node, i) => {
    if (!i) return n
    const { length, kind } = linkOf(path[i - 1], node)
    return n + length / speedOn(kind)
  }, 0)

// One truck for every crew of each kind, parked at the depot at first.
export function fleet(s) {
  const plan = airfield(s),
    { depot } = network(plan)
  s.trucks ??= []
  // A driver needs a spare of each, to send one ahead while the other works.
  const byHand = manual(s, 'drive'),
    crews = (kind) => serviceCapacity(s, kind) + (byHand ? 1 : 0)
  const wanted = {
    bags: crews('bags'),
    ...(has(s, 'cargo') ? { loader: serviceCapacity(s, 'loader') } : {}),
    fuel: crews('fuel'),
    tug: crews('tug'),
    ...(byHand ? { rescue: 1 } : {}),
  }
  for (const kind of Object.keys(loads))
    for (let i = 1; i <= 4; i++) {
      const id = kind + i,
        old = s.trucks.find((t) => t.id === id)
      if (i <= (wanted[kind] ?? 0)) {
        if (!old) s.trucks.push({ id, kind, at: depot, age: 0, load: loads[kind] })
      } else if (old && !old.job) s.trucks = s.trucks.filter((t) => t !== old)
    }
}
// Whether a parked plane is waiting for a truck.
export const wants = (s, p) =>
  p.state === 'At gate' && p.step < 3 && !p.remaining && !p.stuck && (p.called || !manual(s, 'ramp'))
const bayOf = (s, p) => network(airfield(s)).bays.get(p.gate)
const active = (s) => s.trucks.some((t) => t.job)

// Trucks that drive themselves take the job of whoever has waited longest.
function dispatch(s) {
  const net = network(airfield(s))
  const waiting = s.planes
    .filter((p) => wants(s, p) && !s.trucks.some((t) => t.job === p.id))
    .sort((a, b) => (a.due ?? 0) - (b.due ?? 0))
  for (const p of waiting) {
    if (oneCrew(s) && active(s)) return
    const bay = net.node(bayOf(s, p))
    const [t] = s.trucks
      .filter((t) => t.kind === servicePool(p) && !t.job && !t.stuck)
      .sort((a, b) => dist(truckAt(a).at, bay.at) - dist(truckAt(b).at, bay.at))
    if (!t) continue
    const starts = truckOrigins(net, t),
      ways = starts.map((n) => wayTo(n, bay, true)).filter(Boolean)
    // Left on a taxiway by a driver who is gone: take the short way back.
    const way = ways[0] ?? starts.map((n) => wayTo(n, bay)).filter(Boolean)[0]
    if (!way) continue
    t.job = p.id
    sendTruck(s, t, way, true)
  }
}
// Start the job of a plane whose truck has arrived.
function begin(s, p, t, started) {
  const usual = serviceSeconds(s, p),
    free = s.instant > 0 && usual > 0.6
  if (free) {
    s.instant--
    tell(s, '⚡', { by: p.id, note: 'Instant' })
  }
  p.remaining = p.duration = free ? 0.3 : usual
  t.job = p.id
  delete p.called
  started(p)
}
export function runTrucks(s, dt, started) {
  if (!s.trucks) fleet(s)
  const net = network(airfield(s)),
    byHand = manual(s, 'drive')
  for (const t of s.trucks) {
    if (t.stuck) continue
    if (t.track) {
      if (!t.stop) t.age += dt
      const end = t.times.at(-1)
      if (t.age >= end) {
        t.at = t.track.at(-1)
        t.on = t.kinds.at(-1) === 'taxi' ? 'taxi' : 'road'
        delete t.track
        delete t.kinds
        delete t.times
        delete t.behind
        t.age = 0
      }
    }
    if (!byHand) t.load = loads[t.kind]
    else if (!t.track && !t.job && dist(t.at, net.depot) < depotReach && t.load < loads[t.kind])
      t.load = Math.min(loads[t.kind], t.load + dt / refillTime)
    // The job is over, or its plane is gone.
    if (t.job) {
      const p = s.planes.find((q) => q.id === t.job)
      if (!p || p.state !== 'At gate' || p.step > 2 || servicePool(p) !== t.kind) delete t.job
      else if (!p.remaining && !t.track && dist(t.at, bayOf(s, p)) < 0.1) begin(s, p, t, started)
    }
  }
  if (!byHand) {
    dispatch(s)
    return
  }
  for (const p of s.planes) {
    if (!wants(s, p) || (oneCrew(s) && active(s))) continue
    const bay = bayOf(s, p)
    const t = s.trucks.find(
      (q) =>
        q.kind === servicePool(p) &&
        !q.job &&
        !q.track &&
        !q.stuck &&
        dist(q.at, bay) < 0.1 &&
        (!loads[q.kind] || q.load >= 1),
    )
    if (!t) continue
    if (loads[t.kind]) t.load -= 1
    begin(s, p, t, started)
  }
}
// The airport changed under the trucks: put each one back on the network.
export function settleTrucks(s) {
  const net = network(airfield(s))
  for (const t of s.trucks ?? []) {
    const p = s.planes.find((q) => q.id === t.job),
      here = truckAt(t).at
    t.at =
      (p?.gate && net.bays.get(p.gate)) ??
      net.nodes.reduce((best, n) => (dist(n.at, here) < dist(best.at, here) ? n : best)).at
    for (const key of ['track', 'times', 'kinds', 'stop', 'on', 'behind']) delete t[key]
    t.age = 0
  }
}
export const bayFor = (s, gate) => network(airfield(s)).bays.get(gate)
