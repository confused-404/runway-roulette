import { districtSite, addDistrict } from './precinct.js'
import { add, mul, unit, normal, dist } from '../geometry/geometry.js'
import {
  rect,
  corridor,
  inside,
  overlap,
  overSegment,
  segmentDistance,
  pointDistance,
  mix,
  finite,
  coordinate,
} from '../geometry/geometry.js'
import { random } from '../geometry/curves.js'
import { reach } from '../city/zoning.js'
import { compileTaxiways, route } from './taxi.js'
import { history, validateProjects } from './projects.js'

export const classes = ['', 'Light', 'Medium', 'Heavy']
export const aircraftSize = (kind) => [2, 1, 2, 1, 3][kind]
export const minRoll = [0, 4.1, 7.5, 11.3]
export const junction = (s) => (history(s).includes('express') ? -2 : -4 - (s.seed % 4) * 0.7)
export const exit = (s) => 4 + (s.seed % 3)
export const onStrip = (r, offset, side = 0) => add(add(r.a, mul(r.axis, offset)), mul(normal(r.axis), side))
export const standBy = (plan, id) => plan.stands.find((g) => g.id === id)
export const stripBy = (plan, id) => plan.runways.find((r) => r.id === id)
export const mainId = '09'

// Geometry is deliberately data, not meshes. The editor, board, simulation,
// routing tests and renderer all use the same coordinates and facility IDs.
export function designAirfield(seed, ids = []) {
  const projects = validateProjects(ids),
    has = (id) => projects.includes(id)
  const layout = {
    seed,
    projects,
    terminals: [],
    stands: [],
    links: [],
    facilities: [],
    lanes: [],
    runways: [],
  }
  function building(id, kind, x, z, w, d) {
    const b = { id, kind, at: [x, z], w, d, polygon: rect(x, z, w, d) }
    const terminal = ['passenger', 'cargo', 'satellite', 'remote'].includes(kind)
    layout[terminal ? 'terminals' : 'facilities'].push(b)
    return b
  }
  function lane(id, points, properties = {}) {
    layout.lanes.push({ id, points, ...properties })
  }
  function stand(id, terminal, at, size, join, role = 'passenger') {
    layout.stands.push({ id, terminal, at, size, role, join })
    lane('stand-' + id, [at, join], { size, spur: true })
  }
  function strip(id, label, a, b, width, size, entries, exits) {
    layout.runways.push({ id, label, a, b, width, size, entries, exits })
  }
  const mainZ = 0.65,
    apron = -1.6,
    touch = exit({ seed })
  const west = has('long') ? -16 : -8,
    outer = has('stretch') ? 8.7 : 6
  const southZ = 5.15,
    short = -4 - (seed % 4) * 0.7
  // No two regional fields were laid out by the same surveyor.
  const r = random(seed + 77)
  const nudge = (a, b) => Math.round((a + (b - a) * r()) * 100) / 100
  const gateA = -5 + nudge(-0.45, 0.35),
    gateC = 3 + nudge(-0.15, 0.4),
    end = 8 + nudge(0, 0.7)
  const wing = nudge(-0.35, 0.3)
  building('tower', 'tower', -7.45, -4.52, 1.05, 1.04)
  building('T1', 'passenger', has('east') ? 0.82 : -1 + wing / 2, -5.07, has('east') ? 15.05 : 11.4 + wing, 1.08)
  stand('A', 'T1', [gateA, -3.6], 3, [gateA, apron])
  stand('B', 'T1', [-1, -3.6], 2, [-1, apron])
  stand('C', 'T1', [gateC, -3.6], has('wide') ? 3 : 2, [gateC, apron])
  if (has('east')) stand('E', 'T1', [6.9, -3.6], 3, [6.9, apron])

  const district = has('district') ? districtSite(seed) : null
  const left = has('remote')
    ? -16.84
    : has('long')
      ? -16
      : has('deice')
        ? -13.6
        : has('north') || district?.sign === -1
          ? -9.18
          : -8.45
  const right = has('cargo') ? 12.65 : has('link') || (has('ring') && district.sign === -1) ? 9.43 : end + 0.5
  if (has('repave')) {
    lane('alpha', [
      [left, apron],
      [-0.51, apron],
    ])
    lane(
      'repaving',
      [
        [-0.51, apron],
        [1.1, apron],
      ],
      { closed: true },
    )
    lane('alpha-east', [
      [1.1, apron],
      [right, apron],
    ])
  } else
    lane('alpha', [
      [left, apron],
      [right, apron],
    ])
  lane('west-entry', [
    [-8.45, apron],
    [-8, mainZ],
  ])
  lane('inner-entry', [
    [short - 0.45, apron],
    [short, mainZ],
  ])
  lane('east-exit', [
    [touch, mainZ],
    [touch + 1, apron],
  ])
  const entries = [
    [-8, mainZ],
    [short, mainZ],
  ]
  if (has('express')) {
    lane(
      'express',
      [
        [-2.45, apron],
        [-2, mainZ],
      ],
      { size: 2 },
    )
    entries.push([-2, mainZ])
  }
  if (has('long')) {
    lane('west-extension', [
      [-16, apron],
      [-16, mainZ],
    ])
    entries.unshift([-16, mainZ])
  }
  strip(mainId, has('parallel') ? '09L' : '09', [west, mainZ], [end, mainZ], 2.05, 3, entries, [[touch, mainZ]])

  // Land across an arterial is continuous at apron level. A city tunnel
  // preserves the existing street below it, including routes to the bridges.
  if (has('cargo')) {
    building('F1', 'cargo', 12.15, -5.1, 3.85, 1.02)
    stand('D', 'F1', [12.65, -3.6], 3, [12.65, apron], 'cargo')
  }
  if (has('north')) {
    building('T2', 'satellite', -1.8, -9.23, 9.45, 1.08)
    lane('north-neck', [
      [-9.18, apron],
      [-9.18, -6.72],
      [has('link') ? 9.43 : 2.6, -6.72],
    ])
    stand('N1', 'T2', [-4, -7.96], 1, [-4, -6.72])
    stand('N2', 'T2', [0.3, -7.96], 2, [0.3, -6.72])
    layout.links.push({
      id: 'skybridge',
      from: 'T1',
      to: 'T2',
      mode: 'bridge',
      points: [
        [-2, -5.07],
        [-2, -9.23],
      ],
    })
    if (has('link'))
      lane('north-relief', [
        [9.43, -6.72],
        [9.43, apron],
      ])
  }

  const southern =
    district?.sign === 1 ||
    has('sorting') ||
    has('south') ||
    has('parallel') ||
    has('crosswind') ||
    has('bypass')
  const southApron = 2.92
  // The short strip ends between the two main runways, so it only ever crosses
  // one of them. Its flights turn off directly onto Bravo.
  const crossA = [8.14, -4.95],
    crossB = [5.016, 3.3]
  const crossExit = coordinate(mix(crossA, crossB, (southApron - crossA[1]) / (crossB[1] - crossA[1])))
  if (southern) {
    lane('bravo', [
      [-8.75, southApron],
      ...(has('crosswind') ? [crossExit] : []),
      [8.8, southApron],
    ])
    lane('west-cross', [
      [-7.34, apron],
      [-7.34, southApron],
    ])
    if (has('bypass') || has('south'))
      lane('east-cross', [
        [1.65, apron],
        [1.65, southApron],
      ])
  }
  if (has('sorting')) {
    building('F2', 'cargo', 12.16, 5.08, 3.82, 1.04)
    lane('freight-spur', [
      [8.8, southApron],
      [9.72, 2.18],
      [12.65, 2.18],
    ])
    stand('D2', 'F2', [12.65, 3.7], 3, [12.65, 2.18], 'cargo')
  }
  if (has('south')) {
    const tip = has('pier') ? 6.3 : 1.55
    building('T3', 'passenger', (tip - 7.7) / 2, 9.25, tip + 7.1, 1.06)
    lane('charlie', [
      [-7.34, southApron],
      [-7.34, 6.76],
      [tip - 0.46, 6.76],
    ])
    stand('S1', 'T3', [-4.66, 7.97], 2, [-4.66, 6.76])
    stand('S2', 'T3', [-0.72, 7.97], 1, [-0.72, 6.76])
    if (has('pier')) stand('S3', 'T3', [3.85, 7.97], 3, [3.85, 6.76])
    if (has('transfer'))
      layout.links.push({
        id: 'people-mover',
        from: 'T1',
        to: 'T3',
        mode: 'tunnel',
        points: [
          [-2, -5.07],
          [-2, 9.25],
        ],
      })
  }
  if (has('parallel')) {
    const size = has('stretch') ? 3 : 2
    lane(
      'parallel-in',
      [
        [-outer, southApron],
        [-outer, southZ],
      ],
      { size },
    )
    lane(
      'parallel-out',
      [
        [outer - 2, southZ],
        [outer - 1, southApron],
      ],
      { size },
    )
    strip(
      '09R',
      '09R',
      [-outer, southZ],
      [outer, southZ],
      size === 3 ? 1.75 : 1.48,
      size,
      [[-outer, southZ]],
      [[outer - 2, southZ]],
    )
  }
  if (has('crosswind')) {
    const a = crossA,
      b = crossB
    lane('crosswind-in', [[5.43, apron], [5.43, -4.95], a], { size: 1 })
    strip('20', '20', a, b, 1.25, 1, [a], [crossExit])
  }
  if (has('deice') || has('remote')) {
    if (has('deice')) {
      // Separate in/out lanes make a pass-through service bay.
      building('I1', 'deice', -12, -3.7, 2.31, 1.75)
      lane(
        'ice-in',
        [
          [-10.4, apron],
          [-10.4, -3.7],
          [-12, -3.7],
        ],
        { oneWay: true, weight: 2 },
      )
      lane(
        'ice-out',
        [
          [-12, -3.7],
          [-13.6, -3.7],
          [-13.6, apron],
        ],
        { oneWay: true, weight: 2 },
      )
    }
    if (has('remote')) {
      building('TW', 'remote', -16, -5.08, 3.71, 1.02)
      stand('W1', 'TW', [-16.84, -3.58], 2, [-16.84, apron], 'remote')
      stand('W2', 'TW', [-14.76, -3.58], 1, [-14.76, apron], 'remote')
    }
  }
  if (has('maintenance')) {
    building('M1', 'hangar', -12.05, 4.53, 3.35, 2.01)
    lane(
      'workshop',
      southern
        ? [
            [-8.75, 2.92],
            [-12.05, 2.92],
          ]
        : [
            [-7.34, apron],
            [-7.34, 2.92],
            [-12.05, 2.92],
          ],
      { size: 2 },
    )
  }
  if (has('westbound')) {
    // Physical strip IDs stay constant when their active ends swap. Existing
    // clearances keep the original geometry, and the wake follows the strip.
    const [main] = layout.runways
    lane('east-entry', [
      [end + 0.5, apron],
      [end, mainZ],
    ])
    const newEntries = [
      [end, mainZ],
      [touch, mainZ],
    ]
    if (has('express')) {
      lane(
        'east-express',
        [
          [2.67, apron],
          [2.4, mainZ],
        ],
        { size: 2 },
      )
      newEntries.push([2.4, mainZ])
    }
    const reverse = (r, label, entries, exits) => {
      Object.assign(r, { a: r.b, b: r.a, label, entries, exits })
    }
    reverse(main, has('parallel') ? '27R' : '27', newEntries, [
      [short, mainZ],
      [-8, mainZ],
    ])
    const aux = layout.runways.find((r) => r.id === '09R')
    if (aux) {
      lane(
        'south-east-entry',
        [
          [outer, southApron],
          [outer, southZ],
        ],
        { size: aux.size },
      )
      reverse(aux, '27L', [aux.b], [aux.a])
    }
    const cross = layout.runways.find((r) => r.id === '20')
    if (cross) {
      lane('crosswind-south', [[3.24, southApron], cross.b], { size: 1 })
      reverse(cross, '02', [cross.b], [cross.a])
    }
  }
  if (district) addDistrict(district, { layout, has, building, stand, lane })
  return layout
}

export function runwayFits(r, size, entry = r.a) {
  return r.size >= size && dist(entry, r.b) + 1e-4 >= minRoll[size]
}
export function portalsFor(r, size, arrival) {
  return arrival
    ? r.exits.filter((p) => dist(p, r.a) + 0.0001 >= minRoll[size])
    : r.entries.filter((p) => runwayFits(r, size, p))
}
export function taxiRoute(
  plan,
  stand,
  strip,
  size,
  operation,
  { short = false, via = [], closed = [], blocked = [], avoid = [], intent } = {},
) {
  if (!stand || !strip || size > stand.size || strip.size < size) return null
  const inbound = operation === 'arrival'
  const portals = portalsFor(strip, size, inbound)
  const options = intent
    ? portals.filter((p) => dist(p, intent.portal) < 0.001)
    : inbound
      ? portals
      : short
        ? portals.slice().reverse()
        : portals
  for (const portal of options) {
    const path = route(plan.graph, inbound ? portal : stand.at, inbound ? stand.at : portal, {
      size,
      via,
      closed,
      blocked,
      avoid,
      stroke: intent ? [stand.at, ...intent.stroke, portal] : undefined,
    })
    if (path) return { ...path, portal }
  }
  return null
}
export function compileAirfield(raw) {
  const ids = new Set()
  const check = (id, test, problem) => {
    if (!test) throw Error(id + ': ' + problem)
  }
  const plan = { ...raw }
  // Stay on land the city keeps free of rivers and motorways. The property
  // boundary itself is negotiated later, against the blocks next door.
  const fits = (polygon) =>
    polygon.every(
      ([x, z]) => finite([x, z]) && x >= reach.x0 && x <= reach.x1 && z >= reach.z0 && z <= reach.z1,
    )
  check(
    'airfield',
    plan.runways.length && plan.terminals.length && plan.stands.length,
    'missing operating facilities',
  )
  for (const item of [
    ...raw.stands,
    ...raw.runways,
    ...raw.terminals,
    ...raw.facilities,
    ...raw.links,
  ]) {
    check(item.id, item.id && !ids.has(item.id), 'missing or duplicate airport ID')
    ids.add(item.id)
  }
  plan.runways = raw.runways.map((r) => {
    check(
      r.id,
      finite(r.a) &&
        finite(r.b) &&
        Number.isFinite(r.width) &&
        r.width > 0 &&
        [1, 2, 3].includes(r.size) &&
        runwayFits(r, r.size),
      'invalid strip or insufficient length',
    )
    check(r.id, r.entries.length && r.exits.length, 'missing airport access')
    const axis = unit(r.a, r.b),
      length = dist(r.a, r.b)
    const polygon = corridor(r.a, r.b, r.width, 0.48)
    for (const p of [...r.entries, ...r.exits])
      check(r.id, finite(p) && segmentDistance(p, p, r.a, r.b) < 0.0001, 'portal outside runway')
    check(
      r.id,
      r.entries.some((p) => runwayFits(r, r.size, p)),
      'no usable threshold for rated class',
    )
    check(
      r.id,
      r.exits.some((p) => dist(p, r.a) >= minRoll[r.size] - 0.001),
      'exit too early for rated class',
    )
    check(r.id, fits(polygon), 'runway outside airport land')
    return { ...r, axis, length, polygon, conflicts: [] }
  })
  for (const r of plan.runways) {
    for (const other of plan.runways) {
      if (other === r) continue
      if (overlap(r.polygon, other.polygon)) r.conflicts.push(other.id)
    }
  }
  plan.graph = compileTaxiways(raw.lanes, plan.runways)
  for (const edge of plan.graph.edges) {
    const width = [0, 0.62, 0.78, 0.92][edge.size]
    check(edge.lane, fits(corridor(edge.a, edge.b, width)), 'taxiway outside airport land')
  }
  const buildings = [...plan.terminals, ...plan.facilities]
  for (const [i, b] of buildings.entries()) {
    check(b.id, finite(b.at) && b.w > 0 && b.d > 0 && inside(b.at, b.polygon), 'invalid building')
    check(b.id, fits(b.polygon), 'building outside airport land')
    for (const other of buildings.slice(i + 1))
      check(b.id, !overlap(b.polygon, other.polygon), 'building intersects ' + other.id)
    for (const r of plan.runways) check(b.id, !overlap(b.polygon, r.polygon), 'building intersects ' + r.id)
    if (b.kind !== 'deice')
      for (const edge of plan.graph.edges) {
        if (edge.level === 0)
          check(b.id, !overSegment(b.polygon, edge.a, edge.b, 0.18), 'building on ' + edge.lane)
      }
  }
  for (const link of plan.links) {
    check(
      link.id,
      link.from !== link.to &&
        ['bridge', 'tunnel'].includes(link.mode) &&
        link.points.length >= 2 &&
        link.points.every(finite),
      'invalid passenger link',
    )
    for (const id of [link.from, link.to])
      check(
        link.id,
        plan.terminals.some((b) => b.id === id),
        'unknown terminal ' + id,
      )
  }
  for (const link of plan.links) {
    const from = plan.terminals.find((t) => t.id === link.from),
      to = plan.terminals.find((t) => t.id === link.to)
    check(
      link.id,
      inside(link.points[0], from.polygon) && inside(link.points.at(-1), to.polygon),
      'link misses terminal',
    )
    for (let i = 1; i < link.points.length; i++)
      check(link.id, fits([link.points[i - 1], link.points[i]]), 'passenger link outside land')
  }
  for (const [i, g] of plan.stands.entries()) {
    check(
      g.id,
      plan.terminals.some((b) => b.id === g.terminal),
      'missing terminal',
    )
    check(g.id, [1, 2, 3].includes(g.size) && finite(g.at), 'invalid stand')
    const clearance = [0, 0.46, 0.55, 0.63][g.size]
    check(g.id, fits(rect(...g.at, clearance * 2, clearance * 2)), 'stand outside airport')
    for (const other of plan.stands.slice(i + 1)) check(g.id, dist(g.at, other.at) > 1.35, 'stands overlap')
    for (const b of buildings) check(g.id, !overSegment(b.polygon, g.at, g.at, clearance), 'stand on ' + b.id)
    for (const r of plan.runways)
      check(g.id, !overSegment(r.polygon, g.at, g.at, clearance), 'stand on runway ' + r.id)
    for (const edge of plan.graph.edges) {
      if (edge.level || edge.lane === 'stand-' + g.id) continue
      check(g.id, pointDistance(g.at, edge.a, edge.b) > clearance + 0.31, 'stand obstructs ' + edge.lane)
    }
    check(
      g.id,
      plan.runways.some(
        (r) => taxiRoute(plan, g, r, g.size, 'arrival') && taxiRoute(plan, g, r, g.size, 'departure'),
      ),
      'no round trip for rated class',
    )
  }
  for (const r of plan.runways) {
    check(
      r.id,
      plan.stands.some(
        (g) => taxiRoute(plan, g, r, r.size, 'arrival') && taxiRoute(plan, g, r, r.size, 'departure'),
      ),
      'no compatible stand',
    )
  }
  return plan
}

// Cache compiled data locally. Only the seed and IDs go over the wire.
// Bound the cache for long-lived servers hosting many short party rooms.
const cache = new Map()
export function airfield(s) {
  const ids = history(s)
  const key = s.seed + '|' + ids.join(',')
  if (!cache.has(key)) {
    const plan = compileAirfield(designAirfield(s.seed, ids))
    plan.key = key
    if (cache.size >= 96) cache.delete(cache.keys().next().value)
    cache.set(key, plan)
  }
  return cache.get(key)
}
