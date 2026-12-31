// RUNWAY RUSH — Rust WebAssembly C-ABI Exports
// Strictly matches docs/WASM_CONTRACT.md Section 2

mod json_out;
mod levels;
mod physics;
mod recipes;
mod simulation;
mod types;

use std::alloc::{alloc as std_alloc, dealloc as std_dealloc, Layout};
use std::cell::RefCell;

use crate::json_out::{serialize_level_meta, serialize_level_static, serialize_state};
use crate::simulation::{init_game, tick_game};
use crate::types::{GameState, PlayerInput};

struct WasmContext {
    state: Option<GameState>,
    last_player_count: u32,
    last_level_idx: u32,
    last_assist_mode: bool,
    meta_json: String,
    static_json: String,
    state_json: String,
}

impl WasmContext {
    fn new() -> Self {
        let mut meta_json = String::with_capacity(2048);
        serialize_level_meta(&mut meta_json);
        Self {
            state: None,
            last_player_count: 1,
            last_level_idx: 0,
            last_assist_mode: false,
            meta_json,
            static_json: String::with_capacity(2048),
            state_json: String::with_capacity(8192),
        }
    }
}

thread_local! {
    static CTX: RefCell<WasmContext> = RefCell::new(WasmContext::new());
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return std::ptr::null_mut();
    }
    let Ok(layout) = Layout::from_size_align(len, 1) else {
        return std::ptr::null_mut();
    };
    unsafe { std_alloc(layout) }
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(len, 1) {
        unsafe { std_dealloc(ptr, layout) };
    }
}

#[no_mangle]
pub extern "C" fn get_level_count() -> u32 {
    levels::get_level_count() as u32
}

#[no_mangle]
pub extern "C" fn game_init(player_count: u32, level_idx: u32, assist_mode: u32) {
    CTX.with(|cell| {
        let mut ctx = cell.borrow_mut();
        let assist = assist_mode != 0;
        ctx.last_player_count = player_count.clamp(1, 5);
        ctx.last_level_idx = level_idx.min(levels::get_level_count().saturating_sub(1) as u32);
        ctx.last_assist_mode = assist;

        let gs = init_game(ctx.last_player_count, ctx.last_level_idx, assist);
        serialize_level_static(&gs, &mut ctx.static_json);
        serialize_state(&gs, &mut ctx.state_json);
        ctx.state = Some(gs);
    });
}

#[no_mangle]
pub extern "C" fn game_restart() {
    CTX.with(|cell| {
        let mut ctx = cell.borrow_mut();
        let pc = ctx.last_player_count;
        let lv = ctx.last_level_idx;
        let assist = ctx.last_assist_mode;

        let gs = init_game(pc, lv, assist);
        serialize_level_static(&gs, &mut ctx.static_json);
        serialize_state(&gs, &mut ctx.state_json);
        ctx.state = Some(gs);
    });
}

#[no_mangle]
pub extern "C" fn game_set_input(player_idx: u32, move_x: f32, move_y: f32, buttons: u32) {
    CTX.with(|cell| {
        let mut ctx = cell.borrow_mut();
        if let Some(ref mut gs) = ctx.state {
            let idx = player_idx as usize;
            if idx < gs.inputs.len() {
                gs.inputs[idx] = PlayerInput {
                    move_x: if move_x.is_finite() { move_x.clamp(-1.0, 1.0) } else { 0.0 },
                    move_y: if move_y.is_finite() { move_y.clamp(-1.0, 1.0) } else { 0.0 },
                    buttons,
                };
            }
        }
    });
}

#[no_mangle]
pub extern "C" fn game_tick(dt: f32) {
    CTX.with(|cell| {
        let mut ctx = cell.borrow_mut();
        let WasmContext {
            ref mut state,
            ref mut state_json,
            ..
        } = *ctx;
        if let Some(ref mut gs) = state {
            tick_game(gs, dt);
            serialize_state(gs, state_json);
        }
    });
}

#[no_mangle]
pub extern "C" fn get_level_meta_json_ptr() -> *const u8 {
    CTX.with(|cell| cell.borrow().meta_json.as_ptr())
}

#[no_mangle]
pub extern "C" fn get_level_meta_json_len() -> usize {
    CTX.with(|cell| cell.borrow().meta_json.len())
}

#[no_mangle]
pub extern "C" fn get_level_static_json_ptr() -> *const u8 {
    CTX.with(|cell| cell.borrow().static_json.as_ptr())
}

#[no_mangle]
pub extern "C" fn get_level_static_json_len() -> usize {
    CTX.with(|cell| cell.borrow().static_json.len())
}

#[no_mangle]
pub extern "C" fn get_state_json_ptr() -> *const u8 {
    CTX.with(|cell| cell.borrow().state_json.as_ptr())
}

#[no_mangle]
pub extern "C" fn get_state_json_len() -> usize {
    CTX.with(|cell| cell.borrow().state_json.len())
}
