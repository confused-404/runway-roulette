import { proposal, terminalRoad } from '../airport/planning.js'
import { projects } from '../airport/projects.js'
import { airfield, onStrip } from '../airport/airfield.js'

const points = (ps) => ps.map((p) => p.map((n) => +n.toFixed(2)).join(',')).join(' ')
const poly = (ps, color) => '<polygon points="' + points(ps) + '" fill="' + color + '"/>'
const trace = (ps, width, color, dash = '') =>
  '<polyline points="' +
  points(ps) +
  '" fill="none" stroke="' +
  color +
  '" stroke-width="' +
  width +
  '" stroke-dasharray="' +
  dash +
  '"/>'
const dot = ([x, z], r, c) => '<circle cx="' + x + '" cy="' + z + '" r="' + r + '" fill="' + c + '"/>'
const gold = '#ffd164',
  teal = '#86ddd0',
  steel = '#527286'

export function diagram(after, before = null) {
  const p = after.plan,
    base = before?.plan
  const changed = (key, item) => {
    if (!base) return false
    const old = base[key].find((other) => other.id === item.id)
    return !old || JSON.stringify(item) !== JSON.stringify(old)
  }
  let art = ''
  const extra = before ? before.footprint.region : after.footprint.region
  for (const { points: bend } of after.detours) art += trace(bend, 0.5, '#6f8a93')
  art += poly(after.footprint.region[0], before ? '#5a7a55' : '#234854') + poly(extra[0], '#234854')
  for (const lane of p.lanes)
    art += trace(
      lane.points,
      lane.spur ? 0.18 : 0.36,
      lane.closed ? '#ff765c' : changed('lanes', lane) ? gold : '#87a0ac',
    )
  for (const r of p.runways) {
    const revised = !base
      ? false
      : !base.runways.some((q) => r.id === q.id && r.length === q.length && r.axis[0] === q.axis[0])
    art +=
      poly(r.polygon, revised ? gold : steel) +
      trace([r.a, r.b], 0.11, revised ? '#473518' : '#eaf4eb', '.7 .44')
    art += poly(
      [onStrip(r, 2), onStrip(r, 0.59, -r.width * 0.32), onStrip(r, 0.59, r.width * 0.32)],
      revised ? '#473518' : '#96fff1',
    )
  }
  for (const k of ['terminals', 'facilities'])
    for (const b of p[k]) art += poly(b.polygon, changed(k, b) ? gold : '#e4f0eb')
  for (const l of p.links) art += trace(l.points, 0.29, changed('links', l) ? gold : teal, '.46 .29')
  for (const g of p.stands) art += dot(g.at, 0.3 + 0.11 * g.size, changed('stands', g) ? gold : teal)
  // City deals happen beyond the fence, so draw the part that changes.
  const civic = []
  if (p.projects.includes('boulevard')) {
    const road = after.streets
      .find((a) => a.id === terminalRoad(after.city))
      .path.filter((q) => Math.abs(q[0]) < 13)
    const fresh = base && !base.projects.includes('boulevard')
    art += trace(road, 1.42, fresh ? gold : '#6f8a93') + trace(road, 0.14, '#234854')
    civic.push(...road)
  }
  const hall = after.city.blocks.find((b) => b.use === 'convention')
  if (hall) {
    const fresh = base && !base.projects.includes('convention')
    art += poly(hall.boundary, fresh ? '#5a7a55' : '#35566a')
    for (const { plot } of after.buildings)
      if (plot.blockId === hall.id) art += poly(plot.polygon, fresh ? gold : '#e4f0eb')
    civic.push(...hall.boundary)
  }
  if (after.obstacle) {
    const [x, z] = after.obstacle.at
    art +=
      trace(
        [
          [x - 1, z - 1],
          [x + 1, z + 1],
        ],
        0.48,
        '#ff846d',
      ) +
      trace(
        [
          [x + 1, z - 1],
          [x - 1, z + 1],
        ],
        0.48,
        '#ff846d',
      )
  }
  if (p.projects.includes('council'))
    for (const plot of after.exposedHomes) art += dot(plot.at, 0.39, '#ff9676')
  for (const home of after.homes) art += dot(home, 0.42, '#ff9b86')
  const area = [...civic, ...after.footprint.region[0], ...after.homes]
  if (after.obstacle) area.push(after.obstacle.at)
  const xs = area.map((a) => a[0]),
    zs = area.map((a) => a[1])
  const x = Math.min(...xs) - 2,
    z = Math.min(...zs) - 2
  return (
    '<svg class="plan" viewBox="' +
    [x, z, Math.max(...xs) - x + 2, Math.max(...zs) - z + 2].join(' ') +
    '">' +
    art +
    '</svg>'
  )
}

export function describeChange(change) {
  const parts = []
  for (const [items, noun] of [
    [change.parcels, 'block'],
    [change.homes, 'home'],
    [change.exposedHomes, 'new overflight'],
    [change.reduced, 'roof limit'],
    [change.detours, 'road'],
    [change.tunnels, 'underpass'],
  ]) {
    const n = Array.isArray(items) ? items.length : items
    if (n)
      parts.push(
        n +
          ' ' +
          noun +
          (n === 1 ? '' : noun === 'underpass' ? 'es' : 's') +
          (noun === 'home' ? ' displaced' : noun === 'road' ? ' realigned' : ''),
      )
  }
  return parts.join(' · ')
}
export function voteCard(state, id) {
  const { before, after, change } = proposal(state, id)
  const item = projects[id]
  const cost =
    id === 'casino' && after.plan.runways[0].axis[0] < 0
      ? 'The tower occupies the west approach. Your arrivals use the river.'
      : id === 'casino'
        ? 'The ' + (after.city.side > 0 ? 'south' : 'north') + ' approach to 09 closes.'
        : item.cost
  return (
    '<button id="' +
    id +
    '" aria-pressed="false"><span class="project-label">' +
    item.group +
    '</span><b>' +
    item.name +
    '</b>' +
    diagram(after, before) +
    '<small>' +
    item.benefit +
    '</small><small class="trade">' +
    cost +
    '</small>' +
    '<span class="impact">' +
    (describeChange(change) || 'Inside existing boundaries') +
    '</span></button>'
  )
}
export function recap(state) {
  const { stats } = state,
    p = airfield(state)
  return (
    '<div class="summary">' +
    [
      ['Landings', stats.landed],
      ['Departures', stats.launched],
      ['Diversions', stats.diverted],
      ['Go-arounds', stats.waveOffs ?? 0],
      ['Fuel losses', stats.lost],
      ['De-iced', stats.treated],
      ['Noise fines', stats.fines],
      ['Reports', stats.reports ?? 0],
      ['Quiet bonuses', stats.quiet ?? 0],
      ...(stats.rush ? [['Rush launches', stats.rush]] : []),
    ]
      .map(([name, value]) => '<div><b>' + value + '</b>' + name + '</div>')
      .join('') +
    '</div>' +
    '<p>' +
    p.runways.length +
    ' runway' +
    (p.runways.length === 1 ? '' : 's') +
    ' · ' +
    p.stands.length +
    ' gates' +
    (p.projects.length ? ' · ' + p.projects.map((id) => projects[id].name).join(', ') : '') +
    '</p>'
  )
}
