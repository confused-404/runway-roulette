// RUNWAY RUSH — Zero-Dependency Hand-Written JSON Serializer (Real-ATC Schema)
// Strictly matches docs/WASM_CONTRACT.md Section 4

use std::fmt::Write;

use crate::levels::{build_level, get_level_count};
use crate::recipes::combo_multiplier;
use crate::types::*;

#[inline]
fn write_f2(out: &mut String, v: f32) {
    let clean = if v.is_finite() {
        if v.abs() < 0.005 { 0.0 } else { v }
    } else {
        0.0
    };
    let _ = write!(out, "{:.2}", clean);
}

#[inline]
fn write_item_opt(out: &mut String, item: Option<Item>) {
    match item {
        None => out.push_str("null"),
        Some(it) => {
            let _ = write!(out, "{{\"k\":{}}}", it.kind as u8);
        }
    }
}

fn write_escaped_str(out: &mut String, s: &str) {
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            _ => out.push(ch),
        }
    }
    out.push('"');
}

pub fn serialize_level_meta(out: &mut String) {
    out.clear();
    out.push('[');
    let count = get_level_count();
    for i in 0..count {
        if i > 0 {
            out.push(',');
        }
        let lv = build_level(i);
        let _ = write!(out, "{{\"idx\":{},\"name\":", lv.idx);
        write_escaped_str(out, lv.name);
        out.push_str(",\"subtitle\":");
        write_escaped_str(out, lv.subtitle);
        let _ = write!(
            out,
            ",\"width\":{},\"height\":{},\"duration\":{},\"prep_grace\":{},\"runway_count\":{},\"recipes\":[",
            lv.width,
            lv.height,
            lv.duration as u32,
            lv.prep_grace,
            lv.runway_count
        );
        for (ri, r) in lv.recipes.iter().enumerate() {
            if ri > 0 {
                out.push(',');
            }
            let _ = write!(out, "{}", r);
        }
        out.push_str("],\"stars\":[");
        for (pi, row) in lv.stars.iter().enumerate() {
            if pi > 0 {
                out.push(',');
            }
            let _ = write!(out, "[{},{},{},{}]", row[0], row[1], row[2], row[3]);
        }
        out.push_str("]}");
    }
    out.push(']');
}

pub fn serialize_level_static(gs: &GameState, out: &mut String) {
    out.clear();
    let lv = &gs.level;
    let _ = write!(
        out,
        "{{\"level_idx\":{},\"width\":{},\"height\":{},\"runway_count\":{},\"tiles\":[",
        lv.idx, lv.width, lv.height, lv.runway_count
    );
    for (i, t) in lv.tiles.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{}", *t as u8);
    }
    out.push_str("],\"conveyor_dirs\":[");
    for (i, d) in lv.conveyor_dirs.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{}", d);
    }
    out.push_str("],\"portals\":[");
    for (i, p) in lv.portals.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"x\":{},\"y\":{},\"pair\":{}}}", p.x, p.y, p.pair);
    }
    out.push_str("]}");
}

pub fn serialize_state(gs: &GameState, out: &mut String) {
    out.clear();
    let mult = combo_multiplier(gs.combo_streak);

    let _ = write!(
        out,
        "{{\"tick\":{},\"phase\":{},\"time_left\":",
        gs.tick, gs.phase as u8
    );
    write_f2(out, gs.time_left);
    out.push_str(",\"duration\":");
    write_f2(out, gs.duration);
    let _ = write!(
        out,
        ",\"score\":{},\"combo_streak\":{},\"combo_mult\":{},\"assist_mode\":{},\"active_solo_idx\":{}",
        gs.score, gs.combo_streak, mult, gs.assist_mode, gs.active_solo_idx
    );

    // stats
    let _ = write!(
        out,
        ",\"stats\":{{\"dispatched\":{},\"tips\":{},\"tcas_saved\":{},\"failed\":{},\"max_combo\":{},\"stars\":{}}}",
        gs.stats.dispatched,
        gs.stats.tips,
        gs.stats.tcas_saved,
        gs.stats.failed,
        gs.stats.max_combo,
        gs.stats.stars
    );

    // radio_alert
    let _ = write!(out, ",\"radio_alert\":{{\"code\":{},\"t\":", gs.radio_alert.code);
    write_f2(out, gs.radio_alert.t);
    out.push('}');

    // wind
    let _ = write!(out, ",\"wind\":{{\"state\":{},\"dx\":", gs.wind.state);
    write_f2(out, gs.wind.dx);
    out.push_str(",\"dy\":");
    write_f2(out, gs.wind.dy);
    out.push_str(",\"t\":");
    write_f2(out, gs.wind.t);
    out.push('}');

    // spark
    let _ = write!(
        out,
        ",\"spark\":{{\"active\":{},\"x\":{},\"y\":{},\"t\":",
        gs.spark.active, gs.spark.x, gs.spark.y
    );
    write_f2(out, gs.spark.t);
    out.push('}');

    // runways
    out.push_str(",\"runways\":[");
    for (i, rwy) in gs.runways.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"id\":{},\"z\":", rwy.id);
        write_f2(out, rwy.z);
        let _ = write!(
            out,
            ",\"occupied\":{},\"storm_blocked\":{},\"clearing_progress\":",
            rwy.occupied, rwy.storm_blocked
        );
        write_f2(out, rwy.clearing_progress);
        out.push('}');
    }
    out.push(']');

    // live 3D aircraft
    out.push_str(",\"aircraft\":[");
    for (i, ac) in gs.aircraft.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"id\":{},\"callsign\":", ac.id);
        write_escaped_str(out, &ac.callsign);
        let _ = write!(out, ",\"kind\":{},\"x\":", ac.kind as u8);
        write_f2(out, ac.x);
        out.push_str(",\"y\":");
        write_f2(out, ac.y);
        out.push_str(",\"z\":");
        write_f2(out, ac.z);
        out.push_str(",\"yaw\":");
        write_f2(out, ac.yaw);
        out.push_str(",\"pitch\":");
        write_f2(out, ac.pitch);
        out.push_str(",\"roll\":");
        write_f2(out, ac.roll);
        let _ = write!(
            out,
            ",\"runway\":{},\"smoking\":{},\"order_id\":{}}}",
            ac.runway, ac.smoking, ac.order_id
        );
    }
    out.push(']');

    // live TCAS mid-air conflict
    let _ = write!(out, ",\"tcas\":{{\"active\":{},\"time_left\":", gs.tcas.active);
    write_f2(out, gs.tcas.time_left);
    out.push_str(",\"max_time\":");
    write_f2(out, gs.tcas.max_time);
    out.push_str(",\"progress\":");
    write_f2(out, gs.tcas.progress);
    out.push_str(",\"x1\":");
    write_f2(out, gs.tcas.x1);
    out.push_str(",\"y1\":");
    write_f2(out, gs.tcas.y1);
    out.push_str(",\"z1\":");
    write_f2(out, gs.tcas.z1);
    out.push_str(",\"x2\":");
    write_f2(out, gs.tcas.x2);
    out.push_str(",\"y2\":");
    write_f2(out, gs.tcas.y2);
    out.push_str(",\"z2\":");
    write_f2(out, gs.tcas.z2);
    out.push_str(",\"resolved_timer\":");
    write_f2(out, gs.tcas.resolved_timer);
    out.push('}');

    // live storm cell
    let _ = write!(
        out,
        ",\"storm\":{{\"active\":{},\"runway\":{},\"x\":",
        gs.storm.active, gs.storm.runway
    );
    write_f2(out, gs.storm.x);
    out.push_str(",\"z\":");
    write_f2(out, gs.storm.z);
    out.push_str(",\"intensity\":");
    write_f2(out, gs.storm.intensity);
    out.push('}');

    // players
    out.push_str(",\"players\":[");
    for (i, p) in gs.players.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"id\":{},\"color\":{},\"x\":", p.id, p.color);
        write_f2(out, p.x);
        out.push_str(",\"y\":");
        write_f2(out, p.y);
        out.push_str(",\"vx\":");
        write_f2(out, p.vx);
        out.push_str(",\"vy\":");
        write_f2(out, p.vy);
        let _ = write!(
            out,
            ",\"dir\":{},\"tx\":{},\"ty\":{},\"held\":",
            p.dir, p.tx, p.ty
        );
        write_item_opt(out, p.held);
        let _ = write!(
            out,
            ",\"dashing\":{},\"working\":{},\"spraying\":{},\"respawn_t\":",
            p.dashing, p.working, p.spraying
        );
        write_f2(out, p.respawn_t);
        let _ = write!(out, ",\"emote\":{},\"emote_t\":", p.emote);
        write_f2(out, p.emote_t);
        out.push('}');
    }
    out.push(']');

    // stations (sparse: only active/non-empty tiles)
    out.push_str(",\"stations\":[");
    let mut first_st = true;
    for st in gs.stations.iter() {
        if !st.should_emit() {
            continue;
        }
        if !first_st {
            out.push(',');
        }
        first_st = false;
        let _ = write!(out, "{{\"x\":{},\"y\":{},\"item\":", st.x, st.y);
        write_item_opt(out, st.item);
        out.push_str(",\"progress\":");
        write_f2(out, st.progress);
        let _ = write!(out, ",\"state\":{},\"overcook\":", st.state as u8);
        write_f2(out, st.overcook);
        out.push_str(",\"fire\":");
        write_f2(out, st.fire);
        out.push('}');
    }
    out.push(']');

    // loose items
    out.push_str(",\"loose\":[");
    for (i, li) in gs.loose.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"id\":{},\"x\":", li.id);
        write_f2(out, li.x);
        out.push_str(",\"y\":");
        write_f2(out, li.y);
        out.push_str(",\"z\":");
        write_f2(out, li.z);
        out.push_str(",\"item\":");
        write_item_opt(out, Some(li.item));
        let _ = write!(out, ",\"thrown\":{}}}", li.thrown);
    }
    out.push(']');

    // moving platforms
    out.push_str(",\"platforms\":[");
    for (i, pl) in gs.platforms.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"id\":{},\"x\":", pl.def.id);
        write_f2(out, pl.x);
        out.push_str(",\"y\":");
        write_f2(out, pl.y);
        out.push_str(",\"w\":");
        write_f2(out, pl.def.w);
        out.push_str(",\"h\":");
        write_f2(out, pl.def.h);
        let _ = write!(out, ",\"state\":{},\"warn_t\":", pl.state);
        write_f2(out, pl.warn_t);
        out.push('}');
    }
    out.push(']');

    // flight strip tickets
    out.push_str(",\"tickets\":[");
    for (i, tk) in gs.tickets.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"id\":{},\"callsign\":", tk.id);
        write_escaped_str(out, &tk.callsign);
        let _ = write!(out, ",\"recipe\":{},\"time_left\":", tk.recipe);
        write_f2(out, tk.time_left);
        out.push_str(",\"max_time\":");
        write_f2(out, tk.max_time);
        let _ = write!(out, ",\"expired_once\":{}}}", tk.expired_once);
    }
    out.push(']');

    // per-tick events
    out.push_str(",\"events\":[");
    for (i, ev) in gs.events.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let _ = write!(out, "{{\"k\":{},\"x\":", ev.kind as u8);
        write_f2(out, ev.x);
        out.push_str(",\"y\":");
        write_f2(out, ev.y);
        let _ = write!(out, ",\"v\":{}}}", ev.v);
    }
    out.push_str("]}");
}
