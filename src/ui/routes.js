import { airfield, stripBy } from '../airport/airfield.js'
import {
  center,
  extend,
  finalTile,
  heading,
  joins,
  nearestTile,
  same,
  sideOf,
  tileAt,
  tiles,
} from '../game/airspace.js'
import { curve, facing, loop, position } from '../game/flight.js'
import { compatibleRunways, gateReason, gateTaken } from '../game/movement.js'
import { aheadOf, climbTile, lineReason } from '../game/steer.js'
import {
  entryAt,
  extendRoute,
  nodesOf,
  origins,
  groundAt,
  routeReason,
  standAt,
  stillAhead,
  taxiTrack,
} from '../game/taxiing.js'
import {
  depotReach,
  extendTruck,
  network,
  truckAt,
  truckNames,
  truckOrigins,
  truckReason,
} from '../game/trucks.js'
import { dist, pointDistance } from '../geometry/geometry.js'
import { ground, screen } from '../render/scene.js'
import { select, send } from './connection.js'
import { $ } from './dom.js'
import { gesture } from './duties.js'
import { openPanel } from './panels.js'
import { session, toast } from './session.js'
import { hideGrid, showGrid } from './sky.js'
import { play } from './sound.js'

// The line somebody is drawing right now, for a plane in the air, a plane on
// the ground or a truck. lines.js shows the lines that are already in use.
const sketch = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
sketch.id = 'sketch'
sketch.innerHTML =
  '<path class="outline"/><path class="line"/><path class="flow"/><circle class="end" r="9"/>'
$('flights').before(sketch)
const end = sketch.lastChild
function show(points = [], bad = false) {
  const d = points.length
    ? 'M' +
      points
        .map((q) =>
          screen(q[0], q[2], q[1])
            .map((n) => n.toFixed(1))
            .join(' '),
        )
        .join(' L')
    : ''
  for (const el of sketch.querySelectorAll('path')) el.setAttribute('d', d)
  sketch.classList.toggle('blocked', bad)
  end.style.display = points.length ? '' : 'none'
  if (!points.length) return
  const q = points.at(-1),
    [x, y] = screen(q[0], q[2], q[1])
  end.setAttribute('cx', x)
  end.setAttribute('cy', y)
}
show()
let dragged = null
export const dragging = () => dragged
const flat = (points) => points.map(([x, z]) => [x, 0.3, z])
const find = (id) =>
  session.state?.planes.find((p) => p.id === id) ?? session.state?.trucks.find((t) => t.id === id)

// Each kind of drawing keeps a path, and answers for a place of the pointer:
//   { points, reason, advice, order }  with the order to send on release
function airLine(id, planned) {
  let path
  return ([px, py]) => {
    const s = session.state,
      p = find(id),
      plan = airfield(s)
    if (!p) return null
    const at = ground(px, py, loop.height)
    const strips = p.out ? [] : compatibleRunways(plan, p)
    // Before takeoff the line begins where the flight will turn up.
    const from = planned ? center(climbTile(stripBy(plan, p.entry?.runway ?? p.runway))) : null
    if (!path) {
      const [x, , z] = from ? [from[0], 0, from[1]] : position(p)
      path = [nearestTile([x, z])]
    }
    if (!planned) path = aheadOf(p, path)
    // Pointing at a runway means the tile in front of it.
    const over = strips.find((r) => pointDistance(ground(px, py), r.a, r.b) < r.width / 2 + 0.2)
    const before = path.at(-1)
    path = extend(s, path, over ? finalTile(over) : tileAt(at))
    const last = path.at(-1)
    if (!same(before, last)) play('snap')
    const strip = strips.find((r) => same(finalTile(r), last)),
      lands = strip && (path.length < 2 || joins(strip, heading(path.at(-2), last)))
    const reason = lineReason(s, p, path, lands ? strip : null)
    const leave = p.out && sideOf(last) === p.side ? p.side : undefined
    const next = {
      ...p,
      state: lands ? 'Landing' : 'Flying',
      field: lands ? strip : p.field,
      start: from ? [from[0], loop.height, from[1]] : position(p),
      heading: from ? (p.field ?? plan.runways[0]).axis : facing(p),
      tiles: path,
      leave,
      age: 0,
    }
    showGrid({
      at,
      path,
      runways: strips.map((r) => ({ ...r, chosen: r === strip && lands })),
      exits: p.out ? tiles.filter((tile) => sideOf(tile) === p.side) : [],
      clash: reason ? last : null,
    })
    return {
      points: curve(next)
        .getSpacedPoints(12 + path.length * 8)
        .map((v) => v.toArray()),
      reason,
      advice: lands
        ? 'Release to land on ' + strip.label
        : strip
          ? 'Come in the way the runway points · Release to circle here'
          : leave
            ? 'Release to leave by the ' + leave
            : 'Release to circle here',
      order: ['fly', { path, ...(lands ? { runway: strip.id } : {}) }],
    }
  }
}
function groundLine(id) {
  let path = []
  return ([px, py]) => {
    const s = session.state,
      old = find(id),
      plan = airfield(s)
    if (!old) return null
    nodesOf(plan.graph)
    const p = old.state === 'At gate' ? { ...old, out: true } : old
    // The plane may have moved on since the drag began.
    const starts = origins(plan.graph, groundAt(p))
    path = stillAhead(path, starts)
    if (path.length && !starts.includes(path[0])) path = []
    const before = path.at(-1)
    const at = ground(px, py, 0.3)
    path = extendRoute(plan, p, path, at)
    // Pointing at a gate that the line cannot lead to: say why.
    const aim = !p.out && plan.stands.find((g) => dist(g.at, at) < 1.2)
    if (aim && !(path.length && standAt(plan, path.at(-1).at) === aim)) {
      const [x, z] = groundAt(p)
      return {
        points: flat([[x, z], ...path.map((n) => n.at)]),
        reason: gateReason(s, p, aim) || 'Taxiway too narrow for this flight',
      }
    }
    if (!path.length) return { points: [], advice: 'Draw along the taxiways' }
    const last = path.at(-1)
    if (before !== last) play('snap')
    const list = path.map((n) => n.index),
      gate = standAt(plan, last.at),
      strip = p.out && entryAt(plan, last.at)
    const reason = routeReason(s, p, list)
    const track = reason === 'Invalid taxi route' ? path.map((n) => n.at) : taxiTrack(s, p, list).track
    return {
      points: flat(track),
      reason,
      advice: gate
        ? 'Release for gate ' + gate.id
        : strip
          ? 'Release for runway ' + strip.label
          : 'Release to stop here',
      order: ['taxi', { nodes: list }],
    }
  }
}
function truckLine(id) {
  let path = []
  return ([px, py]) => {
    const s = session.state,
      t = find(id),
      plan = airfield(s),
      net = network(plan)
    if (!t) return null
    const starts = truckOrigins(net, t)
    path = stillAhead(path, starts)
    if (path.length && !starts.includes(path[0])) path = []
    const before = path.at(-1)
    path = extendTruck(plan, t, path, ground(px, py, 0.3))
    if (!path.length) return { points: [], advice: 'Draw along the roads and taxiways' }
    const last = path.at(-1)
    if (before !== last) play('snap')
    const list = path.map((n) => n.index)
    const bay = [...net.bays].find(([, at]) => dist(at, last.at) < 0.05)
    return {
      points: flat([truckAt(t).at, ...path.map((n) => n.at)]),
      reason: truckReason(s, t, list),
      advice:
        truckNames[t.kind] +
        ' truck · ' +
        (bay
          ? 'Release for gate ' + bay[0]
          : dist(last.at, net.depot) < depotReach
            ? 'Release to refill'
            : 'Release to stop here'),
      order: ['drive', { nodes: list }],
    }
  }
}
// Ramp picks a gate by dropping a line on it.
function gateLine(id) {
  return ([px, py]) => {
    const s = session.state,
      p = find(id),
      at = ground(px, py, 0.3)
    if (!p) return null
    const [gate] = airfield(s).stands.toSorted((a, b) => dist(a.at, at) - dist(b.at, at))
    const [x, y, z] = position(p)
    if (dist(gate.at, at) > 2)
      return {
        points: [
          [x, y, z],
          [at[0], 0.3, at[1]],
        ],
        advice: 'Drag to a gate',
      }
    const reason = gateReason(s, p, gate)
    return {
      points: [[x, y, z], ...flat([gate.at])],
      reason,
      advice: gateTaken(s, gate.id)
        ? 'Gate ' + gate.id + ' is still taken · Release to use it next'
        : 'Release for gate ' + gate.id,
      order: ['gate', gate.id],
    }
  }
}
const kinds = {
  air: (id) => airLine(id, false),
  plan: (id) => airLine(id, true),
  taxi: groundLine,
  truck: truckLine,
  gate: gateLine,
}
// Start a drag from a plane's label, its loop or a truck.
export function beginRoute(e, id) {
  const s = session.state,
    p = s && find(id)
  if (!p || e.button !== 0 || s.phase !== 'live' || dragged) return
  const kind = gesture(s, p)
  if (!kind) return
  const from = [e.clientX, e.clientY],
    el = e.currentTarget
  let last = from,
    line,
    now
  const draw = () => {
    now = line(last)
    if (!now) return
    show(now.points, !!now.reason)
    session.advice = now.reason || now.advice
  }
  const move = (ev) => {
    last = [ev.clientX, ev.clientY]
    if (!line) {
      if (Math.hypot(last[0] - from[0], last[1] - from[1]) < 7) return
      line = kinds[kind](id)
      dragged = id
      select(id)
    }
    draw()
  }
  // The plane moves while the pointer rests.
  const timer = setInterval(() => line && draw(), 100)
  const stop = (ev) => {
    clearInterval(timer)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', stop)
    window.removeEventListener('pointercancel', stop)
    dragged = null
    session.advice = ''
    hideGrid()
    show()
    if (!line) return
    if (el?.classList) el.dragEnd = performance.now()
    if (ev.type === 'pointercancel' || openPanel()) return
    if (now?.reason && !now.order) {
      toast(now.reason)
      play('denied')
    }
    if (!now?.order) return
    send(now.order[0], id, now.order[1])
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', stop)
  window.addEventListener('pointercancel', stop)
}
// A loop on the map is a handle for the plane that flies it.
document.addEventListener('pointerdown', (e) => {
  const id = e.target.dataset?.loop
  if (!id || e.button !== 0) return
  select(id)
  beginRoute(e, id)
})
