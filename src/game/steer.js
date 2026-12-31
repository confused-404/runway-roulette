import { CubicBezierCurve3, Vector3 } from 'three'
import { aircraftSize, airfield, runwayFits, stripBy } from '../airport/airfield.js'
import { dist } from '../geometry/geometry.js'
import {
  center,
  drawable,
  finalTile,
  heading,
  holdReason,
  inBounds,
  joins,
  nearestHold,
  same,
  sideOf,
  tileAt,
} from './airspace.js'
import { communityImpact } from './community.js'
import { windowFor } from './cards/events.js'
import { hasEvent } from './effects.js'
import { approachSpeed, curve, facing, forgetCurve, joinLoop, onLoop, position, rollout } from './flight.js'
import { crossing } from './oddities.js'
import { mainId } from '../airport/ids.js'
import { canWaveOff, needsDeice } from './planes.js'
import { airPace, wakeOf } from './pressure.js'
import { steering } from './roles.js'
import { groundAt, taxiSpeed, vacate } from './taxiing.js'

// Everything that sends a flight along a new path. Other traffic is never a
// reason to refuse.
const fieldData = ({ id, a, b, axis, width }) => ({ id, a, b, axis, width })
const isTile = (q) => Array.isArray(q) && q.length === 2 && q.every(Number.isInteger) && inBounds(q)
const leftovers = [
  'leg',
  'climb',
  'duration',
  'track',
  'travel',
  'impact',
  'orbit',
  'phase',
  'leave',
  'fresh',
]

// The tile over which a departure turns up after takeoff.
export function climbTile(field) {
  const tile = tileAt([field.b[0] + 9 * field.axis[0], field.b[1] + 9 * field.axis[1]])
  if (inBounds(tile) && !sideOf(tile)) return tile
  return tileAt([field.b[0] + 4 * field.axis[0], field.b[1] + 4 * field.axis[1]])
}
// Why a drawn line cannot be flown, or an empty string. `strip` is the runway
// it should land on, if any.
export function lineReason(s, p, path, strip) {
  if (!Array.isArray(path) || !path.length || path.length > 30 || !path.every(isTile) || !drawable(s, path))
    return 'Invalid path'
  const end = path.at(-1)
  if (strip) {
    if (p.out) return 'This flight is leaving'
    if (!runwayFits(strip, aircraftSize(p.kind))) return 'Runway too short'
    if (!same(end, finalTile(strip))) return 'Draw the line to the runway'
    if (path.length > 1 && !joins(strip, heading(path.at(-2), end)))
      return 'Come in the way the runway points'
    if (hasEvent(s, 'oneroute')) {
      const other = s.planes.find((q) => q !== p && canWaveOff(q))
      if (other) return 'One at a time · Wait for ' + other.id
    }
    return ''
  }
  if (p.out && sideOf(end) === p.side) return ''
  if (p.out && sideOf(end)) return p.id + ' leaves by the ' + p.side
  return holdReason(s, end)
}
// The part of a drawn line that is still ahead. The flight goes on moving while
// somebody draws.
export function aheadOf(p, path) {
  const [x, , z] = position(p)
  let i = 0
  while (
    i < path.length - 1 &&
    dist([x, z], center(path[i + 1])) < dist(center(path[i]), center(path[i + 1]))
  )
    i++
  return path.slice(i)
}
// Follow a line from wherever the flight is now.
export function fly(s, p, path, strip) {
  const start = position(p),
    way = facing(p)
  for (const key of leftovers) delete p[key]
  Object.assign(p, { start, heading: way, tiles: path, age: 0 })
  p.state = strip ? 'Landing' : 'Flying'
  if (strip) {
    p.field = fieldData(strip)
    p.runway = strip.id
    Object.assign(p, vacate(s, p, strip))
    p.impact = communityImpact(s, p.kind, strip.id, false)
  } else if (p.out && sideOf(path.at(-1)) === p.side) p.leave = p.side
  else p.orbit = path.at(-1)
  forgetCurve(p)
  const line = curve(p)
  if (p.orbit) p.phase = line.phase
  p.flight = Math.max(0.5, line.getLength() / (approachSpeed[p.kind] * airPace(s)))
  if (strip) p.duration = p.flight + rollout
}
// Circle as soon as there is room for it.
export function circle(s, p) {
  const [x, , z] = position(p),
    [u, v] = facing(p)
  let tile = tileAt([x + 3 * u, z + 3 * v])
  if (holdReason(s, tile)) tile = nearestHold(s, p, [x, z])
  if (!tile) return 'No room to circle'
  fly(s, p, [tile])
}
// Send a flight to a loop without a drawn line, for events that push it.
export function park(s, p, tile) {
  const from = position(p),
    { fresh } = p
  for (const key of leftovers) delete p[key]
  p.leg = joinLoop(from, tile, airPace(s))
  p.orbit = tile
  p.state = 'Inbound'
  p.age = 0
  if (fresh) p.fresh = true
}
// A missed approach climbs along the current heading and meets a loop on its
// tangent.
export function waveOff(s, p) {
  if (!canWaveOff(p)) return 'Already on the runway'
  const start = new Vector3(...position(p))
  const [u, v] = facing(p),
    ahead = new Vector3(u, 0, v)
  // Aim a little past where the aircraft is pointing, so the climb is gentle.
  const goal = start.clone().addScaledVector(ahead, 9)
  const orbit = nearestHold(s, p, [goal.x, goal.z]) ?? tileAt([goal.x, goal.z])
  const { phase } = joinLoop(start.toArray(), orbit)
  const finish = new Vector3(...onLoop(orbit, phase)),
    tangent = new Vector3(Math.cos(phase), 0, -Math.sin(phase))
  const distance = start.distanceTo(finish)
  const climb = start.clone().addScaledVector(ahead, Math.min(6, distance * 0.28 + 2))
  climb.y = 5.3
  const join = finish.clone().addScaledVector(tangent, -Math.min(6, distance * 0.31 + 1))
  join.y = 5.25
  const points = [start, climb, join, finish]
  for (const key of [...leftovers, 'start', 'tiles', 'heading', 'flight', 'next']) delete p[key]
  Object.assign(p, { climb: points.map((q) => q.toArray()), orbit, phase, age: 0, state: 'Going around' })
  p.duration = Math.max(4, new CubicBezierCurve3(...points).getLength() / 5)
  p.fuel = Math.max(0.1, p.fuel - 3)
  forgetCurve(p)
  s.stats.waveOffs++
  s.notice = p.id + ' goes around'
  s.ttl = 3
}
// Why a runway takes nobody right now, whoever else is on it.
export function runwayReason(s, p, id, landing) {
  const wreck = s.wrecks.find((w) => w.runway === id)
  if (wreck) return 'Wreck on the runway'
  if (id === mainId && crossing(s)) return 'Cows on the runway'
  if (s.wakes[id] > 0 && !wakeOf(s, p)) return 'Wake on the runway · ' + Math.ceil(s.wakes[id]) + 's'
  if (s.rest[id] > 0) return 'Runway spacing · ' + Math.ceil(s.rest[id]) + 's'
  const open = windowFor(s)
  if (open && open !== (landing ? 'land' : 'launch'))
    return open === 'land' ? 'Landings only right now' : 'Launches only right now'
  return ''
}
// Whether a waiting flight may line up and go.
export function launchReason(s, p) {
  if (!p.entry) return 'Take it to a runway first'
  const strip = stripBy(airfield(s), p.entry.runway)
  if (!strip?.entries.some((e) => dist(e, p.entry.at) < 0.05)) return 'Runway changed · Draw a new route'
  if (needsDeice(s, p)) return 'Needs de-icing first'
  if (p.stuck) return 'Stuck after a crash'
  return runwayReason(s, p, strip.id, false)
}
export function launch(s, p) {
  const strip = stripBy(airfield(s), p.entry.runway),
    from = groundAt(p),
    to = p.entry.at
  p.track = [from, to]
  p.travel = Math.max(0.2, dist(from, to) / taxiSpeed)
  p.age = 0
  p.state = 'Departing'
  p.steer = steering(s)
  p.field = fieldData(strip)
  p.runway = strip.id
  p.impact = communityImpact(s, p.kind, strip.id, true)
  // How long it stood at the runway.
  p.wasted = s.clock - (p.idle ?? s.clock)
  for (const key of ['entry', 'cleared', 'stop', 'gate', 'pad', 'back', 'idle']) delete p[key]
}
// Off the ground: join the others in the air, along the line already drawn.
export function liftOff(s, p) {
  const { plan } = p
  p.fuel = p.tank = 50
  // The end of the takeoff roll gives the place and direction.
  p.age -= 0.06
  const tile = climbTile(p.field)
  const path =
    plan && !lineReason(s, p, plan)
      ? plan
      : [(holdReason(s, tile) && nearestHold(s, p, center(tile))) || tile]
  delete p.plan
  fly(s, p, path)
}
