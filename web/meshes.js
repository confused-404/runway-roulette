// web/meshes.js — Procedural stylized low-poly 3D diorama meshes (Overcooked toy-box aesthetic)
// Every mesh uses flat-shaded triangles with per-vertex position (3), normal (3), color (3).

function rgb(hex) {
  return [
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ];
}

function rotatePoint(x, y, z, rx, ry, rz) {
  // Apply Z, then X, then Y
  if (rz) {
    const c = Math.cos(rz), s = Math.sin(rz);
    const nx = x * c - y * s;
    const ny = x * s + y * c;
    x = nx; y = ny;
  }
  if (rx) {
    const c = Math.cos(rx), s = Math.sin(rx);
    const ny = y * c - z * s;
    const nz = y * s + z * c;
    y = ny; z = nz;
  }
  if (ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const nx = x * c + z * s;
    const nz = -x * s + z * c;
    x = nx; z = nz;
  }
  return [x, y, z];
}

export class MeshBuilder {
  constructor() {
    this.data = [];
  }

  addTri(p0, p1, p2, col) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const d = this.data;
    const r = col[0], g = col[1], b = col[2];
    d.push(
      p0[0], p0[1], p0[2], nx, ny, nz, r, g, b,
      p1[0], p1[1], p1[2], nx, ny, nz, r, g, b,
      p2[0], p2[1], p2[2], nx, ny, nz, r, g, b
    );
  }

  addQuad(p0, p1, p2, p3, col) {
    this.addTri(p0, p1, p2, col);
    this.addTri(p0, p2, p3, col);
  }

  addBox(cx, cy, cz, sx, sy, sz, col, rx = 0, ry = 0, rz = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const corners = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy,  hz], [hx, -hy,  hz], [hx, hy,  hz], [-hx, hy,  hz],
    ].map(([x, y, z]) => {
      const p = rotatePoint(x, y, z, rx, ry, rz);
      return [p[0] + cx, p[1] + cy, p[2] + cz];
    });

    // +Z front, -Z back, +X right, -X left, +Y top, -Y bottom (CCW outward)
    this.addQuad(corners[4], corners[5], corners[6], corners[7], col);
    this.addQuad(corners[1], corners[0], corners[3], corners[2], col);
    this.addQuad(corners[5], corners[1], corners[2], corners[6], col);
    this.addQuad(corners[0], corners[4], corners[7], corners[3], col);
    this.addQuad(corners[7], corners[6], corners[2], corners[3], col);
    this.addQuad(corners[0], corners[1], corners[5], corners[4], col);
  }

  addCylinder(cx, cy, cz, rBottom, rTop, height, segments, col, rx = 0, ry = 0, rz = 0) {
    const hy = height * 0.5;
    const xform = (x, y, z) => {
      const p = rotatePoint(x, y, z, rx, ry, rz);
      return [p[0] + cx, p[1] + cy, p[2] + cz];
    };
    const topCenter = xform(0, hy, 0);
    const botCenter = xform(0, -hy, 0);

    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      const b0 = xform(c0 * rBottom, -hy, s0 * rBottom);
      const b1 = xform(c1 * rBottom, -hy, s1 * rBottom);
      const t0 = xform(c0 * rTop, hy, s0 * rTop);
      const t1 = xform(c1 * rTop, hy, s1 * rTop);

      // Side face (outward CCW when viewing from outside)
      if (rBottom > 0.0001 && rTop > 0.0001) {
        this.addQuad(b1, b0, t0, t1, col);
      } else if (rBottom > 0.0001) {
        this.addTri(b1, b0, topCenter, col);
      } else if (rTop > 0.0001) {
        this.addTri(botCenter, t0, t1, col);
      }

      // Top cap
      if (rTop > 0.0001) {
        this.addTri(topCenter, t1, t0, col);
      }
      // Bottom cap
      if (rBottom > 0.0001) {
        this.addTri(botCenter, b0, b1, col);
      }
    }
  }

  addRing(cx, cy, cz, innerR, outerR, height, segments, col, rotY = 0) {
    const hy = height * 0.5;
    for (let i = 0; i < segments; i++) {
      const a0 = rotY + (i / segments) * Math.PI * 2;
      const a1 = rotY + ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      const oi0 = [cx + c0 * innerR, cy + hy, cz + s0 * innerR];
      const oi1 = [cx + c1 * innerR, cy + hy, cz + s1 * innerR];
      const oo0 = [cx + c0 * outerR, cy + hy, cz + s0 * outerR];
      const oo1 = [cx + c1 * outerR, cy + hy, cz + s1 * outerR];

      const bi0 = [cx + c0 * innerR, cy - hy, cz + s0 * innerR];
      const bi1 = [cx + c1 * innerR, cy - hy, cz + s1 * innerR];
      const bo0 = [cx + c0 * outerR, cy - hy, cz + s0 * outerR];
      const bo1 = [cx + c1 * outerR, cy - hy, cz + s1 * outerR];

      // Top
      this.addQuad(oi0, oi1, oo1, oo0, col);
      // Outer side
      this.addQuad(bo1, bo0, oo0, oo1, col);
      // Inner side
      this.addQuad(bi0, bi1, oi1, oi0, col);
      // Bottom
      this.addQuad(bo0, bo1, bi1, bi0, col);
    }
  }

  addPolygonRing(cx, cy, cz, outerPts, innerPts, height, col) {
    const hy = height * 0.5;
    const n = outerPts.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const o0 = outerPts[i], o1 = outerPts[j];
      const in0 = innerPts[i], in1 = innerPts[j];

      const topO0 = [cx + o0[0], cy + hy, cz + o0[1]];
      const topO1 = [cx + o1[0], cy + hy, cz + o1[1]];
      const topI0 = [cx + in0[0], cy + hy, cz + in0[1]];
      const topI1 = [cx + in1[0], cy + hy, cz + in1[1]];

      const botO0 = [cx + o0[0], cy - hy, cz + o0[1]];
      const botO1 = [cx + o1[0], cy - hy, cz + o1[1]];
      const botI0 = [cx + in0[0], cy - hy, cz + in0[1]];
      const botI1 = [cx + in1[0], cy - hy, cz + in1[1]];

      this.addQuad(topI0, topI1, topO1, topO0, col);
      this.addQuad(botO1, botO0, topO0, topO1, col);
      this.addQuad(botI0, botI1, topI1, topI0, col);
    }
  }

  addOctaSphere(cx, cy, cz, rx, ry, rz, col) {
    const pts = [
      [cx, cy + ry, cz],
      [cx + rx, cy, cz],
      [cx, cy, cz + rz],
      [cx - rx, cy, cz],
      [cx, cy, cz - rz],
      [cx, cy - ry, cz],
    ];
    // Upper 4
    this.addTri(pts[0], pts[2], pts[1], col);
    this.addTri(pts[0], pts[3], pts[2], col);
    this.addTri(pts[0], pts[4], pts[3], col);
    this.addTri(pts[0], pts[1], pts[4], col);
    // Lower 4
    this.addTri(pts[5], pts[1], pts[2], col);
    this.addTri(pts[5], pts[2], pts[3], col);
    this.addTri(pts[5], pts[3], pts[4], col);
    this.addTri(pts[5], pts[4], pts[1], col);
  }

  build(gl) {
    const array = new Float32Array(this.data);
    const vertexCount = array.length / 9;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);

    const stride = 9 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 6 * 4);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    return {
      vao,
      vbo,
      vertexCount,
      dispose() {
        gl.deleteBuffer(vbo);
        gl.deleteVertexArray(vao);
      },
    };
  }
}

// Helper to add a standard counter cabinet base (top at y = 0.85)
function addCounterBase(mb, bodyCol, trimCol, topCol) {
  const kickCol = rgb(0x283241);
  mb.addBox(0, 0.05, 0, 0.94, 0.10, 0.94, kickCol);
  mb.addBox(0, 0.44, 0, 0.96, 0.68, 0.96, bodyCol);
  mb.addBox(0, 0.66, 0, 0.975, 0.08, 0.975, trimCol);
  mb.addBox(0, 0.815, 0, 0.99, 0.07, 0.99, topCol);
}

// Helper to add a depot crate top with corner posts
function addDepotCabinet(mb, crateCol, accentCol, trimCol) {
  const kickCol = rgb(0x26303d);
  mb.addBox(0, 0.05, 0, 0.94, 0.10, 0.94, kickCol);
  mb.addBox(0, 0.43, 0, 0.96, 0.66, 0.96, crateCol);
  // Corner reinforcement strips
  for (const sx of [-0.45, 0.45]) {
    for (const sz of [-0.45, 0.45]) {
      mb.addBox(sx, 0.45, sz, 0.09, 0.72, 0.09, accentCol);
    }
  }
  // Rim lip around top
  mb.addBox(0, 0.79, 0, 0.98, 0.10, 0.98, trimCol);
  mb.addBox(0, 0.835, 0, 0.84, 0.03, 0.84, crateCol);
}

export function createMeshes(gl) {
  const m = {};
  const WHITE = rgb(0xffffff);

  // ---- 1. FLOOR & TILES ----
  {
    const mb = new MeshBuilder();
    mb.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x6b7788));
    mb.addBox(0, -0.005, 0, 0.94, 0.02, 0.94, rgb(0x9aa6b5));
    m.floorTile = mb.build(gl);
  }
  {
    const mb = new MeshBuilder();
    mb.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x5ea9cf));
    mb.addBox(0, -0.004, 0, 0.95, 0.025, 0.95, rgb(0xbce8fb));
    mb.addBox(-0.18, 0.011, -0.15, 0.36, 0.01, 0.08, rgb(0xe8f9ff), 0, 0.65, 0);
    mb.addBox(0.18, 0.011, 0.18, 0.28, 0.01, 0.06, rgb(0xe8f9ff), 0, 0.65, 0);
    m.iceTile = mb.build(gl);
  }
  {
    const mb = new MeshBuilder();
    mb.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x333c48));
    // Belt surface
    mb.addBox(0, 0.005, 0, 0.82, 0.03, 0.99, rgb(0x232933));
    // Side hazard rails
    mb.addBox(-0.445, 0.025, 0, 0.09, 0.06, 0.99, rgb(0xeab308));
    mb.addBox(0.445, 0.025, 0, 0.09, 0.06, 0.99, rgb(0xeab308));
    m.conveyorBase = mb.build(gl);
  }
  {
    // Chevron pointing +Z (South)
    const mb = new MeshBuilder();
    mb.addBox(-0.12, 0.025, -0.04, 0.28, 0.02, 0.08, rgb(0xfacc15), 0, -0.58, 0);
    mb.addBox(0.12, 0.025, -0.04, 0.28, 0.02, 0.08, rgb(0xfacc15), 0, 0.58, 0);
    m.conveyorArrow = mb.build(gl);
  }
  {
    // Wall / Structural Pillar
    const mb = new MeshBuilder();
    mb.addBox(0, 0.08, 0, 0.99, 0.16, 0.99, rgb(0x334155));
    mb.addBox(0, 0.72, 0, 0.96, 1.12, 0.96, rgb(0xdbe4ee));
    mb.addBox(0, 0.92, 0, 0.985, 0.14, 0.985, rgb(0x2563eb));
    mb.addBox(0, 1.32, 0, 1.00, 0.10, 1.00, rgb(0x64748b));
    m.wall = mb.build(gl);
  }
  {
    // Standard Counter
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0xcbd5e1), rgb(0x38bdf8), rgb(0xf1f5f9));
    m.counter = mb.build(gl);
  }
  {
    // Portal Base + Glowing Ring
    const mbBase = new MeshBuilder();
    mbBase.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x334155));
    mbBase.addCylinder(0, 0.02, 0, 0.44, 0.40, 0.05, 16, rgb(0x1e293b));
    mbBase.addCylinder(0, 0.03, 0, 0.30, 0.30, 0.04, 16, rgb(0x0f172a));
    m.portalBase = mbBase.build(gl);

    const mbRing = new MeshBuilder();
    mbRing.addRing(0, 0.07, 0, 0.30, 0.41, 0.06, 18, WHITE);
    m.portalRing = mbRing.build(gl);
  }
  {
    // Moving Jetbridge Platform (1x1 unit scaled by w, 1, h)
    const mb = new MeshBuilder();
    mb.addBox(0, -0.11, 0, 0.98, 0.22, 0.98, rgb(0x475569));
    mb.addBox(0, 0.005, 0, 0.88, 0.03, 0.88, rgb(0x64748b));
    // Yellow hazard border strips
    mb.addBox(0, 0.015, -0.45, 0.98, 0.04, 0.08, rgb(0xf59e0b));
    mb.addBox(0, 0.015, 0.45, 0.98, 0.04, 0.08, rgb(0xf59e0b));
    mb.addBox(-0.45, 0.015, 0, 0.08, 0.04, 0.98, rgb(0xf59e0b));
    mb.addBox(0.45, 0.015, 0, 0.08, 0.04, 0.98, rgb(0xf59e0b));
    m.platform = mb.build(gl);
  }
  {
    // Bright white tile-selection highlight frame
    const mb = new MeshBuilder();
    const t = 0.055;
    const h = 0.06;
    const s = 1.03;
    mb.addBox(0, 0, -s * 0.5, s + t, h, t, WHITE);
    mb.addBox(0, 0,  s * 0.5, s + t, h, t, WHITE);
    mb.addBox(-s * 0.5, 0, 0, t, h, s, WHITE);
    mb.addBox( s * 0.5, 0, 0, t, h, s, WHITE);
    m.highlightFrame = mb.build(gl);
  }

  // ---- 2. SUPPLY DEPOTS (6..10) ----
  {
    // DepotPlan (6)
    const mb = new MeshBuilder();
    addDepotCabinet(mb, rgb(0x1d4ed8), rgb(0x1e3a8a), rgb(0x60a5fa));
    // Stacked flight plan clipboards on top
    mb.addBox(-0.10, 0.89, -0.05, 0.42, 0.06, 0.52, rgb(0xf8fafc), 0, 0.12, 0);
    mb.addBox(0.08, 0.94, 0.05, 0.42, 0.06, 0.52, rgb(0xe0f2fe), 0, -0.18, 0);
    mb.addBox(0.08, 0.98, -0.14, 0.22, 0.04, 0.09, rgb(0xef4444), 0, -0.18, 0);
    m.depotPlan = mb.build(gl);
  }
  {
    // DepotFuel (7)
    const mb = new MeshBuilder();
    addDepotCabinet(mb, rgb(0xc2410c), rgb(0x7c2d12), rgb(0xfb923c));
    // Mini fuel drums on top
    mb.addCylinder(-0.18, 0.96, -0.10, 0.16, 0.16, 0.24, 10, rgb(0xf97316));
    mb.addCylinder(0.18, 0.96, 0.10, 0.16, 0.16, 0.24, 10, rgb(0xea580c));
    mb.addCylinder(-0.18, 1.09, -0.10, 0.05, 0.05, 0.05, 8, rgb(0xfacc15));
    mb.addCylinder(0.18, 1.09, 0.10, 0.05, 0.05, 0.05, 8, rgb(0xfacc15));
    m.depotFuel = mb.build(gl);
  }
  {
    // DepotCargo (8)
    const mb = new MeshBuilder();
    addDepotCabinet(mb, rgb(0x92400e), rgb(0x78350f), rgb(0xd97706));
    // Cargo boxes on top
    mb.addBox(-0.12, 0.96, -0.06, 0.38, 0.24, 0.36, rgb(0xd6a15c), 0, 0.1, 0);
    mb.addBox(0.16, 0.94, 0.14, 0.30, 0.20, 0.30, rgb(0xc08843), 0, -0.2, 0);
    mb.addBox(-0.12, 1.085, -0.06, 0.39, 0.02, 0.08, rgb(0xfef3c7), 0, 0.1, 0);
    m.depotCargo = mb.build(gl);
  }
  {
    // DepotDeIce (9)
    const mb = new MeshBuilder();
    addDepotCabinet(mb, rgb(0x0284c7), rgb(0x075985), rgb(0x38bdf8));
    // Coolant canisters
    mb.addBox(-0.16, 0.96, 0.02, 0.26, 0.24, 0.26, rgb(0x7dd3fc), 0, 0.15, 0);
    mb.addBox(0.16, 0.95, -0.06, 0.24, 0.22, 0.24, rgb(0xbae6fd), 0, -0.1, 0);
    mb.addCylinder(-0.16, 1.10, 0.02, 0.06, 0.06, 0.06, 8, rgb(0x0369a1));
    m.depotDeIce = mb.build(gl);
  }
  {
    // DepotVip (10)
    const mb = new MeshBuilder();
    addDepotCabinet(mb, rgb(0x6b21a8), rgb(0x4c1d95), rgb(0xfacc15));
    // Velvet cushion + Golden VIP star badge
    mb.addBox(0, 0.88, 0, 0.54, 0.08, 0.54, rgb(0x9333ea));
    mb.addBox(0, 0.96, 0, 0.34, 0.08, 0.34, rgb(0xfacc15), 0, Math.PI / 4, 0);
    mb.addBox(0, 0.96, 0, 0.34, 0.08, 0.34, rgb(0xfde047));
    m.depotVip = mb.build(gl);
  }

  // ---- 3. WORK & TIMED STATIONS (11..17) ----
  {
    // PrepDesk (11) — Verification Desk with ATC Monitor & Scanner
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0x94a3b8), rgb(0x10b981), rgb(0xe2e8f0));
    // Work mat
    mb.addBox(0.08, 0.86, 0.08, 0.56, 0.02, 0.54, rgb(0x1e293b));
    // Angled ATC monitor on back-left
    mb.addBox(-0.26, 0.96, -0.28, 0.10, 0.20, 0.10, rgb(0x334155));
    mb.addBox(-0.24, 1.12, -0.28, 0.38, 0.28, 0.10, rgb(0x1e293b), -0.2, 0.35, 0);
    mb.addBox(-0.22, 1.12, -0.225, 0.32, 0.22, 0.02, rgb(0x34d399), -0.2, 0.35, 0);
    // Green verification scanner bar
    mb.addBox(0.24, 0.88, -0.28, 0.30, 0.05, 0.12, rgb(0x059669));
    m.prepDesk = mb.build(gl);
  }
  {
    // FuelPump (12) — Tall pressurized yellow/orange tank + dial gauge
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0x475569), rgb(0xf97316), rgb(0x64748b));
    // Tall pressurized tank
    mb.addCylinder(0, 1.05, -0.04, 0.34, 0.32, 0.56, 12, rgb(0xf59e0b));
    mb.addCylinder(0, 1.38, -0.04, 0.32, 0.16, 0.12, 12, rgb(0xea580c));
    mb.addCylinder(0, 1.47, -0.04, 0.08, 0.08, 0.08, 8, rgb(0x334155));
    // Pressure dial gauge facing South (+Z)
    mb.addCylinder(0, 1.10, 0.30, 0.13, 0.13, 0.06, 10, rgb(0xf8fafc), Math.PI / 2, 0, 0);
    mb.addBox(0.03, 1.12, 0.335, 0.09, 0.025, 0.02, rgb(0xef4444), 0, 0, 0.6);
    // Side nozzle
    mb.addBox(0.38, 1.02, 0.0, 0.12, 0.24, 0.12, rgb(0x1e293b));
    m.fuelPump = mb.build(gl);

    // Status ring around FuelPump (tinted dynamically by StationState)
    const mbRing = new MeshBuilder();
    mbRing.addRing(0, 1.33, -0.04, 0.30, 0.38, 0.07, 14, WHITE);
    m.fuelPumpRing = mbRing.build(gl);
  }
  {
    // DeIceBoiler (13) — Heated cyan/blue vat + coils
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0x334155), rgb(0x06b6d4), rgb(0x475569));
    // Heated cylindrical vat
    mb.addCylinder(0, 1.02, 0, 0.36, 0.36, 0.46, 12, rgb(0x0284c7));
    mb.addRing(0, 1.26, 0, 0.26, 0.37, 0.08, 12, rgb(0x38bdf8));
    // Glowing liquid surface inside vat
    mb.addCylinder(0, 1.22, 0, 0.27, 0.27, 0.04, 12, rgb(0x67e8f9));
    // Metallic heating coil bands
    mb.addRing(0, 0.94, 0, 0.35, 0.40, 0.05, 12, rgb(0xf59e0b));
    mb.addRing(0, 1.10, 0, 0.35, 0.40, 0.05, 12, rgb(0xf59e0b));
    m.deIceBoiler = mb.build(gl);

    const mbRing = new MeshBuilder();
    mbRing.addRing(0, 1.31, 0, 0.28, 0.39, 0.06, 14, WHITE);
    m.deIceBoilerRing = mbRing.build(gl);
  }
  {
    // Dispatch (14) — Runway Output Hatch with Twin Approach Lights & Visor
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0x1e293b), rgb(0x22c55e), rgb(0x334155));
    // Checkered runway dispatch pad on top
    mb.addBox(-0.22, 0.86, -0.22, 0.42, 0.03, 0.42, rgb(0x22c55e));
    mb.addBox( 0.22, 0.86,  0.22, 0.42, 0.03, 0.42, rgb(0x22c55e));
    mb.addBox(-0.22, 0.86,  0.22, 0.42, 0.03, 0.42, rgb(0xf8fafc));
    mb.addBox( 0.22, 0.86, -0.22, 0.42, 0.03, 0.42, rgb(0xf8fafc));
    // Twin runway light posts on back corners
    mb.addBox(-0.42, 1.08, -0.40, 0.08, 0.46, 0.08, rgb(0x64748b));
    mb.addBox( 0.42, 1.08, -0.40, 0.08, 0.46, 0.08, rgb(0x64748b));
    mb.addBox(0, 1.30, -0.40, 0.94, 0.10, 0.14, rgb(0x0f172a));
    // Glowing green light bar
    mb.addBox(0, 1.31, -0.32, 0.72, 0.06, 0.05, rgb(0x4ade80));
    m.dispatch = mb.build(gl);
  }
  {
    // TrayReturn (15) — Return Chute Hood
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0x64748b), rgb(0xf59e0b), rgb(0x94a3b8));
    // Back hood arch
    mb.addBox(0, 1.08, -0.36, 0.86, 0.46, 0.22, rgb(0x334155));
    mb.addBox(0, 1.04, -0.24, 0.68, 0.34, 0.06, rgb(0x0f172a));
    // Amber return indicator bar
    mb.addBox(0, 1.28, -0.24, 0.56, 0.07, 0.06, rgb(0xfbbf24));
    m.trayReturn = mb.build(gl);
  }
  {
    // TrayReset (16) — Blue Sterilizer / Reset Terminal
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0xe2e8f0), rgb(0x0ea5e9), rgb(0xf8fafc));
    // Sterilizer arch frame
    mb.addBox(-0.40, 1.04, -0.10, 0.10, 0.38, 0.42, rgb(0x0284c7));
    mb.addBox( 0.40, 1.04, -0.10, 0.10, 0.38, 0.42, rgb(0x0284c7));
    mb.addBox(0, 1.24, -0.10, 0.90, 0.10, 0.42, rgb(0x0369a1));
    // Glowing cyan sanitizer strip
    mb.addBox(0, 1.18, -0.10, 0.68, 0.05, 0.16, rgb(0x38bdf8));
    m.trayReset = mb.build(gl);
  }
  {
    // RejectChute (17) — Striped Hazard Bin
    const mb = new MeshBuilder();
    addCounterBase(mb, rgb(0x334155), rgb(0xfacc15), rgb(0xfacc15));
    // Dark recessed trash chute opening
    mb.addBox(0, 0.855, 0, 0.66, 0.03, 0.66, rgb(0x0f172a));
    // Hazard stripes on front face
    mb.addBox(-0.26, 0.46, 0.485, 0.16, 0.32, 0.02, rgb(0xfacc15), 0, 0, 0.45);
    mb.addBox( 0.00, 0.46, 0.485, 0.16, 0.32, 0.02, rgb(0xfacc15), 0, 0, 0.45);
    mb.addBox( 0.26, 0.46, 0.485, 0.16, 0.32, 0.02, rgb(0xfacc15), 0, 0, 0.45);
    m.rejectChute = mb.build(gl);
  }

  // ---- 4. PLAYERS (Chunky Overcooked-style ATC Controllers) ----
  {
    // Neutral body parts (boots, head, eyes, headset)
    const mb = new MeshBuilder();
    // Boots/Legs
    mb.addBox(-0.12, 0.10, 0, 0.15, 0.20, 0.18, rgb(0x1e293b));
    mb.addBox( 0.12, 0.10, 0, 0.15, 0.20, 0.18, rgb(0x1e293b));
    // Head (chunky cute rounded cube)
    mb.addBox(0, 0.72, 0, 0.38, 0.34, 0.36, rgb(0xfcd5b5));
    // Eyes facing +Z (South)
    mb.addBox(-0.09, 0.74, 0.185, 0.06, 0.08, 0.02, rgb(0x0f172a));
    mb.addBox( 0.09, 0.74, 0.185, 0.06, 0.08, 0.02, rgb(0x0f172a));
    // ATC Headset earcups + mic boom
    mb.addBox(-0.21, 0.74, 0, 0.06, 0.14, 0.14, rgb(0x1e293b));
    mb.addBox( 0.21, 0.74, 0, 0.06, 0.14, 0.14, rgb(0x1e293b));
    mb.addBox(0.16, 0.66, 0.14, 0.14, 0.03, 0.03, rgb(0x334155), 0, -0.5, 0);
    m.playerBase = mb.build(gl);
  }
  {
    // Color-tinted parts (Hi-vis vest torso + peaked ATC cap)
    const mb = new MeshBuilder();
    // Chunky vest torso
    mb.addBox(0, 0.38, 0, 0.44, 0.38, 0.34, WHITE);
    // Reflective hi-vis belly stripe (lightened via slightly brighter white? Already white, keep crisp)
    // Peaked ATC cap on top of head
    mb.addBox(0, 0.91, -0.01, 0.42, 0.12, 0.40, WHITE);
    mb.addBox(0, 0.87, 0.22, 0.34, 0.05, 0.16, WHITE);
    m.playerAccent = mb.build(gl);
  }
  {
    // Cute animated hands/arms (rendered separately so they raise when holding items)
    const mb = new MeshBuilder();
    mb.addBox(-0.28, 0, 0, 0.13, 0.13, 0.15, rgb(0xfcd5b5));
    mb.addBox( 0.28, 0, 0, 0.13, 0.13, 0.15, rgb(0xfcd5b5));
    m.playerHands = mb.build(gl);
  }

  // ---- 5. DISTINCT GEOMETRIC FLOOR RINGS (1P-5P Colorblind-Safe) ----
  {
    // P1: Circle
    const mb = new MeshBuilder();
    mb.addRing(0, 0, 0, 0.38, 0.49, 0.04, 24, WHITE);
    m.ring0 = mb.build(gl);
  }
  {
    // P2: Triangle
    const mb = new MeshBuilder();
    const out = [], inn = [];
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      out.push([Math.cos(a) * 0.60, Math.sin(a) * 0.60]);
      inn.push([Math.cos(a) * 0.44, Math.sin(a) * 0.44]);
    }
    mb.addPolygonRing(0, 0, 0, out, inn, 0.04, WHITE);
    m.ring1 = mb.build(gl);
  }
  {
    // P3: Square
    const mb = new MeshBuilder();
    const out = [], inn = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI * 2) / 4;
      out.push([Math.cos(a) * 0.57, Math.sin(a) * 0.57]);
      inn.push([Math.cos(a) * 0.43, Math.sin(a) * 0.43]);
    }
    mb.addPolygonRing(0, 0, 0, out, inn, 0.04, WHITE);
    m.ring2 = mb.build(gl);
  }
  {
    // P4: Hexagon
    const mb = new MeshBuilder();
    const out = [], inn = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      out.push([Math.cos(a) * 0.53, Math.sin(a) * 0.53]);
      inn.push([Math.cos(a) * 0.41, Math.sin(a) * 0.41]);
    }
    mb.addPolygonRing(0, 0, 0, out, inn, 0.04, WHITE);
    m.ring3 = mb.build(gl);
  }
  {
    // P5: 5-Point Star
    const mb = new MeshBuilder();
    const out = [], inn = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rOut = i % 2 === 0 ? 0.62 : 0.34;
      const rIn = i % 2 === 0 ? 0.46 : 0.24;
      out.push([Math.cos(a) * rOut, Math.sin(a) * rOut]);
      inn.push([Math.cos(a) * rIn, Math.sin(a) * rIn]);
    }
    mb.addPolygonRing(0, 0, 0, out, inn, 0.04, WHITE);
    m.ring4 = mb.build(gl);
  }

  // ---- 6. HELD / COUNTER / LOOSE ITEMS (ItemKind 1..14) ----
  {
    // 1: RawPlan (white/blue clipboard with red unverified tab)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.04, 0, 0.34, 0.06, 0.44, rgb(0x93c5fd));
    mb.addBox(0, 0.075, 0.02, 0.28, 0.02, 0.36, rgb(0xf8fafc));
    mb.addBox(0, 0.09, -0.17, 0.16, 0.04, 0.08, rgb(0xef4444));
    m.item1 = mb.build(gl);
  }
  {
    // 2: RawFuel (orange/red jerrycan)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.16, 0, 0.30, 0.32, 0.22, rgb(0xea580c));
    mb.addBox(0, 0.35, 0, 0.18, 0.06, 0.08, rgb(0x9a3412));
    mb.addCylinder(0.08, 0.34, 0, 0.045, 0.045, 0.08, 8, rgb(0xfacc15));
    m.item2 = mb.build(gl);
  }
  {
    // 3: RawCargo (brown cardboard box with tape)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.16, 0, 0.36, 0.32, 0.36, rgb(0xc28e52));
    mb.addBox(0, 0.325, 0, 0.37, 0.02, 0.08, rgb(0xfef3c7));
    m.item3 = mb.build(gl);
  }
  {
    // 4: RawDeIce (pale-blue coolant jug)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.16, 0, 0.28, 0.30, 0.28, rgb(0x7dd3fc));
    mb.addCylinder(0, 0.34, 0, 0.07, 0.07, 0.08, 8, rgb(0x0284c7));
    m.item4 = mb.build(gl);
  }
  {
    // 5: VipPass (gleaming gold & purple star pass)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.06, 0, 0.36, 0.08, 0.28, rgb(0x7e22ce));
    mb.addBox(0, 0.11, 0, 0.22, 0.06, 0.22, rgb(0xfacc15), 0, Math.PI / 4, 0);
    mb.addBox(0, 0.11, 0, 0.22, 0.06, 0.22, rgb(0xfde047));
    m.item5 = mb.build(gl);
  }
  {
    // 6: ClearedPlan (green-stamped binder with gold seal)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.04, 0, 0.36, 0.07, 0.44, rgb(0x16a34a));
    mb.addBox(0, 0.08, 0, 0.30, 0.02, 0.36, rgb(0xf0fdf4));
    mb.addCylinder(0.06, 0.10, 0.08, 0.07, 0.07, 0.03, 8, rgb(0xfacc15));
    m.item6 = mb.build(gl);
  }
  {
    // 7: PressurizedFuel (sleek golden pressurized canister with green gauge)
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.18, 0, 0.15, 0.15, 0.34, 10, rgb(0xfacc15));
    mb.addCylinder(0, 0.18, 0, 0.16, 0.16, 0.08, 10, rgb(0x22c55e));
    mb.addCylinder(0, 0.38, 0, 0.11, 0.05, 0.08, 10, rgb(0x475569));
    m.item7 = mb.build(gl);
  }
  {
    // 8: InspectedCargo (strapped cargo crate with green security seal)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.16, 0, 0.36, 0.32, 0.36, rgb(0xb45309));
    mb.addBox(0, 0.16, 0, 0.38, 0.07, 0.38, rgb(0x22c55e));
    mb.addBox(0, 0.33, 0, 0.16, 0.04, 0.16, rgb(0x4ade80));
    m.item8 = mb.build(gl);
  }
  {
    // 9: MixedDeIce (swirled bright-cyan chemical tank)
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.17, 0, 0.16, 0.14, 0.32, 10, rgb(0x06b6d4));
    mb.addCylinder(0, 0.35, 0, 0.08, 0.08, 0.07, 8, rgb(0xe0f2fe));
    m.item9 = mb.build(gl);
  }
  {
    // 10: HotDeIce (steaming bright-aqua tank with warm amber heat bands)
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.18, 0, 0.16, 0.16, 0.34, 10, rgb(0x22d3ee));
    mb.addRing(0, 0.13, 0, 0.15, 0.18, 0.05, 10, rgb(0xf97316));
    mb.addRing(0, 0.25, 0, 0.15, 0.18, 0.05, 10, rgb(0xf97316));
    mb.addCylinder(0, 0.38, 0, 0.07, 0.07, 0.06, 8, rgb(0xfef08a));
    m.item10 = mb.build(gl);
  }
  {
    // 11: ClearanceTray (clean metallic/white tray with raised rim)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.03, 0, 0.62, 0.05, 0.50, rgb(0xf8fafc));
    mb.addBox(0, 0.06, -0.24, 0.64, 0.06, 0.04, rgb(0x94a3b8));
    mb.addBox(0, 0.06,  0.24, 0.64, 0.06, 0.04, rgb(0x94a3b8));
    mb.addBox(-0.30, 0.06, 0, 0.04, 0.06, 0.50, rgb(0x94a3b8));
    mb.addBox( 0.30, 0.06, 0, 0.04, 0.06, 0.50, rgb(0x94a3b8));
    m.item11 = mb.build(gl);
  }
  {
    // 12: DirtyTray (stained brownish-gray tray with crumpled debris)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.03, 0, 0.62, 0.05, 0.50, rgb(0x78716c));
    mb.addBox(0, 0.06, -0.24, 0.64, 0.06, 0.04, rgb(0x57534e));
    mb.addBox(0, 0.06,  0.24, 0.64, 0.06, 0.04, rgb(0x57534e));
    mb.addBox(-0.30, 0.06, 0, 0.04, 0.06, 0.50, rgb(0x57534e));
    mb.addBox( 0.30, 0.06, 0, 0.04, 0.06, 0.50, rgb(0x57534e));
    mb.addBox(-0.10, 0.08, 0.04, 0.18, 0.05, 0.14, rgb(0x57483d), 0, 0.4, 0);
    mb.addBox( 0.12, 0.07, -0.06, 0.14, 0.04, 0.12, rgb(0x44403c), 0, -0.3, 0);
    m.item12 = mb.build(gl);
  }
  {
    // 13: FireExtinguisher (bright red Halon cylinder + hose + yellow nozzle)
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.22, 0, 0.14, 0.14, 0.42, 10, rgb(0xdc2626));
    mb.addCylinder(0, 0.45, 0, 0.12, 0.05, 0.08, 10, rgb(0x991b1b));
    mb.addBox(0, 0.51, 0, 0.14, 0.06, 0.06, rgb(0x1e293b));
    mb.addBox(0.14, 0.36, 0.08, 0.06, 0.20, 0.06, rgb(0x1e293b), 0.3, 0, -0.3);
    mb.addCylinder(0.18, 0.28, 0.18, 0.03, 0.07, 0.12, 8, rgb(0xfacc15), Math.PI / 2, 0, 0);
    m.item13 = mb.build(gl);
  }
  {
    // 14: BurntWaste (charred black lump with smoldering ember)
    const mb = new MeshBuilder();
    mb.addOctaSphere(0, 0.14, 0, 0.22, 0.15, 0.20, rgb(0x1c1917));
    mb.addOctaSphere(0.10, 0.18, 0.06, 0.12, 0.10, 0.12, rgb(0x292524));
    mb.addOctaSphere(-0.08, 0.19, -0.05, 0.07, 0.06, 0.07, rgb(0xf97316));
    m.item14 = mb.build(gl);
  }

  // ---- 7. MINI COMPONENTS FOR STACKED CLEARANCE TRAY ----
  {
    // COMP_PLAN (1): mini green-stamped folder
    const mb = new MeshBuilder();
    mb.addBox(0, 0.03, 0, 0.22, 0.05, 0.26, rgb(0x16a34a));
    mb.addBox(0, 0.06, 0, 0.17, 0.02, 0.20, rgb(0xf0fdf4));
    m.miniPlan = mb.build(gl);
  }
  {
    // COMP_FUEL (2): mini pressurized gold canister
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.12, 0, 0.09, 0.09, 0.22, 8, rgb(0xfacc15));
    mb.addCylinder(0, 0.12, 0, 0.095, 0.095, 0.05, 8, rgb(0x22c55e));
    m.miniFuel = mb.build(gl);
  }
  {
    // COMP_CARGO (4): mini inspected cargo box
    const mb = new MeshBuilder();
    mb.addBox(0, 0.10, 0, 0.20, 0.18, 0.20, rgb(0xb45309));
    mb.addBox(0, 0.10, 0, 0.21, 0.05, 0.21, rgb(0x22c55e));
    m.miniCargo = mb.build(gl);
  }
  {
    // COMP_DEICE (8): mini steaming aqua tank
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.12, 0, 0.09, 0.09, 0.22, 8, rgb(0x22d3ee));
    mb.addRing(0, 0.12, 0, 0.085, 0.105, 0.04, 8, rgb(0xf97316));
    m.miniDeIce = mb.build(gl);
  }
  {
    // COMP_VIP (16): mini golden VIP star pass
    const mb = new MeshBuilder();
    mb.addBox(0, 0.05, 0, 0.22, 0.06, 0.18, rgb(0x7e22ce));
    mb.addBox(0, 0.09, 0, 0.14, 0.05, 0.14, rgb(0xfacc15), 0, Math.PI / 4, 0);
    m.miniVip = mb.build(gl);
  }

  // ---- 8. MINIATURE 3D AIRPLANE (facing +X along runway) ----
  {
    const mb = new MeshBuilder();
    const fuseCol = rgb(0xf8fafc);
    const bellyCol = rgb(0xcbd5e1);
    const wingCol = rgb(0xe2e8f0);
    const glassCol = rgb(0x0f172a);
    const engineCol = rgb(0x475569);

    // Main fuselage (horizontal cylinder along X)
    mb.addCylinder(0.0, 0.42, 0, 0.30, 0.30, 2.1, 10, fuseCol, 0, 0, -Math.PI / 2);
    // Tapered nose cone (+X)
    mb.addCylinder(1.30, 0.39, 0, 0.30, 0.07, 0.55, 10, fuseCol, 0, 0, -Math.PI / 2);
    // Tapered tail cone (-X)
    mb.addCylinder(-1.35, 0.46, 0, 0.10, 0.30, 0.65, 10, bellyCol, 0, 0, -Math.PI / 2);
    // Cockpit windshield
    mb.addBox(1.12, 0.53, 0, 0.26, 0.13, 0.34, glassCol, 0, 0, -0.35);
    // Swept main wings (left -Z, right +Z)
    mb.addBox(-0.05, 0.34, -1.05, 0.72, 0.08, 1.85, wingCol, 0, 0.26, 0);
    mb.addBox(-0.05, 0.34,  1.05, 0.72, 0.08, 1.85, wingCol, 0, -0.26, 0);
    // Twin under-wing turbofan engines
    mb.addCylinder(0.10, 0.21, -0.78, 0.14, 0.14, 0.48, 8, engineCol, 0, 0, -Math.PI / 2);
    mb.addCylinder(0.10, 0.21,  0.78, 0.14, 0.14, 0.48, 8, engineCol, 0, 0, -Math.PI / 2);
    // Horizontal stabilizers at tail
    mb.addBox(-1.32, 0.48, -0.45, 0.34, 0.06, 0.78, wingCol, 0, 0.25, 0);
    mb.addBox(-1.32, 0.48,  0.45, 0.34, 0.06, 0.78, wingCol, 0, -0.25, 0);
    // Landing gear wheels (subtle)
    mb.addBox(0.85, 0.12, 0, 0.14, 0.16, 0.10, glassCol);
    mb.addBox(-0.15, 0.12, -0.32, 0.16, 0.16, 0.10, glassCol);
    mb.addBox(-0.15, 0.12,  0.32, 0.16, 0.16, 0.10, glassCol);
    m.airplaneBody = mb.build(gl);
  }
  {
    // Tinted airline livery accent (vertical tail fin + wingtips + fuselage stripe)
    const mb = new MeshBuilder();
    mb.addBox(-1.26, 0.86, 0, 0.50, 0.66, 0.09, WHITE, 0, 0, 0.24);
    mb.addBox(0.0, 0.43, 0, 2.05, 0.10, 0.62, WHITE);
    mb.addBox(-0.28, 0.42, -1.94, 0.34, 0.20, 0.06, WHITE, 0.35, 0.26, 0);
    mb.addBox(-0.28, 0.42,  1.94, 0.34, 0.20, 0.06, WHITE, -0.35, -0.26, 0);
    m.airplaneAccent = mb.build(gl);
  }

  // ---- 9. RUNWAY & EFFECTS ----
  {
    // Runway tarmac slab (unit 1x1 scaled to runway length x width)
    const mb = new MeshBuilder();
    mb.addBox(0, -0.10, 0, 1.0, 0.20, 1.0, rgb(0x27303f));
    m.runwayAsphalt = mb.build(gl);
  }
  {
    const mb = new MeshBuilder();
    mb.addBox(0, 0.01, 0, 1.0, 0.02, 1.0, WHITE);
    m.unitQuadBox = mb.build(gl);
  }
  {
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.06, 0, 0.09, 0.06, 0.12, 8, WHITE);
    m.runwayLight = mb.build(gl);
  }
  {
    // Soft ground shadow disc
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0, 0, 0.38, 0.38, 0.01, 12, rgb(0x0b1120));
    m.shadowDisc = mb.build(gl);
  }
  {
    // Flickering flame cone
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.25, 0, 0.24, 0.0, 0.52, 6, WHITE);
    m.flameCone = mb.build(gl);
  }
  {
    // Chunky puff (smoke, dust, foam)
    const mb = new MeshBuilder();
    mb.addOctaSphere(0, 0, 0, 0.22, 0.22, 0.22, WHITE);
    m.puffSphere = mb.build(gl);
  }
  {
    // Jagged spark / lightning shard
    const mb = new MeshBuilder();
    mb.addBox(0, 0.14, 0, 0.08, 0.32, 0.08, WHITE, 0, 0, 0.35);
    mb.addBox(0.08, 0.38, 0, 0.07, 0.30, 0.07, WHITE, 0, 0, -0.45);
    m.sparkBolt = mb.build(gl);
  }
  {
    // Wind streak ribbon
    const mb = new MeshBuilder();
    mb.addBox(0, 0, 0, 1.6, 0.04, 0.09, WHITE);
    m.windRibbon = mb.build(gl);
  }

  return m;
}
