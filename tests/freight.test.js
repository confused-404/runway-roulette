import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, command, jobFor } from '../src/game/game.js'
import { permittedGate, freeStands, servicePool, dispatchPlan } from '../src/game/movement.js'
import { airfield, standBy } from '../src/airport/airfield.js'

test('a mixed fleet shares runways but sends passenger heavies and cargo to different stands', () => {
  const s = fresh(14, ['wide', 'cargo', 'sorting', 'parallel', 'stretch', 'deice'])
  const plan = airfield(s)
  s.phase = 'live'
  // Advance through the normal demand generator, retiring the previous flight.
  const heavy = []
  for (let i = 0; i < 7; i++) {
    s.planes = []
    s.next = 0
    tick(s, 0.1)
    if (s.planes[0].kind === 4) heavy.push(s.planes[0])
  }
  assert.deepEqual(
    heavy.map((p) => p.freighter),
    [true, true, false],
  )
  assert.deepEqual(
    freeStands(s, heavy[0]).map((g) => g.id),
    ['D', 'D2'],
  )
  assert.deepEqual(
    freeStands(s, heavy[2]).map((g) => g.id),
    ['A', 'C'],
  )
  const [cargo] = heavy
  cargo.runway = '09R'
  assert.ok(permittedGate(plan, cargo, standBy(plan, 'D2')))
  const route = dispatchPlan(s, cargo, true, 'D2')
  assert.ok(route.points.every(([, z]) => z > 1))
  const departure = dispatchPlan(s, cargo, false, 'D2')
  assert.equal(departure.dwell, 3)
  assert.deepEqual(departure.points[departure.padIndex], [-12, -3.7])
})
test('a baggage crew and two freight loaders can work on the same tick', () => {
  const s = fresh(11, ['cargo', 'sorting'])
  for (const [i, p] of s.planes.entries()) {
    Object.assign(p, {
      state: 'At gate',
      gate: ['A', 'D', 'D2'][i],
      step: 0,
      freighter: i > 0,
      kind: i ? 4 : 0,
    })
    assert.equal(servicePool(s, p), i ? 'loader' : 'bags')
    assert.equal(jobFor(p), i ? 'Pallets' : 'Bags')
    assert.equal(command(s, p.id, 'service', i + 1), undefined)
  }
  assert.deepEqual(
    s.planes.map((p) => p.remaining),
    [3, 2, 2],
  )
  tick(s, 2.1)
  assert.deepEqual(
    s.planes.map((p) => p.step),
    [0, 1, 1],
  )
})
