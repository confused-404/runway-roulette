// RUNWAY RUSH — Real-ATC Fixed-Step Simulation Engine
// Live 3D Aircraft, Runways, Ground Control, TCAS Mid-Air Conflicts, Storm Cells,
// Active-Hold Consoles, Overheating/Fire, FIFO Scoring & 1-5P Co-op

use std::f32::consts::PI;

use crate::levels::build_level;
use crate::physics::*;
use crate::recipes::*;
use crate::types::*;

const WORK_STARTUP_LAG: f32 = 0.15;
const CLEARANCE_WORK_TIME: f32 = 2.2;
const GROUND_WORK_TIME: f32 = 2.2;
const TCAS_WORK_TIME: f32 = 2.4;

const RADAR_PROCESS_TIME: f32 = 7.0;
const DIVERT_PROCESS_TIME: f32 = 6.5;

const OVERCOOK_WARN_SLOW: f32 = 4.0;
const OVERCOOK_WARN_FAST: f32 = 8.0;
const OVERCOOK_IGNITE: f32 = 10.5;
const FIRE_SPREAD_INTERVAL: f32 = 6.0;

const EXTINGUISH_RANGE: f32 = 2.2;
const EXTINGUISH_COS_HALF: f32 = 0.9063; // cos(25 deg) -> 50 deg total cone
const EXTINGUISH_RATE: f32 = 0.4; // 2.5s to douse 1.0 fire

const TCAS_BONUS_SCORE: u32 = 80;
const TCAS_FAIL_PENALTY: u32 = 25;

const AIRLINE_PREFIXES: [&str; 12] = [
    "UA", "DL", "AA", "BA", "LH", "AF", "SQ", "JL", "QF", "EK", "AC", "KL",
];

fn generate_callsign(gs: &mut GameState) -> String {
    let p_idx = (gs.next_rand() as usize) % AIRLINE_PREFIXES.len();
    let num = 100 + (gs.next_rand() % 900);
    format!("{}{}", AIRLINE_PREFIXES[p_idx], num)
}

pub fn init_game(player_count: u32, level_idx: u32, assist_mode: bool) -> GameState {
    let pc = player_count.clamp(1, 5);
    let level = build_level(level_idx as usize);
    let duration = level.duration + if assist_mode { 60.0 } else { 0.0 };
    let phase = if level.prep_grace {
        GamePhase::PrepGrace
    } else {
        GamePhase::Playing
    };

    // Spawn players (1P solo spawns 2 switchable avatars!)
    let avatar_count = if pc == 1 { 2 } else { pc as usize };
    let mut players = Vec::with_capacity(avatar_count);
    for i in 0..avatar_count {
        let (sx, sy) = level.spawns[i];
        players.push(Player::new(i as u8, sx, sy));
    }

    // Build stations grid
    let total_tiles = level.width * level.height;
    let mut stations = Vec::with_capacity(total_tiles);
    for y in 0..level.height {
        for x in 0..level.width {
            stations.push(Station::new(x, y));
        }
    }

    // Place initial items (Extinguishers, starter strips)
    let mut extinguisher_home = None;
    for init in level.initial_items.iter() {
        if init.x < level.width && init.y < level.height {
            let idx = init.y * level.width + init.x;
            stations[idx].item = Some(init.item);
            if init.item.kind == ItemKind::Extinguisher && extinguisher_home.is_none() {
                extinguisher_home = Some((init.x, init.y));
            }
        }
    }

    // Build runways
    let rwy_count = level.runway_count.clamp(1, 2);
    let mut runways = Vec::with_capacity(rwy_count as usize);
    runways.push(RunwayState {
        id: 0,
        z: RUNWAY_09_Z,
        occupied: false,
        occupied_order: 0,
        storm_blocked: false,
        clearing_progress: 0.0,
    });
    if rwy_count >= 2 {
        runways.push(RunwayState {
            id: 1,
            z: RUNWAY_27_Z,
            occupied: false,
            occupied_order: 0,
            storm_blocked: false,
            clearing_progress: 0.0,
        });
    }

    let platforms = level
        .platforms
        .iter()
        .copied()
        .map(MovingPlatform::new)
        .collect();

    let wind_timer = if level.wind.enabled {
        (level.wind.interval * 0.5).max(8.0)
    } else {
        9999.0
    };
    let spark_timer = if level.spark.enabled {
        level.spark.interval
    } else {
        9999.0
    };
    let tcas_cooldown = if level.tcas.enabled {
        level.tcas.first_delay
    } else {
        9999.0
    };
    let storm_cooldown = if level.storm.enabled {
        level.storm.first_delay
    } else {
        9999.0
    };

    let seed = ((level.idx as u32 + 1) * 2654435761) ^ (pc * 1597334677) ^ 0xA5A5_5A5A;

    let mut gs = GameState {
        level,
        player_count: pc,
        assist_mode,
        tick: 0,
        phase,
        time_left: duration,
        duration,
        score: 0,
        combo_streak: 0,
        active_solo_idx: 0,
        stats: MatchStats::default(),
        radio_alert: RadioAlert::default(),
        wind: WindState {
            state: 0,
            dx: 0.0,
            dy: 0.0,
            t: 0.0,
            timer: wind_timer,
        },
        spark: SparkState {
            active: false,
            x: 0,
            y: 0,
            t: 0.0,
            timer: spark_timer,
        },
        runways,
        aircraft: Vec::new(),
        tcas: TcasState {
            active: false,
            time_left: 0.0,
            max_time: 14.0,
            progress: 0.0,
            x1: 0.0,
            y1: 4.2,
            z1: -4.6,
            x2: 0.0,
            y2: 4.2,
            z2: -4.6,
            resolved_timer: 0.0,
            cooldown: tcas_cooldown,
        },
        storm: StormState {
            active: false,
            runway: 0,
            x: -4.0,
            z: RUNWAY_09_Z,
            intensity: 0.0,
            timer: 0.0,
            cooldown: storm_cooldown,
        },
        players,
        inputs: [PlayerInput::default(); 5],
        stations,
        loose: Vec::new(),
        platforms,
        tickets: Vec::new(),
        events: Vec::new(),
        extinguisher_home,
        next_loose_id: 1,
        next_ticket_id: 1,
        next_aircraft_id: 1,
        next_occupied_seq: 1,
        opening_idx: 0,
        spawn_timer: 14.0,
        last_countdown_sec: 11,
        rng_state: seed,
    };

    gs.spawn_timer = scaled_spawn_interval(&gs);

    // Level 7 starts with Runway 09 already occupied by a landed jet!
    if gs.level.initial_occupied_runway && !gs.runways.is_empty() {
        gs.runways[0].occupied = true;
        gs.runways[0].occupied_order = gs.next_occupied_seq;
        gs.next_occupied_seq += 1;
        let ac_id = gs.next_aircraft_id;
        gs.next_aircraft_id += 1;
        let cs = generate_callsign(&mut gs);
        let park_x = gs.level.width as f32 * 0.52;
        gs.aircraft.push(Aircraft {
            id: ac_id,
            callsign: cs,
            kind: AircraftKind::LandingRoll,
            x: park_x,
            y: 0.15,
            z: gs.runways[0].z,
            yaw: 0.0,
            pitch: 0.0,
            roll: 0.0,
            runway: 0,
            smoking: false,
            order_id: 0,
            speed: 0.0,
            anim_t: 0.0,
            parked: true,
            taxi_off: false,
            tcas_evade: 0,
        });
    }

    // Spawn 2 initial flight tickets + linked live 3D aircraft immediately at t = 0
    spawn_ticket(&mut gs);
    spawn_ticket(&mut gs);

    gs
}

fn scaled_spawn_interval(gs: &GameState) -> f32 {
    let scale = match gs.player_count {
        1 | 2 => 1.0,
        3 => 0.92,
        4 => 0.85,
        _ => 0.80,
    };
    (gs.level.spawn_interval * scale).max(8.0)
}

fn pick_preferred_runway(gs: &GameState, ticket_id: u32) -> u8 {
    for rwy in gs.runways.iter() {
        if !rwy.occupied && !rwy.storm_blocked {
            return rwy.id;
        }
    }
    (ticket_id as u8) % (gs.runways.len().max(1) as u8)
}

fn spawn_aircraft_for_ticket(gs: &mut GameState, ticket: &OrderTicket) {
    let rwy_id = pick_preferred_runway(gs, ticket.id);
    let rwy_z = gs
        .runways
        .get(rwy_id as usize)
        .map(|r| r.z)
        .unwrap_or(RUNWAY_09_Z);

    let ac_id = gs.next_aircraft_id;
    gs.next_aircraft_id += 1;

    match ticket.recipe {
        // TAKEOFF: lined up at runway threshold waiting for clearance
        0 => {
            let queued_count = gs
                .aircraft
                .iter()
                .filter(|a| a.kind == AircraftKind::TakeoffWait && a.runway == rwy_id)
                .count();
            let qx = 1.6 - (queued_count as f32) * 1.9;
            gs.aircraft.push(Aircraft {
                id: ac_id,
                callsign: ticket.callsign.clone(),
                kind: AircraftKind::TakeoffWait,
                x: qx,
                y: 0.15,
                z: rwy_z,
                yaw: 0.0,
                pitch: 0.0,
                roll: 0.0,
                runway: rwy_id,
                smoking: false,
                order_id: ticket.id,
                speed: 0.0,
                anim_t: 0.0,
                parked: false,
                taxi_off: false,
                tcas_evade: 0,
            });
        }
        // LANDING: descending on final approach
        1 => {
            gs.aircraft.push(Aircraft {
                id: ac_id,
                callsign: ticket.callsign.clone(),
                kind: AircraftKind::Approach,
                x: -6.5,
                y: 4.5,
                z: rwy_z,
                yaw: 0.0,
                pitch: -0.14,
                roll: 0.0,
                runway: rwy_id,
                smoking: false,
                order_id: ticket.id,
                speed: 1.5,
                anim_t: 0.0,
                parked: false,
                taxi_off: false,
                tcas_evade: 0,
            });
        }
        // DIVERT: approaching storm/airspace corridor
        2 => {
            gs.aircraft.push(Aircraft {
                id: ac_id,
                callsign: ticket.callsign.clone(),
                kind: AircraftKind::DivertApproach,
                x: -6.0,
                y: 3.6,
                z: rwy_z - 0.9,
                yaw: 0.0,
                pitch: -0.05,
                roll: 0.0,
                runway: rwy_id,
                smoking: false,
                order_id: ticket.id,
                speed: 1.4,
                anim_t: 0.0,
                parked: false,
                taxi_off: false,
                tcas_evade: 0,
            });
        }
        // MAYDAY: smoking emergency approach
        _ => {
            gs.aircraft.push(Aircraft {
                id: ac_id,
                callsign: ticket.callsign.clone(),
                kind: AircraftKind::MaydayApproach,
                x: -6.5,
                y: 4.6,
                z: rwy_z,
                yaw: 0.0,
                pitch: -0.16,
                roll: 0.0,
                runway: rwy_id,
                smoking: true,
                order_id: ticket.id,
                speed: 1.7,
                anim_t: 0.0,
                parked: false,
                taxi_off: false,
                tcas_evade: 0,
            });
        }
    }
}

fn spawn_ticket(gs: &mut GameState) {
    if gs.tickets.len() >= 5 || gs.level.recipes.is_empty() {
        return;
    }
    let recipe_id = if gs.opening_idx < gs.level.opening_recipes.len() {
        let r = gs.level.opening_recipes[gs.opening_idx];
        gs.opening_idx += 1;
        r
    } else if gs.storm.active
        && gs.level.recipes.contains(&2)
        && (gs.next_rand() % 100) < 60
    {
        // Favor DIVERT flights while a storm cell is blocking a runway!
        2
    } else {
        let idx = (gs.next_rand() as usize) % gs.level.recipes.len();
        gs.level.recipes[idx]
    };

    let rec = get_recipe(recipe_id);
    let max_time = rec.patience * if gs.assist_mode { 1.5 } else { 1.0 };
    let id = gs.next_ticket_id;
    gs.next_ticket_id += 1;
    let callsign = generate_callsign(gs);

    let ticket = OrderTicket {
        id,
        callsign,
        recipe: recipe_id,
        time_left: max_time,
        max_time,
        expired_once: false,
    };
    spawn_aircraft_for_ticket(gs, &ticket);
    gs.tickets.push(ticket);
}

fn clearance_output(kind: ItemKind) -> Option<ItemKind> {
    match kind {
        ItemKind::StripRaw => Some(ItemKind::StripCleared),
        ItemKind::StripRadar => Some(ItemKind::StripMayday),
        _ => None,
    }
}

pub fn tick_game(gs: &mut GameState, raw_dt: f32) {
    let dt = raw_dt.clamp(0.0, 0.05);
    gs.events.clear();
    gs.tick = gs.tick.wrapping_add(1);

    if gs.radio_alert.t > 0.0 {
        gs.radio_alert.t = (gs.radio_alert.t - dt).max(0.0);
        if gs.radio_alert.t == 0.0 {
            gs.radio_alert.code = 0;
        }
    }

    if gs.phase == GamePhase::Ended {
        update_aircraft(gs, dt);
        return;
    }

    // 1. Handle 1P Solo avatar switch (BTN_SWITCH rising edge on input 0)
    if gs.player_count == 1 {
        let inp0 = gs.inputs[0];
        let cur_idx = gs.active_solo_idx as usize;
        let switch_pressed = (inp0.buttons & BTN_SWITCH) != 0
            && (gs.players[cur_idx].prev_buttons & BTN_SWITCH) == 0;
        if switch_pressed {
            if gs.players[cur_idx].working {
                gs.players[cur_idx].auto_working = true;
                gs.players[cur_idx].auto_work_tx = gs.players[cur_idx].tx;
                gs.players[cur_idx].auto_work_ty = gs.players[cur_idx].ty;
            }
            gs.active_solo_idx = 1 - gs.active_solo_idx;
            let new_idx = gs.active_solo_idx as usize;
            gs.players[new_idx].auto_working = false;
            gs.players[new_idx].prev_buttons = inp0.buttons;
        }
    }

    let mut active_inputs: Vec<(f32, f32, u32)> = Vec::with_capacity(gs.players.len());
    if gs.player_count == 1 {
        let inp0 = gs.inputs[0];
        for i in 0..gs.players.len() {
            if i == gs.active_solo_idx as usize {
                active_inputs.push((inp0.move_x, inp0.move_y, inp0.buttons));
            } else {
                active_inputs.push((0.0, 0.0, 0));
            }
        }
    } else {
        for i in 0..gs.players.len() {
            let inp = gs.inputs[i];
            active_inputs.push((inp.move_x, inp.move_y, inp.buttons));
        }
    }

    // 2. Platforms, Wind, Storm Cells & TCAS
    update_platforms(gs, dt);
    update_wind(gs, dt);
    update_storm(gs, dt);
    update_tcas(gs, dt);

    // 3. Player actions (PICKUP, THROW, WORK, EXTINGUISHER)
    handle_player_interactions(gs, dt, &active_inputs);

    // 4. Player movement, collision, portals & void falls
    update_players_physics(gs, dt, &active_inputs);

    for i in 0..gs.players.len() {
        gs.players[i].prev_buttons = active_inputs[i].2;
    }

    // 5. Loose / thrown items
    update_loose_items(gs, dt);

    // 6. Stations (passive RadarConsole/DivertConsole, overheat warnings, ignition, fire spread)
    update_stations(gs, dt);

    // 7. Electrical spark hazard (Level 7)
    update_sparks(gs, dt);

    // 8. Flight strip tickets & shift timer
    update_tickets_and_timer(gs, dt);

    // 9. Live 3D aircraft movement & animations
    update_aircraft(gs, dt);
}

fn handle_player_interactions(gs: &mut GameState, dt: f32, active_inputs: &[(f32, f32, u32)]) {
    let n = gs.players.len();

    // Rising-edge PICKUP (including Dash-Drop) and rising-edge ACTION (Throw)
    for i in 0..n {
        if gs.players[i].respawn_t > 0.0 {
            continue;
        }
        let buttons = active_inputs[i].2;
        let prev = gs.players[i].prev_buttons;
        let pickup_edge = (buttons & BTN_PICKUP) != 0 && (prev & BTN_PICKUP) == 0;
        let action_edge = (buttons & BTN_ACTION) != 0 && (prev & BTN_ACTION) == 0;

        if pickup_edge {
            if gs.players[i].dash_drop_window > 0.0 && gs.players[i].held.is_some() {
                launch_item(gs, i, DASH_DROP_SPEED, DASH_DROP_VZ, 0.65, false);
                gs.players[i].dash_drop_window = 0.0;
            } else {
                handle_pickup_or_drop(gs, i);
            }
        }

        if action_edge {
            if let Some(held) = gs.players[i].held {
                if held.kind.is_throwable() {
                    launch_item(gs, i, THROW_SPEED, THROW_VZ, 0.85, true);
                }
            }
        }
    }

    // Active-hold work (ClearanceDesk, GroundControl, TcasConsole) & Halon Extinguisher
    let mut manual_counts = vec![0u8; gs.stations.len()];
    let mut auto_counts = vec![0u8; gs.stations.len()];
    let mut finished_stations: Vec<usize> = Vec::new();

    for i in 0..n {
        if gs.players[i].respawn_t > 0.0 {
            gs.players[i].working = false;
            gs.players[i].spraying = false;
            continue;
        }
        let (mx, my, buttons) = active_inputs[i];
        let action_held = (buttons & BTN_ACTION) != 0;

        // Halon Extinguisher spray
        if action_held
            && matches!(
                gs.players[i].held,
                Some(Item {
                    kind: ItemKind::Extinguisher
                })
            )
        {
            gs.players[i].spraying = true;
            gs.players[i].working = false;
            apply_extinguisher(gs, i, dt);
            continue;
        } else {
            gs.players[i].spraying = false;
        }

        let tx = gs.players[i].tx;
        let ty = gs.players[i].ty;
        let can_manual_work = action_held
            && gs.players[i].held.is_none()
            && mx * mx + my * my < 0.25
            && is_workable_station(gs, tx, ty);

        if can_manual_work {
            gs.players[i].working = true;
            gs.players[i].auto_working = false;
            gs.players[i].work_lag_t += dt;
            if gs.players[i].work_lag_t >= WORK_STARTUP_LAG {
                let idx = ty as usize * gs.level.width + tx as usize;
                manual_counts[idx] += 1;
                gs.players[i].work_tick_t += dt;
                if gs.players[i].work_tick_t >= 0.35 {
                    gs.players[i].work_tick_t -= 0.35;
                    let px = gs.players[i].x;
                    let py = gs.players[i].y;
                    gs.emit(EventKind::WorkTick, px, py, i as i32);
                }
            }
        } else if gs.players[i].auto_working {
            let atx = gs.players[i].auto_work_tx;
            let aty = gs.players[i].auto_work_ty;
            if gs.players[i].held.is_none() && is_workable_station(gs, atx, aty) {
                gs.players[i].working = true;
                let idx = aty as usize * gs.level.width + atx as usize;
                auto_counts[idx] += 1;
                gs.players[i].work_tick_t += dt;
                if gs.players[i].work_tick_t >= 0.45 {
                    gs.players[i].work_tick_t -= 0.45;
                    let px = gs.players[i].x;
                    let py = gs.players[i].y;
                    gs.emit(EventKind::WorkTick, px, py, i as i32);
                }
            } else {
                gs.players[i].auto_working = false;
                gs.players[i].working = false;
                gs.players[i].work_lag_t = 0.0;
            }
        } else {
            gs.players[i].working = false;
            gs.players[i].work_lag_t = 0.0;
            gs.players[i].work_tick_t = 0.0;
        }
    }

    // Apply accumulated work progress to each workable station
    for idx in 0..gs.stations.len() {
        let mc = manual_counts[idx];
        let ac = auto_counts[idx];
        let tk = gs.level.tiles[idx];

        if mc == 0 && ac == 0 {
            if gs.stations[idx].state == StationState::Working {
                if matches!(
                    tk,
                    TileKind::ClearanceDesk | TileKind::GroundControl | TileKind::TcasConsole
                ) {
                    gs.stations[idx].state = StationState::Idle;
                }
            }
            continue;
        }

        let speed_mult = if mc >= 2 || (mc >= 1 && ac >= 1) {
            1.6
        } else if mc == 1 {
            1.0
        } else {
            0.7
        };

        let sx = gs.stations[idx].x as f32 + 0.5;
        let sy = gs.stations[idx].y as f32 + 0.5;

        match tk {
            TileKind::ClearanceDesk => {
                if let Some(item) = gs.stations[idx].item {
                    if let Some(out_kind) = clearance_output(item.kind) {
                        gs.stations[idx].state = StationState::Working;
                        gs.stations[idx].progress += (dt * speed_mult) / CLEARANCE_WORK_TIME;
                        if gs.stations[idx].progress >= 1.0 {
                            gs.stations[idx].progress = 1.0;
                            gs.stations[idx].item = Some(Item::simple(out_kind));
                            gs.stations[idx].state = StationState::Ready;
                            gs.emit(EventKind::ItemReady, sx, sy, out_kind as i32);
                            finished_stations.push(idx);
                        }
                    }
                }
            }

            TileKind::GroundControl => {
                if let Some(rwy_idx) = oldest_occupied_runway(gs) {
                    gs.stations[idx].state = StationState::Working;
                    gs.runways[rwy_idx].clearing_progress += (dt * speed_mult) / GROUND_WORK_TIME;
                    gs.stations[idx].progress = gs.runways[rwy_idx].clearing_progress.min(1.0);

                    if gs.runways[rwy_idx].clearing_progress >= 1.0 {
                        let rwy_id = gs.runways[rwy_idx].id;
                        gs.runways[rwy_idx].occupied = false;
                        gs.runways[rwy_idx].occupied_order = 0;
                        gs.runways[rwy_idx].clearing_progress = 0.0;
                        gs.stations[idx].progress = 0.0;
                        gs.stations[idx].state = StationState::Idle;

                        // Taxi any parked aircraft off this runway!
                        for ac in gs.aircraft.iter_mut() {
                            if ac.kind == AircraftKind::LandingRoll && ac.runway == rwy_id {
                                ac.taxi_off = true;
                                ac.parked = false;
                            }
                        }

                        gs.emit(EventKind::GroundCleared, sx, sy, rwy_id as i32);
                        finished_stations.push(idx);
                    }
                }
            }

            TileKind::TcasConsole => {
                if gs.tcas.active {
                    gs.stations[idx].state = StationState::Working;
                    gs.tcas.progress += (dt * speed_mult) / TCAS_WORK_TIME;
                    gs.stations[idx].progress = gs.tcas.progress.min(1.0);

                    if gs.tcas.progress >= 1.0 {
                        resolve_tcas(gs, sx, sy);
                        gs.stations[idx].progress = 0.0;
                        gs.stations[idx].state = StationState::Idle;
                        finished_stations.push(idx);
                    }
                }
            }

            _ => {}
        }
    }

    for done_idx in finished_stations {
        let dx = (done_idx % gs.level.width) as i32;
        let dy = (done_idx / gs.level.width) as i32;
        for p in gs.players.iter_mut() {
            if p.auto_working && p.auto_work_tx == dx && p.auto_work_ty == dy {
                p.auto_working = false;
                p.working = false;
            }
        }
    }
}

fn oldest_occupied_runway(gs: &GameState) -> Option<usize> {
    let mut best: Option<(usize, u32)> = None;
    for (i, rwy) in gs.runways.iter().enumerate() {
        if rwy.occupied {
            match best {
                None => best = Some((i, rwy.occupied_order)),
                Some((_, best_ord)) if rwy.occupied_order < best_ord => {
                    best = Some((i, rwy.occupied_order));
                }
                _ => {}
            }
        }
    }
    best.map(|(i, _)| i)
}

fn is_workable_station(gs: &GameState, tx: i32, ty: i32) -> bool {
    if tx < 0 || ty < 0 || tx >= gs.level.width as i32 || ty >= gs.level.height as i32 {
        return false;
    }
    let idx = ty as usize * gs.level.width + tx as usize;
    let st = &gs.stations[idx];
    if st.fire > 0.0 {
        return false;
    }
    let tk = gs.level.tiles[idx];
    match tk {
        TileKind::ClearanceDesk => match st.item {
            Some(it) => clearance_output(it.kind).is_some(),
            None => false,
        },
        TileKind::GroundControl => gs.runways.iter().any(|r| r.occupied),
        TileKind::TcasConsole => gs.tcas.active,
        _ => false,
    }
}

fn apply_extinguisher(gs: &mut GameState, pi: usize, dt: f32) {
    let px = gs.players[pi].x;
    let py = gs.players[pi].y;
    let (fx, fy) = dir_vec(gs.players[pi].dir);
    let mut doused: Vec<(f32, f32)> = Vec::new();

    for st in gs.stations.iter_mut() {
        if st.fire <= 0.0 {
            continue;
        }
        let sx = st.x as f32 + 0.5;
        let sy = st.y as f32 + 0.5;
        let dx = sx - px;
        let dy = sy - py;
        let dist = (dx * dx + dy * dy).sqrt();
        if dist <= EXTINGUISH_RANGE && dist > 1e-4 {
            let dot = (dx * fx + dy * fy) / dist;
            if dot >= EXTINGUISH_COS_HALF {
                st.fire = (st.fire - EXTINGUISH_RATE * dt).max(0.0);
                if st.fire == 0.0 {
                    st.state = StationState::Idle;
                    st.overcook = 0.0;
                    st.fire_spread_t = FIRE_SPREAD_INTERVAL;
                    doused.push((sx, sy));
                }
            }
        }
    }

    for (sx, sy) in doused {
        gs.emit(EventKind::Extinguish, sx, sy, 1);
    }
}

fn launch_item(
    gs: &mut GameState,
    pi: usize,
    speed: f32,
    vz: f32,
    start_z: f32,
    can_auto_catch: bool,
) {
    let Some(item) = gs.players[pi].held.take() else {
        return;
    };
    let (dx, dy) = dir_vec(gs.players[pi].dir);
    let x = gs.players[pi].x + dx * 0.35;
    let y = gs.players[pi].y + dy * 0.35;
    let id = gs.next_loose_id;
    gs.next_loose_id += 1;
    gs.loose.push(LooseItem {
        id,
        x,
        y,
        z: start_z,
        vx: dx * speed,
        vy: dy * speed,
        vz,
        item,
        thrown: true,
        can_auto_catch,
        owner: gs.players[pi].id,
        age: 0.0,
        portal_cd: 0.0,
    });
    gs.emit(EventKind::Throw, x, y, item.kind as i32);
}

fn clear_station(st: &mut Station) {
    st.item = None;
    st.progress = 0.0;
    st.overcook = 0.0;
    st.warn_beep_t = 0.0;
    if st.fire <= 0.0 {
        st.state = StationState::Idle;
    }
}

fn handle_pickup_or_drop(gs: &mut GameState, pi: usize) {
    let tx = gs.players[pi].tx;
    let ty = gs.players[pi].ty;
    let idx = ty as usize * gs.level.width + tx as usize;
    let tk = gs.level.tiles[idx];
    let sx = tx as f32 + 0.5;
    let sy = ty as f32 + 0.5;

    if gs.stations[idx].fire > 0.0 {
        return;
    }

    let held = gs.players[pi].held;

    match tk {
        TileKind::StripPrinter => {
            if held.is_none() {
                gs.players[pi].held = Some(Item::simple(ItemKind::StripRaw));
                gs.emit(EventKind::Pickup, sx, sy, ItemKind::StripRaw as i32);
            }
        }

        TileKind::ClearanceDesk => match (held, gs.stations[idx].item) {
            (Some(h), None) if clearance_output(h.kind).is_some() => {
                gs.players[pi].held = None;
                gs.stations[idx].item = Some(h);
                gs.stations[idx].progress = 0.0;
                gs.stations[idx].state = StationState::Idle;
                gs.emit(EventKind::Drop, sx, sy, h.kind as i32);
            }
            (None, Some(st_it)) => {
                gs.players[pi].held = Some(st_it);
                clear_station(&mut gs.stations[idx]);
                gs.emit(EventKind::Pickup, sx, sy, st_it.kind as i32);
            }
            _ => {}
        },

        TileKind::RadarConsole | TileKind::DivertConsole => {
            let ready_out = if tk == TileKind::RadarConsole {
                ItemKind::StripRadar
            } else {
                ItemKind::StripDiverted
            };
            match (held, gs.stations[idx].item) {
                (Some(h), None)
                    if matches!(h.kind, ItemKind::StripRaw | ItemKind::StripCleared) =>
                {
                    gs.players[pi].held = None;
                    gs.stations[idx].item = Some(h);
                    gs.stations[idx].progress = 0.0;
                    gs.stations[idx].overcook = 0.0;
                    gs.stations[idx].warn_beep_t = 0.0;
                    gs.stations[idx].state = StationState::Working;
                    gs.emit(EventKind::Drop, sx, sy, h.kind as i32);
                }
                (None, Some(st_it))
                    if st_it.kind == ready_out || st_it.kind == ItemKind::StripBurnt =>
                {
                    gs.players[pi].held = Some(st_it);
                    clear_station(&mut gs.stations[idx]);
                    gs.emit(EventKind::Pickup, sx, sy, st_it.kind as i32);
                }
                _ => {}
            }
        }

        TileKind::TowerRadio => {
            if let Some(h) = held {
                if h.kind.is_strip() {
                    if try_broadcast_strip(gs, h.kind, sx, sy) {
                        gs.players[pi].held = None;
                    }
                }
            }
        }

        TileKind::Shredder => {
            if let Some(h) = held {
                if h.kind.is_strip() {
                    gs.players[pi].held = None;
                    gs.emit(EventKind::Drop, sx, sy, 0);
                }
            }
        }

        TileKind::Desk => match (held, gs.stations[idx].item) {
            (Some(h), None) => {
                gs.players[pi].held = None;
                gs.stations[idx].item = Some(h);
                gs.emit(EventKind::Drop, sx, sy, h.kind as i32);
            }
            (None, Some(st_it)) => {
                gs.players[pi].held = Some(st_it);
                gs.stations[idx].item = None;
                gs.emit(EventKind::Pickup, sx, sy, st_it.kind as i32);
            }
            (None, None) => {
                try_pickup_loose(gs, pi);
            }
            _ => {}
        },

        _ => {
            if let Some(h) = held {
                if tk.is_walkable() {
                    let (dx, dy) = dir_vec(gs.players[pi].dir);
                    let lx = (gs.players[pi].x + dx * 0.55)
                        .clamp(0.3, gs.level.width as f32 - 0.3);
                    let ly = (gs.players[pi].y + dy * 0.55)
                        .clamp(0.3, gs.level.height as f32 - 0.3);
                    let id = gs.next_loose_id;
                    gs.next_loose_id += 1;
                    gs.players[pi].held = None;
                    gs.loose.push(LooseItem {
                        id,
                        x: lx,
                        y: ly,
                        z: 0.0,
                        vx: 0.0,
                        vy: 0.0,
                        vz: 0.0,
                        item: h,
                        thrown: false,
                        can_auto_catch: false,
                        owner: gs.players[pi].id,
                        age: 0.0,
                        portal_cd: 0.0,
                    });
                    gs.emit(EventKind::Drop, lx, ly, h.kind as i32);
                }
            } else {
                try_pickup_loose(gs, pi);
            }
        }
    }
}

fn try_pickup_loose(gs: &mut GameState, pi: usize) {
    let px = gs.players[pi].x;
    let py = gs.players[pi].y;
    let (dx, dy) = dir_vec(gs.players[pi].dir);
    let tx = px + dx * 0.55;
    let ty = py + dy * 0.55;

    let mut best_idx: Option<usize> = None;
    let mut best_d2 = 0.85 * 0.85;
    for (idx, li) in gs.loose.iter().enumerate() {
        if li.thrown {
            continue;
        }
        let d2_t = (li.x - tx) * (li.x - tx) + (li.y - ty) * (li.y - ty);
        let d2_p = (li.x - px) * (li.x - px) + (li.y - py) * (li.y - py);
        let d2 = d2_t.min(d2_p);
        if d2 < best_d2 {
            best_d2 = d2;
            best_idx = Some(idx);
        }
    }
    if let Some(idx) = best_idx {
        let li = gs.loose.remove(idx);
        gs.players[pi].held = Some(li.item);
        gs.emit(EventKind::Pickup, li.x, li.y, li.item.kind as i32);
    }
}

/// Attempts to broadcast a strip at TowerRadio.
/// Returns `true` if the strip was consumed and clearance succeeded, `false` otherwise.
pub fn try_broadcast_strip(gs: &mut GameState, strip: ItemKind, sx: f32, sy: f32) -> bool {
    let Some(recipe_id) = recipe_for_strip(strip) else {
        // Raw or burnt strip at TowerRadio -> Wrong clearance strip!
        gs.radio_alert = RadioAlert { code: 3, t: 2.0 };
        gs.combo_streak = 0;
        gs.emit(EventKind::ClearanceBad, sx, sy, 0);
        return false;
    };

    // Match active ticket with matching recipe: prefer lowest-remaining-time duplicate
    let mut matched_idx: Option<usize> = None;
    let mut best_time = f32::MAX;
    for (idx, tk) in gs.tickets.iter().enumerate() {
        if tk.recipe == recipe_id && tk.time_left < best_time {
            best_time = tk.time_left;
            matched_idx = Some(idx);
        }
    }

    let Some(t_idx) = matched_idx else {
        gs.radio_alert = RadioAlert { code: 3, t: 2.0 };
        gs.combo_streak = 0;
        gs.emit(EventKind::ClearanceBad, sx, sy, 0);
        return false;
    };

    let rec = get_recipe(recipe_id);

    // Check runway availability for TAKEOFF, LANDING, MAYDAY
    let mut chosen_runway: Option<usize> = None;
    if rec.needs_free_runway {
        let order_id = gs.tickets[t_idx].id;
        let preferred_rwy = gs
            .aircraft
            .iter()
            .find(|a| a.order_id == order_id)
            .map(|a| a.runway as usize);

        if let Some(pr) = preferred_rwy {
            if let Some(rwy) = gs.runways.get(pr) {
                if !rwy.occupied && !rwy.storm_blocked {
                    chosen_runway = Some(pr);
                }
            }
        }
        if chosen_runway.is_none() {
            for (ri, rwy) in gs.runways.iter().enumerate() {
                if !rwy.occupied && !rwy.storm_blocked {
                    chosen_runway = Some(ri);
                    break;
                }
            }
        }

        if chosen_runway.is_none() {
            // Runway blocked! Do NOT consume strip, do NOT reset combo!
            let any_occupied = gs.runways.iter().any(|r| r.occupied);
            gs.radio_alert = RadioAlert {
                code: if any_occupied { 1 } else { 2 },
                t: 2.2,
            };
            gs.emit(EventKind::RunwayBlocked, sx, sy, gs.radio_alert.code as i32);
            return false;
        }
    }

    // Clearance approved!
    let ticket = gs.tickets.remove(t_idx);

    // Compute score with CURRENT combo_streak BEFORE updating combo (Final Clearance Exception)
    let (total_pts, tip_pts) = compute_clearance_score(
        ticket.recipe,
        gs.combo_streak,
        ticket.time_left,
        ticket.max_time,
    );
    gs.score += total_pts;
    gs.stats.dispatched += 1;
    gs.stats.tips += tip_pts;

    if t_idx == 0 {
        gs.combo_streak += 1;
        if gs.combo_streak > gs.stats.max_combo {
            gs.stats.max_combo = gs.combo_streak;
        }
    } else {
        gs.combo_streak = 0;
    }

    gs.stats.stars = compute_stars(gs.score, gs.player_count, &gs.level.stars);

    // End PrepGrace on first clearance broadcast
    if gs.phase == GamePhase::PrepGrace {
        gs.phase = GamePhase::Playing;
    }

    // Clear any stale radio alert
    gs.radio_alert = RadioAlert::default();

    // Trigger live 3D aircraft clearance behavior!
    let rwy_idx = chosen_runway.unwrap_or(0);
    let rwy_id = gs.runways[rwy_idx].id;
    let rwy_z = gs.runways[rwy_idx].z;

    if rec.occupies_runway {
        gs.runways[rwy_idx].occupied = true;
        gs.runways[rwy_idx].occupied_order = gs.next_occupied_seq;
        gs.next_occupied_seq += 1;
    }

    if let Some(ac) = gs.aircraft.iter_mut().find(|a| a.order_id == ticket.id) {
        ac.order_id = 0;
        ac.anim_t = 0.0;
        match ticket.recipe {
            0 => {
                // TAKEOFF -> takeoff_roll
                ac.kind = AircraftKind::TakeoffRoll;
                ac.runway = rwy_id;
                ac.z = rwy_z;
                ac.y = 0.15;
                ac.x = ac.x.max(0.5);
                ac.speed = 2.0;
            }
            1 | 3 => {
                // LANDING / MAYDAY -> landing_roll (occupies runway until GroundControl)
                ac.kind = AircraftKind::LandingRoll;
                ac.runway = rwy_id;
                ac.z = rwy_z;
                ac.speed = 5.5;
                ac.parked = false;
                ac.taxi_off = false;
            }
            _ => {
                // DIVERT -> divert_bank
                ac.kind = AircraftKind::DivertBank;
                ac.speed = 5.2;
            }
        }
    }

    gs.emit(EventKind::ClearanceOk, sx, sy, total_pts as i32);

    if gs.tickets.is_empty() {
        gs.spawn_timer = gs.spawn_timer.min(1.5);
    }

    true
}

fn update_stations(gs: &mut GameState, dt: f32) {
    let w = gs.level.width;
    let h = gs.level.height;
    let assist = gs.assist_mode;

    let mut ready_events: Vec<(f32, f32, i32)> = Vec::new();
    let mut warn_events: Vec<(f32, f32, i32)> = Vec::new();
    let mut ignite_events: Vec<(f32, f32, i32)> = Vec::new();
    let mut spread_targets: Vec<usize> = Vec::new();

    for idx in 0..gs.stations.len() {
        let tk = gs.level.tiles[idx];
        let sx = gs.stations[idx].x as f32 + 0.5;
        let sy = gs.stations[idx].y as f32 + 0.5;

        // Fire spread logic
        if gs.stations[idx].fire > 0.0 {
            gs.stations[idx].state = StationState::Burning;
            if !assist {
                gs.stations[idx].fire_spread_t -= dt;
                if gs.stations[idx].fire_spread_t <= 0.0 {
                    gs.stations[idx].fire_spread_t = FIRE_SPREAD_INTERVAL;
                    let cx = gs.stations[idx].x as i32;
                    let cy = gs.stations[idx].y as i32;
                    let neighbors = [(0, -1), (1, 0), (0, 1), (-1, 0)];
                    for (dx, dy) in neighbors {
                        let nx = cx + dx;
                        let ny = cy + dy;
                        if nx >= 0 && ny >= 0 && nx < w as i32 && ny < h as i32 {
                            let nidx = ny as usize * w + nx as usize;
                            if gs.level.tiles[nidx].is_flammable_surface()
                                && gs.stations[nidx].fire <= 0.0
                            {
                                spread_targets.push(nidx);
                                break;
                            }
                        }
                    }
                }
            }
            continue;
        }

        // Passive timed burnable consoles: RadarConsole (7.0s) & DivertConsole (6.5s)
        if tk == TileKind::RadarConsole || tk == TileKind::DivertConsole {
            let (proc_time, ready_out) = if tk == TileKind::RadarConsole {
                (RADAR_PROCESS_TIME, ItemKind::StripRadar)
            } else {
                (DIVERT_PROCESS_TIME, ItemKind::StripDiverted)
            };

            if let Some(it) = gs.stations[idx].item {
                if matches!(it.kind, ItemKind::StripRaw | ItemKind::StripCleared) {
                    gs.stations[idx].state = StationState::Working;
                    gs.stations[idx].progress += dt / proc_time;
                    if gs.stations[idx].progress >= 1.0 {
                        gs.stations[idx].progress = 1.0;
                        gs.stations[idx].item = Some(Item::simple(ready_out));
                        gs.stations[idx].state = StationState::Ready;
                        gs.stations[idx].overcook = 0.0;
                        gs.stations[idx].warn_beep_t = 0.0;
                        ready_events.push((sx, sy, ready_out as i32));
                    }
                } else if it.kind == ready_out {
                    if assist {
                        gs.stations[idx].state = StationState::Ready;
                        gs.stations[idx].overcook = 0.0;
                    } else {
                        gs.stations[idx].overcook += dt;
                        let oc = gs.stations[idx].overcook;
                        if oc >= OVERCOOK_IGNITE {
                            gs.stations[idx].item = Some(Item::simple(ItemKind::StripBurnt));
                            gs.stations[idx].fire = 1.0;
                            gs.stations[idx].fire_spread_t = FIRE_SPREAD_INTERVAL;
                            gs.stations[idx].state = StationState::Burning;
                            ignite_events.push((sx, sy, 1));
                        } else if oc >= OVERCOOK_WARN_FAST {
                            gs.stations[idx].state = StationState::WarnFast;
                            gs.stations[idx].warn_beep_t += dt;
                            if gs.stations[idx].warn_beep_t >= 0.25 {
                                gs.stations[idx].warn_beep_t -= 0.25;
                                warn_events.push((sx, sy, 2));
                            }
                        } else if oc >= OVERCOOK_WARN_SLOW {
                            gs.stations[idx].state = StationState::WarnSlow;
                            gs.stations[idx].warn_beep_t += dt;
                            if gs.stations[idx].warn_beep_t >= 1.0 {
                                gs.stations[idx].warn_beep_t -= 1.0;
                                warn_events.push((sx, sy, 1));
                            }
                        } else {
                            gs.stations[idx].state = StationState::Ready;
                        }
                    }
                }
            }
        }
    }

    for nidx in spread_targets {
        if gs.stations[nidx].fire <= 0.0 {
            gs.stations[nidx].fire = 1.0;
            gs.stations[nidx].fire_spread_t = FIRE_SPREAD_INTERVAL;
            gs.stations[nidx].state = StationState::Burning;
            let sx = gs.stations[nidx].x as f32 + 0.5;
            let sy = gs.stations[nidx].y as f32 + 0.5;
            ignite_events.push((sx, sy, 2));
        }
    }

    for (x, y, v) in ready_events {
        gs.emit(EventKind::ItemReady, x, y, v);
    }
    for (x, y, v) in warn_events {
        gs.emit(EventKind::WarnBeep, x, y, v);
    }
    for (x, y, v) in ignite_events {
        gs.emit(EventKind::Ignite, x, y, v);
    }
}

fn update_sparks(gs: &mut GameState, dt: f32) {
    if !gs.level.spark.enabled || gs.assist_mode || gs.phase != GamePhase::Playing {
        gs.spark.active = false;
        gs.spark.t = 0.0;
        return;
    }

    if gs.spark.active {
        gs.spark.t -= dt;
        if gs.spark.t <= 0.0 {
            let idx = gs.spark.y * gs.level.width + gs.spark.x;
            if idx < gs.stations.len() && gs.stations[idx].fire <= 0.0 {
                gs.stations[idx].fire = 1.0;
                gs.stations[idx].fire_spread_t = FIRE_SPREAD_INTERVAL;
                gs.stations[idx].state = StationState::Burning;
                let sx = gs.spark.x as f32 + 0.5;
                let sy = gs.spark.y as f32 + 0.5;
                gs.emit(EventKind::Ignite, sx, sy, 3);
            }
            gs.spark.active = false;
            gs.spark.t = 0.0;
            gs.spark.timer = gs.level.spark.interval;
        }
    } else {
        gs.spark.timer -= dt;
        if gs.spark.timer <= 0.0 {
            let mut candidates: Vec<(usize, usize)> = Vec::new();
            for st in gs.stations.iter() {
                let tk = gs.level.tiles[st.y * gs.level.width + st.x];
                if tk.is_flammable_surface() && st.fire <= 0.0 {
                    candidates.push((st.x, st.y));
                }
            }
            if !candidates.is_empty() {
                let pick = (gs.next_rand() as usize) % candidates.len();
                let (cx, cy) = candidates[pick];
                gs.spark.active = true;
                gs.spark.x = cx;
                gs.spark.y = cy;
                gs.spark.t = gs.level.spark.warn_secs;
                gs.emit(EventKind::WarnBeep, cx as f32 + 0.5, cy as f32 + 0.5, 3);
            } else {
                gs.spark.timer = 6.0;
            }
        }
    }
}

fn update_storm(gs: &mut GameState, dt: f32) {
    if !gs.level.storm.enabled || gs.phase != GamePhase::Playing {
        return;
    }

    if gs.storm.active {
        gs.storm.timer -= dt;
        let dur = gs.level.storm.duration.max(1.0);
        let elapsed = (dur - gs.storm.timer).clamp(0.0, dur);
        let frac = elapsed / dur;
        let w = gs.level.width as f32;
        gs.storm.x = -3.0 + (w + 6.0) * frac;

        // Smooth intensity ramp in/out
        let ramp_in = (elapsed / 1.5).clamp(0.0, 1.0);
        let ramp_out = (gs.storm.timer / 1.5).clamp(0.0, 1.0);
        gs.storm.intensity = ramp_in.min(ramp_out);

        if gs.storm.timer <= 0.0 {
            let rwy_idx = gs.storm.runway as usize;
            if let Some(rwy) = gs.runways.get_mut(rwy_idx) {
                rwy.storm_blocked = false;
            }
            gs.storm.active = false;
            gs.storm.intensity = 0.0;
            gs.storm.cooldown = gs.level.storm.interval;
        }
    } else {
        gs.storm.cooldown -= dt;
        if gs.storm.cooldown <= 0.0 {
            let rwy_idx = (gs.next_rand() as usize) % gs.runways.len().max(1);
            let rwy_z = gs.runways[rwy_idx].z;
            gs.runways[rwy_idx].storm_blocked = true;
            gs.storm.active = true;
            gs.storm.runway = gs.runways[rwy_idx].id;
            gs.storm.x = -3.0;
            gs.storm.z = rwy_z;
            gs.storm.intensity = 0.2;
            gs.storm.timer = gs.level.storm.duration;
            let cx = gs.level.width as f32 * 0.5;
            gs.emit(EventKind::StormStart, cx, 0.0, gs.storm.runway as i32);
        }
    }
}

fn update_tcas(gs: &mut GameState, dt: f32) {
    if gs.tcas.resolved_timer > 0.0 {
        gs.tcas.resolved_timer = (gs.tcas.resolved_timer - dt).max(0.0);
    }

    if !gs.level.tcas.enabled || gs.phase != GamePhase::Playing {
        return;
    }

    let cx = gs.level.width as f32 * 0.5;
    let cy = 4.2;
    let cz = -4.6;

    if gs.tcas.active {
        gs.tcas.time_left -= dt;
        let frac = 1.0 - (gs.tcas.time_left / gs.tcas.max_time.max(1.0)).clamp(0.0, 1.0);

        let x1 = (cx - 11.0) + 10.2 * frac;
        let x2 = (cx + 11.0) - 10.2 * frac;
        gs.tcas.x1 = x1;
        gs.tcas.y1 = cy;
        gs.tcas.z1 = cz;
        gs.tcas.x2 = x2;
        gs.tcas.y2 = cy;
        gs.tcas.z2 = cz;

        for ac in gs.aircraft.iter_mut() {
            if ac.kind == AircraftKind::TcasA && ac.tcas_evade == 0 {
                ac.x = x1;
                ac.y = cy;
                ac.z = cz;
                ac.yaw = 0.0;
                ac.pitch = 0.0;
                ac.roll = 0.0;
            } else if ac.kind == AircraftKind::TcasB && ac.tcas_evade == 0 {
                ac.x = x2;
                ac.y = cy;
                ac.z = cz;
                ac.yaw = PI;
                ac.pitch = 0.0;
                ac.roll = 0.0;
            }
        }

        if gs.tcas.time_left <= 0.0 {
            // TCAS Failed!
            gs.tcas.active = false;
            gs.tcas.time_left = 0.0;
            gs.tcas.progress = 0.0;
            gs.tcas.cooldown = gs.level.tcas.interval;

            gs.score = gs.score.saturating_sub(TCAS_FAIL_PENALTY);
            gs.combo_streak = 0;
            gs.stats.failed += 1;
            gs.stats.stars = compute_stars(gs.score, gs.player_count, &gs.level.stars);

            for ac in gs.aircraft.iter_mut() {
                if (ac.kind == AircraftKind::TcasA || ac.kind == AircraftKind::TcasB)
                    && ac.tcas_evade == 0
                {
                    ac.tcas_evade = 2;
                }
            }
            // Reset TcasConsole progress
            for st in gs.stations.iter_mut() {
                if gs.level.tiles[st.y * gs.level.width + st.x] == TileKind::TcasConsole {
                    st.progress = 0.0;
                    if st.fire <= 0.0 {
                        st.state = StationState::Idle;
                    }
                }
            }

            gs.emit(EventKind::TcasFail, cx, 0.0, TCAS_FAIL_PENALTY as i32);
        }
    } else {
        gs.tcas.cooldown -= dt;
        if gs.tcas.cooldown <= 0.0 {
            let max_time = if gs.assist_mode {
                22.0
            } else {
                gs.level.tcas.duration
            };
            gs.tcas.active = true;
            gs.tcas.max_time = max_time;
            gs.tcas.time_left = max_time;
            gs.tcas.progress = 0.0;
            gs.tcas.resolved_timer = 0.0;
            gs.tcas.x1 = cx - 11.0;
            gs.tcas.y1 = cy;
            gs.tcas.z1 = cz;
            gs.tcas.x2 = cx + 11.0;
            gs.tcas.y2 = cy;
            gs.tcas.z2 = cz;

            let id_a = gs.next_aircraft_id;
            gs.next_aircraft_id += 1;
            let cs_a = generate_callsign(gs);
            gs.aircraft.push(Aircraft {
                id: id_a,
                callsign: cs_a,
                kind: AircraftKind::TcasA,
                x: cx - 11.0,
                y: cy,
                z: cz,
                yaw: 0.0,
                pitch: 0.0,
                roll: 0.0,
                runway: 0,
                smoking: false,
                order_id: 0,
                speed: 4.0,
                anim_t: 0.0,
                parked: false,
                taxi_off: false,
                tcas_evade: 0,
            });

            let id_b = gs.next_aircraft_id;
            gs.next_aircraft_id += 1;
            let cs_b = generate_callsign(gs);
            gs.aircraft.push(Aircraft {
                id: id_b,
                callsign: cs_b,
                kind: AircraftKind::TcasB,
                x: cx + 11.0,
                y: cy,
                z: cz,
                yaw: PI,
                pitch: 0.0,
                roll: 0.0,
                runway: 0,
                smoking: false,
                order_id: 0,
                speed: 4.0,
                anim_t: 0.0,
                parked: false,
                taxi_off: false,
                tcas_evade: 0,
            });

            gs.emit(EventKind::TcasWarn, cx, 0.0, 1);
        }
    }
}

fn resolve_tcas(gs: &mut GameState, sx: f32, sy: f32) {
    gs.tcas.active = false;
    gs.tcas.progress = 0.0;
    gs.tcas.time_left = 0.0;
    gs.tcas.resolved_timer = 2.5;
    gs.tcas.cooldown = gs.level.tcas.interval;

    gs.score += TCAS_BONUS_SCORE;
    gs.stats.tcas_saved += 1;
    gs.stats.stars = compute_stars(gs.score, gs.player_count, &gs.level.stars);

    for ac in gs.aircraft.iter_mut() {
        if ac.kind == AircraftKind::TcasA && ac.tcas_evade == 0 {
            ac.tcas_evade = 1; // Pitch UP & bank away
        } else if ac.kind == AircraftKind::TcasB && ac.tcas_evade == 0 {
            ac.tcas_evade = -1; // Pitch DOWN & bank away
        }
    }

    gs.emit(EventKind::TcasResolved, sx, sy, TCAS_BONUS_SCORE as i32);
}

fn update_tickets_and_timer(gs: &mut GameState, dt: f32) {
    if gs.phase != GamePhase::Playing {
        return;
    }

    gs.time_left = (gs.time_left - dt).max(0.0);

    // Final 10s countdown ticks
    if gs.time_left <= 10.0 && gs.time_left > 0.0 {
        let sec = gs.time_left.ceil() as i32;
        if sec < gs.last_countdown_sec && sec >= 1 {
            gs.last_countdown_sec = sec;
            gs.emit(EventKind::CountdownTick, 0.0, 0.0, sec);
        }
    }

    // Ticket patience timers
    let mut expired_events: Vec<u32> = Vec::new();
    for tk in gs.tickets.iter_mut() {
        tk.time_left -= dt;
        if tk.time_left <= 0.0 {
            tk.time_left = tk.max_time;
            tk.expired_once = true;
            expired_events.push(tk.id);
        }
    }
    for tid in expired_events {
        gs.score = gs.score.saturating_sub(10);
        gs.combo_streak = 0;
        gs.stats.failed += 1;
        gs.stats.stars = compute_stars(gs.score, gs.player_count, &gs.level.stars);
        gs.emit(EventKind::TicketExpire, 0.0, 0.0, tid as i32);
    }

    // Spawn new tickets when rail < 5
    if gs.tickets.len() < 5 {
        gs.spawn_timer -= dt;
        if gs.spawn_timer <= 0.0 {
            spawn_ticket(gs);
            gs.spawn_timer = scaled_spawn_interval(gs);
        }
    }

    // Round end
    if gs.time_left <= 0.0 {
        gs.phase = GamePhase::Ended;
        gs.stats.stars = compute_stars(gs.score, gs.player_count, &gs.level.stars);
        gs.emit(EventKind::RoundEnd, 0.0, 0.0, gs.score as i32);
    }
}

fn update_aircraft(gs: &mut GameState, dt: f32) {
    let w = gs.level.width as f32;
    let mut i = 0;
    while i < gs.aircraft.len() {
        let mut remove = false;
        let ac = &mut gs.aircraft[i];
        ac.anim_t += dt;

        match ac.kind {
            AircraftKind::TakeoffWait => {
                // Idle at runway threshold with subtle engine vibration
                ac.y = 0.15;
                ac.pitch = 0.0;
                ac.roll = 0.0;
            }

            AircraftKind::TakeoffRoll => {
                // Accelerate down runway, rotate & climb out!
                ac.speed = (ac.speed + 5.8 * dt).min(15.0);
                ac.x += ac.speed * dt;
                if ac.x > w * 0.42 {
                    ac.pitch = (ac.pitch + 0.55 * dt).min(0.42);
                    ac.y += (ac.speed * ac.pitch.sin()).max(1.2) * dt;
                }
                if ac.x > w + 12.0 || ac.y > 13.0 {
                    remove = true;
                }
            }

            AircraftKind::Approach => {
                // Descend smoothly on final approach, then hold short final until cleared
                if ac.x < 1.2 {
                    ac.x += 1.4 * dt;
                } else {
                    // Gentle holding glide near short final
                    ac.x = 1.2 + (ac.anim_t * 0.7).sin() * 0.35;
                }
                let target_y = 1.35 + (ac.anim_t * 1.1).sin() * 0.08;
                ac.y += (target_y - ac.y) * (dt * 0.9).min(1.0);
                ac.pitch = -0.10;
                ac.roll = (ac.anim_t * 0.9).sin() * 0.04;
            }

            AircraftKind::LandingRoll => {
                if ac.taxi_off {
                    // Cleared by GroundControl: turn toward taxiway & exit runway!
                    ac.speed = (ac.speed + 4.0 * dt).min(6.0);
                    ac.yaw += (0.45 - ac.yaw) * (dt * 3.0).min(1.0);
                    ac.x += ac.speed * ac.yaw.cos() * dt;
                    ac.z += ac.speed * ac.yaw.sin() * dt;
                    ac.y = 0.15;
                    ac.pitch = 0.0;
                    if ac.x > w + 7.0 || ac.z > 1.5 {
                        remove = true;
                    }
                } else if !ac.parked {
                    // Flare, touch down, roll out to stop on runway
                    let stop_x = w * 0.55;
                    if ac.y > 0.16 {
                        ac.x += ac.speed * dt;
                        ac.y = (ac.y - 1.9 * dt).max(0.15);
                        ac.pitch = if ac.y < 0.7 { 0.08 } else { -0.08 };
                    } else {
                        ac.y = 0.15;
                        ac.pitch = 0.0;
                        let rem = stop_x - ac.x;
                        if rem > 0.15 {
                            ac.speed = (rem * 1.4).clamp(1.2, 5.5);
                            ac.x += ac.speed * dt;
                        } else {
                            ac.speed = 0.0;
                            ac.parked = true;
                        }
                    }
                }
            }

            AircraftKind::DivertApproach => {
                if ac.x < 2.2 {
                    ac.x += 1.3 * dt;
                } else {
                    ac.x = 2.2 + (ac.anim_t * 0.6).sin() * 0.4;
                }
                ac.y = 3.4 + (ac.anim_t * 1.0).sin() * 0.12;
                ac.roll = (ac.anim_t * 1.3).sin() * 0.08;
            }

            AircraftKind::DivertBank => {
                // Bank sharply away & climb out to alternate airport!
                ac.speed = (ac.speed + 4.5 * dt).min(12.0);
                ac.roll += (0.65 - ac.roll) * (dt * 3.5).min(1.0);
                ac.yaw += (-0.65 - ac.yaw) * (dt * 2.2).min(1.0);
                ac.pitch += (0.28 - ac.pitch) * (dt * 2.5).min(1.0);
                ac.x += ac.speed * ac.yaw.cos() * dt;
                ac.z += ac.speed * ac.yaw.sin() * dt;
                ac.y += ac.speed * 0.35 * dt;
                if ac.x > w + 12.0 || ac.z < -18.0 || ac.y > 14.0 {
                    remove = true;
                }
            }

            AircraftKind::MaydayApproach => {
                if ac.x < 1.5 {
                    ac.x += 1.6 * dt;
                } else {
                    ac.x = 1.5 + (ac.anim_t * 1.1).sin() * 0.4;
                }
                let target_y = 1.65 + (ac.anim_t * 1.8).sin() * 0.15;
                ac.y += (target_y - ac.y) * (dt * 1.1).min(1.0);
                ac.pitch = -0.14;
                ac.roll = (ac.anim_t * 3.2).sin() * 0.16;
            }

            AircraftKind::TcasA | AircraftKind::TcasB => {
                if ac.tcas_evade == 1 {
                    // Resolved A: pitch UP steeply & bank North away
                    ac.pitch = (ac.pitch + 0.9 * dt).min(0.48);
                    ac.roll = (ac.roll + 0.8 * dt).min(0.45);
                    ac.x += 7.5 * dt;
                    ac.y += 3.8 * dt;
                    ac.z -= 2.2 * dt;
                    if ac.x > w + 12.0 || ac.y > 14.0 {
                        remove = true;
                    }
                } else if ac.tcas_evade == -1 {
                    // Resolved B: pitch DOWN & bank away
                    ac.pitch = (ac.pitch - 0.8 * dt).max(-0.36);
                    ac.roll = (ac.roll - 0.8 * dt).max(-0.45);
                    ac.x -= 7.5 * dt;
                    ac.y = (ac.y - 1.6 * dt).max(1.2);
                    ac.z -= 2.0 * dt;
                    if ac.x < -12.0 {
                        remove = true;
                    }
                } else if ac.tcas_evade == 2 {
                    // Failed TCAS: violent veer off
                    let dir = if ac.kind == AircraftKind::TcasA { 1.0 } else { -1.0 };
                    ac.roll = dir * 0.85;
                    ac.x += dir * 9.0 * dt;
                    ac.z -= dir * 4.5 * dt;
                    ac.y += 1.5 * dt;
                    if ac.x > w + 12.0 || ac.x < -12.0 {
                        remove = true;
                    }
                }
            }
        }

        if remove {
            gs.aircraft.remove(i);
        } else {
            i += 1;
        }
    }
}
