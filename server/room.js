import { randomUUID } from 'node:crypto'
import { fresh, startNextShift, startRun, tick } from '../src/game/game.js'

export const reservationMs = 45000
const slots = [1, 2, 3, 4, 5]
export function roomFor(game, customSeed = false) {
  return { game, players: [], held: new Map(), initial: [...game.projects], customSeed, run: 0 }
}
// The game only knows how many controllers there are, and their numbers.
function count(room) {
  room.game.controllers = room.players.length
  room.game.crew = room.players.map((c) => c.id).sort()
}
// A name to show to the others, or an empty string.
export const cleanName = (name) =>
  typeof name === 'string'
    ? name
        .replace(/[\p{C}\p{Z}]+/gu, ' ')
        .trim()
        .slice(0, 14)
        .trim()
    : ''
// The run starts once everybody who is here says so.
export function setReady(room, c, ready = !c.ready) {
  if (room.game.phase !== 'lobby' || !room.players.includes(c)) return
  c.ready = !!ready
  begin(room)
}
function begin(room) {
  if (room.game.phase === 'lobby' && room.players.length && room.players.every((c) => c.ready))
    startRun(room.game)
}
function expire(room, now) {
  const before = room.held.size
  for (const [ticket, seat] of room.held) if (seat.until <= now) room.held.delete(ticket)
  return room.held.size < before
}
// Tickets only appear in the private greeting. The roster and invitations
// contain no reconnect credential. Rejoining rotates the ticket.
export function seat(room, c, ticket, now = Date.now()) {
  expire(room, now)
  const prior = room.held.get(ticket)
  const occupied = [...room.players, ...room.held.values()]
  const id = prior?.id ?? slots.find((n) => !occupied.some((a) => a.id === n))
  if (!id) return false
  const sameRun = prior?.run === room.run
  const s = room.game
  c.selected = (sameRun && s.planes.find((p) => p.id === prior.selected)?.id) || s.planes[0]?.id
  c.id = id
  c.name = cleanName(c.name) || prior?.name || 'Player ' + id
  c.ready = false
  c.ticket = randomUUID()
  const again = (key, list) =>
    sameRun && s.phase === 'vote' && prior.shift === s.shift && list.includes(prior[key]) ? prior[key] : null
  c.site = again('site', s.sites)
  c.vote = again('vote', s.offers)
  if (prior) room.held.delete(ticket)
  room.players.push(c)
  count(room)
  return true
}
// Everybody has a building in `site` and a perk in `vote`, or time is up.
export function resolveVote(room) {
  const s = room.game
  if (!room.players.length || s.phase !== 'vote') return
  const done = (c) => (c.site || !s.sites.length) && (c.vote || !s.offers.length)
  if (s.voteTime > 0 && !room.players.every(done)) return
  startNextShift(s, room.players.flatMap((c) => [c.site, c.vote]).filter(Boolean))
  for (const c of room.players) c.site = c.vote = null
}
export function cast(room, c, to) {
  const { phase, sites, offers } = room.game
  if (phase !== 'vote' || !room.players.includes(c)) return false
  if (sites.includes(to)) c.site = to
  else if (offers.includes(to)) c.vote = to
  else return false
  resolveVote(room)
  return true
}
export function release(room, c, leaving = false, now = Date.now()) {
  if (!room.players.includes(c)) return
  room.players = room.players.filter((a) => a !== c)
  const s = room.game
  if (!leaving) {
    room.held.set(c.ticket, {
      id: c.id,
      name: c.name,
      selected: c.selected,
      site: c.site,
      vote: c.vote,
      shift: s.shift,
      run: room.run,
      until: now + reservationMs,
    })
  }
  // Their job is open to everybody until they are back or the shift is over.
  count(room)
  resolveVote(room)
  // Somebody who only lost the connection may be back in a moment.
  if (leaving) begin(room)
}
export function resetRoom(room, seed, salt = 0) {
  if (room.game.phase !== 'over') return
  const initialSeed = room.customSeed ? room.game.seed : seed
  room.game = fresh(initialSeed, room.initial, room.game.shiftCount, salt)
  room.run++
  count(room)
  for (const a of room.players) {
    a.site = null
    a.vote = null
    a.ready = false
    a.selected = undefined
  }
}
// Leave an empty room frozen until the last ticket expires. Callers delete
// the room once this returns false. The clock is injectable for tests.
export function advanceRoom(room, dt, now = Date.now()) {
  if (expire(room, now)) begin(room)
  if (!room.players.length) return room.held.size > 0
  tick(room.game, dt)
  resolveVote(room)
  return true
}
