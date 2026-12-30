import { roll, luck } from './chance.js'

// Who does what. Every job always exists. One that nobody on duty holds is
// done by the airport itself (gate crews, trucks, climbing out) or, where it
// cannot be, by anybody. docs/GAMEPLAY.md explains the split.
export const roles = {
  solo: {
    name: 'Tower',
    art: '🗼',
    does: ['arrive', 'depart', 'ground'],
    brief: 'Land planes, taxi them to a gate and back, and launch them. Gate crews work by themselves.',
  },
  air: {
    name: 'Air',
    art: '🛬',
    does: ['arrive', 'depart'],
    brief: 'Draw every plane down to a runway. Launch planes that wait at a runway.',
  },
  arrivals: {
    name: 'Arrivals',
    art: '🛬',
    does: ['arrive'],
    brief: 'Draw every arriving plane down to a runway, around the planes that leave.',
  },
  departures: {
    name: 'Departures',
    art: '🛫',
    does: ['depart'],
    brief: 'Launch planes that wait at a runway, then draw them out of the side of the map they want.',
  },
  ground: {
    name: 'Ground',
    art: '🚕',
    does: ['ground'],
    brief: 'Draw planes from the runway to a gate, and from the gate to a runway.',
  },
  ramp: {
    name: 'Ramp',
    art: '🧰',
    does: ['ramp'],
    brief: 'Pick a gate for every arrival, order its gate jobs, and push it back when it is ready.',
  },
  vehicles: {
    name: 'Vehicles',
    art: '⛽',
    does: ['drive'],
    brief: 'Drive the trucks to the gates that ask for them. Refill them, and clear up crashes.',
  },
}
export const lineup = [
  [],
  ['solo'],
  ['air', 'ground'],
  ['air', 'ground', 'ramp'],
  ['arrivals', 'departures', 'ground', 'ramp'],
  ['arrivals', 'departures', 'ground', 'ramp', 'vehicles'],
]
export const roleOf = (s, id) => roles[s.roles?.[id]]
export const does = (s, id, duty) => !!roleOf(s, id)?.does.includes(duty)
export const holders = (s, duty) => (s.crew ?? []).filter((id) => does(s, id, duty))
// Whether somebody has to do this job by hand.
export const manual = (s, duty) => holders(s, duty).length > 0
export const steering = (s) => (s.crew ?? []).some((id) => s.roles?.[id] === 'departures')
// The airport itself gives orders as nobody (0).
export function may(s, who, duty) {
  const on = holders(s, duty)
  return !who || !on.length || on.includes(who)
}
// The name of the job that covers a duty, for telling others to ask there.
export const keeper = (s, duty) => roleOf(s, holders(s, duty)[0])?.name ?? 'Tower'

function* orders(list) {
  if (list.length < 2) yield list
  else
    for (let i = 0; i < list.length; i++)
      for (const rest of orders([...list.slice(0, i), ...list.slice(i + 1)])) yield [list[i], ...rest]
}
// New jobs for everybody. Nobody keeps a job if that can be avoided, and
// everybody gets round to all of them.
export function dealRoles(s) {
  const jobs = lineup[Math.min(5, s.crew.length)] ?? []
  s.worked ??= {}
  const cost = (id, job) => {
    const past = s.worked[id] ?? []
    return past.filter((j) => j === job).length + (past.at(-1) === job ? 10 : 0)
  }
  let best = Infinity,
    chosen
  for (const [i, order] of [...orders(jobs)].entries()) {
    const total =
      s.crew.reduce((n, id, k) => n + cost(id, order[k]), 0) + 0.9 * roll(luck(s), 'roles', s.shift, i)
    if (total < best) [best, chosen] = [total, order]
  }
  s.roles = {}
  s.crew.forEach((id, k) => {
    s.roles[id] = chosen[k]
    ;(s.worked[id] ??= []).push(chosen[k])
  })
}
// Everybody on duty passes their job on to the next person.
export function passJobs(s) {
  const on = s.crew.filter((id) => s.roles[id])
  if (on.length < 2) return false
  const jobs = on.map((id) => s.roles[id])
  on.forEach((id, i) => (s.roles[id] = jobs[(i + 1) % on.length]))
  return true
}
