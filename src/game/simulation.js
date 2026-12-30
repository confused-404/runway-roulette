import { fresh, tick, command, airborne, startNextShift, services } from './game.js'
import { airfield, aircraftSize } from '../airport/airfield.js'
import { compatibleRunways, freeStands, dispatchPlan } from './movement.js'

// A reproducible capacity exercise. Commands obey the same clearance,
// ownership, fuel and equipment constraints as the room. No altered clocks
// or forced outcomes. This is deliberately a simple dispatcher, not a
// prediction of how a human crew will play.
export function exercise(seed, ids, controllers = 1, shifts = 2) {
  const s = fresh(seed, ids, shifts)
  s.controllers = controllers
  let peak = 0,
    remaining,
    peakPayload = 0
  const doAction = (p, action, to) => !command(s, p.id, action, 1, to)
  const attempt = (p) => {
    const landing = airborne(p),
      plan = airfield(s)
    const options = []
    const stands = landing ? freeStands(s, p) : plan.stands.filter((g) => g.id === p.gate)
    for (const r of compatibleRunways(plan, p)) {
      if (landing && s.wakes[r.id] > 0 && p.kind !== 4) continue
      if (landing && s.planes.some((a) => a.state === 'Landing' && a.runway === r.id)) continue
      for (const g of stands) {
        const path = dispatchPlan(s, { ...p, runway: r.id }, landing, g.id, !landing)
        if (!path) continue
        const cost =
          path.taxiTime +
          path.dwell +
          2 * (g.size - aircraftSize(p.kind)) +
          path.crossings.length +
          (r.size - aircraftSize(p.kind)) * 0.35
        options.push({ r, g, path, cost })
      }
    }
    for (const { r, g, path } of options.sort((a, b) => a.cost - b.cost).slice(0, 3)) {
      if (p.runway !== r.id && !doAction(p, 'runway', r.id)) continue
      if (!landing && path.fast) doAction(p, 'taxi', true)
      if (doAction(p, 'clear', g.id)) return true
    }
    return false
  }
  let commands = 0
  for (let t = 0; t < shifts * 1300 + 30 && s.phase !== 'over'; t++) {
    if (s.phase === 'vote') startNextShift(s, [s.offers[0]])
    if (t % 5 === 0) {
      let quota = controllers
      const arrivals = s.planes.filter(airborne).sort((a, b) => a.fuel - b.fuel)
      const atGate = s.planes.filter((p) => p.state === 'At gate')
      for (const p of atGate)
        if (quota && p.step < services.length && !p.remaining && doAction(p, 'service')) {
          quota--
          commands++
        }
      const urgent = arrivals[0]?.fuel < 27
      const launches = atGate.filter((p) => p.step === services.length)
      // Leave the next gap to a low-fuel arrival. A lighter flight with a
      // longer approach must not jump the queue because it happens to fit.
      const order = urgent
        ? freeStands(s, arrivals[0]).length
          ? [arrivals[0]]
          : launches
        : [...launches, ...arrivals]
      for (const p of order) {
        if (!quota) break
        if (attempt(p)) {
          quota--
          commands++
        }
      }
      for (const p of arrivals)
        if (quota && p.state === 'Inbound') {
          doAction(p, 'hold')
          commands++
          quota--
        }
      peak = Math.max(peak, s.planes.length)
      if (t % 10 === 0) peakPayload = Math.max(peakPayload, JSON.stringify(s).length)
    }
    tick(s, 0.1)
  }
  return { state: s, peak, commands, peakPayload }
}
