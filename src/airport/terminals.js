// What sets the gates of each terminal apart from those of T1. The players see
// `art` on every gate and `facts` before they build. movement.js, pressure.js
// and taxiing.js apply the numbers.
export const traits = {
  T2: {
    art: '⚡',
    jobs: 0.6,
    facts: [{ text: 'Gate jobs take 40% less time here', good: true }],
  },
  T3: {
    art: '⛽',
    fuel: 1,
    bags: 1.6,
    facts: [
      { text: 'Fuel takes 1s here', good: true },
      { text: 'Bags take 60% longer here', good: false },
    ],
  },
  T4: {
    art: '🕒',
    due: 25,
    facts: [{ text: 'Departure clocks are 25s longer here', good: true }],
  },
  TW: {
    art: '🚌',
    bags: 1.6,
    drivesOut: true,
    facts: [
      { text: 'Planes leave without backing out', good: true },
      { text: 'Bags take 60% longer here', good: false },
    ],
  },
}
export const traitOf = (stand) => traits[stand?.terminal] ?? {}
