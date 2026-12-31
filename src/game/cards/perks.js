import { airfield } from '../../airport/airfield.js'
import { mainId } from '../../airport/ids.js'
import {
  bigGates,
  canHeal,
  circling,
  count,
  delay,
  earn,
  elapsed,
  heal,
  heaviesFly,
  instant,
  luckyGate,
  parked,
  refuel,
  seconds,
  sizeOf,
  total,
} from './tools.js'

// The good cards. Each perk has one main number, n, that grows with its level:
//   base, grow, max   the first value, how repeats add (effects.js), top level
//   table             the values themselves, when a formula would not fit
//   text(n)           what it does. There is no other description
//   stats(n, s, p)    percentages and amounts it adds to the shared numbers
//   on                hooks (s, p, e, n) for land, launch, move, job, close,
//                     shift, divert, moved, wave, second, hurt. They return whether they acted
//   now(s, n, tools)  what happens once, when it is taken
//   instant           acts once and is not kept
//   bad(n)            the price. Any card with one is a bargain
//   helps             what it is good against, so the board can offer an answer
//   status(s, n)      a live note for its badge
const until = (s, key) => Math.max(0, (s.now[key] ?? 0) - s.clock)
const running = (s, key) => (until(s, key) > 0 ? seconds(until(s, key)) : '')
const others = (planes, p) => planes.filter((q) => q !== p)
const strainCount = (s) => Object.values(s.strains ?? {}).reduce((a, b) => a + b, 0)
const wake = (s) => Object.values(s.wakes).some((t) => t > 0)
const finish = (planes) => {
  for (const p of planes) p.remaining = 0
  return planes.length > 0
}
// The two gates farthest from the middle of the main runway.
export function farGates(s) {
  const plan = airfield(s),
    r = plan.runways.find((q) => q.id === mainId) ?? plan.runways[0]
  const far = (g) => Math.hypot(g.at[0] - (r.a[0] + r.b[0]) / 2, g.at[1] - (r.a[1] + r.b[1]) / 2)
  return [...plan.stands]
    .sort((a, b) => far(b) - far(a) || (a.id < b.id ? -1 : 1))
    .slice(0, 2)
    .map((g) => g.id)
}

export const perks = {
  // Plain bonuses. They stack with everything.
  coffee: {
    name: 'Strong coffee',
    art: '☕',
    base: 15,
    max: 6,
    text: (n) => 'Gate jobs are ' + n + '% faster',
    stats: (n) => ({ jobs: n }),
    helps: ['jobs'],
  },
  reserve: {
    name: 'Reserve tanks',
    art: '🛢️',
    base: 12,
    max: 6,
    text: (n) => 'Arrivals carry ' + n + '% more fuel',
    stats: (n) => ({ fuel: n }),
    helps: ['fuel'],
  },
  manners: {
    name: 'Patient passengers',
    art: '🎫',
    base: 10,
    grow: 'fading',
    max: 4,
    text: (n) => 'Departure clocks are ' + n + 's longer',
    stats: (n) => ({ due: n }),
    helps: ['clocks'],
  },
  lean: {
    name: 'Lean engines',
    art: '🍃',
    base: 25,
    grow: 'fading',
    max: 4,
    text: (n) => 'Fuel lasts ' + n + '% longer while circling',
    stats: (n) => ({ burn: n }),
    helps: ['fuel'],
  },
  tailwind: {
    name: 'Tailwind',
    art: '💨',
    base: 14,
    grow: 'fading',
    max: 4,
    text: (n) => 'Planes fly ' + n + '% faster',
    stats: (n) => ({ speed: n }),
    helps: ['speed'],
  },
  sweepers: {
    name: 'Fast taxi',
    art: '🛞',
    base: 25,
    grow: 'fading',
    max: 4,
    text: (n) => 'Planes taxi ' + n + '% faster',
    stats: (n) => ({ taxi: n }),
    helps: ['clocks', 'gates'],
  },
  grace: {
    name: 'Good excuses',
    art: '💬',
    base: 10,
    grow: 'fading',
    max: 4,
    text: (n) => 'Late planes wait ' + n + 's longer before they cost a life',
    stats: (n) => ({ patience: n }),
    helps: ['clocks'],
  },
  slots: {
    name: 'Slot control',
    art: '📋',
    tier: 'uncommon',
    base: 10,
    grow: 'fading',
    max: 4,
    text: (n) => n + '% more time between arrivals',
    stats: (n) => ({ gap: n }),
    helps: ['gap'],
  },
  neighbors: {
    name: 'Friendly neighbors',
    art: '🤝',
    tier: 'uncommon',
    base: 1,
    max: 3,
    when: (s) => !s.perks?.allfinal,
    text: (n) => n + ' extra diversion' + (n > 1 ? 's' : '') + ' each shift',
    stats: (n) => ({ diversions: n }),
    helps: ['gap', 'diversions'],
  },
  crews: {
    name: 'Second crew',
    art: '👷',
    tier: 'rare',
    base: 1,
    max: 2,
    text: (n) => n + ' more truck' + (n > 1 ? 's' : '') + ' for every gate job',
    stats: (n) => ({ crews: n }),
    helps: ['jobs'],
  },
  hourglass: {
    name: 'Broken clock',
    art: '⏳',
    tier: 'legendary',
    base: 30,
    grow: 'fading',
    max: 2,
    text: (n) => 'Departure clocks last ' + n + '% longer',
    stats: (n) => ({ clocks: n }),
    helps: ['clocks'],
  },

  // The stack: planes in the air work for you.
  siphon: {
    name: 'Shared fuel',
    art: '🧪',
    tier: 'uncommon',
    table: [2, 3, 4, 5],
    text: (n) => 'Each landing gives every circling plane ' + n + 's of fuel',
    on: { land: (s, p, e, n) => refuel(circling(s), n) },
    helps: ['fuel'],
  },
  bump: {
    name: 'Fresh air',
    art: '🪁',
    base: 8,
    max: 4,
    text: (n) => 'The first time you send a circling plane to another loop, it gains ' + n + 's of fuel',
    on: {
      moved(s, p, e, n) {
        if (p.bumped) return false
        p.bumped = true
        return refuel([p], n)
      },
    },
    helps: ['fuel', 'holds'],
  },
  circuit: {
    name: 'Second approach',
    art: '🔄',
    base: 10,
    max: 3,
    text: (n) => 'A plane that goes around gains ' + n + 's of fuel',
    on: { wave: (s, p, e, n) => refuel([p], n) },
    helps: ['fuel'],
  },
  crowd: {
    name: 'Crowded sky',
    art: '🌆',
    tier: 'uncommon',
    base: 7,
    max: 4,
    text: (n) => 'Gate jobs are ' + n + '% faster for each circling plane',
    stats: (n, s) => ({ jobs: n * circling(s).length }),
    status: (s, n) => '+' + n * circling(s).length + '%',
    helps: ['jobs', 'gap'],
  },
  formation: {
    name: 'Formation flying',
    art: '🪽',
    tier: 'uncommon',
    base: 50,
    grow: 'fading',
    max: 3,
    text: (n) => 'With 3 or more planes circling, their fuel lasts ' + n + '% longer',
    stats: (n, s) => ({ burn: circling(s).length >= 3 ? n : 0 }),
    status: (s) => (circling(s).length >= 3 ? 'on' : circling(s).length + '/3'),
    helps: ['fuel', 'gap'],
  },
  tanker: {
    name: 'Tanker plane',
    art: '🚰',
    tier: 'rare',
    table: [5, 8, 11],
    text: (n) => 'Every 15s, the circling plane with the least fuel gains ' + n + 's',
    on: {
      second: (s, p, e, n) =>
        e.at % 15 === 0 &&
        refuel(
          circling(s)
            .sort((a, b) => a.fuel - b.fuel)
            .slice(0, 1),
          n,
        ),
    },
    helps: ['fuel', 'gap'],
  },
  rested: {
    name: 'Well rested',
    art: '🛋️',
    base: 14,
    grow: 'fading',
    max: 3,
    text: (n) => 'Planes that circled 15s or more get ' + n + 's longer departure clocks',
    stats: (n, s, p) => ({ due: p?.circled >= 15 ? n : 0 }),
    helps: ['clocks', 'gap'],
  },
  longway: {
    name: 'Long approach',
    art: '🏞️',
    base: 30,
    grow: 'growing',
    max: 3,
    text: (n) => 'Planes landed on a line of 8 or more tiles get ' + n + '% faster gate jobs',
    stats: (n, s, p) => ({ jobs: p?.long ? n : 0 }),
    helps: ['jobs'],
  },

  // The pit crew: launches feed launches.
  domino: {
    name: 'Domino effect',
    art: '🧩',
    tier: 'uncommon',
    base: 3,
    grow: 'growing',
    max: 3,
    text: (n) => 'Each on-time launch gives every parked plane ' + n + 's',
    on: { launch: (s, p, e, n) => e.onTime && delay(parked(s), n) },
    helps: ['clocks'],
  },
  momentum: {
    name: 'Momentum',
    art: '♾️',
    tier: 'rare',
    base: 3,
    grow: 'growing',
    max: 3,
    text: (n) => 'Each launch makes gate jobs ' + n + '% faster until the shift ends, up to 8 times',
    stats: (n, s) => ({ jobs: n * Math.min(8, s.now.momentum ?? 0) }),
    on: { launch: (s) => count(s, 'momentum') <= 8 },
    status: (s, n) => '+' + n * Math.min(8, s.now.momentum ?? 0) + '%',
    helps: ['jobs'],
  },
  robot: {
    name: 'Robot arm',
    art: '🦾',
    tier: 'uncommon',
    table: [6, 5, 4, 3],
    text: (n) => 'Every ' + n + (n === 3 ? 'rd' : 'th') + ' gate job makes the next one instant',
    on: { job: (s, p, e, n) => total(s, 'jobs') % n === 0 && instant(s) },
    status: (s, n) => n - ((s.tally.jobs ?? 0) % n) + ' to go',
    helps: ['jobs'],
  },
  relay: {
    name: 'Standing orders',
    art: '🔁',
    tier: 'rare',
    base: 1,
    max: 2,
    text: (n) =>
      n > 1
        ? 'Every gate job starts by itself when a crew is free'
        : 'After the first gate job, the others start by themselves when a crew is free',
    // Without a ramp crew every job starts by itself anyway.
    when: (s) => Object.values(s.roles ?? {}).includes('ramp'),
    helps: ['jobs', 'gates'],
  },
  matched: {
    name: 'Matched pair',
    art: '👯',
    base: 1,
    max: 3,
    text: (n) =>
      'Launching two planes of the same size in a row makes the next ' +
      (n > 1 ? n + ' gate jobs' : 'gate job') +
      ' instant',
    on: {
      launch(s, p, e, n) {
        const same = s.tally.sizeOut === sizeOf(p)
        s.tally.sizeOut = same ? 0 : sizeOf(p)
        return same && instant(s, n)
      },
    },
    status: (s) => (s.tally.sizeOut ? 'launch ' + 'SML'[s.tally.sizeOut - 1] : ''),
    helps: ['jobs'],
  },
  pingpong: {
    name: 'In and out',
    art: '🏓',
    table: [5, 4, 3],
    text: (n) => 'Alternate landings and launches ' + n + ' times in a row for an instant gate job',
    on: {
      move(s, p, e, n) {
        s.now.pingpong = e.last && e.last.land !== e.land ? (s.now.pingpong ?? 0) + 1 : 0
        if (s.now.pingpong < n) return false
        s.now.pingpong = 0
        return instant(s)
      },
    },
    status: (s, n) => (s.now.pingpong ?? 0) + '/' + n,
    helps: ['jobs'],
  },
  redline: {
    name: 'Redline',
    art: '🏎️',
    tier: 'uncommon',
    base: 80,
    max: 3,
    text: (n) => 'Launching a late plane makes gate jobs ' + n + '% faster for 15s',
    stats: (n, s) => ({ jobs: until(s, 'redline') ? n : 0 }),
    on: { launch: (s, p) => p.due < 0 && !!(s.now.redline = s.clock + 15) },
    status: (s) => running(s, 'redline'),
    helps: ['jobs', 'clocks'],
  },
  quickturn: {
    name: 'Quick turn',
    art: '⚡',
    tier: 'uncommon',
    table: [4, 3, 2],
    when: (s) => !s.perks?.allfinal,
    text: (n) =>
      'Every ' +
      n +
      (n === 4 ? 'th' : n === 3 ? 'rd' : 'nd') +
      ' plane that leaves its gate within 25s of parking earns a diversion',
    on: { launch: (s, p, e, n) => p.stay <= 25 && total(s, 'quick') % n === 0 && earn(s) },
    status: (s, n) => ((s.tally.quick ?? 0) % n) + '/' + n,
    helps: ['diversions', 'gap'],
  },
  fullhouse: {
    name: 'Full house',
    art: '🃏',
    base: 25,
    grow: 'growing',
    max: 3,
    text: (n) => 'With 3 or more planes parked, gate jobs are ' + n + '% faster',
    stats: (n, s) => ({ jobs: parked(s).length >= 3 ? n : 0 }),
    status: (s) => (parked(s).length >= 3 ? 'on' : parked(s).length + '/3'),
    helps: ['jobs', 'gates'],
  },
  emptynest: {
    name: 'Clean sweep',
    art: '🧹',
    base: 6,
    grow: 'growing',
    max: 3,
    text: (n) => 'A launch that leaves no plane parked gives circling planes ' + n + 's of fuel',
    on: { launch: (s, p, e, n) => !parked(s).length && refuel(circling(s), n) },
    helps: ['fuel'],
  },
  doorman: {
    name: 'Lucky gate',
    art: '🚪',
    base: 60,
    grow: 'growing',
    max: 3,
    text: (n) => 'One gate each shift is lucky: gate jobs there are ' + n + '% faster',
    stats: (n, s, p) => ({ jobs: p?.gate && p.gate === luckyGate(s) ? n : 0 }),
    status: (s) => 'Gate ' + luckyGate(s),
    helps: ['jobs', 'gates'],
  },
  outer: {
    name: 'Far gates',
    art: '📍',
    base: 30,
    max: 3,
    text: (n) => 'At the two gates farthest from the main runway, gate jobs are ' + n + '% faster',
    stats: (n, s, p) => ({ jobs: p?.gate && farGates(s).includes(p.gate) ? n : 0 }),
    status: (s) => farGates(s).join(' and '),
    helps: ['jobs', 'gates'],
  },
  opening: {
    name: 'Early start',
    art: '🌅',
    base: 100,
    max: 3,
    text: (n) => 'For the first 20s of a shift, gate jobs and taxiing are ' + n + '% faster',
    stats: (n, s) => (elapsed(s) < 20 ? { jobs: n, taxi: n } : {}),
    status: (s) => (elapsed(s) < 20 ? seconds(20 - elapsed(s)) : ''),
    helps: ['jobs'],
  },
  closing: {
    name: 'Final call',
    art: '📢',
    base: 100,
    grow: 'fading',
    max: 3,
    text: (n) => 'For the last 20s of a shift, departure clocks last ' + n + '% longer',
    stats: (n, s) => ({ clocks: s.time <= 20 ? n : 0 }),
    status: (s) => (s.time <= 20 ? 'on' : ''),
    helps: ['clocks'],
  },
  headstart: {
    name: 'Overnight crew',
    art: '🔦',
    tier: 'uncommon',
    table: [1, 2, 3],
    text: (n) =>
      'Planes still parked when a shift ends start the next one with ' +
      (n > 1 ? n + ' jobs' : 'a job') +
      ' done',
    on: {
      shift(s, p, e, n) {
        for (const q of parked(s)) {
          delete q.remaining
          q.step = Math.min(3, q.step + n)
        }
        return parked(s).length > 0
      },
    },
    helps: ['jobs', 'gates'],
  },

  // Big birds: heavies and sizes.
  whale: {
    name: 'Fuel delivery',
    art: '🐋',
    tier: 'uncommon',
    base: 12,
    grow: 'fading',
    max: 3,
    when: (s) => heaviesFly(s),
    text: (n) => 'Landing an L plane gives every circling plane ' + n + 's of fuel',
    on: { land: (s, p, e, n) => sizeOf(p) === 3 && refuel(circling(s), n) },
    helps: ['fuel', 'big'],
  },
  slipstream: {
    name: 'Slipstream',
    art: '🌊',
    tier: 'uncommon',
    base: 70,
    max: 3,
    text: (n) => 'While a runway is closed by a wake, gate jobs are ' + n + '% faster',
    stats: (n, s) => ({ jobs: wake(s) ? n : 0 }),
    status: (s) => (wake(s) ? 'on' : ''),
    helps: ['jobs', 'big'],
  },
  wideload: {
    name: 'Make way',
    art: '🚛',
    tier: 'uncommon',
    base: 14,
    max: 3,
    when: (s) => heaviesFly(s),
    text: (n) => 'Launching an L plane gives every smaller parked plane ' + n + 's',
    on: {
      launch: (s, p, e, n) =>
        sizeOf(p) === 3 &&
        delay(
          parked(s).filter((q) => sizeOf(q) < 3),
          n,
        ),
    },
    helps: ['clocks', 'big'],
  },
  carpet: {
    name: 'Red carpet',
    art: '🟥',
    base: 50,
    max: 3,
    when: (s) => heaviesFly(s),
    text: (n) => 'L planes get ' + n + '% faster gate jobs and ' + Math.round(n * 0.3) + 's longer clocks',
    stats: (n, s, p) => (p && sizeOf(p) === 3 ? { jobs: n, due: Math.round(n * 0.3) } : {}),
    helps: ['big', 'jobs'],
  },
  smallfry: {
    name: 'Small fry',
    art: '🍟',
    base: 30,
    grow: 'growing',
    max: 3,
    text: (n) => 'S planes get ' + n + '% faster gate jobs',
    stats: (n, s, p) => ({ jobs: p && sizeOf(p) === 1 ? n : 0 }),
    helps: ['jobs'],
  },
  workhorse: {
    name: 'Middle class',
    art: '💺',
    base: 25,
    max: 3,
    text: (n) => 'M planes carry ' + n + '% more fuel',
    stats: (n, s, p) => ({ fuel: p && sizeOf(p) === 2 ? n : 0 }),
    helps: ['fuel'],
  },
  triplets: {
    name: 'Three of a kind',
    art: '🎳',
    base: 9,
    max: 3,
    text: (n) =>
      'Every 3rd landing or launch of the same size in a row gives circling planes ' +
      n +
      's of fuel and parked planes ' +
      n +
      's',
    on: {
      move(s, p, e, n) {
        if (e.run % 3) return false
        const air = refuel(circling(s), n)
        return delay(others(parked(s), p), n) || air
      },
    },
    status: (s) => (s.lastMove ? 'SML'[s.lastMove.size - 1] + ' ×' + (s.lastMove.run % 3) : ''),
    helps: ['fuel', 'clocks'],
  },

  // The crew: who does what.
  baton: {
    name: 'Baton pass',
    art: '🏃',
    tier: 'uncommon',
    table: [3, 2, 1],
    text: (n) =>
      (n > 1 ? 'Every ' + n + (n > 2 ? 'rd' : 'nd') + ' plane' : 'Each plane') +
      ' launched within 5s of reaching its runway makes a gate job instant',
    on: { launch: (s, p, e, n) => p.wasted <= 5 && total(s, 'baton') % n === 0 && instant(s) },
    status: (s, n) => (n > 1 ? ((s.tally.baton ?? 0) % n) + '/' + n : ''),
    helps: ['jobs', 'crew'],
  },
  fresheyes: {
    name: 'Straight in',
    art: '🎯',
    tier: 'uncommon',
    table: [1, 2, 3],
    text: (n) =>
      'A plane that circled less than 6s before landing has ' +
      (n > 1 ? n + ' of its gate jobs' : 'its first gate job') +
      ' done already',
    on: {
      land(s, p, e, n) {
        if ((p.circled ?? 0) >= 6) return false
        p.head = n
        return true
      },
    },
    helps: ['jobs', 'crew'],
  },
  tagteam: {
    name: 'Tag team',
    art: '🙌',
    tier: 'uncommon',
    base: 90,
    max: 3,
    text: (n) => 'A landing and a launch within 5s of each other make gate jobs ' + n + '% faster for 12s',
    stats: (n, s) => ({ jobs: until(s, 'tagteam') ? n : 0 }),
    on: {
      move: (s, p, e) => !!e.last && e.last.land !== e.land && e.gap <= 5 && !!(s.now.tagteam = s.clock + 12),
    },
    status: (s) => running(s, 'tagteam'),
    helps: ['jobs', 'crew'],
  },

  // Close calls: room for mistakes, and pay for nerve.
  radio: {
    name: 'Collision radar',
    art: '📟',
    base: 2,
    max: 3,
    text: (n) => 'Crash warnings come ' + n + 's sooner',
    stats: (n) => ({ warning: n }),
    helps: ['crash'],
  },
  slim: {
    name: 'Folding wings',
    art: '🪭',
    tier: 'uncommon',
    base: 20,
    grow: 'fading',
    max: 3,
    text: (n) =>
      'Planes in the air can pass ' + Math.round(100 - 100 / (1 + n / 100)) + '% closer without a crash',
    stats: (n) => ({ slim: n }),
    helps: ['crash', 'holds'],
  },
  bumpers: {
    name: 'Rubber bumpers',
    art: '🛟',
    base: 1,
    max: 3,
    text: (n) =>
      (n > 1 ? 'The first ' + n + ' bumps' : 'The first bump') + ' on the ground each shift blocks nobody',
    status: (s, n) => Math.max(0, n - (s.now.bumpers ?? 0)) + ' left',
    helps: ['crash', 'gates'],
  },
  towing: {
    name: 'Tow trucks',
    art: '🪝',
    base: 60,
    max: 3,
    text: (n) => 'Crashes and bumps clear up ' + n + '% faster',
    stats: (n) => ({ towing: n }),
    helps: ['crash', 'gates'],
  },
  nerve: {
    name: 'Close shave',
    art: '🪒',
    tier: 'rare',
    base: 1,
    max: 2,
    text: (n) =>
      'Two planes that pass very close in the air without touching make ' +
      (n > 1 ? n + ' gate jobs' : 'a gate job') +
      ' instant',
    on: { close: (s, p, e, n) => instant(s, n) },
    helps: ['jobs', 'crash'],
  },

  // Safety. At most one of these is used up by one lost life.
  voucher: {
    name: 'Apology vouchers',
    art: '🧾',
    tier: 'uncommon',
    base: 1,
    max: 2,
    text: (n) =>
      (n > 1 ? 'The first ' + n + ' late departures' : 'The first late departure') +
      ' of each shift cost' +
      (n > 1 ? '' : 's') +
      ' no life',
    status: (s, n) => n - (s.now.voucher ?? 0) + ' left',
    helps: ['clocks'],
  },
  gascan: {
    name: 'Emergency fuel',
    art: '🪂',
    tier: 'uncommon',
    base: 1,
    max: 3,
    text: (n) => (n > 1 ? n + ' times' : 'Once') + ' a shift, a plane that runs dry gets 20s of fuel',
    status: (s, n) => n - (s.now.gascan ?? 0) + ' left',
    helps: ['fuel'],
  },
  rescue: {
    name: 'Rescue team',
    art: '🚒',
    tier: 'uncommon',
    base: 1,
    max: 3,
    when: (s) => s.strains?.engines > 0 || s.event === 'mayday',
    text: (n) =>
      'Landing a Mayday finishes all running gate jobs and makes the next ' +
      (n > 1 ? n : 'one') +
      ' instant',
    on: {
      land(s, p, e, n) {
        if (!p.mayday) return false
        finish(parked(s).filter((q) => q.remaining > 0))
        instant(s, n)
        return true
      },
    },
    helps: ['jobs'],
  },
  triage: {
    name: 'Triage',
    art: '↪️',
    base: 15,
    max: 3,
    when: (s) => !s.perks?.allfinal,
    text: (n) => 'Diverting a plane gives every parked plane ' + n + 's',
    on: { divert: (s, p, e, n) => delay(parked(s), n) },
    helps: ['clocks', 'diversions'],
  },
  blackbox: {
    name: 'Black box',
    art: '⬛',
    tier: 'rare',
    base: 1,
    max: 2,
    text: (n) =>
      n > 1
        ? 'The next ' + n + ' lost lives do not count. One is used up each time'
        : 'The next lost life does not count. Then it is used up',
    helps: ['lives'],
  },
  phoenix: {
    name: 'Phoenix',
    art: '🔥',
    tier: 'legendary',
    excludes: ['glass', 'devil'],
    when: (s) => !s.sealed,
    text: () => 'When your last life goes, come back with 2. Works once',
    helps: ['lives'],
  },
  goose: {
    name: 'Golden goose',
    art: '🪿',
    tier: 'legendary',
    table: [20, 16, 12],
    excludes: ['glass'],
    when: (s) => !s.sealed,
    text: (n) => 'Every ' + n + 'th landing gives a life back, at most once a shift',
    on: {
      land(s, p, e, n) {
        if (total(s, 'goose') % n || s.now.goose || !heal(s)) return false
        count(s, 'goose')
        e.shout = 'The golden goose gives a life back'
        return true
      },
    },
    status: (s, n) => n - ((s.tally.goose ?? 0) % n) + ' to go',
    helps: ['lives'],
  },
  heart: {
    name: 'Extra heart',
    art: '💗',
    tier: 'legendary',
    base: 1,
    max: 2,
    excludes: ['glass'],
    when: (s) => !s.sealed,
    text: () => '+1 maximum life, and a life right now',
    now(s) {
      s.maxLives++
      heal(s)
    },
    helps: ['lives'],
  },
  second: {
    name: 'Second wind',
    art: '❤️‍🩹',
    tier: 'uncommon',
    instant: true,
    when: canHeal,
    text: () => 'Get a life back right now',
    now: (s) => void heal(s),
    helps: ['lives'],
  },

  // Chaos and collections: these grow with everything else.
  hazard: {
    name: 'Hazard pay',
    art: '☢️',
    tier: 'rare',
    base: 5,
    max: 3,
    when: (s) => strainCount(s) > 1,
    text: (n) => 'Gate jobs are ' + n + '% faster for each strain on the airport',
    stats: (n, s) => ({ jobs: n * strainCount(s) }),
    status: (s, n) => '+' + n * strainCount(s) + '%',
    helps: ['jobs'],
  },
  rider: {
    name: 'Storm riders',
    art: '🎢',
    tier: 'uncommon',
    base: 4,
    max: 3,
    text: (n) => 'During an event, each launch gives circling planes ' + n + 's of fuel',
    on: { launch: (s, p, e, n) => !!s.event && refuel(circling(s), n) },
    helps: ['fuel'],
  },
  streak: {
    name: 'Clean record',
    art: '⛄',
    tier: 'uncommon',
    base: 3,
    grow: 'growing',
    max: 3,
    text: (n) =>
      'Each shift in a row without losing a life adds ' + n + '% to gate job speed and fuel, up to 5 shifts',
    stats: (n, s) => ({
      jobs: n * Math.min(5, s.tally.streak ?? 0),
      fuel: n * Math.min(5, s.tally.streak ?? 0),
    }),
    on: { shift: (s) => !s.now.hurt && total(s, 'streak') > 0, hurt: (s) => void (s.tally.streak = 0) },
    status: (s, n) => '+' + n * Math.min(5, s.tally.streak ?? 0) + '%',
    helps: ['jobs', 'fuel'],
  },
  scars: {
    name: 'Battle scars',
    art: '🩹',
    tier: 'uncommon',
    base: 15,
    max: 3,
    when: (s) => (s.tally.hurt ?? 0) > 0,
    text: (n) => 'Gate jobs are ' + n + '% faster for each life lost this run, up to 5',
    stats: (n, s) => ({ jobs: n * Math.min(5, s.tally.hurt ?? 0) }),
    status: (s, n) => '+' + n * Math.min(5, s.tally.hurt ?? 0) + '%',
    helps: ['jobs'],
  },
  laststand: {
    name: 'Last stand',
    art: '🛡️',
    tier: 'rare',
    base: 60,
    grow: 'fading',
    max: 3,
    text: (n) => 'With one life left, gate jobs are ' + n + '% faster and clocks last ' + n + '% longer',
    stats: (n, s) => (s.lives === 1 ? { jobs: n, clocks: n } : {}),
    status: (s) => (s.lives === 1 ? 'on' : ''),
    helps: ['jobs', 'clocks', 'lives'],
  },
  museum: {
    name: 'Collection',
    art: '🏛️',
    tier: 'rare',
    base: 2,
    max: 3,
    when: (s) => Object.keys(s.perks ?? {}).length > 2,
    text: (n) => 'Each different perk you own, this one included, adds ' + n + '% to gate job speed and fuel',
    stats: (n, s) => ({ jobs: n * Object.keys(s.perks).length, fuel: n * Object.keys(s.perks).length }),
    status: (s, n) => '+' + n * Object.keys(s.perks).length + '%',
    helps: ['jobs', 'fuel'],
  },
  specialist: {
    name: 'Specialists',
    art: '🎓',
    tier: 'rare',
    base: 15,
    max: 3,
    when: (s) => Object.values(s.perks ?? {}).some((n) => n > 2),
    text: (n) => 'Each perk at level 3 or higher adds ' + n + '% to gate job speed and fuel',
    stats(n, s) {
      const top = Object.values(s.perks).filter((v) => v > 2).length
      return { jobs: n * top, fuel: n * top }
    },
    status: (s, n) => '+' + n * Object.values(s.perks).filter((v) => v > 2).length + '%',
    helps: ['jobs', 'fuel'],
  },
  repairs: {
    name: 'Repairs',
    art: '🔧',
    tier: 'uncommon',
    instant: true,
    when: (s) => strainCount(s) > 1,
    text: () => 'Remove one level of your worst strain',
    now(s) {
      if (!strainCount(s)) return
      const [worst] = Object.entries(s.strains).sort((a, b) => b[1] - a[1])
      if (!--s.strains[worst[0]]) delete s.strains[worst[0]]
    },
    helps: ['gap', 'fuel', 'clocks', 'jobs', 'speed'],
  },
  photocopier: {
    name: 'Photocopier',
    art: '🖨️',
    tier: 'legendary',
    instant: true,
    when: (s) => copies(s).length > 0,
    text: () => 'Your two highest perks gain a level',
    now(s) {
      for (const id of copies(s).slice(0, 2)) s.perks[id]++
    },
  },

  // Bargains: great power at a price. One may turn up instead of a perk.
  glass: {
    name: 'Glass tower',
    art: '🥂',
    tier: 'rare',
    excludes: ['phoenix', 'goose', 'heart', 'devil'],
    when: (s) => !s.sealed,
    text: () => 'Gate jobs are 120% faster, fuel lasts 60% longer and clocks last 50% longer',
    bad: () => 'You drop to one life and can never gain another',
    stats: () => ({ jobs: 120, burn: 60, clocks: 50 }),
    now(s) {
      s.lives = 1
      s.sealed = true
    },
  },
  devil: {
    name: 'Deal with the devil',
    art: '😈',
    tier: 'legendary',
    excludes: ['glass', 'phoenix'],
    when: (s) => !s.sealed && s.shift > 3,
    text: () => 'Two extra lives right now',
    bad: () => 'You can never gain another life',
    now(s) {
      s.maxLives += 2
      s.lives += 2
      s.sealed = true
    },
  },
  allfinal: {
    name: 'No way out',
    art: '⛔',
    tier: 'rare',
    base: 90,
    text: (n) => 'Gate jobs are ' + n + '% faster and arrivals carry 25% more fuel',
    bad: () => 'You lose all diversions and never get another',
    stats: (n) => ({ jobs: n, fuel: 25 }),
    now: (s) => void (s.diversions = 0),
  },
  hotgate: {
    name: 'Hot gates',
    art: '🌶️',
    tier: 'uncommon',
    base: 90,
    text: (n) => 'Gate jobs are ' + n + '% faster',
    bad: () => 'Departure clocks are 12s shorter',
    stats: (n) => ({ jobs: n, due: -12 }),
  },
  convoy: {
    name: 'Heavy convoy',
    art: '🚚',
    tier: 'rare',
    base: 2,
    when: (s) => bigGates(s) > 0,
    text: (n) => 'Landing an L plane makes the next ' + n + ' gate jobs instant',
    bad: () => 'Wakes last 3s longer, and 15% more arrivals are L planes',
    stats: () => ({ wakes: 3, heavies: 15 }),
    on: { land: (s, p, e, n) => sizeOf(p) === 3 && instant(s, n) },
  },
  nitro: {
    name: 'Nitro',
    art: '🧨',
    tier: 'uncommon',
    base: 35,
    text: (n) => 'Planes fly and taxi ' + n + '% faster',
    bad: () => 'Arrivals carry 15% less fuel',
    stats: (n) => ({ speed: n, taxi: n, fuel: -15 }),
  },
  openskies: {
    name: 'Open skies',
    art: '🌍',
    tier: 'uncommon',
    base: 2,
    when: (s) => !s.perks?.allfinal,
    text: (n) => n + ' extra diversions each shift, and one more crew for every gate job',
    bad: () => 'Arrivals come 12% sooner',
    stats: (n) => ({ diversions: n, crews: 1, gap: -12 }),
  },
  blood: {
    name: 'Blood money',
    art: '🩸',
    tier: 'rare',
    instant: true,
    when: (s) => s.lives > 1,
    text: () => 'Three random perks',
    bad: () => 'Costs one life',
    now(s, n, { random }) {
      s.lives--
      random(3)
    },
  },
  shark: {
    name: 'Loan shark',
    art: '🦈',
    tier: 'uncommon',
    instant: true,
    when: (s) => s.shift > 2,
    text: () => 'Two random uncommon or rare perks',
    bad: () => 'Two extra strains',
    now(s, n, { random, strain }) {
      random(2, ['uncommon', 'rare'])
      strain()
      strain()
    },
  },
}
// Perks that a photocopier could raise, highest level first.
function copies(s) {
  const top = (id) => perks[id].table?.length ?? perks[id].max ?? 1
  return Object.keys(s.perks ?? {})
    .filter((id) => s.perks[id] < top(id) && !perks[id].now)
    .sort((a, b) => s.perks[b] - s.perks[a])
}
