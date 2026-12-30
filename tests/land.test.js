import test from 'node:test'
import assert from 'node:assert/strict'
import { requirements } from '../src/city/land.js'
import { makeFootprint, streetCrossings } from '../src/city/footprint.js'
import { rect, dist } from '../src/geometry/geometry.js'
import { compileAirfield } from '../src/airport/airfield.js'
import { designAirfield } from '../src/airport/layout.js'
import { masterPlan } from '../src/airport/planning.js'
import { union, difference, area } from '../src/geometry/shapes.js'
import { blueprint } from '../src/airport/blueprints.js'
const lease = (x, z, w, d) => [rect(x, z, w, d)]
test('acquisitions preserve holes, shared borders and exact road portals', () => {
  const footprint = makeFootprint(
    union(lease(0, 3, 8, 2), lease(0, -3, 8, 2), lease(3, 0, 2, 6), lease(-3, 0, 2, 6)),
  )
  assert.equal(footprint.area, 48)
  assert.equal(footprint.covers(rect(0, 0, 7, 7)), false)
  assert.equal(footprint.covers(rect(0, 3, 7, 1.5)), true)
  assert.equal(footprint.clip([-3, 0], [3, 0]).length, 2)
  assert.ok(footprint.intersects(rect(3, 0, 0.5, 0.5)))
  assert.ok(!footprint.intersects(rect(0, 0, 2, 2)))
  const city = {
    streets: [
      {
        kind: 'local',
        path: [
          [-10, 0.5],
          [10, 0.5],
        ],
      },
    ],
  }
  const cuts = streetCrossings(city, footprint)
  assert.deepEqual(
    cuts.map((t) => [t.start, t.end]),
    [
      [
        [-4, 0.5],
        [-2, 0.5],
      ],
      [
        [2, 0.5],
        [4, 0.5],
      ],
    ],
  )
  assert.ok(cuts.every((t) => t.portals.length === 2))
  city.streets[0].kind = 'bridge'
  assert.throws(() => streetCrossings(city, footprint), /river crossing/)
})
test('unsafe pavement, blocked stands, missing links and late entries fail compilation', () => {
  const bad = (ids, mutate, pattern) => {
    const raw = designAirfield(16, ids)
    mutate(raw)
    assert.throws(() => compileAirfield(raw), pattern)
  }
  bad(
    [],
    (raw) => {
      raw.lanes.push({
        id: 'jump',
        points: [
          [5, -1.6],
          [18, 0],
        ],
      })
    },
    /taxiway outside airport/,
  )
  bad([], (raw) => (raw.stands[0].at = [0, 0.65]), /stand on runway/)
  bad([], (raw) => (raw.stands[1].at = raw.terminals[0].at), /stand on T1/)
  bad(['north'], (raw) => (raw.links[0].points[1] = [0, 0]), /link misses terminal/)
  bad([], (raw) => (raw.runways[0].entries = [[6, 0.65]]), /no usable threshold/)
  bad([], (raw) => (raw.runways[0].exits = [[-6, 0.65]]), /exit too early/)
})
test('roads go around an expansion, or under it with entrances exactly at the fence', () => {
  let realigned = 0,
    portals = 0
  for (const seed of [1, 12, 30, 77]) {
    const master = masterPlan({
      seed,
      projects: [
        'remote',
        'long',
        'cargo',
        'north',
        'link',
        'maintenance',
        'south',
        'pier',
        'district',
        'ring',
      ],
    })
    realigned += master.detours.length
    for (const { points } of master.detours)
      assert.ok(
        points.every((p) => !master.footprint.owns(p, 0.2)),
        'detour crosses the fence on ' + seed,
      )
    for (const [p] of master.tunnels.flatMap((t) => t.portals)) {
      portals++
      assert.ok(master.footprint.owns(p, 0.001))
      assert.ok(!master.footprint.owns(p, -0.001))
    }
  }
  assert.ok(realigned > 6)
  assert.ok(portals > 0)
})
test('an untouched starting field closes no road and moves nobody', () => {
  for (let seed = 0; seed < 30; seed++) {
    const master = masterPlan({ seed })
    assert.equal(master.detours.length + master.tunnels.length + master.acquired.length, 0, 'seed ' + seed)
  }
})
test('the fence runs in long sides and still covers everything the airport needs', () => {
  for (const seed of [2, 5, 12, 21, 33])
    for (const mode of ['starter', 'hub', 'river', 'metropolis']) {
      const { plan, footprint } = masterPlan({ seed, projects: blueprint(seed, mode) })
      const jogs = footprint.border.filter(([a, b]) => dist(a, b) < 1).length
      assert.ok(jogs <= 3, `${jogs} jogs on ${mode} ${seed}`)
      assert.ok(area(difference(requirements(plan), footprint.region)) < 0.001, `${mode} ${seed}`)
    }
})
