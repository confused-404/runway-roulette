import { add, mul, normal, dist, inside, overlap, dot } from '../geometry/geometry.js'
import {
  random,
  smooth,
  align,
  crossings,
  chords,
  frame,
  tangent,
  lineDistance,
  resample,
} from '../geometry/curves.js'
import {
  union,
  difference,
  intersect,
  offset,
  stroke,
  pieces,
  area,
  centroid,
  clean,
} from '../geometry/shapes.js'
import { junctions, plot } from './roads.js'

// The city is founded, not tiled. In order: a river, the old town at its
// crossing, the roads that led there, a motorway that had to fit around them,
// and only then the streets that filled whatever land was left between.
export const roadWidth = { highway: 1.7, avenue: 0.84, street: 0.4 }
// Land the airport may ever reach. Rivers and motorways stay outside it.
export const reach = { x0: -18.8, x1: 15.2, z0: -15.4, z1: 15.4 }
export const extent = { x: 60, z: 37 }
const quad = (x0, z0, x1, z1) => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
]
const pick = (r, list) => list[Math.floor(r() * list.length)]

function survey(seed) {
  const r = random(seed + 1),
    side = seed % 2 ? 1 : -1
  const span = (a, b) => a + (b - a) * r()
  const near = span(20.2, 22.4)
  const [up, down] = [span(-1.5, 6), span(-1.5, 6)]
  const river = smooth([
    [near + up * 1.8 + span(-2, 4), -extent.z - 2],
    [near + up, -20],
    [near + span(-0.6, 0.8), -7],
    [near + span(-0.6, 1.4), 7],
    [near + down, 20],
    [near + down * 1.8 + span(-2, 4), extent.z + 2],
  ])
  const riverX = (z) => river.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a))[0]
  let core = [span(1, 6.5), side * span(13, 14.4)]
  const roads = []
  // Older roads turn sharply at the corners of old fields. Later ones sweep.
  const road = (id, controls, radius = span(2.6, 5.5), kind = 'avenue') => {
    const path = align(controls, radius)
    roads.push({ id, kind, path, width: roadWidth[kind], radius })
    return path
  }
  const nearest = (path, p) => path.reduce((a, b) => (dist(b, p) < dist(a, p) ? b : a))
  // The post road ran from the farms to the river crossing. The airfield came
  // later, on flat ground beside it, so the road still jogs past the fence.
  const crossing = side * span(8.4, 10.4)
  const post = road('post', [
    [-62, side * span(-2, 14)],
    [-32, side * span(5.8, 7)],
    [-16.6, side * 6.7],
    [-10.4, side * span(8.4, 8.7)],
    [riverX(side * 9) + 5, crossing],
    [62, side * span(0, 19)],
  ])
  const back = road('field', [
    [-62, -side * span(3, 20)],
    [-31, -side * span(8.5, 13)],
    [-15, -side * span(8.4, 11)],
    [riverX(-side * 9) + 4, -side * span(8.4, 11)],
    [62, -side * span(3, 20)],
  ])
  const west = road('west', [
    [span(-26, -14), side * (extent.z + 2)],
    [-13.9, side * span(17, 20)],
    [span(-17.5, -13.6), -side * span(12, 15)],
    [span(-27, -7), -side * (extent.z + 2)],
  ])
  const bank = (z, d) => [riverX(z) - d, z]
  road('quay', [
    bank(-extent.z - 2, span(5, 9)),
    [Math.min(riverX(-20) - 4.6, span(13, 17)), -20],
    [span(12.2, 13.9), -9.5],
    [span(12.2, 13.9), 9.5],
    [Math.min(riverX(20) - 4.6, span(13, 17)), 20],
    bank(extent.z + 2, span(5, 9)),
  ])
  // Main street starts where the post road passes the old town.
  const gatehouse = nearest(post, core)
  const main = road(
    'main',
    [
      gatehouse,
      [gatehouse[0] + span(-0.4, 0.4), side * 11.4],
      core,
      [core[0] + span(-3, 3), side * 25],
      [core[0] + span(-9, 9), side * (extent.z + 2)],
    ],
    2.6,
  )
  core = nearest(main, core)
  road('mill', [
    core,
    [core[0] - 9, side * span(15.5, 18)],
    [-17, side * span(18.5, 21)],
    [-62, side * span(18, 36)],
  ])
  road('ferry', [
    core,
    [core[0] + 7, side * span(14, 16.5)],
    [riverX(side * 16) + 4, side * span(15, 17.5)],
    [62, side * span(16, 34)],
  ])
  const from = nearest(back, [1, -side * 8.6])
  road('chapel', [
    from,
    [from[0] + span(-0.4, 0.4), -side * 14],
    [from[0] + span(-7, 7), -side * 23],
    [from[0] + span(-14, 14), -side * (extent.z + 2)],
  ])
  if (r() < 0.75) {
    const gate = crossings(back, west)[0].at
    road('turnpike', [gate, [-30, -side * span(17, 20)], [-62, -side * span(26, 36)]])
  }
  road('county', [
    [span(-42, -29), -extent.z - 2],
    [span(-34, -31), -span(4, 14)],
    [span(-34, -31), span(4, 14)],
    [span(-42, -29), extent.z + 2],
  ])
  road('eastway', [
    [span(33, 45), -extent.z - 2],
    [span(32, 34.5), -span(3, 12)],
    [span(32, 34.5), span(3, 12)],
    [span(33, 45), extent.z + 2],
  ])
  // One motorway, on whichever alignment the decade preferred.
  const route = pick(r, ['bypass', 'riverside', 'crosstown'])
  const over = route === 'crosstown' ? side : -side
  const highway = align(
    route === 'riverside'
      ? [-extent.z - 2, -21, -8, 8, 21, extent.z + 2].map((z) => [riverX(z) + 4.6 + span(-0.1, 0.5), z])
      : [
          [-62, over * span(8, 24)],
          [-30, over * span(18.4, 20)],
          [span(8, 13), over * span(17.8, 19)],
          [riverX(over * 17) + 8, over * span(13, 18)],
          [62, over * span(2, 20)],
        ],
    15,
    0.8,
  )
  roads.push({ id: 'motorway', kind: 'highway', path: highway, width: roadWidth.highway })
  return { side, core, river, riverX, roads, highway, route, r, span }
}

// Ramps where the motorway meets a main road at a workable angle. Some sites
// have plain diamonds. Others had to fold a ramp back on itself.
function interchanges(highway, roads, r) {
  const ramps = [],
    sites = []
  for (const road of roads) {
    if (
      road.kind !== 'avenue' ||
      !['west', 'field', 'post', 'eastway', 'quay', 'chapel', 'main'].includes(road.id)
    )
      continue
    for (const { at, i, j } of crossings(highway, road.path)) {
      const h = tangent(highway, i),
        a = tangent(road.path, j)
      if (Math.abs(dot(h, a)) > 0.55 || sites.some((p) => dist(p, at) < 13)) continue
      const off = normal(h),
        folded = r() < 0.5 ? Math.floor(r() * 4) : -1
      const spot = (u, v) => add(at, add(mul(h, u), mul(off, v)))
      for (const along of [-1, 1])
        for (const across of [-1, 1]) {
          // The end lies on the main road, wherever that has got to by then.
          const landing = (v) => add(at, mul(a, v / Math.abs(dot(a, off))))
          const sign = Math.sign(dot(a, off)) * across
          if (folded === along + 1 + (across + 1) / 2) {
            const rim = Array.from({ length: 13 }, (_, k) => (Math.PI * k) / 12 - Math.PI / 2)
            ramps.push([
              spot(along * 1.6, sign * 0.72),
              ...rim.map((t) => spot(along * (3.2 + 1.05 * Math.cos(t)), sign * (1.77 + 1.05 * Math.sin(t)))),
              landing(across * 2.82),
            ])
          } else
            ramps.push(
              align(
                [
                  spot(along * 7, sign * 0.72),
                  spot(along * 5.4, sign * 0.8),
                  spot(along * 2.1, sign * 2.2),
                  landing(across * 2.4),
                ],
                2.4,
                0.4,
              ),
            )
        }
      sites.push(at)
    }
  }
  return { ramps: ramps.slice(0, 12), sites: sites.slice(0, 3) }
}

// Longest and shortest side of a finished block, by the age of its district.
const grain = {
  core: [4.4, 3.7],
  mixed: [5.6, 4.3],
  terrace: [8.8, 4.4],
  suburb: [12, 8.4],
  works: [8.2, 5.4],
  quay: [6.5, 4.8],
  green: [14, 9],
  farm: [15, 10],
}
function subdivide(region, district, r, leaves, streets, depth = 0) {
  for (const { outer, holes } of pieces(region)) {
    const part = [outer, ...holes]
    const { axis, long, short, center } = frame(outer)
    const [maxLong, maxShort] = grain[district(centroid(outer))]
    const lengthwise = long <= maxLong * 1.12
    if (depth > 9 || area(part) < 5 || (lengthwise && short <= maxShort * 1.25)) {
      leaves.push(part)
      continue
    }
    const extentOf = lengthwise ? short : long
    const parts = Math.max(2, Math.round(extentOf / (lengthwise ? maxShort : maxLong)))
    const along = lengthwise ? normal(axis) : axis
    const cut = add(center, mul(along, extentOf * (Math.round(parts / 2) / parts - 0.5 + (r() - 0.5) * 0.09)))
    const dir = normal(along)
    for (const [a, b] of chords(part, cut, dir))
      streets.push([add(cut, mul(dir, a - 0.42)), add(cut, mul(dir, b + 0.42))])
    const far = 200
    for (const sign of [-1, 1]) {
      const p = add(cut, mul(dir, -far)),
        q = add(cut, mul(dir, far)),
        deep = mul(along, sign * far)
      subdivide(
        intersect(part, union([[p, q, add(q, deep), add(p, deep)]])),
        district,
        r,
        leaves,
        streets,
        depth + 1,
      )
    }
  }
}

function found(seed) {
  const base = { ...survey(seed), seed }
  const { side, core, river, riverX, roads, highway, r, span } = base
  const { ramps, sites } = interchanges(highway, roads, r)
  // Two sites are promised to future deals. They keep their shape until then.
  const tilt = span(-0.12, 0.12)
  const turned = (points, [x, z]) =>
    points.map(([a, b]) => [
      x + (a - x) * Math.cos(tilt) - (b - z) * Math.sin(tilt),
      z + (a - x) * Math.sin(tilt) + (b - z) * Math.cos(tilt),
    ])
  const reserved = {
    casino: turned(quad(-21.2, side * 10 - 1.8, -16.9, side * 10 + 1.8), [-19, side * 10]),
    garden: turned(quad(-24.1, -2.4, -17.9, 3.7), [-21, 0.65]),
  }
  const nodes = junctions({ seed, riverX, highway }, roads)
  const row = {
    river: stroke(river, 6.1),
    highway: union(stroke(highway, 2.5), ...ramps.map((p) => stroke(p, 0.8))),
    avenues: union(
      ...roads.filter((a) => a.kind === 'avenue').map((a) => stroke(a.path, a.width + 0.22)),
      ...nodes.map(plot),
    ),
  }
  const village = [span(29, 34), -side * span(7, 11)]
  const hamlet = [span(-36, -29), side * span(6, 9)]
  const approach = [
    [-9, -1.4],
    [-22.6, -4.9],
    [-22.6, 6.2],
    [-9, 2.7],
  ]
  const district = (p) => {
    const d = dist(p, core)
    if (inside(p, approach)) return 'green'
    if (p[0] > 12 && p[0] < riverX(p[1]) && Math.abs(p[1]) < 8.2) return 'works'
    if (p[0] > riverX(p[1]) && p[0] < riverX(p[1]) + 7 && Math.abs(p[1]) < 7) return 'quay'
    if (d < 5.2) return 'core'
    if (d < 9 || dist(p, village) < 4.2 || dist(p, hamlet) < 3) return 'mixed'
    if (d < 16 || dist(p, village) < 8 || dist(p, hamlet) < 6) return 'terrace'
    if (Math.abs(p[0]) > 43 || Math.abs(p[1]) > 29) return 'farm'
    return 'suburb'
  }
  const open = difference(
    [quad(-extent.x, -extent.z, extent.x, extent.z)],
    union(
      row.river,
      row.highway,
      row.avenues,
      offset([reserved.casino], 0.24, 'miter'),
      offset([reserved.garden], 0.05, 'miter'),
    ),
  )
  const leaves = [],
    streets = [],
    blocks = []
  let airfield
  for (const { outer, holes } of pieces(open)) {
    if (!airfield && inside([0, 0], outer)) {
      airfield = [outer, ...holes]
      continue
    }
    if (area([outer]) > 0.3) subdivide([outer, ...holes], district, r, leaves, streets)
  }
  for (const id of ['casino', 'garden']) {
    const edge = resample(offset([reserved[id]], 0.14)[0], 0.6, true)
    streets.push(edge)
  }
  const settle = (id, region, use) => {
    const [main] = pieces(clean(region, 0.03))
    if (!main) return
    const block = {
      id,
      use,
      boundary: main.outer,
      holes: main.holes,
      center: centroid(main.outer),
      area: area([main.outer, ...main.holes]),
    }
    blocks.push(block)
  }
  settle('airfield', airfield, 'airfield')
  settle('casino', [reserved.casino], 'reserve')
  settle('garden', [reserved.garden], 'greenbelt')
  leaves.forEach((leaf, i) => {
    const c = centroid(leaf[0]),
      kind = district(c)
    const inset = offset(leaf, -0.25)
    if (!inset.length || area(inset) < 0.25) return
    let use = { green: 'greenbelt', works: 'freight' }[kind] ?? kind
    if (use !== 'greenbelt' && overlap(leaf[0], approach)) use = 'greenbelt'
    else if (area(inset) < 2.2 || (kind === 'suburb' && area(inset) < 6)) use = 'pocket'
    else if (use === 'suburb' && lineDistance(c, highway) < 5 && r() < 0.3) use = 'freight'
    else if (['suburb', 'terrace'].includes(use)) {
      const roll = r()
      if (roll < 0.07) use = 'park'
      else if (roll < 0.12) use = 'sports'
      else if (roll < 0.17) use = 'school'
    }
    settle('b' + i, inset, use)
  })
  const nearest = (p, test) => blocks.filter(test).sort((a, b) => dist(a.center, p) - dist(b.center, p))[0]
  const plaza = nearest(core, (b) => ['core', 'mixed'].includes(b.use) && b.area > 5)
  if (plaza) plaza.use = 'square'
  const common = nearest(
    [riverX(-side * 13), -side * 13],
    (b) => ['suburb', 'terrace', 'mixed'].includes(b.use) && b.area > 14,
  )
  if (common) common.use = 'park'
  const yard = nearest([14.4, 3.5], (b) => b.use === 'freight' && b.area > 4)
  if (yard) yard.use = 'yard'
  const hall = nearest(
    [core[0] - 5, side * 15],
    (b) => ['mixed', 'terrace', 'core'].includes(b.use) && b.area > 9,
  )
  if (hall) hall.landmark = 'fairground'
  // Traffic runs both ways along the through roads and around the blocks.
  const loops = leaves.filter((leaf) => area(leaf) > 8).map((leaf) => resample(leaf[0], 0.7, true))
  const through = (path) => [...path, ...path.slice().reverse()]
  return {
    ...base,
    ramps,
    interchanges: sites,
    nodes,
    row,
    blocks,
    streets: [
      ...roads,
      ...streets.map((ends, i) => ({
        id: 's' + i,
        kind: 'street',
        width: roadWidth.street,
        path: ends.length > 2 ? ends : resample(ends, 0.8),
      })),
    ],
    loops,
    through,
    keep: union(row.river, stroke(highway, 2.7)),
  }
}

const redevelopment = {
  casino: { block: (b) => b.id === 'casino', use: 'casino' },
  estates: { block: (b) => b.id === 'garden', use: 'estates' },
  cargo: { block: (b) => b.use === 'yard', use: 'depot' },
  convention: { block: (b) => b.landmark === 'fairground', use: 'convention' },
}
const height = {
  core: 3.9,
  mixed: 1.68,
  casino: 4.1,
  quay: 1.3,
  freight: 1,
  depot: 1,
  terrace: 0.88,
  suburb: 0.83,
  estates: 1,
  convention: 1.6,
}
const cities = new Map()
function remember(map, limit, key, make) {
  if (!map.has(key)) {
    if (map.size >= limit) map.delete(map.keys().next().value)
    map.set(key, make())
  }
  return map.get(key)
}
const plans = new Map()
export function planCity(seed, deals = []) {
  const ids = Object.keys(redevelopment).filter((id) => deals.includes(id))
  return remember(plans, 48, seed + '|' + ids, () => {
    const city = remember(cities, 24, seed, () => found(seed))
    const blocks = city.blocks.map((b) => {
      const deal = ids.find((id) => redevelopment[id].block(b))
      const use = deal ? redevelopment[deal].use : b.use
      return {
        ...b,
        use,
        residential: ['terrace', 'suburb', 'mixed', 'estates'].includes(use),
        height: height[use] ?? 0.38,
      }
    })
    return {
      ...city,
      seed,
      blocks,
      zoneAt: (x, z) => blocks.find((b) => inside([x, z], b.boundary))?.use,
    }
  })
}
