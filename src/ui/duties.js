import { jobFor, ready, services } from '../game/game.js'
import { airborne, arrived, atRunway, canWaveOff, steerable, waiting } from '../game/planes.js'
import { hasEvent } from '../game/effects.js'
import { backing } from '../game/flight.js'
import { does, holders, manual, may, roleOf, steering } from '../game/roles.js'
import { launchReason } from '../game/steer.js'
import { session } from './session.js'

// What this player may do, and what is waiting for them.
export const nameOf = (id) => session.crew.find((c) => c.id === id)?.name ?? 'Player ' + id
export const mine = (s, duty) => may(s, session.me, duty)
export const myRole = (s) => roleOf(s, session.me)
export const rampIsManual = (s) => manual(s, 'ramp')
export const gateDuty = (s) => mine(s, rampIsManual(s) ? 'ramp' : 'ground')
// What drawing from a plane does for this player: a line through the air, a
// taxi route or a gate, or nothing.
export function gesture(s, p) {
  if (p.kind in truckKinds) return mine(s, 'drive') && manual(s, 'drive') ? 'truck' : ''
  if (steerable(p)) {
    if (mine(s, p.out ? 'depart' : 'arrive')) return 'air'
  } else if (
    p.out &&
    (p.entry || p.state === 'Departing') &&
    steering(s) &&
    mine(s, 'depart') &&
    !does(s, session.me, 'ground')
  )
    return 'plan'
  if (rampIsManual(s) && does(s, session.me, 'ramp'))
    return !p.out && p.state !== 'At gate' && p.state !== 'Diverting' ? 'gate' : ''
  if (!mine(s, 'ground')) return ''
  if (p.state === 'Taxiing') return 'taxi'
  if (p.state === 'Landing') return 'taxi'
  if (p.state === 'At gate' && !rampIsManual(s) && ready(p)) return 'taxi'
  return ''
}
const truckKinds = { bags: 1, loader: 1, fuel: 1, tug: 1, rescue: 1 }
export const isTruck = (p) => !!p && p.kind in truckKinds
// The three buttons for the selected plane or truck: { label, action, to, off }.
export function actions(s, p) {
  const none = (label) => ({ label, off: true })
  if (!p) return [none('Launch'), none('Stop'), none('Divert')]
  if (isTruck(p))
    return [
      none('Drag to drive'),
      { label: p.stop ? 'Go' : 'Stop', action: 'stop', off: !p.track || !mine(s, 'drive') },
      none('Divert'),
    ]
  let first = none(p.out ? 'Launch' : airborne(p) ? 'Drag to land' : 'Drag to taxi')
  if (p.state === 'At gate') {
    if (p.step < services.length)
      first = {
        label: p.remaining
          ? jobFor(p) + ' ' + Math.ceil(p.remaining) + 's'
          : p.called
            ? jobFor(p) + ' coming'
            : rampIsManual(s)
              ? 'Order ' + jobFor(p).toLowerCase()
              : jobFor(p),
        action: 'service',
        off: !!p.remaining || !!p.called || !rampIsManual(s) || !gateDuty(s),
      }
    else if (!ready(p)) first = none('Long stay ' + Math.ceil(p.layover) + 's')
    else if (rampIsManual(s)) first = { label: 'Push back', action: 'push', off: !gateDuty(s) }
    else first = none('Drag to taxi')
  } else if (p.out && p.state === 'Taxiing')
    first = {
      label: p.cleared ? 'Will launch' : 'Launch',
      action: 'launch',
      off: !p.entry || !mine(s, 'depart') || (arrived(p) && !!launchReason(s, p)),
    }
  let second = none('Stop')
  if (canWaveOff(p)) second = { label: 'Go around', action: 'hold', off: !mine(s, 'arrive') }
  else if (airborne(p))
    second = {
      label: 'Circle here',
      action: 'hold',
      off: p.state !== 'Flying' || !mine(s, p.out ? 'depart' : 'arrive'),
    }
  else if (p.state === 'Taxiing')
    second = {
      label: p.stop ? 'Go' : 'Stop',
      action: 'stop',
      off: !!p.stuck || (arrived(p) && !p.stop) || !mine(s, 'ground'),
    }
  const free = hasEvent(s, 'boomerang')
  const third = {
    label: 'Divert · ' + (free ? '∞' : s.diversions),
    action: 'divert',
    off: !airborne(p) || !!p.out || (!free && !s.diversions) || !mine(s, 'arrive'),
  }
  return [first, second, third]
}
// Whether this plane is waiting for this player.
export function needsMe(s, p) {
  const holds = (duty) => holders(s, duty).includes(session.me)
  if (p.stuck) return false
  if (airborne(p)) return p.state !== 'Flying' && holds(p.out ? 'depart' : 'arrive')
  if (holds('depart') && atRunway(p) && !p.cleared && !launchReason(s, p)) return true
  if (holds('ground')) {
    if (p.state === 'Taxiing' && p.stop) return true
    if (waiting(p) && (p.out || !rampIsManual(s) || p.goal)) return true
    if (p.state === 'At gate' && ready(p) && !rampIsManual(s)) return true
  }
  if (holds('ramp')) {
    if (!p.out && !p.goal && (p.state === 'Landing' || p.state === 'Taxiing')) return true
    if (p.state === 'At gate' && !p.remaining && !p.called && (p.step < services.length || ready(p)))
      return true
  }
  return false
}
// What a plane is waiting for, in a word or two, whoever does it.
export function status(s, p) {
  if (p.stuck) return 'Stuck ' + Math.ceil(p.stuck) + 's'
  if (p.pause) return 'De-ice'
  switch (p.state) {
    case 'At gate':
      if (ready(p)) return 'Ready'
      if (p.step >= services.length) return 'Long stay ' + Math.ceil(p.layover) + 's'
      return jobFor(p) + (p.called && !p.remaining ? '…' : '')
    case 'Taxiing':
      if (p.stop) return 'Stopped'
      if (backing(p)) return 'Backing out'
      if (atRunway(p)) return 'Ready for takeoff'
      if (waiting(p)) return !p.out && rampIsManual(s) && !p.goal ? 'Needs a gate' : 'Needs a route'
      return p.goal ? 'To ' + p.goal : 'Taxiing'
    case 'Holding':
      return p.out ? 'Out: ' + p.side : p.fresh ? 'New' : 'Circling'
    case 'Flying':
      return p.out && !p.leave ? 'Out: ' + p.side : ''
    case 'Departing':
      return p.steer ? 'Out: ' + p.side : 'Takeoff'
    case 'Inbound':
      return ''
  }
  return p.state
}
