# Gameplay plan · Airspace, ground, pressure and jobs

Written 2026-12-29 after the first solo playtest and revised 2026-12-30 after playing with friends. It records **what** we are building, the exact starting numbers, and **why**, so that later tuning can tell a deliberate choice from an accident. Numbers are first guesses unless marked otherwise.

## What the playtest said

| Observation | Underlying cause |
| --- | --- |
| Drawing a flight route had no purpose. | Airborne flights never affected each other, so the automatic route was always fine. |
| Difficulty did not progress. | The arrival gap shrank once, at shift 2, and a default game had two shifts. |
| Parked planes created no pressure. | Fuel in the air was the only clock. A parked plane could wait forever. |
| Cleared planes left the player's attention at once. | Landing flights were fast and needed nothing further. |
| Gates stayed closed after a plane had left them. | A stand was released only when the flight left the map. |
| Votes were hard to read. | Prose descriptions, no countdown and no report of what a choice did. |
| Heavy and light aircraft, and gate sizes, looked alike. | The size difference was subtle and never labeled on the map. |
| Every action made the same beep, including refusals. | One placeholder tone for any button. Keyboard refusals were silent. |

Playing with friends added three wishes:

| Observation | Answer |
| --- | --- |
| The game was too easy and shifts took too long. | Shorter shifts, trouble from the first vote on, and faster traffic. At 75 seconds the one-shift events never got to shine, so shifts are now 105 seconds with a building and a perk in every break. |
| Everyone did everything. | One job each, different every shift (section 7). |
| Planes should be routed by hand and crash if the crew gets it wrong. | No automatic routes and almost no refused orders (sections 1 and 2). |

The common thread of the first round: **the game pushed back in only one place, fuel in the air, and that push barely grew.** Most of this plan adds a second and third source of pressure, then makes each of them readable.

## 1 · Airspace

### The grid

- Hexagonal tiles, 5.4 map units between neighboring centers (about two plane lengths), covering the whole map and the space just outside it. [airspace.js](../src/game/airspace.js) owns it.
- The grid is invisible until a drag starts. Then tiles near the pointer appear faintly.
- **Why coarse:** freehand curves gave precise control over something that needs no precision. A coarse choice ("north of the terminal, or south?") is quick to make, quick to read and easy to talk about.
- **Why hexagons:** all six neighbors are equally far away and every turn is a multiple of 60°, so any legal path looks flyable. Squares give 90° corners and diagonal shortcuts.
- The aircraft still flies a smooth curve through the tile centers. Only the control is chunky.

### The final tile

- Each runway owns one end tile: the tile nearest a point 7 units out on its landing slope. A runway can have any position or angle.
- A route must enter the end tile heading within 90° of the runway direction, so no plane swerves back onto the runway.
- Every compatible runway's end tile lights up during a drag. Finishing on one selects that runway.

### Drawing

- Dragging a flight, its tag or its edge arrow extends a line tile by tile. A turn sharper than 60° is not allowed. Dragging back over the line erases it.
- **The player draws the whole route.** A line that ends on a runway's end tile lands there. Any other line ends in a loop on its last tile. **Why:** an earlier version completed the route by itself, so drawing was optional and the game played itself.
- A flight can get a new line at any time until one second before touchdown.
- An order is refused only if the plane cannot do it: a runway too short, a building in the way, a landing from the wrong side. **Other traffic is never a reason to refuse. Why:** the earlier version reserved tiles and refused conflicts, which took both the risk and the credit away from the crew.

### Crashes

- Planes that touch in the air or on a runway are both gone, and it costs **one life, not two**. **Why one:** a single mistake should hurt, not end the run.
- Four seconds before two planes touch, both lines turn red and a ring marks the spot. The warning assumes that nobody does anything. **Why:** losing a life must always be explainable and usually avoidable.
- New arrivals circle at the edge of the map and cannot be hit until somebody moves them. **Why:** nobody should pay for a plane that they never touched.
- Loops on neighboring tiles never touch. Two loops on the same tile usually do.
- Planes at different heights pass each other. This matters only near a runway.
- A crash on a runway leaves a wreck that closes it for ten seconds.

### Holding

- A hold is a loop around one tile. Every arrival has one on the edge of the map, so ignoring a plane is safe but costs fuel.
- A visible loop can be dragged like the plane itself. Key 2 makes a flying plane circle where it is.
- **The choice this creates:** a close hold lands sooner and stands in the way of other lines. A distant hold is safe and slow.

### Arrivals

- Flights start beyond the edge of the screen and fly to their default hold.
- An arrow on the screen border shows where each unseen flight is, with its color, size letter and seconds until it appears. It grows as the flight gets closer. It works as a handle: click to select, drag to draw. The same arrows point to flights outside a zoomed view.
- A flight carries extra fuel for the distance outside the map. **Why:** the off-screen leg is a warning, not a penalty.

### Speed

- Approach speeds are 3.0–3.8 units per second, down from 5–7, and taxi speed is 3.8, down from 4.6. A landing takes 5–20 seconds in the air, about 14 in the middle, and up to 25 from the far side of the map.

### Storms

- A storm covers one tile and its six neighbors and drifts one tile every 9 seconds in a fixed direction. Its next position is outlined.
- Flights inside it burn fuel three times as fast. Lines through it are allowed. **Why a price and no wall:** a shortcut through a storm can be the right call.

## 2 · The ground

### Taxiing

- A landing plane rolls off the runway and stops at the first clear spot. From there somebody draws its route over the taxiways to a gate. A route drawn during the approach is followed without stopping.
- After the gate jobs, somebody draws the way to a runway. The plane stops at its edge and waits for takeoff clearance.
- A route may end anywhere on the taxiways. Key 2 stops and starts a plane. **Why one key:** holding short of a runway used to be its own order with its own rules. Now it is a plane that somebody stopped.
- Nothing keeps planes apart. **Planes that bump into each other on the taxiways cost no life.** Both are stuck for ten seconds and block the way. **Why milder than in the air:** taxiways are narrow and a bump happens often. The blocked taxiway is the punishment.
- A plane on a runway while another one lands or takes off is a crash.
- **A gate opens as soon as its aircraft has rolled clear of it.**
- **De-icing is announced before launch.** Flights that need it show a snowflake on their tag and must be drawn over the pad.

### Departure clocks

- Every flight gets 90 seconds to depart when it reaches its gate. Heavies get 12 more. Strains and cards change this, and it never drops below 45. It was 70 before gate jobs got longer.
- Every eighth launch on time earns a diversion.
- **30 seconds late costs a life**, once per flight, after a warning on the tag and a sound at 10 seconds left and again when late. The clock stops when the plane lines up.

### Gates

The struggle on the ground is meant to be about gates: which plane goes where, and how it gets out again. Measured with a scripted solo player over shifts 1–8, gates used to be in use about 20% of the time and were never all full. Now they are in use about 45% of the time, and sometimes all are full.

- **A gate job takes 7 seconds**, up from 3. Pallets take 9, or 5 with the freight annex.
- **Terminals differ.** Every gate shows the icon of its terminal. The numbers are in [terminals.js](../src/airport/terminals.js).

| Terminal | Icon | Gates there |
| --- | --- | --- |
| T1 | none | Nothing special |
| North satellite | ⚡ | Gate jobs take 40% less time |
| South terminal | ⛽ | Fuel takes 1 second. Bags take 60% longer, or 3 seconds with the airside connector |
| Outer terminal | 🕒 | Departure clocks are 25 seconds longer |
| West gates | 🚌 | Bags take 60% longer. Planes leave without backing out |

- **Planes back out, from shift 2.** They leave the gate at half speed and then stand on the taxiway for 2, 3 or 4.5 seconds by size. Crash warnings know about it. A new route does not shorten it.
- **Long stays, from shift 3.** One arrival in five is marked ⏳ and stays 35 seconds after its last gate job. Its departure clock is longer by the same time. **Why it shows from the start:** choosing a gate you can spare is the decision.
- One more crew of each kind for every four gates beyond the first. **Why:** gates should run out before trucks do.
- **Why one at a time:** a solo player meets each rule in a shift of its own. The vote screen announces it.

### Trucks

- Gate jobs are done by trucks that drive from a depot. A service road runs behind the gates of each terminal, and tunnels join the terminals.
- With fewer than five players trucks drive themselves, stay off the taxiways and never meet a plane.
- With five, one player draws their routes. Tunnels are then slow and taxiways quick, but a truck on a taxiway can be hit. Trucks carry a few loads (bags 4, pallets 2, fuel 3) and refill at the depot. There is one spare truck for bags, fuel and tug. **Why the spare:** with a single truck of each kind, driving was only waiting.
- The rescue truck clears a crash or bump in 4 seconds. Without it nearby, that takes 30 seconds once trucks are driven by hand.

## 3 · An endless game

- Shifts last 105 seconds. They were 120, then 75. **Why:** 120 felt slow with one card per break, and at 75 the events were over before they mattered. Every break now brings a building and a perk, so a longer shift still ends in a big change.
- The default game has no last shift. Losing all three lives ends it. Two- and four-shift games remain in the workshop for a short session.
- **Soft goal:** surviving every fifth shift returns a lost life, or gives two diversions with all of them intact. The best shift is remembered in the browser. **Why survival, not a quota:** a quota would punish small airports, and lives already measure how well a crew copes.
- Only traffic gets worse by itself:

| Lever | Change |
| --- | --- |
| Gap between arrivals | × 0.91 each shift, with no lower limit (half by shift 8). The gap never drops below 5 s, falling to 1.5 s late in a run |
| First gap by crew size | 21, 16, 13.5, 11.5 and 10.5 seconds for one to five players |
| Flights at once | One more every third shift, at most sixteen |

- Everything else that gets worse is a **strain** the crew has seen on the vote screen (section 4). **Why:** hidden scaling of fuel, clocks and emergencies felt unfair, because nobody could point at the reason.
- **Traffic gets worse whatever the crew collects.** **Why:** cards are permanent and pure gains. Without this, a good collection would end the difficulty instead of delaying it.
- **There are no points.** The game shows the shift, the planes launched and the lives. **Why:** nobody cared about the score, and cards that paid points did not change how a run felt.
- **Diversions** took over as the thing to earn and spend. A run starts with two, each shift adds one, and six is the most a crew can hold. Eight launches on time, a landed Mayday, freight and some buildings and cards earn more. **Why:** sending a plane away is the escape from a bad moment, so it must be scarce.
- Emergencies (Mayday) arrive with 32 seconds of fuel and earn a diversion.
- **How hard is it?** With random votes, most scripted runs with one to four players end between shifts 8 and 18. With five, they end anywhere from shift 2 to 15. The script never uses the rescue truck and drives trucks into planes, so a crew of five should do better. **This is an estimate. Only a playtest can tell.**

## 4 · Cards and votes

### What the end of a shift brings

1. **A strain**, from shift 1. One plain handicap goes up a level: more traffic, thinner tanks, shorter clocks, slower crews. Strains stay for the run and stop at level 3. There are 13.
2. **An event**, from shift 2. One strange rule for the next shift only, such as cattle on the runway, reversed wakes or a UFO. There are 35, in three grades. The strangest wait until shift 8.
3. **Two votes**, with both already on the table: one of two buildings, then one of three perks.

**Why the trouble is drawn and not chosen:** picking your own handicap feels bad. **Why it comes first:** the vote becomes an answer to a known problem. **Why two kinds:** the plain ones can pile up safely, and the strange ones never meet each other, so each may be as odd as it likes.

The first vote comes before the first shift. **Why:** a run should differ from the last one from its first minute.

### Good cards

| Kind | Count | What it is |
| --- | --- | --- |
| Building | 27 | A real change to the airport |
| Perk | 67 | A permanent bonus, usually with levels |
| Bargain | 9 | A strong perk with a price. Always optional |

- **Buildings have a vote of their own.** Two are offered every break until nearly everything is built. **Why:** next to a perk, random votes picked a building about once in three shifts, and the airport hardly grew. The mess it makes is the point of the game.
- The other vote holds a perk that helps against the trouble just drawn and two more. The last one is a bargain 14% of the time.
- Rarity is rolled first, then a card of that rarity: common 42, uncommon 34, rare 18, legendary 6. **Why:** adding more strange cards never makes them common.
- Perks the crew already owns are twice as likely, so builds can grow. A perk may return after three shifts and a building after two.
- A card says what it does and nothing else. There is no flavor text.

### How cards combine

These rules hold for every card. [effects.js](../src/game/effects.js) carries them out.

1. **Bonuses to the same number add up.** +15% and +30% gate job speed make +45%. The vote screen shows the total before and after.
2. **Bonuses are rates.** 50% faster divides a time by 1.5. Times shrink with every card and never reach zero. **Why:** with subtraction, a few cards would make jobs free.
3. **Strains, the event and buildings multiply on top.** 10% worse is 10% worse, whatever the crew owns.
4. **Repeats grow at the card's own rate:**

| Growth | Each repeat adds | Example | Used for |
| --- | --- | --- | --- |
| Steady | The same | 15, 30, 45, 60 | Plain bonuses |
| Fading | 60% of the one before | 25, 40, 49, 54 | Safety: circling fuel, clocks, flying speed |
| Growing | More each time | 25, 75, 150 | Bonuses with a condition, so that committing to one pays |
| Listed | Its own values | every 6th, 5th, 4th, 3rd | Counters |

5. **Triggers never set each other off.** They run in the order the cards were taken. What they give has a ceiling: a full tank, the clock a plane started with, three stored instant jobs, six diversions, the maximum lives.
6. **One lost life uses up one saving card at most**, the weakest first: voucher, black box, phoenix.

- **Why safety fades:** fuel perks that grew steadily could keep planes in the air forever.
- Cards that could never work are not dealt, such as perks for L planes at an airport that gets none, or diversion perks after giving up diversions.
- Events that split the crew are only drawn for two or more, and stop if only one player is left.
- Cards are data in [cards](../src/game/cards). [trouble.js](../src/game/trouble.js) draws the trouble and [draft.js](../src/game/draft.js) deals the vote. A new card normally needs no other file.

### The vote screen

- The strain is stamped on, then the event turns over. The cards appear after four seconds, and 24 seconds remain for both votes. Picking a building turns to the perks, and the two tabs lead back. **Why the pause:** otherwise everybody reads the offers first and misses the reason for them.
- Buildings show up to five short facts, most of them computed from the airport before and after. Green is a gain and red is a cost.

## 5 · Telling sizes apart

- One letter everywhere: **S**, **M**, **L**, on tags, gates, runway buttons and edge arrows, always in the same shape and color per size.
- Aircraft models differ more: light ×0.82, medium ×1, heavy ×1.42.
- Selecting an airborne flight lights the gates that fit and dims the free gates that do not. **Why dim, not hide:** hidden gates cannot teach the rule.

## 6 · Sound

- Separate short sounds per operation, played for what happened in the room, so a teammate's action is audible too. Only your own refused command plays the refusal sound.
- Bell and chime timbres are reserved for the one event that deserves them, the fifth-shift milestone. Everything else should sound like an airport or a tactile control.
- Files live in `src/ui/sounds`. [sound.js](../src/ui/sound.js) decides when each one plays.

| File | Moment |
| --- | --- |
| `cleared` | A flight starts its approach |
| `touchdown` | Wheels touch the runway |
| `launch` | Takeoff |
| `bags`, `pallets`, `fuel`, `tug` | A ground job starts |
| `ready` | The last ground job is done |
| `deice` | Spraying starts |
| `hold` | A flight joins or is sent to a hold |
| `holdshort`, `release` | A plane stops on the taxiway, and goes on |
| `goaround`, `divert` | Break off a landing, send a flight away |
| `arrival` | A new flight is on its way |
| `denied` | Your command was refused, or planes bumped into each other |
| `lowfuel`, `late` | Warnings |
| `lifelost`, `gameover` | A life is gone, the game is over |
| `snap` | The drawn line enters a tile |
| `select` | A button or flight is selected |
| `voteopen`, `votecast`, `votewin` | The board meets, a vote, the result |
| `storm`, `rush` | A storm or rush begins. A crash uses the storm sound for now |
| `milestone` | The fifth-shift goal. The one bell |

## 7 · One job each

| Players | Jobs | What the airport does by itself |
| --- | --- | --- |
| 1 | Tower: everything | Gate jobs and trucks. Lighter traffic |
| 2 | Air, Ground | Gate jobs and trucks |
| 3 | Air, Ground, Ramp | Trucks |
| 4 | Arrivals, Departures, Ground, Ramp | Trucks |
| 5 | Arrivals, Departures, Ground, Ramp, Vehicles | Nothing |

- **Air** draws every plane down and clears it for takeoff. **Ground** draws every route on the taxiways. **Ramp** picks the gate, orders each gate job and pushes the plane back. **Departures** also steers each plane out of the side of the map it wants, through the arriving traffic. **Vehicles** drives the trucks.
- **Why these borders:** each job ends where the next one begins, at a place both players can see. Air needs a free runway from Ground, Ground needs a gate from Ramp, and Ramp needs a truck from Vehicles. So the crew has to talk.
- **Why more players unlock more work:** splitting the same work five ways leaves people idle. With four, departures no longer climb away by themselves. With five, trucks no longer drive themselves.
- **Jobs are random and change every shift.** Nobody gets the same job twice in a row, and everybody gets round to all of them. **Why:** no job is equally fun for everyone, but one shift of any of them is fine. A card before each shift says what yours is.
- A job is closed to the others while somebody has it. If that player leaves, it is open to all until the next shift. Somebody who joins late takes over an empty seat, or gets a job at the next shift.
- From three players on, one plane is already at a gate when the first shift starts. **Why:** otherwise half the crew waits for the first landing.
- Every run begins in the lobby. Players type their names, and the run starts once everybody is ready.
- **Known weak spots.** Ramp has little to plan, and a slow Ramp player holds up three others. Letting it order all jobs at once would speed it up but leave it with less to do. This waits for a playtest.

Two events still mix this up: one passes the jobs on during the shift, and one hides fuel from half the crew and departure clocks from the other half.

## Left out for now

- Dropped baggage and sweepers. **Why:** crashes already block taxiways.
- Personal cards with a button, and marking a plane for a teammate.
- Adjustable loop size and direction.

## Questions for the next playtest

1. Which job is the least fun, and why? Did anybody run out of things to do?
2. Did crashes feel like the crew's own fault? Are four seconds of warning enough?
3. When does the game first feel tense, and when does it become hopeless? Aim for shift 3–4 and shift 10–12.
4. Is drawing taxi routes fun, or a chore?
5. With five, can one person keep up with the trucks?
6. Do cards change how the crew plays?
