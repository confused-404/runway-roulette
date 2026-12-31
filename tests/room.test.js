import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanName,
  setReady,
  roomFor,
  seat,
  release,
  cast,
  advanceRoom,
  resetRoom,
  reservationMs,
} from '../server/room.js'
import { fresh } from '../src/game/game.js'

function setup(count = 1, seed = 13) {
  const room = roomFor(fresh(seed, ['north', 'parallel'], 4), true)
  const crew = Array.from({ length: count }, () => {
    const c = {}
    assert.ok(seat(room, c, null, 0))
    return c
  })
  for (const c of crew) setReady(room, c)
  Object.assign(room.game, { voteTime: 0 })
  advanceRoom(room, 0.1, 1)
  advanceRoom(room, 8, 1)
  assert.equal(room.game.phase, 'live')
  return { room, crew }
}
test('a disconnected solo map freezes and the ticket restores selection with a new credential', () => {
  const {
    room,
    crew: [c],
  } = setup()
  const p = room.game.planes[1]
  c.selected = p.id
  release(room, c, false, 0)
  const before = JSON.stringify(room.game)
  assert.ok(advanceRoom(room, 35, 35000))
  assert.equal(JSON.stringify(room.game), before)
  const next = {}
  assert.ok(seat(room, next, c.ticket, 35001))
  assert.notEqual(c.ticket, next.ticket)
  assert.equal(next.id, c.id)
  assert.equal(next.selected, p.id)
  const freshGuest = {}
  assert.ok(seat(room, freshGuest, c.ticket, 35002))
  assert.notEqual(freshGuest.id, c.id)
  advanceRoom(room, 1, 35003)
  assert.equal(room.game.time, 104)
})
test('five reserved seats, expiration and explicit leave obey room capacity', () => {
  const { room, crew } = setup(5)
  for (const c of crew) release(room, c, false, 1)
  assert.equal(seat(room, {}, null, 200), false)
  assert.ok(advanceRoom(room, 0.1, reservationMs))
  assert.equal(advanceRoom(room, 0.1, reservationMs + 1), false)
  const {
    room: other,
    crew: [last],
  } = setup()
  release(other, last, true)
  assert.equal(advanceRoom(other, 0.1), false)
})
// The perk is the vote under test, so everybody agrees on the building.
const both = (room, c, perk) => {
  cast(room, c, room.game.sites[0])
  return cast(room, c, perk)
}
function board(room) {
  room.game.time = 0.01
  advanceRoom(room, 0.1, 1500)
  assert.equal(room.game.phase, 'vote')
}
test('two simultaneous parties of five and two keep separate clocks, votes and restarts', () => {
  const a = setup(5),
    b = setup(2, 5)
  board(a.room)
  const [left, middle, right] = a.room.game.offers
  for (const [i, c] of a.crew.entries()) both(a.room, c, [middle, right, right, middle, left][i])
  assert.equal(a.room.game.shift, 2)
  assert.equal(a.room.game.choice, middle)
  assert.equal(b.room.game.time, 105)
  assert.equal(b.room.game.shift, 1)
  assert.equal(b.room.game.projects.length, 3)
  a.room.game.phase = 'over'
  resetRoom(a.room, 456)
  assert.equal(a.room.game.seed, 13)
  assert.equal(a.room.game.shiftCount, 4)
  assert.deepEqual(a.room.game.projects, ['north', 'parallel'])
  assert.equal(a.room.game.controllers, 5)
  assert.equal(b.room.game.phase, 'live')
  assert.equal(a.room.game.phase, 'lobby')
  assert.ok(a.crew.every((c) => !c.ready))
  board(b.room)
  const [first, second] = b.room.game.offers
  assert.equal(cast(b.room, b.crew[0], 'constructor'), false)
  both(b.room, b.crew[0], second)
  assert.equal(b.room.game.phase, 'vote')
  cast(b.room, b.crew[1], first)
  assert.equal(b.room.game.phase, 'vote', 'a perk without a building is half a vote')
  cast(b.room, b.crew[1], b.room.game.sites[1])
  assert.equal(b.room.game.choice, first)
  assert.ok(b.crew.every((c) => !c.vote && !c.site))
})
test('ballots resolve when a nonvoter drops and an old vote never crosses shifts', () => {
  const {
    room,
    crew: [a, b, c],
  } = setup(3)
  board(room)
  const pick = room.game.offers[1]
  both(room, a, pick)
  release(room, a, false, 1550)
  const replacement = {}
  assert.ok(seat(room, replacement, a.ticket, 1600))
  assert.equal(replacement.vote, pick)
  assert.equal(replacement.site, room.game.sites[0])
  both(room, b, pick)
  release(room, c, false, 1650)
  assert.equal(room.game.choice, pick)
  assert.equal(room.game.shift, 2)
  assert.equal(replacement.vote, null)
  advanceRoom(room, 8, 1660)
  board(room)
  const second = room.game.offers[1]
  cast(room, b, second)
  advanceRoom(room, 27.9, 1700)
  assert.equal(room.game.phase, 'vote')
  advanceRoom(room, 0.2, 1800)
  assert.equal(room.game.choice, second)
  advanceRoom(room, 8, 1810)
  board(room)
  const blank = room.game.offers[0]
  advanceRoom(room, 28.1, 1900)
  assert.equal(room.game.choice, blank)
  assert.equal(room.game.shift, 4)
})
test('the run starts once everybody is ready, and leaving counts as not being in the way', () => {
  const room = roomFor(fresh(1)),
    [a, b, c] = [{ name: ' Ada  Lovelace the first ' }, {}, {}]
  for (const p of [a, b, c]) seat(room, p, null, 0)
  assert.equal(a.name, 'Ada Lovelace t')
  assert.equal(b.name, 'Player 2')
  setReady(room, a)
  setReady(room, b)
  setReady(room, b)
  assert.equal(b.ready, false)
  setReady(room, b)
  assert.equal(room.game.phase, 'lobby')
  release(room, c, true)
  assert.equal(room.game.phase, 'vote')
})
test('a lost connection in the lobby does not start the run without that player', () => {
  const room = roomFor(fresh(1)),
    [a, b] = [{}, {}]
  for (const p of [a, b]) seat(room, p, null, 0)
  setReady(room, a)
  release(room, b, false, 0)
  advanceRoom(room, 0.1, 1000)
  assert.equal(room.game.phase, 'lobby')
  advanceRoom(room, 0.1, reservationMs + 1)
  assert.equal(room.game.phase, 'vote')
})
test('names are short plain text', () => {
  assert.equal(cleanName('  a\n\u200bb  '), 'a b')
  assert.equal(cleanName(7), '')
})
