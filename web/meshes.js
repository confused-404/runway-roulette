// web/meshes.js — Procedural stylized low-poly 3D meshes for RUNWAY RUSH
// Cutaway Air Traffic Control Tower Cab + Live 3D Airfield, Runways & Aircraft.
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

      if (rBottom > 0.0001 && rTop > 0.0001) {
        this.addQuad(b1, b0, t0, t1, col);
      } else if (rBottom > 0.0001) {
        this.addTri(b1, b0, topCenter, col);
      } else if (rTop > 0.0001) {
        this.addTri(botCenter, t0, t1, col);
      }

      if (rTop > 0.0001) {
        this.addTri(topCenter, t1, t0, col);
      }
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

      this.addQuad(oi0, oi1, oo1, oo0, col);
      this.addQuad(bo1, bo0, oo0, oo1, col);
      this.addQuad(bi0, bi1, oi1, oi0, col);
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
    this.addTri(pts[0], pts[2], pts[1], col);
    this.addTri(pts[0], pts[3], pts[2], col);
    this.addTri(pts[0], pts[4], pts[3], col);
    this.addTri(pts[0], pts[1], pts[4], col);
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

// Helper: Sleek ATC Console Cabinet Base (top surface at y = 0.85)
function addConsoleCabinet(mb, bodyCol, trimCol, topCol) {
  const kickCol = rgb(0x0f172a);
  mb.addBox(0, 0.05, 0, 0.94, 0.10, 0.94, kickCol);
  mb.addBox(0, 0.44, 0, 0.96, 0.68, 0.96, bodyCol);
  mb.addBox(0, 0.66, 0, 0.98, 0.075, 0.98, trimCol);
  mb.addBox(0, 0.815, 0, 0.99, 0.07, 0.99, topCol);
}

// Helper: Chunky color-coded Flight Progress Strip holder (wide rectangular ATC strip)
function addFlightStrip(mb, holderCol, paperCol, stripeCol, badgeCol = null) {
  // Holder frame (wide rectangular strip tray)
  mb.addBox(0, 0.035, 0, 0.54, 0.055, 0.24, holderCol);
  // Crisp paper strip inserted inside
  mb.addBox(0, 0.068, 0, 0.46, 0.022, 0.18, paperCol);
  // Color-coded task stripe on left end
  mb.addBox(-0.16, 0.082, 0, 0.11, 0.015, 0.17, stripeCol);
  // Printed callsign data bars
  mb.addBox(0.05, 0.082, -0.03, 0.24, 0.012, 0.035, rgb(0x1e293b));
  mb.addBox(0.02, 0.082,  0.04, 0.18, 0.012, 0.028, rgb(0x475569));
  // Clip tab on right end
  mb.addBox(0.24, 0.075, 0, 0.06, 0.035, 0.12, badgeCol || stripeCol);
}

export function createMeshes(gl) {
  const m = {};
  const WHITE = rgb(0xffffff);

  // =========================================================================
  // 1. CONTROL TOWER FLOOR, ARCHITECTURE & PANORAMIC GLASS FRAMING
  // =========================================================================
  {
    // TileKind 1: Floor — Raised-access ATC control tower cab floor tile
    const mb = new MeshBuilder();
    mb.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x283548));
    mb.addBox(0, -0.004, 0, 0.94, 0.022, 0.94, rgb(0x475569));
    mb.addBox(0,  0.004, 0, 0.86, 0.010, 0.86, rgb(0x52627a));
    m.floorTile = mb.build(gl);
  }
  {
    // TileKind 2: SlickFloor — Glossy reflective wet/waxed ATC tile sheen
    const mb = new MeshBuilder();
    mb.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x3b82a6));
    mb.addBox(0, -0.004, 0, 0.95, 0.025, 0.95, rgb(0x93d5f5));
    // Glossy specular sheen streaks
    mb.addBox(-0.18, 0.012, -0.14, 0.40, 0.01, 0.08, rgb(0xe0f7ff), 0, 0.65, 0);
    mb.addBox( 0.16, 0.012,  0.16, 0.30, 0.01, 0.06, rgb(0xe0f7ff), 0, 0.65, 0);
    m.slickFloorTile = mb.build(gl);
  }
  {
    // TileKind 3: Conveyor — Sleek pneumatic flight-strip track
    const mb = new MeshBuilder();
    mb.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x1e293b));
    // Dark track channel
    mb.addBox(0, 0.006, 0, 0.82, 0.03, 0.99, rgb(0x0f172a));
    // Sleek metallic side rails with cyan edge trim
    mb.addBox(-0.445, 0.028, 0, 0.09, 0.06, 0.99, rgb(0x334155));
    mb.addBox( 0.445, 0.028, 0, 0.09, 0.06, 0.99, rgb(0x334155));
    mb.addBox(-0.445, 0.060, 0, 0.04, 0.016, 0.99, rgb(0x22d3ee));
    mb.addBox( 0.445, 0.060, 0, 0.04, 0.016, 0.99, rgb(0x22d3ee));
    m.conveyorBase = mb.build(gl);
  }
  {
    // Animated glowing cyan chevron pointing +Z (South)
    const mb = new MeshBuilder();
    mb.addBox(-0.12, 0.026, -0.04, 0.28, 0.022, 0.075, rgb(0x38bdf8), 0, -0.58, 0);
    mb.addBox( 0.12, 0.026, -0.04, 0.28, 0.022, 0.075, rgb(0x38bdf8), 0,  0.58, 0);
    m.conveyorArrow = mb.build(gl);
  }
  {
    // TileKind 4: Desk — Sleek ATC pass-through counter
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x334155), rgb(0x38bdf8), rgb(0x94a3b8));
    // Subtle dark anti-glare desk mat
    mb.addBox(0, 0.855, 0, 0.84, 0.014, 0.80, rgb(0x1e293b));
    m.desk = mb.build(gl);
  }
  {
    // TileKind 5: Wall — Structural ATC tower bulkhead pillar
    const mb = new MeshBuilder();
    mb.addBox(0, 0.08, 0, 0.99, 0.16, 0.99, rgb(0x1e293b));
    mb.addBox(0, 0.68, 0, 0.95, 1.04, 0.95, rgb(0x475569));
    mb.addBox(0, 0.88, 0, 0.98, 0.12, 0.98, rgb(0x0ea5e9));
    mb.addBox(0, 1.24, 0, 1.00, 0.09, 1.00, rgb(0x64748b));
    m.wall = mb.build(gl);
  }
  {
    // TileKind 14: Portal — Pneumatic elevator/lift pad
    const mbBase = new MeshBuilder();
    mbBase.addBox(0, -0.10, 0, 0.995, 0.20, 0.995, rgb(0x1e293b));
    mbBase.addCylinder(0, 0.02, 0, 0.45, 0.41, 0.05, 18, rgb(0x334155));
    mbBase.addCylinder(0, 0.032, 0, 0.30, 0.30, 0.04, 18, rgb(0x0f172a));
    m.portalBase = mbBase.build(gl);

    const mbRing = new MeshBuilder();
    mbRing.addRing(0, 0.07, 0, 0.30, 0.42, 0.06, 20, WHITE);
    m.portalRing = mbRing.build(gl);
  }
  {
    // Moving Tower Catwalk Platform (unit 1x1 scaled by w, 1, h)
    const mb = new MeshBuilder();
    mb.addBox(0, -0.11, 0, 0.98, 0.22, 0.98, rgb(0x334155));
    mb.addBox(0, 0.005, 0, 0.88, 0.03, 0.88, rgb(0x475569));
    // Hazard amber border strips
    mb.addBox(0, 0.016, -0.45, 0.98, 0.04, 0.08, rgb(0xf59e0b));
    mb.addBox(0, 0.016,  0.45, 0.98, 0.04, 0.08, rgb(0xf59e0b));
    mb.addBox(-0.45, 0.016, 0, 0.08, 0.04, 0.98, rgb(0xf59e0b));
    mb.addBox( 0.45, 0.016, 0, 0.08, 0.04, 0.98, rgb(0xf59e0b));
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
  {
    // Panoramic Control Tower North Parapet Sill (unit X scaled to tower width)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.16, 0, 1.0, 0.36, 0.18, rgb(0x1e293b));
    mb.addBox(0, 0.36, 0, 1.0, 0.06, 0.24, rgb(0x475569));
    // Subtle cyan architectural trim strip facing the cab interior
    mb.addBox(0, 0.24, 0.095, 1.0, 0.04, 0.02, rgb(0x38bdf8));
    m.towerParapet = mb.build(gl);
  }
  {
    // Panoramic Control Tower Angled Steel Window Mullion (flares outward toward -Z)
    const mb = new MeshBuilder();
    // Outward-leaning steel beam (rotX = -0.26 rad leans top toward -Z)
    mb.addBox(0, 0.80, -0.20, 0.075, 1.65, 0.095, rgb(0x1e293b), -0.26, 0, 0);
    // Base mounting bracket
    mb.addBox(0, 0.04, 0, 0.14, 0.10, 0.16, rgb(0x334155));
    m.towerMullion = mb.build(gl);
  }
  {
    // Subtle translucent angled glass pane (unit X scaled to tower width)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.78, -0.20, 1.0, 1.52, 0.02, rgb(0x7dd3fc), -0.26, 0, 0);
    m.towerGlassPane = mb.build(gl);
  }

  // =========================================================================
  // 2. AUTHENTIC 3D ATC CONSOLES (TileKind 6..13)
  // =========================================================================
  {
    // TileKind 6: StripPrinter — Dot-matrix flight strip printer with paper slot & cyan LED
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x334155), rgb(0x94a3b8), rgb(0xcbd5e1));
    // Beige/navy dot-matrix printer chassis on desk
    mb.addBox(0, 1.02, -0.04, 0.68, 0.34, 0.56, rgb(0xe2e8f0));
    mb.addBox(0, 1.05, 0.24, 0.66, 0.22, 0.04, rgb(0x1e293b));
    // Dark recessed paper feed slot
    mb.addBox(0, 1.195, -0.04, 0.52, 0.03, 0.12, rgb(0x0f172a));
    // Fresh white flight strips emerging from the slot
    mb.addBox(0, 1.24, -0.04, 0.44, 0.10, 0.03, rgb(0xf8fafc), -0.22, 0, 0);
    mb.addBox(0, 0.87, 0.28, 0.46, 0.03, 0.18, rgb(0xf8fafc));
    // Paper roll holder at back
    mb.addCylinder(0, 1.08, -0.34, 0.10, 0.10, 0.48, 10, rgb(0xf1f5f9), 0, 0, Math.PI / 2);
    m.stripPrinter = mb.build(gl);

    // Blinking cyan LED indicator
    const mbLed = new MeshBuilder();
    mbLed.addBox(0.24, 1.12, 0.265, 0.09, 0.055, 0.03, WHITE);
    m.stripPrinterLed = mbLed.build(gl);
  }
  {
    // TileKind 7: ClearanceDesk — Angled desk, headset stand, stamp pad & glowing blue strip board
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x1e3a5f), rgb(0x3b82f6), rgb(0x64748b));
    // Angled glowing blue flight-strip slope board
    mb.addBox(-0.08, 0.96, -0.10, 0.58, 0.16, 0.48, rgb(0x1e293b), 0.24, 0, 0);
    mb.addBox(-0.08, 1.045, -0.08, 0.50, 0.025, 0.40, rgb(0x38bdf8), 0.24, 0, 0);
    // Horizontal strip bay dividers on the board
    mb.addBox(-0.08, 1.06, -0.18, 0.46, 0.015, 0.03, rgb(0x0f172a), 0.24, 0, 0);
    mb.addBox(-0.08, 1.04, -0.05, 0.46, 0.015, 0.03, rgb(0x0f172a), 0.24, 0, 0);
    // Chunky blue clearance stamp pad on right
    mb.addBox(0.32, 0.88, 0.18, 0.22, 0.06, 0.22, rgb(0x2563eb));
    mb.addCylinder(0.32, 0.96, 0.18, 0.05, 0.07, 0.12, 8, rgb(0x1e293b));
    // Headset resting on stand at back-right
    mb.addCylinder(0.34, 1.02, -0.26, 0.03, 0.03, 0.34, 8, rgb(0x94a3b8));
    mb.addBox(0.34, 1.18, -0.26, 0.18, 0.10, 0.12, rgb(0x0f172a));
    m.clearanceDesk = mb.build(gl);
  }
  {
    // TileKind 8: RadarConsole — Iconic dark-navy ATC radar hood + glowing green CRT circular scope
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x0f172a), rgb(0x10b981), rgb(0x334155));
    // Sloped dark-navy radar CRT housing & visor hood
    mb.addBox(0, 1.14, -0.12, 0.78, 0.56, 0.54, rgb(0x1e293b));
    // Sunshade visor lip overhanging the front
    mb.addBox(0, 1.43, 0.08, 0.78, 0.07, 0.34, rgb(0x0f172a));
    mb.addBox(-0.37, 1.24, 0.12, 0.06, 0.36, 0.24, rgb(0x0f172a));
    mb.addBox( 0.37, 1.24, 0.12, 0.06, 0.36, 0.24, rgb(0x0f172a));
    // Glowing circular green CRT radar scope facing South (+Z) and slightly up
    mb.addCylinder(0, 1.16, 0.16, 0.26, 0.26, 0.04, 16, rgb(0x052e16), Math.PI * 0.44, 0, 0);
    mb.addRing(0, 1.16, 0.175, 0.22, 0.26, 0.03, 16, rgb(0x22c55e));
    // Inner glowing radar screen disc
    mb.addCylinder(0, 1.16, 0.172, 0.21, 0.21, 0.02, 16, rgb(0x16a34a), Math.PI * 0.44, 0, 0);
    // Keyboard deck in front
    mb.addBox(0, 0.88, 0.30, 0.62, 0.06, 0.24, rgb(0x334155), 0.18, 0, 0);
    m.radarConsole = mb.build(gl);

    // Rotating bright green radar sweep hand (centered at scope center 0, 1.16, 0.19)
    const mbSweep = new MeshBuilder();
    mbSweep.addBox(0.095, 0, 0, 0.19, 0.028, 0.025, rgb(0x86efac));
    mbSweep.addCylinder(0, 0, 0, 0.03, 0.03, 0.03, 8, rgb(0xdcfce7), Math.PI / 2, 0, 0);
    m.radarSweep = mbSweep.build(gl);

    // Dynamic status ring around top of radar hood (tinted by StationState)
    const mbRing = new MeshBuilder();
    mbRing.addRing(0, 1.49, -0.06, 0.26, 0.36, 0.065, 16, WHITE);
    m.radarRing = mbRing.build(gl);
  }
  {
    // TileKind 9: DivertConsole — Dual-screen weather/route terminal with amber/orange storm map
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x1e293b), rgb(0xf59e0b), rgb(0x334155));
    // Dual monitor stand
    mb.addBox(0, 0.98, -0.22, 0.14, 0.26, 0.12, rgb(0x0f172a));
    mb.addBox(0, 1.10, -0.20, 0.72, 0.06, 0.08, rgb(0x334155));
    // Left angled weather monitor (dark bezel + glowing amber storm-map display)
    mb.addBox(-0.24, 1.18, -0.10, 0.42, 0.36, 0.08, rgb(0x0f172a), -0.15, 0.22, 0);
    mb.addBox(-0.23, 1.18, -0.055, 0.35, 0.28, 0.02, rgb(0xf59e0b), -0.15, 0.22, 0);
    // Storm cell blob & route vector on left screen
    mb.addBox(-0.26, 1.21, -0.04, 0.14, 0.12, 0.015, rgb(0xdc2626), -0.15, 0.22, 0);
    // Right angled route monitor (dark bezel + orange/gold vector display)
    mb.addBox( 0.24, 1.18, -0.10, 0.42, 0.36, 0.08, rgb(0x0f172a), -0.15, -0.22, 0);
    mb.addBox( 0.23, 1.18, -0.055, 0.35, 0.28, 0.02, rgb(0xea580c), -0.15, -0.22, 0);
    mb.addBox( 0.22, 1.19, -0.04, 0.24, 0.035, 0.015, rgb(0xfef08a), -0.15, -0.22, 0.35);
    // Control trackball & keyboard
    mb.addBox(0, 0.88, 0.28, 0.66, 0.06, 0.24, rgb(0x334155), 0.15, 0, 0);
    mb.addOctaSphere(0.22, 0.92, 0.28, 0.06, 0.06, 0.06, rgb(0xfbbf24));
    m.divertConsole = mb.build(gl);

    // Dynamic status ring above DivertConsole
    const mbRing = new MeshBuilder();
    mbRing.addRing(0, 1.44, -0.10, 0.26, 0.36, 0.065, 16, WHITE);
    m.divertRing = mbRing.build(gl);
  }
  {
    // TileKind 10: TowerRadio — Elevated radio mast, twin gooseneck mics & emerald broadcast lights
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x0f172a), rgb(0x22c55e), rgb(0x1e293b));
    // Comms console slope panel with frequency bars
    mb.addBox(0, 0.96, 0.06, 0.78, 0.20, 0.50, rgb(0x334155), 0.20, 0, 0);
    mb.addBox(0, 1.04, 0.12, 0.58, 0.06, 0.14, rgb(0x10b981), 0.20, 0, 0);
    // Twin gooseneck microphones arching forward
    mb.addCylinder(-0.22, 1.12, 0.10, 0.025, 0.025, 0.30, 8, rgb(0x94a3b8), 0.35, 0, 0.15);
    mb.addOctaSphere(-0.18, 1.24, 0.18, 0.055, 0.055, 0.055, rgb(0x0f172a));
    mb.addCylinder( 0.22, 1.12, 0.10, 0.025, 0.025, 0.30, 8, rgb(0x94a3b8), 0.35, 0, -0.15);
    mb.addOctaSphere( 0.18, 1.24, 0.18, 0.055, 0.055, 0.055, rgb(0x0f172a));
    // Elevated radio antenna mast at back-center
    mb.addCylinder(0, 1.32, -0.32, 0.05, 0.03, 0.94, 8, rgb(0x64748b));
    mb.addBox(0, 1.56, -0.32, 0.54, 0.04, 0.04, rgb(0x94a3b8));
    mb.addBox(0, 1.72, -0.32, 0.34, 0.035, 0.035, rgb(0x94a3b8));
    m.towerRadio = mb.build(gl);

    // Pulsing broadcast beacon & bar (tinted green/amber/red dynamically)
    const mbLights = new MeshBuilder();
    mbLights.addOctaSphere(0, 1.82, -0.32, 0.11, 0.11, 0.11, WHITE);
    mbLights.addBox(0, 1.12, -0.22, 0.72, 0.08, 0.06, WHITE);
    m.towerRadioLights = mbLights.build(gl);
  }
  {
    // TileKind 11: GroundControl — Surface-movement radar console with green/yellow taxiway layout
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x1e293b), rgb(0xeab308), rgb(0x334155));
    // Wide angled SMR display hood
    mb.addBox(0, 1.06, -0.06, 0.84, 0.38, 0.52, rgb(0x0f172a), 0.18, 0, 0);
    // Dark green surface-radar screen
    mb.addBox(0, 1.16, 0.08, 0.74, 0.24, 0.04, rgb(0x064e3b), -0.45, 0, 0);
    // Miniature green/yellow runway & taxiway layout lines on screen
    mb.addBox(0, 1.18, 0.105, 0.62, 0.045, 0.02, rgb(0xfacc15), -0.45, 0, 0);
    mb.addBox(-0.14, 1.13, 0.115, 0.12, 0.09, 0.02, rgb(0x4ade80), -0.45, 0, 0.4);
    mb.addBox( 0.14, 1.13, 0.115, 0.12, 0.09, 0.02, rgb(0x4ade80), -0.45, 0, -0.4);
    // Beacon stanchion on back-right
    mb.addCylinder(0.32, 1.30, -0.26, 0.07, 0.07, 0.14, 10, rgb(0x334155));
    m.groundControl = mb.build(gl);

    // Flashing amber beacon dome (pulses urgently whenever any runway is occupied!)
    const mbBeacon = new MeshBuilder();
    mbBeacon.addCylinder(0.32, 1.43, -0.26, 0.10, 0.07, 0.16, 12, WHITE);
    m.groundBeacon = mbBeacon.build(gl);
  }
  {
    // TileKind 12: TcasConsole — High-visibility red/black striped TCAS Emergency Override console
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x18181b), rgb(0xef4444), rgb(0x27272a));
    // Red-and-black diagonal warning stripes on front cabinet face
    mb.addBox(-0.26, 0.44, 0.488, 0.15, 0.36, 0.02, rgb(0xef4444), 0, 0, 0.45);
    mb.addBox( 0.00, 0.44, 0.488, 0.15, 0.36, 0.02, rgb(0xef4444), 0, 0, 0.45);
    mb.addBox( 0.26, 0.44, 0.488, 0.15, 0.36, 0.02, rgb(0xef4444), 0, 0, 0.45);
    // Raised octagonal armored button housing
    mb.addCylinder(0, 0.94, 0, 0.38, 0.34, 0.18, 8, rgb(0x09090b));
    mb.addRing(0, 1.03, 0, 0.24, 0.35, 0.05, 12, rgb(0xfacc15));
    // Back TCAS warning header plate
    mb.addBox(0, 1.18, -0.34, 0.72, 0.28, 0.08, rgb(0x991b1b));
    mb.addBox(0, 1.18, -0.295, 0.56, 0.14, 0.02, rgb(0xfef08a));
    m.tcasConsole = mb.build(gl);

    // Big glowing red dome override button (pulses violently when state.tcas.active!)
    const mbBtn = new MeshBuilder();
    mbBtn.addCylinder(0, 1.08, 0, 0.23, 0.20, 0.14, 14, WHITE);
    mbBtn.addOctaSphere(0, 1.15, 0, 0.20, 0.10, 0.20, WHITE);
    m.tcasButton = mbBtn.build(gl);
  }
  {
    // TileKind 13: Shredder — Industrial cross-cut paper shredder bin
    const mb = new MeshBuilder();
    addConsoleCabinet(mb, rgb(0x334155), rgb(0xfacc15), rgb(0x475569));
    // Metallic shredder head & dark paper-feed slot
    mb.addBox(0, 0.91, 0, 0.76, 0.12, 0.66, rgb(0x64748b));
    mb.addBox(0, 0.975, 0, 0.58, 0.025, 0.14, rgb(0x0f172a));
    // Yellow/black caution stripes on front
    mb.addBox(-0.24, 0.44, 0.486, 0.14, 0.30, 0.02, rgb(0xfacc15), 0, 0, 0.45);
    mb.addBox( 0.00, 0.44, 0.486, 0.14, 0.30, 0.02, rgb(0xfacc15), 0, 0, 0.45);
    mb.addBox( 0.24, 0.44, 0.486, 0.14, 0.30, 0.02, rgb(0xfacc15), 0, 0, 0.45);
    m.shredder = mb.build(gl);
  }

  // =========================================================================
  // 3. PLAYERS (Chunky Overcooked-style ATC Controllers + 5P Floor Rings)
  // =========================================================================
  {
    const mb = new MeshBuilder();
    // Boots/Legs
    mb.addBox(-0.12, 0.10, 0, 0.15, 0.20, 0.18, rgb(0x1e293b));
    mb.addBox( 0.12, 0.10, 0, 0.15, 0.20, 0.18, rgb(0x1e293b));
    // Head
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
    const mb = new MeshBuilder();
    // Hi-vis vest torso
    mb.addBox(0, 0.38, 0, 0.44, 0.38, 0.34, WHITE);
    // Peaked ATC cap
    mb.addBox(0, 0.91, -0.01, 0.42, 0.12, 0.40, WHITE);
    mb.addBox(0, 0.87, 0.22, 0.34, 0.05, 0.16, WHITE);
    m.playerAccent = mb.build(gl);
  }
  {
    const mb = new MeshBuilder();
    mb.addBox(-0.28, 0, 0, 0.13, 0.13, 0.15, rgb(0xfcd5b5));
    mb.addBox( 0.28, 0, 0, 0.13, 0.13, 0.15, rgb(0xfcd5b5));
    m.playerHands = mb.build(gl);
  }

  // Distinct Geometric Floor Rings (1P-5P Colorblind-Safe)
  {
    const mb = new MeshBuilder();
    mb.addRing(0, 0, 0, 0.38, 0.49, 0.04, 24, WHITE);
    m.ring0 = mb.build(gl);
  }
  {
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

  // =========================================================================
  // 4. CARRIED ITEMS (ItemKind 1..7: Flight Progress Strips + Extinguisher)
  // =========================================================================
  {
    // 1: StripRaw — Crisp White Flight Progress Strip
    const mb = new MeshBuilder();
    addFlightStrip(mb, rgb(0xcbd5e1), rgb(0xffffff), rgb(0x94a3b8), rgb(0x475569));
    m.item1 = mb.build(gl);
  }
  {
    // 2: StripCleared — Blue Stamped Clearance Strip (TAKEOFF)
    const mb = new MeshBuilder();
    addFlightStrip(mb, rgb(0x1d4ed8), rgb(0xeff6ff), rgb(0x3b82f6), rgb(0x60a5fa));
    m.item2 = mb.build(gl);
  }
  {
    // 3: StripRadar — Cyan Radar-Locked Strip (LANDING)
    const mb = new MeshBuilder();
    addFlightStrip(mb, rgb(0x0e7490), rgb(0xecfeff), rgb(0x06b6d4), rgb(0x22d3ee));
    // Glowing radar lock dot
    mb.addCylinder(-0.16, 0.095, 0, 0.04, 0.04, 0.02, 8, rgb(0x4ade80));
    m.item3 = mb.build(gl);
  }
  {
    // 4: StripDiverted — Amber Reroute Strip (DIVERT)
    const mb = new MeshBuilder();
    addFlightStrip(mb, rgb(0xb45309), rgb(0xfffbeb), rgb(0xf59e0b), rgb(0xfbbf24));
    m.item4 = mb.build(gl);
  }
  {
    // 5: StripMayday — Crimson & Gold Priority Emergency Strip (MAYDAY)
    const mb = new MeshBuilder();
    addFlightStrip(mb, rgb(0x991b1b), rgb(0xfef2f2), rgb(0xef4444), rgb(0xfacc15));
    // Gold emergency stripe along edges
    mb.addBox(0, 0.072, -0.11, 0.54, 0.02, 0.03, rgb(0xfacc15));
    mb.addBox(0, 0.072,  0.11, 0.54, 0.02, 0.03, rgb(0xfacc15));
    m.item5 = mb.build(gl);
  }
  {
    // 6: StripBurnt — Charred/Fried Flight Strip with glowing ember
    const mb = new MeshBuilder();
    mb.addBox(0, 0.038, 0, 0.52, 0.055, 0.23, rgb(0x1c1917), 0, 0.08, 0.06);
    mb.addBox(0, 0.065, 0, 0.40, 0.025, 0.16, rgb(0x292524), 0, -0.05, 0);
    mb.addOctaSphere(0.08, 0.095, 0.02, 0.05, 0.035, 0.05, rgb(0xf97316));
    m.item6 = mb.build(gl);
  }
  {
    // 7: Extinguisher — Red Halon Console Extinguisher Canister
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.22, 0, 0.14, 0.14, 0.42, 10, rgb(0xdc2626));
    mb.addCylinder(0, 0.45, 0, 0.12, 0.05, 0.08, 10, rgb(0x991b1b));
    mb.addBox(0, 0.51, 0, 0.14, 0.06, 0.06, rgb(0x1e293b));
    mb.addBox(0.14, 0.36, 0.08, 0.06, 0.20, 0.06, rgb(0x1e293b), 0.3, 0, -0.3);
    mb.addCylinder(0.18, 0.28, 0.18, 0.03, 0.07, 0.12, 8, rgb(0xfacc15), Math.PI / 2, 0, 0);
    m.item7 = mb.build(gl);
  }

  // =========================================================================
  // 5. LIVE 3D AIRCRAFT (Clean Multi-Part Low-Poly Jetliner facing +X)
  // =========================================================================
  {
    const mb = new MeshBuilder();
    const fuseCol = rgb(0xf8fafc);
    const bellyCol = rgb(0xcbd5e1);
    const wingCol = rgb(0xe2e8f0);
    const glassCol = rgb(0x0f172a);
    const engineCol = rgb(0x475569);

    // Main fuselage (horizontal cylinder along X, bottom at ~y=0.05)
    mb.addCylinder(0.0, 0.40, 0, 0.30, 0.30, 2.15, 12, fuseCol, 0, 0, -Math.PI / 2);
    // Tapered nose cone (+X)
    mb.addCylinder(1.32, 0.37, 0, 0.30, 0.07, 0.56, 12, fuseCol, 0, 0, -Math.PI / 2);
    // Tapered tail cone (-X)
    mb.addCylinder(-1.38, 0.44, 0, 0.10, 0.30, 0.66, 12, bellyCol, 0, 0, -Math.PI / 2);
    // Cockpit canopy
    mb.addBox(1.14, 0.51, 0, 0.28, 0.13, 0.35, glassCol, 0, 0, -0.35);
    // Swept main wings (left -Z, right +Z)
    mb.addBox(-0.05, 0.32, -1.06, 0.72, 0.08, 1.88, wingCol, 0,  0.26, 0);
    mb.addBox(-0.05, 0.32,  1.06, 0.72, 0.08, 1.88, wingCol, 0, -0.26, 0);
    // Twin underwing turbofan engines
    mb.addCylinder(0.10, 0.19, -0.78, 0.14, 0.14, 0.48, 8, engineCol, 0, 0, -Math.PI / 2);
    mb.addCylinder(0.10, 0.19,  0.78, 0.14, 0.14, 0.48, 8, engineCol, 0, 0, -Math.PI / 2);
    // Horizontal tailplanes
    mb.addBox(-1.34, 0.46, -0.45, 0.34, 0.06, 0.78, wingCol, 0,  0.25, 0);
    mb.addBox(-1.34, 0.46,  0.45, 0.34, 0.06, 0.78, wingCol, 0, -0.25, 0);
    // Landing gear wheels
    mb.addBox(0.85, 0.10, 0, 0.14, 0.14, 0.10, glassCol);
    mb.addBox(-0.15, 0.10, -0.32, 0.16, 0.14, 0.10, glassCol);
    mb.addBox(-0.15, 0.10,  0.32, 0.16, 0.14, 0.10, glassCol);
    m.airplaneBody = mb.build(gl);
  }
  {
    // Color-coded livery accent (tail fin + wingtips + fuselage stripe)
    const mb = new MeshBuilder();
    mb.addBox(-1.28, 0.85, 0, 0.52, 0.68, 0.09, WHITE, 0, 0, 0.24);
    mb.addBox(0.0, 0.41, 0, 2.08, 0.11, 0.62, WHITE);
    mb.addBox(-0.28, 0.40, -1.96, 0.36, 0.22, 0.06, WHITE,  0.35,  0.26, 0);
    mb.addBox(-0.28, 0.40,  1.96, 0.36, 0.22, 0.06, WHITE, -0.35, -0.26, 0);
    m.airplaneAccent = mb.build(gl);
  }

  // =========================================================================
  // 6. AIRFIELD, RUNWAYS, TCAS COLLISION BEAM, STORM CLOUD & EFFECTS
  // =========================================================================
  {
    // Expansive airport airfield ground apron (grassy-slate airfield base)
    const mb = new MeshBuilder();
    mb.addBox(0, -0.16, 0, 1.0, 0.10, 1.0, rgb(0x2a3b34));
    m.airfieldGround = mb.build(gl);
  }
  {
    // Runway asphalt slab (unit 1x1 scaled to length x width)
    const mb = new MeshBuilder();
    mb.addBox(0, -0.06, 0, 1.0, 0.14, 1.0, rgb(0x222a38));
    m.runwayAsphalt = mb.build(gl);
  }
  {
    // Unit flat marking bar (centerlines, piano-key thresholds, taxiways)
    const mb = new MeshBuilder();
    mb.addBox(0, 0.015, 0, 1.0, 0.02, 1.0, WHITE);
    m.unitQuadBox = mb.build(gl);
  }
  {
    // Runway edge light stanchion
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.07, 0, 0.10, 0.07, 0.14, 8, WHITE);
    m.runwayLight = mb.build(gl);
  }
  {
    // Unit Y-axis cylinder (y in [-0.5, 0.5], radius 1) for TCAS beam & lightning bolts
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0, 0, 1.0, 1.0, 1.0, 10, WHITE);
    m.tcasBeam = mb.build(gl);
  }
  {
    // Glowing TCAS midpoint warning sphere
    const mb = new MeshBuilder();
    mb.addOctaSphere(0, 0, 0, 0.45, 0.45, 0.45, WHITE);
    m.tcasSphere = mb.build(gl);
  }
  {
    // Billowing 3D Storm Cell Cloud (dark slate/purple thunderhead cluster)
    const mb = new MeshBuilder();
    const darkSlate = rgb(0x272a3f);
    const stormPurple = rgb(0x3b2f5c);
    const midCloud = rgb(0x333c54);
    const topCloud = rgb(0x475569);

    mb.addOctaSphere( 0.0,  0.20,  0.0,  2.2, 1.05, 1.35, darkSlate);
    mb.addOctaSphere(-1.45, 0.05,  0.25, 1.55, 0.85, 1.10, stormPurple);
    mb.addOctaSphere( 1.50, 0.10, -0.15, 1.65, 0.90, 1.15, midCloud);
    mb.addOctaSphere(-0.55, 0.72, -0.15, 1.45, 0.85, 1.00, topCloud);
    mb.addOctaSphere( 0.75, 0.65,  0.20, 1.35, 0.80, 0.95, stormPurple);
    mb.addOctaSphere( 0.0, -0.25,  0.0,  2.4, 0.55, 1.40, rgb(0x1e1b33));
    m.stormCloud = mb.build(gl);
  }
  {
    // Soft ground shadow disc
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0, 0, 0.38, 0.38, 0.01, 14, rgb(0x090f1d));
    m.shadowDisc = mb.build(gl);
  }
  {
    // Flickering flame cone
    const mb = new MeshBuilder();
    mb.addCylinder(0, 0.25, 0, 0.24, 0.0, 0.52, 6, WHITE);
    m.flameCone = mb.build(gl);
  }
  {
    // Chunky puff (smoke, dust, foam, tire-smoke)
    const mb = new MeshBuilder();
    mb.addOctaSphere(0, 0, 0, 0.22, 0.22, 0.22, WHITE);
    m.puffSphere = mb.build(gl);
  }
  {
    // Jagged spark shard
    const mb = new MeshBuilder();
    mb.addBox(0, 0.14, 0, 0.08, 0.32, 0.08, WHITE, 0, 0, 0.35);
    mb.addBox(0.08, 0.38, 0, 0.07, 0.30, 0.07, WHITE, 0, 0, -0.45);
    m.sparkBolt = mb.build(gl);
  }
  {
    // Wind / rain streak ribbon
    const mb = new MeshBuilder();
    mb.addBox(0, 0, 0, 1.6, 0.04, 0.09, WHITE);
    m.windRibbon = mb.build(gl);
  }

  return m;
}
