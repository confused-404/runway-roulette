import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, command, position, approach, startNextShift } from '../src/game/game.js'
import { airfield, aircraftSize, standBy } from '../src/airport/airfield.js'
import { masterPlan, proposal } from '../src/airport/planning.js'
import { freeStands, dispatchPlan, treating } from '../src/game/movement.js'
import { dist } from '../src/geometry/geometry.js'
import { projectIds, available } from '../src/airport/projects.js'

const run = (s, t) => {
  for (let i = 0; i < Math.round(t * 10); i++) tick(s, 0.1)
}
function ok(s, p, action, to) {
  assert.equal(command(s, p.id, action, 1, to), undefined, action + ' ' + p.id + ' ' + to)
}
function service(s, p) {
  for (let i = 0; i < 3; i++) {
    ok(s, p, 'service')
    run(s, p.duration + 0.2)
  }
}
test('parallel arrivals can overlap with disjoint taxi routes and wake stays local', () => {
  const s = fresh(1, ['parallel', 'south'])
  const [a, b] = s.planes
  a.kind = 4
  ok(s, a, 'clear', 'A')
  ok(s, b, 'runway', '09R')
  ok(s, b, 'clear', 'S2')
  assert.equal(a.state, 'Landing')
  assert.equal(b.state, 'Landing')
  run(s, 15)
  assert.ok(s.wakes['09'] > 0)
  assert.ok(!s.wakes['09R'])
  run(s, 5)
  assert.equal(b.state, 'At gate')
  assert.deepEqual(position(b), [-0.72, 0.38, 7.97])
})
test('small gates, short strips and cargo apron enforce eligibility before reservation', () => {
  const s = fresh(3, ['cargo', 'south', 'crosswind'])
  const [a, b, c] = s.planes
  assert.match(command(s, a.id, 'clear', 1, 'S2'), /too small/)
  assert.match(command(s, a.id, 'runway', 1, '20'), /too short/)
  assert.match(command(s, c.id, 'clear', 1, 'D'), /Cargo/)
  assert.equal(a.state, 'Inbound')
  assert.equal(a.gate, undefined)
  a.kind = 4
  assert.deepEqual(
    freeStands(s, a).map((g) => g.id),
    ['D'],
  )
  ok(s, b, 'runway', '20')
  assert.deepEqual(approach(b, 1), [8.14, 0.38, -4.95])
  ok(s, b, 'clear', 'B')
  assert.match(command(s, a.id, 'clear', 1, 'D'), /Intersecting/)
  assert.equal(a.gate, undefined)
  run(s, 22)
  ok(s, a, 'clear', 'D')
})
test('a launch across live pavement waits, then reaches the other side', () => {
  const s = fresh(3, ['parallel', 'south'])
  const [a, b] = s.planes
  ok(s, b, 'runway', '09R')
  ok(s, b, 'clear', 'B')
  run(s, 20)
  service(s, b)
  ok(s, a, 'clear', 'A')
  assert.match(command(s, b.id, 'clear', 1), /crossing/)
  assert.equal(b.state, 'At gate')
  run(s, 15)
  ok(s, b, 'clear')
  assert.equal(b.runway, '09R')
})
test('a winter launch dwells at the pad and earns a bonus', () => {
  const s = fresh(11, ['deice', 'remote'])
  const p = s.planes[0]
  ok(s, p, 'clear', 'W1')
  run(s, 25)
  service(s, p)
  ok(s, p, 'clear')
  const before = s.score
  let samples = 0
  while (s.planes.includes(p) && s.phase === 'live') {
    if (treating(p) > 0) {
      samples++
      assert.deepEqual(
        position(p).map((n) => +n.toFixed(3)),
        [-12, 0.38, -3.7],
      )
    }
    tick(s, 0.1)
  }
  assert.ok(samples >= 29)
  assert.equal(s.score - before, 125)
})
test('mid-clearance projects never teleport an aircraft, including changed thresholds', () => {
  for (const project of ['long', 'parallel', 'crosswind', 'deice', 'north']) {
    const s = fresh(4)
    const p = s.planes[0]
    ok(s, p, 'clear', 'B')
    run(s, 3)
    const start = position(p)
    s.phase = 'vote'
    s.offers = [project]
    startNextShift(s, [project])
    assert.deepEqual(start, position(p))
    run(s, 18)
    assert.equal(p.state, 'At gate')
    assert.deepEqual(p.field.a, airfield(s).runways[0].a)
  }
})
test('the airport and city share property, capped heights and specific noise exposure', () => {
  for (const seed of [0, 1, 12, 26]) {
    const s = fresh(seed)
    const before = masterPlan(s)
    const { after, change } = proposal(s, 'north')
    assert.ok(change.parcels.length > 0)
    assert.ok(change.tunnels + change.detours >= 1)
    assert.ok(!before.footprint.owns([-3, -8]))
    assert.ok(after.footprint.owns([-3, -8]))
    assert.ok(after.cap([-11, 0.65]) < 1.2)
    assert.equal(before.footprint.area, masterPlan(s).footprint.area)
    const suburb = fresh(seed, ['estates'])
    assert.ok(masterPlan(suburb).noiseRunways.includes('09'))
    ok(suburb, suburb.planes[0], 'clear')
    run(suburb, 16)
    assert.equal(suburb.stats.fines, 40)
    assert.equal(suburb.score, 60)
  }
})
