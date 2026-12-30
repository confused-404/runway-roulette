import { masterPlan } from '../airport/planning.js'
import { dist, dot, sub, unit } from '../geometry/geometry.js'

// A coarse hexagonal grid over the map. Players and autocomplete choose tiles
// and the aircraft flies a smooth curve through their centers. A tile is
// [q, r] in axial coordinates. docs/GAMEPLAY.md explains the numbers.
export const spacing = 5.4
const rise = (spacing * Math.sqrt(3)) / 2
export const directions = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
]
export const center = ([q, r]) => [spacing * (q + r / 2), rise * r]
export const same = (a, b) => a[0] === b[0] && a[1] === b[1]
export const keyOf = ([q, r]) => q + ',' + r
export const step = ([q, r], d) => [q + directions[d][0], r + directions[d][1]]
export function tileAt([x, z]) {
  const r = z / rise,
    q = x / spacing - r / 2
  let a = Math.round(q),
    b = Math.round(r)
  const c = Math.round(-q - r)
  const da = Math.abs(a - q),
    db = Math.abs(b - r),
    dc = Math.abs(c + q + r)
  if (da > db && da > dc) a = -b - c
  else if (db > dc) b = -a - c
  return [a || 0, b || 0]
}
// Which of the six directions leads from one tile to a neighbor, or -1.
export const heading = (a, b) => directions.findIndex((_, d) => same(step(a, d), b))
export const turn = (a, b) => Math.min((a - b + 6) % 6, (b - a + 6) % 6)

const board = []
for (let r = -4; r <= 4; r++)
  for (let q = -12; q <= 12; q++) if (Math.abs(center([q, r])[0]) <= 38) board.push([q, r])
export const tiles = board
const onBoard = new Set(board.map(keyOf))
export const inBounds = (tile) => onBoard.has(keyOf(tile))
const nearest = (list, at) =>
  list.reduce((best, tile) => (dist(center(tile), at) < dist(center(best), at) ? tile : best), list[0])

export const nearestTile = (at) => nearest(board, at)

// The tile a flight must pass last: the one nearest the runway's landing slope.
// Being off to the side is worse than being a little early or late.
export function finalTile(field) {
  const slope = (tile) => {
    const [x, z] = sub(center(tile), field.a)
    const along = -(x * field.axis[0] + z * field.axis[1]),
      aside = Math.abs(x * field.axis[1] - z * field.axis[0])
    return Math.abs(along - 7) + 1.6 * aside
  }
  return board.reduce((best, tile) => (slope(tile) < slope(best) ? tile : best), board[0])
}
const unitTo = (d) => unit([0, 0], center(directions[d]))
export const joins = (field, d) => dot(unitTo(d), field.axis) > 0.02

// Tiles taken by a building. No route or hold may use them.
export function walled(s, tile) {
  const { obstacle } = masterPlan(s)
  return !!obstacle && dist(center(tile), obstacle.at) < 3.4
}
// Is this a line a player may draw? Neighboring tiles, gentle turns, no walls.
export function drawable(s, path) {
  return path.every((tile, i) => {
    if (!inBounds(tile) || walled(s, tile)) return false
    if (!i) return true
    const d = heading(path[i - 1], tile)
    return d >= 0 && (i < 2 || turn(d, heading(path[i - 2], path[i - 1])) <= 1)
  })
}
// The shortest legal way on from a drawn line (or from the aircraft) to a goal.
// It avoids buildings and nothing else: other traffic is the crew's problem.
function search(s, path, goal, reached, facing) {
  const start = path.at(-1)
  const lead = path.length > 1 ? heading(path.at(-2), start) : -1
  const id = (tile, d) => keyOf(tile) + ':' + d
  const best = new Map([[id(start, lead), 0]]),
    from = new Map(),
    frontier = [{ tile: start, d: lead, cost: 0 }]
  while (frontier.length) {
    let i = 0
    for (let j = 1; j < frontier.length; j++) if (frontier[j].cost < frontier[i].cost) i = j
    const [node] = frontier.splice(i, 1)
    if (node.cost > best.get(id(node.tile, node.d))) continue
    if (reached(node.tile, node.d)) {
      const out = []
      for (let n = node; n; n = from.get(id(n.tile, n.d))) out.push(n.tile)
      return [...path.slice(0, -1), ...out.reverse()]
    }
    for (let d = 0; d < 6; d++) {
      if (node.d >= 0 && turn(d, node.d) > 1) continue
      const tile = step(node.tile, d)
      if (!inBounds(tile) || walled(s, tile)) continue
      const bend = node.d >= 0 ? turn(d, node.d) * 0.12 : facing ? 0.35 * (1 - dot(unitTo(d), facing)) : 0
      const cost = node.cost + 1 + bend + 0.002 * dist(center(tile), center(goal))
      if (cost >= (best.get(id(tile, d)) ?? Infinity) - 1e-9) continue
      best.set(id(tile, d), cost)
      from.set(id(tile, d), node)
      frontier.push({ tile, d, cost })
    }
  }
  return null
}
// A whole approach, ending on the runway's own tile. Players draw theirs, so
// this only helps the scripted dispatcher.
export function complete(s, field, at, drawn = [], facing) {
  const path = drawn.length ? drawn : [nearest(board, at)]
  const goal = finalTile(field)
  return search(s, path, goal, (tile, d) => same(tile, goal) && d >= 0 && joins(field, d), facing)
}
// The way out of the map on one side, for the same dispatcher.
export function wayOut(s, at, side, facing) {
  const goal = nearest(
    board.filter((tile) => sideOf(tile) === side),
    at,
  )
  return search(s, [nearest(board, at)], goal, (tile) => sideOf(tile) === side, facing)
}
// Extend a drawn line toward the pointer, or shorten it when dragged back.
export function extend(s, path, tile) {
  if (!inBounds(tile)) return path
  const seen = path.findIndex((q) => same(q, tile))
  if (seen >= 0) return path.slice(0, seen + 1)
  if (walled(s, tile)) return path
  const next = search(s, path, tile, (q) => same(q, tile))
  // A detour of many tiles is never what the pointer meant.
  return next && next.length - path.length <= 4 && next.length <= 30 ? next : path
}

// Storms drift one tile at a time along a straight line.
export const stormPace = 9
const stormLife = 13 * stormPace
export function brew(seed, shift) {
  const n = (seed * 7 + shift * 13) >>> 0,
    east = n % 2 === 0
  const r = (n % 7) - 3
  const edge = board.filter((tile) => tile[1] === r)
  return { tile: east ? edge[0] : edge.at(-1), d: east ? 0 : 3, age: 0 }
}
export function stormTiles(s, wait = 0) {
  const storm = s.storm
  if (!storm || storm.age + wait >= stormLife || storm.age + wait < 0) return []
  let at = storm.tile
  for (let i = Math.floor((storm.age + wait) / stormPace); i > 0; i--) at = step(at, storm.d)
  return [at, ...directions.map((_, d) => step(at, d))]
}
export const stormOver = (s) => !s.storm || s.storm.age >= stormLife

// Where a line may end in a loop: inside the map, clear of the panels at the
// top and bottom of the screen, and not inside a building. Another flight in the
// same place is not a reason to refuse. It is the crew's problem.
export function holdReason(s, tile) {
  const [x, z] = center(tile)
  if (!inBounds(tile) || Math.abs(x) > 33 || Math.abs(z) > 15) return 'Hold inside the map'
  return walled(s, tile) ? 'Tower in the way' : ''
}
export const loops = (p) => ['Inbound', 'Holding', 'Going around', 'Flying'].includes(p.state) && !p.leave
// The nearest loop that nobody uses or is flying to.
export function nearestHold(s, p, at, distant = false) {
  const open = board.filter((tile) => {
    const [x, z] = center(tile)
    if (distant && Math.abs(x) < 21 && Math.abs(z) < 13) return false
    if (Math.abs(z) > 12 && Math.abs(x) < 13) return false
    return (
      !holdReason(s, tile) && !s.planes.some((q) => q !== p && q.orbit && loops(q) && same(q.orbit, tile))
    )
  })
  return open.length ? nearest(open, at) : null
}

// The last tiles of the map on each side, where departures leave it.
export function sideOf(tile) {
  const [x] = center(tile)
  if (tile[1] === -4) return 'north'
  if (tile[1] === 4) return 'south'
  return x > 32 ? 'east' : x < -32 ? 'west' : ''
}
