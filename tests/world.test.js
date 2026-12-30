import test from 'node:test'
import assert from 'node:assert/strict'
import { planCity } from '../src/city/zoning.js'
import { parcel } from '../src/city/lots.js'
import { masterPlan } from '../src/airport/planning.js'
import { blueprint } from '../src/airport/blueprints.js'
import { requirements } from '../src/city/land.js'
import { pavement } from '../src/airport/pavement.js'
import { union, difference, intersect, area, pieces, contains } from '../src/geometry/shapes.js'
import { dist, pointDistance } from '../src/geometry/geometry.js'
import { lineDistance } from '../src/geometry/curves.js'

const SEEDS = [0, 1, 7, 12, 21, 40, 77, 318, 8748, 999999]
const MODES = ['starter', 'hub', 'river', 'winter', 'metropolis']

// Every assertion message carries the seed, the mode, and the offending
// id or coordinates, so a failure can be located without re-running blind.
const fmt = (seed, mode, id, coords, detail = '') =>
  `seed=${seed} mode=${mode} id=${id} at=${coords ? JSON.stringify(coords) : 'n/a'}${detail ? ' ' + detail : ''}`

// masterPlan caches only 24 plans in the source, so compute each plan
// once here and reuse the object for every property that needs it.
const cityCache = new Map()
const getCity = (seed) => {
  if (!cityCache.has(seed)) cityCache.set(seed, planCity(seed))
  return cityCache.get(seed)
}
const masterCache = new Map()
const getMaster = (seed, mode) => {
  const key = seed + '|' + mode
  if (!masterCache.has(key)) {
    masterCache.set(key, masterPlan({ seed, projects: blueprint(seed, mode) }))
  }
  return masterCache.get(key)
}

const bboxOf = (ring) => {
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity
  for (const [x, z] of ring) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    z0 = Math.min(z0, z)
    z1 = Math.max(z1, z)
  }
  return [x0, z0, x1, z1]
}
const bboxOfRegion = (region) => {
  let box = null
  for (const ring of region) {
    const b = bboxOf(ring)
    box = box
      ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]
      : b
  }
  return box
}
const bboxesOverlap = (a, b) => !(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1])

test('1 determinism: planCity(seed) is identical after 70 other seeds evict it', () => {
  const target = 7
  const mode = 'planCity'
  const snapshot = (city) =>
    JSON.stringify({
      blocks: city.blocks.map((b) => ({ id: b.id, use: b.use, boundary: b.boundary, holes: b.holes })),
      streets: city.streets.map((s) => ({ id: s.id, kind: s.kind, path: s.path })),
    })
  const first = planCity(target)
  const before = snapshot(first)
  // 70 distinct other seeds: more than the 24-city and 48-plan caches,
  // so the target entry is pushed out and must be rebuilt from scratch.
  for (let s = 1000; s < 1070; s++) if (s !== target) planCity(s)
  const second = planCity(target)
  assert.notStrictEqual(
    second,
    first,
    fmt(
      target,
      mode,
      'planCity',
      first.blocks[0]?.center,
      'second call returned the cached object instead of a rebuilt city',
    ),
  )
  assert.equal(
    snapshot(second),
    before,
    fmt(
      target,
      mode,
      'planCity',
      first.blocks[0]?.center,
      'recomputed blocks/streets differ from the first generation',
    ),
  )
})

test('2 blocks do not overlap: union area equals the sum of block areas within 0.5%', () => {
  for (const seed of SEEDS) {
    const city = getCity(seed)
    const regions = city.blocks.map((b) => [b.boundary, ...b.holes])
    const unionArea = area(union(...regions))
    const sum = city.blocks.reduce((total, b) => total + b.area, 0)
    assert.ok(
      Math.abs(unionArea - sum) <= 0.005 * sum,
      fmt(
        seed,
        'planCity',
        'blocks-union',
        city.blocks[0]?.center,
        `union=${unionArea} sum=${sum} relDiff=${Math.abs(unionArea - sum) / sum}`,
      ),
    )
  }
})

test('3 no block overlaps the river or the motorway corridor by more than 0.01 area', () => {
  for (const seed of SEEDS) {
    const city = getCity(seed)
    const riverBox = bboxOfRegion(city.row.river)
    const highwayBox = bboxOfRegion(city.row.highway)
    for (const block of city.blocks) {
      const region = [block.boundary, ...block.holes]
      const box = bboxOfRegion(region)
      if (riverBox && bboxesOverlap(box, riverBox)) {
        const overlapArea = area(intersect(region, city.row.river))
        assert.ok(
          overlapArea <= 0.01,
          fmt(seed, 'planCity', block.id, block.center, `riverOverlap=${overlapArea}`),
        )
      }
      if (highwayBox && bboxesOverlap(box, highwayBox)) {
        const overlapArea = area(intersect(region, city.row.highway))
        assert.ok(
          overlapArea <= 0.01,
          fmt(seed, 'planCity', block.id, block.center, `highwayOverlap=${overlapArea}`),
        )
      }
    }
  }
})

test('4 every lot lies inside its own block and lots in a block do not overlap by more than 0.005', () => {
  for (const seed of SEEDS) {
    const city = getCity(seed)
    for (const block of city.blocks) {
      const region = [block.boundary, ...block.holes]
      const { lots } = parcel(city, block)
      for (const lot of lots) {
        for (const p of lot.polygon) {
          assert.ok(contains(region, p), fmt(seed, 'planCity', lot.id, p, 'lot vertex outside its block'))
        }
        const outsideArea = area(difference([lot.polygon], region))
        assert.ok(
          outsideArea <= 0.01,
          fmt(seed, 'planCity', lot.id, lot.at, `outsideBlockArea=${outsideArea}`),
        )
      }
      for (let i = 0; i < lots.length; i++) {
        for (let j = i + 1; j < lots.length; j++) {
          const a = lots[i].polygon
          const b = lots[j].polygon
          if (!bboxesOverlap(bboxOf(a), bboxOf(b))) continue
          const overlapArea = area(intersect([a], [b]))
          assert.ok(
            overlapArea <= 0.005,
            fmt(
              seed,
              'planCity',
              `${lots[i].id} vs ${lots[j].id}`,
              lots[i].at,
              `lotOverlap=${overlapArea} otherAt=${JSON.stringify(lots[j].at)}`,
            ),
          )
        }
      }
    }
  }
})

test('5 every retained building is clear of the footprint and of master.works', () => {
  for (const seed of SEEDS) {
    for (const mode of MODES) {
      const master = getMaster(seed, mode)
      for (const building of master.buildings) {
        assert.ok(
          !master.footprint.intersects(building.plot.polygon),
          fmt(
            seed,
            mode,
            building.plot.id,
            building.plot.at,
            'retained building inside the airport footprint',
          ),
        )
        if (master.works) {
          assert.ok(
            !master.works.intersects(building.plot.polygon),
            fmt(seed, mode, building.plot.id, building.plot.at, 'retained building inside master.works'),
          )
        }
      }
    }
  }
})

test('6 footprint covers runways, terminals, facilities and stand centres, is one piece, and avoids city.keep', () => {
  for (const seed of SEEDS) {
    for (const mode of MODES) {
      const master = getMaster(seed, mode)
      const anchor = master.footprint.region[0]?.[0] ?? [0, 0.65]
      for (const runway of master.plan.runways) {
        assert.ok(
          master.footprint.covers(runway.polygon),
          fmt(seed, mode, runway.id, runway.a, 'runway polygon not covered by the footprint'),
        )
      }
      for (const building of [...master.plan.terminals, ...master.plan.facilities]) {
        assert.ok(
          master.footprint.covers(building.polygon),
          fmt(seed, mode, building.id, building.at, 'terminal/facility polygon not covered by the footprint'),
        )
      }
      for (const stand of master.plan.stands) {
        assert.ok(
          master.footprint.owns(stand.at),
          fmt(seed, mode, stand.id, stand.at, 'stand centre outside the footprint'),
        )
      }
      assert.equal(
        pieces(master.footprint.region).length,
        1,
        fmt(
          seed,
          mode,
          'footprint',
          anchor,
          `footprint pieces=${pieces(master.footprint.region).length} area=${master.footprint.area}`,
        ),
      )
      const keepOverlap = area(intersect(master.footprint.region, master.city.keep))
      assert.ok(keepOverlap <= 0.01, fmt(seed, mode, 'keep', anchor, `footprint/keep overlap=${keepOverlap}`))
    }
  }
})

test('7 footprint area is at most twice the airport requirements', () => {
  let worstRatio = 0
  let worst = null
  for (const seed of SEEDS) {
    for (const mode of MODES) {
      const master = getMaster(seed, mode)
      const reqArea = area(requirements(master.plan))
      const ratio = master.footprint.area / reqArea
      if (ratio > worstRatio) {
        worstRatio = ratio
        worst = {
          seed,
          mode,
          ratio,
          footprint: master.footprint.area,
          reqArea,
          anchor: master.footprint.region[0]?.[0] ?? [0, 0.65],
        }
      }
    }
  }
  // The starter keeps the generous field it was founded on, so it sits highest.
  assert.ok(
    worstRatio <= 2,
    fmt(
      worst.seed,
      worst.mode,
      'footprint',
      worst.anchor,
      `worst ratio=${worstRatio} footprint=${worst.footprint} requirements=${worst.reqArea}`,
    ),
  )
})

test('8 avenues are finely spaced, stay out of the footprint unless tunnelled, and detours stay out of the river', () => {
  for (const seed of SEEDS) {
    for (const mode of MODES) {
      const master = getMaster(seed, mode)
      for (const street of master.streets) {
        if (street.kind !== 'avenue') continue
        for (let i = 1; i < street.path.length; i++) {
          const gap = dist(street.path[i], street.path[i - 1])
          assert.ok(
            gap <= 1.6,
            fmt(
              seed,
              mode,
              street.id,
              street.path[i],
              `consecutive gap=${gap} from=${JSON.stringify(street.path[i - 1])}`,
            ),
          )
        }
        for (const p of street.path) {
          if (!master.footprint.owns(p)) continue
          let best = Infinity
          for (const tunnel of master.tunnels) {
            for (let i = 1; i < tunnel.points.length; i++) {
              best = Math.min(best, pointDistance(p, tunnel.points[i - 1], tunnel.points[i]))
            }
          }
          assert.ok(
            master.tunnels.length > 0 && best <= 0.05,
            fmt(
              seed,
              mode,
              street.id,
              p,
              `inside footprint without a matching tunnel; nearest tunnel distance=${best} tunnels=${master.tunnels.length}`,
            ),
          )
        }
      }
      for (const detour of master.detours) {
        for (const p of detour.points) {
          const riverDistance = lineDistance(p, master.city.river)
          assert.ok(
            riverDistance >= 2.4,
            fmt(seed, mode, detour.id, p, `detour river distance=${riverDistance}`),
          )
        }
      }
    }
  }
})

test('9 realigned avenues keep the same first and last point when both ends lie outside the map', () => {
  const outsideMap = (p) => !(Math.abs(p[0]) < 50 && Math.abs(p[1]) < 30)
  for (const seed of SEEDS) {
    for (const mode of MODES) {
      const master = getMaster(seed, mode)
      const byId = new Map()
      for (const street of master.streets) if (!byId.has(street.id)) byId.set(street.id, street)
      for (const original of master.city.streets) {
        if (original.kind !== 'avenue') continue
        const first = original.path[0]
        const last = original.path.at(-1)
        if (!outsideMap(first) || !outsideMap(last)) continue
        const realigned = byId.get(original.id)
        if (!realigned) continue
        assert.ok(
          dist(realigned.path[0], first) <= 0.7,
          fmt(seed, mode, original.id, first, `first point moved by ${dist(realigned.path[0], first)}`),
        )
        assert.ok(
          dist(realigned.path.at(-1), last) <= 0.7,
          fmt(seed, mode, original.id, last, `last point moved by ${dist(realigned.path.at(-1), last)}`),
        )
      }
    }
  }
})

test('10 pavement: taxi and strips do not overlap by more than 0.01 and their union is one piece', () => {
  for (const seed of SEEDS) {
    for (const mode of MODES) {
      const master = getMaster(seed, mode)
      const pv = pavement(master.plan)
      const anchor = pv.strips[0]?.[0] ?? [0, 0]
      const overlapArea = area(intersect(pv.taxi, pv.strips))
      assert.ok(
        overlapArea <= 0.01,
        fmt(seed, mode, 'pavement', anchor, `taxi/strips overlap=${overlapArea}`),
      )
      assert.equal(
        pieces(union(pv.taxi, pv.strips)).length,
        1,
        fmt(seed, mode, 'pavement', anchor, `taxi+strips pieces=${pieces(union(pv.taxi, pv.strips)).length}`),
      )
    }
  }
})
