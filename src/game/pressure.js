import { has } from '../airport/projects.js'
import { brew } from './airspace.js'
import { effect, extra, hasEvent } from './effects.js'
import { powerCut } from './cards/events.js'

// How the game gets harder. docs/GAMEPLAY.md explains each number.
const at = (s) => Math.max(0, (s.shift || 1) - 1)
// Traffic never levels off. Everything else that gets worse is a strain that
// the crew can see (cards/strains.js). Cards only slow traffic by a limited
// amount, so every run ends in chaos, however good the collection is.
export const arrivalPace = (s) => 0.91 ** at(s)
export const extraFlights = (s) => Math.floor(at(s) / 3)
// Seconds between arrivals in the first shift, by the number of controllers.
export const crewGap = [0, 21, 16, 13.5, 11.5, 10.5]

export const fuelShare = (s, p) => Math.max(0.5, effect(s, 'fuel', p))
export const turnaround = (s, p) =>
  Math.max(
    30,
    70 +
      (p?.kind === 4 ? 12 : 0) +
      (has(s, 'boulevard') ? 15 : 0) +
      (has(s, 'deice') && ![1, 3].includes(p?.kind) ? 20 : 0) +
      extra(s, 'due', p),
  )
export const airPace = (s) => effect(s, 'speed')
export const taxiPace = (s) => effect(s, 'taxi') * (has(s, 'repave') ? 1.25 : 1)
export const jobPace = (s, p) => effect(s, 'jobs', p)
// Whether gate jobs stand still right now, and why.
export const jobsStopped = (s) =>
  powerCut(s) ? 'Power cut' : hasEvent(s, 'quiet') && s.now.quiet > s.clock ? 'Quiet ramp' : ''
export const clockPace = (s) => (powerCut(s) ? 0 : effect(s, 'clocks'))
// Seconds past the departure time before it costs a life.
export const patience = (s) => Math.max(12, 30 + extra(s, 'patience'))
// Seconds a runway rests after each landing or launch.
export const spacing = (s) => extra(s, 'spacing')
// Seconds of wake behind a plane. Planes that leave one ignore those of others.
export function wakeOf(s, p) {
  if (hasEvent(s, 'inverted')) return [1, 3].includes(p.kind) ? 8 : 0
  return p.kind === 4 ? 6 + extra(s, 'wakes') : 0
}
export const beginStorm = (s) => (hasEvent(s, 'storm') ? brew(s.seed, s.shift) : null)
export const maydayOdds = (s) => extra(s, 'mayday') / 100
export const heavyOdds = (s) => extra(s, 'heavies') / 100
export const maydayFuel = 32
export const milestoneEvery = 5
// This many launches on time earn a diversion.
export const promptFor = 8
// New diversions at the start of a shift.
export const shiftDiversions = (s) => 1 + extra(s, 'diversions')
