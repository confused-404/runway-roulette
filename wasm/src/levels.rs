// RUNWAY RUSH — 7 Handcrafted, Overcooked-Authentic Escalating Levels
// Matches docs/DESIGN_SPEC.md Section 5 with strict anti-soft-lock verification tests.

use crate::types::*;

pub fn get_level_count() -> usize {
    7
}

/// Parse an ASCII layout into `(tiles, conveyor_dirs)`.
/// Legend:
///   `.` = Floor        `I` = IceFloor      `~` = Void (chasm)   `#` = Wall
///   `C` = Counter      `P` = DepotPlan     `F` = DepotFuel      `G` = DepotCargo
///   `D` = DepotDeIce   `V` = DepotVip      `K` = PrepDesk       `U` = FuelPump
///   `B` = DeIceBoiler  `H` = Dispatch      `R` = TrayReturn     `W` = TrayReset
///   `X` = RejectChute  `O` = Portal
///   `^` / `>` / `v` / `<` = Conveyor (N / E / S / W)
fn parse_grid(rows: &[&str]) -> (usize, usize, Vec<TileKind>, Vec<u8>) {
    let h = rows.len();
    assert!(h > 0, "Level grid must have at least 1 row");
    let w = rows[0].len();
    let mut tiles = Vec::with_capacity(w * h);
    let mut dirs = Vec::with_capacity(w * h);

    for (y, row) in rows.iter().enumerate() {
        assert_eq!(
            row.len(),
            w,
            "Row {} length {} does not match expected width {}",
            y,
            row.len(),
            w
        );
        for (x, ch) in row.chars().enumerate() {
            let (tk, dir) = match ch {
                '.' => (TileKind::Floor, DIR_NONE),
                'I' => (TileKind::IceFloor, DIR_NONE),
                '~' => (TileKind::Void, DIR_NONE),
                '#' => (TileKind::Wall, DIR_NONE),
                'C' => (TileKind::Counter, DIR_NONE),
                'P' => (TileKind::DepotPlan, DIR_NONE),
                'F' => (TileKind::DepotFuel, DIR_NONE),
                'G' => (TileKind::DepotCargo, DIR_NONE),
                'D' => (TileKind::DepotDeIce, DIR_NONE),
                'V' => (TileKind::DepotVip, DIR_NONE),
                'K' => (TileKind::PrepDesk, DIR_NONE),
                'U' => (TileKind::FuelPump, DIR_NONE),
                'B' => (TileKind::DeIceBoiler, DIR_NONE),
                'H' => (TileKind::Dispatch, DIR_NONE),
                'R' => (TileKind::TrayReturn, DIR_NONE),
                'W' => (TileKind::TrayReset, DIR_NONE),
                'X' => (TileKind::RejectChute, DIR_NONE),
                'O' => (TileKind::Portal, DIR_NONE),
                '^' => (TileKind::Conveyor, DIR_N),
                '>' => (TileKind::Conveyor, DIR_E),
                'v' => (TileKind::Conveyor, DIR_S),
                '<' => (TileKind::Conveyor, DIR_W),
                other => panic!("Unknown tile char '{}' at ({}, {})", other, x, y),
            };
            tiles.push(tk);
            dirs.push(dir);
        }
    }

    (w, h, tiles, dirs)
}

pub fn build_level(idx: usize) -> LevelDef {
    match idx.min(6) {
        // =====================================================================
        // LEVEL 1 — Terminal 1 (Open Apron) — 14x9
        // Archetype: Onboarding / Open Apron (Overcooked 1-1)
        // Wide floor, intuitive left-to-right flow, small center assembly island,
        // Prep Grace Period enabled, Commuter + Hopper.
        // =====================================================================
        0 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#CKKKCUUCCCHH#",
                "C............C",
                "P............R",
                "C............C",
                "F.....CC.....W",
                "C............W",
                "C............C",
                "C............X",
                "#CCCCCCCCCCCC#",
            ]);
            LevelDef {
                idx: 0,
                name: "Terminal 1",
                subtitle: "Open Apron",
                width: w,
                height: h,
                duration: 180.0,
                prep_grace: true,
                recipes: vec![0, 1],
                opening_recipes: vec![0, 1, 0],
                spawn_interval: 18.0,
                stars: [
                    [160, 280, 420, 560],
                    [220, 380, 560, 740],
                    [260, 440, 640, 840],
                    [300, 500, 720, 940],
                    [340, 560, 800, 1040],
                ],
                tiles,
                conveyor_dirs,
                spawns: [
                    (3.5, 3.5),
                    (9.5, 3.5),
                    (3.5, 6.5),
                    (9.5, 6.5),
                    (6.5, 2.5),
                ],
                initial_items: vec![
                    InitialItem { x: 5, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 6, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 7, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 2, y: 8, item: Item::simple(ItemKind::FireExtinguisher) },
                ],
                initial_dirty_trays: 0,
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 2 — Narrow Jetway (Choke Points & Coordination Ring) — 14x9
        // Archetype: Overcooked-AI Coordination Ring / Cramped Room
        // Twin central counter blocks create 1-tile-wide corridors around the
        // perimeter and a 1-tile central choke point, forcing clockwise flow,
        // right-of-way callouts, and counter handoffs. Introduces Cargo.
        // =====================================================================
        1 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#CKKKCUUCCCHH#",
                "C............C",
                "P.CCCC.CCCCC.R",
                "C.C##C.C###C.C",
                "F.C##C.C###C.W",
                "C.C##C.C###C.W",
                "G.CCCC.CCCCC.C",
                "C............X",
                "#CCCCCCCCCCCC#",
            ]);
            LevelDef {
                idx: 1,
                name: "Narrow Jetway",
                subtitle: "Choke Points",
                width: w,
                height: h,
                duration: 180.0,
                prep_grace: false,
                recipes: vec![0, 1, 2],
                opening_recipes: vec![0, 1, 2],
                spawn_interval: 17.0,
                stars: [
                    [200, 340, 500, 660],
                    [280, 460, 680, 880],
                    [340, 540, 780, 1000],
                    [380, 620, 880, 1140],
                    [420, 680, 960, 1240],
                ],
                tiles,
                conveyor_dirs,
                spawns: [
                    (1.5, 3.5),
                    (12.5, 3.5),
                    (6.5, 4.5),
                    (4.5, 1.5),
                    (8.5, 7.5),
                ],
                initial_items: vec![
                    InitialItem { x: 4, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 5, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 8, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 2, y: 8, item: Item::simple(ItemKind::FireExtinguisher) },
                ],
                initial_dirty_trays: 0,
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 3 — Split Concourse (Divided Terminal & Throwing) — 15x9
        // Archetype: Divided Kitchen + Throwing Lanes
        // A 1-tile taxiway void chasm bisects the terminal into Left (Depots +
        // Prep Desks) and Right (Fuel Pumps + Trays + Dispatch + Tray Loop),
        // linked by 3 central pass-through counters and 4 open throwing lanes.
        // P1/P3/P5 spawn Left, P2/P4 spawn Right (1P solo spawns P1 + P2!).
        // Introduces VIP. Prep Grace enabled.
        // =====================================================================
        2 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#CKKKCC~UUUCHH#",
                "C......~......C",
                "P......~......C",
                "F......C......R",
                "C......C......W",
                "G......C......W",
                "V......~......C",
                "X......~......X",
                "#CCCCCC~CCCCCC#",
            ]);
            LevelDef {
                idx: 2,
                name: "Split Concourse",
                subtitle: "Divided Terminal",
                width: w,
                height: h,
                duration: 195.0,
                prep_grace: true,
                recipes: vec![1, 2, 3],
                opening_recipes: vec![1, 3, 2],
                spawn_interval: 16.5,
                stars: [
                    [240, 400, 580, 760],
                    [320, 540, 780, 1020],
                    [380, 640, 920, 1180],
                    [440, 720, 1040, 1340],
                    [480, 800, 1140, 1460],
                ],
                tiles,
                conveyor_dirs,
                spawns: [
                    (3.5, 4.5),  // P1 Left
                    (10.5, 4.5), // P2 Right (1P solo second avatar!)
                    (3.5, 2.5),  // P3 Left
                    (10.5, 2.5), // P4 Right
                    (3.5, 6.5),  // P5 Left
                ],
                initial_items: vec![
                    InitialItem { x: 9, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 10, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 11, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 12, y: 8, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 8, y: 8, item: Item::simple(ItemKind::FireExtinguisher) },
                ],
                initial_dirty_trays: 0,
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 4 — Baggage Carousel (Conveyors & Dual Timers) — 15x10
        // Archetype: Clockwise Baggage Carousel + Dual Passive Burnables
        // Closed clockwise conveyor loop ferries supplies East from Depots/Prep
        // to Fuel Pumps & De-Ice Boilers, and clean trays West from Wash.
        // Introduces De-Ice (DeIceDepot + DeIceBoiler). Prep Grace enabled.
        // =====================================================================
        3 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#CKKKCUUCBBCHH#",
                "C.............C",
                "P..>>>>>>>>v..C",
                "C..^.......v..R",
                "F..^.CC.CC.v..W",
                "G..^.CC.CC.v..W",
                "D..^.......v..C",
                "C..^<<<<<<<<..X",
                "C.............C",
                "#CCCCCCCCCCCCC#",
            ]);
            LevelDef {
                idx: 3,
                name: "Baggage Carousel",
                subtitle: "Conveyors & Dual Timers",
                width: w,
                height: h,
                duration: 195.0,
                prep_grace: true,
                recipes: vec![1, 2, 4],
                opening_recipes: vec![1, 4, 2],
                spawn_interval: 16.0,
                stars: [
                    [260, 440, 640, 840],
                    [360, 600, 860, 1120],
                    [420, 700, 1000, 1300],
                    [480, 800, 1140, 1480],
                    [540, 880, 1260, 1620],
                ],
                tiles,
                conveyor_dirs,
                spawns: [
                    (1.5, 4.5),
                    (12.5, 4.5),
                    (7.5, 1.5),
                    (7.5, 8.5),
                    (7.5, 4.5),
                ],
                initial_items: vec![
                    InitialItem { x: 5, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 6, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 7, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 8, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 10, y: 9, item: Item::simple(ItemKind::FireExtinguisher) },
                ],
                initial_dirty_trays: 0,
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 5 — Shifting Airbridges (Moving Platforms & Timed Splits) — 16x10
        // Archetype: Rhythmic Moving Platforms + Batching & Gap Throwing
        // A 3-tile tarmac void splits the Supply/Prep wing from the Burnables/
        // Dispatch/Reset wing. Two 2x2 anti-phase Jetbridge Platforms ferry
        // controllers & items back and forth with a 3s amber alarm telegraph.
        // Introduces Transatlantic (4-component flagship!).
        // =====================================================================
        4 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#CKKK#~~~UUBBHH#",
                "C.....~~~......C",
                "P.....~~~......C",
                "F.....~~~......R",
                "G....C~~~C.....W",
                "D....C~~~C.....W",
                "V.....~~~......C",
                "C.....~~~......C",
                "X.....~~~......X",
                "#CCCC#~~~CCCCCC#",
            ]);
            LevelDef {
                idx: 4,
                name: "Shifting Airbridges",
                subtitle: "Moving Platforms",
                width: w,
                height: h,
                duration: 210.0,
                prep_grace: false,
                recipes: vec![2, 3, 4, 5],
                opening_recipes: vec![2, 3, 4],
                spawn_interval: 15.5,
                stars: [
                    [280, 480, 700, 920],
                    [400, 660, 960, 1240],
                    [480, 780, 1120, 1460],
                    [540, 880, 1260, 1640],
                    [600, 980, 1400, 1820],
                ],
                tiles,
                conveyor_dirs,
                spawns: [
                    (2.5, 3.5),  // P1 Left
                    (12.5, 3.5), // P2 Right (1P solo second avatar!)
                    (2.5, 6.5),  // P3 Left
                    (12.5, 6.5), // P4 Right
                    (4.5, 2.5),  // P5 Left
                ],
                initial_items: vec![
                    InitialItem { x: 10, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 11, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 12, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 13, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 14, y: 9, item: Item::simple(ItemKind::FireExtinguisher) },
                ],
                initial_dirty_trays: 0,
                portals: vec![],
                platforms: vec![
                    // North Airbridge: docks Left (x=6..8) <-> Right (x=7..9)
                    PlatformDef {
                        id: 0,
                        x0: 6.0,
                        y0: 2.0,
                        x1: 7.0,
                        y1: 2.0,
                        w: 2.0,
                        h: 2.0,
                        cycle_secs: 16.0,
                        warn_secs: 3.0,
                        move_secs: 2.0,
                        phase_offset: 0.0,
                    },
                    // South Airbridge: anti-phase (starts docked Right!)
                    PlatformDef {
                        id: 1,
                        x0: 6.0,
                        y0: 6.0,
                        x1: 7.0,
                        y1: 6.0,
                        w: 2.0,
                        h: 2.0,
                        cycle_secs: 16.0,
                        warn_secs: 3.0,
                        move_secs: 2.0,
                        phase_offset: 8.0,
                    },
                ],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 6 — Arctic Crosswind & Pneumatic Tubes (Ice + Wind + Portals) — 16x10
        // Archetype: Low-Friction Apron + Periodic Jet-Blast + 2-Way Portals
        // Slippery IceFloor apron, periodic Eastward Jet-Blast crosswind pushing
        // players toward a central tarmac chasm, and TWO 2-way Pneumatic Portal
        // pairs that warp both controllers AND thrown supplies across wings!
        // =====================================================================
        5 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#CKKKCC~~UUBBHH#",
                "C..IIIC~~CIII..C",
                "P..IIOC~~COII..C",
                "F..III.~~.III..R",
                "G..III.~~.III..W",
                "D..III.~~.III..W",
                "V..III.~~.III..C",
                "C..IIOC~~COII..C",
                "X..IIIC~~CIII..X",
                "#CCCCCC~~CCCCCC#",
            ]);
            LevelDef {
                idx: 5,
                name: "Arctic Crosswind",
                subtitle: "Ice + Wind + Portals",
                width: w,
                height: h,
                duration: 210.0,
                prep_grace: false,
                recipes: vec![1, 3, 4, 5],
                opening_recipes: vec![1, 4, 3, 5],
                spawn_interval: 14.5,
                stars: [
                    [300, 500, 740, 980],
                    [420, 700, 1020, 1320],
                    [500, 820, 1180, 1540],
                    [580, 940, 1360, 1760],
                    [640, 1040, 1500, 1940],
                ],
                tiles,
                conveyor_dirs,
                spawns: [
                    (2.5, 4.5),  // P1 Left
                    (13.5, 4.5), // P2 Right
                    (2.5, 2.5),  // P3 Left
                    (13.5, 2.5), // P4 Right
                    (2.5, 6.5),  // P5 Left
                ],
                initial_items: vec![
                    InitialItem { x: 10, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 11, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 12, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 13, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    InitialItem { x: 14, y: 9, item: Item::simple(ItemKind::FireExtinguisher) },
                ],
                initial_dirty_trays: 0,
                portals: vec![
                    // Pair 0: North Pneumatic Tube
                    PortalDef { x: 5, y: 2, pair: 0 },
                    PortalDef { x: 10, y: 2, pair: 0 },
                    // Pair 1: South Pneumatic Tube
                    PortalDef { x: 5, y: 7, pair: 1 },
                    PortalDef { x: 10, y: 7, pair: 1 },
                ],
                platforms: vec![],
                wind: WindConfig {
                    enabled: true,
                    interval: 22.0,
                    warn_secs: 2.5,
                    blow_secs: 4.0,
                    speed: 2.8,
                    dx: 1.0,
                    dy: 0.0,
                },
                spark: SparkConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 7 — International Hub Meltdown (The Finale) — 16x10
        // Archetype: Overcooked 2 Level 6-6 ("The Unbread" / Peckening Finale)
        // Starts with 3 dirty trays in TrayReturn + 1 clean tray (zero free ramp!),
        // ALL 6 Flight Types with a deterministic 6-order opening choreography,
        // central Moving Airbridge, Westward Conveyor Return Lane, Icy De-Ice
        // zones, and periodic Electrical Spark hazards that ignite counters!
        // =====================================================================
        _ => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#CKKK#~~~UUBBHH#",
                "C.....~~~..II..C",
                "P.....~~~..II..C",
                "F.....~~~......R",
                "G.....~~~......W",
                "D..II.~~~......W",
                "V..II.~~~......C",
                "C.....<<<......C",
                "X.....~~~......X",
                "#CCCC#~~~CCCCCC#",
            ]);
            LevelDef {
                idx: 6,
                name: "Hub Meltdown",
                subtitle: "The Finale",
                width: w,
                height: h,
                duration: 210.0,
                prep_grace: false,
                recipes: vec![0, 1, 2, 3, 4, 5],
                opening_recipes: vec![0, 1, 4, 5, 2, 3],
                spawn_interval: 13.5,
                stars: [
                    [340, 580, 840, 1120],
                    [480, 800, 1160, 1520],
                    [580, 960, 1380, 1800],
                    [660, 1100, 1580, 2060],
                    [740, 1220, 1760, 2280],
                ],
                tiles,
                conveyor_dirs,
                spawns: [
                    (2.5, 3.5),  // P1 Left
                    (13.5, 4.5), // P2 Right (next to TrayReturn/Reset for immediate wash!)
                    (2.5, 6.5),  // P3 Left
                    (10.5, 3.5), // P4 Right
                    (4.5, 2.5),  // P5 Left
                ],
                initial_items: vec![
                    // Only 1 clean tray starts ready; 3 start dirty in TrayReturn!
                    InitialItem { x: 11, y: 9, item: Item::new(ItemKind::ClearanceTray, 0) },
                    // Dual Halon extinguishers (one per wing) for spark fires
                    InitialItem { x: 2, y: 9, item: Item::simple(ItemKind::FireExtinguisher) },
                    InitialItem { x: 14, y: 9, item: Item::simple(ItemKind::FireExtinguisher) },
                ],
                initial_dirty_trays: 3,
                portals: vec![],
                platforms: vec![
                    // Central Airbridge ferry across rows 3..5
                    PlatformDef {
                        id: 0,
                        x0: 6.0,
                        y0: 3.0,
                        x1: 7.0,
                        y1: 3.0,
                        w: 2.0,
                        h: 2.0,
                        cycle_secs: 14.0,
                        warn_secs: 3.0,
                        move_secs: 1.8,
                        phase_offset: 0.0,
                    },
                ],
                wind: WindConfig::disabled(),
                spark: SparkConfig {
                    enabled: true,
                    interval: 22.0,
                    warn_secs: 3.0,
                },
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::recipes::get_recipe;
    use std::collections::{HashMap, HashSet, VecDeque};

    fn count_tile(lv: &LevelDef, kind: TileKind) -> usize {
        lv.tiles.iter().filter(|&&t| t == kind).count()
    }

    /// Compute all walkable tiles reachable from a given set of spawns,
    /// traversing orthogonal walkable neighbors, paired portals, and moving platforms.
    fn reachable_walkable(lv: &LevelDef, spawn_indices: &[usize]) -> HashSet<(usize, usize)> {
        let mut visited: HashSet<(usize, usize)> = HashSet::new();
        let mut queue: VecDeque<(usize, usize)> = VecDeque::new();

        for &si in spawn_indices {
            let (sx, sy) = lv.spawns[si];
            let gx = sx.floor() as usize;
            let gy = sy.floor() as usize;
            if visited.insert((gx, gy)) {
                queue.push_back((gx, gy));
            }
        }

        while let Some((x, y)) = queue.pop_front() {
            // Orthogonal walkable neighbors
            let dirs = [(0i32, -1i32), (1, 0), (0, 1), (-1, 0)];
            for (dx, dy) in dirs {
                let nx = x as i32 + dx;
                let ny = y as i32 + dy;
                if nx >= 0 && ny >= 0 && nx < lv.width as i32 && ny < lv.height as i32 {
                    let (ux, uy) = (nx as usize, ny as usize);
                    if lv.tiles[uy * lv.width + ux].is_walkable() && visited.insert((ux, uy)) {
                        queue.push_back((ux, uy));
                    }
                }
            }

            // Paired portal traversal
            if lv.tiles[y * lv.width + x] == TileKind::Portal {
                if let Some(pdef) = lv.portals.iter().find(|p| p.x == x && p.y == y) {
                    for other in lv.portals.iter() {
                        if other.pair == pdef.pair && (other.x != x || other.y != y) {
                            if visited.insert((other.x, other.y)) {
                                queue.push_back((other.x, other.y));
                            }
                        }
                    }
                }
            }

            // Moving platform traversal: if (x, y) is adjacent to platform's start OR end dock,
            // players can ride it to any walkable tile adjacent to the opposite dock!
            for plat in lv.platforms.iter() {
                let docks = [(plat.x0, plat.y0), (plat.x1, plat.y1)];
                let touches_dock = |tx: usize, ty: usize, dx0: f32, dy0: f32| -> bool {
                    let cx = tx as f32 + 0.5;
                    let cy = ty as f32 + 0.5;
                    // Orthogonally adjacent to [dx0, dx0 + w] x [dy0, dy0 + h]
                    let near_x = cx >= dx0 - 0.6 && cx <= dx0 + plat.w + 0.6;
                    let near_y = cy >= dy0 - 0.6 && cy <= dy0 + plat.h + 0.6;
                    let in_x = cx >= dx0 && cx <= dx0 + plat.w;
                    let in_y = cy >= dy0 && cy <= dy0 + plat.h;
                    (near_x && in_y) || (near_y && in_x)
                };

                let on_d0 = touches_dock(x, y, docks[0].0, docks[0].1);
                let on_d1 = touches_dock(x, y, docks[1].0, docks[1].1);
                if on_d0 || on_d1 {
                    for (dx0, dy0) in docks {
                        for ty in 0..lv.height {
                            for tx in 0..lv.width {
                                if lv.tiles[ty * lv.width + tx].is_walkable()
                                    && touches_dock(tx, ty, dx0, dy0)
                                    && visited.insert((tx, ty))
                                {
                                    queue.push_back((tx, ty));
                                }
                            }
                        }
                    }
                }
            }
        }

        visited
    }

    /// Returns true if tile `(tx, ty)` has at least one orthogonally adjacent tile in `reach`.
    fn can_interact_with(lv: &LevelDef, reach: &HashSet<(usize, usize)>, tx: usize, ty: usize) -> bool {
        let dirs = [(0i32, -1i32), (1, 0), (0, 1), (-1, 0)];
        for (dx, dy) in dirs {
            let nx = tx as i32 + dx;
            let ny = ty as i32 + dy;
            if nx >= 0 && ny >= 0 && nx < lv.width as i32 && ny < lv.height as i32 {
                if reach.contains(&(nx as usize, ny as usize)) {
                    return true;
                }
            }
        }
        false
    }

    #[test]
    fn verify_all_7_levels_integrity_and_playability() {
        assert_eq!(get_level_count(), 7);

        for idx in 0..7 {
            let lv = build_level(idx);
            assert_eq!(lv.idx, idx, "Level {} idx mismatch", idx);
            assert_eq!(
                lv.tiles.len(),
                lv.width * lv.height,
                "Level {} tiles.len() != width * height",
                idx
            );
            assert_eq!(
                lv.conveyor_dirs.len(),
                lv.width * lv.height,
                "Level {} conveyor_dirs.len() != width * height",
                idx
            );

            // 1. Validate conveyor directions
            for (i, (&tk, &dir)) in lv.tiles.iter().zip(lv.conveyor_dirs.iter()).enumerate() {
                if tk == TileKind::Conveyor {
                    assert!(
                        matches!(dir, DIR_N | DIR_E | DIR_S | DIR_W),
                        "Level {} Conveyor at idx {} has invalid dir {}",
                        idx,
                        i,
                        dir
                    );
                } else {
                    assert_eq!(
                        dir, DIR_NONE,
                        "Level {} non-conveyor at idx {} has dir {}",
                        idx, i, dir
                    );
                }
            }

            // 2. Validate portal definitions match Portal tiles and come in pairs of 2
            let mut pair_counts: HashMap<u8, usize> = HashMap::new();
            for p in lv.portals.iter() {
                assert!(p.x < lv.width && p.y < lv.height, "Level {} portal out of bounds", idx);
                assert_eq!(
                    lv.tiles[p.y * lv.width + p.x],
                    TileKind::Portal,
                    "Level {} PortalDef at ({},{}) is not on a Portal tile",
                    idx,
                    p.x,
                    p.y
                );
                *pair_counts.entry(p.pair).or_insert(0) += 1;
            }
            for (pair_id, count) in pair_counts {
                assert_eq!(
                    count, 2,
                    "Level {} portal pair {} has {} endpoints (expected 2)",
                    idx, pair_id, count
                );
            }
            assert_eq!(
                count_tile(&lv, TileKind::Portal),
                lv.portals.len(),
                "Level {} Portal tile count != portals.len()",
                idx
            );

            // 3. Validate all 5 spawns land on walkable tiles and are distinct
            for (si, &(sx, sy)) in lv.spawns.iter().enumerate() {
                assert!(
                    sx >= 0.5 && sx <= lv.width as f32 - 0.5 && sy >= 0.5 && sy <= lv.height as f32 - 0.5,
                    "Level {} spawn {} ({}, {}) out of bounds",
                    idx,
                    si,
                    sx,
                    sy
                );
                let gx = sx.floor() as usize;
                let gy = sy.floor() as usize;
                let tk = lv.tiles[gy * lv.width + gx];
                assert!(
                    tk.is_walkable(),
                    "Level {} spawn {} ({}, {}) landed on non-walkable {:?}",
                    idx,
                    si,
                    sx,
                    sy,
                    tk
                );
                for sj in (si + 1)..5 {
                    let (ox, oy) = lv.spawns[sj];
                    let dist = ((sx - ox).powi(2) + (sy - oy).powi(2)).sqrt();
                    assert!(
                        dist >= 0.9,
                        "Level {} spawns {} and {} overlap (dist={})",
                        idx,
                        si,
                        sj,
                        dist
                    );
                }
            }

            // 4. Validate initial items sit on Counter tiles & check tray/extinguisher counts
            let mut clean_trays = 0usize;
            let mut extinguishers = 0usize;
            for init in lv.initial_items.iter() {
                assert!(init.x < lv.width && init.y < lv.height);
                assert_eq!(
                    lv.tiles[init.y * lv.width + init.x],
                    TileKind::Counter,
                    "Level {} InitialItem {:?} at ({},{}) must be on a Counter",
                    idx,
                    init.item.kind,
                    init.x,
                    init.y
                );
                if init.item.kind == ItemKind::ClearanceTray {
                    clean_trays += 1;
                }
                if init.item.kind == ItemKind::FireExtinguisher {
                    extinguishers += 1;
                }
            }
            assert!(
                clean_trays + lv.initial_dirty_trays as usize >= 3,
                "Level {} must have >= 3 total Clearance Trays (found {} clean + {} dirty)",
                idx,
                clean_trays,
                lv.initial_dirty_trays
            );
            assert!(
                extinguishers >= 1,
                "Level {} must have at least 1 FireExtinguisher",
                idx
            );

            // 5. Validate opening_recipes are subset of recipes
            assert!(!lv.recipes.is_empty(), "Level {} has no recipes", idx);
            for &or in lv.opening_recipes.iter() {
                assert!(
                    lv.recipes.contains(&or),
                    "Level {} opening recipe {} not in level.recipes",
                    idx,
                    or
                );
            }

            // 6. Validate all required stations exist for every enabled recipe
            let mut combined_mask = 0u8;
            for &rid in lv.recipes.iter() {
                combined_mask |= get_recipe(rid).mask;
            }
            let mut required_stations = vec![
                TileKind::Dispatch,
                TileKind::TrayReturn,
                TileKind::TrayReset,
                TileKind::RejectChute,
            ];
            if (combined_mask & COMP_PLAN) != 0 {
                required_stations.push(TileKind::DepotPlan);
                required_stations.push(TileKind::PrepDesk);
            }
            if (combined_mask & COMP_FUEL) != 0 {
                required_stations.push(TileKind::DepotFuel);
                required_stations.push(TileKind::FuelPump);
            }
            if (combined_mask & COMP_CARGO) != 0 {
                required_stations.push(TileKind::DepotCargo);
                required_stations.push(TileKind::PrepDesk);
            }
            if (combined_mask & COMP_DEICE) != 0 {
                required_stations.push(TileKind::DepotDeIce);
                required_stations.push(TileKind::PrepDesk);
                required_stations.push(TileKind::DeIceBoiler);
            }
            if (combined_mask & COMP_VIP) != 0 {
                required_stations.push(TileKind::DepotVip);
            }

            for &req in required_stations.iter() {
                assert!(
                    count_tile(&lv, req) >= 1,
                    "Level {} missing required station {:?}",
                    idx,
                    req
                );
            }

            // 7. Anti-soft-lock BFS reachability for 1P solo (spawns 0 & 1) and 2P..5P co-op
            for pc in 1..=5 {
                let active_spawns: Vec<usize> = if pc == 1 {
                    vec![0, 1]
                } else {
                    (0..pc).collect()
                };
                let reach = reachable_walkable(&lv, &active_spawns);

                // Every required station kind must have at least one reachable instance
                for &req in required_stations.iter() {
                    let any_reachable = (0..lv.height).any(|y| {
                        (0..lv.width).any(|x| {
                            lv.tiles[y * lv.width + x] == req && can_interact_with(&lv, &reach, x, y)
                        })
                    });
                    assert!(
                        any_reachable,
                        "Level {} ({}P) cannot reach any {:?}",
                        idx, pc, req
                    );
                }

                // Every InitialItem (trays & extinguishers) must be reachable
                for init in lv.initial_items.iter() {
                    assert!(
                        can_interact_with(&lv, &reach, init.x, init.y),
                        "Level {} ({}P) cannot reach InitialItem {:?} at ({},{})",
                        idx,
                        pc,
                        init.item.kind,
                        init.x,
                        init.y
                    );
                }
            }

            // 8. Validate star thresholds strictly increase 1* < 2* < 3* < 4* for every player count
            for pc_idx in 0..5 {
                let s = lv.stars[pc_idx];
                assert!(
                    s[0] > 0 && s[0] < s[1] && s[1] < s[2] && s[2] < s[3],
                    "Level {} ({}P) stars not strictly increasing: {:?}",
                    idx,
                    pc_idx + 1,
                    s
                );
                if pc_idx > 0 {
                    for tier in 0..4 {
                        assert!(
                            lv.stars[pc_idx][tier] >= lv.stars[pc_idx - 1][tier],
                            "Level {} star tier {} decreased from {}P to {}P",
                            idx,
                            tier + 1,
                            pc_idx,
                            pc_idx + 1
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn verify_split_levels_have_opposite_side_spawns() {
        // Level 3 (Split Concourse, chasm at x=7): P1 Left (<7), P2 Right (>7)
        let l3 = build_level(2);
        assert!(l3.spawns[0].0 < 7.0 && l3.spawns[1].0 > 7.0);
        assert!(l3.spawns[2].0 < 7.0 && l3.spawns[3].0 > 7.0 && l3.spawns[4].0 < 7.0);
        assert!(l3.prep_grace);

        // Level 5 (Shifting Airbridges, void at x=6..=8): P1 Left (<6), P2 Right (>8)
        let l5 = build_level(4);
        assert!(l5.spawns[0].0 < 6.0 && l5.spawns[1].0 > 8.0);
        assert_eq!(l5.platforms.len(), 2);

        // Level 6 (Arctic Crosswind, chasm at x=7..=8): P1 Left (<7), P2 Right (>8)
        let l6 = build_level(5);
        assert!(l6.spawns[0].0 < 7.0 && l6.spawns[1].0 > 8.0);
        assert_eq!(l6.portals.len(), 4);
        assert!(l6.wind.enabled);
        assert!(count_tile(&l6, TileKind::IceFloor) >= 20);

        // Level 7 (Hub Meltdown): initial_dirty_trays == 3, all 6 recipes, bridge + conveyor + ice + spark
        let l7 = build_level(6);
        assert_eq!(l7.initial_dirty_trays, 3);
        assert_eq!(l7.recipes, vec![0, 1, 2, 3, 4, 5]);
        assert_eq!(l7.opening_recipes.len(), 6);
        assert_eq!(l7.platforms.len(), 1);
        assert!(count_tile(&l7, TileKind::Conveyor) >= 3);
        assert!(count_tile(&l7, TileKind::IceFloor) >= 8);
        assert!(l7.spark.enabled);
        assert!(l7.spawns[0].0 < 6.0 && l7.spawns[1].0 > 8.0);
    }
}
