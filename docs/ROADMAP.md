# Runway Roulette · Development ledger

Updated 2026-12-29 · Playable desktop prototype for private games with friends · Public release is a distant, low priority

[Original game direction and event library](DESIGN.md) · [Airport architecture and project catalog](AIRPORT.md) · [Controls and verification commands](../README.md)

## Game direction

An online party game for 1–5 friends per room on laptops and desktops. Phones and tablets are out of scope. Each group runs a separate airport. Everyone sees the same mostly overhead metropolitan airport through their own browser and controls their own camera. Solo play uses the same rules. Keep every job accessible to everyone. Difficulty should come from shared equipment, traffic and decisions players made together.

## Current build

| Area | Playable today | Next test or limitation |
| --- | --- | --- |
| Rooms | Independent rooms with six-character codes, invitation links, visible crew pointers, selected callsigns, handoff, shared pause and restart. Brief disconnects reserve the seat for 45 seconds and release assigned flights. | Test real internet loss, stale sockets and five people on different networks. |
| Simulation | The server advances each room at 10 Hz. Two or four 120-second shifts share jobs, aircraft, score and lives. Demand depends on crew and runway capacity. Three or four opening aircraft can grow to five through eight active flights. | Measure human workload and explain delays in the recap. |
| Workshop | Seven starting layouts plus a generator. Compare airfield, land and airspace, add projects, remove dependents, undo, copy a plan or create a room. | Support more orientations, new survey areas and phased construction. |
| Airport | Extend or connect terminals, survey T4, refit gates, add remote stands, freight aprons, fuel service, winter treatment, taxi bypasses and parallel or crossing strips. Reverse direction or close a lane. | Expand the current modular construction system and test new seeds at every mutation. |
| Air and ground | Draw a smoothed approach, choose a runway, preview a gate, trace either taxi leg or use automatic routing. Timed crossings, wake and pad occupancy can block clearances. Go around, hold or divert. | Add hold-short controls and airborne conflict warnings. |
| Ramp | Shared baggage, pallet loaders, fuel and tug crews with animated vehicles, hoses, loading and spray. | **Progress bars are temporary.** Replace them with legible full service animations and independent vehicle paths. |
| City | Each seed grows a river, an old town, radial avenues, a motorway and neighborhoods subdivided to fit between them. The airport boundary follows its pavement, absorbs leftover blocks and pushes avenues around itself, with an underpass only where a detour would be unreasonable. A boulevard and a convention center change demand and income. New homes, a tower and neighborhood reports affect play. | Model road congestion, affected businesses and residents responding over several shifts. |
| Board | 28 projects with prerequisites and exclusions. Up to three illustrated proposals show construction and city impacts. All present voting or 15 seconds ends the ballot. Leftmost wins a tie. | Show the consequences of each vote at shift end and balance choices through party tests. |
| Desktop | Independent zoom, pan and reset, mouse and keyboard commands, crew panel, help, sound and map overlays. Batched 3D assets, altitude shadows, static shadows, 460 ambient cars, low graphics and live counters. | Profile real laptop GPUs and test legibility with eight flights and five pointers. |

## Session ledger

| Date | Progress | Evidence |
| --- | --- | --- |
| 2026-12-29 | Recovered the interrupted WSL project with island scene, flight simulation, WebSocket server, crew controls and sponsor system. | Baseline tests and production build passed. |
| 2026-12-29 | Targeted desktop and laptop screens. Added keyboard selection, low graphics mode and independent camera controls. | Chromium co-op checks at 1366×768 and 1920×1080. |
| 2026-12-29 | Added shared baggage, fuel and pushback vehicles, service progress, departure checks and a timed board vote. | Simulation checks cover equipment contention. Two browsers alternated service steps and launched a flight. |
| 2026-12-29 | Added the room lobby, server-generated codes, invalid-room handling, a leave action and isolation checks. | Server checks cover two concurrent airports, five-player capacity, a rejected sixth player and invalid codes. |
| 2026-12-29 | Compiled both original briefs and replaced the island with the first seeded metro layout. Added route and gate choice, shared map cursors, ambient traffic, and two linked shifts. | Simulation tests cover both district orientations and both contracts. The solo simulation plays two full shifts under each contract. |
| 2026-12-29 | Expanded the camera footprint, animated idle circuits, added drawn approaches, seeded turnoffs, street-following cars, compact desktop controls and three development previews. | Two-browser co-op passed. A scripted browser fixture exercised both gestures and the express vote. Sample opening view used 17 draws and 83,766 triangles. |
| 2026-12-29 | Replaced Voronoi streets with curved districts and a river corridor. Added live Bézier correction, automatic final alignment and direction markers. | Seven tests passed, including tangent continuity and preview agreement. Browser gesture and room tests passed. An opening river layout measured 17 draws and roughly 119k triangles. |
| 2026-12-29 | Added a seeded city plan, district-specific streets and lots, four bridges, a freight route and six river vessels. | All nine tests and the two-browser flight passed. Road circuits checked across 60 seeds. Rendered three seeds including Cargo and Casino changes in Chromium at 18 draw calls per view. |
| 2026-12-29 | Introduced shared airfield geometry, graded gates, directed taxi paths, clearance windows and 19 additive projects. City blocks and runway envelopes share world coordinates. | All legal project pairs across 12 starting variants and 48 cumulative build sequences compiled. Tested separate parallel movements, protected crossings, de-icing, changed thresholds and noise fines. |
| 2026-12-29 | Added the desktop Airport workshop, six layout choices including a city-aware generator, project previews, undo, shareable plans and two or four shifts. | All 22 tests passed. Chromium loaded a modified plan, launched a room, joined a second browser and landed on 09R at N2. Checked three overlay modes at 1440×900 and 1366×768. |
| 2026-12-29 | Strengthened land and geometry validation and added paved aprons, service equipment, touchdown markings and street portals. | 25 tests passed, including parcel holes, disconnected pavement, precise portals, bridge protection, unsafe stands, link endpoints and short takeoff rolls. |
| 2026-12-29 | Added a city-scored outer terminal with variable gate frontage, a wide extension, and a return loop. Reused traffic samples on same-seed map changes. | Tested T4 site scoring across 24 cities, closure detours over 18 seeds, and a real K1 arrival. A 13-gate Metro gateway preview used 5 draws and the live opening used 18 at 1536×864. |
| 2026-12-29 | Added drawn taxi-in and departure routes, rounded turns, entry markers, amber pavement previews, travel estimates and X to restore automatic routing. | Traced a long arrival on one Chromium page and cleared it from a second page, then drew a departure and restored automatic routing. Regression checks cover early exits, direction, service stops and changes of runway. |
| 2026-12-29 | Built westbound entries for 27R, 27L and 02 plus an Alpha resurfacing project that requires a bypass. Added directional noise fines. | Verified all three reversed runways from final to departure, an in-flight change of operating plan, detours around a real closure and departure-specific fines near homes. |
| 2026-12-29 | Promoted city lots, dimensions and roof heights into the shared plan. Site selection, the board and both map layers now use specific displaced buildings and exposed homes. | Across six cities, every retained building cleared the acquired footprint without any lot relocation. Fourteen more cities passed rendered-height checks at every roof corner. Rechecked the workshop and two-browser room. |
| 2026-12-29 | Added a controller go-around before touchdown, smooth climb to holding, fuel cost, tower collision checks on drawn paths and automatic wave-off for an obstructed approach after a vote. | All 41 tests passed. A Chromium flight on 27R went around, released its gate and rejoined for 27L. |
| 2026-12-29 | Added a Quiet skies pact. Each jet movement can earn a quiet bonus or generate a report from the most exposed residential block. A third report incurs a fine. | Tests covered stacked estate rules, quiet movements, physical residential lots and aborted approaches. |
| 2026-12-29 | Separated passenger widebodies from freight jets and added a second cargo terminal, D2 apron and independent pallet loaders. | A generated mixed fleet used the correct stands, D2 supported both a direct 09R arrival and a de-iced departure, and two loaders worked alongside the baggage crew. |
| 2026-12-29 | Animated instanced ramp vehicles, pallet lifts, baggage carts, fuel hoses and de-icing, aligned parked headings and batched each plane into one mesh. | Five aircraft servicing simultaneously with ambient traffic used 17 draw calls at 1536×864. Checked the service animation and spray at close zoom. These are first-pass animations with timer bars. |
| 2026-12-29 | Metered traffic to the crew and independent runway capacity, raised large-airport concurrency to eight flights, added paired arrivals, fuel and booking warnings, and narrowed pavement occupation to timed segments. | Scripted four-shift trials on seed 21 completed for all eight workshop choices with both one and five simulated controllers after prioritizing urgent flights. Human balance remains open. |
| 2026-12-30 | Added same-tab reconnect, reserved seats for 45 seconds, a frozen empty room during recovery and immediate release on deliberate exit. | Chromium restored the controller, selection, runway and hold after reload. Room tests exercise ties, vote deadlines, departures and restart. |
| 2026-12-30 | Consolidated browser checks on the standard port, refreshed the ballot and city previews and documented the airport architecture, all 26 projects and extension rules. | Production build and 55 tests passed. Ran the nine browser scripts and 16 scripted four-shift trials. |
| 2026-12-29 (world rewrite) | Replaced the district templates with a city grown from its river, old town, avenues and motorway. Merged runways, taxiways and turns into one smooth paved surface. Replaced rectangular acquisitions with a polygon survey that realigns roads. Varied the starting airfield by seed. Added shadows, pitched roofs, ponds, car parks and an elevated motorway. Added Airport boulevard and Convention center. | See the results and limits below. Older rows describe the systems this replaced. |
| 2026-12-29 (roads) | Rebuilt main roads as straights joined by constant-radius curves. Added roundabouts, green triangles, signals with turn lanes and crossings, and folded motorway ramps. Expansions now relocate roads in long straights between junctions and leave stubs of the old road. Cars drive around roundabouts and turn at T junctions. | Four new road tests cover alignment, junction variety, connected branches and traffic paths. |
| 2026-12-29 (source) | Moved the source into folders by responsibility, split the largest modules, removed circular imports and formatted everything. Straightened small jogs in the airport fence. | 90 tests, the build and all nine browser scripts passed after the moves and again after the splits. |
| 2026-12-29 (interface) | Split the page script into the connection, shared session, status bar, aircraft tags, map pins, route drawing, pointers, panels and controls. | A recording of the page and its messages across 14 scripted situations matched exactly before and after. All tests and browser scripts passed. |

## Verification and limits

- `npm test` passed 90 tests, including property checks over ten seeds and five layouts: blocks and lots never overlap, the fence is one piece that covers every facility, realigned roads stay off the airfield and out of the river, and pavement is continuous. Coverage includes geometry, lot clearance, network connectivity, service capacity, movement conflicts, direction changes, wake, vote resolution, seats and separate rooms.
- `npm run capacity` ran seed 21 across all eight workshop choices with one and five simulated controllers. All 16 trials reached the end of shift four with three lives. Peak concurrency reached eight. The scripted controller prioritizes urgent aircraft, so this verifies feasibility only.
- All nine scripts behind `npm run e2e` and `npm run e2e:airports` passed in installed Chrome on Windows, against the development server. The ground script now checks which taxi link a route uses, since the camera bearing varies by seed. It also covers low graphics.
- The workshop used 7 draw calls and a live opening 14, with about 330,000–360,000 triangles and 460 ambient vehicles. On a Radeon 760M at 1920×1080, frame callbacks on Metro gateway stayed under 8 ms. That measures the main thread, not GPU time. Eight flights with five pointers has not been profiled.
- A new city takes well under 0.25 seconds to generate and is then cached. One measured project change took 263 ms to rebuild, a visible hitch in the workshop and at a shift change.
- The production JavaScript bundle is 814.3 kB minified and 227.3 kB gzipped. Vite flags the chunk size.
- Rooms live in memory on one server. The last deliberate exit or final seat expiry removes the room. Anyone with the code can take a free seat. A local server is available for trusted play. Public access and remote playtesting remain pending.

## Roadmap

### Next maintenance step · Organize the source

- [ ] Break up the long functions in `src/game/game.js` and `src/airport/layout.js`.

### 1 · Make ground conflicts visible and recoverable

- [ ] Show an occupied crossing, its controller and the estimated release time on the pavement. Let a crew hold short or release a flight. Test two crossing aircraft, a late runway reversal and a disconnected controller.
- [ ] Route a service vehicle across one live taxiway using the same reservations as aircraft. Give it a depot, route, return trip and safe wait location.
- [ ] Introduce dropped baggage and a dispatchable sweeper. Demonstrate a blocked exit, a delayed pushback, a gate shortage and a successful recovery without restarting.
- [ ] Animate crews throwing bags, pallet and belt transfers, fuel coupling, spray coverage, tug attachment and pushback. Retire each temporary timer bar when the action and completion remain clear at normal zoom. Keep an accessible status readout.

### 2 · Expand the procedural planning system

- [ ] Extend T4's site search to rotated concourses, separate piers, irregular parcels and alternative landside entrances. Preserve occupied stands and protected roads.
- [ ] Let votes reshape more of city life: transit, stadium events, commuter peaks, business districts and housing that follows access. Each should change demand, staffing or the usable airspace and appear in the streets.
- [ ] Add grade transitions, alternate winter pads and phased works. Exercise random compatible project sequences in both runway directions with traffic in motion. Track route failures, clearance margins and stranded gates.
- [ ] Show compensation and local sentiment across votes. Give a neighborhood a way to object to repeated overflights, then offer a mitigation such as a curfew, insulation or a revised flight path. Relate road queues to staffing and freight delays.
- [ ] Add visual approach separation, wind shifts, storms, snow clearing, displaced thresholds and temporary runway closures. Warn before a conflict and keep at least one escape route.

### 3 · Online reliability and performance

- [ ] Profile frame-time percentiles, memory, render calls and network load at 1366×768 and 1920×1080 through several restarts. Target 60 fps at 1080p. Stress hundreds of independently moving service actors separately from ambient cars. Evaluate splitting the production bundle.
- [ ] Add heartbeat timeouts and bounded room creation. Verify abrupt network loss during flight, a ballot and reconnect. Configure one HTTPS host with WebSocket upgrades at `/play` and test invitations across two networks.
- [ ] Run simultaneous human parties of five and two. Confirm independent clocks, scores, votes, restarts and camera movement. Verify handoff, expired invitations, reconnect and the recap under latency.

### 4 · Crew coordination and replayability

- [ ] Show route editing intent, a ping and handoff acknowledgement. Try drag-to-dispatch vehicles, custom holding loops and optional Approach, Tower, Ramp and Ops overlays. Keep every action available to a solo player.
- [ ] Test keyboard alternatives, contrast, reduced motion and label placement with eight aircraft. Keep fuel, wake, work progress and closure information near the action.
- [ ] Build sponsor pairs and incident chains from [the original briefs](DESIGN.md). Show how the winning plan affected delays, fines, diversions and completed flights in each shift recap.
- [ ] Playtest with one, two, three and five controllers. Record idle time, avoidable failures, perceived fairness and whether players could explain what went wrong. Tune demand, holding fuel and project offers.

## Maintenance

Update this ledger alongside gameplay changes. Record the date, player-visible outcome, checks run and any unverified behavior. Move completed roadmap items into the session ledger and revise the current-build table when rules change.
