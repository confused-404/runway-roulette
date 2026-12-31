// RUNWAY RUSH — Real ATC Flight Tasks & Overcooked Scoring Formula
// Strictly matches docs/DESIGN_SPEC.md Section 2 & 5 and docs/WASM_CONTRACT.md Section 3.5

use crate::types::ItemKind;

#[allow(dead_code)]
#[derive(Copy, Clone, Debug)]
pub struct Recipe {
    pub id: u8,
    pub name: &'static str,
    pub base_bonus: u32,     // b
    pub num_stages: u32,     // n
    pub required_strip: ItemKind,
    pub patience: f32,
    pub needs_free_runway: bool,
    pub occupies_runway: bool,
}

pub const RECIPES: [Recipe; 4] = [
    Recipe {
        id: 0,
        name: "TAKEOFF",
        base_bonus: 0,
        num_stages: 1,
        required_strip: ItemKind::StripCleared,
        patience: 55.0,
        needs_free_runway: true,
        occupies_runway: false,
    },
    Recipe {
        id: 1,
        name: "LANDING",
        base_bonus: 20,
        num_stages: 2,
        required_strip: ItemKind::StripRadar,
        patience: 65.0,
        needs_free_runway: true,
        occupies_runway: true,
    },
    Recipe {
        id: 2,
        name: "DIVERT",
        base_bonus: 20,
        num_stages: 2,
        required_strip: ItemKind::StripDiverted,
        patience: 65.0,
        needs_free_runway: false,
        occupies_runway: false,
    },
    Recipe {
        id: 3,
        name: "MAYDAY",
        base_bonus: 40,
        num_stages: 3,
        required_strip: ItemKind::StripMayday,
        patience: 75.0,
        needs_free_runway: true,
        occupies_runway: true,
    },
];

#[inline]
pub fn get_recipe(id: u8) -> &'static Recipe {
    &RECIPES[(id as usize).min(RECIPES.len() - 1)]
}

#[inline]
pub fn recipe_for_strip(kind: ItemKind) -> Option<u8> {
    match kind {
        ItemKind::StripCleared => Some(0),
        ItemKind::StripRadar => Some(1),
        ItemKind::StripDiverted => Some(2),
        ItemKind::StripMayday => Some(3),
        _ => None,
    }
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
pub fn compute_clearance_score(
    recipe_id: u8,
    combo_streak: u32,
    time_left: f32,
    max_time: f32,
) -> (u32, u32) {
    let r = get_recipe(recipe_id);
    let m = combo_multiplier(combo_streak);
    let t = speed_tip(time_left, max_time);
    let tip_total = m * t;
    let total = r.base_bonus + (20 * r.num_stages) + tip_total;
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
