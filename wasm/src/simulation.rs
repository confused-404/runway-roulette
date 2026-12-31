// RUNWAY RUSH — Core Fixed-Step Game Simulation
// Orders, Scoring, Stations, Active-Hold Work, Passive Burnables, Fire, Sparks, Trays, Solo Switch

use crate::levels::build_level;
use crate::physics::*;
use crate::recipes::*;
use crate::types::*;

const WORK_STARTUP_LAG: f32 = 0.15;
const PASSIVE_COOK_TIME: f32 = 10.0;
const OVERCOOK_WARN_SLOW: f32 = 5.0;
const OVERCOOK_WARN_FAST: f32 = 10.0;
const OVERCOOK_WARN_FRANTIC: f32 = 15.0;
const OVERCOOK_IGNITE: f32 = 18.0;
const FIRE_SPREAD_INTERVAL: f32 = 6.0;
const DIRTY_TRAY_DELAY: f32 = 4.0;
const EXTINGUISH_RANGE: f32 = 2.2;
const EXTINGUISH_COS_HALF: f32 = 0.9063; // cos(25 deg) -> 50 deg total cone
const EXTINGUISH_RATE: f32 = 0.4; // 2.5s to douse 1.0 fire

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

    // Place initial items (Clean Trays, Fire Extinguishers)
    let mut extinguisher_home = None;
    for init in level.initial_items.iter() {
        if init.x < level.width && init.y < level.height {
            let idx = init.y * level.width + init.x;
            stations[idx].item = Some(init.item);
            if init.item.kind == ItemKind::FireExtinguisher && extinguisher_home.is_none() {
                extinguisher_home = Some((init.x, init.y));
            }
        }
    }

    // Place initial dirty trays (e.g. Level 7 starts with 2 dirty trays in TrayReturn)
    if level.initial_dirty_trays > 0 {
        for st in stations.iter_mut() {
            if level.tiles[st.y * level.width + st.x] == TileKind::TrayReturn {
                st.stack = level.initial_dirty_trays;
                break;
            }
        }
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
        players,
        inputs: [PlayerInput::default(); 5],
        stations,
        loose: Vec::new(),
        platforms,
        tickets: Vec::new(),
        planes: Vec::new(),
        events: Vec::new(),
        dirty_tray_queue: Vec::new(),
        extinguisher_home,
        next_loose_id: 1,
        next_ticket_id: 1,
        next_plane_id: 1,
        opening_idx: 0,
        spawn_timer: 14.0,
        last_countdown_sec: 11,
        rng_state: seed,
    };

    gs.spawn_timer = scaled_spawn_interval(&gs);

    // Spawn 2 initial tickets immediately at t = 0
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

fn spawn_ticket(gs: &mut GameState) {
    if gs.tickets.len() >= 5 || gs.level.recipes.is_empty() {
        return;
    }
    let recipe_id = if gs.opening_idx < gs.level.opening_recipes.len() {
        let r = gs.level.opening_recipes[gs.opening_idx];
        gs.opening_idx += 1;
        r
    } else {
        let idx = (gs.next_rand() as usize) % gs.level.recipes.len();
        gs.level.recipes[idx]
    };
    let rec = get_recipe(recipe_id);
    let max_time = rec.patience * if gs.assist_mode { 1.5 } else { 1.0 };
    let id = gs.next_ticket_id;
    gs.next_ticket_id += 1;
    gs.tickets.push(OrderTicket {
        id,
        recipe: recipe_id,
        time_left: max_time,
        max_time,
        expired_once: false,
    });
}

fn prep_duration(kind: ItemKind) -> Option<(f32, ItemKind)> {
    match kind {
        ItemKind::RawPlan => Some((2.5, ItemKind::ClearedPlan)),
        ItemKind::RawCargo => Some((3.0, ItemKind::InspectedCargo)),
        ItemKind::RawDeIce => Some((2.5, ItemKind::MixedDeIce)),
        _ => None,
    }
}

pub fn tick_game(gs: &mut GameState, raw_dt: f32) {
    let dt = raw_dt.clamp(0.0, 0.05);
    gs.events.clear();
    gs.tick = gs.tick.wrapping_add(1);

    if gs.phase == GamePhase::Ended {
        update_planes(gs, dt);
        return;
    }

    // 1. Handle 1P Solo avatar switch (BTN_SWITCH rising edge on input 0)
    if gs.player_count == 1 {
        let inp0 = gs.inputs[0];
        let cur_idx = gs.active_solo_idx as usize;
        let switch_pressed =
            (inp0.buttons & BTN_SWITCH) != 0 && (gs.players[cur_idx].prev_buttons & BTN_SWITCH) == 0;
        if switch_pressed {
            // If current avatar is actively working, keep it auto-working at 0.7x speed!
            if gs.players[cur_idx].working {
                gs.players[cur_idx].auto_working = true;
                gs.players[cur_idx].auto_work_tx = gs.players[cur_idx].tx;
                gs.players[cur_idx].auto_work_ty = gs.players[cur_idx].ty;
            }
            gs.active_solo_idx = 1 - gs.active_solo_idx;
            let new_idx = gs.active_solo_idx as usize;
            gs.players[new_idx].auto_working = false;
            // Prevent stale rising edge on newly focused avatar
            gs.players[new_idx].prev_buttons = inp0.buttons;
        }
    }

    // Map inputs to avatars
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

    // 2. Platforms & Wind
    update_platforms(gs, dt);
    update_wind(gs, dt);

    // 3. Player actions (PICKUP, THROW, WORK, EXTINGUISHER) before movement lock
    handle_player_interactions(gs, dt, &active_inputs);

    // 4. Player movement, collision, portals & void falls
    update_players_physics(gs, dt, &active_inputs);

    // Save prev_buttons for next tick's rising-edge detection
    for i in 0..gs.players.len() {
        gs.players[i].prev_buttons = active_inputs[i].2;
    }

    // 5. Loose / thrown items
    update_loose_items(gs, dt);

    // 6. Stations (passive cooking, overcook warnings, ignition, fire spread)
    update_stations(gs, dt);

    // 7. Dirty tray return queue (4.0s after dispatch)
    update_dirty_tray_queue(gs, dt);

    // 8. Electrical spark hazard (Level 7)
    update_sparks(gs, dt);

    // 9. Departure tickets & round timer
    update_tickets_and_timer(gs, dt);

    // 10. Background runway plane takeoffs
    update_planes(gs, dt);
}

fn handle_player_interactions(gs: &mut GameState, dt: f32, active_inputs: &[(f32, f32, u32)]) {
    let n = gs.players.len();

    // First handle rising-edge PICKUP (including Dash-Drop) and rising-edge ACTION (Throw)
    for i in 0..n {
        if gs.players[i].respawn_t > 0.0 {
            continue;
        }
        let buttons = active_inputs[i].2;
        let prev = gs.players[i].prev_buttons;
        let pickup_edge = (buttons & BTN_PICKUP) != 0 && (prev & BTN_PICKUP) == 0;
        let action_edge = (buttons & BTN_ACTION) != 0 && (prev & BTN_ACTION) == 0;

        if pickup_edge {
            // Check Dash-Drop momentum tech first!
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

    // Active-hold work (PrepDesk, TrayReset) and Fire Extinguisher spray
    // Collect active work contributions per station tile: (idx, weight)
    let mut work_contrib: Vec<(usize, f32, bool)> = Vec::new(); // (tile_idx, is_auto_weight, is_manual)
    let mut manual_counts = vec![0u8; gs.stations.len()];
    let mut auto_counts = vec![0u8; gs.stations.len()];

    for i in 0..n {
        if gs.players[i].respawn_t > 0.0 {
            gs.players[i].working = false;
            gs.players[i].spraying = false;
            continue;
        }
        let (mx, my, buttons) = active_inputs[i];
        let action_held = (buttons & BTN_ACTION) != 0;

        // Fire Extinguisher spray
        if action_held
            && matches!(
                gs.players[i].held,
                Some(Item {
                    kind: ItemKind::FireExtinguisher,
                    ..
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

        // Check manual hold work at targeted station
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
            // 1P Solo unattended avatar continues working at 0.7x speed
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
        if mc == 0 && ac == 0 {
            if gs.stations[idx].state == StationState::Working {
                let tk = gs.level.tiles[idx];
                if tk == TileKind::PrepDesk || tk == TileKind::TrayReset {
                    gs.stations[idx].state = StationState::Idle;
                }
            }
            continue;
        }

        // Speed multiplier: 2+ manual workers = 1.6x, 1 manual + 1 auto = 1.6x, 1 manual = 1.0x, auto only = 0.7x
        let speed_mult = if mc >= 2 || (mc >= 1 && ac >= 1) {
            1.6
        } else if mc == 1 {
            1.0
        } else {
            0.7
        };

        let tk = gs.level.tiles[idx];
        let item_opt = gs.stations[idx].item;
        if let Some(item) = item_opt {
            let (dur, output) = match tk {
                TileKind::PrepDesk => match prep_duration(item.kind) {
                    Some((d, out)) => (d, Item::simple(out)),
                    None => continue,
                },
                TileKind::TrayReset if item.kind == ItemKind::DirtyTray => {
                    (2.5, Item::new(ItemKind::ClearanceTray, 0))
                }
                _ => continue,
            };

            gs.stations[idx].state = StationState::Working;
            gs.stations[idx].progress += (dt * speed_mult) / dur;
            if gs.stations[idx].progress >= 1.0 {
                gs.stations[idx].progress = 1.0;
                gs.stations[idx].item = Some(output);
                gs.stations[idx].state = StationState::Ready;
                let sx = gs.stations[idx].x as f32 + 0.5;
                let sy = gs.stations[idx].y as f32 + 0.5;
                gs.emit(EventKind::ItemReady, sx, sy, output.kind as i32);
                work_contrib.push((idx, 0.0, true));
            }
        }
    }

    // Clear auto_working for players whose station just finished
    for (done_idx, _, _) in work_contrib {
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
    match (tk, st.item) {
        (TileKind::PrepDesk, Some(it)) => prep_duration(it.kind).is_some(),
        (TileKind::TrayReset, Some(it)) => it.kind == ItemKind::DirtyTray,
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

fn handle_pickup_or_drop(gs: &mut GameState, pi: usize) {
    let tx = gs.players[pi].tx;
    let ty = gs.players[pi].ty;
    let idx = ty as usize * gs.level.width + tx as usize;
    let tk = gs.level.tiles[idx];
    let sx = tx as f32 + 0.5;
    let sy = ty as f32 + 0.5;

    // Cannot interact with a burning station
    if gs.stations[idx].fire > 0.0 {
        return;
    }

    let held = gs.players[pi].held;

    match tk {
        // Infinite Supply Depots
        TileKind::DepotPlan
        | TileKind::DepotFuel
        | TileKind::DepotCargo
        | TileKind::DepotDeIce
        | TileKind::DepotVip => {
            let supply = match tk {
                TileKind::DepotPlan => ItemKind::RawPlan,
                TileKind::DepotFuel => ItemKind::RawFuel,
                TileKind::DepotCargo => ItemKind::RawCargo,
                TileKind::DepotDeIce => ItemKind::RawDeIce,
                _ => ItemKind::VipPass,
            };
            if held.is_none() {
                gs.players[pi].held = Some(Item::simple(supply));
                gs.emit(EventKind::Pickup, sx, sy, supply as i32);
            } else if tk == TileKind::DepotVip {
                if let Some(mut tray) = held {
                    if tray.kind == ItemKind::ClearanceTray && (tray.mask & COMP_VIP) == 0 {
                        tray.mask |= COMP_VIP;
                        gs.players[pi].held = Some(tray);
                        gs.emit(EventKind::Pickup, sx, sy, ItemKind::VipPass as i32);
                    }
                }
            }
        }

        // Dispatch Hatch
        TileKind::Dispatch => {
            if let Some(tray) = held {
                if tray.kind == ItemKind::ClearanceTray && tray.mask != 0 {
                    try_dispatch_tray(gs, pi, tray.mask, sx, sy);
                }
            }
        }

        // Tray Return Chute
        TileKind::TrayReturn => {
            if held.is_none() && gs.stations[idx].stack > 0 {
                gs.stations[idx].stack -= 1;
                gs.players[pi].held = Some(Item::simple(ItemKind::DirtyTray));
                gs.emit(EventKind::Pickup, sx, sy, ItemKind::DirtyTray as i32);
            }
        }

        // Reject Chute (Trash)
        TileKind::RejectChute => {
            if let Some(it) = held {
                match it.kind {
                    ItemKind::ClearanceTray => {
                        if it.mask != 0 {
                            gs.players[pi].held = Some(Item::new(ItemKind::ClearanceTray, 0));
                            gs.emit(EventKind::Drop, sx, sy, 0);
                        }
                    }
                    ItemKind::DirtyTray | ItemKind::FireExtinguisher => {
                        // Protect finite trays & extinguishers from deletion
                    }
                    _ => {
                        gs.players[pi].held = None;
                        gs.emit(EventKind::Drop, sx, sy, 0);
                    }
                }
            }
        }

        // Fuel Pump & De-Ice Boiler (Passive Burnables)
        TileKind::FuelPump | TileKind::DeIceBoiler => {
            let expected_in = if tk == TileKind::FuelPump {
                ItemKind::RawFuel
            } else {
                ItemKind::MixedDeIce
            };
            let ready_out = if tk == TileKind::FuelPump {
                ItemKind::PressurizedFuel
            } else {
                ItemKind::HotDeIce
            };

            match (held, gs.stations[idx].item) {
                (Some(h), None) if h.kind == expected_in => {
                    gs.players[pi].held = None;
                    gs.stations[idx].item = Some(h);
                    gs.stations[idx].progress = 0.0;
                    gs.stations[idx].overcook = 0.0;
                    gs.stations[idx].warn_beep_t = 0.0;
                    gs.stations[idx].state = StationState::Working;
                    gs.emit(EventKind::Drop, sx, sy, h.kind as i32);
                }
                (None, Some(st_it))
                    if st_it.kind == ready_out || st_it.kind == ItemKind::BurntWaste =>
                {
                    gs.players[pi].held = Some(st_it);
                    clear_station(&mut gs.stations[idx]);
                    gs.emit(EventKind::Pickup, sx, sy, st_it.kind as i32);
                }
                (Some(mut tray), Some(st_it))
                    if tray.kind == ItemKind::ClearanceTray && st_it.kind == ready_out =>
                {
                    let bit = ready_out.component_bit();
                    if (tray.mask & bit) == 0 {
                        tray.mask |= bit;
                        gs.players[pi].held = Some(tray);
                        clear_station(&mut gs.stations[idx]);
                        gs.emit(EventKind::Pickup, sx, sy, ready_out as i32);
                    }
                }
                _ => {}
            }
        }

        // Verification / Prep Desk
        TileKind::PrepDesk => match (held, gs.stations[idx].item) {
            (Some(h), None) if prep_duration(h.kind).is_some() => {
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
            (Some(mut tray), Some(st_it)) if tray.kind == ItemKind::ClearanceTray => {
                let bit = st_it.kind.component_bit();
                if bit != 0 && (tray.mask & bit) == 0 {
                    tray.mask |= bit;
                    gs.players[pi].held = Some(tray);
                    clear_station(&mut gs.stations[idx]);
                    gs.emit(EventKind::Pickup, sx, sy, st_it.kind as i32);
                }
            }
            _ => {}
        },

        // Tray Reset Terminal
        TileKind::TrayReset => match (held, gs.stations[idx].item) {
            (Some(h), None) if h.kind == ItemKind::DirtyTray => {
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

        // Counter (general surface + tray assembly)
        TileKind::Counter => match (held, gs.stations[idx].item) {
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
            (Some(h), Some(mut st_it)) => {
                // Combine ready component onto counter's ClearanceTray
                let h_bit = h.kind.component_bit();
                let s_bit = st_it.kind.component_bit();
                if st_it.kind == ItemKind::ClearanceTray && h_bit != 0 && (st_it.mask & h_bit) == 0 {
                    st_it.mask |= h_bit;
                    gs.stations[idx].item = Some(st_it);
                    gs.players[pi].held = None;
                    gs.emit(EventKind::Drop, sx, sy, h.kind as i32);
                } else if h.kind == ItemKind::ClearanceTray && s_bit != 0 && (h.mask & s_bit) == 0 {
                    let mut tray = h;
                    tray.mask |= s_bit;
                    gs.players[pi].held = Some(tray);
                    gs.stations[idx].item = None;
                    gs.emit(EventKind::Pickup, sx, sy, st_it.kind as i32);
                }
            }
            (None, None) => {
                // Also try picking up nearby loose floor item if counter is empty
                try_pickup_loose(gs, pi);
            }
        },

        // Walkable floor / void / wall -> floor drop or loose item pickup
        _ => {
            if let Some(h) = held {
                if tk.is_walkable() {
                    let (dx, dy) = dir_vec(gs.players[pi].dir);
                    let lx = (gs.players[pi].x + dx * 0.55).clamp(0.3, gs.level.width as f32 - 0.3);
                    let ly = (gs.players[pi].y + dy * 0.55).clamp(0.3, gs.level.height as f32 - 0.3);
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

fn clear_station(st: &mut Station) {
    st.item = None;
    st.progress = 0.0;
    st.overcook = 0.0;
    st.warn_beep_t = 0.0;
    st.state = StationState::Idle;
}

fn try_dispatch_tray(gs: &mut GameState, pi: usize, mask: u8, sx: f32, sy: f32) {
    // Duplicate matching: find matching ticket with lowest remaining time
    let mut best: Option<(usize, f32)> = None;
    for (i, t) in gs.tickets.iter().enumerate() {
        if get_recipe(t.recipe).mask == mask {
            match best {
                None => best = Some((i, t.time_left)),
                Some((_, best_time)) if t.time_left < best_time => best = Some((i, t.time_left)),
                _ => {}
            }
        }
    }

    if let Some((ticket_idx, _)) = best {
        let ticket = gs.tickets.remove(ticket_idx);
        // Final Dish Exception: score calculated BEFORE updating combo_streak
        let (points, tip) =
            compute_dispatch_score(ticket.recipe, gs.combo_streak, ticket.time_left, ticket.max_time);
        gs.score += points;
        gs.stats.tips += tip;
        gs.stats.dispatched += 1;

        if ticket_idx == 0 {
            gs.combo_streak += 1;
            if gs.combo_streak > gs.stats.max_combo {
                gs.stats.max_combo = gs.combo_streak;
            }
        } else {
            gs.combo_streak = 0;
        }

        // Consume tray & queue DirtyTray return after 4.0s
        gs.players[pi].held = None;
        gs.dirty_tray_queue.push(DIRTY_TRAY_DELAY);

        // Spawn background runway plane takeoff animation
        let plane_id = gs.next_plane_id;
        gs.next_plane_id += 1;
        gs.planes.push(PlaneAnim {
            id: plane_id,
            recipe: ticket.recipe,
            x: -2.0,
            z: 0.0,
            pitch: 0.0,
            progress: 0.0,
        });

        // End PrepGrace on first dispatch!
        if gs.phase == GamePhase::PrepGrace {
            gs.phase = GamePhase::Playing;
        }

        gs.emit(EventKind::DispatchOk, sx, sy, points as i32);
    } else {
        // Wrong delivery: 0 point penalty, tray NOT consumed, combo resets to 0
        gs.combo_streak = 0;
        gs.emit(EventKind::DispatchBad, sx, sy, 0);
    }
}

fn update_stations(gs: &mut GameState, dt: f32) {
    let w = gs.level.width;
    let h = gs.level.height;
    let assist = gs.assist_mode;
    let mut spread_targets: Vec<usize> = Vec::new();

    for idx in 0..gs.stations.len() {
        let tk = gs.level.tiles[idx];
        let sx = gs.stations[idx].x as f32 + 0.5;
        let sy = gs.stations[idx].y as f32 + 0.5;

        // Active fire spread every 6.0s (disabled in Assist Mode)
        if gs.stations[idx].fire > 0.0 {
            if !assist {
                gs.stations[idx].fire_spread_t -= dt;
                if gs.stations[idx].fire_spread_t <= 0.0 {
                    gs.stations[idx].fire_spread_t = FIRE_SPREAD_INTERVAL;
                    let x = gs.stations[idx].x as i32;
                    let y = gs.stations[idx].y as i32;
                    let dirs = [(0, -1), (1, 0), (0, 1), (-1, 0)];
                    let start = (gs.next_rand() as usize) % 4;
                    for k in 0..4 {
                        let (dx, dy) = dirs[(start + k) % 4];
                        let nx = x + dx;
                        let ny = y + dy;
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

        // Passive burnable stations: FuelPump & DeIceBoiler
        if tk != TileKind::FuelPump && tk != TileKind::DeIceBoiler {
            continue;
        }
        let Some(it) = gs.stations[idx].item else {
            continue;
        };

        let (raw_in, ready_out) = if tk == TileKind::FuelPump {
            (ItemKind::RawFuel, ItemKind::PressurizedFuel)
        } else {
            (ItemKind::MixedDeIce, ItemKind::HotDeIce)
        };

        if it.kind == raw_in {
            gs.stations[idx].state = StationState::Working;
            gs.stations[idx].progress += dt / PASSIVE_COOK_TIME;
            if gs.stations[idx].progress >= 1.0 {
                gs.stations[idx].progress = 1.0;
                gs.stations[idx].item = Some(Item::simple(ready_out));
                gs.stations[idx].state = StationState::Ready;
                gs.stations[idx].overcook = 0.0;
                gs.emit(EventKind::ItemReady, sx, sy, ready_out as i32);
            }
        } else if it.kind == ready_out {
            if assist {
                gs.stations[idx].state = StationState::Ready;
                gs.stations[idx].overcook = 0.0;
            } else {
                gs.stations[idx].overcook += dt;
                let oc = gs.stations[idx].overcook;
                if oc >= OVERCOOK_IGNITE {
                    gs.stations[idx].item = Some(Item::simple(ItemKind::BurntWaste));
                    gs.stations[idx].fire = 1.0;
                    gs.stations[idx].fire_spread_t = FIRE_SPREAD_INTERVAL;
                    gs.stations[idx].state = StationState::Burning;
                    gs.emit(EventKind::Ignite, sx, sy, 1);
                } else if oc >= OVERCOOK_WARN_FRANTIC {
                    gs.stations[idx].state = StationState::WarnFrantic;
                    gs.stations[idx].warn_beep_t += dt;
                    if gs.stations[idx].warn_beep_t >= 0.20 {
                        gs.stations[idx].warn_beep_t -= 0.20;
                        gs.emit(EventKind::WarnBeep, sx, sy, 3);
                    }
                } else if oc >= OVERCOOK_WARN_FAST {
                    gs.stations[idx].state = StationState::WarnFast;
                    gs.stations[idx].warn_beep_t += dt;
                    if gs.stations[idx].warn_beep_t >= 0.40 {
                        gs.stations[idx].warn_beep_t -= 0.40;
                        gs.emit(EventKind::WarnBeep, sx, sy, 2);
                    }
                } else if oc >= OVERCOOK_WARN_SLOW {
                    gs.stations[idx].state = StationState::WarnSlow;
                    gs.stations[idx].warn_beep_t += dt;
                    if gs.stations[idx].warn_beep_t >= 1.0 {
                        gs.stations[idx].warn_beep_t -= 1.0;
                        gs.emit(EventKind::WarnBeep, sx, sy, 1);
                    }
                } else {
                    gs.stations[idx].state = StationState::Ready;
                }
            }
        }
    }

    for nidx in spread_targets {
        gs.stations[nidx].fire = 1.0;
        gs.stations[nidx].fire_spread_t = FIRE_SPREAD_INTERVAL;
        gs.stations[nidx].state = StationState::Burning;
        let sx = gs.stations[nidx].x as f32 + 0.5;
        let sy = gs.stations[nidx].y as f32 + 0.5;
        gs.emit(EventKind::Ignite, sx, sy, 2);
    }
}

fn update_dirty_tray_queue(gs: &mut GameState, dt: f32) {
    let mut i = 0;
    let mut ready_count = 0u32;
    while i < gs.dirty_tray_queue.len() {
        gs.dirty_tray_queue[i] -= dt;
        if gs.dirty_tray_queue[i] <= 0.0 {
            gs.dirty_tray_queue.remove(i);
            ready_count += 1;
        } else {
            i += 1;
        }
    }
    for _ in 0..ready_count {
        return_tray_to_chute(gs);
    }
}

fn update_sparks(gs: &mut GameState, dt: f32) {
    if !gs.level.spark.enabled || gs.assist_mode || gs.phase != GamePhase::Playing {
        gs.spark.active = false;
        return;
    }

    if gs.spark.active {
        gs.spark.t -= dt;
        if gs.spark.t <= 0.0 {
            gs.spark.active = false;
            gs.spark.t = 0.0;
            let idx = gs.spark.y * gs.level.width + gs.spark.x;
            if gs.stations[idx].fire <= 0.0 {
                gs.stations[idx].fire = 1.0;
                gs.stations[idx].fire_spread_t = FIRE_SPREAD_INTERVAL;
                gs.stations[idx].state = StationState::Burning;
                gs.emit(
                    EventKind::Ignite,
                    gs.spark.x as f32 + 0.5,
                    gs.spark.y as f32 + 0.5,
                    3,
                );
            }
        }
    } else {
        gs.spark.timer -= dt;
        if gs.spark.timer <= 0.0 {
            gs.spark.timer = gs.level.spark.interval;
            // Pick a non-burning Counter tile
            let mut candidates: Vec<(usize, usize)> = Vec::new();
            for st in gs.stations.iter() {
                let idx = st.y * gs.level.width + st.x;
                if gs.level.tiles[idx] == TileKind::Counter && st.fire <= 0.0 {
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
                gs.emit(EventKind::WarnBeep, cx as f32 + 0.5, cy as f32 + 0.5, 4);
            }
        }
    }
}

fn update_tickets_and_timer(gs: &mut GameState, dt: f32) {
    if gs.phase != GamePhase::Playing {
        return;
    }

    // Round timer
    gs.time_left = (gs.time_left - dt).max(0.0);

    // Last 10s countdown ticks
    let sec_ceil = gs.time_left.ceil() as i32;
    if sec_ceil <= 10 && sec_ceil >= 1 && sec_ceil < gs.last_countdown_sec {
        gs.last_countdown_sec = sec_ceil;
        gs.emit(EventKind::CountdownTick, 0.0, 0.0, sec_ceil);
    }

    if gs.time_left <= 0.0 {
        gs.phase = GamePhase::Ended;
        gs.stats.stars = compute_stars(gs.score, gs.player_count, &gs.level.stars);
        gs.emit(EventKind::RoundEnd, 0.0, 0.0, gs.stats.stars as i32);
        return;
    }

    // Ticket patience countdown & expiry
    let mut expired_count = 0u32;
    for t in gs.tickets.iter_mut() {
        t.time_left -= dt;
        if t.time_left <= 0.0 {
            t.time_left = t.max_time;
            t.expired_once = true;
            expired_count += 1;
        }
    }
    for _ in 0..expired_count {
        gs.score = gs.score.saturating_sub(10);
        gs.combo_streak = 0;
        gs.stats.failed += 1;
        gs.emit(EventKind::TicketExpire, 0.0, 0.0, -10);
    }

    // Ticket spawning (max 5; stalls when full; 1.5s fast-refill when empty)
    if gs.tickets.len() < 5 {
        if gs.tickets.is_empty() && gs.spawn_timer > 1.5 {
            gs.spawn_timer = 1.5;
        }
        gs.spawn_timer -= dt;
        if gs.spawn_timer <= 0.0 {
            spawn_ticket(gs);
            gs.spawn_timer = scaled_spawn_interval(gs);
        }
    }

    // Live star count update
    gs.stats.stars = compute_stars(gs.score, gs.player_count, &gs.level.stars);
}

fn update_planes(gs: &mut GameState, dt: f32) {
    let end_x = gs.level.width as f32 + 6.0;
    let mut i = 0;
    while i < gs.planes.len() {
        gs.planes[i].progress += dt / 3.2;
        let p = gs.planes[i].progress;
        if p >= 1.0 {
            gs.planes.remove(i);
            continue;
        }
        // Smooth accelerating takeoff roll along runway
        let accel = p * p;
        gs.planes[i].x = -2.0 + (end_x + 2.0) * accel;
        if p > 0.45 {
            let climb = (p - 0.45) / 0.55;
            gs.planes[i].pitch = (climb * 0.45).min(0.32);
            gs.planes[i].z = climb * climb * 5.0;
        } else {
            gs.planes[i].pitch = 0.0;
            gs.planes[i].z = 0.0;
        }
        i += 1;
    }
}
