import { bigGates, circling, count, elapsed, instant, refuel, seconds } from './tools.js'

// The strange half of the trouble. One is drawn per shift and lasts for that
// shift only, so two of them never meet and each may be as odd as it likes.
//   grade       1 from shift 2, 2 from shift 4, 3 from shift 7 (trouble.js)
//   bad, good   what it says on the card
//   times, plus, on, status, when    as for perks and strains
// Rules that are not here are looked up by id.
const every = 30
const beat = (s) => elapsed(s) % every
// Power is out for the last 10 of every 30 seconds.
export const powerCut = (s) => s.event === 'blackout' && beat(s) >= 20
// Whether only landings or only launches may be cleared.
export const windowFor = (s) =>
  s.event !== 'windows' ? '' : Math.floor(elapsed(s) / 15) % 2 ? 'launch' : 'land'
// Events that split the crew stop when only one of them is left.
export const alone = (s) => (s.crew?.length ?? 0) < 2
// Which half of the numbers a controller can see.
export function blindTo(s, who) {
  if (s.event !== 'halfblind' || alone(s)) return ''
  return Math.max(0, (s.crew ?? []).indexOf(who)) % 2 ? 'fuel' : 'clocks'
}
export const swapTime = 25

export const events = {
  storm: {
    name: 'Storm cell',
    art: '⛈️',
    grade: 1,
    helps: ['fuel', 'holds'],
    bad: ['A storm drifts through the airspace', 'Planes inside it burn three times the fuel'],
  },
  rush: {
    name: 'Rush hour',
    art: '🏃',
    grade: 1,
    helps: ['gap', 'gates', 'jobs'],
    bad: ['25s of nearly double arrivals'],
    good: ['Every 2nd launch during the rush earns a diversion'],
  },
  cattle: {
    name: 'Loose cattle',
    art: '🐄',
    grade: 1,
    helps: ['fuel', 'clocks'],
    bad: ['Cows cross the main runway every 25s, for 8s', 'Planes that land then go around'],
    good: ['Circling burns no fuel while they cross'],
  },
  balloons: {
    name: 'Balloon festival',
    art: '🎈',
    grade: 1,
    helps: ['fuel', 'holds'],
    bad: ['Three balloons drift through the airspace', 'Flying into one costs 15s of fuel'],
  },
  night: {
    name: 'Night flights',
    art: '🌙',
    grade: 1,
    times: { jobs: 1.5, gap: 1.2 },
    helps: ['jobs'],
    bad: ['It is dark', 'Gate jobs take 50% longer'],
    good: ['20% more time between arrivals'],
  },
  toys: {
    name: 'Toy planes',
    art: '🧸',
    grade: 1,
    times: { taxi: 1.4 },
    helps: ['gates'],
    bad: ['Planes are tiny and have no size letters'],
    good: ['They taxi 40% faster'],
  },
  shared: {
    name: 'Shared tank',
    art: '🥤',
    grade: 1,
    times: { fuel: 1.1 },
    helps: ['fuel'],
    bad: ['Every 10s, all circling planes even out their fuel'],
    good: ['Arrivals carry 10% more fuel'],
  },
  light: {
    name: 'Commuter day',
    art: '🐦',
    grade: 1,
    times: { gap: 0.8 },
    helps: ['gap', 'gates'],
    bad: ['Arrivals come 25% faster'],
    good: ['Every arrival is an S plane and fits any gate'],
  },
  skeleton: {
    name: 'Skeleton crew',
    art: '💀',
    grade: 1,
    times: { jobs: 0.33 },
    helps: ['jobs'],
    bad: ['One crew does every gate job for the whole airport'],
    good: ['It works three times as fast'],
  },
  quiet: {
    name: 'Quiet ramp',
    art: '🤫',
    grade: 1,
    times: { jobs: 0.6 },
    helps: ['jobs', 'clocks'],
    bad: ['Every landing stops all gate jobs for 5s'],
    good: ['Gate jobs take 40% less time'],
    on: { land: (s) => !!(s.now.quiet = s.clock + 5) },
    status: (s) => (s.now.quiet > s.clock ? 'jobs back in ' + seconds(s.now.quiet - s.clock) : ''),
  },
  fog: {
    name: 'Thick fog',
    art: '🌁',
    grade: 1,
    times: { burn: 0.75 },
    helps: ['crash', 'fuel'],
    bad: ['No warning before planes crash'],
    good: ['Circling burns 25% less fuel'],
  },
  autopilot: {
    name: 'Autopilot',
    art: '🤖',
    grade: 1,
    helps: ['crash', 'clocks'],
    bad: ['Planes that reach a runway take off at once, whatever is on it'],
    good: ['Departure clocks run 30% slower'],
    times: { clocks: 0.7 },
  },
  boomerang: {
    name: 'Boomerang',
    art: '🪃',
    grade: 1,
    helps: ['gap', 'gates'],
    bad: ['Diverted planes come back 25s later'],
    good: ['Diversions are free, and refill the plane'],
  },

  radar: {
    name: 'Radar outage',
    art: '📡',
    grade: 2,
    times: { gap: 1.15 },
    helps: ['fuel'],
    bad: ['Fuel shows only for the plane you select', 'No warning arrows on the border'],
    good: ['15% more time between arrivals'],
  },
  twins: {
    name: 'Twin flights',
    art: '👯',
    grade: 2,
    times: { gap: 1.7 },
    helps: ['gates', 'fuel'],
    bad: ['Arrivals come in pairs'],
    good: ['Landing both within 25s makes 2 gate jobs instant'],
  },
  drifters: {
    name: 'Drifting holds',
    art: '🫧',
    grade: 2,
    helps: ['fuel', 'holds'],
    bad: ['Every 14s, circling planes drift one tile'],
  },
  meteors: {
    name: 'Meteor shower',
    art: '☄️',
    grade: 2,
    helps: ['fuel', 'holds'],
    bad: [
      'Every 16s a meteor aims at a hold and burns half its fuel',
      'The tile glows red first: move the hold',
    ],
    status: (s) => (s.strike ? 'impact in ' + seconds(s.strike.wait) : ''),
  },
  disco: {
    name: 'Disco',
    art: '🪩',
    grade: 2,
    times: { speed: 1.25 },
    helps: ['fuel', 'clocks'],
    bad: ['Everything changes color', 'Planes fly 25% faster'],
    good: ['Every 3rd landing or launch in a row within 12s makes a gate job instant'],
    on: {
      move(s, p, e) {
        s.now.streak = e.gap <= 12 ? (s.now.streak ?? 0) + 1 : 1
        return s.now.streak % 3 === 0 && instant(s)
      },
    },
    status(s) {
      const left = 12 - (s.clock - (s.lastMove?.at ?? -99))
      return left > 0 && s.now.streak ? s.now.streak + ' in a row · ' + seconds(left) : ''
    },
  },
  inflated: {
    name: 'Inflatable planes',
    art: '🎏',
    grade: 2,
    times: { burn: 0.7 },
    helps: ['crash', 'holds'],
    bad: ['Planes are enormous and touch from much farther away'],
    good: ['Circling burns 30% less fuel'],
  },
  race: {
    name: 'Air race',
    art: '🏁',
    grade: 2,
    times: { speed: 1.8, fuel: 0.7 },
    helps: ['fuel'],
    bad: ['Arrivals carry 30% less fuel'],
    good: ['Planes fly 80% faster'],
  },
  windows: {
    name: 'Runway windows',
    art: '🚦',
    grade: 2,
    times: { speed: 1.35, taxi: 1.35 },
    helps: ['fuel', 'clocks'],
    bad: [
      'Every 15s, runways switch between landings only and launches only',
      'Planes that land at the wrong time go around',
    ],
    good: ['Planes fly and taxi 35% faster'],
    status: (s) => (windowFor(s) === 'land' ? 'landings ' : 'launches ') + seconds(15 - (elapsed(s) % 15)),
  },
  oneroute: {
    name: 'One at a time',
    art: '☝️',
    grade: 2,
    times: { speed: 1.6, taxi: 1.6 },
    helps: ['fuel', 'speed'],
    bad: ['Only one plane may be on a line to a runway at a time'],
    good: ['Planes fly and taxi 60% faster'],
  },
  blackout: {
    name: 'Power cuts',
    art: '🔌',
    grade: 2,
    helps: ['clocks', 'jobs'],
    bad: ['Gate jobs stop for 10s in every 30s'],
    good: ['Departure clocks stop too'],
    status: (s) => (powerCut(s) ? 'back in ' + seconds(every - beat(s)) : 'out in ' + seconds(20 - beat(s))),
  },
  closures: {
    name: 'Gate closures',
    art: '🚧',
    grade: 2,
    helps: ['gates', 'fuel', 'gap'],
    bad: ['Some gates take no arrivals. The closures move every 30s'],
    status: (s) => 'move in ' + seconds(every - beat(s)),
  },
  inverted: {
    name: 'Reversed wakes',
    art: '🔃',
    grade: 2,
    helps: ['fuel', 'big'],
    bad: ['S planes leave an 8s wake'],
    good: ['L planes leave none'],
  },
  desks: {
    name: 'Musical chairs',
    art: '🪑',
    grade: 2,
    when: (s) => s.controllers > 1,
    helps: ['jobs', 'crew'],
    bad: ['Every 25s, everybody passes their job on to the next person'],
    good: ['Each swap makes 2 gate jobs instant'],
    on: { second: (s, p, e) => e.passed > 0 && e.passed % swapTime === 0 && instant(s, 2) },
    status: (s) => 'swap in ' + seconds(swapTime - (elapsed(s) % swapTime)),
  },
  halfblind: {
    name: 'Split screens',
    art: '🙈',
    grade: 2,
    when: (s) => s.controllers > 1,
    helps: ['fuel', 'clocks', 'crew'],
    bad: ['Half the crew cannot see fuel, the other half cannot see departure clocks'],
    good: ['Departure clocks run 20% slower'],
    times: { clocks: 0.8 },
  },
  jumbo: {
    name: 'Jumbo day',
    art: '🐘',
    grade: 2,
    when: (s) => bigGates(s) > 1,
    times: { gap: 1.15 },
    helps: ['big', 'gates'],
    bad: ['Every other arrival is an L plane'],
    good: ['15% more time between arrivals'],
  },
  vip: {
    name: 'Presidential visit',
    art: '🎩',
    grade: 2,
    helps: ['gates', 'speed'],
    bad: ['Two ★ flights must land within 60s, or each costs a life. They cannot divert'],
    good: ['Each one landed in time earns 2 diversions'],
    on: {
      spawn(s, p) {
        if ([1, 4].includes(count(s, 'vips'))) p.vip = 60 + p.leg.time
      },
    },
  },

  ufo: {
    name: 'Unidentified visitor',
    art: '🛸',
    grade: 3,
    helps: ['holds'],
    bad: ['A UFO takes planes out of their holds and drops them anywhere'],
    good: ['They come back with full tanks'],
    status: (s) => (s.ufo?.target ? 'beam in ' + seconds(s.ufo.wait) : ''),
  },
  moon: {
    name: 'Moon gravity',
    art: '🌕',
    grade: 3,
    times: { speed: 0.55, burn: 0 },
    helps: ['speed', 'clocks'],
    bad: ['Planes float along 45% slower'],
    good: ['Circling burns no fuel at all'],
  },
  bouncy: {
    name: 'Rubber runway',
    art: '🏀',
    grade: 3,
    helps: ['fuel', 'gap'],
    bad: ['One landing in three bounces back into the air'],
    good: ['Every bounce adds 25s of fuel'],
  },
  ghosts: {
    name: 'Ghost flights',
    art: '👻',
    grade: 3,
    times: { gap: 0.7 },
    helps: ['gap', 'gates', 'jobs'],
    bad: ['Arrivals come 30% sooner'],
    good: ['Planes in the air pass straight through each other'],
  },
  frozen: {
    name: 'Time freeze',
    art: '🧊',
    grade: 3,
    times: { clocks: 0, gap: 0.65 },
    helps: ['gap', 'fuel', 'gates'],
    bad: ['Arrivals come 35% sooner'],
    good: ['Departure clocks do not move'],
  },
  mayday: {
    name: 'Mayday, Mayday',
    art: '🆘',
    grade: 3,
    plus: { mayday: 40 },
    helps: ['fuel', 'speed'],
    bad: ['4 arrivals in 10 are Maydays, low on fuel'],
    good: ['Landing one gives every circling plane 8s of fuel'],
    on: { land: (s, p) => !!p.mayday && refuel(circling(s), 8) },
  },
}
