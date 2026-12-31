// RUNWAY RUSH — Core Types, Enums & State Structs
// Strictly matches docs/WASM_CONTRACT.md

// Input button bitmasks
pub const BTN_PICKUP: u32 = 1;
pub const BTN_ACTION: u32 = 2;
pub const BTN_DASH: u32 = 4;
pub const BTN_EMOTE: u32 = 8;
pub const BTN_SWITCH: u32 = 16;

// Cardinal directions
pub const DIR_N: u8 = 0;
pub const DIR_E: u8 = 1;
pub const DIR_S: u8 = 2;
pub const DIR_W: u8 = 3;
pub const DIR_NONE: u8 = 255;

// Component bitmask flags (used on ClearanceTray and recipes)
pub const COMP_PLAN: u8 = 1 << 0;  // 1: ClearedPlan
pub const COMP_FUEL: u8 = 1 << 1;  // 2: PressurizedFuel
pub const COMP_CARGO: u8 = 1 << 2; // 4: InspectedCargo
pub const COMP_DEICE: u8 = 1 << 3; // 8: HotDeIce
pub const COMP_VIP: u8 = 1 << 4;   // 16: VipPass

#[allow(dead_code)]
#[repr(u8)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum TileKind {
    Void = 0,
    Floor = 1,
    IceFloor = 2,
    Conveyor = 3,
    Counter = 4,
    Wall = 5,
    DepotPlan = 6,
    DepotFuel = 7,
    DepotCargo = 8,
    DepotDeIce = 9,
    DepotVip = 10,
    PrepDesk = 11,
    FuelPump = 12,
    DeIceBoiler = 13,
    Dispatch = 14,
    TrayReturn = 15,
    TrayReset = 16,
    RejectChute = 17,
    Portal = 18,
}

impl TileKind {
    #[inline]
    pub fn is_walkable(self) -> bool {
        matches!(
            self,
            TileKind::Floor | TileKind::IceFloor | TileKind::Conveyor | TileKind::Portal
        )
    }

    #[inline]
    pub fn is_solid(self) -> bool {
        !self.is_walkable() && self != TileKind::Void
    }

    #[allow(dead_code)]
    #[inline]
    pub fn is_interactive(self) -> bool {
        matches!(
            self,
            TileKind::Counter
                | TileKind::DepotPlan
                | TileKind::DepotFuel
                | TileKind::DepotCargo
                | TileKind::DepotDeIce
                | TileKind::DepotVip
                | TileKind::PrepDesk
                | TileKind::FuelPump
                | TileKind::DeIceBoiler
                | TileKind::Dispatch
                | TileKind::TrayReturn
                | TileKind::TrayReset
                | TileKind::RejectChute
        )
    }

    #[inline]
    pub fn is_flammable_surface(self) -> bool {
        matches!(
            self,
            TileKind::Counter
                | TileKind::PrepDesk
                | TileKind::FuelPump
                | TileKind::DeIceBoiler
                | TileKind::TrayReset
        )
    }
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum ItemKind {
    RawPlan = 1,
    RawFuel = 2,
    RawCargo = 3,
    RawDeIce = 4,
    VipPass = 5,
    ClearedPlan = 6,
    PressurizedFuel = 7,
    InspectedCargo = 8,
    MixedDeIce = 9,
    HotDeIce = 10,
    ClearanceTray = 11,
    DirtyTray = 12,
    FireExtinguisher = 13,
    BurntWaste = 14,
}

impl ItemKind {
    #[inline]
    pub fn is_throwable(self) -> bool {
        !matches!(
            self,
            ItemKind::ClearanceTray | ItemKind::DirtyTray | ItemKind::FireExtinguisher
        )
    }

    #[inline]
    pub fn component_bit(self) -> u8 {
        match self {
            ItemKind::ClearedPlan => COMP_PLAN,
            ItemKind::PressurizedFuel => COMP_FUEL,
            ItemKind::InspectedCargo => COMP_CARGO,
            ItemKind::HotDeIce => COMP_DEICE,
            ItemKind::VipPass => COMP_VIP,
            _ => 0,
        }
    }
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct Item {
    pub kind: ItemKind,
    pub mask: u8,
}

impl Item {
    #[inline]
    pub const fn new(kind: ItemKind, mask: u8) -> Self {
        Self { kind, mask }
    }

    #[inline]
    pub const fn simple(kind: ItemKind) -> Self {
        Self { kind, mask: 0 }
    }
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum StationState {
    Idle = 0,
    Working = 1,
    Ready = 2,
    WarnSlow = 3,
    WarnFast = 4,
    WarnFrantic = 5,
    Burning = 6,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum GamePhase {
    PrepGrace = 0,
    Playing = 1,
    Ended = 2,
}

#[allow(dead_code)]
#[repr(u8)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum EmoteKind {
    None = 0,
    Move = 1,
    Fuel = 2,
    Trays = 3,
    Fire = 4,
}

#[repr(u8)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum EventKind {
    Pickup = 0,
    Drop = 1,
    Throw = 2,
    Catch = 3,
    Dash = 4,
    DashBump = 5,
    WorkTick = 6,
    ItemReady = 7,
    WarnBeep = 8,
    Ignite = 9,
    Extinguish = 10,
    DispatchOk = 11,
    DispatchBad = 12,
    TicketExpire = 13,
    PlatformWarn = 14,
    WindWarn = 15,
    PortalWarp = 16,
    FallVoid = 17,
    CountdownTick = 18,
    RoundEnd = 19,
}

#[derive(Copy, Clone, Debug)]
pub struct PortalDef {
    pub x: usize,
    pub y: usize,
    pub pair: u8,
}

#[derive(Copy, Clone, Debug)]
pub struct PlatformDef {
    pub id: u8,
    pub x0: f32,
    pub y0: f32,
    pub x1: f32,
    pub y1: f32,
    pub w: f32,
    pub h: f32,
    pub cycle_secs: f32,
    pub warn_secs: f32,
    pub move_secs: f32,
    pub phase_offset: f32,
}

#[derive(Copy, Clone, Debug)]
pub struct WindConfig {
    pub enabled: bool,
    pub interval: f32,
    pub warn_secs: f32,
    pub blow_secs: f32,
    pub speed: f32,
    pub dx: f32,
    pub dy: f32,
}

impl WindConfig {
    pub const fn disabled() -> Self {
        Self {
            enabled: false,
            interval: 22.0,
            warn_secs: 2.5,
            blow_secs: 4.0,
            speed: 2.8,
            dx: 1.0,
            dy: 0.0,
        }
    }
}

#[derive(Copy, Clone, Debug)]
pub struct SparkConfig {
    pub enabled: bool,
    pub interval: f32,
    pub warn_secs: f32,
}

impl SparkConfig {
    pub const fn disabled() -> Self {
        Self {
            enabled: false,
            interval: 25.0,
            warn_secs: 3.0,
        }
    }
}

#[derive(Copy, Clone, Debug)]
pub struct InitialItem {
    pub x: usize,
    pub y: usize,
    pub item: Item,
}

#[derive(Clone, Debug)]
pub struct LevelDef {
    pub idx: usize,
    pub name: &'static str,
    pub subtitle: &'static str,
    pub width: usize,
    pub height: usize,
    pub duration: f32,
    pub prep_grace: bool,
    pub recipes: Vec<u8>,
    pub opening_recipes: Vec<u8>,
    pub spawn_interval: f32,
    pub stars: [[u32; 4]; 5],
    pub tiles: Vec<TileKind>,
    pub conveyor_dirs: Vec<u8>,
    pub spawns: [(f32, f32); 5],
    pub initial_items: Vec<InitialItem>,
    pub initial_dirty_trays: u8,
    pub portals: Vec<PortalDef>,
    pub platforms: Vec<PlatformDef>,
    pub wind: WindConfig,
    pub spark: SparkConfig,
}

#[derive(Copy, Clone, Debug, Default)]
pub struct PlayerInput {
    pub move_x: f32,
    pub move_y: f32,
    pub buttons: u32,
}

#[derive(Clone, Debug)]
pub struct Player {
    pub id: u8,
    pub color: u8,
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub dir: u8,
    pub tx: i32,
    pub ty: i32,
    pub held: Option<Item>,
    pub dashing: bool,
    pub dash_t: f32,
    pub dash_cd: f32,
    pub dash_dx: f32,
    pub dash_dy: f32,
    pub dash_drop_window: f32,
    pub kb_vx: f32,
    pub kb_vy: f32,
    pub kb_t: f32,
    pub working: bool,
    pub work_lag_t: f32,
    pub work_tick_t: f32,
    pub auto_working: bool,
    pub auto_work_tx: i32,
    pub auto_work_ty: i32,
    pub spraying: bool,
    pub respawn_t: f32,
    pub spawn_x: f32,
    pub spawn_y: f32,
    pub portal_cd: f32,
    pub emote: u8,
    pub emote_t: f32,
    pub prev_buttons: u32,
}

impl Player {
    pub fn new(id: u8, x: f32, y: f32) -> Self {
        Self {
            id,
            color: id,
            x,
            y,
            vx: 0.0,
            vy: 0.0,
            dir: DIR_S,
            tx: x.floor() as i32,
            ty: (y + 0.75).floor() as i32,
            held: None,
            dashing: false,
            dash_t: 0.0,
            dash_cd: 0.0,
            dash_dx: 0.0,
            dash_dy: 1.0,
            dash_drop_window: 0.0,
            kb_vx: 0.0,
            kb_vy: 0.0,
            kb_t: 0.0,
            working: false,
            work_lag_t: 0.0,
            work_tick_t: 0.0,
            auto_working: false,
            auto_work_tx: -1,
            auto_work_ty: -1,
            spraying: false,
            respawn_t: 0.0,
            spawn_x: x,
            spawn_y: y,
            portal_cd: 0.0,
            emote: 0,
            emote_t: 0.0,
            prev_buttons: 0,
        }
    }
}

#[derive(Clone, Debug)]
pub struct Station {
    pub x: usize,
    pub y: usize,
    pub item: Option<Item>,
    pub progress: f32,
    pub state: StationState,
    pub overcook: f32,
    pub warn_beep_t: f32,
    pub fire: f32,
    pub fire_spread_t: f32,
    pub stack: u8,
}

impl Station {
    pub fn new(x: usize, y: usize) -> Self {
        Self {
            x,
            y,
            item: None,
            progress: 0.0,
            state: StationState::Idle,
            overcook: 0.0,
            warn_beep_t: 0.0,
            fire: 0.0,
            fire_spread_t: 6.0,
            stack: 0,
        }
    }

    pub fn should_emit(&self) -> bool {
        self.item.is_some()
            || self.fire > 0.0
            || self.stack > 0
            || self.state != StationState::Idle
    }
}

#[derive(Clone, Debug)]
pub struct LooseItem {
    pub id: u32,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub vx: f32,
    pub vy: f32,
    pub vz: f32,
    pub item: Item,
    pub thrown: bool,
    pub can_auto_catch: bool,
    pub owner: u8,
    pub age: f32,
    pub portal_cd: f32,
}

#[derive(Clone, Debug)]
pub struct MovingPlatform {
    pub def: PlatformDef,
    pub x: f32,
    pub y: f32,
    pub prev_x: f32,
    pub prev_y: f32,
    pub state: u8, // 0 = Resting, 1 = Warning, 2 = Moving
    pub warn_t: f32,
    pub timer: f32,
}

impl MovingPlatform {
    pub fn new(def: PlatformDef) -> Self {
        Self {
            x: def.x0,
            y: def.y0,
            prev_x: def.x0,
            prev_y: def.y0,
            state: 0,
            warn_t: 0.0,
            timer: def.phase_offset,
            def,
        }
    }

    pub fn contains(&self, px: f32, py: f32) -> bool {
        px >= self.x && px <= self.x + self.def.w && py >= self.y && py <= self.y + self.def.h
    }
}

#[derive(Clone, Debug)]
pub struct OrderTicket {
    pub id: u32,
    pub recipe: u8,
    pub time_left: f32,
    pub max_time: f32,
    pub expired_once: bool,
}

#[derive(Clone, Debug)]
pub struct PlaneAnim {
    pub id: u32,
    pub recipe: u8,
    pub x: f32,
    pub z: f32,
    pub pitch: f32,
    pub progress: f32,
}

#[derive(Copy, Clone, Debug)]
pub struct WindState {
    pub state: u8, // 0 = Calm, 1 = Warning, 2 = Blowing
    pub dx: f32,
    pub dy: f32,
    pub t: f32,
    pub timer: f32,
}

#[derive(Copy, Clone, Debug)]
pub struct SparkState {
    pub active: bool,
    pub x: usize,
    pub y: usize,
    pub t: f32,
    pub timer: f32,
}

#[derive(Copy, Clone, Debug, Default)]
pub struct MatchStats {
    pub dispatched: u32,
    pub tips: u32,
    pub failed: u32,
    pub max_combo: u32,
    pub stars: u8,
}

#[derive(Copy, Clone, Debug)]
pub struct GameEvent {
    pub kind: EventKind,
    pub x: f32,
    pub y: f32,
    pub v: i32,
}

pub struct GameState {
    pub level: LevelDef,
    pub player_count: u32,
    pub assist_mode: bool,
    pub tick: u32,
    pub phase: GamePhase,
    pub time_left: f32,
    pub duration: f32,
    pub score: u32,
    pub combo_streak: u32,
    pub active_solo_idx: u8,
    pub stats: MatchStats,
    pub wind: WindState,
    pub spark: SparkState,
    pub players: Vec<Player>,
    pub inputs: [PlayerInput; 5],
    pub stations: Vec<Station>,
    pub loose: Vec<LooseItem>,
    pub platforms: Vec<MovingPlatform>,
    pub tickets: Vec<OrderTicket>,
    pub planes: Vec<PlaneAnim>,
    pub events: Vec<GameEvent>,
    pub dirty_tray_queue: Vec<f32>,
    pub extinguisher_home: Option<(usize, usize)>,
    pub next_loose_id: u32,
    pub next_ticket_id: u32,
    pub next_plane_id: u32,
    pub opening_idx: usize,
    pub spawn_timer: f32,
    pub last_countdown_sec: i32,
    pub rng_state: u32,
}

impl GameState {
    #[allow(dead_code)]
    #[inline]
    pub fn tile_idx(&self, x: usize, y: usize) -> usize {
        y * self.level.width + x
    }

    #[inline]
    pub fn tile_at(&self, x: i32, y: i32) -> TileKind {
        if x < 0 || y < 0 || x >= self.level.width as i32 || y >= self.level.height as i32 {
            return TileKind::Wall;
        }
        self.level.tiles[y as usize * self.level.width + x as usize]
    }

    #[inline]
    pub fn emit(&mut self, kind: EventKind, x: f32, y: f32, v: i32) {
        self.events.push(GameEvent { kind, x, y, v });
    }

    #[inline]
    pub fn next_rand(&mut self) -> u32 {
        let mut x = self.rng_state;
        if x == 0 {
            x = 0x9E3779B9;
        }
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng_state = x;
        x
    }
}
