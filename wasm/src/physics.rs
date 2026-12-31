// RUNWAY RUSH — 2D Physics, Collisions, Dash, Throwing, Platforms, Wind & Portals

use crate::types::*;

pub const PLAYER_RADIUS: f32 = 0.34;
pub const MOVE_SPEED: f32 = 4.2;
pub const DASH_MULT: f32 = 2.6;
pub const DASH_DURATION: f32 = 0.14;
pub const DASH_COOLDOWN: f32 = 0.42;
pub const DASH_DROP_WINDOW: f32 = 0.12;
pub const KNOCKBACK_SPEED: f32 = 4.5;
pub const KNOCKBACK_DURATION: f32 = 0.15;
pub const CONVEYOR_SPEED: f32 = 1.1;
pub const THROW_SPEED: f32 = 8.5;
pub const THROW_VZ: f32 = 3.2;
pub const DASH_DROP_SPEED: f32 = 6.5;
pub const DASH_DROP_VZ: f32 = 2.0;
pub const GRAVITY: f32 = 14.0;
pub const AUTO_CATCH_RADIUS: f32 = 0.65;

#[inline]
pub fn dir_vec(dir: u8) -> (f32, f32) {
    match dir {
        DIR_N => (0.0, -1.0),
        DIR_E => (1.0, 0.0),
        DIR_S => (0.0, 1.0),
        DIR_W => (-1.0, 0.0),
        _ => (0.0, 0.0),
    }
}

#[inline]
pub fn vec_to_dir(dx: f32, dy: f32, fallback: u8) -> u8 {
    if dx * dx + dy * dy < 0.01 {
        return fallback;
    }
    if dx.abs() >= dy.abs() {
        if dx >= 0.0 { DIR_E } else { DIR_W }
    } else if dy >= 0.0 {
        DIR_S
    } else {
        DIR_N
    }
}

pub fn update_platforms(gs: &mut GameState, dt: f32) {
    let mut warn_events: Vec<(f32, f32, i32)> = Vec::new();
    for p in gs.platforms.iter_mut() {
        p.prev_x = p.x;
        p.prev_y = p.y;

        let half = (p.def.cycle_secs * 0.5).max(p.def.warn_secs + p.def.move_secs + 0.5);
        let full = half * 2.0;
        p.timer = (p.timer + dt) % full;

        let in_second_half = p.timer >= half;
        let local_t = if in_second_half { p.timer - half } else { p.timer };
        let rest_end = (half - p.def.warn_secs - p.def.move_secs).max(0.0);
        let warn_end = rest_end + p.def.warn_secs;

        let prev_state = p.state;
        if local_t < rest_end {
            p.state = 0;
            p.warn_t = 0.0;
            if in_second_half {
                p.x = p.def.x1;
                p.y = p.def.y1;
            } else {
                p.x = p.def.x0;
                p.y = p.def.y0;
            }
        } else if local_t < warn_end {
            p.state = 1;
            p.warn_t = (warn_end - local_t).max(0.0);
            if prev_state != 1 {
                warn_events.push((p.x + p.def.w * 0.5, p.y + p.def.h * 0.5, p.def.id as i32));
            }
            if in_second_half {
                p.x = p.def.x1;
                p.y = p.def.y1;
            } else {
                p.x = p.def.x0;
                p.y = p.def.y0;
            }
        } else {
            p.state = 2;
            p.warn_t = 0.0;
            let frac = ((local_t - warn_end) / p.def.move_secs.max(0.01)).clamp(0.0, 1.0);
            // Smoothstep easing for crisp airbridge slide
            let s = frac * frac * (3.0 - 2.0 * frac);
            if !in_second_half {
                p.x = p.def.x0 + (p.def.x1 - p.def.x0) * s;
                p.y = p.def.y0 + (p.def.y1 - p.def.y0) * s;
            } else {
                p.x = p.def.x1 + (p.def.x0 - p.def.x1) * s;
                p.y = p.def.y1 + (p.def.y0 - p.def.y1) * s;
            }
        }
    }

    for (wx, wy, id) in warn_events {
        gs.emit(EventKind::PlatformWarn, wx, wy, id);
    }

    // Carry players standing on moving platforms
    for i in 0..gs.players.len() {
        if gs.players[i].respawn_t > 0.0 {
            continue;
        }
        let px = gs.players[i].x;
        let py = gs.players[i].y;
        for plat in gs.platforms.iter() {
            let was_on = px >= plat.prev_x
                && px <= plat.prev_x + plat.def.w
                && py >= plat.prev_y
                && py <= plat.prev_y + plat.def.h;
            if was_on {
                gs.players[i].x += plat.x - plat.prev_x;
                gs.players[i].y += plat.y - plat.prev_y;
                break;
            }
        }
    }

    // Carry grounded loose items on moving platforms
    for li in gs.loose.iter_mut() {
        if li.thrown || li.z > 0.05 {
            continue;
        }
        for plat in gs.platforms.iter() {
            let was_on = li.x >= plat.prev_x
                && li.x <= plat.prev_x + plat.def.w
                && li.y >= plat.prev_y
                && li.y <= plat.prev_y + plat.def.h;
            if was_on {
                li.x += plat.x - plat.prev_x;
                li.y += plat.y - plat.prev_y;
                break;
            }
        }
    }
}

pub fn update_wind(gs: &mut GameState, dt: f32) {
    if !gs.level.wind.enabled || gs.phase != GamePhase::Playing {
        gs.wind.state = 0;
        gs.wind.t = 0.0;
        return;
    }

    let cfg = gs.level.wind;
    gs.wind.timer -= dt;
    match gs.wind.state {
        0 => {
            gs.wind.dx = 0.0;
            gs.wind.dy = 0.0;
            gs.wind.t = gs.wind.timer.max(0.0);
            if gs.wind.timer <= 0.0 {
                gs.wind.state = 1;
                gs.wind.timer = cfg.warn_secs;
                gs.wind.dx = cfg.dx;
                gs.wind.dy = cfg.dy;
                gs.wind.t = cfg.warn_secs;
                let cx = gs.level.width as f32 * 0.5;
                let cy = gs.level.height as f32 * 0.5;
                gs.emit(EventKind::WindWarn, cx, cy, 1);
            }
        }
        1 => {
            gs.wind.t = gs.wind.timer.max(0.0);
            if gs.wind.timer <= 0.0 {
                gs.wind.state = 2;
                gs.wind.timer = cfg.blow_secs;
                gs.wind.t = cfg.blow_secs;
            }
        }
        _ => {
            gs.wind.t = gs.wind.timer.max(0.0);
            if gs.wind.timer <= 0.0 {
                gs.wind.state = 0;
                gs.wind.timer = (cfg.interval - cfg.warn_secs - cfg.blow_secs).max(5.0);
                gs.wind.dx = 0.0;
                gs.wind.dy = 0.0;
                gs.wind.t = 0.0;
            }
        }
    }
}

pub fn is_supported(gs: &GameState, x: f32, y: f32) -> bool {
    let gx = x.floor() as i32;
    let gy = y.floor() as i32;
    if gs.tile_at(gx, gy) != TileKind::Void {
        return true;
    }
    for plat in gs.platforms.iter() {
        if plat.contains(x, y) {
            return true;
        }
    }
    false
}

pub fn return_tray_to_chute(gs: &mut GameState) {
    for st in gs.stations.iter_mut() {
        let tk = gs.level.tiles[st.y * gs.level.width + st.x];
        if tk == TileKind::TrayReturn {
            st.stack = (st.stack + 1).min(8);
            return;
        }
    }
}

pub fn return_extinguisher_home(gs: &mut GameState) {
    if let Some((hx, hy)) = gs.extinguisher_home {
        let idx = hy * gs.level.width + hx;
        if gs.stations[idx].item.is_none() {
            gs.stations[idx].item = Some(Item::simple(ItemKind::FireExtinguisher));
            return;
        }
    }
    // Fallback: spawn on first empty Counter
    for st in gs.stations.iter_mut() {
        let tk = gs.level.tiles[st.y * gs.level.width + st.x];
        if tk == TileKind::Counter && st.item.is_none() {
            st.item = Some(Item::simple(ItemKind::FireExtinguisher));
            return;
        }
    }
}

pub fn resolve_solid_tiles(gs: &GameState, x: &mut f32, y: &mut f32, r: f32) {
    let w = gs.level.width as f32;
    let h = gs.level.height as f32;
    *x = x.clamp(r, w - r);
    *y = y.clamp(r, h - r);

    let min_gx = ((*x - r).floor() as i32).max(0);
    let max_gx = ((*x + r).floor() as i32).min(gs.level.width as i32 - 1);
    let min_gy = ((*y - r).floor() as i32).max(0);
    let max_gy = ((*y + r).floor() as i32).min(gs.level.height as i32 - 1);

    for gy in min_gy..=max_gy {
        for gx in min_gx..=max_gx {
            let tk = gs.tile_at(gx, gy);
            if !tk.is_solid() {
                continue;
            }
            let closest_x = x.clamp(gx as f32, (gx + 1) as f32);
            let closest_y = y.clamp(gy as f32, (gy + 1) as f32);
            let dx = *x - closest_x;
            let dy = *y - closest_y;
            let dist_sq = dx * dx + dy * dy;
            if dist_sq < r * r {
                if dist_sq > 1e-6 {
                    let dist = dist_sq.sqrt();
                    let push = r - dist;
                    *x += (dx / dist) * push;
                    *y += (dy / dist) * push;
                } else {
                    // Center inside tile; push out toward nearest edge
                    let cx = gx as f32 + 0.5;
                    let cy = gy as f32 + 0.5;
                    let ox = *x - cx;
                    let oy = *y - cy;
                    if ox.abs() > oy.abs() {
                        *x = if ox >= 0.0 { gx as f32 + 1.0 + r } else { gx as f32 - r };
                    } else {
                        *y = if oy >= 0.0 { gy as f32 + 1.0 + r } else { gy as f32 - r };
                    }
                }
            }
        }
    }

    *x = x.clamp(r, w - r);
    *y = y.clamp(r, h - r);
}

pub fn update_player_target(gs: &GameState, p: &mut Player) {
    let (dx, dy) = dir_vec(p.dir);
    let px = p.x + dx * 0.75;
    let py = p.y + dy * 0.75;
    p.tx = (px.floor() as i32).clamp(0, gs.level.width as i32 - 1);
    p.ty = (py.floor() as i32).clamp(0, gs.level.height as i32 - 1);
}

pub fn update_players_physics(gs: &mut GameState, dt: f32, active_inputs: &[(f32, f32, u32)]) {
    let n = gs.players.len();
    let mut dash_events: Vec<(f32, f32, i32)> = Vec::new();
    let mut fall_events: Vec<(f32, f32, i32)> = Vec::new();
    let mut portal_events: Vec<(f32, f32, i32)> = Vec::new();
    let mut return_trays = 0u32;
    let mut return_ext = false;

    for i in 0..n {
        let (mx_raw, my_raw, buttons) = active_inputs[i];
        let p = &mut gs.players[i];

        if p.portal_cd > 0.0 {
            p.portal_cd = (p.portal_cd - dt).max(0.0);
        }
        if p.emote_t > 0.0 {
            p.emote_t = (p.emote_t - dt).max(0.0);
            if p.emote_t == 0.0 {
                p.emote = 0;
            }
        }
        if p.dash_cd > 0.0 {
            p.dash_cd = (p.dash_cd - dt).max(0.0);
        }
        if p.dash_drop_window > 0.0 {
            p.dash_drop_window = (p.dash_drop_window - dt).max(0.0);
        }

        // Handle respawn countdown
        if p.respawn_t > 0.0 {
            p.respawn_t = (p.respawn_t - dt).max(0.0);
            p.vx = 0.0;
            p.vy = 0.0;
            p.dashing = false;
            p.working = false;
            p.spraying = false;
            if p.respawn_t == 0.0 {
                p.x = p.spawn_x;
                p.y = p.spawn_y;
            }
            continue;
        }

        // Emote button (rising edge)
        let emote_pressed = (buttons & BTN_EMOTE) != 0 && (p.prev_buttons & BTN_EMOTE) == 0;
        if emote_pressed {
            p.emote = if p.emote == 0 || p.emote >= 4 { 1 } else { p.emote + 1 };
            p.emote_t = 2.0;
        }

        // Clamp input vector
        let mut mx = mx_raw;
        let mut my = my_raw;
        let mag = (mx * mx + my * my).sqrt();
        if mag > 1.0 {
            mx /= mag;
            my /= mag;
        }

        // If actively working at a station, movement is locked unless player moves away or releases ACTION
        if p.working {
            p.vx = 0.0;
            p.vy = 0.0;
            p.dashing = false;
            continue;
        }

        // Update cardinal facing from movement input
        if mag > 0.1 {
            p.dir = vec_to_dir(mx, my, p.dir);
        }

        // Dash trigger: rising edge, NO input buffering (only fires if dash_cd == 0)
        let dash_pressed = (buttons & BTN_DASH) != 0 && (p.prev_buttons & BTN_DASH) == 0;
        if dash_pressed && p.dash_cd <= 0.0 && !p.dashing {
            p.dashing = true;
            p.dash_t = DASH_DURATION;
            p.dash_cd = DASH_COOLDOWN;
            p.dash_drop_window = DASH_DROP_WINDOW;
            if mag > 0.1 {
                p.dash_dx = mx / mag;
                p.dash_dy = my / mag;
            } else {
                let (fdx, fdy) = dir_vec(p.dir);
                p.dash_dx = fdx;
                p.dash_dy = fdy;
            }
            dash_events.push((p.x, p.y, p.id as i32));
        }

        // Determine floor tile under player (borrow only gs.level, disjoint from gs.players)
        let gx = p.x.floor() as i32;
        let gy = p.y.floor() as i32;
        let tile_under = if gx < 0
            || gy < 0
            || gx >= gs.level.width as i32
            || gy >= gs.level.height as i32
        {
            TileKind::Wall
        } else {
            gs.level.tiles[gy as usize * gs.level.width + gx as usize]
        };

        // Compute velocity
        if p.kb_t > 0.0 {
            p.kb_t = (p.kb_t - dt).max(0.0);
            p.vx = p.kb_vx;
            p.vy = p.kb_vy;
            p.dashing = false;
        } else if p.dashing {
            p.dash_t = (p.dash_t - dt).max(0.0);
            p.vx = p.dash_dx * MOVE_SPEED * DASH_MULT;
            p.vy = p.dash_dy * MOVE_SPEED * DASH_MULT;
            if p.dash_t <= 0.0 {
                p.dashing = false;
            }
        } else {
            let target_vx = mx * MOVE_SPEED;
            let target_vy = my * MOVE_SPEED;
            if tile_under == TileKind::IceFloor {
                // Slippery ice: 35% accel, 20% decel friction
                let rate = if mag > 0.1 { 6.5 } else { 2.4 };
                let alpha = (rate * dt).min(1.0);
                p.vx += (target_vx - p.vx) * alpha;
                p.vy += (target_vy - p.vy) * alpha;
            } else {
                p.vx = target_vx;
                p.vy = target_vy;
            }
        }

        // Environmental pushes: Conveyor + Jet-Blast Crosswind
        let mut env_vx = 0.0;
        let mut env_vy = 0.0;
        if tile_under == TileKind::Conveyor {
            let cdir = gs.level.conveyor_dirs[gy as usize * gs.level.width + gx as usize];
            let (cdx, cdy) = dir_vec(cdir);
            env_vx += cdx * CONVEYOR_SPEED;
            env_vy += cdy * CONVEYOR_SPEED;
        }
        if gs.wind.state == 2 {
            env_vx += gs.wind.dx * gs.level.wind.speed;
            env_vy += gs.wind.dy * gs.level.wind.speed;
        }

        p.x += (p.vx + env_vx) * dt;
        p.y += (p.vy + env_vy) * dt;

        // Solid tile collision
        let mut px = p.x;
        let mut py = p.y;
        resolve_solid_tiles(gs, &mut px, &mut py, PLAYER_RADIUS);
        gs.players[i].x = px;
        gs.players[i].y = py;
    }

    // Solid Player-to-Player Collision & Dash Knockback
    let mut bump_events: Vec<(f32, f32, i32)> = Vec::new();
    let min_dist = PLAYER_RADIUS * 2.0;
    for i in 0..n {
        if gs.players[i].respawn_t > 0.0 {
            continue;
        }
        for j in (i + 1)..n {
            if gs.players[j].respawn_t > 0.0 {
                continue;
            }
            let dx = gs.players[j].x - gs.players[i].x;
            let dy = gs.players[j].y - gs.players[i].y;
            let dist_sq = dx * dx + dy * dy;
            if dist_sq < min_dist * min_dist {
                let dist = dist_sq.sqrt().max(1e-4);
                let nx = dx / dist;
                let ny = dy / dist;
                let overlap = (min_dist - dist) * 0.5;
                gs.players[i].x -= nx * overlap;
                gs.players[i].y -= ny * overlap;
                gs.players[j].x += nx * overlap;
                gs.players[j].y += ny * overlap;

                // Dash knockback
                if gs.players[i].dashing && gs.players[j].kb_t <= 0.0 {
                    gs.players[j].kb_vx = nx * KNOCKBACK_SPEED;
                    gs.players[j].kb_vy = ny * KNOCKBACK_SPEED;
                    gs.players[j].kb_t = KNOCKBACK_DURATION;
                    bump_events.push((
                        (gs.players[i].x + gs.players[j].x) * 0.5,
                        (gs.players[i].y + gs.players[j].y) * 0.5,
                        j as i32,
                    ));
                }
                if gs.players[j].dashing && gs.players[i].kb_t <= 0.0 {
                    gs.players[i].kb_vx = -nx * KNOCKBACK_SPEED;
                    gs.players[i].kb_vy = -ny * KNOCKBACK_SPEED;
                    gs.players[i].kb_t = KNOCKBACK_DURATION;
                    bump_events.push((
                        (gs.players[i].x + gs.players[j].x) * 0.5,
                        (gs.players[i].y + gs.players[j].y) * 0.5,
                        i as i32,
                    ));
                }
            }
        }
    }

    // Re-resolve solid tiles after player-player separation, check Portals & Void falls, update targets
    for i in 0..n {
        if gs.players[i].respawn_t > 0.0 {
            continue;
        }
        let mut px = gs.players[i].x;
        let mut py = gs.players[i].y;
        resolve_solid_tiles(gs, &mut px, &mut py, PLAYER_RADIUS);
        gs.players[i].x = px;
        gs.players[i].y = py;

        // Portal check
        if gs.players[i].portal_cd <= 0.0 {
            let mut dest: Option<(f32, f32)> = None;
            for pdef in gs.level.portals.iter() {
                let cx = pdef.x as f32 + 0.5;
                let cy = pdef.y as f32 + 0.5;
                let ddx = px - cx;
                let ddy = py - cy;
                if ddx * ddx + ddy * ddy < 0.38 * 0.38 {
                    // Find paired portal
                    if let Some(other) = gs
                        .level
                        .portals
                        .iter()
                        .find(|o| o.pair == pdef.pair && (o.x != pdef.x || o.y != pdef.y))
                    {
                        dest = Some((other.x as f32 + 0.5, other.y as f32 + 0.5));
                    }
                    break;
                }
            }
            if let Some((dx, dy)) = dest {
                gs.players[i].x = dx;
                gs.players[i].y = dy;
                gs.players[i].portal_cd = 0.65;
                portal_events.push((dx, dy, i as i32));
            }
        }

        // Void fall check
        if !is_supported(gs, gs.players[i].x, gs.players[i].y) {
            let fx = gs.players[i].x;
            let fy = gs.players[i].y;
            gs.players[i].respawn_t = if gs.assist_mode { 2.0 } else { 5.0 };
            gs.players[i].dashing = false;
            gs.players[i].working = false;
            gs.players[i].auto_working = false;
            if let Some(held) = gs.players[i].held.take() {
                match held.kind {
                    ItemKind::ClearanceTray | ItemKind::DirtyTray => return_trays += 1,
                    ItemKind::FireExtinguisher => return_ext = true,
                    _ => {}
                }
            }
            fall_events.push((fx, fy, i as i32));
            continue;
        }

        let mut p_copy = gs.players[i].clone();
        update_player_target(gs, &mut p_copy);
        gs.players[i].tx = p_copy.tx;
        gs.players[i].ty = p_copy.ty;
    }

    for (x, y, v) in dash_events {
        gs.emit(EventKind::Dash, x, y, v);
    }
    for (x, y, v) in bump_events {
        gs.emit(EventKind::DashBump, x, y, v);
    }
    for (x, y, v) in portal_events {
        gs.emit(EventKind::PortalWarp, x, y, v);
    }
    for (x, y, v) in fall_events {
        gs.emit(EventKind::FallVoid, x, y, v);
    }
    for _ in 0..return_trays {
        return_tray_to_chute(gs);
    }
    if return_ext {
        return_extinguisher_home(gs);
    }
}

pub fn update_loose_items(gs: &mut GameState, dt: f32) {
    let mut i = 0;
    while i < gs.loose.len() {
        let mut remove = false;
        let mut li = gs.loose[i].clone();
        li.age += dt;
        if li.portal_cd > 0.0 {
            li.portal_cd = (li.portal_cd - dt).max(0.0);
        }

        if li.thrown {
            let prev_x = li.x;
            let prev_y = li.y;
            li.x += li.vx * dt;
            li.y += li.vy * dt;
            li.vz -= GRAVITY * dt;
            li.z += li.vz * dt;

            // Wall or out-of-bounds bounce
            let gx = li.x.floor() as i32;
            let gy = li.y.floor() as i32;
            if gx < 0
                || gy < 0
                || gx >= gs.level.width as i32
                || gy >= gs.level.height as i32
                || gs.tile_at(gx, gy) == TileKind::Wall
            {
                li.x = prev_x;
                li.y = prev_y;
                li.vx = 0.0;
                li.vy = 0.0;
            }

            // Portal warp for thrown items
            if li.portal_cd <= 0.0 && li.z <= 1.35 {
                let mut warped: Option<(f32, f32)> = None;
                for pdef in gs.level.portals.iter() {
                    let cx = pdef.x as f32 + 0.5;
                    let cy = pdef.y as f32 + 0.5;
                    let ddx = li.x - cx;
                    let ddy = li.y - cy;
                    if ddx * ddx + ddy * ddy < 0.48 * 0.48 {
                        if let Some(other) = gs
                            .level
                            .portals
                            .iter()
                            .find(|o| o.pair == pdef.pair && (o.x != pdef.x || o.y != pdef.y))
                        {
                            warped = Some((other.x as f32 + 0.5, other.y as f32 + 0.5));
                        }
                        break;
                    }
                }
                if let Some((wx, wy)) = warped {
                    li.x = wx;
                    li.y = wy;
                    li.portal_cd = 0.40;
                    gs.emit(EventKind::PortalWarp, wx, wy, li.id as i32);
                }
            }

            // Auto-catch by empty-handed teammate
            if li.can_auto_catch {
                let mut caught_by: Option<usize> = None;
                for pi in 0..gs.players.len() {
                    let p = &gs.players[pi];
                    if p.respawn_t > 0.0 || p.held.is_some() {
                        continue;
                    }
                    if p.id == li.owner && li.age < 0.18 {
                        continue;
                    }
                    let ddx = p.x - li.x;
                    let ddy = p.y - li.y;
                    if ddx * ddx + ddy * ddy <= AUTO_CATCH_RADIUS * AUTO_CATCH_RADIUS {
                        caught_by = Some(pi);
                        break;
                    }
                }
                if let Some(pi) = caught_by {
                    gs.players[pi].held = Some(li.item);
                    let cx = gs.players[pi].x;
                    let cy = gs.players[pi].y;
                    gs.emit(EventKind::Catch, cx, cy, pi as i32);
                    remove = true;
                }
            }

            // Direct station drop-in when descending through counter height
            if !remove && li.vz <= 0.0 && li.z <= 0.85 {
                let sgx = li.x.floor() as i32;
                let sgy = li.y.floor() as i32;
                if sgx >= 0
                    && sgy >= 0
                    && sgx < gs.level.width as i32
                    && sgy < gs.level.height as i32
                {
                    let idx = sgy as usize * gs.level.width + sgx as usize;
                    let tk = gs.level.tiles[idx];
                    let burning = gs.stations[idx].fire > 0.0;
                    if !burning {
                        match tk {
                            TileKind::FuelPump
                                if li.item.kind == ItemKind::RawFuel
                                    && gs.stations[idx].item.is_none() =>
                            {
                                gs.stations[idx].item = Some(li.item);
                                gs.stations[idx].progress = 0.0;
                                gs.stations[idx].overcook = 0.0;
                                gs.stations[idx].state = StationState::Working;
                                gs.emit(EventKind::Drop, sgx as f32 + 0.5, sgy as f32 + 0.5, 0);
                                remove = true;
                            }
                            TileKind::DeIceBoiler
                                if li.item.kind == ItemKind::MixedDeIce
                                    && gs.stations[idx].item.is_none() =>
                            {
                                gs.stations[idx].item = Some(li.item);
                                gs.stations[idx].progress = 0.0;
                                gs.stations[idx].overcook = 0.0;
                                gs.stations[idx].state = StationState::Working;
                                gs.emit(EventKind::Drop, sgx as f32 + 0.5, sgy as f32 + 0.5, 0);
                                remove = true;
                            }
                            TileKind::PrepDesk
                                if matches!(
                                    li.item.kind,
                                    ItemKind::RawPlan | ItemKind::RawCargo | ItemKind::RawDeIce
                                ) && gs.stations[idx].item.is_none() =>
                            {
                                gs.stations[idx].item = Some(li.item);
                                gs.stations[idx].progress = 0.0;
                                gs.stations[idx].state = StationState::Idle;
                                gs.emit(EventKind::Drop, sgx as f32 + 0.5, sgy as f32 + 0.5, 0);
                                remove = true;
                            }
                            TileKind::Counter => {
                                if gs.stations[idx].item.is_none() {
                                    gs.stations[idx].item = Some(li.item);
                                    gs.emit(EventKind::Drop, sgx as f32 + 0.5, sgy as f32 + 0.5, 0);
                                    remove = true;
                                } else if let Some(ref mut tray) = gs.stations[idx].item {
                                    let bit = li.item.kind.component_bit();
                                    if tray.kind == ItemKind::ClearanceTray
                                        && bit != 0
                                        && (tray.mask & bit) == 0
                                    {
                                        tray.mask |= bit;
                                        gs.emit(
                                            EventKind::Drop,
                                            sgx as f32 + 0.5,
                                            sgy as f32 + 0.5,
                                            0,
                                        );
                                        remove = true;
                                    }
                                }
                            }
                            TileKind::RejectChute => {
                                if !matches!(
                                    li.item.kind,
                                    ItemKind::ClearanceTray
                                        | ItemKind::DirtyTray
                                        | ItemKind::FireExtinguisher
                                ) {
                                    gs.emit(
                                        EventKind::Drop,
                                        sgx as f32 + 0.5,
                                        sgy as f32 + 0.5,
                                        0,
                                    );
                                    remove = true;
                                }
                            }
                            _ => {}
                        }
                    }
                }
            }

            // Land on ground
            if !remove && li.z <= 0.0 {
                li.z = 0.0;
                li.vx = 0.0;
                li.vy = 0.0;
                li.vz = 0.0;
                li.thrown = false;
                li.can_auto_catch = false;
                if !is_supported(gs, li.x, li.y) {
                    match li.item.kind {
                        ItemKind::ClearanceTray | ItemKind::DirtyTray => return_tray_to_chute(gs),
                        ItemKind::FireExtinguisher => return_extinguisher_home(gs),
                        _ => {}
                    }
                    gs.emit(EventKind::FallVoid, li.x, li.y, -1);
                    remove = true;
                } else {
                    // If landed on a solid tile (e.g., occupied counter), nudge to nearest walkable neighbor or keep at edge
                    let mut lx = li.x;
                    let mut ly = li.y;
                    resolve_solid_tiles(gs, &mut lx, &mut ly, 0.22);
                    li.x = lx;
                    li.y = ly;
                    gs.emit(EventKind::Drop, li.x, li.y, 0);
                }
            }
        } else {
            // Grounded loose item: conveyor belt transport & void check
            let gx = li.x.floor() as i32;
            let gy = li.y.floor() as i32;
            let tk = gs.tile_at(gx, gy);
            if tk == TileKind::Conveyor {
                let cdir = gs.level.conveyor_dirs[gy as usize * gs.level.width + gx as usize];
                let (cdx, cdy) = dir_vec(cdir);
                li.x += cdx * CONVEYOR_SPEED * dt;
                li.y += cdy * CONVEYOR_SPEED * dt;
                let mut lx = li.x;
                let mut ly = li.y;
                resolve_solid_tiles(gs, &mut lx, &mut ly, 0.22);
                li.x = lx;
                li.y = ly;
            }
            if !is_supported(gs, li.x, li.y) {
                match li.item.kind {
                    ItemKind::ClearanceTray | ItemKind::DirtyTray => return_tray_to_chute(gs),
                    ItemKind::FireExtinguisher => return_extinguisher_home(gs),
                    _ => {}
                }
                gs.emit(EventKind::FallVoid, li.x, li.y, -1);
                remove = true;
            }
        }

        if remove {
            gs.loose.remove(i);
        } else {
            gs.loose[i] = li;
            i += 1;
        }
    }
}
