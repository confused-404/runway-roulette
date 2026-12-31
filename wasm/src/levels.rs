// RUNWAY RUSH — Handcrafted 7 Escalating Air Traffic Control Towers
// Every level pairs an Overcooked spatial archetype with escalating real-ATC mechanics.

use crate::types::*;

pub fn get_level_count() -> usize {
    7
}

/// Parse an ASCII tower cab layout into `(tiles, conveyor_dirs)`.
/// Legend:
///   `.` = Floor          `S` = SlickFloor     `~` = Void (stairwell)  `#` = Wall
///   `D` = Desk           `P` = StripPrinter   `K` = ClearanceDesk     `R` = RadarConsole
///   `V` = DivertConsole  `T` = TowerRadio     `G` = GroundControl     `A` = TcasConsole
///   `X` = Shredder       `O` = Portal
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
                'S' => (TileKind::SlickFloor, DIR_NONE),
                '~' => (TileKind::Void, DIR_NONE),
                '#' => (TileKind::Wall, DIR_NONE),
                'D' => (TileKind::Desk, DIR_NONE),
                'P' => (TileKind::StripPrinter, DIR_NONE),
                'K' => (TileKind::ClearanceDesk, DIR_NONE),
                'R' => (TileKind::RadarConsole, DIR_NONE),
                'V' => (TileKind::DivertConsole, DIR_NONE),
                'T' => (TileKind::TowerRadio, DIR_NONE),
                'G' => (TileKind::GroundControl, DIR_NONE),
                'A' => (TileKind::TcasConsole, DIR_NONE),
                'X' => (TileKind::Shredder, DIR_NONE),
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
        // LEVEL 1 — Regional Tower (Open Cab) — 14x8, 180s, Prep Grace, 1 RWY
        // Open Control Tower floor teaching TAKEOFF, LANDING, and the silent
        // GroundControl runway-occupancy bottleneck. Friendly 18s pacing.
        // =====================================================================
        0 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#DKKDRRDDTGGD#",
                "D............D",
                "P............T",
                "D............D",
                "P.....DD.....G",
                "D............D",
                "D............X",
                "#DDDDDDDDDDDD#",
            ]);
            LevelDef {
                idx: 0,
                name: "Regional Tower",
                subtitle: "Open Cab",
                width: w,
                height: h,
                duration: 180.0,
                prep_grace: true,
                runway_count: 1,
                initial_occupied_runway: false,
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
                    (3.5, 5.5),
                    (9.5, 5.5),
                    (6.5, 2.5),
                ],
                initial_items: vec![InitialItem {
                    x: 2,
                    y: 7,
                    item: Item::simple(ItemKind::Extinguisher),
                }],
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
                tcas: TcasConfig::disabled(),
                storm: StormConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 2 — Narrow Cab (Choke Points + TCAS) — 14x8, 180s, 1 RWY
        // Overcooked-AI Coordination Ring: twin central console islands create
        // 1-tile perimeter & center aisles (body-blocking + clockwise rotation).
        // Introduces Live TCAS Mid-Air Collisions across the north choke point!
        // =====================================================================
        1 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#DKKDRRADTGGD#",
                "D............D",
                "P.DDDD.DDDDD.T",
                "D.D##D.D###D.D",
                "P.D##D.D###D.G",
                "D.DDDD.DDDDD.X",
                "D............D",
                "#DDDDDDDDDDDD#",
            ]);
            LevelDef {
                idx: 1,
                name: "Narrow Cab",
                subtitle: "Choke Points + TCAS",
                width: w,
                height: h,
                duration: 180.0,
                prep_grace: false,
                runway_count: 1,
                initial_occupied_runway: false,
                recipes: vec![0, 1],
                opening_recipes: vec![0, 1, 1],
                spawn_interval: 15.5,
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
                    (6.5, 3.5),
                    (4.5, 1.5),
                    (8.5, 6.5),
                ],
                initial_items: vec![InitialItem {
                    x: 2,
                    y: 7,
                    item: Item::simple(ItemKind::Extinguisher),
                }],
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
                tcas: TcasConfig {
                    enabled: true,
                    interval: 34.0,
                    duration: 14.0,
                    first_delay: 20.0,
                },
                storm: StormConfig::disabled(),
            }
        }

        // =====================================================================
        // LEVEL 3 — Storm Front (Split Tower + Storms) — 15x8, 195s, Prep Grace
        // 1-tile chasm (x=7) bisects Left (StripPrinter, Clearance, Radar,
        // Divert) from Right (TowerRadio, GroundControl, TCAS, Shredder) with
        // 3 central pass-through desks & open throwing lanes!
        // Introduces DIVERT + Live Storm Cells blocking RWY 09.
        // =====================================================================
        2 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#DKKRRV~DDATTG#",
                "D......~......D",
                "P......D......T",
                "D......~......T",
                "P......D......G",
                "V......~......G",
                "X......D......X",
                "#DDDDDD~DDDDDD#",
            ]);
            LevelDef {
                idx: 2,
                name: "Storm Front",
                subtitle: "Split Tower + Storms",
                width: w,
                height: h,
                duration: 195.0,
                prep_grace: true,
                runway_count: 1,
                initial_occupied_runway: false,
                recipes: vec![0, 1, 2],
                opening_recipes: vec![0, 2, 1],
                spawn_interval: 15.5,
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
                    (3.5, 3.5),  // P1: Left
                    (11.5, 3.5), // P2: Right
                    (3.5, 5.5),  // P3: Left
                    (11.5, 5.5), // P4: Right
                    (3.5, 1.5),  // P5: Left
                ],
                initial_items: vec![
                    InitialItem {
                        x: 2,
                        y: 7,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                    InitialItem {
                        x: 11,
                        y: 7,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                ],
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
                tcas: TcasConfig {
                    enabled: true,
                    interval: 42.0,
                    duration: 14.0,
                    first_delay: 24.0,
                },
                storm: StormConfig {
                    enabled: true,
                    interval: 36.0,
                    duration: 15.0,
                    first_delay: 14.0,
                },
            }
        }

        // =====================================================================
        // LEVEL 4 — Twin Runways (Pneumatic Tracks + MAYDAY) — 15x9, 195s, 2 RWY
        // Closed clockwise Pneumatic Strip Conveyor Loop + Dual Runways +
        // Dual Burnable Consoles (2x Radar, 2x Divert) + MAYDAY + TCAS + Storms.
        // =====================================================================
        3 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#DKKDRRVVATTGD#",
                "D.............D",
                "P..>>>>>>>>v..T",
                "D..^.......v..G",
                "P..^.DD.DD.v..G",
                "D..^.......v..D",
                "D..^<<<<<<<<..X",
                "D.............D",
                "#DDDDDDDDDDDDD#",
            ]);
            LevelDef {
                idx: 3,
                name: "Twin Runways",
                subtitle: "Pneumatic Tracks + MAYDAY",
                width: w,
                height: h,
                duration: 195.0,
                prep_grace: true,
                runway_count: 2,
                initial_occupied_runway: false,
                recipes: vec![0, 1, 2, 3],
                opening_recipes: vec![0, 1, 3, 2],
                spawn_interval: 14.8,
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
                    (7.5, 7.5),
                    (7.5, 4.5),
                ],
                initial_items: vec![InitialItem {
                    x: 7,
                    y: 8,
                    item: Item::simple(ItemKind::Extinguisher),
                }],
                portals: vec![],
                platforms: vec![],
                wind: WindConfig::disabled(),
                spark: SparkConfig::disabled(),
                tcas: TcasConfig {
                    enabled: true,
                    interval: 36.0,
                    duration: 14.0,
                    first_delay: 22.0,
                },
                storm: StormConfig {
                    enabled: true,
                    interval: 36.0,
                    duration: 16.0,
                    first_delay: 16.0,
                },
            }
        }

        // =====================================================================
        // LEVEL 5 — Split-Level Tower (Moving Catwalks) — 16x9, 210s, 2 RWY
        // Twin Anti-Phase Moving Catwalks (16s cycle, 3s amber telegraph)
        // bridging a 3-tile central stairwell void between Left (Supply/Prep/
        // Radar/Divert) and Right (Radio/Ground/TCAS). Frequent TCAS (26s)!
        // =====================================================================
        4 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#KKRRV~~~DDATTG#",
                "D.....~~~......D",
                "P.....~~~......T",
                "D.....~~~......T",
                "P....D~~~D.....G",
                "V.....~~~......G",
                "D.....~~~......D",
                "X.....~~~......X",
                "#DDDD#~~~DDDDDD#",
            ]);
            LevelDef {
                idx: 4,
                name: "Split-Level Tower",
                subtitle: "Moving Catwalks",
                width: w,
                height: h,
                duration: 210.0,
                prep_grace: false,
                runway_count: 2,
                initial_occupied_runway: false,
                recipes: vec![0, 1, 2, 3],
                opening_recipes: vec![1, 2, 3, 0],
                spawn_interval: 14.5,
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
                    (2.5, 3.5),  // P1: Left
                    (12.5, 3.5), // P2: Right
                    (2.5, 5.5),  // P3: Left
                    (12.5, 5.5), // P4: Right
                    (4.5, 2.5),  // P5: Left
                ],
                initial_items: vec![
                    InitialItem {
                        x: 2,
                        y: 8,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                    InitialItem {
                        x: 13,
                        y: 8,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                ],
                portals: vec![],
                platforms: vec![
                    PlatformDef {
                        id: 0,
                        x0: 6.0,
                        y0: 1.0,
                        x1: 7.0,
                        y1: 1.0,
                        w: 2.0,
                        h: 2.0,
                        cycle_secs: 16.0,
                        warn_secs: 3.0,
                        move_secs: 2.0,
                        phase_offset: 0.0,
                    },
                    PlatformDef {
                        id: 1,
                        x0: 6.0,
                        y0: 5.0,
                        x1: 7.0,
                        y1: 5.0,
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
                tcas: TcasConfig {
                    enabled: true,
                    interval: 26.0,
                    duration: 14.0,
                    first_delay: 16.0,
                },
                storm: StormConfig {
                    enabled: true,
                    interval: 36.0,
                    duration: 16.0,
                    first_delay: 15.0,
                },
            }
        }

        // =====================================================================
        // LEVEL 6 — Monsoon Hub (Slick Floor + Gusts + Lifts) — 16x9, 210s, 2 RWY
        // Slick waxed/wet floor + Periodic Crosswind Gusts + 2 Paired 2-Way
        // Pneumatic Portals warping controllers & thrown strips across a chasm.
        // Fast TCAS (24s) & frequent Storms (34s).
        // =====================================================================
        5 => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#DKKKDD~~RRVVTT#",
                "D..SSSD~~DSSS..D",
                "P..SSOD~~DOSS..T",
                "D..SSS.~~.SSS..G",
                "P..SSSD~~DSSS..G",
                "D..SSS.~~.SSS..A",
                "D..SSOD~~DOSS..D",
                "X..SSSD~~DSSS..X",
                "#DDDDDD~~DDDDDD#",
            ]);
            LevelDef {
                idx: 5,
                name: "Monsoon Hub",
                subtitle: "Slick Floor + Gusts + Lifts",
                width: w,
                height: h,
                duration: 210.0,
                prep_grace: false,
                runway_count: 2,
                initial_occupied_runway: false,
                recipes: vec![0, 1, 2, 3],
                opening_recipes: vec![2, 1, 3, 0],
                spawn_interval: 13.8,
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
                    (2.5, 4.5),  // P1: Left (sheltered by desk bumper at x=6)
                    (13.5, 4.5), // P2: Right
                    (2.5, 1.5),  // P3: Left (sheltered by desk bumper at x=6)
                    (13.5, 2.5), // P4: Right
                    (2.5, 7.5),  // P5: Left (sheltered by desk bumper at x=6)
                ],
                initial_items: vec![
                    InitialItem {
                        x: 2,
                        y: 8,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                    InitialItem {
                        x: 13,
                        y: 8,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                ],
                portals: vec![
                    PortalDef { x: 5, y: 2, pair: 0 },
                    PortalDef { x: 10, y: 2, pair: 0 },
                    PortalDef { x: 5, y: 6, pair: 1 },
                    PortalDef { x: 10, y: 6, pair: 1 },
                ],
                platforms: vec![],
                wind: WindConfig {
                    enabled: true,
                    interval: 20.0,
                    warn_secs: 2.5,
                    blow_secs: 4.0,
                    speed: 2.8,
                    dx: 1.0,
                    dy: 0.0,
                },
                spark: SparkConfig::disabled(),
                tcas: TcasConfig {
                    enabled: true,
                    interval: 24.0,
                    duration: 14.0,
                    first_delay: 15.0,
                },
                storm: StormConfig {
                    enabled: true,
                    interval: 34.0,
                    duration: 16.0,
                    first_delay: 14.0,
                },
            }
        }

        // =====================================================================
        // LEVEL 7 — International Meltdown (The Finale) — 16x9, 210s, 2 RWY
        // RWY 09 starts OCCUPIED immediately! Deterministic 6-flight opening
        // [0, 1, 2, 3, 1, 2] + Central Moving Catwalk + Westward Pneumatic
        // Strip Conveyor Return + Slick Floor + Electrical Console Surges +
        // Dual Halon Extinguishers + Frequent TCAS (22s) & Storms (30s).
        // =====================================================================
        _ => {
            #[rustfmt::skip]
            let (w, h, tiles, conveyor_dirs) = parse_grid(&[
                "#DKKK#~~~RRVVTT#",
                "D.....~~~..SS..D",
                "P.....~~~..SS..T",
                "D.....~~~......G",
                "P..SS.~~~......G",
                "D..SS.~~~......A",
                "D.....<<<......D",
                "X.....~~~......X",
                "#DDDD#~~~DDDDDD#",
            ]);
            LevelDef {
                idx: 6,
                name: "International Meltdown",
                subtitle: "The Finale",
                width: w,
                height: h,
                duration: 210.0,
                prep_grace: false,
                runway_count: 2,
                initial_occupied_runway: true,
                recipes: vec![0, 1, 2, 3],
                opening_recipes: vec![0, 1, 2, 3, 1, 2],
                spawn_interval: 13.0,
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
                    (2.5, 3.5),  // P1: Left
                    (13.5, 3.5), // P2: Right (next to GroundControl for instant RWY 09 clear)
                    (2.5, 5.5),  // P3: Left
                    (11.5, 3.5), // P4: Right
                    (4.5, 2.5),  // P5: Left
                ],
                initial_items: vec![
                    InitialItem {
                        x: 2,
                        y: 8,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                    InitialItem {
                        x: 13,
                        y: 8,
                        item: Item::simple(ItemKind::Extinguisher),
                    },
                ],
                portals: vec![],
                platforms: vec![PlatformDef {
                    id: 0,
                    x0: 6.0,
                    y0: 2.0,
                    x1: 7.0,
                    y1: 2.0,
                    w: 2.0,
                    h: 2.0,
                    cycle_secs: 14.0,
                    warn_secs: 3.0,
                    move_secs: 1.8,
                    phase_offset: 0.0,
                }],
                wind: WindConfig::disabled(),
                spark: SparkConfig {
                    enabled: true,
                    interval: 24.0,
                    warn_secs: 3.0,
                },
                tcas: TcasConfig {
                    enabled: true,
                    interval: 22.0,
                    duration: 14.0,
                    first_delay: 14.0,
                },
                storm: StormConfig {
                    enabled: true,
                    interval: 30.0,
                    duration: 15.0,
                    first_delay: 12.0,
                },
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::{HashMap, HashSet};

    fn count_tile(level: &LevelDef, kind: TileKind) -> usize {
        level.tiles.iter().filter(|&&t| t == kind).count()
    }

    #[test]
    fn test_all_7_levels_grid_and_conveyor_lengths() {
        assert_eq!(get_level_count(), 7);
        let expected_dims = [
            (14, 8),
            (14, 8),
            (15, 8),
            (15, 9),
            (16, 9),
            (16, 9),
            (16, 9),
        ];
        for idx in 0..get_level_count() {
            let lv = build_level(idx);
            assert_eq!(lv.idx, idx);
            assert_eq!(
                (lv.width, lv.height),
                expected_dims[idx],
                "Level {} dimension mismatch",
                idx + 1
            );
            assert_eq!(
                lv.tiles.len(),
                lv.width * lv.height,
                "Level {} tiles length mismatch",
                idx + 1
            );
            assert_eq!(
                lv.conveyor_dirs.len(),
                lv.width * lv.height,
                "Level {} conveyor_dirs length mismatch",
                idx + 1
            );
            for (i, (&tk, &dir)) in lv.tiles.iter().zip(lv.conveyor_dirs.iter()).enumerate() {
                if tk == TileKind::Conveyor {
                    assert!(
                        dir <= DIR_W,
                        "Level {} conveyor at idx {} has invalid dir {}",
                        idx + 1,
                        i,
                        dir
                    );
                } else {
                    assert_eq!(
                        dir, DIR_NONE,
                        "Level {} non-conveyor at idx {} has dir {}",
                        idx + 1,
                        i,
                        dir
                    );
                }
            }
        }
    }

    #[test]
    fn test_all_levels_portal_pairs_valid() {
        for idx in 0..get_level_count() {
            let lv = build_level(idx);
            let tile_portal_count = count_tile(&lv, TileKind::Portal);
            assert_eq!(
                lv.portals.len(),
                tile_portal_count,
                "Level {} portal defs ({}) must match Portal tiles ({})",
                idx + 1,
                lv.portals.len(),
                tile_portal_count
            );

            let mut pair_counts: HashMap<u8, usize> = HashMap::new();
            let mut coords: HashSet<(usize, usize)> = HashSet::new();
            for p in &lv.portals {
                assert!(p.x < lv.width && p.y < lv.height);
                assert_eq!(
                    lv.tiles[p.y * lv.width + p.x],
                    TileKind::Portal,
                    "Level {} portal ({},{}) is not on a Portal tile",
                    idx + 1,
                    p.x,
                    p.y
                );
                assert!(
                    coords.insert((p.x, p.y)),
                    "Level {} duplicate portal coord ({},{})",
                    idx + 1,
                    p.x,
                    p.y
                );
                *pair_counts.entry(p.pair).or_insert(0) += 1;
            }
            for (pair_id, count) in pair_counts {
                assert_eq!(
                    count, 2,
                    "Level {} portal pair {} has {} endpoints (expected 2)",
                    idx + 1,
                    pair_id,
                    count
                );
            }
        }
        // Level 6 must have 2 paired 2-way portals (4 endpoints)
        assert_eq!(build_level(5).portals.len(), 4);
    }

    #[test]
    fn test_all_levels_walkable_non_overlapping_spawns() {
        for idx in 0..get_level_count() {
            let lv = build_level(idx);
            for (si, &(sx, sy)) in lv.spawns.iter().enumerate() {
                assert!(
                    sx > 0.34 && sx < lv.width as f32 - 0.34,
                    "Level {} spawn {} x={} out of bounds",
                    idx + 1,
                    si,
                    sx
                );
                assert!(
                    sy > 0.34 && sy < lv.height as f32 - 0.34,
                    "Level {} spawn {} y={} out of bounds",
                    idx + 1,
                    si,
                    sy
                );
                let gx = sx.floor() as usize;
                let gy = sy.floor() as usize;
                let tk = lv.tiles[gy * lv.width + gx];
                assert!(
                    tk.is_walkable(),
                    "Level {} spawn {} ({},{}) lands on non-walkable {:?}",
                    idx + 1,
                    si,
                    sx,
                    sy,
                    tk
                );
            }
            for i in 0..lv.spawns.len() {
                for j in (i + 1)..lv.spawns.len() {
                    let dx = lv.spawns[i].0 - lv.spawns[j].0;
                    let dy = lv.spawns[i].1 - lv.spawns[j].1;
                    let dist = (dx * dx + dy * dy).sqrt();
                    assert!(
                        dist >= 0.75,
                        "Level {} spawns {} and {} overlap (dist={:.2})",
                        idx + 1,
                        i,
                        j,
                        dist
                    );
                }
            }
        }
    }

    #[test]
    fn test_all_levels_initial_items_on_desks_and_extinguishers() {
        for idx in 0..get_level_count() {
            let lv = build_level(idx);
            let mut used: HashSet<(usize, usize)> = HashSet::new();
            let mut ext_count = 0usize;
            for init in &lv.initial_items {
                assert!(
                    init.x < lv.width && init.y < lv.height,
                    "Level {} initial item out of bounds",
                    idx + 1
                );
                let tk = lv.tiles[init.y * lv.width + init.x];
                assert_eq!(
                    tk,
                    TileKind::Desk,
                    "Level {} initial item at ({},{}) must be on Desk, found {:?}",
                    idx + 1,
                    init.x,
                    init.y,
                    tk
                );
                assert!(
                    used.insert((init.x, init.y)),
                    "Level {} duplicate initial item at ({},{})",
                    idx + 1,
                    init.x,
                    init.y
                );
                if init.item.kind == ItemKind::Extinguisher {
                    ext_count += 1;
                }
            }
            assert!(
                ext_count >= 1,
                "Level {} must have at least 1 Extinguisher",
                idx + 1
            );
            // Split-floor towers (Levels 3, 5, 6, 7) must have dual extinguishers
            if matches!(idx, 2 | 4 | 5 | 6) {
                assert!(
                    ext_count >= 2,
                    "Level {} split/finale tower must have at least 2 Extinguishers",
                    idx + 1
                );
            }
        }
    }

    #[test]
    fn test_all_levels_required_atc_consoles_and_recipes() {
        for idx in 0..get_level_count() {
            let lv = build_level(idx);
            assert!(
                !lv.recipes.is_empty(),
                "Level {} must have enabled recipes",
                idx + 1
            );
            for &r in &lv.opening_recipes {
                assert!(
                    lv.recipes.contains(&r),
                    "Level {} opening recipe {} not in recipes {:?}",
                    idx + 1,
                    r,
                    lv.recipes
                );
            }

            assert!(
                count_tile(&lv, TileKind::StripPrinter) >= 1,
                "Level {} missing StripPrinter",
                idx + 1
            );
            assert!(
                count_tile(&lv, TileKind::ClearanceDesk) >= 1,
                "Level {} missing ClearanceDesk",
                idx + 1
            );
            assert!(
                count_tile(&lv, TileKind::RadarConsole) >= 1,
                "Level {} missing RadarConsole",
                idx + 1
            );
            assert!(
                count_tile(&lv, TileKind::TowerRadio) >= 1,
                "Level {} missing TowerRadio",
                idx + 1
            );
            assert!(
                count_tile(&lv, TileKind::GroundControl) >= 1,
                "Level {} missing GroundControl",
                idx + 1
            );
            assert!(
                count_tile(&lv, TileKind::Shredder) >= 1,
                "Level {} missing Shredder",
                idx + 1
            );

            if lv.recipes.contains(&2) {
                assert!(
                    count_tile(&lv, TileKind::DivertConsole) >= 1,
                    "Level {} enables DIVERT but is missing DivertConsole",
                    idx + 1
                );
            }
            if lv.tcas.enabled {
                assert!(
                    count_tile(&lv, TileKind::TcasConsole) >= 1,
                    "Level {} enables TCAS but is missing TcasConsole",
                    idx + 1
                );
            }
        }

        // Verify signature level features
        let lv1 = build_level(0);
        assert!(lv1.prep_grace && lv1.runway_count == 1 && !lv1.tcas.enabled && !lv1.storm.enabled);
        assert!((lv1.spawn_interval - 18.0).abs() < 1e-3);

        let lv2 = build_level(1);
        assert!(lv2.tcas.enabled && !lv2.storm.enabled);
        assert!((lv2.tcas.interval - 34.0).abs() < 1e-3);
        assert!((lv2.tcas.first_delay - 20.0).abs() < 1e-3);

        let lv3 = build_level(2);
        assert!(lv3.prep_grace && lv3.storm.enabled && lv3.recipes.contains(&2));

        let lv4 = build_level(3);
        assert!(lv4.prep_grace && lv4.runway_count == 2 && lv4.recipes.contains(&3));
        assert!(count_tile(&lv4, TileKind::RadarConsole) >= 2);
        assert!(count_tile(&lv4, TileKind::DivertConsole) >= 2);
        assert!(count_tile(&lv4, TileKind::Conveyor) >= 16);

        let lv5 = build_level(4);
        assert_eq!(lv5.platforms.len(), 2);
        assert!((lv5.tcas.interval - 26.0).abs() < 1e-3);

        let lv6 = build_level(5);
        assert!(lv6.wind.enabled && count_tile(&lv6, TileKind::SlickFloor) > 0);
        assert!((lv6.tcas.interval - 24.0).abs() < 1e-3);
        assert!((lv6.storm.interval - 34.0).abs() < 1e-3);

        let lv7 = build_level(6);
        assert!(lv7.initial_occupied_runway && lv7.spark.enabled);
        assert_eq!(lv7.opening_recipes, vec![0, 1, 2, 3, 1, 2]);
        assert!((lv7.tcas.interval - 22.0).abs() < 1e-3);
        assert!((lv7.storm.interval - 30.0).abs() < 1e-3);
    }

    #[test]
    fn test_split_tower_spawns_prevent_softlock() {
        // Level 3 (chasm at x=7): P1, P3, P5 Left (< 7.0); P2, P4 Right (>= 8.0)
        let lv3 = build_level(2);
        assert!(lv3.spawns[0].0 < 7.0, "L3 P1 must be Left");
        assert!(lv3.spawns[1].0 >= 8.0, "L3 P2 must be Right");
        assert!(lv3.spawns[2].0 < 7.0, "L3 P3 must be Left");
        assert!(lv3.spawns[3].0 >= 8.0, "L3 P4 must be Right");
        assert!(lv3.spawns[4].0 < 7.0, "L3 P5 must be Left");

        // Level 5 (3-tile stairwell void at x=6..9): P1, P3, P5 Left (< 6.0); P2, P4 Right (>= 9.0)
        let lv5 = build_level(4);
        assert!(lv5.spawns[0].0 < 6.0, "L5 P1 must be Left");
        assert!(lv5.spawns[1].0 >= 9.0, "L5 P2 must be Right");
        assert!(lv5.spawns[2].0 < 6.0, "L5 P3 must be Left");
        assert!(lv5.spawns[3].0 >= 9.0, "L5 P4 must be Right");
        assert!(lv5.spawns[4].0 < 6.0, "L5 P5 must be Left");

        // Level 6 (2-tile chasm at x=7..9): P1, P3, P5 Left (< 7.0); P2, P4 Right (>= 9.0)
        let lv6 = build_level(5);
        assert!(lv6.spawns[0].0 < 7.0, "L6 P1 must be Left");
        assert!(lv6.spawns[1].0 >= 9.0, "L6 P2 must be Right");
        assert!(lv6.spawns[2].0 < 7.0, "L6 P3 must be Left");
        assert!(lv6.spawns[3].0 >= 9.0, "L6 P4 must be Right");
        assert!(lv6.spawns[4].0 < 7.0, "L6 P5 must be Left");

        // Level 7 (3-tile chasm at x=6..9): P1, P3, P5 Left (< 6.0); P2, P4 Right (>= 9.0)
        let lv7 = build_level(6);
        assert!(lv7.spawns[0].0 < 6.0, "L7 P1 must be Left");
        assert!(lv7.spawns[1].0 >= 9.0, "L7 P2 must be Right");
        assert!(lv7.spawns[2].0 < 6.0, "L7 P3 must be Left");
        assert!(lv7.spawns[3].0 >= 9.0, "L7 P4 must be Right");
        assert!(lv7.spawns[4].0 < 6.0, "L7 P5 must be Left");
    }

    #[test]
    fn test_star_thresholds_strictly_increasing() {
        for idx in 0..get_level_count() {
            let lv = build_level(idx);
            for pc in 0..5 {
                let s = lv.stars[pc];
                assert!(
                    s[0] > 0 && s[0] < s[1] && s[1] < s[2] && s[2] < s[3],
                    "Level {} {}P stars {:?} not strictly increasing",
                    idx + 1,
                    pc + 1,
                    s
                );
                if pc > 0 {
                    for star_i in 0..4 {
                        assert!(
                            lv.stars[pc][star_i] > lv.stars[pc - 1][star_i],
                            "Level {} {}P star {} ({}) should exceed {}P ({})",
                            idx + 1,
                            pc + 1,
                            star_i + 1,
                            lv.stars[pc][star_i],
                            pc,
                            lv.stars[pc - 1][star_i]
                        );
                    }
                }
            }
        }
    }
}
