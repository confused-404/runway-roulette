# Runway Roulette · Development ledger

Last updated 2026-12-29 · Playable local prototype · Public hosting pending

## Game direction

An online party game for 1–5 friends per room on laptops and desktops. Each group runs a separate airport. Everyone sees the same isometric island through their own browser and controls their own camera. Solo play uses the same rules. Keep every job accessible to everyone. Difficulty should come from shared equipment, traffic and decisions players made together.

## Current build

| Area | Playable now | Remaining work |
| --- | --- | --- |
| Rooms | Create a room, join by code or link, see the crew, pass a flight and leave. The server assigns unique six-character codes and caps each room at five. | Public hosting, reconnect grace period and better handling of expired invites |
| Simulation | Server runs each airport independently at 10 ticks per second. A first command starts a four-minute shift. Pause, lives, score and restart are shared. | Tune demand for solo and larger crews. Resolve stale selections after flights leave. |
| Airport | One runway, three gates, up to five active aircraft, a control tower, terminal, approach markers and animated scenery | Taxiway occupancy, runway direction switches and ground conflict detection |
| Approach | Select a plane or tag, hold to conserve fuel at higher altitude, land or divert. Aircraft have different fuel and landing times. Heavy traffic leaves a six-second wake. | Draw routes, enforce separation and add go-arounds |
| Ramp | A parked plane needs Bags, Fuel and Tug in order. Each job takes three seconds and uses one shared vehicle of its type. Any teammate can dispatch the next job. | Vehicles follow visual paths only. Add service crossings, drag assignments, de-icing and debris recovery. |
| Board | One vote after 60 seconds. All votes or a 15-second deadline ends the meeting. MegaCargo introduces heavy jets. Budget pays 300 and adds low-fuel traffic. Ties favor Budget. | More trade-offs that physically change the airport, plus a summary of the winning vote |
| Controls | Mouse selection, independent wheel zoom, drag pan, double-click reset, arrow-key selection, 1/2/3 actions, shared Space pause, help and sound toggle | More visible camera hints, remapping, motion and contrast options |
| Rendering | WebGL 2, desktop layout, optional low graphics mode and frame-rate-aware aircraft smoothing | Profile sustained frame rate on real laptops and review the production bundle warning |

## Session ledger

| Date | Progress | Evidence |
| --- | --- | --- |
| 2026-12-29 | Recovered the interrupted WSL project with island scene, flight simulation, WebSocket server, crew controls and sponsor system. | Baseline tests and production build passed. |
| 2026-12-29 | Targeted desktop and laptop screens. Added keyboard selection, low graphics mode and independent camera controls. | Chromium co-op checks at 1366×768 and 1920×1080. |
| 2026-12-29 | Added shared baggage, fuel and pushback vehicles, service progress, departure checks and a timed board vote. | Simulation checks cover equipment contention. Two browsers alternated service steps and launched a flight. |
| 2026-12-29 | Added the room lobby, server-generated codes, invalid-room handling, a leave action and isolation checks. | Server checks cover two concurrent airports, five-player capacity, a rejected sixth player and invalid codes. |

## Verification and limits

- Run `npm test` for gate capacity, turnaround, wake, fuel, ownership release, runway contention, room isolation and capacity.
- Run `npm run build`, then `npm start`. Run `npm run e2e` in another terminal with Playwright Chromium and its Linux dependencies installed. The browser check defaults to low graphics.
- In this WSL environment Chromium needed `LD_LIBRARY_PATH=/tmp/browserlibs/usr/lib/x86_64-linux-gnu`. That temporary directory is machine-specific.
- The browser test uses two browser contexts on one machine. Five real remote players, long sessions, network loss and actual laptop GPU performance remain unverified.
- Rooms live in memory on one server. The last disconnect deletes the room. Anyone with a valid code can join an available slot. A localhost invite only works on the host computer.
- No public deployment yet. The current server is intended for trusted groups. The production build reports a JavaScript chunk above 500 kB.

## Proposed roadmap

Work in priority order. Check an item only after verifying the stated outcome. These are proposed milestones, with no release dates assigned.

### 1 · Online playtest

- [ ] Test vote deadlines, ties, disconnects during voting, restart and a complete solo shift.
- [ ] Add a reconnect grace period. A brief network loss should preserve a solo airport and release abandoned assignments after expiry.
- [ ] Configure a single HTTPS host with WebSocket upgrades at `/play`, room limits and cleanup. Verify invitations across two networks.
- [ ] Run simultaneous parties of five and two. Confirm independent clocks, scores, votes, restarts and camera movement.

### 2 · Ground conflicts and recovery

- [ ] Model one crossing shared by service vehicles and taxiing planes. Show who owns it and let controllers hold or release traffic.
- [ ] Add a visible go-around when final approach is blocked. Return the plane to the queue with remaining fuel and a clear recovery route.
- [ ] Add a baggage spill and a dispatchable sweeper. Demonstrate a recoverable chain from blocked taxiway to delayed departure to gate shortage.

### 3 · Coordination and controls

- [ ] Prototype drag-to-dispatch vehicles and drawn holding paths with server validation and keyboard alternatives.
- [ ] Test optional Approach, Tower, Ramp and Ops stations. Provide useful overlays and handoff requests while keeping every shift playable solo.
- [ ] Show fuel, service progress, wake and hazards near the affected aircraft or pavement. Check readability with all five aircraft active.

### 4 · Replayability and balance

- [ ] Draft sponsor pairs with visible consequences, such as extra capacity versus tighter fuel margins or faster service versus a lost taxi lane.
- [ ] Add a shift recap showing completed flights, diversions, delays and the effect of the board decision.
- [ ] Playtest with one, two, three and five controllers. Record idle time, avoidable failures, frame rate and whether each failure was understandable.

## Maintenance

Update this ledger alongside gameplay changes. Record the date, player-visible outcome, checks run and any unverified behavior. Move completed roadmap items into the session ledger and revise the current-build table when rules change.
