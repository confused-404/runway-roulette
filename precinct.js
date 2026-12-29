import { parcel } from './lots.js'
import { rect, overlap } from './geometry.js'
import { planCity } from './zoning.js'

// Keep the original survey independent of vote order. Acquiring an unrelated
// parcel cannot flip a commissioned building to the other side of the field.
// This search is confined to the rectilinear part of the city's survey.
const cache = new Map()
const width = [0, 2.4, 2.97, 3.56]
const span = (sizes) => sizes.reduce((w, size) => w + width[size], 0.46)
const rounded = (x) => Math.round(x * 1000) / 1000
const weight = { core: 8, mixed: 3.4, terrace: 2.5, sports: 2, square: 24 }
export function surveySites(city, sizes) {
  const total = span([...sizes, 3])
  const candidates = []
  for (const sign of [-1, 1]) {
    const z = 14.04 * sign
    for (let left = -8.25; left + total < 8.61; left += 0.5) {
      const right = left + total
      // Score the build-out, including a reserved extra wide stand. Demolition
      // and street costs are based on the area actually taken from each parcel.
      const impacts = []
      const buildout = rect((left + right) / 2, 12.72 * sign, total + 0.6, 4.48)
      let cost = 0
      for (const b of city.blocks) {
        const w = Math.min(right + 0.3, b.u) - Math.max(left - 0.3, b.x)
        const d =
          Math.min(z * sign + 0.92, sign === 1 ? b.v : -b.z) - Math.max(10.48, sign === 1 ? b.z : -b.v)
        if (w <= 0 || d <= 0) continue
        const loss = w * d
        const acquired = parcel(city, b).lots.filter((lot) => overlap(buildout, lot.polygon))
        impacts.push({ id: b.id, use: b.use, area: rounded(loss), buildings: acquired.length })
        cost += loss * (weight[b.use] ?? 1.8) + 2.7 + acquired.length * (b.residential ? 4 : 2)
      }
      // Stay near the west spine and favor an unobstructed taxi throat.
      cost += (left + 9.4) * 1.7 + (sign === 1 ? 3 : 0)
      candidates.push({ left, sign, z, total: rounded(total), cost: rounded(cost), impacts })
    }
  }
  return candidates.sort((a, b) => a.cost - b.cost || a.left - b.left || a.sign - b.sign)
}
export function districtSite(seed) {
  if (cache.has(seed)) return cache.get(seed)
  const sizes = [
    [1, 2],
    [2, 3],
    [1, 2, 2],
    [2, 1, 3],
    [3, 2, 1],
    [2, 2],
  ][Math.floor(seed / 3) % 6]
  const sites = surveySites(planCity(seed), sizes)
  const site = { ...sites[0], sizes, alternatives: sites.length - 1 }
  if (cache.size >= 96) cache.delete(cache.keys().next().value)
  cache.set(seed, site)
  return site
}

// Snap the concourse frontage to its gate mix. The far-end extension adds
// exactly one bay. Existing gate centers, the trunk and the tunnel stay put.
export function addDistrict(site, { layout, has, building, stand, land, lane }) {
  const { sign, left, z } = site
  const south = sign === 1,
    loop = has('ring')
  const sizes = has('gallery') ? [...site.sizes, 3] : site.sizes
  const w = rounded(span(sizes)),
    right = rounded(left + w)
  const depth = 11.28
  const apron = sign * depth
  const west = south ? -9.67 : -9.18,
    east = south ? 9.67 : 9.43
  const parcel = (id, x0, z0, x1, z1) => land(id, x0, sign === 1 ? z0 : -z1, x1, sign === 1 ? z1 : -z0)
  parcel('district-spine', west - 0.61, south ? 2.55 : 5.55, west + 0.61, depth + 0.64)
  parcel('district-front', west - 0.61, depth - 0.64, loop ? east + 0.61 : right + 0.34, depth + 0.64)
  parcel('district-site', left - 0.31, depth - 0.57, right + 0.34, 14.96)
  building('T4', 'satellite', rounded(left + w / 2), z, w, 1.12)
  const westAccess = south
    ? [
        [-8.75, 2.92],
        [west, 3.54],
      ]
    : [[west, has('north') ? -6.72 : -1.6]]
  lane('district-access', [...westAccess, [west, apron]])
  lane('delta', [
    [west, apron],
    [loop ? east : rounded(right - 0.53), apron],
  ])
  if (loop) {
    parcel('district-east', east - 0.61, south ? 2.55 : 5.55, east + 0.61, depth + 0.64)
    const eastAccess = south
      ? [
          [8.8, 2.92],
          [east, 3.54],
        ]
      : [[east, has('link') ? -6.72 : -1.6]]
    lane('district-return', [...eastAccess, [east, apron]])
  }
  let cursor = left + 0.23
  for (const [index, size] of sizes.entries()) {
    const x = rounded(cursor + width[size] / 2)
    stand('K' + (index + 1), 'T4', [x, 12.61 * sign], size, [x, apron])
    cursor += width[size]
  }
  const entry = rounded(left + span(site.sizes) / 2)
  const start = south
    ? [
        [-3.5, -5.07],
        [-3.5, 3.54],
        [west, 3.54],
      ]
    : [
        [-3.5, -5.07],
        [west, -5.07],
      ]
  layout.links.push({
    id: 'district-shuttle',
    from: 'T1',
    to: 'T4',
    mode: 'tunnel',
    points: [...start, [west, apron], [entry, apron], [entry, z]],
  })
  layout.district = { sign, alternatives: site.alternatives, frontage: w }
}
