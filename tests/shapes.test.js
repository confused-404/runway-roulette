import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  union,
  difference,
  intersect,
  offset,
  stroke,
  closing,
  opening,
  signedArea,
  area,
  clean,
  pieces,
  contains,
  centroid,
} from '../src/geometry/shapes.js'

const sq = (x, z, s) => [
  [x, z],
  [x + s, z],
  [x + s, z + s],
  [x, z + s],
]
const approx = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`)

test('union of overlapping squares', () => {
  const r = union([sq(0, 0, 2)], [sq(1, 1, 2)])
  // 4 + 4 - 1 overlap
  approx(area(r), 7)
  assert.ok(contains(r, [0.5, 0.5]))
  assert.ok(contains(r, [2.5, 2.5]))
  assert.ok(!contains(r, [2.5, 0.5]))
})

test('difference making a hole', () => {
  const r = difference([sq(0, 0, 4)], [sq(1, 1, 2)])
  approx(area(r), 12)
  assert.ok(!contains(r, [2, 2]))
  assert.ok(contains(r, [0.5, 0.5]))
  assert.ok(contains(r, [3.5, 3.5]))
  assert.ok(!contains(r, [5, 5]))
})

test('intersect disjoint is empty', () => {
  assert.deepEqual(intersect([sq(0, 0, 1)], [sq(5, 5, 1)]), [])
  approx(area(intersect([sq(0, 0, 2)], [sq(1, 1, 2)])), 1)
})

test('offset out and in with miter', () => {
  const base = [sq(0, 0, 2)]
  approx(area(offset(base, 1, 'miter')), 16)
  approx(area(offset(base, -1, 'miter')), 0, 1e-6)
  const grown = offset([sq(0, 0, 4)], 1, 'miter')
  approx(area(grown), 36)
  const shrunk = offset([sq(0, 0, 4)], -1, 'miter')
  approx(area(shrunk), 4)
  assert.deepEqual(offset([], 1), [])
  approx(area(offset([sq(0, 0, 2)], 0, 'round')), 4)
})

test('closing fills narrow notch, opening removes spike', () => {
  // Two squares separated by a 0.4 gap: closing by 1 bridges it
  const pair = [sq(0, 0, 2), sq(2.4, 0, 2)]
  const closed = closing(pair, 1)
  assert.ok(contains(closed, [2.2, 1]))
  // Spike: thin rectangle attached to a square
  const spiky = [
    sq(0, 0, 4),
    [
      [2, 4],
      [2.4, 4],
      [2.4, 6],
      [2, 6],
    ],
  ]
  const opened = opening(spiky, 1)
  assert.ok(!contains(opened, [2.2, 5]))
  assert.ok(contains(opened, [2, 2]))
})

test('stroke of L-shaped line', () => {
  const r = stroke(
    [
      [0, 0],
      [4, 0],
      [4, 4],
    ],
    1,
  )
  assert.ok(area(r) > 8 && area(r) < 9.5) // arms plus round end caps
  assert.ok(contains(r, [2, 0]))
  assert.ok(contains(r, [4, 2]))
  assert.ok(!contains(r, [2, 2]))
  assert.ok(!contains(r, [0, 2]))
})

test('pieces: ring plus island in hole', () => {
  // Outer 10x10, hole 6x6 centred, island 2x2 inside hole
  const region = [sq(0, 0, 10), [...sq(2, 2, 6)].reverse(), sq(4, 4, 2)] // hole has opposite winding
  const ps = pieces(region)
  assert.equal(ps.length, 2)
  assert.equal(ps[0].holes.length, 1)
  assert.equal(ps[1].holes.length, 0)
  approx(Math.abs(signedArea(ps[0].outer)), 100)
  approx(Math.abs(signedArea(ps[1].outer)), 4)
})

test('pieces of disjoint squares', () => {
  const ps = pieces([sq(0, 0, 2), sq(10, 0, 1)])
  assert.equal(ps.length, 2)
  approx(Math.abs(signedArea(ps[0].outer)), 4)
  approx(Math.abs(signedArea(ps[1].outer)), 1)
})

test('empty input everywhere', () => {
  assert.deepEqual(union(), [])
  assert.deepEqual(union([]), [])
  assert.deepEqual(union([], []), [])
  assert.deepEqual(difference([], []), [])
  assert.deepEqual(intersect([], []), [])
  assert.deepEqual(offset([], 1), [])
  assert.deepEqual(offset([], -1), [])
  assert.deepEqual(stroke([], 1), [])
  assert.deepEqual(stroke([[0, 0]], 1), [])
  assert.deepEqual(closing([], 1), [])
  assert.deepEqual(opening([], 1), [])
  approx(area([]), 0)
  assert.deepEqual(clean([]), [])
  assert.deepEqual(pieces([]), [])
  assert.equal(contains([], [0, 0]), false)
  assert.equal(signedArea([]), 0)
  assert.deepEqual(centroid([]), [0, 0])
})

test('signedArea and centroid', () => {
  approx(Math.abs(signedArea(sq(0, 0, 2))), 4)
  assert.deepEqual(centroid(sq(0, 0, 2)), [1, 1])
})

test('clean drops collinear / tiny rings', () => {
  const ring = [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 2],
    [0, 2],
  ]
  const cleaned = clean([ring])
  assert.equal(cleaned[0].length, 4)
  assert.deepEqual(clean([sq(0, 0, 0.001)]), []) // tiny area dropped
})

test('inputs not mutated', () => {
  const a = [sq(0, 0, 2)]
  const b = [sq(1, 1, 2)]
  const snapshot = JSON.stringify([a, b])
  union(a, b)
  difference(a, b)
  intersect(a, b)
  offset(a, 1)
  closing(a, 1)
  opening(a, 1)
  clean(a)
  pieces(a)
  assert.equal(JSON.stringify([a, b]), snapshot)
  const line = [
    [0, 0],
    [4, 0],
    [4, 4],
  ]
  const lineSnap = JSON.stringify(line)
  stroke(line, 1)
  assert.equal(JSON.stringify(line), lineSnap)
})
