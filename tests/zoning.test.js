import test from 'node:test'
import assert from 'node:assert/strict'
import { planCity } from '../src/city/zoning.js'
import { crossings } from '../src/geometry/curves.js'

test('every city has a river, an old town, a motorway and a full mix of districts', () => {
  const routes = new Set()
  for (let seed = 0; seed < 40; seed++) {
    const city = planCity(seed)
    routes.add(city.route)
    assert.equal(city.zoneAt(0, 0), 'airfield')
    const bridges = city.streets.filter((s) => s.kind === 'avenue' && crossings(s.path, city.river).length)
    assert.ok(bridges.length >= 3, 'bridges on seed ' + seed)
    const uses = new Set(city.blocks.map((b) => b.use))
    for (const kind of [
      'suburb',
      'terrace',
      'core',
      'mixed',
      'greenbelt',
      'yard',
      'reserve',
      'square',
      'park',
      'farm',
    ])
      assert.ok(uses.has(kind), kind + ' missing on seed ' + seed)
  }
  assert.deepEqual([...routes].sort(), ['bypass', 'crosstown', 'riverside'])
})
test('a contract redevelops only its own parcel without moving the streets', () => {
  for (const seed of [14, 21, 32]) {
    const base = planCity(seed)
    for (const [deal, before, after] of [
      ['casino', 'reserve', 'casino'],
      ['cargo', 'yard', 'depot'],
      ['estates', 'greenbelt', 'estates'],
      ['convention', null, 'convention'],
    ]) {
      const next = planCity(seed, [deal])
      assert.deepEqual(next.streets, base.streets)
      const changed = next.blocks.filter((b, i) => b.use !== base.blocks[i].use)
      assert.equal(changed.length, 1, deal + ' on seed ' + seed)
      const old = base.blocks.find((b) => b.id === changed[0].id)
      if (before) assert.equal(old.use, before)
      assert.equal(changed[0].use, after)
    }
  }
})
