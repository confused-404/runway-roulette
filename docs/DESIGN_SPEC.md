# RUNWAY RUSH — Complete Game Design Specification

**Genre:** 1–5 Player Co-op 3D Air Traffic Control Party Game (Overcooked-inspired)  
**Architecture:** Deterministic Rust WebAssembly simulation (`wasm/`) + WebGL2 3D Cutaway Tower & Live Airspace Renderer (`web/`) + WebSocket Room Server (`server/`)  
**Design Pillar:** Authentic, high-stakes **Air Traffic Controller (ATC) tasks**—issuing takeoff clearances, guiding final-approach landings, diverting flights around storm cells, clearing taxiing aircraft off occupied runways at Ground Control, and averting mid-air collisions via TCAS—all inside a **fixed-camera 3D Cutaway Control Tower with LIVE 3D Runways & Sky directly outside the panoramic glass on the same single screen**. Every pacing curve, timing window, scoring formula, and co-op bottleneck is built on proven Overcooked mechanics.

---

## 1. The Single-Screen Cutaway Control Tower & Live 3D Airspace

The entire experience takes place on **one fixed 16:9 screen** with zero dynamic panning or camera cuts:

- **Foreground / Bottom ~60% of Viewport — Cutaway 3D Control Tower Cab (`14×8` to `16×9` grid):**
  - Open-roofed miniature ATC tower floor with panoramic angled glass along the back (`North / -Z`) wall.
  - 1–5 chunky ATC controllers (hi-vis vests, headsets, colorblind-safe geometric floor rings) sprint, dash, body-block, and toss **Flight Progress Strips** between glowing consoles.
- **Background / Top ~40% of Viewport — Live 3D Airfield & Sky:**
  - Directly visible through and above the tower glass: **LIVE 3D Runway 09** (Levels 1–7) and **Runway 27** (Levels 4–7), connecting taxiways, drifting storm cells, and **LIVE 3D aircraft** that physically react in real time to every clearance issued inside the tower:
    - **TAKEOFF:** A jet sits lined up at the runway threshold with flashing strobes waiting for clearance. The instant a `StripCleared` is broadcast at `TowerRadio`, it spools up, accelerates down the runway, rotates, and climbs into the sky!
    - **LANDING:** An inbound jet descends along the glideslope on final approach. When `StripRadar` is broadcast at `TowerRadio`, it flares, touches down with tire-smoke puffs, rolls out, and **occupies the runway** until a controller clears it to the gate at `GroundControl`!
    - **DIVERT:** A jet approaches a storm-threatened corridor. When `StripDiverted` is broadcast at `TowerRadio` (works even if all runways are occupied or storm-blocked!), it banks sharply away and climbs out to its alternate airport!
    - **MAYDAY:** A distressed jet circles on emergency approach trailing dark smoke. When `StripMayday` is broadcast at `TowerRadio`, it makes a priority landing with emergency strobes and **occupies the runway** until cleared at `GroundControl`!
    - **LIVE TCAS MID-AIR COLLISION (Levels 2–7):** Two live 3D aircraft visibly converge on each other in the sky above the airfield, linked by a **flashing red collision vector line** and pulsing countdown ring. When players hold Action at the **TCAS Override Console**, the two planes visibly pitch apart (one climbs steeply, one descends) and avert disaster!

---

## 2. Core Loop, Strip Rail & Scoring

### 2.1 Flight Strip Rail (FIFO Queue)
- **Capacity:** Maximum **5** active flight strips arranged left-to-right at the top of the screen (Index `0` = oldest / leftmost FIFO head).
- **Queue Stall:** When all 5 slots are full, new flight arrivals pause until a slot clears.
- **Initial & Ongoing Spawn Cadence:**
  - At `t = 0`, 2 flights appear immediately (deterministic opening sequence on every level, especially Level 7).
  - Subsequent flights arrive on a level-specific interval (`13s–17s`, scaled slightly faster for 3–5 players), or within `1.5s` if the rail is ever emptied.
- **Patience Bar & Speed Tips:**
  Each flight strip has a countdown bar (`max_time` = `55s`–`75s` by task complexity; `1.5×` in Assist Mode):
  - **Green** (`> 60%` remaining): **`+8`** bonus (`t = 8`)
  - **Yellow** (`25%–60%` remaining): **`+5`** bonus (`t = 5`)
  - **Red** (`< 25%` remaining): **`+3`** bonus (`t = 3`)
- **Duplicate Matching:** Broadcasting a clearance strip that matches multiple active flights automatically resolves the **lowest-remaining-time** matching flight.

### 2.2 Scoring Formula & FIFO Combo
```text
Total = b + (20 * n) + (m * t)
```
- `b` = Task complexity bonus (`0`, `20`, or `40`)
- `n` = Number of ATC processing stages (`1`, `2`, or `3`)
- `m` = Current FIFO combo multiplier (`1`, `1`, `2`, `3`, `4` visual cap with flame aura at `4x`):
  - `combo_streak == 0` → `m = 1` (`1x`)
  - `combo_streak == 1` → `m = 1` (`1x`)
  - `combo_streak == 2` → `m = 2` (`2x`)
  - `combo_streak == 3` → `m = 3` (`3x`)
  - `combo_streak >= 4` → `m = 4` (`4x` visual cap; `combo_streak` keeps incrementing for `Max Combo`)
- `t` = Speed bonus (`8`, `5`, or `3`)

**FIFO Advancement & Final Clearance Exception:**
- Score is ALWAYS computed with the current multiplier `m` **before** updating `combo_streak`.
- After scoring:
  - Resolved flight at **Index `0`** (leftmost FIFO head): `combo_streak += 1`.
  - Resolved flight at **Index `> 0`** (out of order): `combo_streak = 0`.

### 2.3 TCAS Emergency Scoring & Penalties (No Lives System)
- **Fixed-Timer Score Chasing:** No lives or instant game-over; every shift runs to `0:00`.
- **TCAS Resolved in Time:** **`+80`** bonus points, preserves current `combo_streak`, increments `tcas_saved`, triggers dramatic plane climb/descend separation + relief chime.
- **TCAS Failed (Countdown reaches `0`):** **`-25`** points (clamped at `0`), `combo_streak` resets to `0` (`1x`), `failed += 1`, screen shake + red flash + alarm klaxon.
- **Expired Flight Strip:** **`-10`** points (clamped at `0`), `combo_streak` resets to `0`, `failed += 1`, and the strip **resets its timer to full** in a **dark-red warning state** (`expired_once = true`).
- **Wrong Clearance at Tower Radio (no matching flight):** `0` point penalty, reject buzz + red console flash, strip is **kept in hand** (not destroyed), `combo_streak` resets to `0`.
- **Runway Occupied / Storm-Blocked at Tower Radio:** `0` point penalty, `combo_streak` is **preserved**, strip is **kept in hand**, and Tower Radio flashes **`"RUNWAY OCCUPIED — CLEAR GROUND!"`** (or **`"RUNWAY STORM-BLOCKED!"`**) with an urgent warning tone so players immediately sprint to `GroundControl`!

### 2.4 Shift Timer, Prep Grace & Instant Retry
- **Shift Duration:** `180s`–`210s` (`3:00`–`3:30`) per tower.
- **Prep Grace Period:** On **Levels 1, 3, and 4** (which introduce new ATC mechanics), the shift clock stays paused until the **first flight clearance is broadcast**.
- **Final 30s Frantic Shift (`<= 30.0s`):** Music shifts to high-tempo frantic layer; HUD timer pulses flashing red.
- **Final 10s (`<= 10.0s`):** Countdown tick SFX every whole second (`10..1`), followed by final tower horn at `0`.
- **1-Key Instant Retry:** Pressing `R` (or clicking Retry) immediately restarts the shift. End-of-shift breakdown displays **Cleared Flights**, **Speed Tips**, **TCAS Saved**, **Missed**, **Max Combo**, **Total Score**, and **1–3 Stars (+ 4th Mastery Star)**.

### 2.5 Assist Mode (Accessibility Toggle)
- Shift timer extended by **`+60s`**.
- Flight strip patience timers multiplied by **`1.5×`**.
- **Console overheating disabled:** `RadarConsole` and `DivertConsole` stay Ready indefinitely (never spark/ignite).
- **Electrical surges disabled** on Level 7 (and fire spread disabled).
- TCAS countdown extended from `14.0s` to `22.0s`.
- Stairwell fall respawn reduced from `5.0s` to `2.0s`.

---

## 3. Controls, Movement & Physics (1–5 Players)

### 3.1 Simple 3-Button Controls
| Input | Keyboard P1 | Keyboard P2 (Local) | Gamepad | Behavior |
|---|---|---|---|---|
| **Move** | `W A S D` | `Arrow Keys` | Left Stick / D-Pad | Continuous 2D movement (`4.2 tiles/s`). Sets cardinal facing `N/S/E/W`. |
| **Pick Up / Drop / Broadcast** | `E` or `Space` | `Enter` | `A` / Cross | Pick up / place Flight Progress Strips or Halon Extinguisher; drop processed strip onto `TowerRadio` to broadcast clearance. |
| **Action / Work / Throw** | `Q` or `F` | `Right Shift` | `X` / Square | Hold at `ClearanceDesk`, `GroundControl`, or `TcasConsole`; tap in open space to **throw** any Flight Progress Strip; hold with `Extinguisher` to spray halon foam. |
| **Dash** | `Left Shift` | `Right Ctrl` | `B` / Circle | `0.42s` cooldown (~143 BPM), **NO input buffering**, `0.14s` burst at `2.6×` speed (`10.9 tiles/s`), knocks back teammates on contact. |
| **Emote** | `C` | `/` | `Y` / Triangle | Cycles overhead callout (`MOVE!`, `GROUND!`, `TCAS!`, `FIRE!`) for `2.0s`. |
| **Solo Switch** | `Tab` | — | `LB` / `RB` | **1P Solo only:** swaps control between Controller 1A (Blue) and Controller 1B (Red). |

### 3.2 Movement, Solid Collision & Targeting
- **Solid Player-to-Player Collision:** Circular collision (`radius = 0.34 tiles`) resolves overlap between controllers—creating authentic body-blocking in 1-tile tower aisles.
- **Dash Knockback:** Dashing into a teammate applies a `4.5 tiles/s` knockback impulse for `0.15s` + `DashBump` SFX/sparks.
- **Cardinal Tile Targeting:** Projects `0.75 tiles` ahead along facing (`N/S/E/W`) and snaps to integer grid cell `(tx, ty)`, highlighting the targeted console/desk with a bright white 3D outline.
- **Slick Floor (Levels 6 & 7):** On `SlickFloor` tiles, acceleration drops to `35%` and deceleration friction drops to `20%`.
- **Pneumatic Strip Track (`Conveyor`, Levels 4 & 7):** Pushes standing controllers and loose floor strips along track direction at `1.1 tiles/s`.

### 3.3 Flight Strip Throwing & Dash-Drop Tech
- **Standard Strip Throw (`ACTION` tap):**
  - **ALL Flight Progress Strips** (`StripRaw`, `StripCleared`, `StripRadar`, `StripDiverted`, `StripMayday`, `StripBurnt`) can be thrown across the tower!
  - Trajectory: Horizontal speed `8.5 tiles/s`, parabolic arc (`vz = 3.2`, gravity `14.0`), travels ~`3.2 tiles` (clears 1–2 tile stairwell voids and desks!).
  - **Auto-Catch:** An empty-handed teammate within `0.65 tiles` of a flying strip automatically snatches it out of the air!
  - **Direct Console Toss-In:**
    - Throwing `StripRaw` or `StripCleared` onto an empty `RadarConsole` or `DivertConsole` loads it straight in and starts processing!
    - Throwing a finished strip (`StripCleared`, `StripRadar`, `StripDiverted`, `StripMayday`) directly onto `TowerRadio` broadcasts the clearance immediately!
    - Throwing `StripRaw` or `StripRadar` onto an empty `ClearanceDesk` sets it on the desk ready to stamp.
    - Throwing any strip onto `Shredder` shreds it immediately.
  - **Portal Warping:** Thrown strips entering a `Portal` emerge from the paired pneumatic lift preserving velocity.
- **Halon Extinguisher & Dash-Drop Tech:**
  - `Extinguisher` cannot be thrown with `ACTION`, but pressing `PICKUP` within `0.12s` of initiating `DASH` launches it forward (`6.5 tiles/s`, ~`2.2 tiles` slide/hop; does not auto-catch).

---

## 4. Real ATC Items & Tower Consoles

### 4.1 Carried Items (Flight Progress Strips + Halon Extinguisher)
| Item | Color / Visual | How Obtained | Used At |
|---|---|---|---|
| **`StripRaw`** | Crisp white flight strip | `StripPrinter` (infinite) | `ClearanceDesk` → `StripCleared`, `RadarConsole` → `StripRadar`, or `DivertConsole` → `StripDiverted` |
| **`StripCleared`** | Blue stamped clearance strip | `ClearanceDesk` (`2.2s` hold on `StripRaw`) | `TowerRadio` (for **`TAKEOFF`**), or feed into `RadarConsole` / `DivertConsole` |
| **`StripRadar`** | Cyan radar-locked strip | `RadarConsole` (`7.0s` passive) | `TowerRadio` (for **`LANDING`**), or `ClearanceDesk` (`2.2s` hold) → **`StripMayday`** |
| **`StripDiverted`** | Amber reroute strip | `DivertConsole` (`6.5s` passive) | `TowerRadio` (for **`DIVERT`**) |
| **`StripMayday`** | Flashing red emergency strip | `ClearanceDesk` (`2.2s` hold on `StripRadar`) | `TowerRadio` (for **`MAYDAY`**) |
| **`StripBurnt`** | Charred/corrupted strip | Overheated `RadarConsole` / `DivertConsole` | Dump in `Shredder` |
| **`Extinguisher`** | Red halon bottle | Starts on tower floor/desk | Hold `ACTION` to spray halon foam cone (`2.2-tile` reach, `50°` cone, `2.5s` to douse full fire) |

### 4.2 Tower Consoles & Workstations
| Console (`TileKind`) | Role | Input → Output | Timing & Rules |
|---|---|---|---|
| **`StripPrinter`** | Infinite source | Empty hands → `StripRaw` | Instant pickup on `PICKUP`. |
| **`ClearanceDesk`** | Active-Hold | `StripRaw` → `StripCleared` (`2.2s`)<br>`StripRadar` → `StripMayday` (`2.2s`) | Hold `ACTION`. `0.15s` startup lag; progress persists if interrupted; **2 players = `1.6×` speed**; **1P Solo switch-away = `0.7×` auto-work**. |
| **`RadarConsole`** | Passive Timed (`7.0s`) | `StripRaw` or `StripCleared` → `StripRadar` | Accepts drop or throw. **Overheats & sparks fire if ignored!** (See 4.3.) |
| **`DivertConsole`** | Passive Timed (`6.5s`) | `StripRaw` or `StripCleared` → `StripDiverted` | Accepts drop or throw. **Overheats & sparks fire if ignored!** (See 4.3.) |
| **`TowerRadio`** | Clearance Broadcast | Matching strip → Live plane clearance + Score | Accepts drop or throw! **`TAKEOFF`, `LANDING`, `MAYDAY` require ≥1 free (unoccupied & non-storm-blocked) runway.** `DIVERT` works even when all runways are blocked! |
| **`GroundControl`** | Active-Hold (`2.2s`) | Occupied runway → Free runway | **Closed-loop bottleneck!** Hold `ACTION` (`0.15s` startup, `1.6×` co-op, `0.7×` solo auto-work) to taxi a landed plane off the runway to its gate. Silent until runways clog up! |
| **`TcasConsole`** | Live Sky Emergency | Active TCAS conflict → Planes separate (`2.4s`) | Hold `ACTION` when `tcas.active == true` (`1.6×` co-op, `0.7×` solo auto-work). Resolves mid-air collision for `+80` bonus! |
| **`Shredder`** | Trash bin | Any strip → Destroyed | Destroys `StripBurnt` or unwanted strips. |
| **`Desk`** | Pass-through counter | Holds 1 item | Place strips/extinguisher or pass across tower divides. |
| **`Conveyor`** | Pneumatic track | Moves standing players & floor strips | `1.1 tiles/s` in track direction. |
| **`Portal`** | Pneumatic lift | 2-way warp | Teleports controllers and thrown strips to paired portal. |

### 4.3 Overheating Console Warning Escalation (`RadarConsole` & `DivertConsole`)
Once processing completes (`overcook = 0.0s`):
1. **`0.0s – 4.0s` (Ready):** Green `✓` indicator + crisp ATC chime. Safe to pick up.
2. **`4.0s – 8.0s` (`+4.0s`, Slow Alarm):** Flashing red `!` + slow warning beep (`1.0 Hz`).
3. **`8.0s – 10.5s` (`+2.5s`, Fast/Frantic Alarm):** Flashing red `!` + urgent alarm beep (`4.0 Hz`) + smoke wisps.
4. **`>= 10.5s` (OVERHEAT / ELECTRICAL FIRE):** Strip corrupts into `StripBurnt`, console ignites (`fire = 1.0`) blocking use until doused with `Extinguisher`. Active electrical fire spreads to an adjacent non-floor console/desk every `6.0s`.

---

## 5. The 4 Real ATC Flight Tasks + Live Airspace Hazards

### 5.1 Flight Tasks on the 5-Ticket Strip Rail
| ID | Task | `b` | `n` | Strip Pipeline | Base Score (`b+20n`) | Patience | Runway Rule & Live 3D Plane Action |
|---:|---|---:|---:|---|---:|---:|---|
| `0` | **`TAKEOFF`** | `0` | `1` | `StripPrinter` → `ClearanceDesk` (`StripCleared`) → `TowerRadio` | `20` | `55s` | **Needs free runway.** Lined-up jet accelerates & climbs out! |
| `1` | **`LANDING`** | `20` | `2` | `StripPrinter` → `RadarConsole` (`StripRadar`) → `TowerRadio` | `60` | `65s` | **Needs free runway.** Approaching jet touches down & **occupies runway** until `GroundControl` clears it! |
| `2` | **`DIVERT`** | `20` | `2` | `StripPrinter` → `DivertConsole` (`StripDiverted`) → `TowerRadio` | `60` | `65s` | **No free runway needed!** Jet banks sharply away from storm & climbs out! |
| `3` | **`MAYDAY`** | `40` | `3` | `StripPrinter` → `RadarConsole` (`StripRadar`) → `ClearanceDesk` (`StripMayday`) → `TowerRadio` | `100` | `75s` | **Needs free runway.** Smoking jet makes priority landing & **occupies runway** until `GroundControl` clears it! |

### 5.2 Live Airspace Emergencies
- **TCAS Mid-Air Collision (Levels 2–7):**
  - Triggers periodically (`every 38s–50s`, escalating in frequency on higher towers).
  - Two live 3D aircraft (`tcas_a`, `tcas_b`) spawn on a collision course in the sky above the airfield, joined by a **flashing red collision vector line** and a **`14.0s`** countdown (`22.0s` in Assist Mode).
  - Resolving at `TcasConsole` (`2.4s` active-hold) pitches the two jets apart (`+80` points, combo kept). Failing = `-25` points, combo reset, screen shake!
- **Live Storm Cells (Levels 3–7):**
  - Periodically (`every 32s–44s`), a dark animated thundercloud rolls over one runway for `16.0s`, flashing lightning and raining.
  - While active, that runway has `storm_blocked = true` (cannot accept `TAKEOFF`/`LANDING`/`MAYDAY`) and the airspace immediately favors spawning `DIVERT` flights!

---

## 6. Seven Escalating Control Towers

All 7 towers use a `14×8` to `16×9` cutaway floor grid with live 3D runways visible directly outside the north glass (`Runway 09` at `Z = -3.2`, `Runway 27` at `Z = -6.2`).

| # | Tower Name | Grid | Time | Prep Grace | Runways | Tasks & Hazards | Signature Layout & Co-op Twist |
|---:|---|---:|---:|:---:|:---:|---|---|
| 1 | **Regional Tower** *(Open Cab)* | `14×8` | `180s` | **Yes** | 1 (`09`) | `TAKEOFF`, `LANDING` | Wide open tower floor. Left-to-right flow (`StripPrinter` → `ClearanceDesk` / `RadarConsole` → `TowerRadio` + `GroundControl`). Teaches strips, runway occupancy bottleneck, and FIFO combo. |
| 2 | **Narrow Cab** *(Choke Points + TCAS)* | `14×8` | `180s` | No | 1 (`09`) | `TAKEOFF`, `LANDING` + **TCAS** | Central console island creates **1-tile corridors** (solid body-blocking + Dash-bumping!) and introduces the **TCAS Override Console** with live converging planes in the sky! |
| 3 | **Storm Front** *(Split Tower + Storms)* | `15×8` | `195s` | **Yes** | 1 (`09`) | `TAKEOFF`, `LANDING`, `DIVERT` + **TCAS** + **Storms** | 2-tile stairwell chasm splits Left (`StripPrinter`, `ClearanceDesk`, `DivertConsole`) from Right (`RadarConsole`, `TowerRadio`, `GroundControl`, `TcasConsole`) with a 2-tile desk bridge. Forces **throwing Flight Strips** across! Introduces Storm Cells & `DIVERT`! |
| 4 | **Twin Runways** *(Pneumatic Tracks + MAYDAY)* | `15×9` | `195s` | **Yes** | 2 (`09 & 27`) | All 4 (`+MAYDAY`) + **TCAS** + **Storms** | Introduces **Runway 27** (dual runways!), 2-stage **`MAYDAY`** priority strips (`Radar → Clearance`), and a perimeter **Pneumatic Strip Track (`Conveyor`)**! |
| 5 | **Split-Level Tower** *(Moving Catwalks)* | `16×9` | `210s` | No | 2 (`09 & 27`) | All 4 + **TCAS** + **Storms** | 3 tower decks linked by **2 sliding catwalks** (`16s` cycle, `3.0s` amber klaxon telegraph). Falling into stairwell `Void` = `5.0s` respawn. |
| 6 | **Monsoon Hub** *(Slick Floor + Gusts + Lifts)* | `16×9` | `210s` | No | 2 (`09 & 27`) | All 4 + **TCAS** + **Storms** | Wet **`SlickFloor`** along the tower glass, periodic **Crosswind Gusts** (`every 22s`, `2.5s` siren, `4.0s` push at `2.8 tiles/s`), and a **2-way Pneumatic Lift (`Portal`)** pair warping controllers & thrown strips! |
| 7 | **International Meltdown** *(The Finale)* | `16×9` | `210s` | No | 2 *(09 starts occupied!)* | All 4 + **Frequent TCAS** + **Storms** + **Console Surges** | Starts with **Runway 09 already occupied**! Combines sliding catwalk + pneumatic track + slick patch + **Electrical Spark Surges** (`every 25s`, `3.0s` telegraph → console fire). Deterministic opening (`TAKEOFF`, `LANDING`, `DIVERT`, `MAYDAY`). |

### 6.1 Star Thresholds (`[1★, 2★, 3★, 4★ Mastery]`) by Player Count

| Level | 1P Solo | 2P | 3P | 4P | 5P |
|---|---|---|---|---|---|
| **L1: Regional Tower** | `160 / 280 / 420 / 560` | `220 / 380 / 560 / 740` | `260 / 440 / 640 / 840` | `300 / 500 / 720 / 940` | `340 / 560 / 800 / 1040` |
| **L2: Narrow Cab** | `200 / 340 / 500 / 660` | `280 / 460 / 680 / 880` | `340 / 540 / 780 / 1000` | `380 / 620 / 880 / 1140` | `420 / 680 / 960 / 1240` |
| **L3: Storm Front** | `240 / 400 / 580 / 760` | `320 / 540 / 780 / 1020` | `380 / 640 / 920 / 1180` | `440 / 720 / 1040 / 1340` | `480 / 800 / 1140 / 1460` |
| **L4: Twin Runways** | `260 / 440 / 640 / 840` | `360 / 600 / 860 / 1120` | `420 / 700 / 1000 / 1300` | `480 / 800 / 1140 / 1480` | `540 / 880 / 1260 / 1620` |
| **L5: Split-Level Tower** | `280 / 480 / 700 / 920` | `400 / 660 / 960 / 1240` | `480 / 780 / 1120 / 1460` | `540 / 880 / 1260 / 1640` | `600 / 980 / 1400 / 1820` |
| **L6: Monsoon Hub** | `300 / 500 / 740 / 980` | `420 / 700 / 1020 / 1320` | `500 / 820 / 1180 / 1540` | `580 / 940 / 1360 / 1760` | `640 / 1040 / 1500 / 1940` |
| **L7: International Meltdown** | `340 / 580 / 840 / 1120` | `480 / 800 / 1160 / 1520` | `580 / 960 / 1380 / 1800` | `660 / 1100 / 1580 / 2060` | `740 / 1220 / 1760 / 2280` |

---

## 7. Camera, Readability & 5-Player Accessibility

### 7.1 Fixed Cutaway Tower Camera
- **Projection:** Perspective camera, **`FOV = 24°`** (crisp diorama framing with generous vertical headroom for the live 3D runways & sky).
- **Framing:** Positioned South-and-above the tower cab at ~`38°` downward pitch, looking at `(width/2, 0.2, height/2 - 2.0)` so the **Control Tower floor fills the bottom ~60%** of the 16:9 viewport while **Runway 09, Runway 27, storm clouds, and live 3D planes (including airborne TCAS conflicts) fill the top ~40%** directly outside the glass!
- **Micro-Shake:** Brief `0.18s` camera shake on console ignition, TCAS failure, or wrong radio broadcast.

### 7.2 5-Player Color & Geometric Floor Rings (Colorblind-Safe)
| Player | Color | Hex | Floor Ring Shape |
|---|---|---|---|
| **P1** *(or 1P-A)* | Blue | `#3b82f6` | **Circle** |
| **P2** *(or 1P-B)* | Red | `#ef4444` | **Triangle** |
| **P3** | Green | `#22c55e` | **Square** |
| **P4** | Yellow | `#eab308` | **Hexagon** |
| **P5** | Purple | `#a855f7` | **Star** |

### 7.3 HUD & Diegetic World-Space UI
- **Top-Left:** Horizontal 5-ticket **Flight Strip Rail** showing Callsign, Task Badge (`TAKEOFF`, `LANDING`, `DIVERT`, `MAYDAY`), required strip color/icon, color-coded patience bar, and dark-red expired border.
- **Top-Center (Contextual Alerts):**
  - Live **Runway Status Pills** (`RWY 09: CLEAR / OCCUPIED / STORM`, `RWY 27: ...`).
  - Flashing **`TCAS COLLISION ALERT — SPRINT TO TCAS!`** banner + countdown when a mid-air conflict is active.
  - Flashing **`RUNWAY OCCUPIED — CLEAR GROUND!`** banner when `TowerRadio` is blocked by landed traffic.
- **Top-Right:** Shift Timer (`MM:SS`, `PREP` badge during grace, flashing red `<= 30s`), Total Score, FIFO Combo Multiplier badge (`1x`–`4x` with flame glow at `4x`), and `ASSIST` pill if enabled.
- **Bottom Bar:** Compact player badges, active solo switch indicator, room/connection status, 3-button controls legend, mute & instant retry (`R`) buttons.
- **World-Space Diegetic Overlay:** Console progress bars, green `✓` ready badges, escalating red `!` overheat alarms, overhead emote bubbles (`MOVE!`, `GROUND!`, `TCAS!`, `FIRE!`), respawn rings, bright white targeted-tile outline, and **3D-projected aircraft callsigns & red TCAS collision vector line** in the sky!

### 7.4 Synthesized Web Audio Cues
- **Tower Interactions:** Crisp paper snap (`Pickup`), soft thud (`Drop`), strip whoosh (`Throw`), snappy catch (`Catch`), punchy air-burst (`Dash`), comic boing (`DashBump`), rhythmic keyboard/stamp clicks (`WorkTick`).
- **Consoles & Hazards:** ATC radar ping (`ItemReady`), escalating console alarm (`WarnBeep`), electrical arc + fire roar (`Ignite`), halon hiss (`Extinguish`), klaxon (`PlatformWarn`), wind howl (`WindWarn`), pneumatic tube thump (`PortalWarp`), thunder rumble (`StormStart`).
- **Live ATC & Airspace:** Radio squelch + jet spool-up triad (`ClearanceOk`, pitch rises with `combo_mult`), harsh radio static buzz (`ClearanceBad`), urgent double-chime (`RunwayBlocked`), taxi-clear chime (`GroundCleared`), iconic two-tone cockpit **"TRAFFIC! TRAFFIC!"** TCAS alarm (`TcasWarn`), triumphant separation chime (`TcasResolved`), collision alarm (`TcasFail`), descending horn (`TicketExpire`), countdown ticks (`10..1`), final shift horn (`RoundEnd`).
- **Dynamic Music:** Upbeat procedural brass/synth aviation groove (~128 BPM) that shifts seamlessly into a frantic ~152 BPM variant during the final 30 seconds.
