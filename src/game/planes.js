import { airfield, aircraftSize } from '../airport/airfield.js'
import { has } from '../airport/projects.js'
import { tanks } from './cards/tools.js'

// What kinds of planes there are, and small questions about one of them.
//
// A flight goes through these states:
//   Inbound       on its way to its first loop at the edge of the map
//   Flying        following a line somebody drew
//   Holding       circling on the last tile of that line
//   Landing       on a line that ends at a runway, until it is off the pavement
//   Taxiing       on the taxiways, moving or waiting for a route
//   At gate       parked. `step` counts the finished gate jobs, and `layover`
//                 the seconds that a long stay still waits after those
//   Departing     lining up, rolling and climbing
//   Going around, Diverting, Leaving
// `out` marks a flight that has left its gate and is on its way out.
export const types = [
  ['Jet', '#2986ff', tanks[0]],
  ['Commuter', '#ff5245', tanks[1]],
  ['Budget', '#ffb71c', tanks[2]],
  ['Student', '#a663ef', tanks[3]],
  ['Heavy', '#10bbaa', tanks[4]],
]
export const services = ['Bags', 'Fuel', 'Tug']
export const jobFor = (p) => (p.freighter && p.step === 0 ? 'Pallets' : services[p.step])
// Whether a parked plane may leave its gate.
export const ready = (p) => p.step >= services.length && !p.remaining && !(p.layover > 0)
export const typeFor = (p) => (p.freighter ? 'Freighter' : types[p.kind][0])
export const airborne = (p) => !!p && ['Inbound', 'Holding', 'Flying'].includes(p.state)
export const canWaveOff = (p) => p?.state === 'Landing' && p.age < p.flight
// Flights that may still be given a new line.
export const steerable = (p) => airborne(p) || (canWaveOff(p) && p.age < p.flight - 1)
export const gates = (s) => airfield(s).stands.map((g) => g.id)
// Zero means the game goes on until the lives run out.
export const maxShifts = (s) => s.shiftCount || Infinity
export const needsDeice = (s, p) => aircraftSize(p.kind) > 1 && has(s, 'deice') && !p.treated
// At the end of its taxi route, with nothing to do until somebody says so.
export const arrived = (p) => p.state === 'Taxiing' && (!p.track || p.age >= p.travel)
export const atRunway = (p) => arrived(p) && !!p.entry
export const waiting = (p) => arrived(p) && !p.entry
