import { test } from 'node:test'
import assert from 'node:assert/strict'
import { districtSite, surveySites } from '../src/airport/precinct.js'
import { planCity } from '../src/city/zoning.js'
import { airfield, taxiRoute } from '../src/airport/airfield.js'
import { masterPlan } from '../src/airport/planning.js'

test('T4 compares partial parcel loss and avoids the public square in both city orientations', () => {
  const sides = new Set(),
    mixes = new Set()
  for (let seed = 0; seed < 24; seed++) {
    const site = districtSite(seed)
    const sites = surveySites(planCity(seed), site.sizes)
    assert.ok(site.alternatives > 5)
    assert.equal(site.cost, Math.min(...sites.map((s) => s.cost)))
    assert.ok(!site.impacts.some((b) => b.use === 'square'))
    sides.add(site.sign)
    mixes.add(site.sizes.join())
  }
  assert.equal(sides.size, 2)
  assert.equal(mixes.size, 6)
})
test('outer extension and return loop preserve every existing gate and offer a usable bypass', () => {
  for (let seed = 0; seed < 18; seed++) {
    const base = airfield({ seed, projects: ['district'] })
    const { plan, footprint } = masterPlan({
      seed,
      projects: [
        'district',
        'gallery',
        'ring',
        'north',
        'link',
        'south',
        'parallel',
        'stretch',
        'crosswind',
        'long',
        'maintenance',
        'deice',
        'cargo',
        'remote',
        'pier',
      ],
    })
    for (const r of plan.runways) assert.ok(footprint.covers(r.polygon))
    for (const g of base.stands)
      assert.deepEqual(
        plan.stands.find((a) => a.id === g.id),
        g,
      )
    const gates = plan.stands.filter((g) => g.terminal === 'T4')
    assert.equal(gates.length, base.stands.length - 2)
    assert.equal(gates.at(-1).size, 3)
    for (const g of gates) {
      for (const op of ['arrival', 'departure']) {
        const path = taxiRoute(plan, g, plan.runways[0], g.size, op, { closed: ['district-access'] })
        assert.ok(path, 'Missing ring route for ' + g.id)
        assert.ok(path.edges.some((e) => e.lane === 'district-return'))
      }
    }
  }
})
