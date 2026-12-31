import test from 'node:test'
import assert from 'node:assert/strict'
import { airplane, shapeNames, shapeOf } from '../src/render/aircraft.js'

test('every plane shape is a sound model of about the usual size', () => {
  for (const name of shapeNames)
    for (const cargo of [false, true]) {
      const g = airplane(name, '#2986ff', cargo)
      g.computeBoundingBox()
      const { min, max } = g.boundingBox
      assert.ok(g.getAttribute('position').array.every(Number.isFinite), name)
      assert.equal(g.getAttribute('color').count, g.getAttribute('position').count)
      assert.ok(max.x - min.x > 2.2 && max.x - min.x < 3.7, name + ' length ' + (max.x - min.x))
      assert.ok(max.z - min.z > 2.4 && max.z - min.z < 3.9, name + ' span ' + (max.z - min.z))
      assert.ok(Math.abs(max.z + min.z) < 0.15, name + ' is lopsided')
    }
})
test('shapes suit the flight, stay the same, and most freighters are jumbos', () => {
  const s = { seed: 3, salt: 9 },
    seen = new Set()
  const share = (p, shape) => {
    let n = 0
    for (let i = 0; i < 2000; i++) {
      const got = shapeOf(s, { ...p, id: 'X' + i })
      seen.add(got)
      if (got === shape) n++
    }
    return n / 2000
  }
  const cargo = share({ kind: 4, freighter: true }, 'jumbofreighter'),
    people = share({ kind: 4 }, 'jumbo')
  assert.ok(cargo > 0.5 && cargo < 0.6, 'cargo ' + cargo)
  assert.ok(people > 0.08 && people < 0.16, 'passengers ' + people)
  for (const kind of [0, 1, 2, 3]) share({ kind }, '')
  assert.deepEqual([...seen].sort(), [...shapeNames].sort())
  assert.equal(shapeOf(s, { kind: 0, id: 'SK101' }), shapeOf(s, { kind: 0, id: 'SK101' }))
})
