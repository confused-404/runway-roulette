import { taxiRoute } from './airfield.js'
import { segmentDistance } from '../geometry/geometry.js'
import { proposal } from './planning.js'
import { projects } from './projects.js'
import { traits } from './terminals.js'

const className = ['', 'S', 'M', 'L']
const mainId = '09'

// Effects that are rules rather than geometry, checked against the code:
// express (arrivals.js demand), deice (game.js Taxiing, pressure.js turnaround),
// casino and transfer (movement.js baseSeconds, planning.js obstacle),
// maintenance (movement.js serviceCapacity), estates (shifts.js construct,
// planning.js arrivalNoise), council (community.js), boulevard (pressure.js
// turnaround, civic.js paceFactor), convention (civic.js rushTime), sorting
// (movement.js, arrivals.js heavyInterval), the terminals (terminals.js), cargo (game.js Departing) and wide
// (pressure.js wakeOf), repave (pressure.js taxiPace).
const ruleFacts = {
  express: [
    { text: 'Midfield launches are faster', good: true },
    { text: 'Arrivals come faster', good: false },
  ],
  deice: [
    { text: 'M and L clocks 20s longer', good: true },
    { text: 'Jets stop 3s before takeoff', good: false },
  ],
  casino: [
    { text: 'Gate jobs take half the time', good: true },
    { text: 'Tower closes some airspace', good: false },
  ],
  maintenance: [{ text: 'Two fuel crews', good: true }],
  estates: [
    { text: '+3 diversions now', good: true },
    { text: 'Every 3rd loud jet over the homes: −1 diversion', good: false },
  ],
  council: [
    { text: 'Every 5th quiet jet: +1 diversion', good: true },
    { text: 'Every 3rd noise report: −1 diversion', good: false },
  ],
  boulevard: [
    { text: 'Departure clocks 15s longer', good: true },
    { text: 'Arrivals about 12% sooner', good: false },
  ],
  convention: [
    { text: 'Every 2nd launch in a rush: +1 diversion', good: true },
    { text: '25s rush each shift, arrivals almost twice as fast', good: false },
  ],
  sorting: [
    { text: 'Freight loads in 5s, not 9s', good: true },
    { text: 'Heavy jets arrive more often', good: false },
  ],
  crosswind: [{ text: 'Rules out the East wing', good: false }],
  east: [{ text: 'Rules out the Crosswind strip', good: false }],
  north: traits.T2.facts,
  south: traits.T3.facts,
  district: traits.T4.facts,
  remote: traits.TW.facts,
  link: [{ text: 'Second way out for north gates', good: true }],
  ring: [{ text: 'Second way into the outer gates', good: true }],
  bypass: [{ text: 'Second taxi path across the field', good: true }],
  westbound: [{ text: 'Planes land from the other side', good: true }],
  transfer: [{ text: 'Bags at south gates take 3s', good: true }],
  cargo: [
    { text: 'Every 2nd freighter launched: +1 diversion', good: true },
    { text: 'Heavy wake blocks light planes for 6s', good: false },
  ],
  wide: [{ text: 'Heavy wake lasts 6s', good: false }],
  repave: [
    { text: 'Planes taxi 25% faster', good: true },
    { text: 'Middle of Alpha closes', good: false },
  ],
}

function gateFact(stands, label) {
  const counts = [0, 0, 0, 0]
  for (const stand of stands) counts[stand.size]++
  const parts = [1, 2, 3].filter((size) => counts[size]).map((size) => counts[size] + ' ' + className[size])
  const noun = stands.length === 1 ? 'gate' : 'gates'
  const detail = stands.length === 1 ? className[stands[0].size] : parts.join(', ')
  return { text: `+${stands.length} ${label}${noun} (${detail})`, good: true }
}

function averageTaxi(plan) {
  const first = plan.runways[0]
  const distances = []
  for (const stand of plan.stands)
    for (const operation of ['arrival', 'departure']) {
      const route = taxiRoute(plan, stand, first, stand.size, operation)
      if (route) distances.push(route.distance)
    }
  return distances.length ? distances.reduce((sum, d) => sum + d, 0) / distances.length : 0
}

function crossesOnTheWay(plan, stand) {
  const first = plan.runways[0]
  for (const operation of ['arrival', 'departure']) {
    const route = taxiRoute(plan, stand, first, stand.size, operation)
    if (!route) continue
    const crossings = route.edges.flatMap((edge) => edge.crosses)
    // Drop one crossing of the runway being used itself (the final
    // portal edge); any remaining crossing is on the way.
    const index = crossings.indexOf(first.id)
    if (index >= 0) crossings.splice(index, 1)
    if (crossings.length) return true
  }
  return false
}

function shortenedBenefit(id) {
  const sentence = projects[id].benefit.split('.')[0].trim()
  if (sentence.length <= 34) return sentence
  const cut = sentence.slice(0, 34).split(' ').slice(0, -1).join(' ')
  return cut || sentence.slice(0, 34)
}

export function facts(state, id) {
  const { before, after, change } = proposal(state, id)
  const beforePlan = before.plan,
    afterPlan = after.plan
  const found = []

  const passenger = change.stands.filter((stand) => stand.role !== 'cargo')
  const cargo = change.stands.filter((stand) => stand.role === 'cargo')
  if (passenger.length) found.push(gateFact(passenger, ''))
  if (cargo.length) found.push(gateFact(cargo, 'cargo '))

  for (const old of beforePlan.stands) {
    const next = afterPlan.stands.find((stand) => stand.id === old.id)
    if (next && next.size > old.size)
      found.push({ text: `Gate ${old.id} now fits ${className[next.size]}`, good: true })
  }

  const newRunways = change.runways
  for (const runway of newRunways) {
    found.push({ text: `+1 runway, fits ${className[runway.size]}`, good: true })
    if (runway.size < 3) found.push({ text: 'Too short for L planes', good: false })
  }
  for (const old of beforePlan.runways) {
    const next = afterPlan.runways.find((runway) => runway.id === old.id)
    if (!next) continue
    if (next.size > old.size) found.push({ text: `${old.id} now fits ${className[next.size]}`, good: true })
    if (next.length > old.length + 1) found.push({ text: 'Runway lengthened', good: true })
    if (old.axis[0] * next.axis[0] + old.axis[1] * next.axis[1] < 0)
      found.push({ text: 'Runways reverse direction', good: false })
  }

  let crossingCost = false
  for (const runway of newRunways) {
    if (runway.conflicts.length) {
      found.push({
        text: runway.conflicts.includes(mainId) ? 'Crosses the main runway' : 'Crosses another runway',
        good: false,
      })
      crossingCost = true
    }
  }
  if (change.stands.length && change.stands.some((stand) => crossesOnTheWay(afterPlan, stand))) {
    found.push({ text: 'New gates must cross a runway', good: false })
    crossingCost = true
  }
  if (!crossingCost) {
    // Count lanes that pass through the main runway without ending on it
    // (portal lanes end on the runway, so they are not crossings).
    const crossings = (plan) =>
      plan.graph.edges.filter(
        (edge) =>
          edge.crosses.includes(mainId) &&
          segmentDistance(edge.a, edge.a, plan.runways[0].a, plan.runways[0].b) > 0.01 &&
          segmentDistance(edge.b, edge.b, plan.runways[0].a, plan.runways[0].b) > 0.01,
      ).length
    if (crossings(afterPlan) > crossings(beforePlan))
      found.push({ text: 'More runway crossings', good: false })
  }

  found.push(...(ruleFacts[id] ?? []))

  if (change.homes.length)
    found.push({
      text: change.homes.length === 1 ? '1 home demolished' : `${change.homes.length} homes demolished`,
      good: false,
    })

  const beforeAvg = averageTaxi(beforePlan),
    afterAvg = averageTaxi(afterPlan)
  if (beforeAvg && afterAvg) {
    const pct = Math.round(((afterAvg - beforeAvg) / beforeAvg) * 100)
    if (pct < -8) found.push({ text: `Taxiing ${-pct}% shorter`, good: true })
    else if (pct > 8) found.push({ text: `Taxiing ${pct}% longer`, good: false })
  }

  const deduped = []
  for (const fact of found) if (!deduped.some((seen) => seen.text === fact.text)) deduped.push(fact)

  let result = deduped.slice(0, 5)
  if (!result.some((fact) => fact.good) && deduped.some((fact) => fact.good))
    result = [...result.slice(0, 4), deduped.find((fact) => fact.good)]
  if (!result.some((fact) => !fact.good) && deduped.some((fact) => !fact.good))
    result = [...result.slice(0, 4), deduped.find((fact) => !fact.good)]
  if (!result.some((fact) => fact.good))
    result = [{ text: shortenedBenefit(id), good: true }, ...result].slice(0, 5)
  return result
}
