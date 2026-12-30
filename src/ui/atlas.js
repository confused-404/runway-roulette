import { cameraVersion, screen } from '../render/scene.js'
import { airfield, onStrip } from '../airport/airfield.js'
import { masterPlan } from '../airport/planning.js'
import { difference } from '../geometry/shapes.js'
import { mix, intersections } from '../geometry/geometry.js'

export const layers = { field: 'Airfield', land: 'Land use', air: 'Airspace' }
const overlay = document.createElement('div')
overlay.id = 'atlas'
overlay.setAttribute('aria-hidden', 'true')
document.querySelector('#flights').before(overlay)
let cached
const coordinate = (point, y = 0) => screen(...point, y).map((x) => Math.round(x * 10) / 10)
const path = (points, y = 0) => 'M' + points.map((p) => coordinate(p, y).join(',')).join('L')
const count = (list, name, plural = 's') =>
  list.length + ' ' + name + (list.length === 1 ? '' : plural)
const colors = { 1: '#fffad8', 2: '#9df2cc', 3: '#94e3ff' }
function tag(at, text, kind = '', height = 0, bg = '') {
  const [left, top] = coordinate(at, height)
  return (
    '<span class="annotation ' +
    kind +
    '" style="left:' +
    left +
    'px;top:' +
    top +
    'px;' +
    (bg ? 'background:' + bg : '') +
    '">' +
    text +
    '</span>'
  )
}
function paint(master, layer, previous, live, letters) {
  const { plan, footprint, zones, tunnels, homes, obstacle, affected, sensitive, heightRisks, city } = master
  const gold = '#ffdd54',
    cyan = '#82fff3'
  let svg = '',
    labels = ''
  const shape = (d, stroke, width, fill = 'none', dash = '') => {
    svg +=
      '<path d="' +
      d +
      '" fill="' +
      fill +
      '" stroke="' +
      stroke +
      '" stroke-width="' +
      width +
      '" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="' +
      (dash || 'none') +
      '"/>'
  }
  const changed = (type, item) =>
    !!previous && JSON.stringify(previous.plan[type].find((p) => p.id === item.id)) !== JSON.stringify(item)
  if (layer === 'land') {
    for (const b of city.blocks) {
      const acquired = affected.includes(b)
      const hue = acquired
        ? '#ffba60'
        : b.residential
          ? '#71ecd3'
          : b.use === 'freight' || b.use === 'depot' || b.use === 'yard'
            ? '#bca5ff'
            : '#ccdfce'
      shape(path(b.boundary) + 'Z', hue, 1.3, hue + (acquired ? '69' : '2e'))
    }
    for (const plot of master.acquired) {
      shape(path(plot.polygon) + 'Z', '#ff7d60', 1.4, '#ff725878')
      shape(path([plot.polygon[0], plot.polygon[2]]), '#ffd2be', 1)
    }
    if (!live)
      for (const b of affected) {
        if (b.area > 9 && !footprint.owns(b.center)) labels += tag(b.center, b.use, 'land-label')
      }
    for (const { points } of master.detours) {
      shape(path(points), '#102f49', 6)
      shape(path(points), '#ffe27a', 3)
    }
    for (const tunnel of tunnels) {
      const d = path(tunnel.points)
      shape(d, '#102f49', 5)
      shape(d, '#ffbc65', 2.6, 'none', '6 6')
    }
  }
  if (layer === 'air') {
    for (const b of new Set([...heightRisks, ...sensitive])) {
      const hue = sensitive.includes(b) ? '#ff8967' : '#cfadff'
      shape(path(b.boundary) + 'Z', hue, 1.1, hue + '21')
    }
    for (const z of zones) {
      const hue = z.outbound ? '#ffda65' : '#62fff5'
      shape(path(z.polygon) + 'Z', hue, 1.8, hue + '5b', '9 3')
      shape(path([z.start, z.end]), hue, 1.6, 'none', '4 5')
    }
    for (const plot of master.exposedHomes) shape(path(plot.polygon) + 'Z', '#ff9268', 1.5, '#f9754c99')
    for (const plot of master.heightLimited) shape(path(plot.polygon) + 'Z', '#d7aeff', 1.8, '#ac75ed97')
    for (const [id, n] of Object.entries(letters ?? {})) {
      const building = master.exposedHomes.find((l) => l.blockId === id)
      if (building && n % 3) labels += tag(building.at, (n % 3) + '/3 reports', 'warning', 0.7)
    }
    for (const at of homes) {
      const [x, y] = coordinate(at)
      svg += '<circle cx="' + x + '" cy="' + y + '" r="7" stroke="#ff6354" stroke-width="2.5" fill="none"/>'
    }
  }
  if (layer !== 'field' || !live) {
    const edge = footprint.border.map((line) => path(line)).join('')
    shape(edge, '#073949a6', 4.5)
    shape(edge, cyan, 1.8)
  }
  if (previous) {
    for (const ring of difference(footprint.region, previous.footprint.region))
      shape(path(ring) + 'Z', gold, 2.2, '#ffcc302e', '6 6')
    for (const lane of plan.lanes) if (changed('lanes', lane)) shape(path(lane.points), gold, 3)
    for (const group of ['runways', 'facilities', 'terminals']) {
      for (const b of plan[group]) if (changed(group, b)) shape(path(b.polygon) + 'Z', gold, 3, '#ffcc3040')
    }
  }
  if (layer === 'field' && !live) {
    for (const t of plan.terminals) {
      const name =
        {
          T1: 'T1 · Main',
          T2: 'T2 · Satellite',
          T3: 'T3 · South',
          T4: 'T4 · Outer',
          TW: 'Remote',
          F1: 'Cargo',
          F2: 'Annex',
        }[t.id] || t.id
      labels += tag(t.at, name, changed('terminals', t) ? 'new' : '', 1)
    }
    for (const b of plan.facilities) {
      if (b.kind === 'tower') continue
      labels += tag(
        b.at,
        b.kind === 'deice' ? 'De-ice' : 'Hangar',
        changed('facilities', b) ? 'new' : '',
        0.4,
      )
    }
    for (const l of plan.links)
      shape(
        path(l.points, l.mode === 'bridge' ? 1.2 : 0),
        changed('links', l) ? gold : '#f4ffff',
        2.3,
        'none',
        l.mode === 'tunnel' ? '4 5' : '',
      )
    for (const g of plan.stands)
      labels += tag(g.at, g.id, 'stand-label', 0.2, changed('stands', g) ? gold : colors[g.size])
  }
  if (layer === 'field')
    for (const lane of plan.lanes.filter((l) => l.closed)) {
      labels += tag(mix(lane.points[0], lane.points.at(-1), 0.5), 'Closed', 'warning', 0.25)
    }
  if (layer !== 'land') {
    for (const [index, r] of plan.runways.entries()) {
      labels += tag(onStrip(r, 1.42), r.label, 'strip-label ' + (changed('runways', r) ? 'new' : ''), 0.28)
      for (const other of plan.runways.slice(index + 1)) {
        for (const point of intersections(r.a, r.b, other.a, other.b)) {
          const [x, y] = coordinate(point, 0.25)
          svg +=
            '<circle cx="' + x + '" cy="' + y + '" r="8" stroke="#ff7b57" stroke-width="2" fill="#ff704969"/>'
        }
      }
    }
  }
  if (layer === 'air' || (previous && !previous.obstacle)) {
    if (obstacle)
      labels += tag(
        obstacle.at,
        plan.runways[0].axis[0] < 0 ? 'Casino tower' : 'Tower · closed approach',
        'warning',
        4,
      )
  }
  if (homes.length && (layer === 'air' || (previous && !previous.homes.length))) {
    labels += tag(mix(homes[0], homes.at(-1), 0.5), 'Noise zone', 'warning')
  }
  return '<svg>' + svg + '</svg>' + labels
}
export function drawAtlas(state, layer, previous = null, live = false) {
  const key = layer
    ? [cameraVersion(), airfield(state).key, layer, previous?.plan.key, live, state.stats?.reports].join(';')
    : ''
  if (key === cached) return
  cached = key
  overlay.innerHTML = layer ? paint(masterPlan(state), layer, previous, live, state.letters) : ''
}
export function legend(master, layer) {
  const item = (color, text) => '<span><i style="background:' + color + '"></i>' + text + '</span>'
  if (layer === 'air')
    return (
      item('#62fff5', 'Arrival') +
      item('#ffda65', 'Departure') +
      item('#ff8967', master.exposedHomes.length + ' residential lots') +
      item('#cfadff', master.heightLimited.length + ' roof limits')
    )
  if (layer === 'land')
    return (
      item('#71ecd3', 'Residential') +
      item('#bca5ff', 'Industrial') +
      item('#ffba60', count(master.affected, 'affected block')) +
      item('#ff7d60', master.acquired.length + ' displaced') +
      item('#ffe27a', count(master.detours, 'realigned road')) +
      item('#ffbc65', count(master.tunnels, 'underpass', 'es'))
    )
  return (
    item(colors[1], 'Light') +
    item(colors[2], 'Medium') +
    item(colors[3], 'Heavy') +
    item('#ff7b57', 'Runway intersection')
  )
}
