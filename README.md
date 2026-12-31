# RUNWAY RUSH

A frantic **1–5 player co-op 3D air traffic control & airport tarmac party game** powered by a deterministic **Rust WebAssembly** simulation, a fixed-camera **WebGL2 3D diorama renderer**, procedural **Web Audio** sound effects & dynamic music, and a **zero-dependency Node.js** HTTP + WebSocket multiplayer server.

---

## Grounded in Overcooked Design Principles

Every mechanic, formula, timing window, and level escalation in RUNWAY RUSH is engineered 1:1 from proven Overcooked co-op design (see [`docs/DESIGN_SPEC.md`](docs/DESIGN_SPEC.md)):

- **FIFO Departure Ticket Rail & Combo Multiplier:** Up to 5 active flights queue left-to-right. Dispatching the leftmost ticket (Index `0`) advances your combo streak (`1x → 2x → 3x → 4x`) and multiplies speed tips (`+8` Green / `+5` Yellow / `+3` Red) via `Total = b + 20n + m·t` (with the Final Dish Exception).
- **Closed-Loop Tray Economy:** Only 3–4 **Clearance Trays** exist per level. Dispatched trays return as **Dirty Trays** at the Tray Return Chute after `4.0s` and must be reset at the **Tray Reset Terminal** (`2.5s`) before reuse.
- **Active vs. Passive Stations & Burn Escalation:**
  - *Active-hold* (`PrepDesk`, `TrayReset`): `0.15s` startup lag, `1.6×` co-op speed when two controllers work together, and `0.7×` unattended progress when switching avatars in 1P Solo.
  - *Passive timed* (`FuelPump`, `DeIceBoiler`): `10.0s` processing, then a 3-tier warning escalation (`1 Hz → 2.5 Hz → 5 Hz`) before igniting at `+18.0s` into spreading fires extinguished by the **Halon Fire Extinguisher**.
- **Physical Co-op Movement & Tech:** Solid player-to-player body-blocking, `0.42s` no-buffer Dash with teammate knockback, supply **Throwing** with auto-catch & direct station drop-in, and **Dash-Drop momentum tech** for launching non-throwable trays and extinguishers.
- **Fixed 20° Telephoto Diorama Camera & Colorblind-Safe Rings:** Entire terminal and background takeoff runway fit on one 16:9 screen, with 5 distinct player colors + geometric ground rings (Circle, Triangle, Square, Hexagon, Star).
- **Assist Mode:** Optional accessibility toggle (`+60s` round timer, `1.5×` ticket patience, no burning/spark fires, `2.0s` void respawn).

---

## Quick Start

### Play Immediately (No `npm install` Required)
The server uses only Node.js built-ins (`http`, `fs`, `path`, `crypto`) — zero external dependencies:

```bash
npm start
```

Open **http://localhost:4173** in your browser.
To use a custom port:
```bash
PORT=8080 npm start
```

### Rebuild the Rust WASM Simulation
Requires Rust with the `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`):

```bash
# Build wasm/ and copy web/runway_rush.wasm
npm run build:wasm

# Or build WASM and launch the server in one step
npm run dev
```

---

## Controls (1–5 Local & Online Players)

| Action | Keyboard P1 | Keyboard P2 (Local) | Gamepad (P1–P5) |
|---|---|---|---|
| **Move** | `W A S D` | `Arrow Keys` | Left Stick / D-Pad |
| **Pick Up / Drop / Assemble** | `E` or `Space` | `Enter` | `A` / Cross |
| **Work / Throw / Spray** | `Q` or `F` | `Right Shift` | `X` / Square |
| **Dash** *(tap `Pickup` within 0.12s for Dash-Drop)* | `Left Shift` | `Right Ctrl` | `B` / Circle |
| **Emote** (`MOVE!`, `FUEL!`, `TRAYS!`, `FIRE!`) | `C` | `/` | `Y` / Triangle |
| **Solo Avatar Switch** *(1P Solo only)* | `Tab` | — | `LB` / `RB` |
| **Quick Retry** | `R` | `R` | — |

### Online Multiplayer (1–5 Players)
1. One player clicks **Host Room** to generate a 4-letter room code (Player 0 runs the authoritative Rust WASM simulation locally).
2. Up to 4 additional players enter the room code and click **Join Room** over `/ws`.
3. Remote inputs relay to the host in real time; the host broadcasts 30 Hz state snapshots to all peers.

---

## The 7 Escalating Levels

| # | Level | Grid | Time | Prep Grace | Signature Mechanics |
|---:|---|---:|---:|:---:|---|
| 1 | **Terminal 1** *(Open Apron)* | `14×9` | `180s` | Yes | Wide open apron teaching Depots → Prep → Fuel Pump → Dispatch → Tray Reset & FIFO combos. |
| 2 | **Narrow Jetway** *(Choke Points)* | `14×9` | `180s` | No | Central service island creates 1-tile corridors with solid body-blocking and counter handoffs. |
| 3 | **Split Concourse** *(Divided Terminal)* | `15×9` | `195s` | Yes | 2-tile taxiway chasm splits Depots/Prep from Pumps/Dispatch; forces throwing supplies across the gap. |
| 4 | **Baggage Carousel** *(Conveyors & Dual Timers)* | `15×10` | `195s` | Yes | Perimeter conveyor belt loop (`1.1 tiles/s`) plus dual burnable timers (`FuelPump` + `DeIceBoiler`). |
| 5 | **Shifting Airbridges** *(Moving Platforms)* | `16×10` | `210s` | No | 3 tarmac islands linked by 2 sliding airbridges (`16s` cycle, `3.0s` amber alarm telegraph) over the void. |
| 6 | **Arctic Crosswind** *(Ice + Wind + Portals)* | `16×10` | `210s` | No | Slippery ice apron, periodic jet-blast crosswinds (`22s` cadence), and 2-way pneumatic portals. |
| 7 | **Hub Meltdown** *(The Finale)* | `16×10` | `210s` | No | Starts with 2 dirty trays; combines airbridge, conveyor, ice, electrical spark fires, and all 6 flight recipes. |

---

## Project Architecture

```text
runway-rush/
├── docs/
│   ├── DESIGN_SPEC.md     # Complete Overcooked-grounded game design specification
│   └── WASM_CONTRACT.md   # Shared Rust WASM ABI, JSON schemas, and WebSocket protocol
├── wasm/                  # Zero-dependency Rust simulation (compiled to wasm32-unknown-unknown)
├── web/                   # WebGL2 3D diorama renderer, HUD, input manager, Web Audio synth, WASM binary
├── server/
│   └── server.mjs         # Zero-dependency Node.js static file + RFC6455 WebSocket room relay
├── scripts/
│   └── build-wasm.mjs     # Cross-platform WASM build & copy helper
└── package.json           # Project scripts (build:wasm, start, dev)
```
