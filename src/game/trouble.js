import { events } from './cards/events.js'
import { luck, roll } from './chance.js'
import { strainPool } from './effects.js'

// What the end of a shift brings, before anybody votes: a strain that stays
// and an event for the next shift.
const from = { strain: 1, event: 2 }
// Strange events come later. The mildest stop turning up in the end.
export const grades = (shift) => (shift < 4 ? [1] : shift < 7 ? [1, 2] : shift < 11 ? [1, 2, 3] : [2, 3])
const pick = (list, ...parts) => list[Math.floor(roll(...parts) * list.length)]

export function drawTrouble(s) {
  const next = s.shift + 1
  const drawn = { strain: '', event: '' }
  if (next >= from.strain) {
    const pool = strainPool(s),
      // Not the same one twice in a row.
      fresh = pool.filter((id) => id !== s.drawn?.strain)
    drawn.strain = pick(fresh.length ? fresh : pool, luck(s), 'strain', next) ?? ''
  }
  if (next >= from.event) {
    const open = Object.keys(events).filter(
      (id) => grades(next).includes(events[id].grade) && (events[id].when?.(s) ?? true),
    )
    // Every event of these grades comes up before one returns.
    const times = (id) => s.past?.filter((other) => other === id).length ?? 0
    const least = Math.min(...open.map(times))
    drawn.event = pick(
      open.filter((id) => times(id) === least),
      luck(s),
      'event',
      next,
    )
  }
  return drawn
}
