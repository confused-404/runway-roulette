import { airfield, aircraftSize, portalsFor } from '../airport/airfield.js'
import { dist } from '../geometry/geometry.js'
import { complete, wayOut } from './airspace.js'
import { pathClear, warnings } from './collisions.js'
import { facing, position, rollout, takeoff } from './flight.js'
import { command, fresh, startNextShift, startRun, tick } from './game.js'
import { compatibleRunways, freeStands, servicePool } from './movement.js'
import { airborne, atRunway, ready, services, waiting } from './planes.js'
import { manual } from './roles.js'
import { fly, launch, launchReason } from './steer.js'
import { groundAt, nodeAt, origins, shortest, taxiTrack, nodesOf } from './taxiing.js'
import { loads, network, truckOrigins, wants, wayTo } from './trucks.js'

// A reproducible capacity exercise. A scripted crew gives the same orders as
// players would, one per controller every half second, and looks ahead before
// each. It is a careful dispatcher, not a prediction of how people will play.
// `prepare` may deal cards before the first shift, and `vote` picks one.
export function exercise(seed, ids, controllers = 1, shifts = 2, { prepare, vote, salt, watch } = {}) {
  const s = fresh(seed, ids, shifts, salt)
  s.crew = Array.from({ length: controllers }, (_, i) => i + 1)
  s.controllers = controllers
  startRun(s)
  prepare?.(s)
  let peak = 0,
    peakPayload = 0,
    commands = 0
  for (let t = 0; t < (shifts || 40) * 1400 && s.phase !== 'over'; t++) {
    if (s.phase === 'vote') startNextShift(s, [vote?.(s)].flat())
    if (s.phase === 'live' && t % 5 === 0) {
      commands += dispatch(s, controllers)
      peak = Math.max(peak, s.planes.length)
      if (t % 10 === 0) peakPayload = Math.max(peakPayload, JSON.stringify(s).length)
    }
    tick(s, 0.1)
    watch?.(s)
  }
  return { state: s, peak, commands, peakPayload }
}
// One round of orders. Returns how many were given. `give` hands an order to
// the game, and returns why the game refused.
export function dispatch(s, quota = 1, give = command) {
  let given = 0
  const order = (p, action, to) => {
    if (given >= quota || give(s, p.id, action, 0, to)) return false
    given++
    return true
  }
  const plan = airfield(s)
  nodesOf(plan.graph)
  separate(s, order)
  const byFuel = s.planes.filter((p) => airborne(p) && !p.out).sort((a, b) => a.fuel - b.fuel)
  // Nowhere to go and nearly dry: somebody else can have it.
  if (byFuel[0]?.fuel < 8 && s.diversions) order(byFuel[0], 'divert')
  for (const p of s.planes) if (p.out && airborne(p) && !p.leave) sendOut(s, p, order)
  for (const p of s.planes) if (atRunway(p)) depart(s, p, order)
  // Planes that had to stop look for another way round as well.
  for (const p of s.planes) if ((waiting(p) || p.stop) && !p.stuck) guide(s, plan, p, order)
  for (const p of s.planes) if (p.state === 'At gate') turnRound(s, plan, p, order)
  if (manual(s, 'drive')) deliver(s, plan, order)
  for (const p of byFuel) if (airborne(p)) bringIn(s, plan, p, order)
  return given
}
// Stop one of two taxiing planes that are about to touch, and send on those
// that have nothing in front of them any more.
function separate(s, order) {
  for (const { ids, time } of warnings(s, 3)) {
    if (time > 2) continue
    const pair = ids.map((id) => s.planes.find((p) => p.id === id)).filter(Boolean)
    const moving = pair.filter((p) => p.state === 'Taxiing' && !p.stop && !waiting(p) && !atRunway(p))
    // Whoever is not in the way when standing still.
    const stopper = moving.find((p) => pathClear(s, { ...p, stop: true }, 3, 0)) ?? moving[0]
    if (stopper) order(stopper, 'stop')
    else {
      const flyer =
        pair.find((p) => airborne(p) && p.state === 'Flying') ?? pair.find((p) => p.state === 'Landing')
      if (flyer) order(flyer, 'hold')
    }
  }
  for (const p of s.planes)
    if (
      p.stop &&
      !p.stuck &&
      pathClear(s, { ...p, stop: undefined }, Math.min(6, p.travel - p.age + 1), 0.05)
    )
      order(p, 'stop')
}
const clearRoute = (s, p, path) => {
  const list = path.map((n) => n.index)
  const next = { ...p, stop: undefined, ...taxiTrack(s, p, list), age: 0, state: 'Taxiing' }
  return pathClear(s, next, next.travel + 1.5, 0.05) ? list : null
}
function guide(s, plan, p, order) {
  const size = aircraftSize(p.kind),
    from = origins(plan.graph, groundAt(p))
  if (p.out) {
    toRunway(s, plan, p, from, order)
    return
  }
  const gates = freeStands(s, p)
  const ways = gates
    .map((g) => ({ g, path: shortest(plan, from, nodeAt(plan.graph, g.at), size) }))
    .filter((w) => w.path)
    .sort((a, b) => a.g.size - b.g.size || a.path.length - b.path.length)
  for (const { g, path } of ways) {
    const list = clearRoute(s, p, path)
    if (!list) continue
    if (manual(s, 'ramp') && p.goal !== g.id && !order(p, 'gate', g.id)) return
    order(p, 'taxi', { nodes: list })
    return
  }
}
function toRunway(s, plan, p, from, order) {
  const size = aircraftSize(p.kind),
    pad = size > 1 && !p.treated && plan.facilities.find((f) => f.kind === 'deice')
  const ways = []
  for (const r of compatibleRunways(plan, p))
    for (const at of portalsFor(r, size, false)) {
      let path
      if (pad) {
        const stop = nodeAt(plan.graph, pad.at),
          there = shortest(plan, from, stop, size),
          back = there && shortest(plan, [stop], nodeAt(plan.graph, at), size)
        path = back && [...there, ...back.slice(1)]
      } else path = shortest(plan, from, nodeAt(plan.graph, at), size)
      if (path) ways.push(path)
    }
  const cost = (path) => path.reduce((n, node, i) => (i ? n + dist(node.at, path[i - 1].at) : 0), 0)
  for (const path of ways.sort((a, b) => cost(a) - cost(b))) {
    const list = clearRoute(s, p, path)
    if (list && order(p, 'taxi', { nodes: list })) return
  }
}
function turnRound(s, plan, p, order) {
  if (p.stuck) return
  if (p.step < services.length) {
    if (manual(s, 'ramp') && !p.called && !p.remaining) order(p, 'service')
  } else if (!ready(p)) return
  else if (manual(s, 'ramp')) {
    const { join } = plan.stands.find((g) => g.id === p.gate)
    if (clearRoute(s, { ...p, out: true }, [nodeAt(plan.graph, join)])) order(p, 'push')
  } else toRunway(s, plan, { ...p, out: true }, origins(plan.graph, p.park), order)
}
function depart(s, p, order) {
  if (launchReason(s, p)) return
  const next = structuredClone(p)
  launch(s, next)
  if (pathClear(s, next, next.travel + takeoff, 0.4)) order(p, 'launch')
}
const attempt = (s, p, path, strip) => {
  const next = structuredClone(p)
  fly(s, next, path, strip)
  return next
}
function sendOut(s, p, order) {
  const [x, , z] = position(p),
    path = wayOut(s, [x, z], p.side, facing(p))
  if (!path) return
  const next = attempt(s, p, path)
  if (pathClear(s, next, next.flight, 0.3)) order(p, 'fly', { path })
}
function bringIn(s, plan, p, order) {
  // No more planes on the ground than it has room for.
  const room = freeStands(s, p).length
  const coming = s.planes.filter(
    (q) => !q.out && !q.goal && (q.state === 'Landing' || (q.state === 'Taxiing' && waiting(q))),
  ).length
  if (room <= coming) return
  const [x, , z] = position(p),
    ways = []
  for (const strip of compatibleRunways(plan, p)) {
    const path = complete(s, strip, [x, z], [], facing(p))
    if (path) ways.push({ strip, path, next: attempt(s, p, path, strip) })
  }
  for (const { strip, path, next } of ways.sort((a, b) => a.next.flight - b.next.flight)) {
    if (Math.max(s.wakes[strip.id] ?? 0, s.rest[strip.id] ?? 0) > next.flight) continue
    if (!pathClear(s, next, next.flight + rollout + next.travel + 2, 0.35)) continue
    if (order(p, 'fly', { path, runway: strip.id })) return
  }
}
function deliver(s, plan, order) {
  const net = network(plan)
  const send = (t, to) => {
    const path = truckOrigins(net, t)
      .map((from) => wayTo(from, to, true) ?? wayTo(from, to))
      .filter(Boolean)[0]
    return !!path && order(t, 'drive', { nodes: path.map((n) => n.index) })
  }
  // A bump leaves a truck standing in the way.
  for (const t of s.trucks) if (t.stop && !t.stuck) order(t, 'stop')
  const free = (t) => !t.job && !t.track && !t.stuck
  for (const p of s.planes.filter((q) => wants(s, q)).sort((a, b) => a.due - b.due)) {
    const bay = net.node(net.bays.get(p.gate)),
      kind = servicePool(p)
    if (s.trucks.some((t) => t.kind === kind && dist(t.track?.at(-1) ?? t.at, bay.at) < 0.1)) continue
    const t = s.trucks.find((q) => q.kind === kind && free(q) && (!loads[kind] || q.load >= 1))
    if (t) send(t, bay)
  }
  for (const t of s.trucks)
    if (loads[t.kind] && free(t) && t.load < 1 && dist(t.at, net.depot) > 0.3) send(t, net.node(net.depot))
}
