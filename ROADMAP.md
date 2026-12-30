# Runway Roulette · Development ledger

See [the complete design direction](DESIGN.md) for the two original briefs, including the longer-term event and animation library.

Last updated 2026-12-29 · Playable local prototype · Public hosting pending

## Game direction

An online party game for 1–5 friends per room on laptops and desktops. Each group runs a separate airport. Everyone sees the same mostly overhead metropolitan airport through their own browser and controls their own camera. Solo play uses the same rules. Keep every job accessible to everyone. Difficulty should come from shared equipment, traffic and decisions players made together.

## Current build

| Area | Playable now | Remaining work |
| --- | --- | --- |
| Rooms | Create a room, join by code or link, see the crew, pass a flight and leave. The server assigns unique six-character codes and caps each room at five. | Public hosting, reconnect grace period and better handling of expired invites |
| Simulation | Server runs each airport independently at 10 ticks per second. Two two-minute shifts share aircraft, equipment, score and lives. Planning an approach does not start the clock. Pause, lives, score and restart are shared. | Tune demand for solo and larger crews. Resolve stale selections after flights leave. |
| Airport | Seeded city blocks and skyline, one runway, seeded turnoffs, three or four gates, five active aircraft at most, dynamic urban traffic and a tower | Taxiway occupancy, runway direction switches and ground conflict detection |
| Approach | Select North or South, preview the approach, click a gate to reserve it, hold to conserve fuel at higher altitude, land or divert. Aircraft have different fuel and landing times. Heavy traffic leaves a six-second wake. | Enforce separation and add go-arounds |
| Ramp | A parked plane needs Bags, Fuel and Tug in order. Each job uses one shared resource of its type for three seconds, or 1.5 after the casino deal. Any teammate can dispatch the next job. | **Progress bars are temporary.** Replace them with animated baggage trains, workers tossing suitcases, hose connections, spray, tugs and pushback. Add drag assignments, service crossings and debris recovery. |
| Board | After the first shift, play freezes until everyone votes or 15 seconds elapse. Cargo adds gate D and heavy traffic. Casino closes the downtown route and halves service time. Express relocates the inner taxi spur and shortens arrival intervals. Three symbolic plans show the choices. The leftmost tied plan wins. | More trade-offs that physically change the airport, plus a summary of the winning vote |
| Controls | Visible world-space teammate pointers with selected callsigns, mouse selection, independent wheel zoom, drag pan, double-click reset, arrow-key selection, 1/2/3 actions, shared Space pause, help and sound toggle | More visible camera hints, remapping, motion and contrast options |
| Rendering | WebGL 2, instanced city blocks, 320 shader-animated cars, cached aircraft models, soft altitude shadows, optional low graphics and a draw counter | Profile sustained frame rate on real laptops and review the production bundle warning |

## Current foundation and gaps

- The seed determines parcel contents and which approach faces downtown. The zoning plan separates straight downtown blocks, an angled older neighborhood, quieter residential streets, an approach greenbelt, a freight district and curved waterfronts. Cargo develops the yard into a depot and dispatches trucks. The casino occupies a reserved parcel. The runway remains fixed while the exit and intermediate taxi junction vary by seed. A contract can open a gate or add a tower and restrict airspace. Next, derive taxi connections, approach envelopes and expansion parcels from a common validated graph.
- Drag an airplane to sketch up to ten approach samples or choose a preset. A live, outlined cubic Bézier preview uses the same geometry as the aircraft. A stroke simplifier discards small hand movements and preserves turns. Departure strokes snap to one of two legal taxi routes. Inbound taxiing follows the seeded exit. There is no segment reservation, wind or collision model yet.
- The first measured 1366×768 opening scene used 17 draws for three aircraft, the city, route preview and traffic. The 320 cars share one GPU draw and never enter room snapshots. This is a rendering workload, not 320 independently simulated aircraft. The browser check requires fewer than 30 opening draws. Real-device frame-time profiling remains open.
- Add visible cursor actions for route editing, a ping and explicit transfer acknowledgement. Current cursors show position and selected flight.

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

## Verification and limits

- Run `node districts.mjs` with the game running on port 5182 to capture seed and contract previews. Run `npm test` for gate capacity, turnaround, wake, fuel, ownership release, runway contention, room isolation and capacity.
- Run `npm run build`, then `npm start`. Run `npm run e2e` in another terminal with Playwright Chromium and its Linux dependencies installed. The browser check defaults to low graphics and tests a room join, independent zoom, map pointing, handoff, route and gate selection, service and departure.
- In this WSL environment Chromium needed `LD_LIBRARY_PATH=/tmp/browserlibs/usr/lib/x86_64-linux-gnu`. That temporary directory is machine-specific.
- The browser test uses two browser contexts on one machine. Five real remote players, long sessions, network loss and actual laptop GPU performance remain unverified.
- Rooms live in memory on one server. The last disconnect deletes the room. Anyone with a valid code can join an available slot. A localhost invite only works on the host computer.
- No public deployment yet. The current server is intended for trusted groups. The production build reports a JavaScript chunk above 500 kB.

## Proposed roadmap

Work in priority order. Check an item only after verifying the stated outcome. These are proposed milestones, with no release dates assigned.

### 1 · Map foundation and online playtest

- [ ] Profile frame-time percentiles and memory over several restarts at 1366×768 and 1920×1080. Stress moving service actors separately from ambient cars.
- [ ] Generate airport layout variants and test reachability, building clearance, gate access and viable departure routes after each expansion.

- [ ] Test vote deadlines, ties, disconnects during voting, restart and verify the recap with multiple humans.
- [ ] Add a reconnect grace period. A brief network loss should preserve a solo airport and release abandoned assignments after expiry.
- [ ] Configure a single HTTPS host with WebSocket upgrades at `/play`, room limits and cleanup. Verify invitations across two networks.
- [ ] Run simultaneous parties of five and two. Confirm independent clocks, scores, votes, restarts and camera movement.

- [ ] Evaluate affected parcels, homes and bridge access for expansion previews. Ambient traffic currently has no effect on aircraft or the score.

### 2 · Ground conflicts and recovery

- [ ] Model one crossing shared by service vehicles and taxiing planes. Show who owns it and let controllers hold or release traffic.
- [ ] Add a visible go-around when final approach is blocked. Return the plane to the queue with remaining fuel and a clear recovery route.
- [ ] Add a baggage spill and a dispatchable sweeper. Demonstrate a recoverable chain from blocked taxiway to delayed departure to gate shortage.

### 3 · Coordination and controls

- [ ] Prototype drag-to-dispatch vehicles and custom holding loops with server validation and keyboard alternatives.
- [ ] Test optional Approach, Tower, Ramp and Ops stations. Provide useful overlays and handoff requests while keeping every shift playable solo.
- [ ] Show fuel, service progress, wake and hazards near the affected aircraft or pavement. Check readability with all five aircraft active.

### 4 · Replayability and balance

- [ ] Draft sponsor pairs with visible consequences, such as extra capacity versus tighter fuel margins or faster service versus a lost taxi lane.
- [ ] Add a shift recap showing completed flights, diversions, delays and the effect of the board decision.
- [ ] Playtest with one, two, three and five controllers. Record idle time, avoidable failures, frame rate and whether each failure was understandable.

## Maintenance

Update this ledger alongside gameplay changes. Record the date, player-visible outcome, checks run and any unverified behavior. Move completed roadmap items into the session ledger and revise the current-build table when rules change.
