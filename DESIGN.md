# Runway Roulette · The airport is the puzzle

This is the design brief, compiled from the original five pillars and the later unified-map and ground-logistics brief. [The ledger](ROADMAP.md) tracks what actually ships. The examples describe long-term targets. [Airport growth](AIRPORT.md) covers the implemented systems and project catalog.

## Experience

One to five friends join a private-by-code airport from separate desktop browsers. A controller is a cursor above a miniature metropolitan airport. There is no avatar, split screen or separate management screen. See teammates point, select, draw and commit actions in world space even at different zooms. Each person can pan, inspect, zoom out or follow a crisis without moving anyone else's camera. Keep solo viable and make extra hands useful.

A mostly vertical orthographic view leaves just enough tilt to read height. The apron occupies the middle and the surrounding city is the airspace. Airborne planes are bright and slightly larger, with soft displaced shadows. Wheels, service roads and painted lines meet at ground level. Favor chunky readable silhouettes, playful colors and exaggerated but coherent motion. The humor comes from seeing an absurd decision produce a predictable mess.

**Test for every new feature** — Can players see trouble coming, explain who needed what, and find a way out? A successful group should earn a harder airport through its choices. Avoid arbitrary repeated disasters, passive spreadsheets, ticket pricing and freeform terminal construction.

## A shift and its consequences

1. Read the airport together. Check winds, available paths, gate space, weather and the next arrival bank. Give 60–90 seconds of notice for major disruptions such as a presidential photo op, closure or restricted airspace. Use a satirical airport bulletin with a countdown and map footprint.
2. Sequence mixed arrivals, draw or choose approach paths and holding loops, and make space for departures. Holding buys time at a fuel cost. Stacking three planes can synchronize three fuel emergencies later.
3. Tower clears the shared runway. Ground assigns a compatible gate and taxi path. A gate backlog should eventually spill onto the taxiway, block a pushback and force a go-around. An aborted flight climbs back into Approach's workload with fuel already spent.
4. Unload baggage, refuel, de-ice when needed, attach the tug and launch. Service vehicles compete for routes and runway crossings. Arrival banks fill gates, then departure banks expose bad sequencing. Let the crew recover before the next pulse.
5. Finish the shift before calling the board. Freeze the simulation for up to 15 seconds. Show two concrete trade-offs and affected map areas. Resolve votes, show what won, then play on the changed map. Persist geometry, contracts and delay debt across shifts in one run. End with a recap that connects decisions to delays, incidents and throughput.

## Interaction and teamwork

Start with direct clicks on aircraft, paths and gates. Extend to drawn splines, drag tethers from service vehicles, hold-short lights, runway-direction arrows and a conspicuous go-around control. Preview the route, conflict and expected action before commitment. Show the other controller's color, number and current intent. Confirm a handoff visibly. Give a stranded pilot on the wrong frequency a warning and a recovery path before they drift into restricted space.

| Optional station | Useful information and actions | Shared consequence |
| --- | --- | --- |
| Approach / departure, possibly east and west | Fuel, altitude, storms, vectoring, speed and holding stacks | A tight sequence leaves no departure gap. A missed approach returns here. |
| Tower | Wind shear, runway friction, debris, clearances and reversals | A late crossing can invalidate final approach. |
| Ground / ramp | Gate compatibility, turnaround times, taxi paths, fuel, baggage, de-icers, tugs, sweepers and plows | A service shortcut can foul an active lane. |
| Ops / flex | Airline patience, VIP limos, passengers, bird cannons, radar repairs and stray animals | Divert a teammate to fix a problem or accept its cost. |

Use soft specialties, useful overlays or faster actions. Anyone can intervene. Require the action sequence even in solo play, without requiring a second human. Experiment with radio overlap garbling simultaneous transmissions and a failing radar losing altitude tags until another cursor repairs it. Always keep critical warnings legible.

**Visual progression** — Progress bars are scaffolding. Replace gate timers with animated workers tossing bags, luggage trains, fuel hoses filling, de-icing spray and tug coupling and pushback. Transition fuel bars to shrinking rings. Use smoke, flashing beacons, brake lights and stopped traffic to show jams in place. Retain accessible numerical or symbolic cues and reduced-motion feedback. Sound should reinforce actions without carrying essential information alone.

## Generate a city that changes the rules

Build a reproducible district from a room seed. Reserve runway envelopes and safe routes before filling parcels. Model roads, taxiways, gates, fixes and crossings as connected paths with capacity. Give modular buildings footprints, heights, entrances and airspace constraints. Separate simulation geometry from render detail. Validate reachability and a recovery route after every mutation. Keep the same neighborhood identifiable between shifts.

- Start with a regional strip. Expand onto awkward parcels, add a crossing runway or a bargain terminal across active pavement. Construction closes Charlie for repaving or a fiberglass mascot and creates a single-lane deadlock.
- Condos under final introduce altitude floors, curved approaches, curfews and noise fines. The mayor's house prompts angry calls. A downtown tower can close a departure corridor. Place visible neighborhoods under their restrictions.
- Sell an approach fix to a slow advertising blimp or route sightseeing helicopters through departures. Let players see the orbit in advance.
- Evolve a single storm across an arrival fix, the holding stack and final approach. Rotate wind gradually through 180 degrees, reversing arrivals, departures and ground flow together. Telegraph the transition and allow time to unwind traffic.

## Traffic is a sorting puzzle

Mix a 90-knot student with a 250-knot business jet. Offer wider vectors or short side strips. Students can turn incorrectly or vacate slowly. Budget carriers start with thin reserves and dislike long taxi routes. VIPs demand priority and escalate delays politically. Medevac helicopters cut diagonally to a helipad. Heavy and Super aircraft leave wake that can upset light traffic. Show the buffer so crews can group similar weights or pay the throughput cost of spacing.

## Board proposal library

| Offer | Gain | Lasting complication |
| --- | --- | --- |
| MegaCargo | Extra capacity, eventually another runway | Heavy jets consume spacing and leave wake |
| Downtown casino | Automated service or de-icing | A tower blocks an eastern corridor |
| Budget airline | A small gate | About 30% less fuel on contracted arrivals |
| Outsource ramp | Savings and two fuel trucks | Dropped luggage can obstruct taxiways |
| Automated winter service | Faster turnarounds | Lose Taxiway B |

**Target 15-second incident** — Ramp rushes a VIP's bags across Charlie and drops a suitcase. Ground brakes a budget jet with its tail across the hold line. Tower waves off a heavy. Its wake threatens a student while a sweeper needs the runway and the presidential countdown expires. Each link should be visible, avoidable and attributable to a player decision.

## Rendering and networking contract

Keep the simulation authoritative per room. Transmit compact commands, seeds, changed rules and time, never a network update per decorative car. Interpolate motion locally. Batch static districts and instance repeated silhouettes, pool moving objects, reuse materials and buffers, cull distant detail and avoid hundreds of DOM labels or shadow passes. Keep high-detail animation near the action. Benchmark hundreds of moving objects separately from hundreds of simulated flights. Track frame time, draw calls, triangle count, memory growth and network load on actual laptops before claiming a performance target. Aim for 60 fps at 1080p with a lower-detail fallback.

## Street and route implementation notes

**City plan.** `planCity(seed, projects)` decides land use and public roads. The city renderer and the airport survey use the same generated lots. In planning coordinates, `zoneAt(x,z)` returns a use and `world(x,z)` maps it onto the riverbank or historic survey. Keep tools and tests explicit about which coordinate system they use. This is a deterministic layout with seeded variations, not a population simulation.

- Four arterial crossings link the banks. Downtown uses narrow blocks and a square. Its older neighbor follows an angled survey that terminates at the airport boulevard. Local roads end at district boundaries where a full intersection would be redundant.
- The western approach has an open greenbelt. Beyond it, homes face short streets. Other residential districts use a crescent or paired cul-de-sacs, landscaped setbacks and walking paths. The riverbank streets bend with the river. Outer roads and downtown stay straight.
- The airport has a freight neighbor, a development yard and a river quay. Cargo turns the yard into a depot and puts trucks on the bridge circuit. The casino takes the reserved parcel beneath a flight path. Each block has a local random stream, so the rest of the city stays recognizable.
- Expansion previews compare the affected parcels, displaced homes, street underpasses, roof restrictions and exposed households. Bridge access and the river constrain growth. The outer terminal compares two sides of the airport before claiming a site. Neighborhood reports and tower obstructions make runway choice consequential. Ambient vehicles follow sampled circuits. Congestion and construction delays remain design goals.

**References used for design.** The separation of regional goals and local street rules follows [Parish and Müller](https://people.eecs.berkeley.edu/~sequin/CS285/PAPERS/Parish_Muller01.pdf). The street-facing lots and center-to-edge density changes draw on [Citybound’s development notes](https://aeplay.org/citybound-devblog/the-beginning). Terrain and trade routes as settlement anchors appear in [Manor Lords](https://manorlords.com/). The traffic circuits use the same generated street geometry as the map, inspired by [Epic’s City Sample traffic workflow](https://dev.epicgames.com/documentation/en-us/unreal-engine/city-sample-quick-start-for-generating-a-city-and-freeway-in-unreal-engine-5).

For flight drawing, preserve deliberate changes of direction, reject small deviations and fit cubic segments with shared tangent directions. The runway fixes the last tangent. [Schneider’s digitized curve fitting work](https://lhf.impa.br/cursos/tmg/Schneider-1990.pdf) informed the tangent approach. The game uses bounded simplification and distance-based handles for live feedback. The SVG preview projects the same control points the simulation samples.

**On the ground.** A drag from a gate sketches the preferred inbound taxi path. A drag from a parked aircraft sketches its outbound path. Both favor compatible pavement close to the stroke while respecting the required stops, runway length and closures. Retain automatic routing and a keyboard reset for crews working several planes at once. A service vehicle should eventually use these same crossings so a misplaced tug creates a problem that teammates can see and resolve.
