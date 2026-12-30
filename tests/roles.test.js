import test from 'node:test'
import assert from 'node:assert/strict'
import { airfield } from '../src/airport/airfield.js'
import { fresh } from '../src/game/game.js'
import { dealRoles, lineup, manual, passJobs, roles } from '../src/game/roles.js'
import { loads, network, truckAt, truckOrigins, wayTo } from '../src/game/trucks.js'
import { beginShift } from '../src/game/shifts.js'
import { groundAt, nodeAt, nodesOf, origins, shortest } from '../src/game/taxiing.js'
import { wayOut } from '../src/game/airspace.js'
import { facing, position } from '../src/game/flight.js'
import { alone, holding, live, no, ok, parked, run, standing, until } from './helper.js'

const five = { 1: 'arrivals', 2: 'departures', 3: 'ground', 4: 'ramp', 5: 'vehicles' }
test('every crew size has one job each, and together they cover the airport', () => {
  for (let n = 1; n <= 5; n++) {
    assert.equal(lineup[n].length, n)
    const duties = lineup[n].flatMap((id) => roles[id].does)
    assert.equal(new Set(duties).size, duties.length, 'no duty twice')
    for (const duty of ['arrive', 'depart', 'ground']) assert.ok(duties.includes(duty))
  }
})
test('jobs rotate: nobody repeats one, and in as many shifts as players everybody has had each', () => {
  for (let n = 2; n <= 5; n++)
    for (const seed of [1, 2, 3]) {
      const s = fresh(seed)
      s.crew = [1, 2, 3, 4, 5].slice(0, n)
      const had = Object.fromEntries(s.crew.map((id) => [id, []]))
      for (s.shift = 1; s.shift <= n; s.shift++) {
        dealRoles(s)
        assert.deepEqual(Object.values(s.roles).sort(), lineup[n].toSorted())
        for (const id of s.crew) {
          assert.notEqual(had[id].at(-1), s.roles[id])
          had[id].push(s.roles[id])
        }
      }
      if (n < 4) for (const id of s.crew) assert.equal(new Set(had[id]).size, n)
    }
})
test('a job is closed to others while somebody holds it, and open once they leave', () => {
  const s = live(1, [], { roles: { 1: 'air', 2: 'ground' }, planes: [] }),
    p = holding(s, 'FL1', [5, 0])
  no(s, p, 'fly', { path: [[5, 0]] }, /Air does that/, 2)
  s.crew = [2]
  ok(s, p, 'fly', { path: [[5, 0]] }, 2)
})
test('passing jobs on keeps the same jobs in the room', () => {
  const s = live(1, [], { roles: five })
  assert.ok(passJobs(s))
  assert.deepEqual(Object.values(s.roles).sort(), Object.values(five).sort())
  assert.notEqual(s.roles[1], 'arrivals')
})
test('without a ramp player gate jobs run by themselves, with one they wait for orders', () => {
  const auto = alone(1),
    a = parked(auto, 'FL1', 'B')
  until(auto, () => a.step === 3)
  no(auto, a, 'service', undefined, /by themselves/)
  const s = live(1, [], { roles: { 1: 'air', 2: 'ground', 3: 'ramp' }, planes: [] }),
    p = parked(s, 'FL1', 'B', { due: 200, clock: 200 })
  run(s, 15)
  assert.equal(p.step, 0)
  no(s, p, 'service', undefined, /Ramp does that/, 1)
  for (let step = 1; step <= 3; step++) {
    ok(s, p, 'service', undefined, 3)
    until(s, () => p.step === step)
  }
  no(s, p, 'taxi', { nodes: [0] }, /Invalid|Ramp pushes/, 2)
  ok(s, p, 'push', undefined, 3)
  until(s, () => p.state === 'Taxiing' && p.age >= p.travel)
  assert.equal(p.gate, undefined)
})
test('ground can only use the gate that ramp picked', () => {
  const s = live(1, [], { roles: { 1: 'air', 2: 'ground', 3: 'ramp' }, planes: [] }),
    p = standing(s, 'FL1', [0, -1.6])
  ok(s, p, 'gate', 'B', 3)
  assert.equal(p.goal, 'B')
  const q = standing(s, 'FL2', [5, -1.6])
  ok(s, q, 'gate', 'B', 3)
  assert.equal(p.goal, undefined, 'a gate is promised to one plane')
})
test('departures are steered out of the side they want', () => {
  const s = live(1, [], { roles: five, planes: [] })
  assert.ok(manual(s, 'depart'))
  const p = holding(s, 'FL1', [3, 0], { out: true, side: 'north' })
  const [x, , z] = position(p)
  const south = wayOut(s, [x, z], 'south', facing(p))
  no(s, p, 'fly', { path: south }, /leaves by the north/, 2)
  no(s, p, 'fly', { path: wayOut(s, [x, z], 'north', facing(p)) }, /Departures does that/, 1)
  ok(s, p, 'fly', { path: wayOut(s, [x, z], 'north', facing(p)) }, 2)
  until(s, () => !s.planes.includes(p))
  assert.equal(s.lives, 3)
})
test('trucks are driven by hand, use up loads and refill at the depot', () => {
  const s = live(1, ['parallel', 'south', 'north'], { roles: five, planes: [] }),
    net = network(airfield(s)),
    p = parked(s, 'FL1', 'B', { due: 300, clock: 300 }),
    t = s.trucks.find((q) => q.kind === 'bags')
  const drive = (to) => {
    const [from] = truckOrigins(net, t)
    ok(s, t, 'drive', { nodes: wayTo(from, to, true).map((n) => n.index) }, 5)
  }
  assert.ok(s.trucks.some((q) => q.kind === 'rescue'))
  ok(s, p, 'service', undefined, 4)
  run(s, 10)
  assert.equal(p.step, 0, 'no truck, no work')
  no(s, t, 'drive', { nodes: [0] }, /Vehicles does that/, 1)
  drive(net.node(net.bays.get('B')))
  until(s, () => p.step === 1)
  assert.equal(t.load, loads.bags - 1)
  run(s, 0.1)
  t.load = 0
  drive(net.node(net.depot))
  until(s, () => t.load === loads.bags)
})
test('a rescue truck clears a bump many times faster than waiting', () => {
  const clear = (near) => {
    const s = live(1, [], { roles: five, planes: [] }),
      p = standing(s, 'FL1', [0, -1.6], { stuck: 10 })
    const t = s.trucks.find((q) => q.kind === 'rescue')
    if (near) Object.assign(t, { at: [0.8, -2.4], on: 'road' })
    assert.ok(truckAt(t).at)
    const from = s.clock
    until(s, () => !p.stuck)
    return s.clock - from
  }
  assert.ok(clear(true) < 5)
  assert.ok(clear(false) > 25)
})
test('a departure on its way out can still be turned or told to circle', () => {
  const s = live(1, [], { roles: five, planes: [] }),
    p = holding(s, 'FL1', [3, 0], { out: true, side: 'north' })
  const [x, , z] = position(p)
  ok(s, p, 'fly', { path: wayOut(s, [x, z], 'north', facing(p)) }, 2)
  run(s, 1)
  assert.equal(p.leave, 'north')
  ok(s, p, 'hold', undefined, 2)
  assert.equal(p.leave, undefined)
  until(s, () => p.state === 'Holding')
  const early = standing(s, 'FL2', [0, -1.6], { out: true })
  no(s, early, 'fly', { path: [[3, 0]] }, /runway first/, 2)
})
test('a gate cannot be taken from a flight that is rolling to it', () => {
  const s = live(1, [], { roles: { 1: 'air', 2: 'ground', 3: 'ramp' }, planes: [] }),
    p = standing(s, 'FL1', [0, -1.6]),
    q = standing(s, 'FL2', [5, -1.6])
  ok(s, p, 'gate', 'B', 3)
  const plan = airfield(s),
    { at } = plan.stands.find((g) => g.id === 'B')
  nodesOf(plan.graph)
  const way = shortest(plan, origins(plan.graph, groundAt(p)), nodeAt(plan.graph, at), 1)
  ok(s, p, 'taxi', { nodes: way.map((n) => n.index) }, 2)
  no(s, q, 'gate', 'B', /FL1 is on its way/, 3)
  until(s, () => p.gate === 'B')
})
test('a truck can turn around twice on the same stretch', () => {
  const s = live(1, ['parallel', 'south', 'north', 'crosswind'], { roles: five, planes: [] }),
    net = network(airfield(s)),
    [t] = s.trucks
  // Every stretch of road, both ways.
  for (const a of net.nodes)
    for (const { node: b, length, kind } of a.out) {
      if (length < 0.6 || kind === 'tunnel') continue
      Object.assign(t, { at: a.at, on: kind, age: 0 })
      for (const key of ['track', 'times', 'kinds', 'behind']) delete t[key]
      ok(s, t, 'drive', { nodes: [a.index, b.index] }, 5)
      t.age = t.times.at(-1) / 2
      ok(s, t, 'drive', { nodes: [a.index] }, 5)
      t.age = t.times.at(-1) / 3
      ok(s, t, 'drive', { nodes: [b.index] }, 5)
      assert.deepEqual(new Set(truckOrigins(net, t)), new Set([a, b]))
    }
})
test('nobody waits long for the rescue truck when it is stuck itself', () => {
  const s = live(1, [], { roles: five, planes: [] }),
    p = standing(s, 'FL1', [0, -1.6], { stuck: 10 })
  s.trucks.find((q) => q.kind === 'rescue').stuck = 10
  run(s, 10.2)
  assert.ok(!p.stuck)
})
test('from three players on, one plane is at a gate from the start', () => {
  for (const crew of [
    [1, 2],
    [1, 2, 3],
    [1, 2, 3, 4, 5],
  ]) {
    const s = fresh(4)
    Object.assign(s, { crew, controllers: crew.length })
    beginShift(s)
    assert.equal(s.planes.filter((p) => p.state === 'At gate').length, crew.length > 2 ? 1 : 0)
    assert.equal(new Set(s.planes.map((p) => p.id)).size, s.planes.length)
  }
})
