import test from 'node:test'
import assert from 'node:assert/strict'
import { airfield, standBy } from '../src/airport/airfield.js'
import { facts } from '../src/airport/facts.js'
import { spawn } from '../src/game/arrivals.js'
import { warnings } from '../src/game/collisions.js'
import { backing, position, rollingWay } from '../src/game/flight.js'
import { startNextShift } from '../src/game/game.js'
import { jobTime, serviceCapacity, serviceSeconds } from '../src/game/movement.js'
import { layoverTime, turnaround } from '../src/game/pressure.js'
import { nodeAt, nodesOf, shortest } from '../src/game/taxiing.js'
import { alone, no, nodes, ok, parked, run, standing, until } from './helper.js'

const free = { due: 300, clock: 300 }
const west = [-8.45, -1.6]
// The shortest route from one place to another.
function way(s, from, to) {
  const plan = airfield(s)
  nodesOf(plan.graph)
  return { nodes: shortest(plan, [nodeAt(plan.graph, from)], nodeAt(plan.graph, to), 2).map((n) => n.index) }
}

test('each terminal has gates of its own kind', () => {
  const s = alone(1, ['north', 'south', 'district', 'remote'])
  const at = (gate, step) => serviceSeconds(s, { kind: 1, step, gate })
  assert.deepEqual(
    [0, 1, 2].map((step) => at('A', step)),
    [jobTime, jobTime, jobTime],
  )
  assert.ok([0, 1, 2].every((step) => at('N1', step) < jobTime))
  assert.ok(at('S1', 0) > jobTime && at('S1', 1) === 1 && at('S1', 2) === jobTime)
  assert.ok(at('W1', 0) > jobTime && at('W1', 1) === jobTime)
  assert.equal(turnaround(s, { kind: 1, gate: 'K1' }), turnaround(s, { kind: 1, gate: 'A' }) + 25)
  const linked = alone(1, ['south', 'transfer'])
  assert.ok(serviceSeconds(linked, { kind: 1, step: 0, gate: 'S1' }) < jobTime)
  for (const id of ['north', 'south', 'district', 'remote'])
    assert.ok(
      facts(alone(1), id).some((f) => / here$/.test(f.text) || /backing out/.test(f.text)),
      id + ' says what is special about it',
    )
})
test('more gates bring more crews', () => {
  const few = alone(1),
    many = alone(1, ['north', 'south', 'district', 'remote'])
  assert.equal(serviceCapacity(few, 'bags'), 1)
  assert.ok(serviceCapacity(many, 'bags') > 1)
  assert.ok(serviceCapacity(many, 'bags') <= 4)
})
test('a plane that backs out stands in the taxiway before it drives on', () => {
  const first = alone(1),
    p = parked(first, 'SK1', 'B', { step: 3, kind: 0, ...free })
  ok(first, p, 'taxi', way(first, p.park, west))
  assert.equal(p.back, undefined, 'not in the first shift')

  const s = alone(1)
  s.shift = 2
  const q = parked(s, 'SK2', 'B', { step: 3, kind: 0, ...free }),
    { join } = standBy(airfield(s), 'B')
  ok(s, q, 'taxi', way(s, q.park, west))
  assert.ok(backing(q))
  assert.ok(q.travel > p.travel + 3)
  run(s, 0.3)
  // Its nose still points at the terminal.
  assert.ok(rollingWay(q)[1] < 0)
  until(s, () => q.age > q.back.roll + 0.2)
  const [x, , z] = position(q)
  assert.ok(Math.hypot(x - join[0], z - join[1]) < 0.02)
  assert.equal(q.gate, undefined, 'the gate is free')
  const left = q.back.roll + q.back.hold - q.age
  // A new route does not shorten the wait.
  ok(s, q, 'taxi', way(s, join, west))
  assert.ok(Math.abs(q.back.hold - left) < 1e-6)
  run(s, left - 0.2)
  assert.deepEqual(position(q), [x, position(q)[1], z])
  run(s, 1)
  assert.ok(!backing(q) && position(q)[0] < x - 0.5)
  run(s, 20)
  assert.ok(Math.hypot(position(q)[0] + 8.45, position(q)[2] + 1.6) < 0.05)
})
test('warnings know that a plane will back into the way', () => {
  const s = alone(1)
  s.shift = 2
  const p = parked(s, 'SK1', 'B', { step: 3, kind: 0, ...free }),
    q = standing(s, 'SK2', west, { kind: 0 })
  const far = standBy(airfield(s), 'C').join
  ok(s, p, 'taxi', way(s, p.park, far))
  run(s, 1)
  ok(s, q, 'taxi', way(s, west, far))
  assert.ok(warnings(s, 6).some(({ ids }) => ids.includes('SK1') && ids.includes('SK2')))
})
test('planes at the west gates drive straight out', () => {
  const s = alone(1, ['remote'])
  s.shift = 2
  const p = parked(s, 'FL1', 'W1', { step: 3, ...free })
  ok(s, p, 'taxi', nodes(s, p.park, standBy(airfield(s), 'W1').join))
  assert.equal(p.back, undefined)
})
test('from the third shift on some planes stay longer, with the clock to match', () => {
  const s = alone(1)
  let long = 0
  for (const shift of [2, 3])
    for (let i = 0; i < 200; i++) {
      s.shift = shift
      s.planes = []
      if (spawn(s) && s.planes[0].layover) {
        assert.equal(shift, 3)
        long++
      }
    }
  assert.ok(long > 20 && long < 70, String(long))
  s.planes = []
  const p = parked(s, 'FL1', 'B', { step: 3, layover: layoverTime, ...free })
  const out = nodes(s, p.park, standBy(airfield(s), 'B').join)
  no(s, p, 'taxi', out, /Long stay/)
  assert.equal(turnaround(s, { kind: 1, layover: layoverTime }), turnaround(s, { kind: 1 }) + layoverTime)
  run(s, layoverTime - 1)
  no(s, p, 'taxi', out, /Long stay/)
  run(s, 1.2)
  ok(s, p, 'taxi', out)
})
test('once everything is built the crew only picks a perk', () => {
  const s = alone(1)
  Object.assign(s, { phase: 'vote', sites: [], offers: ['coffee', 'crowd'] })
  startNextShift(s, ['crowd'])
  assert.equal(s.choice, 'crowd')
  assert.equal(s.deal, '')
  assert.deepEqual(s.projects, [])
})
