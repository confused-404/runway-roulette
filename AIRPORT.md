# Airport growth and city planning

The crew makes permanent choices between shifts. The central question is whether the extra capacity is worth the new traffic, crossings or neighborhood impact. A short second runway can free the main strip for a freighter, yet that same freighter might have to cross an active runway to reach its loader.

## Try a development sequence

Open [Interchange hub](http://localhost:5173/?planner=hub&seed=21) and preview **Outer terminal**. Compare **Land use** with **Airspace**, apply the project, then try **Outer extension** and **Outer taxi loop** independently. One adds a berth. The other gives the same flights another way out. Undo a change to compare. Removing the parent project in the workshop also removes its dependents.

[Metro gateway on seed 12](http://localhost:5173/?planner=metropolis&seed=12) starts with these improvements. Change the seed to 13 to see the terminal on the other side of the airport. Create a room and try an arrival at K1. Switch the runway or trace another inbound taxi path to see which crossings are required.

## From a seed to a playable airport

1. **Select projects.** A room starts with a city seed in the range 0–999999 and an ordered list of project IDs. [projects.js](projects.js) checks dependencies, exclusions and duplicates. [blueprints.js](blueprints.js) supplies seven starting plans and a generator. The generator scores early choices against affected districts and road crossings, then builds out to five through eight compatible projects. A copied plan retains the actual IDs.
2. **Lay out the field.** [airfield.js](airfield.js) builds infrastructure in a fixed order using game units. Map coordinates are `[x,z]`, east and south. Terminals, service facilities, passenger links, stands, land, taxiway polylines and runway ends have stable IDs. Extensions preserve commissioned stand centers. The workshop composes modules. Only the outer concourse currently searches alternative terminal sites.
3. **Survey T4.** [precinct.js](precinct.js) derives frontage from one of six gate mixes. It compares north and south locations at half-unit intervals, including space for a future heavy stand. Lost parcel area, land use and displaced buildings affect the ranking. Surveying the original neighborhood keeps an unrelated vote from moving a commissioned terminal. The winning site determines the apron, access lane, passenger tunnel and optional loop.
4. **Compile and validate.** [land.js](land.js) unions rectangular acquisitions, recovers exposed edges and clips road segments. [airfield.js](airfield.js) validates full pavement coverage, building and stand clearances, link endpoints, usable roll distances and round trips. Each stand must have a route in both directions for its rated class. Each runway must serve a compatible stand. Runway intersections are deliberate shared resources.
5. **Coordinate the city.** [planning.js](planning.js) combines the compiled layout with [zoning.js](zoning.js) and the street-facing building lots from [lots.js](lots.js). Land acquisitions remove intersecting lots and keep unaffected neighbors in place. Road underpasses maintain connections across the estate. The river and bridge access constrain expansion. Approach and departure envelopes restrict roof heights and identify exposed homes separately by direction.
6. **Preview the difference.** The workshop and board compare the current and proposed plans. The change includes acquired area, new stands, links and lanes, displaced homes, newly exposed homes, lowered roofs and underpasses. A block touched and an individual home displaced are different counts. [diagrams.js](diagrams.js) highlights the proposed construction. [atlas.js](atlas.js) supplies map overlays.
7. **Open for traffic.** The server owns commands, jobs, separation, ballots and score. Clients reconstruct the static layout locally. The bounded plan caches spare the server a city rebuild on each tick. The renderer batches infrastructure and city meshes, instances ramp equipment and animates ambient road traffic on the GPU.

![Development boundary and land use](land-preview.jpg)

## Movement and operational limits

- **Aircraft.** Light, medium and heavy classes constrain stands, taxi lanes and usable runway length. Freighters need cargo stands. A passenger widebody needs a passenger stand with heavy clearance. The rollout and entry checks use stylized game distances.
- **Runways.** Physical IDs `09`, `09R` and `20` persist across changes. Parallel operation relabels the main strip 09L. A reversal uses 27, or 27R and 27L, and 02 for crosswind. Keep display designators separate from resource IDs.
- **Taxiways.** [taxi.js](taxi.js) splits polylines at same-level T and X junctions. It rejects duplicate centerline sections. Routes support one-way edges, class limits, positive costs, closures, required stops and stroke preferences. A runway crossing consumes time on the runway. Runway centerlines are never added as taxi shortcuts.
- **Clearances.** [movement.js](movement.js) rounds turns, builds the timed path, and checks active reservations. Nearby vehicles are compared over the shared time interval of each segment. Occupied or intersecting strips, crossing aircraft and a reserved winter pad can block dispatch. Heavy wake lasts six seconds on the affected strip. A blocked command can be retried or rerouted.
- **Shift change.** [game.js](game.js) accepts only offered projects, adds the winner and updates uncommitted runway choices. In-progress movements retain their committed geometry. A new casino tower can send a flight around if the obstruction is still ahead before touchdown. A wave-off releases the stand and costs flying time and fuel.
- **City response.** [community.js](community.js) uses the relevant end of the runway and the most exposed residential block. A jet movement can trigger one report. A third report replaces any garden-home fine for that movement. No double charge. This models runway corridors. Full noise integration along a custom curve remains future work.

![Approach and departure corridors over the city](airspace-preview.jpg)

## Project catalog

The board draws up to three available projects and favors a mix of terminals, runway changes and other trade-offs. Workshop changes can be undone. In a live party, votes only add projects.

| Project ID | Dependency or constraint | Effect |
| --- | --- | --- |
| `east` | Excludes crosswind | Extend T1 with heavy stand E. |
| `north` | Acquires city land | Open T2, a bridge to T1, light N1 and medium N2 through one access lane. |
| `link` | North | Give T2 a second taxi route to the east. |
| `south` | Across the main strip | Open T3 with medium S1 and light S2. |
| `pier` | South | Extend T3 to heavy stand S3. |
| `transfer` | South | Tunnel to T1 cuts the T3 baggage job to one second. |
| `district` | Surveyed site | Build T4 with two or three K stands and a passenger tunnel. |
| `gallery` | District | Extend the concourse by one heavy stand. |
| `ring` | District | Add another access lane to T4 on acquired land. |
| `wide` | Existing T1 | Refit C and attract passenger widebodies. |
| `remote` | West apron | Add W1 and W2 with 4.5-second baggage transfers. |
| `cargo` | Freight yard | Open F1, stand D and the city depot. Freighters use pallet loaders. |
| `sorting` | Cargo | Add F2 and D2 across the main strip, a second loader and two-second pallet jobs. |
| `express` | Sufficient takeoff distance | Shift the midfield entry for quick launches and increase demand. |
| `bypass` | Crossing windows | Add a south taxi route with two crossings. |
| `repave` | Bypass | Close the middle of Alpha and earn 25 extra points per landing. |
| `deice` | Shared pad | Require medium and heavy departures to stop for treatment and earn 50 extra points. |
| `maintenance` | Greenbelt land | Add a hangar and a second fuel crew. |
| `long` | Western land | Extend the main strip toward homes and change the operating envelope. |
| `parallel` | South corridor | Allow simultaneous operations with light and medium flights on 09R. |
| `stretch` | Parallel | Lengthen the southern strip to carry heavy aircraft. |
| `crosswind` | Excludes east | Build a short intersecting strip for light traffic. |
| `westbound` | Direction change | Open opposite-end entries and reverse the active runways. |
| `casino` | Obstructed approach | Close the downtown route and halve standard service times. |
| `estates` | Housing permit | Award 350 on approval. Exposed jet movements cost 40. |
| `council` | Parallel | Earn 20 for a quiet jet movement. Every third report from a block costs 60. |

## Adding another project

For example, a second winter pad would need a new project that depends on `deice`, a reserved footprint with two lane connections and its own service stop. Update the draft group, workshop preview and diagram. Extend dispatch to choose an accessible pad and reserve that pad’s position throughout treatment. Give existing commitments their original pad after a vote. Test concurrent service, route length, rejected overlap and both operating directions.

For any new module, run the layout tests across starter, compatible and maximal builds, including removals in the workshop. Check retained lot corners, river and road crossings, full-width pavement, rated round trips, corridor changes, mixed traffic, active commitments and vote previews. Run the [browser and capacity checks](README.md#verify) and inspect both desktop zoom extremes.

**Boundaries of this version.** Acquisitions use axis-aligned rectangles. The traffic shader accepts 16 concession boxes. Expand or replace that storage before exceeding it. The taxi graph supports separate levels, but does not generate transition ramps. Concourse frontages use the current apron orientations. Land purchase, relocation negotiations, construction staging, dynamic street congestion, arbitrary player-built taxi networks and continuous air-to-air separation remain open. See the [roadmap](ROADMAP.md) for priorities.
