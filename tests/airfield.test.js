import test from 'node:test'
import assert from 'node:assert/strict'
import { compileTaxiways, route } from '../src/airport/taxi.js'
import { airfield, compileAirfield, taxiRoute } from '../src/airport/airfield.js'
import { designAirfield } from '../src/airport/layout.js'
import { projectIds, available } from '../src/airport/projects.js'

test('lane topology splits T and X crossings, respects class, one-way, level and closures', () => {
  const graph = compileTaxiways([
    {
      id: 'spine',
      points: [
        [0, 0],
        [10, 0],
      ],
    },
    {
      id: 'bridge',
      points: [
        [2, 1],
        [2, -1],
      ],
      level: 1,
    },
    {
      id: 'side',
      points: [
        [3, -3],
        [3, 4],
      ],
      oneWay: true,
    },
    {
      id: 'shortcut',
      points: [
        [5, 4],
        [5, 0],
      ],
      size: 1,
    },
    {
      id: 'loop',
      points: [
        [3, 4],
        [5, 4],
        [10, 4],
        [10, 0],
      ],
    },
  ])
  assert.equal(route(graph, [2, 0], [0, 0]), null)
  assert.equal(route(graph, [0, 0], [3, -3]), null)
  assert.equal(route(graph, [3, -3], [3, 4]).distance, 7)
  assert.equal(route(graph, [5, 4], [5, 0]).distance, 4)
  assert.equal(route(graph, [5, 4], [5, 0], { size: 2 }).distance, 14)
  assert.equal(route(graph, [5, 4], [5, 0], { closed: ['shortcut', 'loop'] }), null)
  assert.equal(route(graph, [0, 0], [10, 0], { via: [[5, 4]] }).distance, 18)
})
test('each project and each compatible pair compiles on all base junction and exit variants', () => {
  for (let seed = 0; seed < 12; seed++) {
    const queue = [[]]
    for (const ids of queue) {
      const s = { seed, projects: ids }
      const plan = airfield(s)
      assert.ok(plan.graph.edges.length)
      if (ids.length < 2) for (const id of projectIds) if (available(ids, id)) queue.push([...ids, id])
    }
  }
})
test('intersecting and parallel runway pairs distinguish direct from transitive conflicts', () => {
  const plan = airfield({ seed: 4, projects: ['parallel', 'crosswind'] })
  const [main, aux, cross] = plan.runways
  assert.deepEqual(main.conflicts, [cross.id])
  // The short strip stops before the southern runway.
  assert.deepEqual(aux.conflicts, [])
  assert.deepEqual(cross.conflicts, [main.id])
  assert.equal(taxiRoute(plan, plan.stands[0], aux, 3, 'departure'), null)
})
test('invalid construction fails before replacing the active plan', () => {
  const plan = designAirfield(3)
  plan.lanes = plan.lanes.filter((l) => l.id !== 'stand-A')
  assert.throws(() => compileAirfield(plan), /round trip/)
  assert.throws(() => designAirfield(1, ['crosswind', 'east']), /Unavailable/)
  assert.throws(() => designAirfield(1, ['pier']), /Unavailable/)
})
test('complete, mixed expansion chains retain access to all large stands and service stops', () => {
  for (let seed = 0; seed < 48; seed++) {
    let ids = []
    for (;;) {
      const pool = projectIds.filter((id) => available(ids, id))
      if (!pool.length) break
      ids.push(pool[(seed * 7 + ids.length * 19) % pool.length])
      const plan = airfield({ seed, projects: ids })
      const ice = plan.facilities.find((f) => f.kind === 'deice')
      for (const stand of plan.stands) {
        const trip = taxiRoute(plan, stand, plan.runways[0], stand.size, 'departure', {
          via: ice ? [ice.at] : [],
        })
        assert.ok(trip, stand.id + ' cannot depart after ' + ids.join(','))
      }
    }
  }
})
