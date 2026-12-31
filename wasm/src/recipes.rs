// RUNWAY RUSH — Flight Recipes, Component Bitmasks & Scoring Formula
// Strictly matches docs/DESIGN_SPEC.md Section 1.2 & 4 and docs/WASM_CONTRACT.md Section 3.5

use crate::types::{COMP_CARGO, COMP_DEICE, COMP_FUEL, COMP_PLAN, COMP_VIP};

#[allow(dead_code)]
#[derive(Copy, Clone, Debug)]
pub struct Recipe {
    pub id: u8,
    pub name: &'static str,
    pub base_bonus: u32, // b
    pub num_components: u32, // n
    pub mask: u8,
    pub patience: f32,
}

pub const RECIPES: [Recipe; 6] = [
    Recipe {
        id: 0,
        name: "Commuter",
        base_bonus: 0,
        num_components: 1,
        mask: COMP_PLAN, // 1
        patience: 60.0,
    },
    Recipe {
        id: 1,
        name: "Hopper",
        base_bonus: 20,
        num_components: 2,
        mask: COMP_PLAN | COMP_FUEL, // 3
        patience: 70.0,
    },
    Recipe {
        id: 2,
        name: "Cargo",
        base_bonus: 20,
        num_components: 3,
        mask: COMP_PLAN | COMP_FUEL | COMP_CARGO, // 7
        patience: 80.0,
    },
    Recipe {
        id: 3,
        name: "VIP",
        base_bonus: 20,
        num_components: 3,
        mask: COMP_PLAN | COMP_CARGO | COMP_VIP, // 21
        patience: 75.0,
    },
    Recipe {
        id: 4,
        name: "DeIce",
        base_bonus: 40,
        num_components: 3,
        mask: COMP_PLAN | COMP_FUEL | COMP_DEICE, // 11
        patience: 85.0,
    },
    Recipe {
        id: 5,
        name: "Transatlantic",
        base_bonus: 40,
        num_components: 4,
        mask: COMP_PLAN | COMP_FUEL | COMP_CARGO | COMP_DEICE, // 15
        patience: 95.0,
    },
];

#[inline]
pub fn get_recipe(id: u8) -> &'static Recipe {
    &RECIPES[(id as usize).min(RECIPES.len() - 1)]
}

/// Visual & scoring combo multiplier m:
/// streak 0 -> 1x, streak 1 -> 1x, streak 2 -> 2x, streak 3 -> 3x, streak >= 4 -> 4x
#[inline]
pub fn combo_multiplier(combo_streak: u32) -> u32 {
    match combo_streak {
        0 | 1 => 1,
        2 => 2,
        3 => 3,
        _ => 4,
    }
}

/// Speed tip tier based on remaining fraction of patience bar:
/// > 60% -> +8, 25%..=60% -> +5, < 25% -> +3
#[inline]
pub fn speed_tip(time_left: f32, max_time: f32) -> u32 {
    if max_time <= 0.0 {
        return 3;
    }
    let frac = time_left / max_time;
    if frac > 0.60 {
        8
    } else if frac >= 0.25 {
        5
    } else {
        3
    }
}

/// Total = b + (20 * n) + (m * t)
/// Returns (total_score, tip_amount)
#[inline]
pub fn compute_dispatch_score(recipe_id: u8, combo_streak: u32, time_left: f32, max_time: f32) -> (u32, u32) {
    let r = get_recipe(recipe_id);
    let m = combo_multiplier(combo_streak);
    let t = speed_tip(time_left, max_time);
    let tip_total = m * t;
    let total = r.base_bonus + (20 * r.num_components) + tip_total;
    (total, tip_total)
}

/// Compute stars earned (0..=4) for a given score and player count (1..=5).
pub fn compute_stars(score: u32, player_count: u32, thresholds: &[[u32; 4]; 5]) -> u8 {
    let idx = (player_count.saturating_sub(1) as usize).min(4);
    let t = &thresholds[idx];
    let mut stars = 0u8;
    for &req in t.iter() {
        if score >= req {
            stars += 1;
        }
    }
    stars
}
