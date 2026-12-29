import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fresh,
  command,
  tick,
  position,
  approach,
  closedApproach,
  startNextShift,
  approachName,
} from './game.js'
import { airfield, taxiRoute } from './airfield.js'
import { masterPlan } from './planning.js'
import { dispatchPlan } from './movement.js'
const run = (s, t) => {
  for (let i = 0; i < t * 10; i++) tick(s, 0.1)
}
const ok = (s, p, action, to) => assert.equal(command(s, p.id, action, 1, to), undefined)

test('opposite ends reverse approach, roll, taxi entry, departure and direction names', () => {
  const ids = ['parallel', 'stretch', 'crosswind', 'westbound', 'express', 'long', 'casino', 'estates']
  const plan = airfield({ seed: 5, projects: ids })
  assert.deepEqual(
    plan.runways.map((r) => r.label),
    ['27R', '27L', '02'],
  )
  assert.deepEqual(
    plan.runways.map((r) => approachName(r, -1)),
    ['South', 'South', 'West'],
  )
  for (const r of plan.runways) {
    const s = fresh(5, ids),
      p = s.planes[1]
    ok(s, p, 'runway', r.id)
    assert.ok(!closedApproach(s, p, 1))
    ok(s, p, 'clear', 'C')
    assert.ok(Math.hypot(approach(p, 1)[0] - r.a[0], approach(p, 1)[2] - r.a[1]) < 0.0001)
    run(s, 26)
    assert.equal(p.state, 'At gate')
    assert.deepEqual(dispatchPlan(s, p, false, p.gate).portal, r.a)
    for (let i = 0; i < 3; i++) {
      ok(s, p, 'service')
      run(s, 2)
    }
    ok(s, p, 'clear')
    const [x, , z] = position({ ...p, age: p.duration })
    assert.ok((x - r.b[0]) * r.axis[0] + (z - r.b[1]) * r.axis[1] > 8)
  }
})
test('a wind change at a vote preserves active traffic and switches the remaining flights', () => {
  const s = fresh(9)
  const [a, b] = s.planes
  ok(s, a, 'clear', 'B')
  run(s, 3)
  const before = position(a)
  s.phase = 'vote'
  s.offers = ['westbound']
  startNextShift(s, ['westbound'])
  assert.deepEqual(position(a), before)
  assert.equal(a.field.axis[0], 1)
  assert.equal(b.field.axis[0], -1)
  assert.match(command(s, b.id, 'clear', 1), /occupied/)
  run(s, 19)
  assert.equal(a.state, 'At gate')
  assert.equal(a.field.axis[0], -1)
})
test('a closed Alpha forces a detour across live pavement while preserving access', () => {
  const s = fresh(6, ['bypass', 'repave'])
  const plan = airfield(s)
  for (const g of plan.stands) {
    const path = taxiRoute(plan, g, plan.runways[0], g.size, 'arrival')
    assert.ok(path.edges.every((e) => !e.closed))
    assert.equal(
      path.edges.some((e) => e.lane === 'bravo'),
      g.id !== 'C',
    )
  }
  const p = s.planes[0]
  ok(s, p, 'clear', 'B')
  assert.ok(p.track.some((q) => q[1] > 2.8))
  run(s, 22)
  assert.equal(s.score, 125)
  assert.equal(p.state, 'At gate')
})
test('homes west of an extended 27 receive departure, not arrival, noise', () => {
  const s = fresh(11, ['estates', 'long', 'westbound'])
  const city = masterPlan(s)
  assert.ok(!city.arrivalNoise.includes('09'))
  assert.ok(city.departureNoise.includes('09'))
  const p = s.planes[0]
  ok(s, p, 'clear', 'A')
  run(s, 26)
  assert.equal(s.stats.fines, 0)
  for (let i = 0; i < 3; i++) {
    ok(s, p, 'service')
    run(s, 3.1)
  }
  ok(s, p, 'clear')
  run(s, 12)
  assert.equal(s.stats.fines, 40)
})
