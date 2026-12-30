import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masterPlan, proposal, heightCap } from '../src/airport/planning.js'
import { overlap } from '../src/geometry/geometry.js'

test('land negotiation is lot-specific and does not move neighboring houses', () => {
  let homes = 0
  for (const seed of [0, 1, 7, 18, 53, 665]) {
    const { before, after, change } = proposal({ seed }, 'district')
    assert.deepEqual(after.plots, before.plots)
    homes += change.homes.length
    assert.equal(change.homes.length, change.acquired.filter((l) => l.residential).length)
    assert.ok(change.parcels.length > 0)
    assert.ok(after.buildings.every((b) => !after.footprint.intersects(b.plot.polygon)))
    assert.ok(
      after.acquired.every(
        (plot) => after.footprint.intersects(plot.polygon) || after.works.intersects(plot.polygon),
      ),
    )
    const linked = proposal({ seed, projects: ['district'] }, 'ring')
    assert.ok(linked.change.acquired.every((lot) => !after.acquired.some((q) => q.id === lot.id)))
  }
  assert.ok(homes > 0)
})
test('each runway identifies exposed residential buildings and caps the actual roofs', () => {
  let restricted = 0,
    exposed = 0
  for (let seed = 0; seed < 14; seed++) {
    const projects = [
      'crosswind',
      'parallel',
      'stretch',
      'long',
      'estates',
      ...(seed % 2 ? ['westbound'] : []),
    ]
    const master = masterPlan({ seed, projects })
    for (const { plot, top, cap } of master.buildings) {
      assert.ok(top <= cap + 1e-5)
      for (const zone of master.zones) {
        for (const corner of plot.polygon) assert.ok(top <= heightCap(zone, corner) + 1e-5)
      }
    }
    for (const zone of master.zones)
      for (const lot of zone.neighbors) {
        assert.ok(lot.residential)
        assert.ok(overlap(zone.polygon, lot.polygon))
        assert.ok(master.exposedHomes.includes(lot))
      }
    assert.deepEqual(new Set(master.zones.flatMap((z) => z.neighbors)), new Set(master.exposedHomes))
    restricted += master.heightLimited.length
    exposed += master.exposedHomes.length
  }
  assert.ok(restricted > 0)
  assert.ok(exposed > 0)
})
