import { bigGates } from './tools.js'

// The permanent half of the trouble: one plain step worse after every shift.
// `times` multiplies once per level and `plus` adds once per level. The names
// of the numbers are explained in effects.js.
export const strainLevels = 3
export const strains = {
  traffic: {
    name: 'More traffic',
    art: '🛬',
    times: { gap: 0.94 },
    text: (n) => 'Arrivals come ' + [6, 12, 17][n - 1] + '% sooner',
    helps: ['gap', 'gates'],
  },
  tanks: {
    name: 'Thin tanks',
    art: '⛽',
    times: { fuel: 0.92 },
    text: (n) => 'Arrivals carry ' + [8, 15, 22][n - 1] + '% less fuel',
    helps: ['fuel'],
  },
  hurry: {
    name: 'Tight schedules',
    art: '⏱️',
    plus: { due: -5 },
    text: (n) => 'Departure clocks are ' + 5 * n + 's shorter',
    helps: ['clocks', 'jobs'],
  },
  crew: {
    name: 'Tired crews',
    art: '🧰',
    times: { jobs: 1.1 },
    text: (n) => 'Gate jobs take ' + [10, 21, 33][n - 1] + '% longer',
    helps: ['jobs'],
  },
  engines: {
    name: 'Old engines',
    art: '🆘',
    plus: { mayday: 6 },
    text: (n) => 6 * n + '% of arrivals are Maydays, low on fuel',
    helps: ['fuel', 'diversions'],
  },
  heavy: {
    name: 'Heavy season',
    art: '🐘',
    plus: { heavies: 7 },
    when: (s) => bigGates(s) > 1,
    text: (n) => 7 * n + '% more arrivals are L planes',
    helps: ['big', 'gates'],
  },
  spacing: {
    name: 'Runway spacing',
    art: '↔️',
    plus: { spacing: 1 },
    text: (n) => 'Runways close for ' + n + 's after every landing and launch',
    helps: ['gap', 'speed'],
  },
  temper: {
    name: 'Short tempers',
    art: '😤',
    plus: { patience: -5 },
    text: (n) => 'Late planes cost a life ' + 5 * n + 's sooner',
    helps: ['clocks', 'jobs'],
  },
  thick: {
    name: 'Thick air',
    art: '🌫️',
    times: { speed: 0.94 },
    text: (n) => 'Planes fly ' + [6, 12, 17][n - 1] + '% slower',
    helps: ['speed', 'fuel'],
  },
  loops: {
    name: 'Costly loops',
    art: '🔄',
    times: { burn: 1.12 },
    text: (n) => 'Circling burns ' + [12, 25, 40][n - 1] + '% more fuel',
    helps: ['fuel'],
  },
  haze: {
    name: 'Haze',
    art: '🌁',
    plus: { warning: -0.8 },
    text: (n) => 'Crash warnings come ' + ['0.8', '1.6', '2.4'][n - 1] + 's later',
    helps: ['crash'],
  },
  potholes: {
    name: 'Worn taxiways',
    art: '🚧',
    times: { taxi: 0.92 },
    text: (n) => 'Planes taxi ' + [8, 15, 22][n - 1] + '% slower',
    helps: ['clocks', 'gates'],
  },
  cleaning: {
    name: 'Gate cleaning',
    art: '🧽',
    plus: { cleaning: 4 },
    text: (n) => 'A gate stays closed for ' + 4 * n + 's after its plane leaves',
    helps: ['gates', 'gap'],
  },
}
