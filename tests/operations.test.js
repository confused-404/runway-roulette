import test from 'node:test'
import assert from 'node:assert/strict'
import { startNextShift } from '../src/game/game.js'
import { approach, position } from '../src/game/flight.js'
import { airfield, taxiRoute } from '../src/airport/airfield.js'
import { masterPlan } from '../src/airport/planning.js'
import { finalTile } from '../src/game/airspace.js'
import { serviceCapacity, serviceSeconds } from '../src/game/movement.js'
import { alone, holding, lineTo, no, ok, parked, run, standing, until } from './helper.js'

const build = (s, id) => {
  s.phase = 'vote'
  s.offers = [id]
  startNextShift(s, [id])
  s.phase = 'live'
}
test('opposite ends reverse approach, takeoff and direction names', () => {
  const s = alone(5, [
    'parallel',
    'stretch',
    'crosswind',
    'westbound',
    'express',
    'long',
    'casino',
    'estates',
  ])
  const { runways } = airfield(s)
  assert.deepEqual(
    runways.map((r) => r.label),
    ['27R', '27L', '02'],
  )
  for (const r of runways) {
    const p = holding(s, 'FL1', [5, 0])
    ok(s, p, 'fly', lineTo(s, p, r.id))
    assert.deepEqual(approach(p, 1), [r.a[0], 0.38, r.a[1]])
    s.planes = []
    const q = standing(s, 'FL2', [r.a[0], r.a[1] - 1], { out: true, entry: { runway: r.id, at: r.a } })
    ok(s, q, 'launch')
    const [x, , z] = position({ ...q, age: q.travel + 4 })
    assert.ok((x - r.b[0]) * r.axis[0] + (z - r.b[1]) * r.axis[1] > 0)
    s.planes = []
  }
})
test('a wind change calls off landings from the old side', () => {
  const s = alone(9),
    p = holding(s, 'FL1', [5, 0], { fuel: 200 })
  ok(s, p, 'fly', lineTo(s, p))
  run(s, 1)
  const before = position(p)
  build(s, 'westbound')
  assert.equal(p.state, 'Going around')
  assert.deepEqual(position(p), before)
  until(s, () => p.state === 'Holding')
  ok(s, p, 'fly', lineTo(s, p))
  assert.equal(p.field.axis[0], -1)
})
test('a closed Alpha leaves a detour across live pavement', () => {
  const plan = airfield(alone(6, ['bypass', 'repave']))
  for (const g of plan.stands) {
    const path = taxiRoute(plan, g, plan.runways[0], g.size, 'arrival')
    assert.ok(path.edges.every((e) => !e.closed))
    assert.equal(
      path.edges.some((e) => e.lane === 'bravo'),
      g.id !== 'C',
    )
  }
})
test('homes west of an extended 27 receive departure, not arrival, noise', () => {
  const s = alone(11, ['estates', 'long', 'westbound']),
    city = masterPlan(s)
  assert.ok(!city.arrivalNoise.includes('09'))
  assert.ok(city.departureNoise.includes('09'))
  const { a } = airfield(s).runways[0]
  const p = standing(s, 'SK1', [a[0], a[1] - 1], { kind: 0, out: true, entry: { runway: '09', at: a } })
  ok(s, p, 'launch')
  until(s, () => !s.planes.includes(p))
  assert.equal(s.stats.reports, 1)
  assert.equal(s.stats.fines, 0)
})
test('a go-around starts where the plane is, ends in a loop and spends fuel', () => {
  for (const ratio of [0.03, 0.41, 0.74]) {
    const s = alone(15, ['parallel']),
      p = holding(s, 'FL1', [5, 0], { fuel: 200 })
    ok(s, p, 'fly', lineTo(s, p))
    run(s, p.flight * ratio)
    const { fuel } = p,
      before = position(p)
    ok(s, p, 'hold')
    assert.deepEqual(position(p), before)
    assert.equal(s.stats.waveOffs, 1)
    until(s, () => p.state === 'Holding')
    assert.ok(p.fuel <= fuel - 3)
    ok(s, p, 'fly', lineTo(s, p))
    assert.ok(approach(p, 0).every((v, i) => Math.abs(v - p.start[i]) < 1e-6))
  }
  const s = alone(1),
    p = holding(s, 'FL1', [5, 0], { fuel: 200 })
  ok(s, p, 'fly', lineTo(s, p))
  run(s, p.flight + 1)
  no(s, p, 'hold', undefined, /Not in the air/)
})
test('a new tower calls off a landing that it blocks', () => {
  const s = alone(1),
    p = holding(s, 'FL1', [5, 0], { fuel: 200 })
  const path = [
    [5, 0],
    [4, 0],
    [3, 1],
    [2, 2],
    [1, 2],
    [0, 2],
    [-1, 2],
    [-2, 2],
    [-3, 2],
    [-4, 2],
    [-5, 2],
  ]
  const goal = finalTile(airfield(s).runways[0])
  while (path.at(-1)[1] > goal[1]) path.push([path.at(-1)[0], path.at(-1)[1] - 1])
  Object.assign(p, { state: 'Flying' })
  p.state = 'Holding'
  ok(s, p, 'fly', { path: path.slice(0, 11) })
  build(s, 'casino')
  assert.equal(p.state, 'Inbound', 'sent to a loop nearby')
  until(s, () => p.state === 'Holding')
})
test('gate crews and times follow projects and cards', () => {
  const s = alone(1)
  assert.equal(serviceCapacity(s, 'fuel'), 1)
  assert.equal(serviceCapacity(alone(1, ['bypass', 'maintenance']), 'fuel'), 2)
  const p = parked(s, 'FL1', 'B')
  assert.equal(serviceSeconds(s, p), 3)
  s.perks = { coffee: 2 }
  assert.ok(Math.abs(serviceSeconds(s, p) - 3 / 1.3) < 1e-9)
})
