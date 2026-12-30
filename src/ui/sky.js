import { center, finalTile, keyOf, loops, same, stormPace, stormTiles, tiles } from '../game/airspace.js'
import { loop } from '../game/flight.js'
import { types } from '../game/game.js'
import { cameraVersion, screen } from '../render/scene.js'
import { $ } from './dom.js'

// Everything drawn on the airspace grid: tiles during a drag, holding loops
// and storms. The camera has no perspective, so one matrix places it all.
const height = loop.height
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
svg.id = 'sky'
svg.innerHTML = '<g class="world"><g class="storm"/><g class="grid"/><g class="loops"/></g>'
$('flights').before(svg)
const [storm, grid, rings] = svg.firstChild.children
const size = center([1, 0])[0] / Math.sqrt(3)
function hexagon(tile, shrink = 0.94) {
  const [x, z] = center(tile)
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 3
    return (x + size * shrink * Math.cos(a)).toFixed(2) + ',' + (z + size * shrink * Math.sin(a)).toFixed(2)
  }).join(' ')
}
const hex = (tile, kind) => '<polygon class="' + kind + '" points="' + hexagon(tile) + '"/>'
let version = -1,
  shown = ''
export function placeSky() {
  if (version === cameraVersion()) return
  version = cameraVersion()
  const o = screen(0, 0, height),
    x = screen(1, 0, height),
    z = screen(0, 1, height)
  svg.firstChild.setAttribute(
    'transform',
    'matrix(' + [x[0] - o[0], x[1] - o[1], z[0] - o[0], z[1] - o[1], ...o].join(' ') + ')',
  )
}
// Holding loops can be grabbed. routes.js listens for data-loop.
export function updateSky(s, selected) {
  let art = ''
  for (const p of s.planes) {
    if (!loops(p) || !p.orbit) continue
    const [x, z] = center(p.orbit)
    art +=
      '<circle data-loop="' +
      p.id +
      '" class="loop' +
      (p.id === selected ? ' mine' : '') +
      (p.fresh ? ' fresh' : '') +
      '" cx="' +
      x.toFixed(2) +
      '" cy="' +
      z.toFixed(2) +
      '" r="' +
      loop.radius +
      '" style="stroke:' +
      types[p.kind][1] +
      '"><title>' +
      p.id +
      (p.fresh ? ' · Nobody can hit it until you move it' : '') +
      ' · Drag to draw its line</title></circle>'
  }
  if (art !== shown) rings.innerHTML = shown = art
  const now = stormTiles(s),
    next = now.length ? stormTiles(s, stormPace) : []
  let clouds =
    now.map((tile) => hex(tile, 'wet')).join('') +
    next
      .filter((tile) => !now.some((q) => same(q, tile)))
      .map((tile) => hex(tile, 'soon'))
      .join('')
  if (s.strike) clouds += hex(s.strike.tile, 'strike')
  if (storm.dataset.art !== clouds) storm.innerHTML = storm.dataset.art = clouds
}
export function showGrid({ at, path, runways, exits = [], clash }) {
  const near = tiles.filter((tile) => {
    const [x, z] = center(tile)
    return Math.hypot(x - at[0], z - at[1]) < 13
  })
  const drawn = new Set(path.map(keyOf))
  let art = near.map((tile) => hex(tile, drawn.has(keyOf(tile)) ? 'tile drawn' : 'tile')).join('')
  for (const r of runways) art += hex(finalTile(r), 'tile final' + (r.chosen ? ' chosen' : ''))
  for (const tile of exits) art += hex(tile, 'tile final')
  if (clash) art += hex(clash, 'tile clash')
  grid.innerHTML = art
}
export const hideGrid = () => {
  grid.innerHTML = ''
}
