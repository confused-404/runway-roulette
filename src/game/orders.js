import { airfield, standBy, stripBy } from '../airport/airfield.js'
import { dist } from '../geometry/geometry.js'
import { fire, hasEvent } from './effects.js'
import { position } from './flight.js'
import { gateReason } from './movement.js'
import { airborne, arrived, atRunway, canWaveOff, jobFor, ready, services, steerable } from './planes.js'
import { keeper, manual, may, steering } from './roles.js'
import { aheadOf, circle, fly, launch, launchReason, lineReason, waveOff } from './steer.js'
import { aheadOnGround, nodeAt, routeReason, taxiTrack, nodesOf } from './taxiing.js'
import { aheadOfTruck, network, sendTruck, truckReason } from './trucks.js'

// What players may tell planes and trucks to do. An order that makes sense for
// the plane is carried out, however unwise. The answer is a reason if it is
// not, and nothing if it is.
export function command(s, id, action, who, to) {
  if (s.phase !== 'live') return
  const truck = s.trucks?.find((t) => t.id === id)
  if (truck) return driveTruck(s, truck, action, who, to)
  const p = s.planes.find((a) => a.id === id)
  if (!p) return
  const order = Object.hasOwn(orders, action) && orders[action]
  if (!order) return 'Unknown order'
  const duty = dutyFor(s, p, action)
  if (!may(s, who, duty)) return keeper(s, duty) + ' does that'
  return order(s, p, to, who)
}
export function dutyFor(s, p, action) {
  if (action === 'launch') return 'depart'
  if (['fly', 'hold', 'divert'].includes(action)) return p.out ? 'depart' : 'arrive'
  if (['service', 'gate', 'push'].includes(action)) return manual(s, 'ramp') ? 'ramp' : 'ground'
  return 'ground'
}
const orders = {
  // Draw a line through the air. It ends in a landing, a loop or off the map.
  fly(s, p, to, who) {
    const strip = to?.runway === undefined ? null : stripBy(airfield(s), to.runway)
    if (to?.runway !== undefined && !strip) return 'Runway too short'
    if (p.out && !airborne(p)) {
      // Drawn before takeoff, flown after it.
      if (!steering(s)) return 'Departures climb out by themselves'
      if (!p.entry && p.state !== 'Departing') return 'Take it to a runway first'
      const why = lineReason(s, p, to?.path)
      if (why) return why
      p.plan = to.path
      return
    }
    if (!steerable(p)) return 'Too late to turn'
    const why = lineReason(s, p, to?.path, strip)
    if (why) return why
    const moved = !strip && p.state === 'Holding'
    fly(s, p, aheadOf(p, to.path), strip)
    p.by = who
    if (moved) {
      p.mover = who
      fire(s, 'moved', p)
    }
  },
  // Circle here, or break off a landing.
  hold(s, p) {
    if (canWaveOff(p)) {
      waveOff(s, p)
      fire(s, 'wave', p)
      return
    }
    if (!airborne(p)) return 'Not in the air'
    if (p.state !== 'Flying') return 'Already circling'
    return circle(s, p)
  },
  divert(s, p, to, who) {
    if (!airborne(p) || p.out) return 'Only arrivals can divert'
    if (p.vip > 0) return 'A ★ flight cannot divert'
    const returns = hasEvent(s, 'boomerang')
    if (!returns && s.diversions < 1) return 'No diversions left'
    if (returns) {
      const { id, kind, freighter } = p
      ;(s.returning ??= []).push({ id, kind, ...(kind === 4 ? { freighter } : {}), wait: 25 })
    } else s.diversions--
    Object.assign(p, { start: position(p), state: 'Diverting', by: who, age: 0 })
    delete p.leave
    s.stats.diverted++
    fire(s, 'divert', p)
  },
  // Draw a route over the taxiways.
  taxi(s, p, to) {
    const list = aheadOnGround(airfield(s), p, to?.nodes)
    if (p.stuck) return 'Stuck after a crash'
    if (p.state === 'Landing' || (p.state === 'At gate' && !p.out)) {
      const why = routeReason(s, p.state === 'Landing' ? p : { ...p, out: true }, list)
      if (why) return why
      if (p.state === 'Landing') {
        // Drawn early. It goes on from the exit without stopping.
        p.next = list
        return
      }
      if (manual(s, 'ramp')) return 'Ramp pushes it back first'
      if (!ready(p)) return notReady(p)
      leaveGate(s, p)
    } else {
      if (p.state !== 'Taxiing') return 'Not on the ground'
      const why = routeReason(s, p, list)
      if (why) return why
    }
    drive(s, p, list)
  },
  // Stop or go, anywhere on the ground.
  stop(s, p) {
    if (p.state !== 'Taxiing') return 'Not taxiing'
    if (p.stuck) return 'Stuck after a crash'
    if (p.stop) delete p.stop
    else if (arrived(p)) return p.entry ? 'Waiting for takeoff' : 'Draw it a route'
    else p.stop = true
  },
  // Clear a flight for takeoff. If it is still taxiing it will not stop first.
  launch(s, p, to, who) {
    if (p.state !== 'Taxiing' || !p.out) return 'Not ready for takeoff'
    const why = launchReason(s, p)
    if (why && !(p.entry && !atRunway(p))) return why
    p.launcher = who
    if (atRunway(p)) launch(s, p)
    else p.cleared = !p.cleared
  },
  // Ramp: pick a gate, order gate jobs, push back.
  gate(s, p, to) {
    if (p.out || p.state === 'At gate') return 'Already has a gate'
    const gate = standBy(airfield(s), to),
      why = gateReason(s, p, gate)
    if (why) return why
    // Take the gate from another flight, unless that one is rolling there.
    const other = s.planes.find((q) => q !== p && q.goal === to)
    if (other?.state === 'Taxiing' && other.track && dist(other.track.at(-1), gate.at) < 0.05)
      return other.id + ' is on its way there'
    if (other) delete other.goal
    p.goal = to
  },
  service(s, p) {
    if (p.state !== 'At gate') return 'Not at a gate'
    if (!manual(s, 'ramp')) return 'Gate crews work by themselves'
    if (p.step >= services.length) return 'All jobs done'
    if (p.called || p.remaining) return jobFor(p) + ' already ordered'
    p.called = true
  },
  push(s, p) {
    if (p.state !== 'At gate') return 'Not at a gate'
    if (!ready(p)) return notReady(p)
    if (p.stuck) return 'Stuck after a crash'
    const { graph } = airfield(s),
      gate = standBy(airfield(s), p.gate)
    nodesOf(graph)
    leaveGate(s, p)
    drive(s, p, [nodeAt(graph, gate.join).index])
  },
}
const notReady = (p) =>
  p.step < services.length || p.remaining
    ? 'Gate jobs first'
    : 'Long stay · ' + Math.ceil(p.layover) + 's left'
function leaveGate(s, p) {
  p.out = true
  p.from = p.gate
  p.stay = s.clock - (p.arrived ?? s.clock)
  delete p.layover
}
// Put a flight on a route that has been checked.
export function drive(s, p, list) {
  const on = taxiTrack(s, p, list)
  // A line drawn from one runway makes no sense from another.
  if (on.entry?.runway !== p.entry?.runway) delete p.plan
  for (const key of ['entry', 'pad', 'back', 'stop', 'cleared', 'next', 'idle']) delete p[key]
  Object.assign(p, on, { age: 0, state: 'Taxiing' })
}
function driveTruck(s, t, action, who, to) {
  if (!manual(s, 'drive')) return 'Trucks drive themselves'
  if (!may(s, who, 'drive')) return keeper(s, 'drive') + ' does that'
  if (action === 'stop') {
    if (!t.track) return 'Draw it a route'
    if (t.stop) delete t.stop
    else t.stop = true
    return
  }
  if (action !== 'drive') return 'Unknown order'
  const net = network(airfield(s)),
    { nodes } = net
  const list = aheadOfTruck(net, t, to?.nodes)
  const why = truckReason(s, t, list)
  if (why) return why
  sendTruck(
    s,
    t,
    list.map((i) => nodes[i]),
  )
}
