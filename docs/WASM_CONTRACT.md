# RUNWAY RUSH — Shared WASM, Renderer & Network ABI Contract

This document is the **single source of truth** shared by:
- `wasm/` — Pure Rust WebAssembly simulation core (`cdylib`, **ZERO external Cargo crates**, compiled via `cargo build --target wasm32-unknown-unknown --release`)
- `web/` — WebGL2 3D Cutaway Control Tower & Live Airspace Renderer, HUD, Input Manager, and Web Audio synthesizer
- `server/` — Node.js WebSocket multiplayer room relay (host-authoritative WASM)

All modules MUST strictly match the 13 C-ABI exports, coordinate frames, integer enums, and JSON schemas below.

---

## 1. Coordinate System & Units

- **Control Tower Grid Space (Rust WASM):**
  - `x ∈ [0, width)` increases **East** (left → right on screen).
  - `y ∈ [0, height)` increases **South** (tower glass / airfield → camera on screen).
  - Integer tile `(gx, gy)` spans `[gx, gx + 1) × [gy, gy + 1)` with center `(gx + 0.5, gy + 0.5)`.
  - Elevation `z` (for thrown strips): `0.0` = floor, `0.85` = console/desk height, `> 0.85` = airborne.
- **WebGL2 3D World Space (`web/`):**
  - For tower entities (`players`, `stations`, `loose`, `platforms`):
    - `worldX = sim.x`
    - `worldY = sim.z` (upward vertical axis)
    - `worldZ = sim.y`
  - For **Live Airspace entities (`runways`, `aircraft`, `tcas`, `storm`)**:
    - Already emitted directly in **WebGL2 3D world coordinates `(x, y, z)`**:
      - `x`: East/West along the runway & sky (spanning roughly `[-8.0, width + 8.0]`)
      - `y`: Altitude above airfield (`0.0` = tarmac/runway surface, `0.15` = plane on wheels, `2.5..6.5` = airborne sky altitude)
      - `z`: North/South depth outside the tower glass (`z = 0.0` is the north tower glass wall; **Runway 09** sits at `z = -3.2`, **Runway 27** sits at `z = -6.2`, sky/TCAS corridor at `z = -4.5..-7.5`).
- **Fixed Timestep:** Frontend calls `game_tick(dt)` with clamped `dt <= 0.05` (target `1/60s = 0.016667`).

---

## 2. Rust WASM C-ABI Exports (Unchanged 13 Exports)

`wasm/Cargo.toml` MUST use `crate-type = ["cdylib"]` and **zero `[dependencies]`**.

```rust
#[no_mangle] pub extern "C" fn alloc(len: usize) -> *mut u8;
#[no_mangle] pub extern "C" fn dealloc(ptr: *mut u8, len: usize);

/// Returns total number of levels (7).
#[no_mangle] pub extern "C" fn get_level_count() -> u32;

/// Initializes a shift.
/// - player_count: 1..=5 (1 spawns 2 switchable solo avatars!)
/// - level_idx: 0..=6
/// - assist_mode: 0 = Normal, 1 = Assist Mode
#[no_mangle] pub extern "C" fn game_init(player_count: u32, level_idx: u32, assist_mode: u32);

/// Restarts the current level with the same player_count and assist_mode.
#[no_mangle] pub extern "C" fn game_restart();

/// Sets live input for player_idx (0..player_count).
/// In 1P solo mode, player_idx=0 controls whichever solo avatar is currently active.
/// - move_x, move_y: [-1.0, 1.0]
/// - buttons: bitmask (see Section 3.1)
#[no_mangle] pub extern "C" fn game_set_input(player_idx: u32, move_x: f32, move_y: f32, buttons: u32);

/// Advances simulation by dt seconds and regenerates the per-frame state JSON buffer.
#[no_mangle] pub extern "C" fn game_tick(dt: f32);

/// Level select metadata JSON (all 7 towers: names, recipes, star thresholds).
#[no_mangle] pub extern "C" fn get_level_meta_json_ptr() -> *const u8;
#[no_mangle] pub extern "C" fn get_level_meta_json_len() -> usize;

/// Static level grid JSON (call after game_init / game_restart).
#[no_mangle] pub extern "C" fn get_level_static_json_ptr() -> *const u8;
#[no_mangle] pub extern "C" fn get_level_static_json_len() -> usize;

/// Dynamic per-frame snapshot JSON (call after game_tick).
#[no_mangle] pub extern "C" fn get_state_json_ptr() -> *const u8;
#[no_mangle] pub extern "C" fn get_state_json_len() -> usize;
```

**Reading Strings in JS:**
```js
const decoder = new TextDecoder();
function readWasmJson(wasm, ptrFn, lenFn) {
  const ptr = ptrFn();
  const len = lenFn();
  const bytes = new Uint8Array(wasm.memory.buffer, ptr, len);
  return JSON.parse(decoder.decode(bytes));
}
```

---

## 3. Shared Integer Enums & Bitmasks

### 3.1 Input Button Bitmask (`buttons: u32`)
| Bit | Value | Constant | Edge / Hold |
|---:|---:|---|---|
| 0 | `1` | `BTN_PICKUP` | Rising edge (Pick Up / Drop / Place / Broadcast at `TowerRadio`) |
| 1 | `2` | `BTN_ACTION` | Hold (`ClearanceDesk` / `GroundControl` / `TcasConsole` / `Extinguisher`), Rising edge (Throw strip) |
| 2 | `4` | `BTN_DASH` | Rising edge (Dash, NO input buffering) |
| 3 | `8` | `BTN_EMOTE` | Rising edge (Cycle/trigger Emote) |
| 4 | `16` | `BTN_SWITCH` | Rising edge (1P Solo avatar switch) |

### 3.2 Direction (`dir: u8`)
`0 = North (-y)`, `1 = East (+x)`, `2 = South (+y)`, `3 = West (-x)`, `255 = None`

### 3.3 TileKind (`u8`) — Control Tower Consoles & Floor
| ID | Name | Walkable | Interactive | Notes |
|---:|---|:---:|:---:|---|
| `0` | `Void` | No | No | Open stairwell / shaft (falling = `5.0s` respawn, `2.0s` Assist; thrown strips pass over) |
| `1` | `Floor` | Yes | No | Standard Control Tower floor |
| `2` | `SlickFloor` | Yes | No | Low-traction waxed/wet floor (momentum sliding) |
| `3` | `Conveyor` | Yes | No | Pneumatic strip track moving players & loose strips along `conveyor_dirs[i]` at `1.1 tiles/s` |
| `4` | `Desk` | No | Yes | Plain pass-through counter; holds 1 item |
| `5` | `Wall` | No | No | Solid tower structural wall/pillar (blocks movement & throws) |
| `6` | `StripPrinter` | No | Yes | Infinite source of `StripRaw` (instant pickup on `PICKUP`) |
| `7` | `ClearanceDesk` | No | Yes | Active-Hold (`2.2s`): `StripRaw` → `StripCleared`, OR `StripRadar` → `StripMayday` |
| `8` | `RadarConsole` | No | Yes | Passive Timed (`7.0s`): `StripRaw` or `StripCleared` → `StripRadar` (burnable!) |
| `9` | `DivertConsole` | No | Yes | Passive Timed (`6.5s`): `StripRaw` or `StripCleared` → `StripDiverted` (burnable!) |
| `10` | `TowerRadio` | No | Yes | Clearance Broadcast! Accepts drop or throw of processed strip to resolve matching FIFO flight |
| `11` | `GroundControl` | No | Yes | Active-Hold (`2.2s`): Clears an occupied/taxiing aircraft off a runway to the gate |
| `12` | `TcasConsole` | No | Yes | Active-Hold (`2.4s`): Resolves active live TCAS Mid-Air Collision in the sky (`+80` bonus) |
| `13` | `Shredder` | No | Yes | Trash shredder (destroys `StripBurnt` or unwanted strips) |
| `14` | `Portal` | Yes | No | 2-way pneumatic lift warping controllers & thrown strips |

### 3.4 ItemKind (`u8`) — Flight Progress Strips & Extinguisher
An item in JSON is represented as `null` (empty) or `{ "k": ItemKind }`:

| `k` | Name | Throwable (`ACTION`) | Visual / Role |
|---:|---|:---:|---|
| `1` | `StripRaw` | Yes | White strip from `StripPrinter` |
| `2` | `StripCleared` | Yes | Blue stamped strip (`ClearanceDesk` on `StripRaw`) → **`TAKEOFF`** at `TowerRadio` |
| `3` | `StripRadar` | Yes | Cyan radar-locked strip (`RadarConsole`) → **`LANDING`** at `TowerRadio` (or `ClearanceDesk` → `StripMayday`) |
| `4` | `StripDiverted` | Yes | Amber reroute strip (`DivertConsole`) → **`DIVERT`** at `TowerRadio` |
| `5` | `StripMayday` | Yes | Flashing red priority strip (`ClearanceDesk` on `StripRadar`) → **`MAYDAY`** at `TowerRadio` |
| `6` | `StripBurnt` | Yes | Charred/fried strip from overheated console → dump in `Shredder` |
| `7` | `Extinguisher` | **No** *(Dash-Drop only)* | Red Halon Console Extinguisher — hold `ACTION` to spray foam cone |

### 3.5 RecipeId (`u8`) — The 4 Real ATC Flight Tasks
| ID | Name | `b` | `n` | Required Strip (`ItemKind`) | Needs Free Runway? | Occupies Runway? |
|---:|---|---:|---:|---|:---:|:---:|
| `0` | `TAKEOFF` | `0` | `1` | `2` (`StripCleared`) | **Yes** | No |
| `1` | `LANDING` | `20` | `2` | `3` (`StripRadar`) | **Yes** | **Yes** (until `GroundControl`) |
| `2` | `DIVERT` | `20` | `2` | `4` (`StripDiverted`) | **No** | No |
| `3` | `MAYDAY` | `40` | `3` | `5` (`StripMayday`) | **Yes** | **Yes** (until `GroundControl`) |

### 3.6 Live 3D AircraftKind (`u8`)
| `kind` | Name | Live 3D Visual Behavior |
|---:|---|---|
| `0` | `takeoff_wait` | Held short / lined up at runway threshold, waiting for `TAKEOFF` clearance |
| `1` | `takeoff_roll` | Accelerating down runway, rotating nose-up, climbing into the sky |
| `2` | `approach` | Descending on final approach toward runway, waiting for `LANDING` clearance |
| `3` | `landing_roll` | Touching down with tire smoke, rolling out, and **occupying** runway (until `GroundControl` taxis it off) |
| `4` | `divert_approach` | Inbound toward storm/runway corridor, waiting for `DIVERT` clearance |
| `5` | `divert_bank` | Banking sharply away (`roll != 0`) and climbing out to alternate airport |
| `6` | `mayday_approach` | Circling / descending with `smoking: true` emergency trail, waiting for `MAYDAY` clearance |
| `7` | `tcas_a` | Live TCAS Aircraft A flying East toward collision point (climbs sharply when resolved!) |
| `8` | `tcas_b` | Live TCAS Aircraft B flying West toward collision point (descends sharply when resolved!) |

### 3.7 StationState (`u8`), GamePhase (`u8`), EmoteKind (`u8`), EventKind (`u8`)
- **`StationState`:** `0 = Idle`, `1 = Working/Processing`, `2 = Ready`, `3 = WarnSlow`, `4 = WarnFast`, `5 = Burning`
- **`GamePhase`:** `0 = PrepGrace`, `1 = Playing`, `2 = Ended`
- **`EmoteKind`:** `0 = None`, `1 = MOVE!`, `2 = GROUND!`, `3 = TCAS!`, `4 = FIRE!`
- **`EventKind`:**
  - `0 = Pickup`
  - `1 = Drop`
  - `2 = Throw`
  - `3 = Catch`
  - `4 = Dash`
  - `5 = DashBump`
  - `6 = WorkTick`
  - `7 = ItemReady`
  - `8 = WarnBeep`
  - `9 = Ignite`
  - `10 = Extinguish`
  - `11 = ClearanceOk` *(value `v` = points earned)*
  - `12 = ClearanceBad` *(wrong strip type)*
  - `13 = TicketExpire`
  - `14 = PlatformWarn`
  - `15 = WindWarn`
  - `16 = PortalWarp`
  - `17 = FallVoid`
  - `18 = CountdownTick`
  - `19 = RoundEnd`
  - `20 = RunwayBlocked` *(valid strip, but all runways occupied or storm-blocked!)*
  - `21 = GroundCleared` *(aircraft cleared off runway at `GroundControl`)*
  - `22 = TcasWarn` *(mid-air collision alert started)*
  - `23 = TcasResolved` *(mid-air collision averted! `v` = 80)*
  - `24 = TcasFail` *(mid-air collision failed! `v` = 25)*
  - `25 = StormStart` *(storm cell rolled over a runway)*

---

## 4. Exact JSON Schemas

### 4.1 `get_level_meta_json_*` (Array of 7 Towers)
```json
[
  {
    "idx": 0,
    "name": "Regional Tower",
    "subtitle": "Open Cab",
    "width": 14,
    "height": 8,
    "duration": 180,
    "prep_grace": true,
    "runway_count": 1,
    "recipes": [0, 1],
    "stars": [
      [160, 280, 420, 560],
      [220, 380, 560, 740],
      [260, 440, 640, 840],
      [300, 500, 720, 940],
      [340, 560, 800, 1040]
    ]
  }
]
```

### 4.2 `get_level_static_json_*` (Loaded Once per Shift)
```json
{
  "level_idx": 0,
  "width": 14,
  "height": 8,
  "runway_count": 1,
  "tiles": [5, 5, 10, ...],
  "conveyor_dirs": [255, 255, 1, ...],
  "portals": [
    { "x": 2, "y": 4, "pair": 0 },
    { "x": 13, "y": 4, "pair": 0 }
  ]
}
```
*(Tile index is `y * width + x`.)*

### 4.3 `get_state_json_*` (Per-Frame Snapshot)
```json
{
  "tick": 1240,
  "phase": 1,
  "time_left": 142.5,
  "duration": 180.0,
  "score": 284,
  "combo_streak": 3,
  "combo_mult": 3,
  "assist_mode": false,
  "active_solo_idx": 0,
  "stats": {
    "dispatched": 4,
    "tips": 64,
    "tcas_saved": 1,
    "failed": 0,
    "max_combo": 3,
    "stars": 2
  },
  "radio_alert": { "code": 0, "t": 0.0 },
  "wind": { "state": 0, "dx": 0.0, "dy": 0.0, "t": 0.0 },
  "spark": { "active": false, "x": 0, "y": 0, "t": 0.0 },
  "runways": [
    {
      "id": 0,
      "z": -3.2,
      "occupied": true,
      "storm_blocked": false,
      "clearing_progress": 0.45
    }
  ],
  "aircraft": [
    {
      "id": 1,
      "callsign": "UA204",
      "kind": 0,
      "x": 2.0, "y": 0.15, "z": -3.2,
      "yaw": 0.0, "pitch": 0.0, "roll": 0.0,
      "runway": 0,
      "smoking": false,
      "order_id": 1
    }
  ],
  "tcas": {
    "active": true,
    "time_left": 9.4,
    "max_time": 14.0,
    "progress": 0.35,
    "x1": 4.2, "y1": 3.8, "z1": -5.0,
    "x2": 10.8, "y2": 3.8, "z2": -5.0,
    "resolved_timer": 0.0
  },
  "storm": {
    "active": true,
    "runway": 0,
    "x": 7.5,
    "z": -3.2,
    "intensity": 1.0
  },
  "players": [
    {
      "id": 0,
      "color": 0,
      "x": 4.5, "y": 5.2,
      "vx": 0.0, "vy": -4.2,
      "dir": 0,
      "tx": 4, "ty": 4,
      "held": { "k": 2 },
      "dashing": false,
      "working": false,
      "spraying": false,
      "respawn_t": 0.0,
      "emote": 0,
      "emote_t": 0.0
    }
  ],
  "stations": [
    {
      "x": 6, "y": 2,
      "item": { "k": 1 },
      "progress": 0.65,
      "state": 1,
      "overcook": 0.0,
      "fire": 0.0
    }
  ],
  "loose": [
    {
      "id": 12,
      "x": 7.3, "y": 4.5, "z": 1.4,
      "item": { "k": 1 },
      "thrown": true
    }
  ],
  "platforms": [
    {
      "id": 0,
      "x": 5.0, "y": 3.0, "w": 2.0, "h": 2.0,
      "state": 0,
      "warn_t": 0.0
    }
  ],
  "tickets": [
    {
      "id": 1,
      "callsign": "UA204",
      "recipe": 0,
      "time_left": 48.2,
      "max_time": 55.0,
      "expired_once": false
    }
  ],
  "events": [
    { "k": 11, "x": 12.5, "y": 1.5, "v": 28 }
  ]
}
```
*Notes:*
- `radio_alert.code`: `0 = None`, `1 = "RUNWAY OCCUPIED — CLEAR GROUND!"`, `2 = "RUNWAY STORM-BLOCKED!"`, `3 = "WRONG CLEARANCE STRIP!"`.
- `stations[]`: Only tiles with `item != null`, `fire > 0`, `progress > 0`, or `state != 0` need to be emitted each frame.
- `events[]` is cleared at the start of every `game_tick`.

---

## 5. WebSocket Multiplayer Protocol (`server/` ↔ `web/`)

**Model:** Host-authoritative WASM (100% unchanged—`server/server.mjs` and `web/net.js` require zero protocol edits). Player 0 (the room creator) runs the Rust WASM simulation locally, feeds remote inputs into `game_set_input(slot, ...)`, and broadcasts `state_snapshot` at **30 Hz** (`~33ms`) plus `level_static` on shift start.

### 5.1 Client → Server Messages
| `type` | Payload | Sender |
|---|---|---|
| `create_room` | `{ "name": "Alice" }` | Host |
| `join_room` | `{ "code": "ABCD", "name": "Bob" }` | Client |
| `start_game` | `{ "level_idx": 0, "assist_mode": false }` | Host |
| `restart_game` | `{}` | Host |
| `input` | `{ "mx": 0.0, "my": -1.0, "btn": 1 }` | Any client (30–60 Hz or on change) |
| `host_static` | `{ "data": <LevelStatic> }` | Host (on init/restart) |
| `host_state` | `{ "data": <GameState> }` | Host (at 30 Hz) |

### 5.2 Server → Client Messages
| `type` | Payload | Description |
|---|---|---|
| `room_state` | `{ "code": "ABCD", "host_slot": 0, "your_slot": 1, "players": [{"slot": 0, "name": "Alice"}, ...] }` | Sent on join/leave/create. |
| `remote_input` | `{ "slot": 1, "mx": 0.0, "my": -1.0, "btn": 1 }` | Relayed to Host only. |
| `level_static` | `{ "data": <LevelStatic> }` | Broadcast to non-host clients. |
| `state_snapshot` | `{ "data": <GameState> }` | Broadcast to non-host clients. |
| `error` | `{ "message": "Room full (max 5 players)" }` | Sent on invalid room/action. |
