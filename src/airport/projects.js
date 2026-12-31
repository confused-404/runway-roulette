// Project IDs form the save format. Changes are additive and applied in a
// canonical order, so distinct vote histories can produce the same plan. `tier`
// sets how often the board proposes one, and common is the default.
export const projects = {
  east: {
    name: 'East wing',
    group: 'Terminals',
    benefit: 'Extend T1 with a wide gate E.',
    cost: 'Uses the crosswind runway site.',
    excludes: ['crosswind'],
  },
  north: {
    name: 'North satellite',
    group: 'Terminals',
    benefit: 'Two new gates and a link to T1.',
    cost: 'Replaces city blocks. One west taxi throat.',
  },
  link: {
    name: 'East relief lane',
    group: 'Taxiways',
    benefit: 'Connect the satellite at both ends.',
    cost: 'A longer route around the apron.',
    needs: ['north'],
  },
  south: {
    name: 'South terminal',
    group: 'Terminals',
    benefit: 'Two gates across the runway.',
    cost: 'Taxiing aircraft must cross live pavement.',
  },
  pier: {
    name: 'South extension',
    group: 'Terminals',
    benefit: 'Extend T3 to a third, wide gate.',
    cost: 'Takes another parcel next to the airport.',
    needs: ['south'],
  },
  transfer: {
    name: 'Airside connector',
    group: 'Terminals',
    benefit: 'A tunnel links T1 and T3. Faster baggage at T3.',
    cost: 'Adds a shared baggage connection.',
    needs: ['south'],
  },
  district: {
    tier: 'uncommon',
    name: 'Outer terminal',
    group: 'Terminals',
    benefit: 'Build T4 on the lower-impact site with a passenger tunnel to T1.',
    cost: 'Long taxi to a single access lane.',
  },
  gallery: {
    name: 'Outer extension',
    group: 'Terminals',
    benefit: 'Extend T4 by one heavy bay on its reserved frontage.',
    cost: 'Takes another piece of the district.',
    needs: ['district'],
  },
  ring: {
    name: 'Outer taxi loop',
    group: 'Taxiways',
    benefit: 'Open a second entrance at the far end of T4.',
    cost: 'Requires a new strip of city land.',
    needs: ['district'],
  },
  cargo: {
    tier: 'uncommon',
    name: 'MegaCargo',
    group: 'Terminals',
    benefit: 'Cargo terminal, gate D and a freight depot. Every 2nd freighter launched earns a diversion.',
    cost: 'Heavy wake blocks light traffic for 6s.',
  },
  sorting: {
    tier: 'uncommon',
    name: 'Freight annex',
    group: 'Terminals',
    benefit: 'Add cargo gate D2, a second loader and faster pallet sorting.',
    cost: 'Heavy jets arrive more often. The new apron is across 09.',
    needs: ['cargo'],
  },
  wide: {
    name: 'Widebody refit',
    group: 'Terminals',
    benefit: 'Rebuild C for large aircraft and carry extra heavy traffic.',
    cost: 'Closing wake lasts 6s.',
  },
  remote: {
    tier: 'uncommon',
    name: 'West gates',
    group: 'Terminals',
    benefit: 'Two remote gates for light and medium flights.',
    cost: 'Longer bus transfers slow baggage.',
  },
  express: {
    name: 'Express junction',
    group: 'Taxiways',
    benefit: 'Planes can take off from the middle of the field.',
    cost: 'Arrivals come faster. Heavy jets need more pavement.',
  },
  bypass: {
    name: 'South bypass',
    group: 'Taxiways',
    benefit: 'A second east–west taxi path with two crossings.',
    cost: 'Runway crossings require a gap.',
  },
  deice: {
    name: 'Winter station',
    group: 'Services',
    benefit: 'A heated pad clears frost. Departure clocks of M and L planes are 20s longer.',
    cost: 'M and L planes use the shared pad before takeoff.',
  },
  maintenance: {
    tier: 'uncommon',
    name: 'Service hangar',
    group: 'Services',
    benefit: 'Two fuel crews and a mobile repair base.',
    cost: 'Takes another strip of the greenbelt.',
  },
  long: {
    name: 'West runway extension',
    group: 'Runways',
    benefit: 'Extend 09 west. More room for heavy departures.',
    cost: 'Approach moves closer to homes.',
  },
  parallel: {
    name: 'Parallel relief strip',
    group: 'Runways',
    benefit: 'Open 09R for simultaneous light and medium traffic.',
    cost: 'No heavies. Connect across the main runway.',
  },
  stretch: {
    name: 'South runway extension',
    group: 'Runways',
    benefit: 'Lengthen 09R for heavy traffic.',
    cost: 'More noise along the southern corridor.',
    needs: ['parallel'],
  },
  crosswind: {
    name: 'Crosswind strip',
    group: 'Runways',
    benefit: 'Add a short intersecting runway for regional flights.',
    cost: 'Shares crossings with eastbound traffic. Uses the east wing site.',
    excludes: ['east'],
  },
  westbound: {
    tier: 'rare',
    // A reversal helps nobody, so only the workshop offers it.
    workshop: true,
    name: 'Westbound operations',
    group: 'Runways',
    benefit: 'Build opposite-end entries and bring flights in over the river.',
    cost: 'Reverse the active strips. Old taxi plans reset at the shift change.',
  },
  repave: {
    tier: 'uncommon',
    name: 'Apron resurfacing',
    group: 'Taxiways',
    benefit: 'Fresh asphalt. Planes taxi 25% faster.',
    cost: 'The middle of Alpha closes. Route around the work site.',
    needs: ['bypass'],
  },
  casino: {
    tier: 'uncommon',
    name: 'Casino tower',
    group: 'City',
    benefit: 'Gate jobs take half the time.',
    cost: 'A tower blocks the airspace beside downtown.',
  },
  council: {
    tier: 'uncommon',
    name: 'Quiet skies pact',
    group: 'City',
    benefit: 'Every 5th quiet jet movement, clear of homes, earns a diversion.',
    cost: 'Every third noise report from the same block costs a diversion. Check both ends of each runway.',
    needs: ['parallel'],
  },
  estates: {
    tier: 'uncommon',
    name: 'Mayor’s garden homes',
    group: 'City',
    benefit: 'The city takes three flights off your hands: +3 diversions now.',
    cost: 'Every third loud jet over the new homes costs a diversion.',
  },
  boulevard: {
    tier: 'uncommon',
    name: 'Airport boulevard',
    group: 'City',
    benefit: 'Widen the airport road. Departure clocks are 15s longer.',
    cost: 'Easier access brings arrivals about 12% sooner. Frontage lots are cleared.',
  },
  convention: {
    tier: 'uncommon',
    name: 'Convention center',
    group: 'City',
    benefit: 'Each shift has a 25s convention rush. Every 2nd launch during it earns a diversion.',
    cost: 'Arrivals come nearly twice as fast during the rush.',
  },
}
export const projectIds = Object.keys(projects)
export function available(ids, id) {
  const p = Object.hasOwn(projects, id) && projects[id]
  return (
    !!p &&
    !ids.includes(id) &&
    (!p.needs || p.needs.every((dep) => ids.includes(dep))) &&
    (!p.excludes || !p.excludes.some((other) => ids.includes(other)))
  )
}
export function validateProjects(ids) {
  if (!Array.isArray(ids) || ids.length > projectIds.length) throw Error('Invalid project list')
  const accepted = []
  for (const id of ids) {
    if (typeof id !== 'string' || !available(accepted, id)) throw Error('Unavailable project: ' + id)
    accepted.push(id)
  }
  return accepted
}
export function history(state) {
  // Older rooms and isolated rendering fixtures only supply a single deal.
  return state.projects?.length ? state.projects : state.deal ? [state.deal] : []
}
export const has = (state, id) => history(state).includes(id)
