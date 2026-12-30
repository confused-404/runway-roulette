import { parcel } from '../city/lots.js'
import { planCity } from '../city/zoning.js'
import { acquire } from '../city/land.js'
import { reroute } from '../city/relocation.js'
import { airfield } from './airfield.js'
import { available, history } from './projects.js'
import { add, sub, mul, normal, dot, inside, overlap } from '../geometry/geometry.js'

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

// The main terminal faces north, so its passengers arrive on that side.
export const terminalRoad = (city) => (city.side < 0 ? 'post' : 'field')

export function coordinateCity(plan, city) {
  const footprint = acquire(plan, city)
  const zones = plan.runways.flatMap(envelopes)
  const { streets, nodes, vacated, detours, tunnels, works } = reroute(city, footprint, {
    wide: plan.projects.includes('boulevard') ? terminalRoad(city) : '',
  })
  const plots = [],
    acquired = [],
    heightLimited = [],
    exposedHomes = [],
    buildings = []
  for (const zone of zones) zone.neighbors = []
  const affected = [],
    sensitive = [],
    heightRisks = []
  for (const block of city.blocks) {
    if (block.id !== 'airfield' && footprint.intersects(block.boundary)) affected.push(block)
    let exposed = false,
      limited = false
    for (const plot of parcel(city, block).lots) {
      plots.push(plot)
      if (footprint.intersects(plot.polygon) || works?.intersects(plot.polygon)) {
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
    detours,
    streets,
    nodes,
    vacated,
    works,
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
    detours: fresh(after.detours, before.detours).length,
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
