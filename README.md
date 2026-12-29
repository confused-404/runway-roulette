# Runway Roulette

Run an island airport with one to five controllers in a four-minute browser game.

See the [development ledger and roadmap](ROADMAP.md) for current progress, verification and planned work.

## Play locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:5173 in a WebGL 2 browser on a laptop or desktop.
For slower devices, open http://localhost:5173/?graphics=low to reduce 3D resolution and disable dynamic shadows and antialiasing.
Choose Create room for a separate airport. Play alone or open Crew to share the link or six-character code with up to four friends. Choose Join room to enter an existing airport. Each player uses their own browser and camera.
For LAN play, open the server's LAN address on each device and enter the same code.
A localhost link works only on the host computer.

Select a flight by clicking its plane or tag, or cycle through flights with the left and right arrow keys.
The first command starts the shared clock.

- Scroll to zoom, drag the map to pan and double-click the map to reset your own view.
- Press 1 to land. At the gate, use 1 for each step in order — Bags, Fuel, Tug and Launch. Each vehicle is shared across all three gates. Any controller can take the next step.
- Press 2 to hold an inbound flight at a higher altitude with reduced fuel consumption.
- Press 3 to divert for a 50-point penalty.
- Press Space to pause or resume for everyone.

Each landing pays 100 points and occupies one of three gates until departure.
Launching pays 75 points.
Fuel exhaustion costs one heart.
Open Crew to pass the next command on your selected flight to another player.
At the one-minute mark, everyone gets 15 seconds to vote for a sponsor. Ties go to Budget.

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
For the two-browser check, install Chromium with `npx playwright install chromium`, start the server and run `npm run e2e` in another terminal.
