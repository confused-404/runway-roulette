# RUNWAY RUSH — Complete Game Design Specification

**Genre:** 1–5 Player Co-op 3D Air Traffic Control / Airport Party Game (Overcooked-inspired)  
**Architecture:** Deterministic Rust WebAssembly simulation (`wasm/`) + WebGL2 3D Diorama Renderer (`web/`) + WebSocket Room Server (`server/`)  
**Design Pillar:** Every mechanic, number, formula, timing window, and level escalation is grounded 1:1 in proven Overcooked design principles—translated into a frantic, readable miniature airport tarmac.

---

## 1. Core Loop, Order Queue & Scoring

### 1.1 Departure Ticket Rail (FIFO Queue)
- **Capacity:** Maximum **5** visible departure tickets arranged left-to-right (Index `0` = oldest / leftmost FIFO head).
- **Queue Stall:** If all 5 slots are full, new ticket spawning pauses until a slot opens.
- **Initial & Ongoing Spawn Cadence:**
  - At `t = 0`, 2 tickets spawn immediately (deterministic opening sequence on every level, especially Level 7).
  - Subsequent tickets spawn on a level-specific interval (`14s–18s`, scaled slightly faster for 3–5 players), or immediately after `1.5s` if the rail becomes empty (`0` tickets).
- **Patience Bar & Speed Tips:**
  Each ticket has a countdown patience bar (`max_time` = `60s`–`95s` depending on recipe complexity; `1.5×` in Assist Mode):
  - **Green** (`> 60%` remaining): **`+8`** tip (`t = 8`)
  - **Yellow** (`25%–60%` remaining): **`+5`** tip (`t = 5`)
  - **Red** (`< 25%` remaining): **`+3`** tip (`t = 3`)
- **Duplicate Matching:** Delivering a tray that matches multiple active tickets automatically resolves the **lowest-remaining-time** matching duplicate.

### 1.2 Scoring Formula & FIFO Combo
```text
Total = b + (20 * n) + (m * t)
```
- `b` = Recipe base complexity bonus (`0`, `20`, or `40`)
- `n` = Number of assembled components (`1`, `2`, `3`, or `4`)
- `m` = Current FIFO combo multiplier (`1`, `1`, `2`, `3`, `4` visual cap):
  - `combo_streak == 0` → `m = 1` (visual `1x`)
  - `combo_streak == 1` → `m = 1` (visual `1x`)
  - `combo_streak == 2` → `m = 2` (visual `2x`)
  - `combo_streak == 3` → `m = 3` (visual `3x`)
  - `combo_streak >= 4` → `m = 4` (visual capped at `4x`, `combo_streak` continues incrementing internally for `Max Combo` stats)
- `t` = Speed tip (`8`, `5`, or `3`)

**FIFO Advancement & Final Dish Exception:**
- **Final Dish Exception:** Score is ALWAYS calculated using the current multiplier `m` **before** updating `combo_streak`. A last-second out-of-order delivery still cashes in the active multiplier!
- After scoring:
  - If the resolved ticket was at **Index `0`** (leftmost FIFO head): `combo_streak += 1`.
  - If the resolved ticket was at **Index `> 0`** (out of order): `combo_streak = 0`.

### 1.3 Penalties & Failure States (No Lives System)
- **Fixed-Timer Score Chasing:** There is NO lives system; rounds always run to `0:00`.
- **Expired Ticket:** `-10` points (clamped at `0` minimum), `combo_streak` resets to `0` (`1x`), `failed += 1`, and the ticket **resets its timer to full** in a **dark-red warning state** (`expired_once = true`).
- **Wrong Delivery (at Dispatch Hatch):** `0` point penalty, reject buzz SFX + red hatch flash, tray is **not** consumed (remains in player's hands), and `combo_streak` resets to `0` (`1x`).

### 1.4 Round Timer, Prep Grace & End-of-Round
- **Round Duration:** `180s`–`210s` (`3:00`–`3:30`) per level.
- **Prep Grace Period:** On **Levels 1, 3, and 4** (which introduce new recipes/mechanics), the round timer stays paused at full duration until the **first flight is dispatched**.
- **Endgame Escalation:**
  - **Last 30s (`<= 30.0s`):** Music shifts to frantic high-tempo layer; HUD timer pulses flashing red.
  - **Last 10s (`<= 10.0s`):** Urgent countdown tick SFX every whole second (`10..1`), followed by final runway horn at `0`.
- **Instant Retry & Breakdown:** Pressing `R` (or clicking Retry) immediately resets the round. Results modal displays:
  - **Dispatched**, **Tips Earned**, **Failed**, **Max Combo**, **Total Score**, and **Stars Earned** (1–3 Stars + 4th Mastery Star).

### 1.5 Assist Mode (AYCE-Inspired Accessibility Toggle)
Available on the Level Select screen without softening default difficulty:
- Round timer extended by **`+60s`**.
- Ticket patience timers multiplied by **`1.5×`**.
- **Burning disabled:** `FuelPump` and `DeIceBoiler` hold at Ready indefinitely (never ignite).
- **Electrical spark fires disabled** on Level 7 (and fire spread disabled).
- Falling respawn time reduced from `5.0s` to `2.0s`.

---

## 2. Controls, Movement & Physics (1–5 Players)

### 2.1 Core Verbs
| Input | Keyboard P1 | Keyboard P2 (Local) | Gamepad | Behavior |
|---|---|---|---|---|
| **Move** | `W A S D` | `Arrow Keys` | Left Stick / D-Pad | Continuous 2D movement (`4.2 tiles/s`). Sets cardinal facing `N/S/E/W`. |
| **Pick Up / Drop** | `E` or `Space` | `Enter` | `A` / Cross | Context-sensitive single-item hands: pick up, drop, place on station/counter, assemble onto tray. |
| **Action / Work / Throw** | `Q` or `F` | `Right Shift` | `X` / Square | Hold at `PrepDesk` or `TrayReset`; tap in open space to throw raw/processed supply; hold with `FireExtinguisher` to spray foam. |
| **Dash** | `Left Shift` | `Right Ctrl` | `B` / Circle | `0.42s` cooldown (~143 BPM), **NO input buffering**, `0.14s` burst at `2.6×` speed (`10.9 tiles/s`), knocks back teammates on contact. |
| **Emote** | `C` | `/` | `Y` / Triangle | Cycles overhead icon bubble (`MOVE!`, `FUEL!`, `TRAYS!`, `FIRE!`) for `2.0s`. |
| **Solo Switch** | `Tab` | — | `LB` / `RB` | **1P Solo only:** swaps control between Controller 1A (Blue) and Controller 1B (Red). |

### 2.2 Movement, Collision & Targeting
- **Solid Player-to-Player Collision:** Circular collision (`radius = 0.34 tiles`) resolves overlap between players—creating genuine body-blocking in 1-tile corridors.
- **Dash Knockback:** Dashing into a teammate applies a `4.5 tiles/s` knockback impulse for `0.15s` + `DashBump` SFX/sparks.
- **Cardinal Tile Targeting:** Projects `0.75 tiles` ahead along the player's cardinal facing (`N/S/E/W`) and snaps to integer grid cell `(tx, ty)`. The targeted tile/station displays a **bright white outline highlight** in 3D.
- **Ice Physics (Levels 6 & 7):** On `IceFloor` tiles, acceleration drops to `35%` and deceleration friction drops to `20%` (momentum sliding).
- **Conveyor Belts (Levels 4 & 7):** Push standing players and loose floor items along belt direction at `1.1 tiles/s`.

### 2.3 Throwing & Dash-Drop Tech
- **Standard Throw (`ACTION` tap):**
  - Allowed items: ALL raw & processed supplies (`RawPlan`, `RawFuel`, `RawCargo`, `RawDeIce`, `VipPass`, `ClearedPlan`, `InspectedCargo`, `MixedDeIce`, `PressurizedFuel`, `HotDeIce`).
  - Trajectory: Horizontal speed `8.5 tiles/s`, parabolic arc (`vz = 3.2`, gravity `14.0`), travels ~`3.2 tiles` (clears 1–2 tile chasms and counters!).
  - **Auto-Catch:** An empty-handed teammate within `0.65 tiles` of a thrown supply automatically catches it!
  - **Direct Station Drop-In:** A thrown `RawFuel` landing on an empty `FuelPump`, or `MixedDeIce` landing on an empty `DeIceBoiler`, loads directly into the station and starts processing!
  - **Portal Warping:** Thrown supplies entering a Pneumatic Portal emerge from the paired portal preserving velocity.
- **Non-Throwable Items & Dash-Drop Tech:**
  - `ClearanceTray` (clean, dirty, or loaded) and `FireExtinguisher` **cannot** be thrown with `ACTION`.
  - **Dash-Drop Momentum Tech:** Pressing `PICKUP` (Drop) within `0.12s` of initiating a `DASH` launches ANY held item (including trays and extinguishers!) forward at `6.5 tiles/s` (~`2.2 tiles` slide/hop). Dash-dropped items **never** auto-catch and require manual pickup.

---

## 3. Stations & 1:1 ATC Mapping

| Station | Grid Role | Input → Output | Timing & Rules |
|---|---|---|---|
| **Supply Depots** (`Plan`, `Fuel`, `Cargo`, `DeIce`, `VIP`) | Infinite supply | Empty hands → Raw supply (or `VipPass`) | Instant pickup on `PICKUP`. |
| **Verification / Prep Desk** (`PrepDesk`) | Active-hold work | `RawPlan`→`ClearedPlan` (`2.5s`), `RawCargo`→`InspectedCargo` (`3.0s`), `RawDeIce`→`MixedDeIce` (`2.5s`) | Hold `ACTION`. Locks player in place with **`0.15s` startup lag**. Progress persists if interrupted. **2 players on same desk = `1.6×` speed**. **1P Solo switch-away = unattended avatar continues at `0.7×` speed**. |
| **Fuel Pressure Pump** (`FuelPump`) | Passive timed (`10.0s`) | `RawFuel` → `PressurizedFuel` | Accepts drop or throw. Warning escalation below! |
| **De-Ice Boiler** (`DeIceBoiler`) | Passive timed (`10.0s`) | `MixedDeIce` → `HotDeIce` | Accepts drop or throw. Warning escalation below! |
| **Clearance Tray** (Item) | Finite assembly vessel | Holds any subset of 5 ready components | `3–4` trays per level. Assembles in **any order**. Dumping a tray in Reject Chute clears contents and keeps the clean tray! |
| **Dispatch Hatch** (`Dispatch`) | Runway output | Loaded `ClearanceTray` → Score + Takeoff | Validates against active tickets. Triggers miniature 3D plane takeoff on background tarmac. Queues `DirtyTray` at `TrayReturn` after **`4.0s`**. |
| **Tray Return Chute** (`TrayReturn`) | Closed-loop bottleneck | Spawns `DirtyTray` | Stacks up to 4 dirty trays (`4.0s` after each dispatch). |
| **Tray Reset Terminal** (`TrayReset`) | Active-hold work | `DirtyTray` → `CleanTray` (`2.5s`) | Hold `ACTION`. Same `0.15s` startup lag, `1.6×` co-op, `0.7×` 1P solo-switch rules as `PrepDesk`. |
| **Reject Chute** (`RejectChute`) | Trash bin | Any item / burnt waste | Destroys single items; empties a `ClearanceTray` back to clean. |
| **Halon Fire Extinguisher** (Item) | Fire suppression | Hold `ACTION` to spray foam cone | `2.2-tile` reach, `50°` cone. Reduces fire intensity by `0.4/s` (`2.5s` to douse full fire). |
| **Counter** (`Counter`) | Work surface | Holds 1 item or tray | Allows placing components onto a resting tray or passing across divides. |

### 3.1 Burnable Station Warning Escalation (`FuelPump` & `DeIceBoiler`)
Once the `10.0s` processing timer completes (`overcook = 0.0s`):
1. **`0.0s – 5.0s` (Ready):** Green checkmark icon + ready chime. Safe to pick up or plate directly onto a held tray.
2. **`5.0s – 10.0s` (Slow Warning):** Flashing red `!` + slow warning beep (`1.0 Hz`).
3. **`10.0s – 15.0s` (Fast Warning):** Flashing red `!` + fast warning beep (`2.5 Hz`).
4. **`15.0s – 18.0s` (Frantic Warning):** Flashing red `!` + frantic warning beep (`5.0 Hz`).
5. **`>= 18.0s` (IGNITION):** Contents turn to `BurntWaste`, station ignites (`fire = 1.0`), blocking use until extinguished. Active fire spreads to an adjacent non-floor station/counter every `6.0s`.

---

## 4. The 6 Flight Recipes

| ID | Flight Type | `b` | `n` | Components Required (Any Order) | Base Score (`b + 20n`) | Ticket Patience |
|---:|---|---:|---:|---|---:|---:|
| `0` | **Commuter** | `0` | `1` | `ClearedPlan` | `20` | `60s` |
| `1` | **Hopper** | `20` | `2` | `ClearedPlan` + `PressurizedFuel` | `60` | `70s` |
| `2` | **Cargo** | `20` | `3` | `ClearedPlan` + `PressurizedFuel` + `InspectedCargo` | `80` | `80s` |
| `3` | **VIP** | `20` | `3` | `ClearedPlan` + `InspectedCargo` + `VipPass` | `80` | `75s` |
| `4` | **DeIce** | `40` | `3` | `ClearedPlan` + `PressurizedFuel` + `HotDeIce` | `100` | `85s` |
| `5` | **Transatlantic** | `40` | `4` | `ClearedPlan` + `PressurizedFuel` + `InspectedCargo` + `HotDeIce` | `120` | `95s` |

---

## 5. Seven Escalating Levels

All levels use a `14×9` to `16×10` grid that fits 100% on one fixed 16:9 screen with a background runway tarmac strip at `Z = -3.0`.

| # | Name | Grid | Time | Prep Grace | Trays | Recipes | Signature Mechanics & Layout |
|---:|---|---:|---:|:---:|---:|---|---|
| 1 | **Terminal 1** *(Open Apron)* | `14×9` | `180s` | **Yes** | 3 | `Commuter`, `Hopper` | Wide open floor, clear left-to-right flow (Depots → Prep → Pumps → Dispatch → Return/Reset). Teaches core loop & FIFO combo. |
| 2 | **Narrow Jetway** *(Choke Points)* | `14×9` | `180s` | No | 3 | `Commuter`, `Hopper`, `Cargo` | Central service island creates **1-tile corridors** around perimeter; solid body-blocking forces lane discipline, Dash-bumping awareness, and counter handoffs. |
| 3 | **Split Concourse** *(Divided Terminal)* | `15×9` | `195s` | **Yes** | 4 | `Hopper`, `Cargo`, `VIP` | 2-tile taxiway chasm divides Left (Depots + Prep) from Right (Fuel Pumps + Dispatch + Tray Loop) with a 2-tile pass-through counter bridge. Forces **throwing supplies** across the chasm! |
| 4 | **Baggage Carousel** *(Conveyors & Dual Timers)* | `15×10` | `195s` | **Yes** | 4 | `Hopper`, `Cargo`, `DeIce` | Perimeter conveyor loop (`1.1 tiles/s`) moves supplies & players; introduces **De-Ice Boiler** alongside **Fuel Pump** (dual burnable stations!). |
| 5 | **Shifting Airbridges** *(Moving Platforms)* | `16×10` | `210s` | No | 4 | `Cargo`, `VIP`, `DeIce`, `Transatlantic` | 3 tarmac islands linked by **2 sliding airbridges** (`16s` cycle, `3.0s` amber alarm telegraph before shifting). Falling into void = **`5.0s` respawn** (held trays auto-return to `TrayReturn`). |
| 6 | **Arctic Crosswind** *(Ice + Wind + Portals)* | `16×10` | `210s` | No | 4 | `Hopper`, `VIP`, `DeIce`, `Transatlantic` | Slippery **Ice Floor** apron, periodic **Jet-Blast Crosswind** (`every 22s`, `2.5s` warning siren, `4.0s` push at `2.8 tiles/s`), and a **2-way Pneumatic Portal** pair warping both players and thrown supplies! |
| 7 | **Hub Meltdown** *(The Finale)* | `16×10` | `210s` | No | 4 *(2 start dirty!)* | **All 6** | Starts with **2 Dirty Trays** in Return Chute. Combines 1 moving airbridge + conveyor strip + ice patch + **Electrical Spark Hazards** (`every 25s`, `3.0s` telegraph on a counter, then ignites fire). Deterministic opening (`Commuter`, `Hopper`, `DeIce`, `Transatlantic`). Tuned for ~10 attempts to clear/master. |

### 5.1 Star Thresholds (`[1★, 2★, 3★, 4★ Mastery]`) by Player Count

| Level | 1P Solo | 2P | 3P | 4P | 5P |
|---|---|---|---|---|---|
| **L1: Terminal 1** | `160 / 280 / 420 / 560` | `220 / 380 / 560 / 740` | `260 / 440 / 640 / 840` | `300 / 500 / 720 / 940` | `340 / 560 / 800 / 1040` |
| **L2: Narrow Jetway** | `200 / 340 / 500 / 660` | `280 / 460 / 680 / 880` | `340 / 540 / 780 / 1000` | `380 / 620 / 880 / 1140` | `420 / 680 / 960 / 1240` |
| **L3: Split Concourse** | `240 / 400 / 580 / 760` | `320 / 540 / 780 / 1020` | `380 / 640 / 920 / 1180` | `440 / 720 / 1040 / 1340` | `480 / 800 / 1140 / 1460` |
| **L4: Baggage Carousel** | `260 / 440 / 640 / 840` | `360 / 600 / 860 / 1120` | `420 / 700 / 1000 / 1300` | `480 / 800 / 1140 / 1480` | `540 / 880 / 1260 / 1620` |
| **L5: Shifting Airbridges** | `280 / 480 / 700 / 920` | `400 / 660 / 960 / 1240` | `480 / 780 / 1120 / 1460` | `540 / 880 / 1260 / 1640` | `600 / 980 / 1400 / 1820` |
| **L6: Arctic Crosswind** | `300 / 500 / 740 / 980` | `420 / 700 / 1020 / 1320` | `500 / 820 / 1180 / 1540` | `580 / 940 / 1360 / 1760` | `640 / 1040 / 1500 / 1940` |
| **L7: Hub Meltdown** | `340 / 580 / 840 / 1120` | `480 / 800 / 1160 / 1520` | `580 / 960 / 1380 / 1800` | `660 / 1100 / 1580 / 2060` | `740 / 1220 / 1760 / 2280` |

---

## 6. Camera, Readability & 5-Player Accessibility

### 6.1 Fixed 3D Diorama Camera
- **Projection:** Perspective camera, **`FOV = 20°`** (telephoto compression minimizes perspective distortion across the grid, matching Overcooked's tactile miniature look).
- **Orientation:** **`45°` downward pitch**, looking directly at the grid center `(width/2, 0.0, height/2 - 0.6)` so both the full terminal floor and the background runway tarmac (`Z = -3.0`) remain 100% visible on a single 16:9 viewport.
- **No dynamic camera panning/zooming** (except subtle 0.15s impact micro-shake on fire ignition or wrong dispatch).

### 6.2 5-Player Color & Geometric Floor Rings (Colorblind-Safe)
Each controller character wears a high-contrast hi-vis vest + headset and stands on a crisp ground ring with a distinct shape:

| Player | Color | Hex | Floor Ring Shape |
|---|---|---|---|
| **P1** *(or 1P-A)* | Blue | `#3b82f6` | **Circle** |
| **P2** *(or 1P-B)* | Red | `#ef4444` | **Triangle** |
| **P3** | Green | `#22c55e` | **Square** |
| **P4** | Yellow | `#eab308` | **Hexagon** |
| **P5** | Purple | `#a855f7` | **Star** |

### 6.3 HUD Layout
- **Top-Left:** Horizontal FIFO Departure Ticket Rail (up to 5 cards showing Flight Type, component icon badges, color-coded patience bar, dark-red expired border).
- **Top-Right:** Round Timer (`MM:SS`, "PREP" badge during grace period, flashing red `<= 30s`), Total Score, FIFO Combo Multiplier badge (`1x`–`4x` with flame glow at `4x`), and `ASSIST` pill if enabled.
- **Bottom Bar:** Compact player badges (color + shape icon, active solo indicator, room/connection status, quick controls legend, mute & restart `R` buttons).
- **World-Space Diegetic UI (projected 2D overlay or 3D billboards):** Station progress bars, green ready checkmarks, escalating red `!` warning badges, overhead emote bubbles (`MOVE!`, `FUEL!`, `TRAYS!`, `FIRE!`), respawn countdown rings, and bright white tile-target outline.

### 6.4 Synthesized Web Audio Cues
- **Core Interactions:** Crisp tactile pop (`Pickup`), soft thud (`Drop`), whoosh (`Throw`), snappy glove pop (`Catch`), punchy air-burst (`Dash`), comic boing (`DashBump`), rhythmic keyboard/stamp clicks (`ChopTick`).
- **Stations & Alerts:** Pleasant airport chime (`ItemReady`), escalating sonar/alarm beeps (`WarnBeep` at 1/2.5/5 Hz), ignition roar + crackle (`Ignite`), pressurized hiss (`Extinguish`).
- **Dispatch & Round:** Jet spool-up + happy triad chime (`DispatchOk`, pitch rises with `combo_mult`), harsh buzzer (`DispatchBad`), sad descending horn (`TicketExpire`), airbridge klaxon (`PlatformWarn`), wind turbine howl (`WindWarn`), pneumatic tube thump (`PortalWarp`), countdown ticks (`10..1`), final tower horn (`RoundEnd`).
- **Dynamic Music:** Upbeat procedural airport-lounge / brass-synth loop at ~128 BPM that seamlessly shifts to a frantic ~152 BPM variant during the final 30 seconds.
