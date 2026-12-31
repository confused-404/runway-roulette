import { airfield } from '../airport/airfield.js'
import { along } from '../geometry/geometry.js'
import { warnings } from '../game/collisions.js'
import { position, progress, rollout } from '../game/flight.js'
import { types } from '../game/game.js'
import { arrived } from '../game/planes.js'
import { cameraVersion, screen } from '../render/scene.js'
import { $, placeOverlay } from './dom.js'
import { session } from './session.js'

// The lines everybody's planes and trucks are following, and where two of them
// are about to meet.
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
svg.id = 'lines'
$('flights').before(svg)
const labels = new Map()
let paths = [],
  alarms = [],
  version = -1
export const alarmed = () => alarms
const seconds = 0.4
function route(p) {
  if (['Flying', 'Landing', 'Going around'].includes(p.state)) {
    const end = p.state === 'Landing' ? p.flight + rollout : p.leave ? p.flight : (p.duration ?? p.flight)
    const out = []
    for (let t = 0; t < end - p.age; t += seconds) out.push(position(p, t))
    if (end > p.age) out.push(position(p, end - p.age))
    return out
  }
  if (p.state === 'Taxiing' && !arrived(p)) return remaining(p.track, progress(p, p.age))
  return []
}
// What is left of a track, corner by corner.
function remaining(track, done) {
  const n = 28
  return Array.from({ length: n + 1 }, (_, i) => {
    const [x, z] = along(track, done + ((1 - done) * i) / n)
    return [x, 0.3, z]
  })
}
function label(key, world, text, kind) {
  let el = labels.get(key)
  if (!el) {
    el = document.createElement('div')
    $('flights').before(el)
    labels.set(key, el)
  }
  el.className = 'mark ' + kind
  if (el.textContent !== text) el.textContent = text
  el.world = world
}
export function updateLines(s) {
  paths = []
  for (const p of s.planes) {
    const points = route(p)
    if (points.length > 1)
      paths.push({
        points,
        color: types[p.kind][1],
        kind: (p.id === session.selected ? 'mine' : '') + (p.stop || p.stuck ? ' still' : ''),
      })
  }
  for (const t of s.trucks)
    if (t.track && !t.job)
      paths.push({
        points: t.track
          .slice(
            Math.max(
              1,
              t.times.findIndex((n) => n > t.age),
            ),
          )
          .map(([x, z]) => [x, 0.3, z]),
        color: '#ffe066',
        kind: 'road' + (t.id === session.selected ? ' mine' : ''),
      })
  alarms = s.phase === 'live' ? warnings(s) : []
  const used = new Set()
  for (const { ids, at, time, crash } of alarms) {
    const key = ids.join()
    used.add(key)
    const [x, y, z] = at
    label(
      key,
      [x, z, y],
      (crash ? '✕ Crash' : '✕ Bump') + ' in ' + Math.ceil(time) + 's',
      crash ? 'crash' : 'bump',
    )
  }
  for (const w of s.wrecks) {
    const key = 'wreck' + w.at
    used.add(key)
    label(key, [...w.at, 0.3], 'Wreck · ' + Math.ceil(w.left) + 's', 'bump')
  }
  for (const r of s.phase === 'live' ? airfield(s).runways : []) {
    const wake = s.wakes[r.id],
      rest = s.rest[r.id]
    if (!(wake > 0 || rest > 0)) continue
    const key = 'runway' + r.id
    used.add(key)
    const text = wake > 0 ? 'Wake · ' + Math.ceil(wake) : 'Closed · ' + Math.ceil(rest)
    label(key, [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, 0.3], text + 's', wake > 0 ? 'wake' : 'bump')
  }
  for (const [key, el] of labels)
    if (!used.has(key)) {
      el.remove()
      labels.delete(key)
    }
  version = -1
}
export function placeLines() {
  labels.forEach(placeOverlay)
  if (version === cameraVersion()) return
  version = cameraVersion()
  const at = (q) =>
    screen(q[0], q[2], q[1])
      .map((n) => n.toFixed(1))
      .join(' ')
  svg.innerHTML =
    paths
      .map(
        ({ points, color, kind }) =>
          '<path class="' + kind + '" style="stroke:' + color + '" d="M' + points.map(at).join(' L') + '"/>',
      )
      .join('') +
    alarms
      .map(({ at: q, crash }) => {
        const [x, y] = screen(q[0], q[2], q[1])
        return '<circle class="' + (crash ? 'crash' : 'bump') + '" cx="' + x + '" cy="' + y + '" r="22"/>'
      })
      .join('')
}
