import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, command, startNextShift } from '../src/game/game.js'
import { airfield } from '../src/airport/airfield.js'
import { taxiIntent, dispatchPlan, roundTurns } from '../src/game/movement.js'
import { compileTaxiways, route } from '../src/airport/taxi.js'
const run = (s, seconds) => {
  for (let t = 0; t < seconds * 10; t++) tick(s, 0.1)
}

test('a stroke chooses the long way around a satellite and predicts the exact cleared track', () => {
  const s = fresh(15, ['north', 'link'])
  const p = s.planes[0],
    plan = airfield(s)
  const auto = dispatchPlan(s, p, true, 'N2')
  assert.ok(auto.points.some(([x]) => x > 9))
  const intent = taxiIntent(plan, p, true, 'N2', [
    [-9.18, -6.72],
    [-9.18, -1.6],
    [5, -1.6],
    [4, 0.65],
  ])
  assert.equal(command(s, p.id, 'taxi', 1, intent), undefined)
  assert.equal(s.phase, 'ready')
  const preview = dispatchPlan(s, p, true, 'N2')
  assert.ok(preview.points.some(([x]) => x < -9))
  assert.ok(preview.distance > auto.distance)
  assert.equal(command(s, p.id, 'clear', 1), undefined)
  assert.deepEqual(p.track, preview.points)
  assert.equal(p.gate, 'N2')
  run(s, 28)
  assert.equal(p.state, 'At gate')
  const departure = taxiIntent(plan, p, false, 'N2', [
    [9.43, -6.72],
    [9.43, -1.6],
    [-8.45, -1.6],
    [-8, 0.65],
  ])
  assert.equal(command(s, p.id, 'taxi', 1, departure), undefined)
  assert.ok(dispatchPlan(s, p, false, p.gate).points.some(([x]) => x > 9))
  assert.equal(command(s, p.id, 'resetTaxi', 1), undefined)
  assert.ok(dispatchPlan(s, p, false, p.gate).points.some(([x]) => x < -9))
})
test('a taxi stroke cannot substitute a runway portal, a heavy shortcut or the wrong stand', () => {
  const s = fresh(22, ['express', 'long', 'parallel', 'deice', 'wide'])
  const p = s.planes[0]
  p.kind = 4
  const request = { stroke: [[0, 0]], portal: [-2, 0.65], gate: 'A' }
  const invalid = (to) => assert.match(command(s, p.id, 'taxi', 1, to), /Invalid/)
  invalid(request)
  invalid({ ...request, portal: [6, 0.65], stroke: [[Infinity, 0]] })
  invalid({ ...request, portal: [6, 0.65], stroke: new Array(13).fill([0, 0]) })
  const arrival = { ...request, portal: [5, 0.65] }
  assert.equal(command(s, p.id, 'taxi', 1, arrival), undefined)
  assert.equal(command(s, p.id, 'clear', 1, 'A'), undefined)
  run(s, 26)
  invalid(request)
  invalid({ ...request, portal: [-16, 0.65], gate: 'B' })
  const good = taxiIntent(airfield(s), p, false, 'A', [
    [-8, -1.6],
    [-8, 0.65],
  ])
  assert.equal(command(s, p.id, 'taxi', 1, good), undefined)
  const trip = dispatchPlan(s, p, false, p.gate)
  assert.deepEqual(trip.portal, [-8, 0.65])
  assert.equal(trip.dwell, 3)
  assert.deepEqual(trip.points[trip.padIndex], [-12, -3.7])
  assert.deepEqual(trip.points.at(-1), [-8, 0.65])
})
test('a runway change clears a stale taxi plan while a harmless project preserves it', () => {
  const s = fresh(24, ['parallel'])
  const p = s.planes[0]
  const intent = taxiIntent(airfield(s), p, true, 'B', [
    [5, -1.6],
    [4, 0.65],
  ])
  command(s, p.id, 'taxi', 1, intent)
  s.phase = 'vote'
  s.offers = ['north']
  startNextShift(s, ['north'])
  assert.deepEqual(p.taxi, intent)
  command(s, p.id, 'runway', 1, '09R')
  assert.equal(p.taxi, undefined)
  assert.deepEqual(
    roundTurns(
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      1,
    ),
    [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
  )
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
test('the first clearance wins if two controllers drew routes to the same gate', () => {
  const s = fresh(73),
    [a, b] = s.planes
  for (const p of [a, b]) {
    const request = taxiIntent(airfield(s), p, true, 'B', [
      [5, -1.6],
      [5, 0.65],
    ])
    assert.equal(command(s, p.id, 'taxi', 1, request), undefined)
  }
  assert.equal(command(s, b.id, 'clear', 2), undefined)
  assert.equal(b.gate, 'B')
  assert.equal(a.taxi, undefined)
  assert.equal(a.state, 'Inbound')
})
