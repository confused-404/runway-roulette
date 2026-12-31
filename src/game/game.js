import { airfield, aircraftSize } from '../airport/airfield.js'
import { dist, length } from '../geometry/geometry.js'
import { same, step, stormOver, stormTiles, tileAt, holdReason, nearestHold } from './airspace.js'
import { demand, spawn } from './arrivals.js'
import { count, earn, instant, total } from './cards/tools.js'
import { swapTime } from './cards/events.js'
import { luck, roll } from './chance.js'
import { rush, rushTime } from './civic.js'
import { bumpTime, closeCalls, contacts, runwayUnder } from './collisions.js'
import { settleImpact } from './community.js'
import { effect, extra, fire, hasEvent, level, power, spend } from './effects.js'
import { beyond, divertTime, loop, position, progress, takeoff, takeoffSpeed } from './flight.js'
import { bounces, crossing, elsewhere, meteor, popped, visit } from './oddities.js'
import { drive } from './orders.js'
import { arrived, canWaveOff, jobFor, maxShifts, needsDeice, services, types } from './planes.js'
import { clockPace, jobsStopped, patience, promptFor, spacing, turnaround, wakeOf } from './pressure.js'
import { manual, passJobs } from './roles.js'
import { endShift } from './shifts.js'
import { forgetTells, tell } from './tells.js'
import { launch, launchReason, liftOff, park, runwayReason, waveOff } from './steer.js'
import { routeReason, standAt } from './taxiing.js'
import { network, runTrucks, truckAt } from './trucks.js'

// One step of the clock: everything moves, and what happens because of it.
export * from './planes.js'
export { demand, incoming } from './arrivals.js'
export { command } from './orders.js'
export { ballot, fresh, revealTime, startNextShift, startRun, voteTime } from './shifts.js'

// A sound and a message for something odd. The counter tells repeats apart.
function flourish(s, name, notice, ttl = 3) {
  s.fx = [(s.fx?.[0] ?? 0) + 1, name]
  s.notice = notice
  s.ttl = ttl
}
// A landing or launch is complete: tell the cards, the city and the runway.
function settle(s, p, land, reason = '', onTime = false) {
  const last = s.lastMove,
    size = aircraftSize(p.kind)
  const run = last?.size === size ? last.run + 1 : 1
  const e = { land, last, run, onTime, gap: last ? s.clock - last.at : 999 }
  const label = fire(s, land ? 'land' : 'launch', p, e) + fire(s, 'move', p, e)
  s.lastMove = { at: s.clock, land, size, run }
  const civic = settleImpact(s, p.impact)
  delete p.impact
  s.notice = p.id + (land ? ' landed' : ' launched') + reason + civic + (label ? ' ·' + label : '')
  s.ttl = 2.5
  if (e.shout) flourish(s, 'jackpot', e.shout)
  const wake = wakeOf(s, p)
  if (wake) s.wakes[p.runway] = s.wake = wake
  if (spacing(s)) s.rest[p.runway] = spacing(s)
}
// Landing both twins close together pays.
function reunite(s, p) {
  if (p.twin === undefined) return
  if (s.twin?.[0] === p.twin && s.clock - s.twin[1] <= 25 && instant(s, 2))
    flourish(s, 'combo', 'Twins reunited · 2 instant gate jobs')
  s.twin = [p.twin, s.clock]
}
// Every lost life goes through here, so that cards can soften it. One loss
// uses up one card at most, and the weakest one that fits goes first.
function loseLife(s, message, late = false) {
  s.ttl = 4
  s.notice = message
  if (late && (s.now.voucher ?? 0) < power(s, 'voucher')) {
    count(s, 'voucher')
    s.notice += ' · An apology voucher saved you'
    tell(s, '🧾', { card: 'voucher', note: 'Life saved' })
    return
  }
  if (level(s, 'blackbox')) {
    spend(s, 'blackbox')
    s.notice += ' · The black box took the hit'
    tell(s, '⬛', { card: 'blackbox', note: 'Life saved' })
    return
  }
  s.lives = Math.max(0, s.lives - 1)
  s.now.hurt = true
  total(s, 'hurt')
  s.notice += ' · Life lost'
  fire(s, 'hurt')
  if (!s.lives && level(s, 'phoenix')) {
    spend(s, 'phoenix')
    s.lives = Math.min(2, s.maxLives)
    flourish(s, 'vip', 'The phoenix rises · Two lives back', 5)
  }
}
const remove = (s, gone) => (s.planes = s.planes.filter((p) => !gone.includes(p)))

// Planes that touch. In the air or on a runway both are gone and it costs a
// life. On the taxiways they only stand in the way for a while.
function collide(s) {
  for (const { planes, truck, at, crash } of contacts(s)) {
    if (planes.some((p) => !s.planes.includes(p))) continue
    const names = [...planes.map((p) => p.id), ...(truck ? ['a truck'] : [])].join(' and ')
    if (crash) {
      const low = position(planes[0])[1] < 1.5,
        runway = low && runwayUnder(s, at)
      remove(s, planes)
      if (truck) sendHome(s, truck)
      s.stats.crashes++
      if (runway) s.wrecks.push({ at, left: bumpTime, runway })
      loseLife(s, names + ' crashed')
      s.fx = [(s.fx?.[0] ?? 0) + 1, 'crash', at]
      continue
    }
    if ((s.now.bumpers ?? 0) < power(s, 'bumpers')) {
      count(s, 'bumpers')
      flourish(s, 'bounce', names + ' touched · The bumpers took it')
      tell(s, '🛟', { card: 'bumpers', by: planes[0].id })
      continue
    }
    s.stats.bumps++
    for (const p of planes) p.stuck = bumpTime
    if (truck) truck.stuck = bumpTime
    flourish(s, 'bump', names + ' bumped into each other · Taxiway blocked')
  }
  for (const pair of closeCalls(s)) fire(s, 'close', pair[0])
}
// A new truck of the same kind turns up at the depot.
function sendHome(s, t) {
  for (const key of ['track', 'times', 'kinds', 'stop', 'job', 'on', 'behind']) delete t[key]
  Object.assign(t, { at: network(airfield(s)).depot, age: 0, stuck: bumpTime })
}
// Crashes clear up by themselves in ten seconds. Once somebody drives the
// trucks, the rescue truck has to come, or it takes three times as long. If
// the rescue truck itself is stuck, it is ten seconds again.
function cleanUp(s, dt) {
  const rescue = s.trucks.filter((t) => t.kind === 'rescue' && !t.stuck && manual(s, 'drive'))
  const pace = 1 + extra(s, 'towing') / 100
  const left = (value, at) => {
    const rate = !rescue.length ? 1 : rescue.some((t) => dist(truckAt(t).at, at) < 2.2) ? 2.5 : 1 / 3
    return value - dt * rate * pace
  }
  for (const p of s.planes)
    if (p.stuck) {
      const [x, , z] = position(p)
      p.stuck = left(p.stuck, [x, z])
      if (p.stuck <= 0) {
        delete p.stuck
        // It stands still until somebody sends it on.
        if (p.state === 'Taxiing' && !arrived(p)) p.stop = true
      }
    }
  for (const t of s.trucks)
    if (t.stuck) {
      t.stuck = left(t.stuck, truckAt(t).at)
      if (t.stuck <= 0) {
        delete t.stuck
        if (t.track && !t.job) t.stop = true
      }
    }
  for (const w of s.wrecks) w.left = left(w.left, w.at)
  s.wrecks = s.wrecks.filter((w) => w.left > 0)
}

// Take a circling flight away and put it back somewhere else, refuelled.
function abduct(s, p) {
  const tile = nearestHold(s, p, elsewhere(s, p.orbit))
  if (tile) p.orbit = tile
  p.age = 0
  p.phase = 0
  p.fuel = p.tank ?? types[p.kind][2]
  tell(s, '🛸', { by: p.id, to: [[p.id, 'Full tank']] })
  flourish(s, 'ufo', p.id + ' abducted · Returned with full tanks', 4)
}
// Diverted flights that come back, and flights that act on their own.
function automatic(s) {
  for (const flight of s.returning ?? []) {
    if (--flight.wait > 0) continue
    if (!spawn(s, 0, flight)) continue
    s.notice = flight.id + ' is back'
    s.ttl = 3
  }
  if (s.returning)
    s.returning = s.returning.filter(
      (flight) => !s.planes.some((p) => p.id === flight.id && p.state !== 'Diverting'),
    )
  const orders = level(s, 'relay')
  if (orders)
    for (const p of s.planes)
      if (p.state === 'At gate' && p.step > (orders > 1 ? -1 : 0) && jobFor(p)) p.called = true
}
const signed = (n) => (n < 0 ? '−' : '+') + Math.abs(Math.round(n)) + 's fuel'
// Once a second: whatever cards do to everybody at the same time.
function pulse(s, now) {
  const passed = Math.round(s.length - s.time)
  fire(s, 'second', null, { at: now, passed })
  automatic(s)
  if (hasEvent(s, 'desks') && passed > 0 && passed % swapTime === 0 && passJobs(s))
    flourish(s, 'combo', 'Everybody swaps jobs', 4)
  const holds = s.planes.filter((p) => p.state === 'Holding' && !p.out)
  if (hasEvent(s, 'shared') && now % 10 === 0 && holds.length > 1) {
    const share = holds.reduce((sum, p) => sum + p.fuel, 0) / holds.length
    tell(s, '🥤', { to: holds.map((p) => [p.id, signed(share - p.fuel)]) })
    for (const p of holds) p.fuel = share
  }
  if (hasEvent(s, 'drifters') && now % 14 === 0)
    for (const p of holds) {
      const start = Math.floor(roll(luck(s), 'drift', now, p.id) * 6)
      for (let i = 0; i < 6; i++) {
        const tile = step(p.orbit, (start + i) % 6)
        if (holdReason(s, tile) || holds.some((q) => q.orbit && same(q.orbit, tile))) continue
        park(s, p, tile)
        tell(s, '🫧', { by: p.id })
        break
      }
    }
}
// Seconds of fuel that a circling flight burns each second, outside a storm.
export const burnRate = (s) => (crossing(s) ? 0 : 0.74 * effect(s, 'burn'))
export const stormBurn = 3

export function tick(s, dt) {
  if (s.phase === 'vote') {
    s.voteTime = Math.max(0, s.voteTime - dt)
    return
  }
  if (s.phase === 'brief') {
    s.brief = Math.max(0, s.brief - dt)
    if (!s.brief) s.phase = 'live'
    return
  }
  if (s.phase !== 'live') return
  const beforeRush = rush(s)
  s.time = Math.max(0, s.time - dt)
  s.ttl -= dt
  const afterRush = rush(s)
  for (const timers of [s.wakes, s.rest, s.cleaning])
    for (const id in timers) timers[id] = Math.max(0, timers[id] - dt)
  s.wake = Math.max(0, ...Object.values(s.wakes))
  s.next = Math.max(0, s.next - dt)
  if (s.storm) {
    s.storm.age += dt
    if (stormOver(s)) s.storm = null
  }
  const before = Math.floor(s.clock)
  s.clock += dt
  forgetTells(s)
  if (Math.floor(s.clock) > before) pulse(s, Math.floor(s.clock))
  const hit = meteor(s, dt)
  if (hit) {
    const burned = s.planes.filter((p) => p.state === 'Holding' && same(p.orbit, hit))
    for (const p of burned) p.fuel *= 0.5
    if (burned.length) tell(s, '☄️', { by: burned[0].id, to: burned.map((p) => [p.id, 'Half fuel']) })
    flourish(
      s,
      'bounce',
      burned.length ? burned[0].id + ' hit by a meteor · Half its fuel is gone' : 'The meteor missed',
    )
  }
  const taken = visit(s, dt)
  if (taken) abduct(s, taken)
  if (s.next <= 0 && !demand(s).blocked) {
    spawn(s)
    s.next = demand(s).delay
  }
  runTrucks(s, dt, (p) => fire(s, 'job', p))
  const now = {
    wet: stormTiles(s),
    stopped: jobsStopped(s),
    clocks: clockPace(s),
    burn: burnRate(s),
  }
  for (const p of [...s.planes]) if (s.planes.includes(p) && move(s, p, dt, now)) remove(s, [p])
  cleanUp(s, dt)
  collide(s)
  if (afterRush?.state === 'on' && beforeRush?.state !== 'on') {
    s.next = Math.min(s.next, demand(s).delay)
    s.notice = 'Rush hour · ' + rushTime + 's of extra flights'
    s.ttl = 4
  } else if (afterRush?.state === 'soon' && beforeRush?.state !== 'soon') {
    s.notice = 'Rush hour in 12s · Free up gates'
    s.ttl = 4
  }
  if (s.lives <= 0 || s.time <= 0) endShift(s, s.lives <= 0 || s.shift >= maxShifts(s))
}

// Move one flight on. Returns whether it is gone.
function move(s, p, dt, now) {
  if (p.pause) {
    p.pause = Math.max(0, p.pause - dt)
    if (!p.pause) {
      delete p.pause
      p.treated = true
      s.stats.treated++
    }
  } else if (p.state !== 'Taxiing' || !(p.stop || p.stuck)) p.age += dt
  return timers(s, p, dt, now) || (stages[p.state]?.(s, p, dt) ?? false)
}
function timers(s, p, dt, { wet, stopped, clocks, burn }) {
  if (p.remaining && !stopped && !p.stuck) p.remaining = Math.max(0, p.remaining - dt)
  if (p.remaining === 0) {
    p.step++
    delete p.remaining
  }
  // A long stay begins once the gate jobs are done.
  if (p.state === 'At gate' && p.layover && p.step >= services.length) p.layover = Math.max(0, p.layover - dt)
  if (['Inbound', 'Flying', 'Holding', 'Going around'].includes(p.state)) {
    const [x, , z] = position(p),
      over = tileAt([x, z])
    const rough = !p.fresh && wet.some((tile) => same(tile, over)) ? stormBurn : 1
    p.fuel -= dt * rough * (p.state === 'Holding' ? burn : 1)
    if (!p.fresh && popped(s, over)) {
      p.fuel = Math.max(1, p.fuel - 15)
      flourish(s, 'bounce', p.id + ' hit a balloon · 15s of fuel gone')
      tell(s, '🎈', { by: p.id, to: [[p.id, '−15s fuel']] })
    }
    if (p.fuel <= 0 && (s.now.gascan ?? 0) < power(s, 'gascan')) {
      count(s, 'gascan')
      p.fuel = 20
      s.notice = p.id + ' · Emergency fuel arrived just in time'
      tell(s, '🪂', { card: 'gascan', by: p.id, to: [[p.id, '+20s fuel']] })
      s.ttl = 4
    }
    if (p.fuel <= 0) {
      s.stats.lost++
      loseLife(s, p.id + ' out of fuel!')
      return true
    }
  }
  // Late departures lose patience, until they line up.
  if (p.due !== undefined && (p.state === 'At gate' || p.state === 'Taxiing')) {
    p.due -= dt * clocks
    if (p.due <= -patience(s) && !p.revolt) {
      p.revolt = true
      s.stats.late++
      loseLife(s, p.id + ' left waiting too long', true)
    }
  }
  if (p.vip !== undefined && p.state !== 'Landing' && p.state !== 'Diverting') {
    p.vip -= dt
    if (p.vip <= 0) {
      delete p.vip
      loseLife(s, p.id + ' kept the president waiting')
    }
  }
  return false
}
const circleOn = (p, since) => {
  p.state = 'Holding'
  p.age -= since
  p.circled ??= 0
  for (const key of ['leg', 'climb', 'start', 'tiles', 'heading', 'flight', 'duration']) delete p[key]
}
// What each state leads to. Returns true once the flight has left the game.
const stages = {
  Inbound(s, p) {
    if (p.age < p.leg.time) return
    p.phase = p.leg.phase
    circleOn(p, p.leg.time)
  },
  Flying(s, p) {
    if (p.age < p.flight) return
    if (p.leave) {
      Object.assign(p, { start: position(p), state: 'Leaving', age: 0 })
      return
    }
    circleOn(p, p.flight)
  },
  Holding(s, p, dt) {
    p.circled = (p.circled ?? 0) + dt
    // A full turn later it is in the same place.
    const turn = (2 * Math.PI) / loop.rate
    if (p.age > turn) p.age -= turn
  },
  'Going around'(s, p) {
    if (p.age >= p.duration) circleOn(p, p.duration)
  },
  Leaving: (s, p) => (p.away ? beyond(position(p)) : p.age >= divertTime),
  Diverting: (s, p) => p.age >= divertTime,
  Landing(s, p) {
    if (canWaveOff(p)) {
      if (p.age < p.flight - 0.15 || p.touched) return
      const why = runwayReason(s, p, p.runway, true)
      if (why) {
        waveOff(s, p)
        s.notice = why + ' · ' + p.id + ' goes around'
      } else if (!p.bounced && bounces(s, p.id)) {
        p.bounced = true
        const { fuel } = p
        waveOff(s, p)
        p.fuel = Math.min(p.tank ?? 60, fuel + 25)
        flourish(s, 'bounce', p.id + ' bounced · +25s of fuel')
        tell(s, '🏀', { by: p.id, to: [[p.id, '+25s fuel']] })
      } else p.touched = true
      return
    }
    if (p.age < p.duration) return
    touchDown(s, p)
  },
  Taxiing(s, p) {
    const pad = p.pad !== undefined && p.track && p.pad / length(p.track)
    if (pad !== false && progress(p, p.age) >= pad && needsDeice(s, p) && !p.pause) {
      p.pause = 3
      delete p.pad
    }
    // Once it has rolled clear, the gate is free for the next arrival.
    if (p.gate && p.out) {
      const [x, , z] = position(p)
      if (dist([x, z], p.park) > 1.2) {
        const cleaning = extra(s, 'cleaning')
        if (cleaning) s.cleaning[p.gate] = cleaning
        delete p.gate
      }
    }
    if (!arrived(p) || p.stuck) return
    // A route drawn during the approach goes on from the exit.
    if (p.next) {
      const { next } = p
      delete p.next
      if (!routeReason(s, p, next)) {
        drive(s, p, next)
        return
      }
    }
    if (!p.idle) p.idle = s.clock
    if (p.entry && (p.cleared || hasEvent(s, 'autopilot')) && !launchReason(s, p)) {
      launch(s, p)
      return
    }
    const gate = !p.out && standAt(airfield(s), position(p).toSpliced(1, 1))
    if (gate && !s.planes.some((q) => q.gate === gate.id)) dock(s, p, gate)
  },
  Departing(s, p) {
    if (p.gate && p.age > 0.5) delete p.gate
    if (p.age < p.travel + takeoff) return
    s.stats.launched++
    if (s.added?.includes(p.runway)) s.stats.used++
    const prompt = p.due === undefined || p.due >= 0
    let reason = prompt ? ' on time' : ''
    if (prompt && ++s.stats.ontime % promptFor === 0 && earn(s)) reason += ' · +1 diversion'
    if (p.freighter && total(s, 'freight') % 2 === 0 && earn(s)) reason += ' · freight: +1 diversion'
    if (rush(s)?.state === 'on') {
      s.stats.rush++
      if (count(s, 'rush') % 2 === 0 && earn(s)) reason += ' · rush: +1 diversion'
    }
    settle(s, p, false, reason, prompt)
    if (p.steer) liftOff(s, p)
    else Object.assign(p, { start: position(p), away: takeoffSpeed(p), state: 'Leaving', age: 0 })
  },
}
function touchDown(s, p) {
  s.stats.landed++
  p.long = p.tiles?.length >= 8
  const reward = p.vip > 0 ? 2 : p.mayday ? 1 : 0
  settle(s, p, true, earn(s, reward) ? ' · +' + reward + ' diversion' + (reward > 1 ? 's' : '') : '')
  if (p.vip > 0) flourish(s, 'vip', s.notice)
  delete p.vip
  reunite(s, p)
  p.age -= p.duration
  p.state = 'Taxiing'
  p.landed = s.clock
  for (const key of ['start', 'tiles', 'heading', 'flight', 'duration', 'touched', 'field']) delete p[key]
}
function dock(s, p, gate) {
  p.state = 'At gate'
  p.gate = gate.id
  p.park = gate.at
  p.age = 0
  p.step = Math.min(3, p.head ?? 0)
  p.due = p.clock = turnaround(s, p)
  p.arrived = s.clock
  if (s.added?.includes(p.gate)) s.stats.used++
  // Whoever else was meant for this gate needs another one.
  for (const q of s.planes) if (q !== p && q.goal === gate.id) delete q.goal
  for (const key of ['track', 'travel', 'goal', 'by', 'stop', 'runway', 'idle']) delete p[key]
}
