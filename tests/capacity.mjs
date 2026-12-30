import { blueprint, blueprints } from '../src/airport/blueprints.js'
import { exercise } from '../src/game/simulation.js'
const rows = []
for (const mode of Object.keys(blueprints)) {
  for (const crew of [1, 5]) {
    const { state: s, peak, commands, peakPayload } = exercise(21, blueprint(21, mode), crew, 4)
    rows.push({
      mode,
      crew,
      peak,
      shift: s.shift,
      remaining: Math.round(s.time),
      lives: s.lives,
      points: s.score,
      landed: s.stats.landed,
      launched: s.stats.launched,
      commands,
      peakPayload,
    })
  }
}
console.table(rows)
