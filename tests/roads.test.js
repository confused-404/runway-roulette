import test from 'node:test'
import assert from 'node:assert/strict'
import { align, lineDistance } from '../src/geometry/curves.js'
import { circuits, roundabout, roadworks } from '../src/city/roads.js'
import { dist } from '../src/geometry/geometry.js'
import { planCity } from '../src/city/zoning.js'
import { masterPlan } from '../src/airport/planning.js'
import { blueprint } from '../src/airport/blueprints.js'
import { pieces, area } from '../src/geometry/shapes.js'

const plans = [3, 8, 12, 21, 30, 44].flatMap((seed) =>
  ['starter', 'hub', 'metropolis'].map((mode) => [
    seed + ' ' + mode,
    masterPlan({ seed, projects: blueprint(seed, mode) }),
  ]),
)
test('a road is straight between bends and holds one radius through each', () => {
  const path = align(
    [
      [0, 0],
      [20, 0],
      [20, 20],
    ],
    4,
    0.25,
  )
  for (const p of path) {
    const [x, z] = p
    if (x < 15.9) assert.ok(Math.abs(z) < 1e-9)
    else if (z > 4.1) assert.ok(Math.abs(x - 20) < 1e-9)
    else if (x > 16.1 && z < 3.9) assert.ok(Math.abs(dist(p, [16, 4]) - 4) < 0.02, 'radius at ' + p)
  }
  // Too little room eases the curve rather than overshooting the straights.
  assert.ok(
    align(
      [
        [0, 0],
        [3, 0],
        [3, 3],
        [6, 3],
      ],
      9,
    ).every(([x, z]) => x > -0.01 && x < 6.01 && z > -0.01 && z < 3.01),
  )
})
test('main roads are mostly straight', () => {
  for (let seed = 0; seed < 12; seed++) {
    let bent = 0,
      total = 0
    for (const { path } of planCity(seed).streets.filter((a) => a.kind === 'avenue'))
      for (let i = 2; i < path.length; i++) {
        const [a, b, c] = [path[i - 2], path[i - 1], path[i]]
        const turn =
          Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / (dist(a, b) * dist(b, c))
        total++
        if (turn > 0.01) bent++
      }
    assert.ok(bent / total < 0.3, `seed ${seed}: ${Math.round((100 * bent) / total)}% curved`)
  }
})
test('cities mix junction types and every branch still meets its main road', () => {
  const kinds = new Set()
  for (const [name, master] of plans) {
    for (const node of master.nodes) {
      kinds.add(node.kind)
      assert.ok(node.arms.length >= 2, name + ' at ' + node.at)
      if (node.kind === 'roundabout') assert.ok(!master.footprint.owns(node.at, roundabout.outer), name)
    }
    const main = master.streets.filter((a) => a.kind === 'avenue')
    for (const road of main)
      for (const end of [road.path[0], road.path.at(-1)]) {
        if (Math.abs(end[0]) > 50 || Math.abs(end[1]) > 30) continue
        // Beside a tunnel there is nothing left at the surface to join.
        if (master.tunnels.some((t) => t.kind === 'avenue') && master.footprint.owns(end, 1.1)) continue
        assert.ok(
          main.some((a) => a !== road && lineDistance(end, a.path) < 0.35),
          `${name}: ${road.id} is cut off at ${end}`,
        )
      }
  }
  assert.deepEqual([...kinds].sort(), ['delta', 'roundabout', 'signal', 'tee'])
})
test('traffic keeps to the pavement and never drives over a roundabout', () => {
  for (const [name, master] of plans) {
    const paving = roadworks(master.nodes, master.streets)
    assert.ok(
      pieces(paving.surface).length === 1 || master.tunnels.length,
      name + ' road network is in pieces',
    )
    assert.ok(area(paving.surface) > 100)
    for (const { id, path } of circuits(master.streets, master.nodes)) {
      for (let i = 1; i < path.length; i++) {
        assert.ok(dist(path[i - 1], path[i]) < 2.4, `${name}: ${id} jumps at ${path[i]}`)
        for (const node of master.nodes)
          if (node.kind === 'roundabout')
            assert.ok(
              dist(path[i], node.at) > roundabout.island,
              `${name}: ${id} crosses the island at ${node.at}`,
            )
      }
    }
  }
})
