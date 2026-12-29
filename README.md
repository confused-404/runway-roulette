# Runway Roulette

Run a metropolitan airport with one to five controllers across two connected two-minute shifts. See [the design brief](DESIGN.md) for the long-term vision.

See the [development ledger and roadmap](ROADMAP.md) for current progress, verification and planned work.

![Overhead airport with north and south approach controls and three gates](metro-preview.jpg)

## Play locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:5173 in a WebGL 2 browser on a laptop or desktop.
For slower devices, open http://localhost:5173/?graphics=low to reduce 3D resolution and disable antialiasing. Add `?stats` to the game address to inspect draw calls, triangle counts and ambient traffic.
Choose Create room for a separate airport. Play alone or open Crew to share the link or six-character code with up to four friends. Choose Join room to enter an existing airport. Each player uses their own browser and camera.
For LAN play, open the server's LAN address on each device and enter the same code.
A localhost link works only on the host computer.

Select a flight by clicking its plane or tag, or cycle through flights with the left and right arrow keys.
Drag a flight or its label to sketch an approach. The aircraft follows a smooth curve through the sampled points and automatically joins final. Pick North or South to restore a preset. Added seconds reflect the aircraft's entry side and the downtown detour. Click a green gate to reserve it and clear the approach. Planning a route leaves the clock stopped until someone lands, holds or diverts a flight. Colored pointers show your teammates' positions and selected flights.

- Scroll to zoom, drag the map to pan and double-click the map to reset your own view.
- Press 1 to land at the first free gate. Drag a parked flight toward the west runway end or the inner junction to choose a departure path. Check the yellow line before launch. At the gate, use 1 for each step in order — Bags, Fuel, Tug and Launch. Each vehicle is shared across all gates. Any controller can take the next step.
- Press 2 to hold an inbound flight at a higher altitude with reduced fuel consumption.
- Press 3 to divert for a 50-point penalty.
- Press Space to pause or resume for everyone.

A landing pays 100 points (200 for a heavy) and reserves a gate until departure. Wait for taxi traffic to clear before launching.
Launching pays 75 points.
Fuel exhaustion costs one heart.
Open Crew to pass the next command on your selected flight to another player.
After shift one, the board pauses play for up to 15 seconds. MegaCargo opens Gate D and brings heavy jets with six seconds of wake. The casino closes one approach and halves service times. Express relocates the inner junction for five-second departures but schedules arrivals every ten seconds. The leftmost tied option wins.

![Airport development previews](board-preview.jpg)

 Score, lives, aircraft and pending service carry into shift two.

## Hosting

Run `npm run build` and then `npm start`.
The Node server serves the production assets and handles WebSockets at `/play` on the same port.
Set `PORT` to change the default port of 5173.
Use a single instance behind an HTTPS proxy that supports WebSocket upgrades for remote play.
Rooms live in memory and disappear when the last controller leaves or the server restarts.
Anyone with the room code can join an open slot.
This prototype is intended for trusted groups.

## Verification

Run `npm test` for simulation and WebSocket tests.
For the two-browser check, install Chromium with `npx playwright install chromium`, start the server and run `npm run e2e` in another terminal. Run `node routes.mjs` for the scripted browser check of drawing, taxi selection and the board.