import { center, inBounds, same, tiles } from './airspace.js'
import { luck, roll } from './chance.js'
import { elapsed } from './cards/tools.js'
import { hasEvent } from './effects.js'

// Events that put something on the map. All of them move on a timetable.
export const balloonPace = 12
export function balloonTiles(s, wait = 0) {
  if (!hasEvent(s, 'balloons') || s.time - wait <= 0) return []
  const n = Math.max(0, Math.floor((elapsed(s) + wait) / balloonPace))
  return [-2, 0, 2].map((r, i) => {
    const row = tiles.filter((tile) => tile[1] === r && Math.abs(center(tile)[0]) < 36)
    const start = Math.floor(roll(luck(s), 'balloon', s.shift, i) * row.length)
    const way = i % 2 ? -1 : 1
    return row[(((start + way * n) % row.length) + row.length) % row.length]
  })
}
// The herd crosses for 8 of every 25 seconds, from 15 seconds into the shift.
const herd = { every: 25, from: 15, lasts: 8 }
export function cattle(s) {
  if (!hasEvent(s, 'cattle')) return []
  const out = []
  for (let n = 0; ; n++) {
    const at = herd.from + n * herd.every
    if (at + herd.lasts > (s.length ?? 105)) break
    out.push({ start: at - elapsed(s), end: at + herd.lasts - elapsed(s), n })
  }
  // In seconds from now, soonest first.
  return out.filter((w) => w.end > 0)
}
export const crossing = (s) => cattle(s).some((w) => w.start <= 0)
export const bounces = (s, id) => hasEvent(s, 'bouncy') && roll(luck(s), 'bounce', id) < 1 / 3
// A balloon that a plane flew into is gone until it would have moved on.
export function popped(s, tile) {
  const i = balloonTiles(s).findIndex((q) => same(q, tile))
  if (i < 0) return false
  const key = i + ':' + Math.floor(elapsed(s) / balloonPace)
  if (s.now.popped?.includes(key)) return false
  ;(s.now.popped ??= []).push(key)
  return true
}

// The visitor announces a hold, waits, then takes whoever still circles there.
export const ufoWarning = 7
const ufoRest = 14
export function visit(s, dt) {
  if (!hasEvent(s, 'ufo')) {
    delete s.ufo
    return null
  }
  s.ufo ??= { at: tiles[0], wait: 8 }
  const u = s.ufo
  u.wait -= dt
  if (u.wait > 0) return null
  if (!u.target) {
    const holds = s.planes.filter((p) => p.state === 'Holding' && !p.out)
    if (!holds.length) {
      u.wait = 2
      return null
    }
    const n = Math.floor(roll(luck(s), 'ufo', s.shift, Math.round(s.time)) * holds.length)
    u.target = holds[n].orbit
    u.wait = ufoWarning
    return null
  }
  const victim = s.planes.find((p) => p.state === 'Holding' && same(p.orbit, u.target))
  u.at = u.target
  delete u.target
  u.wait = ufoRest
  return victim ?? null
}
// Somewhere else entirely, for a returned flight to look for a hold.
export function elsewhere(s, tile) {
  const far = tiles.filter((t) => inBounds(t) && Math.abs(center(t)[0] - center(tile)[0]) > 14)
  return center(far[Math.floor(roll(luck(s), 'return', s.shift, Math.round(s.time)) * far.length)])
}

// Meteors aim for occupied holds, and give a few seconds of warning.
const meteorWarning = 6
export function meteor(s, dt) {
  if (!hasEvent(s, 'meteors')) {
    delete s.strike
    return null
  }
  s.sky = (s.sky ?? 16 - meteorWarning) - dt
  if (s.strike) {
    s.strike.wait -= dt
    if (s.strike.wait > 0) return null
    const { tile } = s.strike
    delete s.strike
    return tile
  }
  if (s.sky > 0) return null
  s.sky = 16
  const holds = s.planes.filter((p) => p.state === 'Holding' && !p.out)
  const n = roll(luck(s), 'meteor', s.shift, Math.round(s.time))
  const tile = holds.length ? holds[Math.floor(n * holds.length)].orbit : tiles[Math.floor(n * tiles.length)]
  s.strike = { tile, wait: meteorWarning }
  return null
}
