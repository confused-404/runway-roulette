import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, command, tick, closedApproach, startNextShift } from '../src/game/game.js'
import { position, approach, approachName } from '../src/game/flight.js'
import { airfield, taxiRoute } from '../src/airport/airfield.js'
import { masterPlan } from '../src/airport/planning.js'
import { dispatchPlan } from '../src/game/movement.js'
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

test('a go-around follows the flight into holding, frees the gate and spends fuel', () => {
  for (const ratio of [0.03, 0.41, 0.74]) {
    const s = fresh(15, ['parallel']),
      [a, b] = s.planes
    ok(s, a, 'clear', 'A')
    tick(s, a.duration * ratio)
    const fuel = a.fuel,
      before = position(a)
    ok(s, a, 'wave')
    assert.deepEqual(position(a), before)
    assert.equal(a.gate, undefined)
    assert.equal(s.stats.waveOffs, 1)
    const join = position({ ...a, age: a.duration })
    ok(s, b, 'clear', 'A')
    tick(s, a.duration + 0.001)
    assert.equal(a.state, 'Holding')
    assert.ok(position(a).every((v, i) => Math.abs(v - join[i]) < 0.001))
    assert.ok(a.fuel < fuel - 6)
    run(s, 22)
    ok(s, a, 'clear', 'B')
    assert.deepEqual(approach(a, 0), a.start)
    run(s, 23)
    assert.equal(a.state, 'At gate')
  }
  const s = fresh(),
    p = s.planes[0]
  ok(s, p, 'clear')
  tick(s, p.duration * 0.76)
  assert.match(command(s, p.id, 'wave', 1), /runway/)
  assert.equal(p.gate, 'A')
})
test('a high-rise blocks a drawn path even if the final waypoint is on the legal side', () => {
  const s = fresh(1, ['casino']),
    p = s.planes[0]
  assert.match(
    command(s, p.id, 'draw', 1, [
      [-23, 10],
      [-19, 10],
      [-15, 10],
      [-25, -6],
    ]),
    /tower/,
  )
  assert.ok(!p.path)
  ok(s, p, 'draw', [
    [-27, -2],
    [-23, -7],
  ])
  ok(s, p, 'clear')
})
test('a new tower calls off a committed conflicting approach and offers the other side', () => {
  const s = fresh(1)
  const p = s.planes[1]
  ok(s, p, 'route', 1)
  ok(s, p, 'clear', 'C')
  run(s, 0.5)
  const before = position(p)
  s.phase = 'vote'
  s.offers = ['casino']
  startNextShift(s, ['casino'])
  assert.equal(p.state, 'Going around')
  assert.deepEqual(position(p), before)
  assert.equal(p.gate, undefined)
  run(s, 14)
  assert.equal(p.state, 'Holding')
  assert.equal(p.route, -1)
})
