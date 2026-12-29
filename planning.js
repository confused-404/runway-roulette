import { parcel } from './lots.js'
import { planCity } from './zoning.js'
import { streetCrossings } from './land.js'
import { airfield } from './airfield.js'
import { available, history } from './projects.js'
import { add, sub, mul, normal, dot, inside, overlap, overSegment } from './geometry.js'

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
  if (side > zone.half + Math.max(0, along) * zone.spread + margin * Math.hypot(1, zone.spread))
    return Infinity
  return 0.52 + Math.max(0, along - margin) * (zone.outbound ? 0.21 : 0.162)
}

export function coordinateCity(plan, city) {
  const footprint = plan.footprint
  const zones = plan.runways.flatMap(envelopes)
  const tunnels = streetCrossings(city, footprint)
  const plots = [],
    acquired = [],
    heightLimited = [],
    exposedHomes = [],
    buildings = []
  for (const zone of zones) zone.neighbors = []
  const protectedBlocks = [],
    affected = [],
    sensitive = [],
    heightRisks = []
  for (const block of city.blocks) {
    if (footprint.intersects(block.boundary)) affected.push(block)
    const hits = zones.filter((zone) => overlap(zone.polygon, block.boundary))
    if (hits.length) protectedBlocks.push(block)
    let exposed = false,
      limited = false
    for (const plot of parcel(city, block).lots) {
      plots.push(plot)
      if (footprint.intersects(plot.polygon)) {
        acquired.push(plot)
        continue
      }
      const intrusions = zones.filter(
        (z) => heightCap(z, plot.at, plot.radius) !== Infinity && overlap(z.polygon, plot.polygon),
      )
      const cap = Math.min(...intrusions.map((z) => heightCap(z, plot.at, plot.radius)))
      const style = plot.style === 2 && cap < 1.35 ? 1 : plot.style
      const roof = style === 2 ? 0.72 : style === 0 ? 0.23 : 0.27
      const h = Math.min(plot.height, cap - roof)
      const mast = plot.mast && style === 2 && h + 0.8 <= cap
      if (h < plot.height || style !== plot.style || (plot.mast && !mast)) {
        limited = true
        heightLimited.push(plot)
      }
      if (h < 0.21) continue
      const building = { plot, h, style, mast, top: h + (mast ? 0.8 : roof), cap }
      buildings.push(building)
      if (plot.residential && intrusions.length) {
        exposed = true
        exposedHomes.push(plot)
        for (const zone of intrusions) zone.neighbors.push(plot)
      }
    }
    if (exposed) sensitive.push(block)
    if (limited) heightRisks.push(block)
  }
  // An explicit city permit is allowed to override the normal building cap
  // in exchange for the loss of one approach. Existing homes remain protected.
  const tower = city.blocks.find((b) => b.use === 'casino')
  const obstacle = tower ? { id: tower.id, at: [-19, city.side * 10], height: 4.1, side: city.side } : null
  const homes = buildings.filter((b) => b.plot.use === 'estates').map((b) => b.plot.at)
  const exposed = zones.filter((z) => homes.some((p) => inside(p, z.polygon)))
  const arrivalNoise = exposed.filter((z) => !z.outbound).map((z) => z.runway)
  const departureNoise = exposed.filter((z) => z.outbound).map((z) => z.runway)
  const noiseRunways = [...new Set([...arrivalNoise, ...departureNoise])]
  // Test for candidate land beyond supply, not just the currently occupied buildings.
  const river = city.line(20, -32, 20, 32)
  for (const lot of plan.land) {
    const [left, top] = lot.polygon[0],
      [right, bottom] = lot.polygon[2]
    for (let i = 1; i < river.length; i++) {
      const a = river[i - 1],
        b = river[i]
      if (
        Math.min(a[0], b[0]) > right + 1.95 ||
        Math.max(a[0], b[0]) < left - 1.95 ||
        a[1] > bottom + 1.95 ||
        b[1] < top - 1.95
      )
        continue
      if (overSegment(lot.polygon, a, b, 1.95)) throw Error('Airport footprint encroaches on river')
    }
  }
  return {
    city,
    plan,
    footprint,
    zones,
    affected,
    plots,
    acquired,
    heightLimited,
    exposedHomes,
    buildings,
    tunnels,
    protectedBlocks,
    sensitive,
    heightRisks,
    homes,
    noiseRunways,
    arrivalNoise,
    departureNoise,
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
  const acquired = fresh(after.acquired, before.acquired)
  return {
    area: Math.round((after.footprint.area - before.footprint.area) * 10) / 10,
    stands: fresh(b.stands, a.stands),
    runways: fresh(b.runways, a.runways),
    lanes: fresh(b.lanes, a.lanes),
    links: fresh(b.links, a.links),
    parcels,
    acquired,
    homes: acquired.filter((l) => l.residential),
    exposedHomes: fresh(after.exposedHomes, before.exposedHomes),
    reduced: fresh(after.heightLimited, before.heightLimited),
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
