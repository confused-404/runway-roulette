# Runway Roulette

Run a metropolitan airport with 1–5 friends. Each online room has its own city, aircraft, clock and development votes. Each controller gets an independent desktop map, a visible pointer and one job that changes every shift.

![Interchange hub with a satellite terminal, intersecting runway and south concourse](docs/images/airport-preview.jpg)

[Game design](docs/DESIGN.md) · [Gameplay plan and tuning](docs/GAMEPLAY.md) · [Airport systems and all 28 projects](docs/AIRPORT.md) · [Roadmap and development ledger](docs/ROADMAP.md)

## Start a game

Use Node.js 24, npm and a laptop or desktop browser with WebGL 2.

```sh
npm ci
npm run dev
```

Open [the lobby](http://localhost:5173/). **Create room** starts an endless game at a regional airport. Type your name and press **Ready**. Shifts last 105 seconds and get harder until all three lives are gone. **Airport workshop** lets you choose a city seed, compare projects, undo changes and start an endless, two-shift or four-shift game. Try these starting points.

- [Metro gateway](http://localhost:5173/?planner=metropolis&seed=12&shifts=4) includes a procedurally sited outer terminal, freight, three runways and de-icing. Switch between **Airfield**, **Land use** and **Airspace**.
- [Interchange hub](http://localhost:5173/?planner=hub&seed=21) has crossing traffic between passenger terminals. Preview an outer terminal to see which side of the city the survey favors.
- [River approach](http://localhost:5173/?planner=river&seed=21) reverses operations and lets the crew try to avoid neighborhood complaints.

**Copy plan** shares a reusable starting layout. To play together, create a room and use **Crew** to share its invite or six-character code. Everyone must reach the same server. On a LAN, open the host’s LAN address on each device. A localhost invite only works on the host computer. For friends elsewhere, see the next section.

## Play with friends over the internet

```sh
winget install Cloudflare.cloudflared   # once, on Windows
npm run share
```

This builds the game, serves it on port 5180 and opens a temporary public address through a Cloudflare quick tunnel. No account or router change is needed. It prints the link again once the link really works: Cloudflare usually needs under a minute to publish it, but sometimes ten or more. Open the link yourself, create a room there and send the invite from **Crew**. The address is new every time and closes with the window. Anyone who has it can create or join rooms, so share it only with friends.

## Work a shift

1. **Know your job.** A card before each shift shows it. One player does everything. Two split **Air** and **Ground**. A third is **Ramp**, a fourth splits air into **Arrivals** and **Departures**, and a fifth drives the **Vehicles**. Jobs change every shift. Whatever nobody holds, the airport does by itself.
2. **Land planes.** Click a plane or its tag, or cycle through those that need you with ← and →. Drag from it to draw its whole route over the tiles. End on a highlighted tile in front of a runway to land there, or anywhere else to circle. Arrows on the border show flights that are still off screen. **S**, **M** and **L** mark the size of planes, gates and runways.
3. **Keep them apart.** Nobody stops you from drawing a bad route. Planes that touch in the air or on a runway crash, and that costs a life. Both lines turn red four seconds before. Draw a new line, or press **2** to circle or go around. **3** diverts a flight, which uses up a diversion. Running out of fuel also costs a life.
4. **Taxi.** Drag a plane that has landed along the taxiways to a gate, and later from the gate to a runway. A route may end anywhere. **2** stops a plane and starts it again. Planes that bump into each other on the ground are stuck for ten seconds and block the way. A ❄ means that the plane has to pass the de-icing pad.
5. **Turn planes around.** Gate jobs run by themselves until there is a Ramp player, who picks each gate, orders each job with **1** and pushes the plane back. With five players somebody also draws the way for every truck. Then **1** clears a plane at a runway for takeoff. Every eighth launch on time earns a diversion, and leaving 30 seconds late costs a life. Icons on the gates show what each terminal is good at, a plane that backs out blocks the taxiway for a moment, and planes marked ⏳ stay longer.
6. **Coordinate.** Watch teammates’ pointers and selected callsigns. Scroll to zoom, drag open ground to pan and double-click to reset your view. **City map** cycles the planning overlays. **Space** pauses or resumes the whole room.
7. **Vote.** Before each shift you first see what gets worse for the rest of the run and what strange event comes in the next shift. Then the crew picks one of two buildings and one of three perks, now and then a bargain with a price. They stay for the whole run. Taking a perk again raises its level. Point at the badges in the lower left corner to read what you own. Voting closes when everyone present has made both choices or 24 seconds pass. The leftmost tied card wins. Surviving every fifth shift returns a lost life, or two diversions if you have them all. There is no score: the goal is the furthest shift.

![The vote: a permanent handicap, the next event and three good cards](docs/images/board-preview.jpg)

## Hosting and recovery

Run `npm run build` followed by `npm start` to serve the production build. `PORT` defaults to 5173. Use one Node process behind an HTTPS proxy with WebSocket upgrades at `/play` for internet play. Anyone with the code can take an open seat. Use trusted groups while public hosting controls are in development.

Rooms live in memory. A dropped connection reserves the seat for 45 seconds and opens that player's job to the rest of the crew. An empty room freezes during recovery. The same tab can reconnect using its private session ticket. Leaving deliberately releases the seat immediately. Expiring the final seat or restarting the server discards the room.

[Low graphics](http://localhost:5173/?graphics=low) reduces rendering resolution and disables antialiasing. Add `?stats` or `&stats` to inspect draw calls, triangles and ambient vehicles.

## Find your way around

| Folder | Contents |
| --- | --- |
| `src/geometry` | Points, curves and polygon operations |
| `src/city` | River, roads, blocks, lots, airport land and road relocation |
| `src/airport` | Projects, airfield layout, taxiways and the combined plan |
| `src/game` | Rules, jobs, movement and flight paths |
| `src/render` | The 3D scene |
| `src/ui` | Page, workshop, map overlays and vote cards |
| `server` | Web server and rooms |
| `tests` | Unit tests, capacity trials and browser checks |

Each source folder imports only from those above it. `npm run format` applies the shared code style.

## Verify

- `npm test` runs the simulation, layout, room and network tests.
- `npm run capacity` exercises four shifts across eight starting layouts with one and five scripted controllers.
- Install Chromium with `npx playwright install chromium` and its host dependencies. Start the server, then run `npm run e2e` for the two-browser sortie and `npm run e2e:airports` for the workshop, routes, ground operations, skyline, gateway, ramp, districts, recovery and crew checks. The scripts use port 5173 by default. Set the `URL` environment variable to override the server origin. Browser captures go to `/tmp`.
