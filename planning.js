import { planCity } from './zoning.js'
import { airfield, onStrip } from './airfield.js'
import { available, history } from './projects.js'
import { add, sub, mul, normal, dist, dot, inside, overlap, pointDistance, rect, mix } from './geometry.js'

// The runway leads the height and noise analysis. Values are stylized game
// units. Arrival/departure protections expand with distance from the strip.
export function envelopes(r) {
  const result = []
  for (const outbound of [false, true]) {
    const start = outbound ? r.b : r.a
    const heading = mul(r.axis, outbound ? 1 : -1)
    const sideways = normal(heading)
    const reach = outbound ? 10 : 14
    const end = add(start, mul(heading, reach))
    const half = r.width / 2 + 0.45
    const spread = outbound ? 0.2 : 0.26
    const left = mul(sideways, half),
      right = mul(sideways, half + reach * spread)
    result.push({
      runway: r.id,
      outbound,
      start,
      end,
      heading,
      reach,
      half,
      spread,
      polygon: [sub(start, left), add(start, left), add(end, right), sub(end, right)],
    })
  }
  return result
}

export function heightCap(zone, at, margin = 0) {
  const delta = sub(at, zone.start)
  const along = dot(delta, zone.heading)
  if (along < -margin || along > zone.reach + margin) return Infinity
  const side = Math.abs(dot(delta, normal(zone.heading)))
  if (side > zone.half + Math.max(0, along) * zone.spread + margin) return Infinity
  return 0.52 + Math.max(0, along - margin) * (zone.outbound ? 0.21 : 0.162)
}

function makeFootprint(land) {
  // Decompose the union of axis-aligned acquisitions. Only outer sides
  // become fences, and overlaps count once in reports and voting previews.
  const xs = [...new Set(land.flatMap((b) => b.polygon.map((p) => p[0])))].sort((a, b) => a - b)
  const zs = [...new Set(land.flatMap((b) => b.polygon.map((p) => p[1])))].sort((a, b) => a - b)
  const boxes = land.map((b) => [...b.polygon[0], ...b.polygon[2]])
  const owns = ([x, z], margin = 0) =>
    boxes.some(([l, t, r, b]) => x >= l - margin && x <= r + margin && z >= t - margin && z <= b + margin)
  const cells = [],
    border = []
  let area = 0
  for (let i = 1; i < xs.length; i++)
    for (let j = 1; j < zs.length; j++) {
      const x = xs[i - 1],
        u = xs[i],
        z = zs[j - 1],
        v = zs[j]
      const center = [(x + u) / 2, (z + v) / 2]
      if (!owns(center)) continue
      area += (u - x) * (v - z)
      const p = [
        [x, z],
        [u, z],
        [u, v],
        [x, v],
      ]
      cells.push(p)
      for (let k = 0; k < 4; k++) {
        const a = p[k],
          b = p[(k + 1) % 4],
          mid = mix(a, b, 0.5)
        if (!owns(add(mid, mul(sub(mid, center), 0.001)))) border.push([a, b])
      }
    }
  return { area, owns, boxes, cells, border }
}

function streetCrossings(city, footprint) {
  const tunnels = []
  for (const street of city.streets) {
    let start
    for (const [i, p] of street.path.entries()) {
      const under = footprint.owns(p, 0.12)
      if (under && !start) start = street.path[Math.max(0, i - 1)]
      if (start && (!under || i === street.path.length - 1)) {
        if (street.kind === 'bridge') throw Error('Expansion would remove a river crossing')
        tunnels.push({ kind: street.kind, start, end: p })
        start = null
      }
    }
  }
  return tunnels
}

export function coordinateCity(plan, city) {
  const footprint = makeFootprint(plan.land)
  const zones = plan.runways.flatMap(envelopes)
  const tunnels = streetCrossings(city, footprint)
  const protectedBlocks = [],
    affected = [],
    sensitive = [],
    heightRisks = []
  for (const block of city.blocks) {
    if (plan.land.some((lot) => overlap(lot.polygon, block.boundary))) affected.push(block)
    const hits = zones.filter((zone) => overlap(zone.polygon, block.boundary))
    if (hits.length) {
      protectedBlocks.push(block)
      if (block.residential) sensitive.push(block)
      if (hits.some((h) => block.boundary.some((p) => heightCap(h, p) < block.height)))
        heightRisks.push(block)
    }
  }
  // An explicit city permit is allowed to override the normal building cap
  // in exchange for the loss of one approach. Existing homes remain protected.
  const tower = city.blocks.find((b) => b.use === 'casino')
  const obstacle = tower ? { id: tower.id, at: [-19, city.side * 10], height: 4.1, side: city.side } : null
  const noise = city.blocks.find((b) => b.use === 'estates')
  const homes = noise
    ? [-1, 1].flatMap((sign) =>
        Array.from({ length: 3 }, (_, i) => [noise.x + 1.15 + i * 1.22, 0.65 + sign * 1.52]),
      )
    : []
  const noiseRunways = plan.runways
    .filter((r) => envelopes(r).some((z) => homes.some((p) => inside(p, z.polygon))))
    .map((r) => r.id)
  // Test for candidate land beyond supply, not just the currently occupied buildings.
  for (const polygon of plan.land.map((l) => l.polygon)) {
    for (const p of polygon) {
      if (Math.abs(p[0] - city.world(20, p[1])[0]) < 1.95)
        throw Error('Airport footprint encroaches on river')
    }
  }
  return {
    city,
    plan,
    footprint,
    zones,
    affected,
    tunnels,
    protectedBlocks,
    sensitive,
    heightRisks,
    homes,
    noiseRunways,
    obstacle,
    cap: (p, radius = 0) => Math.min(...zones.map((zone) => heightCap(zone, p, radius))),
  }
}

const masterPlans = new Map()
export function masterPlan(state) {
  const plan = airfield(state)
  if (!masterPlans.has(plan.key)) {
    if (masterPlans.size >= 24) masterPlans.delete(masterPlans.keys().next().value)
    masterPlans.set(plan.key, coordinateCity(plan, planCity(plan.seed, plan.projects)))
  }
  return masterPlans.get(plan.key)
}

export function difference(before, after) {
  const fresh = (list, prior) => list.filter((b) => !prior.some((old) => old.id === b.id))
  const a = before.plan,
    b = after.plan
  const parcels = fresh(after.affected, before.affected)
  return {
    area: Math.round((after.footprint.area - before.footprint.area) * 10) / 10,
    stands: fresh(b.stands, a.stands),
    runways: fresh(b.runways, a.runways),
    lanes: fresh(b.lanes, a.lanes),
    links: fresh(b.links, a.links),
    parcels,
    sensitive: fresh(after.sensitive, before.sensitive),
    limits: fresh(after.heightRisks, before.heightRisks),
    districts: [...new Set(parcels.map((p) => p.use))],
    tunnels: Math.max(0, after.tunnels.length - before.tunnels.length),
  }
}
export function proposal(state, id) {
  const ids = history(state)
  if (!available(ids, id)) throw Error('Unavailable development: ' + id)
  const before = masterPlan(state)
  const after = masterPlan({ seed: state.seed, projects: [...ids, id] })
  return { before, after, change: difference(before, after) }
}
