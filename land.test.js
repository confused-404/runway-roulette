import test from 'node:test'
import assert from 'node:assert/strict'
import { makeFootprint, streetCrossings } from './land.js'
import { rect } from './geometry.js'
import { designAirfield, compileAirfield } from './airfield.js'
import { masterPlan } from './planning.js'
const lease = (x, z, w, d) => ({ polygon: rect(x, z, w, d) })
test('acquisitions preserve holes, shared borders and exact road portals', () => {
  const footprint = makeFootprint([
    lease(0, 3, 8, 2),
    lease(0, -3, 8, 2),
    lease(3, 0, 2, 6),
    lease(-3, 0, 2, 6),
  ])
  assert.equal(footprint.area, 48)
  assert.equal(footprint.covers(rect(0, 0, 7, 7)), false)
  assert.equal(footprint.covers(rect(0, 3, 7, 1.5)), true)
  assert.equal(footprint.coversEdge([-3, 0], [3, 0]), false)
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
      raw.land.push({ id: 'island', polygon: rect(18, 0, 3, 3) })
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
test('street entrances end at the same fence segments used to draw airport land', () => {
  const master = masterPlan({
    seed: 30,
    projects: ['remote', 'long', 'cargo', 'north', 'link', 'maintenance', 'south', 'pier'],
  })
  const portals = master.tunnels.flatMap((t) => t.portals)
  assert.ok(portals.length > 5)
  for (const [[x, z]] of portals) {
    assert.ok(master.footprint.owns([x, z], 0.00001))
    assert.ok(!master.footprint.owns([x, z], -0.00001))
  }
})
