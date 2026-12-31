// web/renderer3d.js — WebGL2 3D Cutaway Control Tower & Live Airspace Renderer for RUNWAY RUSH

import {
  mat4Create,
  mat4Multiply,
  mat4Perspective,
  mat4LookAt,
  mat4FromTRS,
  mat4FromTYScale,
  mat4FromAircraftPose,
  mat4FromSegment,
  projectToScreen,
  clamp,
} from './math3d.js';
import {
  DIORAMA_VERT,
  DIORAMA_FRAG,
  BACKDROP_VERT,
  BACKDROP_FRAG,
  createProgram,
} from './shaders.js';
import { createMeshes } from './meshes.js';

// Shared enum constants matching docs/WASM_CONTRACT.md
const TILE = {
  VOID: 0,
  FLOOR: 1,
  SLICK_FLOOR: 2,
  CONVEYOR: 3,
  DESK: 4,
  WALL: 5,
  STRIP_PRINTER: 6,
  CLEARANCE_DESK: 7,
  RADAR_CONSOLE: 8,
  DIVERT_CONSOLE: 9,
  TOWER_RADIO: 10,
  GROUND_CONTROL: 11,
  TCAS_CONSOLE: 12,
  SHREDDER: 13,
  PORTAL: 14,
};

const STATION_STATE = {
  IDLE: 0,
  WORKING: 1,
  READY: 2,
  WARN_SLOW: 3,
  WARN_FAST: 4,
  BURNING: 5,
};

const EVENT_KIND = {
  DASH: 4,
  DASH_BUMP: 5,
  IGNITE: 9,
  CLEARANCE_OK: 11,
  CLEARANCE_BAD: 12,
  PORTAL_WARP: 16,
  FALL_VOID: 17,
  RUNWAY_BLOCKED: 20,
  GROUND_CLEARED: 21,
  TCAS_WARN: 22,
  TCAS_RESOLVED: 23,
  TCAS_FAIL: 24,
  STORM_START: 25,
};

// Direction 0=N(-z), 1=E(+x), 2=S(+z), 3=W(-x) -> yaw around +Y for +Z-forward meshes
const DIR_YAW = [Math.PI, Math.PI * 0.5, 0, -Math.PI * 0.5];
const DIR_VEC = [
  [0, -1], // N
  [1, 0],  // E
  [0, 1],  // S
  [-1, 0], // W
];

// 5-Player Colorblind-Safe Palette (DESIGN_SPEC.md §7.2)
const PLAYER_COLORS = [
  [0.231, 0.510, 0.965], // P1 Blue   #3b82f6 (Circle)
  [0.937, 0.267, 0.267], // P2 Red    #ef4444 (Triangle)
  [0.133, 0.773, 0.369], // P3 Green  #22c55e (Square)
  [0.918, 0.702, 0.031], // P4 Yellow #eab308 (Hexagon)
  [0.659, 0.333, 0.969], // P5 Purple #a855f7 (Star)
];

// Aircraft livery accent colors by AircraftKind (0..8)
const AIRCRAFT_LIVERIES = [
  [0.18, 0.52, 0.98], // 0: takeoff_wait (White/Blue)
  [0.18, 0.52, 0.98], // 1: takeoff_roll (White/Blue)
  [0.10, 0.84, 0.46], // 2: approach (Emerald)
  [0.10, 0.84, 0.46], // 3: landing_roll (Emerald)
  [0.98, 0.65, 0.08], // 4: divert_approach (Amber)
  [0.98, 0.65, 0.08], // 5: divert_bank (Amber)
  [0.96, 0.16, 0.22], // 6: mayday_approach (Crimson Red)
  [1.00, 0.34, 0.06], // 7: tcas_a (Bright Orange)
  [0.96, 0.14, 0.78], // 8: tcas_b (Bright Magenta)
];

// Portal pair colors (cyan / magenta / emerald)
const PORTAL_COLORS = [
  [0.13, 0.83, 0.93],
  [0.93, 0.28, 0.86],
  [0.20, 0.86, 0.55],
];

const WHITE_TINT = [1, 1, 1, 1];
const ZERO_EMISSIVE = [0, 0, 0];
const SUN_DIR = [0.42, 0.80, 0.42]; // Crisp daylight sun

function isElevatedTile(kind) {
  return kind >= TILE.DESK && kind <= TILE.SHREDDER;
}

export class RunwayRenderer3D {
  constructor(canvas) {
    if (!canvas) {
      throw new Error('RunwayRenderer3D requires a valid canvas element');
    }
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported by this browser/GPU');
    }
    this.gl = gl;

    // Compile shader programs
    this.dioramaProg = createProgram(gl, DIORAMA_VERT, DIORAMA_FRAG);
    this.backdropProg = createProgram(gl, BACKDROP_VERT, BACKDROP_FRAG);
    this.emptyVao = gl.createVertexArray();

    // Cache uniform locations
    this.u = {
      viewProj: gl.getUniformLocation(this.dioramaProg, 'uViewProj'),
      model: gl.getUniformLocation(this.dioramaProg, 'uModel'),
      tint: gl.getUniformLocation(this.dioramaProg, 'uTint'),
      emissive: gl.getUniformLocation(this.dioramaProg, 'uEmissive'),
      highlight: gl.getUniformLocation(this.dioramaProg, 'uHighlight'),
      sunDir: gl.getUniformLocation(this.dioramaProg, 'uSunDir'),
      camPos: gl.getUniformLocation(this.dioramaProg, 'uCamPos'),
      gloss: gl.getUniformLocation(this.dioramaProg, 'uGloss'),
      aoFloor: gl.getUniformLocation(this.dioramaProg, 'uAoFloor'),
    };
    this.ub = {
      time: gl.getUniformLocation(this.backdropProg, 'uTime'),
      wind: gl.getUniformLocation(this.backdropProg, 'uWindIntensity'),
      storm: gl.getUniformLocation(this.backdropProg, 'uStormIntensity'),
      lightning: gl.getUniformLocation(this.backdropProg, 'uLightning'),
    };

    // Build procedural low-poly meshes
    this.meshes = createMeshes(gl);

    // Reusable matrices
    this.projMat = mat4Create();
    this.viewMat = mat4Create();
    this.viewProj = mat4Create();
    this.modelMat = mat4Create();

    // Fixed Overcooked Toy-Box Diorama Camera (~22° FOV, ~41° pitch)
    // Frames Control Tower floor in lower ~60% + Panoramic Airfield & Sky in upper ~40%
    this.fovRad = (22 * Math.PI) / 180;
    this.pitchRad = (41 * Math.PI) / 180;
    this.baseCamEye = [7.5, 22, 26];
    this.baseCamCenter = [7.5, 0.5, 2.5];
    this.camEye = [7.5, 22, 26];
    this.camCenter = [7.5, 0.5, 2.5];

    // Canvas dimensions
    this.cssWidth = 1280;
    this.cssHeight = 720;
    this.pixelWidth = 1280;
    this.pixelHeight = 720;

    // Static level data
    this.levelStatic = null;
    this.portalMap = new Map();
    this.stationLookup = new Map();

    // Animation & visual effects state
    this.time = 0;
    this.lastProcessedTick = -1;
    this.shakeTime = 0;
    this.shakeDuration = 0.18;
    this.shakeIntensity = 0;
    this.radioFlashTime = 0;
    this.radioFlashColor = [0.2, 1.0, 0.45];
    this.lightningTimer = 0;
    this.lightningCooldown = 1.8;
    this.lightningSeed = 0;
    this.particles = [];
    this.windSpawnAccum = 0;
    this.fireSpawnAccum = 0;
    this.aircraftSmokeAccum = 0;
    this.stormRainAccum = 0;

    // WebGL2 initial pipeline state
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0.14, 0.18, 0.25, 1.0);

    this.resize();
    this._updateCameraMatrices();
  }

  resize() {
    const canvas = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || canvas.clientWidth || 1280));
    const cssH = Math.max(1, Math.round(rect.height || canvas.clientHeight || 720));
    const pixW = Math.max(1, Math.round(cssW * dpr));
    const pixH = Math.max(1, Math.round(cssH * dpr));

    if (
      pixW !== this.pixelWidth ||
      pixH !== this.pixelHeight ||
      cssW !== this.cssWidth ||
      cssH !== this.cssHeight
    ) {
      this.cssWidth = cssW;
      this.cssHeight = cssH;
      this.pixelWidth = pixW;
      this.pixelHeight = pixH;
      canvas.width = pixW;
      canvas.height = pixH;
      this.gl.viewport(0, 0, pixW, pixH);
      this._fitCameraToLevel();
    }
  }

  setLevelStatic(levelStatic) {
    this.levelStatic = levelStatic || null;
    this.portalMap.clear();
    this.particles.length = 0;
    this.lastProcessedTick = -1;
    this.shakeTime = 0;
    this.radioFlashTime = 0;

    if (levelStatic && Array.isArray(levelStatic.portals)) {
      for (const p of levelStatic.portals) {
        this.portalMap.set(p.y * levelStatic.width + p.x, p.pair || 0);
      }
    }

    this._fitCameraToLevel();
  }

  _fitCameraToLevel() {
    const lvl = this.levelStatic;
    const W = lvl ? lvl.width : 14;
    const H = lvl ? lvl.height : 8;
    const runwayCount = lvl && typeof lvl.runway_count === 'number' ? lvl.runway_count : 1;

    // Fit Control Tower floor (x in [0,W], z in [0,H]) in lower ~60%
    // AND Panoramic Airfield (Runway 09 at -3.2, optional Runway 27 at -6.2) + Sky (up to y = 5.6) in upper ~40%
    const xMin = -0.65;
    const xMax = W + 0.65;
    const zMax = H + 0.45;
    const zMin = runwayCount >= 2 ? -7.6 : -4.9;

    const cx = W * 0.5;
    const sinP = Math.sin(this.pitchRad);
    const cosP = Math.cos(this.pitchRad);

    // Key framing points: tower floor edges + runway north edge + airborne sky ceiling (y = 5.5)
    const samplePoints = [
      // Tower floor corners
      [xMin, 0.0, 0.0], [xMax, 0.0, 0.0],
      [xMin, 0.0, zMax], [xMax, 0.0, zMax],
      // Tower console tops
      [xMin, 1.5, 0.0], [xMax, 1.5, 0.0],
      [xMin, 1.5, zMax], [xMax, 1.5, zMax],
      // Panoramic runways north edge
      [xMin, 0.0, zMin], [xMax, 0.0, zMin],
      // Open sky ceiling for airborne jets & TCAS conflicts (up to worldY = 5.5)
      [cx, 5.5, -5.0],
      [xMin + 1.5, 5.2, -5.0],
      [xMax - 1.5, 5.2, -5.0],
    ];

    // Compute camera-up projection (y*cosP - z*sinP) range to center vertically with zero clipping
    let minUp = Infinity;
    let maxUp = -Infinity;
    for (const [px, py, pz] of samplePoints) {
      const u = py * cosP - pz * sinP;
      if (u < minUp) minUp = u;
      if (u > maxUp) maxUp = u;
    }

    // Center point on ground plane (cy = 0.5) whose camera-up projection equals midUp
    const midUp = (minUp + maxUp) * 0.5;
    const cy = 0.55;
    const cz = (cy * cosP - midUp) / sinP;

    const aspect = this.pixelWidth / Math.max(1, this.pixelHeight);
    const tanHalfFovY = Math.tan(this.fovRad * 0.5);
    const tanHalfFovX = tanHalfFovY * aspect;
    const margin = 0.94; // 6% clean breathing room for HUD

    let requiredDist = 22.0;
    for (const [px, py, pz] of samplePoints) {
      const dx = px - cx;
      const dy = py - cy;
      const dz = pz - cz;

      const camX = Math.abs(dx);
      const camY = Math.abs(dy * cosP - dz * sinP);
      const camBack = dy * sinP + dz * cosP;

      const distY = camBack + camY / (tanHalfFovY * margin);
      const distX = camBack + camX / (tanHalfFovX * margin);
      if (distY > requiredDist) requiredDist = distY;
      if (distX > requiredDist) requiredDist = distX;
    }

    this.baseCamCenter[0] = cx;
    this.baseCamCenter[1] = cy;
    this.baseCamCenter[2] = cz;

    this.baseCamEye[0] = cx;
    this.baseCamEye[1] = cy + requiredDist * sinP;
    this.baseCamEye[2] = cz + requiredDist * cosP;

    this._updateCameraMatrices();
  }

  _updateCameraMatrices() {
    let sx = 0, sy = 0, sz = 0;
    if (this.shakeTime > 0) {
      const decay = this.shakeTime / Math.max(0.001, this.shakeDuration);
      const amp = this.shakeIntensity * decay;
      sx = (Math.sin(this.time * 95.0) * 0.7 + Math.cos(this.time * 143.0) * 0.3) * amp;
      sy = Math.sin(this.time * 121.0) * amp * 0.6;
      sz = Math.cos(this.time * 107.0) * amp * 0.5;
    }

    this.camEye[0] = this.baseCamEye[0] + sx;
    this.camEye[1] = this.baseCamEye[1] + sy;
    this.camEye[2] = this.baseCamEye[2] + sz;

    this.camCenter[0] = this.baseCamCenter[0] + sx * 0.5;
    this.camCenter[1] = this.baseCamCenter[1] + sy * 0.5;
    this.camCenter[2] = this.baseCamCenter[2] + sz * 0.5;

    const aspect = this.pixelWidth / Math.max(1, this.pixelHeight);
    mat4Perspective(this.projMat, this.fovRad, aspect, 1.0, 240.0);
    mat4LookAt(this.viewMat, this.camEye, this.camCenter, [0, 1, 0]);
    mat4Multiply(this.viewProj, this.projMat, this.viewMat);
  }

  /**
   * Projects a Control Tower simulation coordinate (simX, simY, simZ) into 2D CSS pixels.
   * Matches WASM_CONTRACT.md: worldX = simX, worldY = simZ, worldZ = simY.
   */
  project(simX, simY, simZ = 0) {
    return projectToScreen(
      simX,
      simZ,
      simY,
      this.viewProj,
      this.cssWidth,
      this.cssHeight
    );
  }

  /**
   * Projects a direct WebGL2 3D world coordinate (worldX, worldY, worldZ) into 2D CSS pixels.
   * Convenient for Live Airspace entities (aircraft, runways, tcas, storm) already in 3D world space.
   */
  projectWorld(worldX, worldY, worldZ) {
    return projectToScreen(
      worldX,
      worldY,
      worldZ,
      this.viewProj,
      this.cssWidth,
      this.cssHeight
    );
  }

  _triggerShake(intensity, duration = 0.18) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = duration;
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  _spawnParticle(p) {
    if (this.particles.length >= 280) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  _processEvents(state) {
    if (!state || typeof state.tick !== 'number') return;
    if (state.tick === this.lastProcessedTick) return;
    this.lastProcessedTick = state.tick;

    const events = state.events;
    if (!Array.isArray(events)) return;

    for (const ev of events) {
      const wx = ev.x;
      const wz = ev.y;
      switch (ev.k) {
        case EVENT_KIND.IGNITE:
          this._triggerShake(0.24, 0.22);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            this._spawnParticle({
              kind: 'flame',
              x: wx + Math.cos(a) * 0.2,
              y: 0.9,
              z: wz + Math.sin(a) * 0.2,
              vx: Math.cos(a) * 1.2,
              vy: 1.8 + Math.random() * 1.2,
              vz: Math.sin(a) * 1.2,
              scale: 0.65,
              life: 0.45,
              maxLife: 0.45,
              color: [1.0, 0.55, 0.1],
            });
          }
          break;
        case EVENT_KIND.CLEARANCE_OK:
          this.radioFlashTime = 0.48;
          this.radioFlashColor = [0.22, 1.0, 0.48];
          for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 0.8 + Math.random() * 1.8;
            this._spawnParticle({
              kind: 'dust',
              x: wx,
              y: 1.15,
              z: wz,
              vx: Math.cos(a) * spd,
              vy: 2.2 + Math.random() * 1.4,
              vz: Math.sin(a) * spd,
              scale: 0.42,
              life: 0.52,
              maxLife: 0.52,
              color: i % 2 === 0 ? [0.28, 1.0, 0.55] : [0.38, 0.85, 1.0],
            });
          }
          break;
        case EVENT_KIND.CLEARANCE_BAD:
          this._triggerShake(0.20, 0.18);
          this.radioFlashTime = 0.48;
          this.radioFlashColor = [1.0, 0.18, 0.18];
          break;
        case EVENT_KIND.RUNWAY_BLOCKED:
          this._triggerShake(0.12, 0.12);
          this.radioFlashTime = 0.55;
          this.radioFlashColor = [1.0, 0.68, 0.08];
          break;
        case EVENT_KIND.GROUND_CLEARED:
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            this._spawnParticle({
              kind: 'spark',
              x: wx + Math.cos(a) * 0.2,
              y: 1.25,
              z: wz + Math.sin(a) * 0.2,
              vx: Math.cos(a) * 1.5,
              vy: 1.8,
              vz: Math.sin(a) * 1.5,
              scale: 0.52,
              life: 0.40,
              maxLife: 0.40,
              color: [0.35, 1.0, 0.55],
            });
          }
          break;
        case EVENT_KIND.TCAS_RESOLVED:
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            this._spawnParticle({
              kind: 'spark',
              x: wx + Math.cos(a) * 0.25,
              y: 1.25,
              z: wz + Math.sin(a) * 0.25,
              vx: Math.cos(a) * 2.0,
              vy: 2.2,
              vz: Math.sin(a) * 2.0,
              scale: 0.6,
              life: 0.50,
              maxLife: 0.50,
              color: [0.25, 1.0, 0.62],
            });
          }
          break;
        case EVENT_KIND.TCAS_FAIL:
          this._triggerShake(0.32, 0.28);
          break;
        case EVENT_KIND.STORM_START:
          this.lightningTimer = 0.25;
          break;
        case EVENT_KIND.FALL_VOID:
          this._triggerShake(0.16, 0.15);
          break;
        case EVENT_KIND.DASH:
          for (let i = 0; i < 5; i++) {
            this._spawnParticle({
              kind: 'dust',
              x: wx + (Math.random() - 0.5) * 0.3,
              y: 0.15,
              z: wz + (Math.random() - 0.5) * 0.3,
              vx: (Math.random() - 0.5) * 0.9,
              vy: 0.6 + Math.random() * 0.6,
              vz: (Math.random() - 0.5) * 0.9,
              scale: 0.55,
              life: 0.32,
              maxLife: 0.32,
              color: [0.92, 0.95, 0.98],
            });
          }
          break;
        case EVENT_KIND.DASH_BUMP:
          this._triggerShake(0.10, 0.10);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            this._spawnParticle({
              kind: 'spark',
              x: wx,
              y: 0.65,
              z: wz,
              vx: Math.cos(a) * 2.2,
              vy: 1.5,
              vz: Math.sin(a) * 2.2,
              scale: 0.55,
              life: 0.25,
              maxLife: 0.25,
              color: [1.0, 0.92, 0.3],
            });
          }
          break;
        case EVENT_KIND.PORTAL_WARP:
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            this._spawnParticle({
              kind: 'spark',
              x: wx + Math.cos(a) * 0.25,
              y: 0.45,
              z: wz + Math.sin(a) * 0.25,
              vx: Math.cos(a) * 1.4,
              vy: 1.4,
              vz: Math.sin(a) * 1.4,
              scale: 0.6,
              life: 0.32,
              maxLife: 0.32,
              color: [0.25, 0.9, 1.0],
            });
          }
          break;
      }
    }
  }

  _updateParticles(state, dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'smoke' || p.kind === 'foam') {
        p.scale += dt * 0.7;
      }
    }

    if (!state) return;

    // 1. Continuous fire & smoke puffs on burning consoles
    this.fireSpawnAccum += dt;
    if (this.fireSpawnAccum >= 0.08 && Array.isArray(state.stations)) {
      this.fireSpawnAccum = 0;
      for (const st of state.stations) {
        if (st.fire > 0.01) {
          this._spawnParticle({
            kind: 'smoke',
            x: st.x + 0.5 + (Math.random() - 0.5) * 0.35,
            y: 1.35,
            z: st.y + 0.5 + (Math.random() - 0.5) * 0.35,
            vx: (Math.random() - 0.5) * 0.35,
            vy: 1.15 + Math.random() * 0.4,
            vz: (Math.random() - 0.5) * 0.35,
            scale: 0.45 * clamp(st.fire, 0.4, 1.0),
            life: 0.75,
            maxLife: 0.75,
            color: [0.22, 0.24, 0.28],
          });
        }
      }
    }

    // 2. Smoking Mayday aircraft trails & landing tire-smoke puffs
    this.aircraftSmokeAccum += dt;
    if (this.aircraftSmokeAccum >= 0.055 && Array.isArray(state.aircraft)) {
      this.aircraftSmokeAccum = 0;
      for (const ac of state.aircraft) {
        if (ac.smoking) {
          // Trailing dark gray + occasional orange ember smoke behind Mayday aircraft
          const yaw = ac.yaw || 0;
          const tailX = ac.x - Math.cos(yaw) * 1.15;
          const tailZ = ac.z + Math.sin(yaw) * 1.15;
          const isEmber = Math.random() < 0.28;
          this._spawnParticle({
            kind: 'smoke',
            x: tailX + (Math.random() - 0.5) * 0.25,
            y: (ac.y || 0.2) + 0.25 + (Math.random() - 0.5) * 0.15,
            z: tailZ + (Math.random() - 0.5) * 0.25,
            vx: -Math.cos(yaw) * 0.6 + (Math.random() - 0.5) * 0.4,
            vy: 0.45 + Math.random() * 0.35,
            vz: Math.sin(yaw) * 0.6 + (Math.random() - 0.5) * 0.4,
            scale: isEmber ? 0.55 : 0.72,
            life: 0.95,
            maxLife: 0.95,
            color: isEmber ? [0.95, 0.42, 0.10] : [0.24, 0.26, 0.31],
          });
        } else if (ac.kind === 3 && (ac.y || 0) < 0.32 && Math.random() < 0.35) {
          // Subtle white tire smoke on landing rollout
          this._spawnParticle({
            kind: 'dust',
            x: ac.x - 0.3 + (Math.random() - 0.5) * 0.3,
            y: 0.10,
            z: ac.z + (Math.random() - 0.5) * 0.3,
            vx: -0.8,
            vy: 0.45,
            vz: (Math.random() - 0.5) * 0.4,
            scale: 0.48,
            life: 0.45,
            maxLife: 0.45,
            color: [0.92, 0.95, 0.98],
          });
        }
      }
    }

    // 3. Storm cell rain streaks & occasional lightning flashes
    if (state.storm && state.storm.active) {
      if (this.lightningTimer > 0) {
        this.lightningTimer = Math.max(0, this.lightningTimer - dt);
      } else {
        this.lightningCooldown -= dt;
        if (this.lightningCooldown <= 0) {
          this.lightningTimer = 0.22;
          this.lightningCooldown = 1.6 + Math.random() * 2.2;
          this.lightningSeed = Math.random() * 100;
        }
      }

      this.stormRainAccum += dt;
      if (this.stormRainAccum >= 0.045) {
        this.stormRainAccum = 0;
        this._spawnParticle({
          kind: 'rain',
          x: state.storm.x + (Math.random() - 0.5) * 4.2,
          y: 2.6 + Math.random() * 0.4,
          z: state.storm.z + (Math.random() - 0.5) * 2.0,
          vx: -1.1,
          vy: -7.5,
          vz: 0.2,
          scale: 0.32,
          life: 0.36,
          maxLife: 0.36,
          color: [0.62, 0.84, 1.0],
        });
      }
    } else {
      this.lightningTimer = 0;
    }

    // 4. Continuous extinguisher foam & dash dust from players
    if (Array.isArray(state.players)) {
      for (const pl of state.players) {
        if (pl.respawn_t > 0) continue;
        if (pl.spraying) {
          const dir = DIR_VEC[pl.dir] || DIR_VEC[2];
          for (let i = 0; i < 2; i++) {
            const spread = (Math.random() - 0.5) * 0.65;
            const vx = dir[0] * 4.4 - dir[1] * spread * 2.4;
            const vz = dir[1] * 4.4 + dir[0] * spread * 2.4;
            this._spawnParticle({
              kind: 'foam',
              x: pl.x + dir[0] * 0.42,
              y: 0.58 + (Math.random() - 0.5) * 0.14,
              z: pl.y + dir[1] * 0.42,
              vx,
              vy: 0.35 + (Math.random() - 0.5) * 0.4,
              vz,
              scale: 0.38,
              life: 0.38,
              maxLife: 0.38,
              color: [0.90, 0.98, 1.0],
            });
          }
        }
        if (pl.dashing && Math.random() < 0.65) {
          this._spawnParticle({
            kind: 'dust',
            x: pl.x + (Math.random() - 0.5) * 0.2,
            y: 0.12,
            z: pl.y + (Math.random() - 0.5) * 0.2,
            vx: -pl.vx * 0.12,
            vy: 0.5,
            vz: -pl.vy * 0.12,
            scale: 0.42,
            life: 0.24,
            maxLife: 0.24,
            color: [0.94, 0.96, 0.99],
          });
        }
      }
    }

    // 5. Wind streak ribbons when crosswind is warning or blowing
    if (state.wind && state.wind.state > 0 && this.levelStatic) {
      const rate = state.wind.state === 2 ? 0.045 : 0.14;
      this.windSpawnAccum += dt;
      if (this.windSpawnAccum >= rate) {
        this.windSpawnAccum = 0;
        const W = this.levelStatic.width;
        const H = this.levelStatic.height;
        const dx = state.wind.dx || 1.0;
        const dy = state.wind.dy || 0.0;
        const speed = state.wind.state === 2 ? 12.0 : 5.5;
        const startX = dx >= 0 ? -1.5 : W + 1.5;
        const startZ = Math.random() * H;
        this._spawnParticle({
          kind: 'wind',
          x: startX,
          y: 0.35 + Math.random() * 1.1,
          z: startZ,
          vx: dx * speed,
          vy: 0,
          vz: dy * speed,
          scale: state.wind.state === 2 ? 1.15 : 0.75,
          life: (W + 3.0) / Math.max(2.0, Math.abs(dx * speed)),
          maxLife: 1.5,
          color: [0.85, 0.96, 1.0],
        });
      }
    }
  }

  _drawMesh(mesh, modelMat, tint = WHITE_TINT, emissive = ZERO_EMISSIVE, highlight = 0, gloss = 0, aoFloor = 0) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.u.model, false, modelMat);
    gl.uniform4fv(this.u.tint, tint);
    gl.uniform3fv(this.u.emissive, emissive);
    gl.uniform1f(this.u.highlight, highlight);
    gl.uniform1f(this.u.gloss, gloss);
    gl.uniform1f(this.u.aoFloor, aoFloor);

    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.vertexCount);
  }

  _drawItem(item, wx, wy, wz, rotY = 0, scale = 1.0) {
    if (!item || !item.k) return;
    const mesh = this.meshes[`item${item.k}`];
    if (!mesh) return;

    const m = this.modelMat;
    mat4FromTYScale(m, wx, wy, wz, rotY, scale, scale, scale);

    let emissive = ZERO_EMISSIVE;
    let gloss = 0.22;
    if (item.k === 2) {
      emissive = [0.02, 0.08, 0.18]; // StripCleared blue glow
    } else if (item.k === 3) {
      emissive = [0.02, 0.16, 0.20]; // StripRadar cyan glow
    } else if (item.k === 4) {
      emissive = [0.16, 0.09, 0.01]; // StripDiverted amber glow
    } else if (item.k === 5) {
      // StripMayday pulses crimson/gold urgently!
      const p = 0.55 + 0.45 * Math.sin(this.time * 12.0);
      emissive = [0.52 * p, 0.12 * p, 0.04 * p];
      gloss = 0.45;
    } else if (item.k === 7) {
      gloss = 0.48; // Extinguisher metallic sheen
    }

    this._drawMesh(mesh, m, WHITE_TINT, emissive, 0, gloss, 0);
  }

  _drawTowerEnclosure() {
    const lvl = this.levelStatic;
    const W = lvl ? lvl.width : 14;
    const m = this.modelMat;

    // Low cutaway control tower parapet along north glass wall (z = -0.08)
    mat4FromTYScale(m, W * 0.5, 0, -0.08, 0, W + 0.16, 1, 1);
    this._drawMesh(this.meshes.towerParapet, m, WHITE_TINT, ZERO_EMISSIVE, 0, 0.25, 0);

    // Thin angled steel panoramic window mullions framing the airfield view
    const mullionCount = Math.max(4, Math.round(W / 3.5));
    for (let i = 0; i <= mullionCount; i++) {
      const mx = (i / mullionCount) * W;
      mat4FromTYScale(m, mx, 0.36, -0.10, 0, 1, 1, 1);
      this._drawMesh(this.meshes.towerMullion, m, WHITE_TINT, ZERO_EMISSIVE, 0, 0.35, 0);
    }
  }

  _drawRunways(state) {
    const lvl = this.levelStatic;
    const W = lvl ? lvl.width : 14;
    const centerX = W * 0.5;
    const runwayLen = W + 28;
    const runwayWidth = 2.35;
    const m = this.modelMat;

    // Expansive airfield grass/apron ground plane behind the tower glass
    mat4FromTYScale(m, centerX, 0, -7.8, 0, runwayLen + 10, 1, 16.0);
    this._drawMesh(this.meshes.airfieldGround, m, WHITE_TINT, ZERO_EMISSIVE, 0, 0.02, 0);

    // Determine runways list from state (fallback to 1 or 2 from levelStatic)
    let runways = state && Array.isArray(state.runways) && state.runways.length > 0 ? state.runways : null;
    if (!runways) {
      const count = lvl && lvl.runway_count >= 2 ? 2 : 1;
      runways = [{ id: 0, z: -3.2, occupied: false, storm_blocked: false, clearing_progress: 0 }];
      if (count >= 2) {
        runways.push({ id: 1, z: -6.2, occupied: false, storm_blocked: false, clearing_progress: 0 });
      }
    }

    // Connecting taxiway stubs between runway(s) and apron
    const taxiTint = [0.22, 0.27, 0.34, 1];
    for (const tx of [centerX - 4.0, centerX + 4.0]) {
      const maxDepth = runways.length >= 2 ? 6.2 : 3.2;
      mat4FromTYScale(m, tx, -0.055, -maxDepth * 0.5, 0, 1.35, 1, maxDepth);
      this._drawMesh(this.meshes.runwayAsphalt, m, taxiTint, ZERO_EMISSIVE, 0, 0.05, 0);
      // Yellow taxiway centerline
      mat4FromTYScale(m, tx, -0.004, -maxDepth * 0.5, 0, 0.10, 1, maxDepth - 0.6);
      this._drawMesh(this.meshes.unitQuadBox, m, [0.92, 0.76, 0.14, 1]);
    }

    const whiteTint = [0.95, 0.97, 1.0, 1];
    const yellowTint = [0.94, 0.78, 0.16, 1];

    for (const rwy of runways) {
      const rz = typeof rwy.z === 'number' ? rwy.z : -3.2;
      const occupied = Boolean(rwy.occupied);
      const stormBlocked = Boolean(rwy.storm_blocked);
      const clearing = (rwy.clearing_progress || 0) > 0.01;

      // Dark asphalt runway slab
      const asphaltTint = stormBlocked
        ? [0.76, 0.78, 0.95, 1]
        : occupied
          ? [1.05, 0.92, 0.88, 1]
          : WHITE_TINT;
      mat4FromTYScale(m, centerX, -0.01, rz, 0, runwayLen, 1, runwayWidth);
      this._drawMesh(this.meshes.runwayAsphalt, m, asphaltTint, ZERO_EMISSIVE, 0, 0.06, 0);

      // Edge lines
      mat4FromTYScale(m, centerX, 0.0, rz - runwayWidth * 0.44, 0, runwayLen, 1, 0.07);
      this._drawMesh(this.meshes.unitQuadBox, m, whiteTint);
      mat4FromTYScale(m, centerX, 0.0, rz + runwayWidth * 0.44, 0, runwayLen, 1, 0.07);
      this._drawMesh(this.meshes.unitQuadBox, m, whiteTint);

      // White threshold piano-key bars near both ends of the visible runway
      for (const tx of [0.6, W - 0.6]) {
        for (let k = -2; k <= 2; k++) {
          mat4FromTYScale(m, tx, 0.002, rz + k * 0.34, 0, 1.05, 1, 0.14);
          this._drawMesh(this.meshes.unitQuadBox, m, whiteTint);
        }
      }

      // Dashed white runway centerline
      const startX = Math.floor(centerX - runwayLen * 0.42);
      const endX = Math.ceil(centerX + runwayLen * 0.42);
      for (let x = startX; x <= endX; x += 2.2) {
        if (Math.abs(x - 0.6) < 1.1 || Math.abs(x - (W - 0.6)) < 1.1) continue;
        mat4FromTYScale(m, x, 0.002, rz, 0, 1.1, 1, 0.12);
        this._drawMesh(this.meshes.unitQuadBox, m, clearing ? [0.35, 1.0, 0.65, 1] : whiteTint);
      }

      // Runway edge lights (dynamic status colors!)
      const lightStart = -2;
      const lightEnd = W + 2;
      for (let x = lightStart; x <= lightEnd; x += 2.0) {
        let tintN, emN, tintS, emS;
        if (stormBlocked) {
          // Electric purple/blue pulsing when storm-blocked
          const p = 0.45 + 0.55 * Math.sin(this.time * 9.0 + x * 0.5);
          tintN = [0.65, 0.45, 1.0, 1];
          emN = [0.65 * p, 0.35 * p, 1.2 * p];
          tintS = [0.35, 0.68, 1.0, 1];
          emS = [0.30 * p, 0.65 * p, 1.2 * p];
        } else if (occupied) {
          // Pulsing amber/red warning when occupied!
          const p = 0.35 + 0.65 * Math.sin(this.time * 10.0 - x * 0.4);
          tintN = [1.0, 0.25, 0.15, 1];
          emN = [1.2 * p, 0.22 * p, 0.08 * p];
          tintS = [1.0, 0.68, 0.10, 1];
          emS = [1.1 * p, 0.62 * p, 0.08 * p];
        } else {
          // Clear runway: crisp sequenced cyan/white & warm amber approach lights
          const wave = 0.55 + 0.45 * Math.sin(this.time * 4.5 - x * 0.55);
          tintN = [0.95, 0.92, 0.65, 1];
          emN = [0.85 * wave, 0.72 * wave, 0.25 * wave];
          tintS = [0.55, 0.95, 1.0, 1];
          emS = [0.22 * wave, 0.80 * wave, 1.0 * wave];
        }

        mat4FromTYScale(m, x, 0.0, rz - runwayWidth * 0.50, 0, 1, 1, 1);
        this._drawMesh(this.meshes.runwayLight, m, tintN, emN);

        mat4FromTYScale(m, x, 0.0, rz + runwayWidth * 0.50, 0, 1, 1, 1);
        this._drawMesh(this.meshes.runwayLight, m, tintS, emS);
      }

      // Subtle yellow holding-point bars if clearing
      if (clearing) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 12.0);
        mat4FromTYScale(m, centerX, 0.008, rz, 0, (rwy.clearing_progress || 0) * W * 0.6, 1, 0.22);
        this._drawMesh(this.meshes.unitQuadBox, m, yellowTint, [0.2 * pulse, 0.9 * pulse, 0.4 * pulse]);
      }
    }
  }

  _drawAircraft(state) {
    if (!state || !Array.isArray(state.aircraft)) return;
    const m = this.modelMat;

    for (const ac of state.aircraft) {
      const ax = ac.x || 0;
      const ay = ac.y || 0;
      const az = ac.z || -3.2;
      const yaw = ac.yaw || 0;
      const pitch = ac.pitch || 0;
      const roll = ac.roll || 0;
      const kind = ac.kind || 0;
      const livery = AIRCRAFT_LIVERIES[kind % AIRCRAFT_LIVERIES.length];
      const isTcas = kind === 7 || kind === 8;
      const isMayday = kind === 6 || Boolean(ac.smoking);

      // Soft ground shadow projected onto tarmac directly beneath aircraft (worldY = 0.02)
      const shadowScale = clamp(1.0 - ay * 0.11, 0.30, 1.0);
      const shadowAlpha = clamp(0.55 - ay * 0.06, 0.16, 0.55);
      mat4FromTYScale(m, ax, 0.02, az, yaw, 2.9 * shadowScale, 1, 2.2 * shadowScale);
      this._drawMesh(this.meshes.shadowDisc, m, [0.04, 0.06, 0.11, shadowAlpha]);

      // Full 3D orientation (yaw, pitch, roll) at exact live (x, y, z)
      const scale = isTcas ? 0.92 : 0.86;
      mat4FromAircraftPose(m, ax, ay, az, yaw, pitch, roll, scale);

      let bodyEm = ZERO_EMISSIVE;
      let accentEm = [livery[0] * 0.18, livery[1] * 0.18, livery[2] * 0.18];

      if (isTcas) {
        const p = 0.55 + 0.45 * Math.sin(this.time * 14.0 + (kind === 8 ? Math.PI : 0));
        bodyEm = [0.22 * p, 0.08 * p, 0.08 * p];
        accentEm = [livery[0] * 0.85 * p, livery[1] * 0.85 * p, livery[2] * 0.85 * p];
      } else if (isMayday) {
        const strobe = Math.sin(this.time * 16.0) > 0.2 ? 0.75 : 0.12;
        accentEm = [0.95 * strobe, 0.12 * strobe, 0.10 * strobe];
      }

      this._drawMesh(this.meshes.airplaneBody, m, WHITE_TINT, bodyEm, 0, 0.52, 0);
      this._drawMesh(
        this.meshes.airplaneAccent,
        m,
        [livery[0], livery[1], livery[2], 1],
        accentEm,
        0,
        0.48,
        0
      );
    }
  }

  _drawTcas(state) {
    if (!state || !state.tcas) return;
    const tcas = state.tcas;
    const m = this.modelMat;

    if (tcas.active) {
      const x1 = tcas.x1, y1 = tcas.y1, z1 = tcas.z1;
      const x2 = tcas.x2, y2 = tcas.y2, z2 = tcas.z2;
      const urgency = 1.0 - clamp((tcas.time_left || 0) / Math.max(1, tcas.max_time || 14), 0, 1);
      const pulseFreq = 8.0 + urgency * 14.0;
      const pulse = 0.55 + 0.45 * Math.sin(this.time * pulseFreq);

      // Bright pulsing 3D red collision vector beam connecting the two planes
      const beamThick = 0.085 + 0.04 * pulse;
      mat4FromSegment(m, x1, y1 + 0.35, z1, x2, y2 + 0.35, z2, beamThick);
      this._drawMesh(
        this.meshes.tcasBeam,
        m,
        [1.0, 0.15, 0.12, 1],
        [1.35 * pulse, 0.12 * pulse, 0.08 * pulse],
        0.25 * pulse,
        0,
        0
      );

      // Pulsing red/amber warning sphere at their collision midpoint
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 + 0.35;
      const mz = (z1 + z2) * 0.5;
      const sphereSc = 0.85 + 0.45 * pulse + urgency * 0.3;
      mat4FromTYScale(m, mx, my, mz, this.time * 3.5, sphereSc, sphereSc, sphereSc);
      this._drawMesh(
        this.meshes.tcasSphere,
        m,
        [1.0, 0.22, 0.12, 1],
        [1.4 * pulse, 0.28 * pulse, 0.06 * pulse],
        0.3 * pulse,
        0.2,
        0
      );
    } else if ((tcas.resolved_timer || 0) > 0) {
      // Brief emerald relief glow at separation midpoint
      const f = clamp(tcas.resolved_timer / 1.5, 0, 1);
      const mx = ((tcas.x1 || 0) + (tcas.x2 || 0)) * 0.5;
      const my = ((tcas.y1 || 3.8) + (tcas.y2 || 3.8)) * 0.5 + 0.35;
      const mz = ((tcas.z1 || -5.0) + (tcas.z2 || -5.0)) * 0.5;
      const sc = 0.6 + (1.0 - f) * 1.4;
      mat4FromTYScale(m, mx, my, mz, this.time * 2.0, sc, sc, sc);
      this._drawMesh(
        this.meshes.tcasSphere,
        m,
        [0.2, 1.0, 0.55, 1],
        [0.2 * f, 1.2 * f, 0.5 * f]
      );
    }
  }

  _drawStorm(state) {
    if (!state || !state.storm || !state.storm.active) return;
    const storm = state.storm;
    const sx = storm.x || 7.0;
    const sz = storm.z || -3.2;
    const sy = 3.25 + Math.sin(this.time * 1.6) * 0.14;
    const intensity = clamp(storm.intensity || 1.0, 0.3, 1.2);
    const m = this.modelMat;

    // Billowing dark slate/purple 3D thunderhead hovering over blocked runway
    const flash = this.lightningTimer > 0 ? clamp(this.lightningTimer / 0.22, 0, 1) : 0;
    const cloudEm = [
      0.10 + flash * 0.75,
      0.08 + flash * 0.85,
      0.24 + flash * 1.05,
    ];
    mat4FromTYScale(m, sx, sy, sz, Math.sin(this.time * 0.5) * 0.08, intensity, intensity, intensity);
    this._drawMesh(this.meshes.stormCloud, m, WHITE_TINT, cloudEm, flash * 0.35, 0.05, 0);

    // Jagged bright white/cyan lightning bolt striking down to the runway!
    if (flash > 0.05) {
      const lx0 = sx + Math.sin(this.lightningSeed) * 1.1;
      const lz0 = sz + Math.cos(this.lightningSeed) * 0.4;
      const lx1 = lx0 + Math.cos(this.lightningSeed * 2.1) * 0.55;
      const lx2 = lx0 - Math.sin(this.lightningSeed * 3.3) * 0.45;
      const boltEm = [1.2 * flash, 1.35 * flash, 1.5 * flash];
      const boltTint = [0.88, 0.96, 1.0, 1];

      mat4FromSegment(m, lx0, sy - 0.2, lz0, lx1, sy * 0.55, lz0, 0.09);
      this._drawMesh(this.meshes.tcasBeam, m, boltTint, boltEm, 0.6 * flash);
      mat4FromSegment(m, lx1, sy * 0.55, lz0, lx2, sy * 0.22, lz0, 0.075);
      this._drawMesh(this.meshes.tcasBeam, m, boltTint, boltEm, 0.6 * flash);
      mat4FromSegment(m, lx2, sy * 0.22, lz0, lx2 + 0.2, 0.05, lz0, 0.06);
      this._drawMesh(this.meshes.tcasBeam, m, boltTint, boltEm, 0.6 * flash);
    }
  }

  _getStationStatusColor(stState) {
    switch (stState) {
      case STATION_STATE.WORKING:
        return { tint: [0.3, 0.85, 1.0, 1], em: [0.1, 0.45, 0.7] };
      case STATION_STATE.READY: {
        const p = 0.65 + 0.35 * Math.sin(this.time * 6.0);
        return { tint: [0.25, 1.0, 0.45, 1], em: [0.1 * p, 0.75 * p, 0.25 * p] };
      }
      case STATION_STATE.WARN_SLOW: {
        const p = Math.sin(this.time * Math.PI * 2.0) > 0 ? 1.0 : 0.15;
        return { tint: [1.0, 0.62, 0.10, 1], em: [0.95 * p, 0.38 * p, 0.0] };
      }
      case STATION_STATE.WARN_FAST: {
        const p = Math.sin(this.time * Math.PI * 8.0) > 0 ? 1.0 : 0.08;
        return { tint: [1.0, 0.16, 0.12, 1], em: [1.15 * p, 0.10 * p, 0.05 * p] };
      }
      case STATION_STATE.BURNING: {
        const p = 0.7 + 0.3 * Math.sin(this.time * 18.0);
        return { tint: [1.0, 0.35, 0.05, 1], em: [1.1 * p, 0.35 * p, 0.0] };
      }
      default:
        return { tint: [0.30, 0.38, 0.48, 1], em: ZERO_EMISSIVE };
    }
  }

  render(state, dt = 0.016) {
    const safeDt = clamp(typeof dt === 'number' && isFinite(dt) ? dt : 0.016, 0, 0.1);
    this.time += safeDt;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - safeDt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }
    if (this.radioFlashTime > 0) {
      this.radioFlashTime = Math.max(0, this.radioFlashTime - safeDt);
    }

    this.resize();
    this._processEvents(state);
    this._updateParticles(state, safeDt);
    this._updateCameraMatrices();

    const gl = this.gl;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // ---- PASS 1: Panoramic Daylight Sky & Airfield Horizon Backdrop ----
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.backdropProg);
    gl.uniform1f(this.ub.time, this.time);
    const windInt = state && state.wind ? (state.wind.state === 2 ? 1.0 : state.wind.state === 1 ? 0.4 : 0.0) : 0.0;
    const stormInt = state && state.storm && state.storm.active ? clamp(state.storm.intensity || 1.0, 0, 1) : 0.0;
    const lightFlash = this.lightningTimer > 0 ? clamp(this.lightningTimer / 0.22, 0, 1) : 0.0;
    gl.uniform1f(this.ub.wind, windInt);
    gl.uniform1f(this.ub.storm, stormInt);
    gl.uniform1f(this.ub.lightning, lightFlash);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    // ---- PASS 2: Main 3D Scene (Live Airspace + Cutaway Control Tower) ----
    gl.useProgram(this.dioramaProg);
    gl.uniformMatrix4fv(this.u.viewProj, false, this.viewProj);
    gl.uniform3fv(this.u.sunDir, SUN_DIR);
    gl.uniform3fv(this.u.camPos, this.camEye);

    // Build quick station lookup map + global status flags
    this.stationLookup.clear();
    const lvl = this.levelStatic;
    if (state && Array.isArray(state.stations) && lvl) {
      for (const st of state.stations) {
        this.stationLookup.set(st.y * lvl.width + st.x, st);
      }
    }

    const anyRunwayOccupied = Boolean(
      state && Array.isArray(state.runways) && state.runways.some((r) => r.occupied)
    );
    const tcasActive = Boolean(state && state.tcas && state.tcas.active);

    // 2a. LIVE 3D AIRFIELD, RUNWAYS, AIRCRAFT, TCAS VECTOR & STORM CELL
    this._drawRunways(state);
    this._drawAircraft(state);
    this._drawTcas(state);
    this._drawStorm(state);

    // 2b. CONTROL TOWER PANORAMIC PARAPET & ANGLED MULLIONS
    this._drawTowerEnclosure();

    const m = this.modelMat;

    // 2c. CONTROL TOWER FLOOR TILES & ATC CONSOLES
    if (lvl && Array.isArray(lvl.tiles)) {
      const W = lvl.width;
      const H = lvl.height;
      const convDirs = lvl.conveyor_dirs || [];

      for (let gy = 0; gy < H; gy++) {
        for (let gx = 0; gx < W; gx++) {
          const idx = gy * W + gx;
          const kind = lvl.tiles[idx];
          if (kind === TILE.VOID) continue;

          const wx = gx + 0.5;
          const wz = gy + 0.5;
          const st = this.stationLookup.get(idx);

          // Floor-level tiles
          if (kind === TILE.FLOOR) {
            mat4FromTYScale(m, wx, 0, wz, 0, 1, 1, 1);
            const tint = (gx + gy) % 2 === 0 ? WHITE_TINT : [0.94, 0.96, 0.99, 1];
            this._drawMesh(this.meshes.floorTile, m, tint, ZERO_EMISSIVE, 0, 0.12, 0);
            continue;
          }

          if (kind === TILE.SLICK_FLOOR) {
            mat4FromTYScale(m, wx, 0, wz, 0, 1, 1, 1);
            this._drawMesh(this.meshes.slickFloorTile, m, WHITE_TINT, [0.02, 0.09, 0.16], 0, 0.88, 0);
            continue;
          }

          if (kind === TILE.CONVEYOR) {
            const dir = convDirs[idx] < 4 ? convDirs[idx] : 1;
            const yaw = DIR_YAW[dir];
            mat4FromTYScale(m, wx, 0, wz, yaw, 1, 1, 1);
            this._drawMesh(this.meshes.conveyorBase, m, WHITE_TINT, [0.0, 0.06, 0.10], 0, 0.25, 0);

            // Animated scrolling cyan chevrons
            const phase = (this.time * 1.1) % 1.0;
            const dVec = DIR_VEC[dir];
            for (const offset of [phase - 0.5, phase - 1.5]) {
              if (offset < -0.44 || offset > 0.44) continue;
              mat4FromTYScale(m, wx + dVec[0] * offset, 0.01, wz + dVec[1] * offset, yaw, 1, 1, 1);
              this._drawMesh(this.meshes.conveyorArrow, m, WHITE_TINT, [0.08, 0.42, 0.55], 0, 0.3, 0);
            }
            continue;
          }

          if (kind === TILE.PORTAL) {
            mat4FromTYScale(m, wx, 0, wz, 0, 1, 1, 1);
            this._drawMesh(this.meshes.portalBase, m, WHITE_TINT, ZERO_EMISSIVE, 0, 0.35, 0);

            const pair = this.portalMap.get(idx) || 0;
            const pCol = PORTAL_COLORS[pair % PORTAL_COLORS.length];
            const pulse = 0.72 + 0.28 * Math.sin(this.time * 5.0 + pair * 1.7);
            const hoverY = 0.04 + 0.03 * Math.sin(this.time * 4.0);
            mat4FromTYScale(m, wx, hoverY, wz, this.time * 1.8, 1, 1, 1);
            this._drawMesh(
              this.meshes.portalRing,
              m,
              [pCol[0], pCol[1], pCol[2], 1],
              [pCol[0] * 0.85 * pulse, pCol[1] * 0.85 * pulse, pCol[2] * 0.85 * pulse],
              0,
              0.45,
              0
            );
            continue;
          }

          // Elevated ATC Consoles & Structural Pillars
          mat4FromTYScale(m, wx, 0, wz, 0, 1, 1, 1);

          let sparkEm = ZERO_EMISSIVE;
          if (state && state.spark && state.spark.active && state.spark.x === gx && state.spark.y === gy) {
            const flash = 0.5 + 0.5 * Math.sin(this.time * 26.0);
            sparkEm = [0.95 * flash, 0.78 * flash, 0.15 * flash];
          }

          switch (kind) {
            case TILE.WALL:
              this._drawMesh(this.meshes.wall, m, WHITE_TINT, sparkEm, 0, 0.15, 0.7);
              break;
            case TILE.DESK:
              this._drawMesh(this.meshes.desk, m, WHITE_TINT, sparkEm, 0, 0.2, 0.75);
              break;
            case TILE.STRIP_PRINTER: {
              this._drawMesh(this.meshes.stripPrinter, m, WHITE_TINT, sparkEm, 0, 0.2, 0.75);
              const blink = Math.sin(this.time * 4.5) > -0.2 ? 1.0 : 0.2;
              this._drawMesh(
                this.meshes.stripPrinterLed,
                m,
                [0.2, 0.92, 1.0, 1],
                [0.1 * blink, 0.85 * blink, 1.0 * blink]
              );
              break;
            }
            case TILE.CLEARANCE_DESK: {
              const working = st && st.state === STATION_STATE.WORKING;
              const em = working ? [0.06, 0.24, 0.48] : sparkEm;
              this._drawMesh(this.meshes.clearanceDesk, m, WHITE_TINT, em, 0, 0.25, 0.75);
              break;
            }
            case TILE.RADAR_CONSOLE: {
              this._drawMesh(this.meshes.radarConsole, m, WHITE_TINT, sparkEm, 0, 0.35, 0.75);
              // Rotating glowing green CRT sweep hand
              const sweepSpeed = st && st.state === STATION_STATE.WORKING ? 6.5 : 2.6;
              mat4FromTRS(m, wx, 1.16, wz + 0.19, -0.18, 0, -this.time * sweepSpeed, 1, 1, 1);
              this._drawMesh(this.meshes.radarSweep, m, WHITE_TINT, [0.25, 0.95, 0.38]);
              // Dynamic status ring
              mat4FromTYScale(m, wx, 0, wz, 0, 1, 1, 1);
              const status = this._getStationStatusColor(st ? st.state : 0);
              this._drawMesh(this.meshes.radarRing, m, status.tint, status.em, 0, 0.4, 0);
              break;
            }
            case TILE.DIVERT_CONSOLE: {
              const working = st && st.state === STATION_STATE.WORKING;
              const em = working ? [0.18, 0.10, 0.02] : sparkEm;
              this._drawMesh(this.meshes.divertConsole, m, WHITE_TINT, em, 0, 0.32, 0.75);
              const status = this._getStationStatusColor(st ? st.state : 0);
              this._drawMesh(this.meshes.divertRing, m, status.tint, status.em, 0, 0.4, 0);
              break;
            }
            case TILE.TOWER_RADIO: {
              this._drawMesh(this.meshes.towerRadio, m, WHITE_TINT, sparkEm, 0, 0.3, 0.75);
              let lightTint = [0.22, 0.98, 0.50, 1];
              const pulse = 0.55 + 0.45 * Math.sin(this.time * 4.0);
              let lightEm = [0.12 * pulse, 0.85 * pulse, 0.36 * pulse];
              if (this.radioFlashTime > 0) {
                const f = this.radioFlashTime / 0.48;
                lightTint = [this.radioFlashColor[0], this.radioFlashColor[1], this.radioFlashColor[2], 1];
                lightEm = [
                  this.radioFlashColor[0] * (0.4 + 0.9 * f),
                  this.radioFlashColor[1] * (0.4 + 0.9 * f),
                  this.radioFlashColor[2] * (0.4 + 0.9 * f),
                ];
              } else if (state && state.radio_alert && state.radio_alert.t > 0) {
                const warnP = Math.sin(this.time * 16.0) > 0 ? 1.0 : 0.25;
                if (state.radio_alert.code === 3) {
                  lightTint = [1.0, 0.2, 0.2, 1];
                  lightEm = [1.2 * warnP, 0.15 * warnP, 0.15 * warnP];
                } else {
                  lightTint = [1.0, 0.68, 0.1, 1];
                  lightEm = [1.1 * warnP, 0.65 * warnP, 0.08 * warnP];
                }
              }
              this._drawMesh(this.meshes.towerRadioLights, m, lightTint, lightEm);
              break;
            }
            case TILE.GROUND_CONTROL: {
              const working = st && st.state === STATION_STATE.WORKING;
              const em = working ? [0.08, 0.28, 0.12] : sparkEm;
              this._drawMesh(this.meshes.groundControl, m, WHITE_TINT, em, 0, 0.28, 0.75);
              // Flashing amber beacon whenever any runway is occupied!
              if (anyRunwayOccupied) {
                const p = 0.25 + 0.75 * Math.abs(Math.sin(this.time * 8.5));
                this._drawMesh(
                  this.meshes.groundBeacon,
                  m,
                  [1.0, 0.72, 0.08, 1],
                  [1.2 * p, 0.72 * p, 0.06 * p]
                );
              } else {
                this._drawMesh(
                  this.meshes.groundBeacon,
                  m,
                  [0.25, 0.85, 0.45, 1],
                  [0.05, 0.25, 0.10]
                );
              }
              break;
            }
            case TILE.TCAS_CONSOLE: {
              this._drawMesh(this.meshes.tcasConsole, m, WHITE_TINT, sparkEm, 0, 0.3, 0.75);
              if (tcasActive) {
                // Big glowing red dome button pulses violently during active TCAS emergency!
                const p = 0.35 + 0.65 * Math.abs(Math.sin(this.time * 14.0));
                const bScale = 1.0 + 0.12 * p;
                mat4FromTYScale(m, wx, 0, wz, 0, bScale, 1.0 + 0.08 * p, bScale);
                this._drawMesh(
                  this.meshes.tcasButton,
                  m,
                  [1.0, 0.14, 0.10, 1],
                  [1.4 * p, 0.14 * p, 0.08 * p],
                  0.25 * p
                );
              } else {
                this._drawMesh(
                  this.meshes.tcasButton,
                  m,
                  [0.65, 0.15, 0.15, 1],
                  [0.18, 0.02, 0.02]
                );
              }
              break;
            }
            case TILE.SHREDDER:
              this._drawMesh(this.meshes.shredder, m, WHITE_TINT, sparkEm, 0, 0.18, 0.75);
              break;
          }
        }
      }
    }

    // 2d. Moving Tower Catwalk Platforms
    if (state && Array.isArray(state.platforms)) {
      for (const pl of state.platforms) {
        const cx = pl.x + pl.w * 0.5;
        const cz = pl.y + pl.h * 0.5;
        const warning = pl.state === 1 || (pl.warn_t && pl.warn_t > 0);
        const flash = warning ? (Math.sin(this.time * 16.0) > 0 ? 0.65 : 0.12) : 0.0;
        const em = warning ? [0.95 * flash, 0.55 * flash, 0.05 * flash] : ZERO_EMISSIVE;
        mat4FromTYScale(m, cx, 0, cz, 0, pl.w, 1, pl.h);
        this._drawMesh(this.meshes.platform, m, WHITE_TINT, em, 0, 0.25, 0);
      }
    }

    // 2e. Bright White Tile-Selection Highlights for each active controller
    if (state && Array.isArray(state.players) && lvl) {
      const W = lvl.width;
      const H = lvl.height;
      for (const pl of state.players) {
        if (pl.respawn_t > 0) continue;
        const tx = pl.tx;
        const ty = pl.ty;
        if (tx < 0 || tx >= W || ty < 0 || ty >= H) continue;
        const kind = lvl.tiles[ty * W + tx];
        const hy = isElevatedTile(kind) ? 0.87 : 0.04;
        const pulse = 0.82 + 0.18 * Math.sin(this.time * 10.0);
        mat4FromTYScale(m, tx + 0.5, hy, ty + 0.5, 0, 1, 1, 1);
        this._drawMesh(
          this.meshes.highlightFrame,
          m,
          WHITE_TINT,
          [0.95 * pulse, 0.98 * pulse, 1.0 * pulse],
          0.95,
          0,
          0
        );
      }
    }

    // 2f. Flight Strips / Items sitting on Consoles + 3D Electrical Fire Cones
    if (state && Array.isArray(state.stations) && lvl) {
      for (const st of state.stations) {
        const wx = st.x + 0.5;
        const wz = st.y + 0.5;
        const tileKind = lvl.tiles[st.y * lvl.width + st.x];

        if (st.item) {
          const baseH =
            tileKind === TILE.RADAR_CONSOLE ? 1.50 :
            tileKind === TILE.DIVERT_CONSOLE ? 1.44 :
            tileKind === TILE.CLEARANCE_DESK ? 1.08 :
            0.85;
          const bob = st.state === STATION_STATE.READY ? Math.abs(Math.sin(this.time * 5.5)) * 0.09 : 0;
          this._drawItem(st.item, wx, baseH + bob, wz, 0, 1.0);
        }

        if (st.fire > 0.01) {
          const intensity = clamp(st.fire, 0.25, 1.2);
          for (let f = 0; f < 3; f++) {
            const ang = this.time * 4.5 + f * 2.1;
            const fx = wx + Math.cos(ang) * 0.16;
            const fz = wz + Math.sin(ang) * 0.16;
            const flicker = 0.85 + 0.35 * Math.sin(this.time * 22.0 + f * 3.1);
            const sc = intensity * (f === 0 ? 1.15 : 0.8) * flicker;
            const col = f === 0 ? [1.0, 0.85, 0.18, 1] : [1.0, 0.38, 0.08, 1];
            const em = f === 0 ? [1.0, 0.72, 0.1] : [1.0, 0.28, 0.02];
            mat4FromTYScale(m, fx, 0.85, fz, ang, sc, sc * 1.35, sc);
            this._drawMesh(this.meshes.flameCone, m, col, em);
          }
        }
      }
    }

    // 2g. Electrical Spark Surge Telegraph Bolts (Level 7)
    if (state && state.spark && state.spark.active) {
      const sx = state.spark.x + 0.5;
      const sz = state.spark.y + 0.5;
      for (let i = 0; i < 3; i++) {
        const a = this.time * 12.0 + i * 2.1;
        const sc = 0.75 + 0.4 * Math.sin(this.time * 32.0 + i);
        mat4FromTYScale(m, sx + Math.cos(a) * 0.18, 0.95, sz + Math.sin(a) * 0.18, a, sc, sc, sc);
        this._drawMesh(this.meshes.sparkBolt, m, [1.0, 0.96, 0.45, 1], [1.0, 0.92, 0.2]);
      }
    }

    // 2h. Loose & Thrown Flight Strips (with ground shadow disc)
    if (state && Array.isArray(state.loose)) {
      for (const li of state.loose) {
        const wx = li.x;
        const wy = li.z || 0;
        const wz = li.y;

        const shadowScale = clamp(1.0 - wy * 0.18, 0.35, 1.0);
        mat4FromTYScale(m, wx, 0.015, wz, 0, shadowScale * 0.75, 1, shadowScale * 0.75);
        this._drawMesh(this.meshes.shadowDisc, m, [0.05, 0.08, 0.14, 0.55]);

        const spin = li.thrown ? this.time * 9.0 + (li.id || 0) : 0;
        this._drawItem(li.item, wx, wy + 0.02, wz, spin, 1.0);
      }
    }

    // 2i. ATC Controllers (1-5P) with Squash-and-Stretch, Geometric Floor Rings & Held Items
    if (state && Array.isArray(state.players)) {
      const isSolo = state.players.length === 2 && typeof state.active_solo_idx === 'number';
      for (let i = 0; i < state.players.length; i++) {
        const pl = state.players[i];
        const colorIdx = (typeof pl.color === 'number' ? pl.color : i) % PLAYER_COLORS.length;
        const pCol = PLAYER_COLORS[colorIdx];
        const ringMesh = this.meshes[`ring${colorIdx}`] || this.meshes.ring0;

        if (pl.respawn_t > 0) {
          const pulse = 0.4 + 0.4 * Math.sin(this.time * 10.0);
          mat4FromTYScale(m, pl.x, 0.03, pl.y, 0, 0.85, 1, 0.85);
          this._drawMesh(ringMesh, m, [pCol[0], pCol[1], pCol[2], 0.5], [pCol[0] * pulse, pCol[1] * pulse, pCol[2] * pulse]);
          continue;
        }

        const wx = pl.x;
        const wz = pl.y;
        const yaw = DIR_YAW[pl.dir] !== undefined ? DIR_YAW[pl.dir] : 0;
        const speed = Math.hypot(pl.vx || 0, pl.vy || 0);
        const moving = speed > 0.25;

        const isActiveSolo = !isSolo || state.active_solo_idx === i;
        const ringPulse = isActiveSolo ? 1.0 + 0.06 * Math.sin(this.time * 7.0) : 0.88;
        const ringEm = isActiveSolo
          ? [pCol[0] * 0.55, pCol[1] * 0.55, pCol[2] * 0.55]
          : [pCol[0] * 0.15, pCol[1] * 0.15, pCol[2] * 0.15];
        mat4FromTYScale(m, wx, 0.025, wz, 0, ringPulse, 1, ringPulse);
        this._drawMesh(ringMesh, m, [pCol[0], pCol[1], pCol[2], 1], ringEm);

        mat4FromTYScale(m, wx, 0.015, wz, 0, 0.92, 1, 0.92);
        this._drawMesh(this.meshes.shadowDisc, m, [0.05, 0.08, 0.14, 0.6]);

        let sx = 1.0, sy = 1.0, sz = 1.0, bobY = 0.0, leanX = 0.0;
        if (pl.dashing) {
          sx = 0.82;
          sy = 0.84;
          sz = 1.32;
          leanX = 0.22;
          bobY = 0.08;
        } else if (pl.working) {
          const w = Math.sin(this.time * 22.0);
          sx = 1.0 + w * 0.07;
          sy = 1.0 - w * 0.09;
          sz = 1.0 + w * 0.07;
          bobY = Math.max(0, -w * 0.04);
        } else if (moving) {
          const stride = Math.abs(Math.sin(this.time * 14.0 + i * 1.3));
          bobY = stride * 0.09;
          sy = 1.0 + stride * 0.07 - 0.03;
          sx = 1.0 - stride * 0.04 + 0.02;
          sz = sx;
          leanX = 0.09;
        } else {
          const breath = Math.sin(this.time * 3.5 + i * 2.0) * 0.025;
          sy = 1.0 + breath;
          sx = 1.0 - breath * 0.5;
          sz = sx;
        }

        mat4FromTRS(m, wx, bobY, wz, leanX, yaw, 0, sx, sy, sz);
        this._drawMesh(this.meshes.playerBase, m, WHITE_TINT, ZERO_EMISSIVE, 0, 0.1, 0.5);
        this._drawMesh(
          this.meshes.playerAccent,
          m,
          [pCol[0], pCol[1], pCol[2], 1],
          isActiveSolo ? [pCol[0] * 0.12, pCol[1] * 0.12, pCol[2] * 0.12] : ZERO_EMISSIVE,
          0,
          0.15,
          0.4
        );

        const holding = Boolean(pl.held);
        const handY = holding ? 0.54 + bobY : 0.36 + bobY;
        const handFwd = holding ? 0.28 : 0.06;
        const fDir = DIR_VEC[pl.dir] || DIR_VEC[2];
        mat4FromTYScale(m, wx + fDir[0] * handFwd, handY, wz + fDir[1] * handFwd, yaw, 1, 1, 1);
        this._drawMesh(this.meshes.playerHands, m, WHITE_TINT, ZERO_EMISSIVE, 0, 0.05, 0);

        if (pl.held) {
          const itemFwd = 0.50;
          const itemY = 0.50 + bobY;
          this._drawItem(pl.held, wx + fDir[0] * itemFwd, itemY, wz + fDir[1] * itemFwd, yaw, 0.96);
        }
      }
    }

    // ---- PASS 3: Translucent Tower Glass Pane & 3D Particles ----
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    // Subtle angled panoramic Control Tower glass pane along north parapet
    const W = lvl ? lvl.width : 14;
    mat4FromTYScale(m, W * 0.5, 0.38, -0.10, 0, W, 1, 1);
    this._drawMesh(this.meshes.towerGlassPane, m, [0.75, 0.93, 1.0, 0.09], [0.02, 0.06, 0.10], 0, 0.92, 0);

    // Particles (Mayday smoke, fire smoke, halon foam, dash dust, rain, wind)
    for (const p of this.particles) {
      const alpha = clamp(p.life / Math.max(0.001, p.maxLife), 0, 1);
      const sc = p.scale;
      let mesh = this.meshes.puffSphere;
      let em = ZERO_EMISSIVE;

      if (p.kind === 'flame') {
        mesh = this.meshes.flameCone;
        em = [p.color[0] * 0.9, p.color[1] * 0.7, p.color[2] * 0.2];
      } else if (p.kind === 'spark') {
        mesh = this.meshes.sparkBolt;
        em = [p.color[0], p.color[1], p.color[2]];
      } else if (p.kind === 'wind') {
        mesh = this.meshes.windRibbon;
        em = [0.35, 0.5, 0.65];
      } else if (p.kind === 'rain') {
        mesh = this.meshes.tcasBeam;
        em = [0.35, 0.55, 0.75];
      } else if (p.kind === 'foam') {
        em = [0.15, 0.22, 0.26];
      }

      if (p.kind === 'rain') {
        mat4FromSegment(m, p.x, p.y, p.z, p.x + p.vx * 0.05, p.y + p.vy * 0.05, p.z, 0.03);
      } else {
        const yaw = p.kind === 'wind' ? Math.atan2(-p.vz, p.vx) : this.time * 2.0;
        mat4FromTYScale(m, p.x, p.y, p.z, yaw, sc, sc, sc);
      }
      this._drawMesh(mesh, m, [p.color[0], p.color[1], p.color[2], alpha * 0.85], em);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    if (this.meshes) {
      for (const key of Object.keys(this.meshes)) {
        if (this.meshes[key] && typeof this.meshes[key].dispose === 'function') {
          this.meshes[key].dispose();
        }
      }
    }
    if (this.emptyVao) gl.deleteVertexArray(this.emptyVao);
    if (this.dioramaProg) gl.deleteProgram(this.dioramaProg);
    if (this.backdropProg) gl.deleteProgram(this.backdropProg);
  }
}
