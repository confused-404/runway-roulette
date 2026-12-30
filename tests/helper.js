import assert from 'node:assert/strict'
import { airfield, standBy } from '../src/airport/airfield.js'
import { center, complete } from '../src/game/airspace.js'
import { position } from '../src/game/flight.js'
import { command, fresh, tick } from '../src/game/game.js'
import { beginShift } from '../src/game/shifts.js'
import { nodeAt, nodesOf } from '../src/game/taxiing.js'
import { fleet } from '../src/game/trucks.js'

// A run that is already in its first shift. `roles` gives each player a job.
export function live(seed = 1, projects = [], { roles = { 1: 'solo' }, shifts = 0, planes } = {}) {
  const s = fresh(seed, projects, shifts)
  s.crew = Object.keys(roles).map(Number)
  s.controllers = s.crew.length
  beginShift(s)
  Object.assign(s, { phase: 'live', brief: 0, roles: { ...roles } })
  fleet(s)
  if (planes) Object.assign(s, { planes, next: 1e6 })
  return s
}
export const alone = (seed, projects, more) => live(seed, projects, { ...more, planes: [] })
export function run(s, seconds) {
  for (let i = 0; i < Math.round(seconds * 10); i++) tick(s, 0.1)
}
export function until(s, check, limit = 200) {
  for (let i = 0; i < limit * 10; i++) {
    if (check()) return
    tick(s, 0.1)
  }
  assert.fail('never happened: ' + check)
}
export const ok = (s, p, action, to, who = 1) => assert.equal(command(s, p.id, action, who, to), undefined)
export const no = (s, p, action, to, why, who = 1) =>
  assert.match(command(s, p.id, action, who, to) ?? '', why)
let slot = 0
const plane = (s, id, more) => {
  const p = { id, slot: slot++ % 16, kind: 1, fuel: 60, tank: 60, side: 'east', age: 0, ...more }
  s.planes.push(p)
  return p
}
export const holding = (s, id, orbit, more) => plane(s, id, { state: 'Holding', orbit, phase: 0, ...more })
export function parked(s, id, gate, more) {
  const { at } = standBy(airfield(s), gate)
  return plane(s, id, { state: 'At gate', gate, park: at, step: 0, due: 60, clock: 60, arrived: 0, ...more })
}
// Standing on a taxiway junction.
export const standing = (s, id, at, more) =>
  plane(s, id, { state: 'Taxiing', track: [at, at], travel: 0.05, age: 0.05, ...more })
// The line that leads a flight down to a runway.
export function lineTo(s, p, runway = '09') {
  const strip = airfield(s).runways.find((r) => r.id === runway)
  const [x, , z] = position(p)
  return { path: complete(s, strip, [x, z]), runway }
}
export const nodes = (s, ...points) => {
  const { graph } = airfield(s)
  nodesOf(graph)
  return { nodes: points.map((at) => nodeAt(graph, at).index) }
}
export { center }
