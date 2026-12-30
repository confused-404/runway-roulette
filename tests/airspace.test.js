import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, tick, types } from '../src/game/game.js'
import {
  center,
  directions,
  tileAt,
  step,
  heading,
  turn,
  tiles,
  complete,
  finalTile,
  walled,
  drawable,
  extend,
  holdReason,
  sideOf,
  wayOut,
} from '../src/game/airspace.js'
import { airfield } from '../src/airport/airfield.js'
import { blueprint } from '../src/airport/blueprints.js'
import { position, curve, approach, facing } from '../src/game/flight.js'
import { fuelShare } from '../src/game/pressure.js'
import { alone, holding, live, ok, run } from './helper.js'
import { dist } from '../src/geometry/geometry.js'

function rng(seed) {
  let value = seed >>> 0 || 1
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

test('tileAt returns the tile for every center and the nearest center for random points', () => {
  for (const tile of tiles) assert.deepEqual(tileAt(center(tile)), tile)
  const rand = rng(12345)
  for (let i = 0; i < 500; i++) {
    const point = [-35 + rand() * 70, -18 + rand() * 36]
    const tile = tileAt(point)
    assert.ok(
      tiles.some((t) => t[0] === tile[0] && t[1] === tile[1]),
      `unknown tile ${tile}`,
    )
    const best = dist(center(tile), point)
    for (const other of tiles) assert.ok(best <= dist(center(other), point) + 1e-9)
  }
})

test('six neighbors are at equal distance', () => {
  for (const tile of [
    [0, 0],
    [5, 2],
    [-3, -1],
    [6, 0],
  ]) {
    const neighbors = directions.map((_, d) => step(tile, d))
    assert.equal(new Set(neighbors.map(([q, r]) => q + ',' + r)).size, 6)
    const distances = neighbors.map((neighbor) => dist(center(tile), center(neighbor)))
    assert.ok(Math.max(...distances) - Math.min(...distances) < 1e-9, `unequal neighbors for ${tile}`)
    assert.ok(Math.abs(distances[0] - 5.4) < 1e-9)
  }
})

test('every runway has a final tile and complete finds a legal route from every legal hold', () => {
  for (const seed of [1, 5, 12, 21])
    for (const name of ['starter', 'hub', 'metropolis', 'river', 'winter']) {
      const s = fresh(seed, blueprint(seed, name))
      const legal = tiles.filter((tile) => !holdReason(s, tile))
      assert.ok(legal.length > 0)
      for (const runway of airfield(s).runways) {
        assert.ok(finalTile(runway))
        for (const tile of legal) {
          const route = complete(s, runway, center(tile))
          assert.ok(route, `${seed} ${name} ${runway.id} no route from ${tile}`)
          assert.deepEqual(route[0], tile)
          assert.deepEqual(route.at(-1), finalTile(runway))
          assert.ok(
            route.every((t) => !walled(s, t)),
            `route through a wall ${route}`,
          )
          for (let i = 1; i < route.length; i++) assert.ok(heading(route[i - 1], route[i]) >= 0)
          for (let i = 2; i < route.length; i++)
            assert.ok(turn(heading(route[i - 2], route[i - 1]), heading(route[i - 1], route[i])) <= 1)
          const [dx, dz] = [
            center(route.at(-1))[0] - center(route.at(-2))[0],
            center(route.at(-1))[1] - center(route.at(-2))[1],
          ]
          assert.ok(dx * runway.axis[0] + dz * runway.axis[1] > 0, `final heading against ${runway.id}`)
        }
      }
    }
})

const from = { id: 'FL1', state: 'Holding', orbit: [5, 0], phase: 0, age: 0 }
test('the curve of such a landing is smooth and ends at the threshold', () => {
  for (const seed of [1, 5, 12, 21])
    for (const name of ['starter', 'hub', 'metropolis', 'river', 'winter']) {
      const s = fresh(seed, blueprint(seed, name))
      const legal = tiles.filter((tile) => !holdReason(s, tile))
      for (const runway of airfield(s).runways) {
        const p = {
          kind: 1,
          field: { id: runway.id, a: runway.a, b: runway.b, axis: runway.axis, width: runway.width },
          start: position(from),
          heading: facing(from),
          tiles: complete(s, runway, center(legal[0])),
          age: 0,
          state: 'Landing',
          flight: 10,
        }
        assert.ok(p.tiles)
        const segments = curve(p).curves
        for (let i = 1; i < segments.length; i++)
          assert.ok(segments[i - 1].getTangent(1).dot(segments[i].getTangent(0)) > 0.99)
        assert.deepEqual(approach(p, 1), [runway.a[0], 0.38, runway.a[1]])
      }
    }
})

test('extend shortens when dragged back and never returns an illegal line', () => {
  const s = fresh(1)
  const path = [
    [6, 0],
    [5, 0],
    [4, 0],
    [3, 0],
  ]
  assert.ok(drawable(s, path))
  assert.deepEqual(extend(s, path, [5, 0]), [
    [6, 0],
    [5, 0],
  ])
  assert.deepEqual(extend(s, path, [3, 0]), path)
  assert.deepEqual(extend(s, path, [2, 0]), [...path, [2, 0]])
  assert.deepEqual(extend(s, path, [-3, 0]), path)
  assert.deepEqual(extend(s, path, [99, 99]), path)
  const casino = fresh(1, ['casino'])
  assert.deepEqual(extend(casino, path, [-5, 2]), path)
  for (const tile of [
    [5, 0],
    [2, 0],
    [-3, 0],
    [99, 99],
    [-5, 2],
  ])
    assert.ok(drawable(s, extend(s, path, tile)), `illegal extension to ${tile}`)
})

test('a storm burns fuel three times as fast and refuses nothing', () => {
  const s = alone(1),
    wet = holding(s, 'FL1', [0, 0]),
    dry = holding(s, 'FL2', [5, 0])
  s.storm = { tile: [0, 0], d: 0, age: 0 }
  ok(s, wet, 'fly', { path: [[0, 0]] })
  ok(s, dry, 'fly', { path: [[5, 0]] })
  const before = [wet.fuel, dry.fuel]
  run(s, 1)
  assert.ok(Math.abs((before[0] - wet.fuel) / (before[1] - dry.fuel) - 3) < 0.4)
})
test('the way out leads to the right side from anywhere', () => {
  const s = fresh(1)
  for (const side of ['north', 'east', 'south', 'west'])
    for (const tile of [
      [0, 0],
      [5, 1],
      [-4, -2],
    ]) {
      const path = wayOut(s, center(tile), side)
      assert.ok(drawable(s, path))
      assert.equal(sideOf(path.at(-1)), side)
    }
})
test('spawned flights start outside the map and reach their hold with most of their fuel', () => {
  for (const seed of [1, 5, 12, 21]) {
    const s = live(seed)
    for (const p of s.planes) {
      assert.ok(p.leg)
      assert.ok(Math.abs(p.leg.from[0]) >= 48 || Math.abs(p.leg.from[2]) >= 27, `inside spawn ${p.id}`)
    }
    let guard = 0
    while (!s.planes.every((p) => p.state === 'Holding') && guard++ < 1000) tick(s, 0.1)
    assert.ok(s.planes.every((p) => p.state === 'Holding'))
    for (const p of s.planes)
      assert.ok(p.fuel >= 0.95 * types[p.kind][2] * fuelShare(s), `${p.id} fuel ${p.fuel}`)
  }
})
