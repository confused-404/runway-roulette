# RUNWAY RUSH — Shared WASM, Renderer & Network ABI Contract

This document is the **single source of truth** shared by:
- `wasm/` — Pure Rust WebAssembly simulation core (`cdylib`, **ZERO external Cargo crates**, compiled via `cargo build --target wasm32-unknown-unknown --release`)
- `web/` — WebGL2 3D Diorama Renderer, HUD, Input Manager, and Web Audio synthesizer
- `server/` — Node.js WebSocket multiplayer room relay (host-authoritative WASM)

All modules MUST strictly match the exports, coordinate frames, integer enums, and JSON schemas below.

---

## 1. Coordinate System & Units

- **Simulation Grid Space (Rust WASM):**
  - `x ∈ [0, width)` increases **East** (left → right on screen).
  - `y ∈ [0, height)` increases **South** (back/runway → front/camera on screen).
  - Integer tile `(gx, gy)` spans `[gx, gx + 1) × [gy, gy + 1)` with center `(gx + 0.5, gy + 0.5)`.
  - Elevation `z` (for thrown items and planes): `0.0` = floor, `0.85` = counter height, `> 0.85` = airborne.
- **WebGL2 3D World Space (`web/`):**
  - `worldX = sim.x`
  - `worldY = sim.z` (upward vertical axis)
  - `worldZ = sim.y`
  - Background runway tarmac strip runs horizontally at `worldZ = -3.0` (`worldY = 0.0`).
- **Fixed Timestep:** Frontend calls `game_tick(dt)` with clamped `dt <= 0.05` (target `1/60s = 0.016667`).

---

## 2. Rust WASM C-ABI Exports

`wasm/Cargo.toml` MUST use `crate-type = ["cdylib"]` and **zero `[dependencies]`**.

```rust
#[no_mangle] pub extern "C" fn alloc(len: usize) -> *mut u8;
#[no_mangle] pub extern "C" fn dealloc(ptr: *mut u8, len: usize);

/// Returns total number of levels (7).
#[no_mangle] pub extern "C" fn get_level_count() -> u32;

/// Initializes a match.
/// - player_count: 1..=5 (1 spawns 2 switchable solo avatars!)
/// - level_idx: 0..=6
/// - assist_mode: 0 = Normal, 1 = Assist Mode
#[no_mangle] pub extern "C" fn game_init(player_count: u32, level_idx: u32, assist_mode: u32);

/// Restarts the current level with the same player_count and assist_mode.
#[no_mangle] pub extern "C" fn game_restart();

/// Sets live input for player_idx (0..player_count).
/// In 1P solo mode, player_idx=0 controls whichever solo avatar is currently active.
/// - move_x, move_y: [-1.0, 1.0]
/// - buttons: bitmask (see Section 3)
#[no_mangle] pub extern "C" fn game_set_input(player_idx: u32, move_x: f32, move_y: f32, buttons: u32);

/// Advances simulation by dt seconds and regenerates the per-frame state JSON buffer.
#[no_mangle] pub extern "C" fn game_tick(dt: f32);

/// Level select metadata JSON (all 7 levels: names, recipes, star thresholds).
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
| 0 | `1` | `BTN_PICKUP` | Rising edge (Pick Up / Drop / Combine) |
| 1 | `2` | `BTN_ACTION` | Hold (`PrepDesk` / `TrayReset` / `Extinguisher`), Rising edge (Throw) |
| 2 | `4` | `BTN_DASH` | Rising edge (Dash, NO input buffering) |
| 3 | `8` | `BTN_EMOTE` | Rising edge (Cycle/trigger Emote) |
| 4 | `16` | `BTN_SWITCH` | Rising edge (1P Solo avatar switch) |

### 3.2 Direction (`dir: u8`)
`0 = North (-y)`, `1 = East (+x)`, `2 = South (+y)`, `3 = West (-x)`, `255 = None`

### 3.3 TileKind (`u8`)
| ID | Name | Walkable | Interactive | Notes |
|---:|---|:---:|:---:|---|
| `0` | `Void` | No | No | Tarmac drop-off / chasm (falling = 5s respawn, thrown items pass over) |
| `1` | `Floor` | Yes | No | Standard terminal floor |
| `2` | `IceFloor` | Yes | No | Low-friction slippery apron |
| `3` | `Conveyor` | Yes | No | Moves players & floor items in `conveyor_dirs[i]` at `1.1 tiles/s` |
| `4` | `Counter` | No | Yes | Plain surface; holds 1 item/tray |
| `5` | `Wall` | No | No | Solid structural pillar/wall (blocks movement & throws) |
| `6` | `DepotPlan` | No | Yes | Infinite `RawPlan` |
| `7` | `DepotFuel` | No | Yes | Infinite `RawFuel` |
| `8` | `DepotCargo` | No | Yes | Infinite `RawCargo` |
| `9` | `DepotDeIce` | No | Yes | Infinite `RawDeIce` |
| `10` | `DepotVip` | No | Yes | Infinite `VipPass` |
| `11` | `PrepDesk` | No | Yes | Active-hold verification/prep desk |
| `12` | `FuelPump` | No | Yes | Passive 10s pump (`RawFuel` → `PressurizedFuel`, burnable) |
| `13` | `DeIceBoiler` | No | Yes | Passive 10s boiler (`MixedDeIce` → `HotDeIce`, burnable) |
| `14` | `Dispatch` | No | Yes | Runway output hatch (serves loaded `ClearanceTray`) |
| `15` | `TrayReturn` | No | Yes | Spawns `DirtyTray` 4s after dispatch (stacks up to 4) |
| `16` | `TrayReset` | No | Yes | Active-hold terminal (`DirtyTray` → `CleanTray`) |
| `17` | `RejectChute` | No | Yes | Trash chute (dumps items / clears tray contents) |
| `18` | `Portal` | Yes | No | 2-way pneumatic portal (warps players & thrown supplies) |

### 3.4 ItemKind (`u8`) & Component Mask (`u8`)
An item in JSON is represented as `null` (empty) or `{ "k": ItemKind, "m": ComponentMask }`:

| `k` | Name | Throwable (`ACTION`) | Notes |
|---:|---|:---:|---|
| `1` | `RawPlan` | Yes | Prep at `PrepDesk` → `ClearedPlan` |
| `2` | `RawFuel` | Yes | Cook at `FuelPump` → `PressurizedFuel` |
| `3` | `RawCargo` | Yes | Prep at `PrepDesk` → `InspectedCargo` |
| `4` | `RawDeIce` | Yes | Prep at `PrepDesk` → `MixedDeIce` |
| `5` | `VipPass` | Yes | Ready component (`COMP_VIP`) |
| `6` | `ClearedPlan` | Yes | Ready component (`COMP_PLAN`) |
| `7` | `PressurizedFuel` | Yes | Ready component (`COMP_FUEL`) |
| `8` | `InspectedCargo` | Yes | Ready component (`COMP_CARGO`) |
| `9` | `MixedDeIce` | Yes | Cook at `DeIceBoiler` → `HotDeIce` |
| `10` | `HotDeIce` | Yes | Ready component (`COMP_DEICE`) |
| `11` | `ClearanceTray` | **No** *(Dash-Drop only)* | `m` = bitmask of loaded components (`0` = empty clean tray) |
| `12` | `DirtyTray` | **No** *(Dash-Drop only)* | Must be reset at `TrayReset` |
| `13` | `FireExtinguisher` | **No** *(Dash-Drop only)* | Hold `ACTION` to spray halon foam |
| `14` | `BurntWaste` | Yes | Must be dumped at `RejectChute` |

**`ComponentMask` (`m: u8`) bitflags** (used on `ClearanceTray` and recipes):
- `1 << 0` (`1`): `COMP_PLAN` (`ClearedPlan`)
- `1 << 1` (`2`): `COMP_FUEL` (`PressurizedFuel`)
- `1 << 2` (`4`): `COMP_CARGO` (`InspectedCargo`)
- `1 << 3` (`8`): `COMP_DEICE` (`HotDeIce`)
- `1 << 4` (`16`): `COMP_VIP` (`VipPass`)

### 3.5 RecipeId (`u8`)
| ID | Name | `b` | `n` | Required `ComponentMask` |
|---:|---|---:|---:|---:|
| `0` | `Commuter` | `0` | `1` | `1` (`PLAN`) |
| `1` | `Hopper` | `20` | `2` | `3` (`PLAN | FUEL`) |
| `2` | `Cargo` | `20` | `3` | `7` (`PLAN | FUEL | CARGO`) |
| `3` | `VIP` | `20` | `3` | `21` (`PLAN | CARGO | VIP`) |
| `4` | `DeIce` | `40` | `3` | `11` (`PLAN | FUEL | DEICE`) |
| `5` | `Transatlantic` | `40` | `4` | `15` (`PLAN | FUEL | CARGO | DEICE`) |

### 3.6 StationState (`u8`), GamePhase (`u8`), EmoteKind (`u8`), EventKind (`u8`)
- **`StationState`:** `0 = Idle`, `1 = Working/Cooking`, `2 = Ready`, `3 = WarnSlow`, `4 = WarnFast`, `5 = WarnFrantic`, `6 = Burning`
- **`GamePhase`:** `0 = PrepGrace`, `1 = Playing`, `2 = Ended`
- **`EmoteKind`:** `0 = None`, `1 = MOVE!`, `2 = FUEL!`, `3 = TRAYS!`, `4 = FIRE!`
- **`EventKind`:**
  `0 = Pickup`, `1 = Drop`, `2 = Throw`, `3 = Catch`, `4 = Dash`, `5 = DashBump`, `6 = WorkTick`, `7 = ItemReady`, `8 = WarnBeep`, `9 = Ignite`, `10 = Extinguish`, `11 = DispatchOk`, `12 = DispatchBad`, `13 = TicketExpire`, `14 = PlatformWarn`, `15 = WindWarn`, `16 = PortalWarp`, `17 = FallVoid`, `18 = CountdownTick`, `19 = RoundEnd`

---

## 4. Exact JSON Schemas

### 4.1 `get_level_meta_json_*` (Array of 7 Levels)
```json
[
  {
    "idx": 0,
    "name": "Terminal 1",
    "subtitle": "Open Apron",
    "width": 14,
    "height": 9,
    "duration": 180,
    "prep_grace": true,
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

### 4.2 `get_level_static_json_*` (Loaded Once per Match)
```json
{
  "level_idx": 0,
  "width": 14,
  "height": 9,
  "runway_z": -3.0,
  "tiles": [5, 5, 14, ...],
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
    "failed": 0,
    "max_combo": 3,
    "stars": 2
  },
  "wind": { "state": 0, "dx": 0.0, "dy": 0.0, "t": 0.0 },
  "spark": { "active": false, "x": 0, "y": 0, "t": 0.0 },
  "players": [
    {
      "id": 0,
      "color": 0,
      "x": 4.5, "y": 5.2,
      "vx": 0.0, "vy": -4.2,
      "dir": 0,
      "tx": 4, "ty": 4,
      "held": { "k": 11, "m": 3 },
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
      "item": { "k": 2, "m": 0 },
      "progress": 0.65,
      "state": 1,
      "overcook": 0.0,
      "fire": 0.0,
      "stack": 0
    }
  ],
  "loose": [
    {
      "id": 12,
      "x": 7.3, "y": 4.5, "z": 1.4,
      "item": { "k": 1, "m": 0 },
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
      "recipe": 1,
      "time_left": 54.2,
      "max_time": 70.0,
      "expired_once": false
    }
  ],
  "planes": [
    {
      "id": 1,
      "recipe": 1,
      "x": 8.4, "z": 1.2,
      "pitch": 0.25,
      "progress": 0.62
    }
  ],
  "events": [
    { "k": 11, "x": 12.5, "y": 1.5, "v": 76 }
  ]
}
```
*Notes on `stations[]`: Only tiles that currently have an `item != null`, `fire > 0`, `stack > 0`, or `state != 0` need to be emitted each frame, keeping snapshot size ~3–6 KB. `events[]` is cleared at the start of every `game_tick`.*

---

## 5. WebSocket Multiplayer Protocol (`server/` ↔ `web/`)

**Model:** Host-authoritative WASM. Player 0 (the room creator) runs the Rust WASM simulation locally, feeds remote inputs into `game_set_input(slot, ...)`, and broadcasts `state_snapshot` at **30 Hz** (`~33ms`) plus `level_static` on match start. The Node.js server (`server/`) acts as a lightweight room manager & low-latency JSON message relay (supporting 1–5 players per room).

### 5.1 Client → Server Messages
| `type` | Payload | Sender |
|---|---|---|
| `create_room` | `{ "name": "Alice" }` | Host |
| `join_room` | `{ "code": "ABCD", "name": "Bob" }` | Client |
| `start_game` | `{ "level_idx": 0, "assist_mode": false }` | Host |
| `restart_game` | `{}` | Host |
| `input` | `{ "mx": 0.0, "my": -1.0, "btn": 1 }` | Any client (sent at 30–60 Hz or on change) |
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
