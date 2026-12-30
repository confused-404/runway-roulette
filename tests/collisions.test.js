import test from 'node:test'
import assert from 'node:assert/strict'
import { closeCalls, contacts, warnings } from '../src/game/collisions.js'
import { center, tiles, holdReason, same } from '../src/game/airspace.js'
import { airfield } from '../src/airport/airfield.js'
import { position } from '../src/game/flight.js'
import { network, truckAt } from '../src/game/trucks.js'
import { alone, holding, lineTo, live, ok, parked, run, standing, until } from './helper.js'

const east = [
    [-3, 0],
    [-2, 0],
    [-1, 0],
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  west = east.toReversed()
function headOn(event = '') {
  const s = alone(1)
  s.event = event
  const a = holding(s, 'AA1', east[0]),
    b = holding(s, 'BB2', west[0])
  ok(s, a, 'fly', { path: east })
  ok(s, b, 'fly', { path: west })
  return { s, a, b }
}
test('two planes on crossing lines are both allowed, warned about, and crash', () => {
  const { s } = headOn()
  assert.deepEqual(warnings(s), [])
  until(s, () => warnings(s).length > 0)
  const [w] = warnings(s)
  assert.deepEqual(w.ids.toSorted(), ['AA1', 'BB2'])
  assert.ok(w.crash && w.time > 3 && w.time <= 4)
  run(s, w.time + 0.5)
  assert.equal(s.planes.length, 0)
  assert.equal(s.lives, 2)
  assert.equal(s.stats.crashes, 1)
  assert.equal(s.fx[1], 'crash')
})
test('acting on the warning prevents the crash', () => {
  const { s, a } = headOn()
  until(s, () => warnings(s).length > 0)
  ok(s, a, 'fly', {
    path: [
      [-1, 0],
      [-1, 1],
      [-2, 2],
    ],
  })
  run(s, 12)
  assert.equal(s.stats.crashes, 0)
  assert.equal(s.planes.length, 2)
})
test('fog hides the warning and ghosts pass through each other', () => {
  const fog = headOn('fog').s
  for (let i = 0; i < 100 && !fog.stats.crashes; i++) {
    assert.deepEqual(warnings(fog), [])
    run(fog, 0.1)
  }
  assert.equal(fog.stats.crashes, 1)
  const { s } = headOn('ghosts')
  run(s, 12)
  assert.equal(s.stats.crashes, 0)
})
test('new arrivals cannot be hit until somebody moves them', () => {
  const s = alone(1)
  const a = holding(s, 'AA1', [5, 0], { fresh: true }),
    b = holding(s, 'BB2', [5, 0])
  assert.deepEqual(contacts(s), [])
  ok(s, a, 'fly', { path: [[5, 0]] })
  assert.equal(a.fresh, undefined)
  run(s, 6)
  assert.equal(s.stats.crashes, 1)
  assert.ok(!s.planes.includes(b))
})
test('loops on neighboring tiles never touch', () => {
  const s = alone(1)
  for (const tile of tiles) if (!holdReason(s, tile)) holding(s, 'P' + tile, tile, { fuel: 999 })
  for (const [i, p] of s.planes.entries()) p.age = (i * 0.7) % 6
  run(s, 7)
  assert.equal(s.stats.crashes, 0)
  assert.ok(!s.planes.some((p) => s.planes.some((q) => q !== p && same(p.orbit, q.orbit))))
})
test('a bump on the taxiways costs no life and holds both up for ten seconds', () => {
  const s = alone(1)
  const a = standing(s, 'AA1', [0, -1.6]),
    b = standing(s, 'BB2', [0.5, -1.6])
  run(s, 0.1)
  assert.equal(s.lives, 3)
  assert.equal(s.stats.bumps, 1)
  assert.ok(a.stuck > 9 && b.stuck > 9)
  run(s, 10.2)
  assert.ok(!a.stuck && !b.stuck)
  assert.equal(s.stats.bumps, 1)
})
test('landing on a plane that stands on the runway is a crash and leaves a wreck', () => {
  const s = alone(1)
  standing(s, 'AA1', [-3, 0.65])
  const b = holding(s, 'BB2', [5, 0], { fuel: 200 })
  ok(s, b, 'fly', lineTo(s, b))
  until(s, () => s.stats.crashes)
  assert.equal(s.lives, 2)
  assert.equal(s.wrecks[0].runway, '09')
  const c = holding(s, 'CC3', [5, 0], { fuel: 200 })
  s.wrecks[0].left = 40
  ok(s, c, 'fly', lineTo(s, c))
  until(s, () => c.state === 'Going around')
})
test('trucks bump on the taxiway but not on their own road', () => {
  const s = live(1, [], { roles: { 1: 'vehicles' }, planes: [] })
  const [t] = s.trucks
  standing(s, 'AA1', [0, -1.6])
  Object.assign(t, { at: [0, -1.6], on: 'road' })
  run(s, 0.1)
  assert.equal(s.stats.bumps, 0)
  t.on = 'taxi'
  run(s, 0.1)
  assert.equal(s.stats.bumps, 1)
  assert.ok(t.stuck)
  parked(s, 'BB2', 'A')
})
test('a truck that is hit by a landing plane is replaced at the depot', () => {
  const s = live(1, [], { roles: { 1: 'solo', 2: 'vehicles' }, planes: [] }),
    b = holding(s, 'BB2', [5, 0], { fuel: 200 }),
    [t] = s.trucks
  ok(s, b, 'fly', lineTo(s, b))
  until(s, () => b.touched)
  const [x, , z] = position(b)
  Object.assign(t, { at: [x, z], on: 'taxi' })
  run(s, 0.1)
  assert.equal(s.stats.crashes, 1)
  assert.deepEqual(truckAt(t), { at: network(airfield(s)).depot, on: 'road' })
})
test('fast flights are warned about just as early', () => {
  const s = alone(1),
    line = Array.from({ length: 13 }, (_, i) => [i - 6, 0])
  s.event = 'race'
  ok(s, holding(s, 'AA1', line[0]), 'fly', { path: line })
  ok(s, holding(s, 'BB2', line.at(-1)), 'fly', { path: line.toReversed() })
  until(s, () => s.stats.crashes || warnings(s).length)
  assert.equal(s.stats.crashes, 0)
  assert.ok(warnings(s)[0].time > 3.4)
})
test('a pass without contact is a close call once', () => {
  const s = alone(1)
  const a = holding(s, 'AA1', [0, 0]),
    b = holding(s, 'BB2', [0, 0])
  const [x, z] = center([0, 0])
  const fly = (p, dz, way) =>
    Object.assign(p, {
      state: 'Inbound',
      age: 0,
      leg: { from: [x - way * 8, 4.4, z + dz], to: [x + way * 8, 4.4, z + dz], time: 4, phase: 0 },
    })
  fly(a, 0, 1)
  fly(b, 1.3, -1)
  let found = 0
  for (let i = 0; i < 30; i++) {
    a.age += 0.1
    b.age += 0.1
    found += closeCalls(s).length
  }
  assert.ok(found <= 1)
})
