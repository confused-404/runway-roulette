import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, demand, incoming } from '../src/game/game.js'
import { position, maxFlights } from '../src/game/flight.js'
import { blueprint } from '../src/airport/blueprints.js'
import { exercise } from '../src/game/simulation.js'
test('capacity responds to distinct runway resources and never drops a flight as people leave', () => {
  const basic = fresh(13, ['crosswind', 'north', 'south'])
  assert.equal(demand(basic).capacity, 5)
  const hub = fresh(13, blueprint(13, 'metropolis'))
  assert.equal(hub.planes.length, 4)
  assert.equal(demand(hub).capacity, 6)
  hub.controllers = 5
  assert.equal(demand(hub).capacity, maxFlights)
  hub.phase = 'live'
  for (let i = hub.planes.length; i < maxFlights; i++) {
    Object.assign(hub.planes[i - 4], {
      state: 'At gate',
      gate: ['A', 'B', 'C', 'D'][i - 4],
      park: [i - 4, -3.6],
    })
    const expected = incoming(hub)
    hub.next = 0
    tick(hub, 0.1)
    assert.equal(hub.planes.at(-1).id, expected.id)
  }
  hub.controllers = 1
  tick(hub, 0.1)
  assert.equal(hub.planes.length, 8)
  assert.equal(new Set(hub.planes.map((p) => p.slot)).size, 8)
  for (const p of hub.planes) assert.ok(position(p).every(Number.isFinite))
})
test('a solo dispatcher and a crew can finish two shifts at a large airport', () => {
  for (const controllers of [1, 5]) {
    const { state: s, peakPayload } = exercise(21, blueprint(21, 'metropolis'), controllers)
    assert.equal(s.phase, 'over')
    assert.equal(s.time, 0)
    assert.ok(s.lives > 0)
    assert.ok(s.stats.launched > 5)
    assert.ok(peakPayload < 16384)
  }
})
import { near, runwayWindow, conflict } from '../src/game/movement.js'
test('long shared lanes are reserved only where motions coincide', () => {
  const a = { type: 'taxi', start: 0, end: 10, a: [0, 0], b: [10, 0] }
  const b = { type: 'taxi', start: 0, end: 10, a: [4, 0], b: [14, 0] }
  assert.ok(!near(a, b))
  assert.ok(near(a, { ...b, a: b.b, b: b.a }))
  const cross = { type: 'strip', a: [5, -1], b: [5, 1], start: 0, end: 2, width: 1, id: 'x' }
  assert.ok(!near(a, cross))
  assert.ok(near(a, { ...cross, start: 4, end: 5 }))
  assert.ok(near({ ...cross, start: 3, end: 8 }, a))
})
test('departure reservation begins after a remote de-ice wait and honors future wake', () => {
  const p = {
    id: 'FL11',
    runway: '09',
    field: { a: [0, 0], b: [12, 0], width: 1, id: '09' },
    kind: 1,
    state: 'Departing',
    track: [
      [0, -3],
      [0, 0],
    ],
    travel: 10,
    wait: 3,
    padIndex: -1,
    duration: 17,
    age: 0,
  }
  assert.deepEqual(runwayWindow(p), { start: 12.25, end: 17 })
  const heavy = { ...p, id: 'MC44', state: 'Landing', kind: 4, duration: 8 }
  assert.match(conflict({ planes: [heavy] }, p), /wake/)
  assert.match(conflict({ planes: [p] }, heavy), /wake/)
})
test('tower metering prevents an unbounded queue at the freight apron', () => {
  const s = fresh(19, ['cargo', 'sorting', 'deice'])
  s.phase = 'live'
  s.next = 0
  assert.equal(demand(s).blocked, 'Stack full')
  s.planes.length = 1
  tick(s, 0.1)
  assert.ok(s.planes.some((p) => p.freighter))
  s.planes = s.planes.filter((p) => p.freighter)
  s.count = 6
  assert.equal(demand(s).blocked, 'Freight hold')
})
