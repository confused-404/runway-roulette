import { test } from 'node:test'
import assert from 'node:assert/strict'
import { airfield, standBy } from '../src/airport/airfield.js'
import { compileTaxiways, route } from '../src/airport/taxi.js'
import { startNextShift } from '../src/game/game.js'
import { extendRoute, groundAt, nodeAt, nodesOf, origins, roundTurns, shortest } from '../src/game/taxiing.js'
import { launchReason } from '../src/game/steer.js'
import { alone, holding, lineTo, live, no, ok, parked, run, standing, until } from './helper.js'

const sketch = (s, p, ...points) =>
  points.reduce((path, at) => extendRoute(airfield(s), p, path, at), []).map((n) => n.index)
const wayTo = (s, p, to) => {
  const { graph } = airfield(s)
  return {
    nodes: shortest(airfield(s), origins(graph, groundAt(p)), nodeAt(graph, to), 1).map((n) => n.index),
  }
}
test('a plane is taxied to a gate, serviced, taken to a runway and launched', () => {
  const s = alone(1),
    p = holding(s, 'FL1', [5, 0], { fuel: 200 })
  ok(s, p, 'fly', lineTo(s, p))
  until(s, () => p.state === 'Taxiing' && p.age >= p.travel)
  const gate = standBy(airfield(s), 'B')
  ok(s, p, 'taxi', wayTo(s, p, gate.at))
  until(s, () => p.state === 'At gate')
  assert.equal(p.gate, 'B')
  no(s, p, 'taxi', wayTo(s, p, [-8, 0.65]), /Gate jobs first/)
  // Trucks drive themselves for a crew of one.
  until(s, () => p.step === 3)
  ok(s, p, 'taxi', wayTo(s, p, [-8, 0.65]))
  until(s, () => p.entry && p.age >= p.travel)
  assert.equal(p.gate, undefined)
  run(s, 5)
  assert.equal(p.state, 'Taxiing')
  ok(s, p, 'launch')
  until(s, () => !s.planes.includes(p))
  assert.equal(s.stats.launched, 1)
  assert.equal(s.stats.ontime, 1)
})
test('a drag picks the long way around a satellite terminal', () => {
  const s = alone(15, ['north', 'link'])
  const p = standing(s, 'FL1', [4, 0.65])
  const direct = sketch(s, p, standBy(airfield(s), 'N2').at),
    around = sketch(s, p, [5, -1.6], [-9.18, -1.6], [-9.18, -6.72], standBy(airfield(s), 'N2').at)
  const x = (list) => Math.min(...list.map((i) => nodesOf(airfield(s).graph)[i].at[0]))
  assert.ok(x(direct) > -9)
  assert.ok(x(around) < -9)
  ok(s, p, 'taxi', { nodes: around })
  until(s, () => p.state === 'At gate')
  assert.equal(p.gate, 'N2')
})
test('a route may stop anywhere, and one key stops and starts the plane', () => {
  const s = alone(1),
    p = standing(s, 'FL1', [6, -1.6])
  ok(s, p, 'taxi', wayTo(s, p, [-8.45, -1.6]))
  run(s, 1)
  ok(s, p, 'stop')
  const at = groundAt(p)
  run(s, 3)
  assert.deepEqual(groundAt(p), at)
  ok(s, p, 'stop')
  until(s, () => p.age >= p.travel)
  assert.ok(Math.abs(groundAt(p)[0] + 8.45) < 0.1)
  no(s, p, 'stop', undefined, /Draw it a route/)
})
test('a route drawn during the approach goes on from the exit', () => {
  const s = alone(1),
    p = holding(s, 'FL1', [5, 0], { fuel: 200 })
  ok(s, p, 'fly', lineTo(s, p))
  const to = standBy(airfield(s), 'C').at
  const { graph } = airfield(s)
  const from = origins(graph, p.track.at(-1))
  const list = shortest(airfield(s), from, nodeAt(graph, to), 1).map((n) => n.index)
  run(s, p.flight + 1)
  ok(s, p, 'taxi', { nodes: list })
  until(s, () => p.state === 'At gate')
  assert.equal(p.gate, 'C')
})
test('only routes over real pavement are accepted', () => {
  const s = alone(1),
    p = standing(s, 'FL1', [6, -1.6])
  for (const list of [undefined, [], [1e9], ['1'], Array(61).fill(0)])
    no(s, p, 'taxi', { nodes: list }, /Invalid/)
  const good = wayTo(s, p, [-8.45, -1.6]).nodes
  no(s, p, 'taxi', { nodes: [good[0], good.at(-1)] }, /Invalid/)
  no(s, p, 'taxi', { nodes: good.slice(1).reverse() }, /Invalid|further/)
  no(s, p, 'taxi', undefined, /Invalid/)
})
test('jets must pass the de-icing pad before takeoff', () => {
  const s = alone(22, ['express', 'long', 'parallel', 'deice']),
    plan = airfield(s),
    pad = plan.facilities.find((f) => f.kind === 'deice').at
  const p = standing(s, 'SK1', [-7.34, -1.6], { kind: 0, out: true })
  ok(s, p, 'taxi', wayTo(s, p, [-8, 0.65]))
  until(s, () => p.age >= p.travel)
  assert.match(launchReason(s, p), /de-icing/)
  no(s, p, 'launch', undefined, /de-icing/)
  ok(s, p, 'taxi', wayTo(s, p, pad))
  until(s, () => p.pause)
  until(s, () => p.treated)
  assert.equal(s.stats.treated, 1)
})
test('a new building between shifts leaves planes on the ground where they are', () => {
  const s = live(24, ['parallel'], { planes: [] }),
    p = parked(s, 'FL1', 'B', { step: 3 }),
    q = standing(s, 'FL2', [6, -1.6])
  s.phase = 'vote'
  s.offers = ['north']
  startNextShift(s, ['north'])
  s.phase = 'live'
  ok(s, q, 'taxi', wayTo(s, q, standBy(airfield(s), 'N2').at))
  ok(s, p, 'taxi', wayTo(s, p, [-8, 0.65]))
})
test('turns are rounded except where a plane has to stop', () => {
  const line = [
    [0, 0],
    [1, 0],
    [1, 1],
  ]
  assert.deepEqual(roundTurns(line, 1), line)
  assert.ok(roundTurns(line).length > 3)
})
test('routing bias never bypasses closures or moves against a one-way restriction', () => {
  const graph = compileTaxiways([
    {
      id: 'one',
      oneWay: true,
      points: [
        [0, 0],
        [0, 2],
      ],
    },
    {
      id: 'two',
      points: [
        [0, 0],
        [3, 0],
        [3, 2],
        [0, 2],
      ],
    },
  ])
  const stroke = [
    [0, 2],
    [0, 0],
  ]
  assert.equal(route(graph, [0, 2], [0, 0], { stroke }).distance, 8)
  assert.equal(route(graph, [0, 2], [0, 0], { stroke, closed: ['two'] }), null)
})
