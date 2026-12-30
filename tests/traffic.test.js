import test from 'node:test'
import assert from 'node:assert/strict'
import { demand, incoming, tick } from '../src/game/game.js'
import { maxFlights, position } from '../src/game/flight.js'
import { blueprint } from '../src/airport/blueprints.js'
import { exercise } from '../src/game/simulation.js'
import { alone, holding, parked } from './helper.js'

test('capacity follows gates, crew and shift, and nobody leaves when players do', () => {
  assert.equal(demand(alone(13, ['crosswind', 'north', 'south'])).capacity, 10)
  const hub = alone(13, blueprint(13, 'metropolis'))
  const before = demand(hub).capacity
  hub.controllers = 5
  assert.equal(demand(hub).capacity, Math.min(maxFlights, before + 2))
  hub.shift = 30
  assert.equal(demand(hub).capacity, maxFlights)
  for (const gate of ['A', 'B', 'C']) parked(hub, 'P' + gate, gate)
  hub.planes.forEach((p, i) => (p.slot = i))
  for (let i = 0; i < 5; i++) {
    const { id } = incoming(hub)
    hub.next = 0
    tick(hub, 0.1)
    assert.equal(hub.planes.at(-1).id, id)
  }
  hub.controllers = 1
  tick(hub, 0.1)
  assert.equal(hub.planes.length, 8)
  assert.equal(new Set(hub.planes.map((p) => p.slot)).size, 8)
  for (const p of hub.planes) assert.ok(position(p).every(Number.isFinite))
})
test('new arrivals stop coming while too many circle, and freighters come one at a time', () => {
  const s = alone(19, ['cargo', 'sorting', 'deice'])
  for (const [i, tile] of [
    [5, 0],
    [3, 0],
  ].entries())
    holding(s, 'FL' + i, tile)
  assert.equal(demand(s).blocked, 'Stack full')
  s.planes = []
  holding(s, 'MC1', [5, 0], { kind: 4, freighter: true })
  s.count = 6
  assert.equal(demand(s).blocked, 'Freight hold')
})
test('a solo player and a crew can finish two shifts at a large airport', () => {
  for (const controllers of [1, 5]) {
    const { state: s, peakPayload } = exercise(21, blueprint(21, 'metropolis'), controllers)
    assert.equal(s.phase, 'over')
    assert.equal(s.time, 0)
    assert.ok(s.lives > 0)
    assert.ok(s.stats.launched > 3)
    assert.ok(peakPayload < 20000)
  }
})
