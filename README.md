# Runway Roulette

Run a metropolitan airport with 1–5 friends. Each online room has its own city, aircraft, clock and development votes. Each controller gets an independent desktop map, a visible pointer and access to every job.

![Interchange hub with a satellite terminal, intersecting runway and south concourse](docs/images/airport-preview.jpg)

[Game design](docs/DESIGN.md) · [Airport systems and all 28 projects](docs/AIRPORT.md) · [Roadmap and development ledger](docs/ROADMAP.md)

## Start a game

Use Node.js 24, npm and a laptop or desktop browser with WebGL 2.

```sh
npm ci
npm run dev
```

Open [the lobby](http://localhost:5173/). **Create room** starts a regional airport with two 120-second shifts. **Airport workshop** lets you choose a city seed, compare projects, undo changes and start a two- or four-shift game. Try these starting points.

- [Metro gateway](http://localhost:5173/?planner=metropolis&seed=12&shifts=4) includes a procedurally sited outer terminal, freight, three runways and de-icing. Switch between **Airfield**, **Land use** and **Airspace**.
- [Interchange hub](http://localhost:5173/?planner=hub&seed=21) has crossing traffic between passenger terminals. Preview an outer terminal to see which side of the city the survey favors.
- [River approach](http://localhost:5173/?planner=river&seed=21) reverses operations and lets the crew try to avoid neighborhood complaints.

**Copy plan** shares a reusable starting layout. To play together, create a room and use **Crew** to share its invite or six-character code. Everyone must reach the same server. On a LAN, open the host’s LAN address on each device. A localhost invite only works on the host computer.

## Work a shift

1. **Choose a flight.** Click a plane or tag, or cycle with ← and →. Press **R** to cycle compatible runways. Drag a flight to draw a smooth approach, or choose North or South. Plan before the first clearance, hold or diversion starts the clock.
2. **Reserve a stand.** Hover a gate to preview the taxi route. Click a compatible gate to clear the flight. For more control, drag from the gate through the desired taxi lanes, release to plan, then press **1** to confirm. With no custom plan, **1** selects an available gate.
3. **Keep an escape route.** **2** holds an inbound plane or sends a landing plane around before touchdown. **3** diverts an inbound flight for 50 points. Running out of fuel costs a life.
4. **Turn the plane around.** Press **1** for each job in order. Handle bags or pallets, fuel and tug, then launch. Equipment is shared. Drag a parked plane along the taxiways toward a runway entry to preview its departure. **X** restores automatic taxi routing. Leave time for crossings, heavy wake and the winter pad.
5. **Coordinate.** Watch teammates’ pointers and selected callsigns. Pass a flight through **Crew**. Scroll to zoom, drag open ground to pan and double-click to reset your view. **City map** cycles the planning overlays. **Space** pauses or resumes the whole room.
6. **Vote.** Between shifts, compare the gold changes on the plans. Voting closes when everyone present votes or 15 seconds pass. The leftmost tied plan wins. Flights, jobs, score and lives carry over. If all available projects are built, the next shift starts directly.

![Three expansion offers with different impacts on homes and streets](docs/images/board-preview.jpg)

## Hosting and recovery

Run `npm run build` followed by `npm start` to serve the production build. `PORT` defaults to 5173. Use one Node process behind an HTTPS proxy with WebSocket upgrades at `/play` for internet play. Anyone with the code can take an open seat. Use trusted groups while public hosting controls are in development.

Rooms live in memory. A dropped connection reserves the seat for 45 seconds and releases flight assignments to the remaining crew. An empty room freezes during recovery. The same tab can reconnect using its private session ticket. Leaving deliberately releases the seat immediately. Expiring the final seat or restarting the server discards the room.

[Low graphics](http://localhost:5173/?graphics=low) reduces rendering resolution and disables antialiasing. Add `?stats` or `&stats` to inspect draw calls, triangles and ambient vehicles.

## Find your way around

| Folder | Contents |
| --- | --- |
| `src/geometry` | Points, curves and polygon operations |
| `src/city` | River, roads, blocks, lots, airport land and road relocation |
| `src/airport` | Projects, airfield layout, taxiways and the combined plan |
| `src/game` | Rules, scoring, movement and flight paths |
| `src/render` | The 3D scene |
| `src/ui` | Page, workshop, map overlays and vote cards |
| `server` | Web server and rooms |
| `tests` | Unit tests, capacity trials and browser checks |

Each source folder imports only from those above it. `npm run format` applies the shared code style.

## Verify

- `npm test` runs the simulation, layout, room and network tests.
- `npm run capacity` exercises four shifts across eight starting layouts with one and five scripted controllers.
- Install Chromium with `npx playwright install chromium` and its host dependencies. Start the server, then run `npm run e2e` for the two-browser sortie and `npm run e2e:airports` for the workshop, routes, ground operations, skyline, gateway, ramp, districts and recovery checks. The scripts use port 5173 by default. Set the `URL` environment variable to override the server origin. Browser captures go to `/tmp`.
