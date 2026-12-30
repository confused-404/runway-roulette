import test from 'node:test'
import assert from 'node:assert/strict'
import { jobFor, tick } from '../src/game/game.js'
import { freeStands, permittedGate, servicePool } from '../src/game/movement.js'
import { airfield, standBy } from '../src/airport/airfield.js'
import { alone, parked, run } from './helper.js'

test('passenger heavies and cargo go to different gates', () => {
  const s = alone(14, ['wide', 'cargo', 'sorting', 'parallel', 'stretch', 'deice'])
  // Advance through the normal demand generator, retiring the previous flight.
  const heavy = []
  for (let i = 0; i < 8; i++) {
    s.planes = []
    s.next = 0
    tick(s, 0.1)
    if (s.planes[0].kind === 4) heavy.push(s.planes[0])
  }
  assert.deepEqual(
    heavy.map((p) => p.freighter),
    [true, true, false],
  )
  const ids = (p) => freeStands(s, p).map((g) => g.id)
  assert.deepEqual(ids(heavy[0]), ['D', 'D2'])
  assert.deepEqual(ids(heavy[2]), ['A', 'C'])
  assert.ok(permittedGate(airfield(s), heavy[0], standBy(airfield(s), 'D2')))
})
test('a baggage crew and two freight loaders work at the same time', () => {
  const s = alone(11, ['cargo', 'sorting'])
  const planes = ['A', 'D', 'D2'].map((gate, i) =>
    parked(s, 'P' + i, gate, { freighter: i > 0, kind: i ? 4 : 0 }),
  )
  assert.deepEqual(planes.map(servicePool), ['bags', 'loader', 'loader'])
  assert.deepEqual(planes.map(jobFor), ['Bags', 'Pallets', 'Pallets'])
  let together = 0
  for (let i = 0; i < 150; i++) {
    run(s, 0.1)
    together = Math.max(together, planes.filter((p) => p.remaining && p.step === 0).length)
  }
  assert.ok(together >= 2)
  assert.ok(planes.every((p) => p.step > 0))
})
