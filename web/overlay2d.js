// ============================================================================
// RUNWAY RUSH — 2D World-Space Airspace & Tower Diegetic Overlay (WorldOverlay2D)
// Projects crisp live 3D aircraft callsign tags, TCAS midpoint collision badges,
// runway status pills, console labels/progress/overheat alarms, strip badges,
// P1-P5 tags, emotes & floating score popups over the WebGL2 scene.
// ============================================================================

const PLAYER_COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#eab308', '#a855f7'];
const PLAYER_TEXT   = ['#ffffff', '#ffffff', '#052e16', '#422006', '#ffffff'];

// Matches EmoteKind (1..4) in docs/WASM_CONTRACT.md
const EMOTE_LABELS = {
  1: 'MOVE!',
  2: 'GROUND!',
  3: 'TCAS!',
  4: 'FIRE!',
};

// Matches ItemKind (1..7) in docs/WASM_CONTRACT.md
const ITEM_BADGES = {
  1: { code: 'RAW',    bg: '#f8fafc', fg: '#0f172a', border: '#64748b' }, // StripRaw
  2: { code: 'CLR',    bg: '#2563eb', fg: '#ffffff', border: '#93c5fd' }, // StripCleared
  3: { code: 'RDR',    bg: '#0891b2', fg: '#ffffff', border: '#67e8f9' }, // StripRadar
  4: { code: 'DIV',    bg: '#d97706', fg: '#ffffff', border: '#fde68a' }, // StripDiverted
  5: { code: 'MAYDAY', bg: '#dc2626', fg: '#ffffff', border: '#fef08a', pulse: true }, // StripMayday
  6: { code: 'FRIED',  bg: '#1c1917', fg: '#fb923c', border: '#ef4444' }, // StripBurnt
  7: { code: '🧯',     bg: '#dc2626', fg: '#ffffff', border: '#fecaca' }, // Extinguisher
};

// Matches TileKind (6..13) in docs/WASM_CONTRACT.md
const CONSOLE_LABELS = {
  6:  { text: 'PRINTER', bg: 'rgba(51, 65, 85, 0.88)',  fg: '#f8fafc', border: '#94a3b8' },
  7:  { text: 'CLEAR',   bg: 'rgba(37, 99, 235, 0.88)', fg: '#ffffff', border: '#93c5fd' },
  8:  { text: 'RADAR',   bg: 'rgba(8, 145, 178, 0.88)', fg: '#ffffff', border: '#67e8f9' },
  9:  { text: 'DIVERT',  bg: 'rgba(217, 119, 6, 0.88)', fg: '#ffffff', border: '#fde68a' },
  10: { text: 'RADIO',   bg: 'rgba(5, 150, 105, 0.9)',  fg: '#ffffff', border: '#6ee7b7' },
  11: { text: 'GROUND',  bg: 'rgba(180, 83, 9, 0.88)',  fg: '#fef3c7', border: '#fbbf24' },
  12: { text: 'TCAS',    bg: 'rgba(185, 28, 28, 0.9)',  fg: '#ffffff', border: '#fca5a5' },
  13: { text: 'SHRED',   bg: 'rgba(30, 41, 59, 0.86)',  fg: '#cbd5e1', border: '#64748b' },
};

export class WorldOverlay2D {
  constructor(canvas, renderer) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.renderer = renderer;
    this.levelStatic = null;
    this.popups = [];
    this.time = 0;
    this.dpr = 1;
    this.cssWidth = 0;
    this.cssHeight = 0;

    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssWidth = this.canvas.clientWidth || window.innerWidth;
    this.cssHeight = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.cssWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.cssHeight * this.dpr));
  }

  setLevelStatic(levelStatic) {
    this.levelStatic = levelStatic;
    this.reset();
  }

  reset() {
    this.popups = [];
  }

  // Maps tower sim coords (simX, simY, simZ) -> WebGL2 (simX, simZ, simY) -> screen (x, y)
  _project(simX, simY, simZ) {
    if (!this.renderer || typeof this.renderer.project !== 'function') {
      return { x: 0, y: 0, visible: false };
    }
    return this.renderer.project(simX, simY, simZ);
  }

  pushEvents(state) {
    if (!state || !state.events || !state.events.length) return;
    const comboMult = state.combo_mult || 1;
    const midX = this.levelStatic ? this.levelStatic.width * 0.5 : 7;
    const midY = this.levelStatic ? this.levelStatic.height * 0.5 : 4;

    for (const ev of state.events) {
      const ex = typeof ev.x === 'number' ? ev.x : midX;
      const ey = typeof ev.y === 'number' ? ev.y : midY;

      if (ev.k === 11) {
        // ClearanceOk: ev.v is total points earned
        const pts = ev.v || 60;
        this.popups.push({
          x: ex, y: ey, z: 1.65,
          text: `+${pts}`,
          color: '#4ade80',
          scale: 1.25,
          life: 1.35,
          maxLife: 1.35,
        });
        if (comboMult >= 2) {
          this.popups.push({
            x: ex, y: ey - 0.35, z: 2.15,
            text: `${comboMult}x COMBO!`,
            color: comboMult >= 4 ? '#fde047' : '#fb923c',
            scale: 1.05,
            life: 1.25,
            maxLife: 1.25,
          });
        }
      } else if (ev.k === 12) {
        // ClearanceBad
        this.popups.push({
          x: ex, y: ey, z: 1.65,
          text: 'WRONG STRIP!',
          color: '#f87171',
          scale: 1.0,
          life: 1.15,
          maxLife: 1.15,
        });
      } else if (ev.k === 13) {
        // TicketExpire
        this.popups.push({
          x: ex, y: ey, z: 1.85,
          text: '-10 EXPIRED!',
          color: '#ef4444',
          scale: 1.15,
          life: 1.4,
          maxLife: 1.4,
        });
      } else if (ev.k === 20) {
        // RunwayBlocked
        this.popups.push({
          x: ex, y: ey, z: 1.75,
          text: 'RUNWAY BLOCKED!',
          color: '#fbbf24',
          scale: 1.08,
          life: 1.35,
          maxLife: 1.35,
        });
      } else if (ev.k === 21) {
        // GroundCleared
        this.popups.push({
          x: ex, y: ey, z: 1.65,
          text: 'RUNWAY CLEAR!',
          color: '#34d399',
          scale: 1.05,
          life: 1.15,
          maxLife: 1.15,
        });
      } else if (ev.k === 22) {
        // TcasWarn
        this.popups.push({
          x: midX, y: 1.5, z: 2.0,
          text: '⚠ TCAS ALERT!',
          color: '#f87171',
          scale: 1.3,
          life: 1.5,
          maxLife: 1.5,
        });
      } else if (ev.k === 23) {
        // TcasResolved
        const pts = ev.v || 80;
        this.popups.push({
          x: ex, y: ey, z: 1.85,
          text: `+${pts} TCAS SAVED!`,
          color: '#4ade80',
          scale: 1.35,
          life: 1.65,
          maxLife: 1.65,
        });
      } else if (ev.k === 24) {
        // TcasFail
        const pen = ev.v || 25;
        this.popups.push({
          x: midX, y: 1.5, z: 2.0,
          text: `-${pen} NEAR MISS!`,
          color: '#ef4444',
          scale: 1.35,
          life: 1.65,
          maxLife: 1.65,
        });
      } else if (ev.k === 25) {
        // StormStart
        this.popups.push({
          x: midX, y: 0.5, z: 2.0,
          text: '⛈ STORM CELL!',
          color: '#c084fc',
          scale: 1.15,
          life: 1.4,
          maxLife: 1.4,
        });
      } else if (ev.k === 3) {
        // Catch
        this.popups.push({
          x: ex, y: ey, z: 1.5,
          text: 'NICE CATCH!',
          color: '#38bdf8',
          scale: 0.85,
          life: 0.75,
          maxLife: 0.75,
        });
      } else if (ev.k === 9) {
        // Ignite
        this.popups.push({
          x: ex, y: ey, z: 1.7,
          text: 'CONSOLE FIRE!',
          color: '#fb923c',
          scale: 1.2,
          life: 1.1,
          maxLife: 1.1,
        });
      } else if (ev.k === 16) {
        // PortalWarp
        this.popups.push({
          x: ex, y: ey, z: 1.4,
          text: 'WARP!',
          color: '#c084fc',
          scale: 0.85,
          life: 0.7,
          maxLife: 0.7,
        });
      }
    }
  }

  render(state, dt = 0.0167) {
    const ctx = this.ctx;
    if (!ctx) return;

    this.time += dt;

    if (
      this.cssWidth !== (this.canvas.clientWidth || window.innerWidth) ||
      this.cssHeight !== (this.canvas.clientHeight || window.innerHeight)
    ) {
      this.resize();
    }

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    if (!state) return;

    // Airspace overlays (background sky & runways)
    this._drawRunwayStatusPills(ctx, state);
    this._drawAircraftTags(ctx, state);
    this._drawTcasOverlay(ctx, state);

    // Control tower overlays (consoles, strips, players, hazards, popups)
    this._drawConsoleLabels(ctx, state);
    this._drawEnvironmentalTelegraphs(ctx, state);
    this._drawStations(ctx, state);
    this._drawLooseItems(ctx, state);
    this._drawPlayers(ctx, state);
    this._drawPopups(ctx, dt);
  }

  // --------------------------------------------------------------------------
  // Live Airspace: Runway Status Pills, 3D Aircraft Tags & TCAS Midpoint
  // --------------------------------------------------------------------------

  _drawRunwayStatusPills(ctx, state) {
    if (!state.runways || !state.runways.length) return;
    const width = this.levelStatic ? this.levelStatic.width : 14;

    for (const rwy of state.runways) {
      const rwyName = rwy.id === 0 ? 'RWY 09' : 'RWY 27';
      const p = this._project(width * 0.5, rwy.z, 0.2);
      if (!p.visible) continue;

      if (rwy.storm_blocked) {
        this._drawPill(ctx, p.x, p.y, `⛈ ${rwyName}: STORM CLOSED`, 'rgba(88, 28, 135, 0.92)', '#f3e8ff', '#c084fc');
      } else if (rwy.occupied) {
        const pulse = Math.sin(this.time * 10) > 0;
        this._drawPill(
          ctx,
          p.x,
          p.y,
          `⚠ ${rwyName}: OCCUPIED — GROUND!`,
          pulse ? 'rgba(217, 119, 6, 0.96)' : 'rgba(146, 64, 14, 0.92)',
          '#fefce8',
          '#fde047'
        );
        if (rwy.clearing_progress && rwy.clearing_progress > 0.01) {
          this._drawProgressBar(ctx, p.x, p.y + 18, rwy.clearing_progress, '#22c55e', 76);
        }
      } else {
        this._drawPill(ctx, p.x, p.y, `✓ ${rwyName}: CLEAR`, 'rgba(20, 83, 45, 0.88)', '#dcfce7', '#4ade80');
      }
    }
  }

  _drawAircraftTags(ctx, state) {
    if (!state.aircraft || !state.aircraft.length) return;

    for (const a of state.aircraft) {
      const p = this._project(a.x, a.z, a.y + 0.7);
      if (!p.visible) continue;

      const cs = a.callsign || `FLT${a.id}`;
      let text = `${cs} ✈`;
      let bg = 'rgba(30, 64, 175, 0.9)';
      let fg = '#ffffff';
      let border = '#93c5fd';

      if (a.kind === 0 || a.kind === 1) {
        // Takeoff wait / roll
        text = `${cs} ✈`;
        bg = 'rgba(37, 99, 235, 0.92)';
        border = '#93c5fd';
      } else if (a.kind === 2 || a.kind === 3) {
        // Landing approach / roll
        text = `${cs} 🛬`;
        bg = 'rgba(5, 150, 105, 0.92)';
        border = '#6ee7b7';
      } else if (a.kind === 4 || a.kind === 5) {
        // Divert approach / bank
        text = `${cs} ↪`;
        bg = 'rgba(217, 119, 6, 0.92)';
        border = '#fde68a';
      } else if (a.kind === 6) {
        // Mayday approach
        const flash = Math.sin(this.time * 14) > 0;
        text = `${cs} MAYDAY!`;
        bg = flash ? 'rgba(220, 38, 38, 0.96)' : 'rgba(127, 29, 29, 0.92)';
        border = '#fef08a';
      } else if (a.kind === 7 || a.kind === 8) {
        // Live TCAS aircraft
        const flash = Math.sin(this.time * 16) > 0;
        text = `TCAS! ${cs}`;
        bg = flash ? 'rgba(220, 38, 38, 0.96)' : 'rgba(153, 27, 27, 0.92)';
        border = '#fde047';
      }

      this._drawMiniTag(ctx, p.x, p.y, text, bg, fg, border);
    }
  }

  _drawTcasOverlay(ctx, state) {
    const tcas = state.tcas;
    if (!tcas) return;

    const mx = ((tcas.x1 || 0) + (tcas.x2 || 0)) * 0.5;
    const my = ((tcas.y1 || 0) + (tcas.y2 || 0)) * 0.5;
    const mz = ((tcas.z1 || 0) + (tcas.z2 || 0)) * 0.5;

    if (tcas.active) {
      const p1 = this._project(tcas.x1, tcas.z1, tcas.y1);
      const p2 = this._project(tcas.x2, tcas.z2, tcas.y2);
      if (p1.visible && p2.visible) {
        const pulse = 0.65 + Math.sin(this.time * 16) * 0.35;
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
      }

      const pm = this._project(mx, mz, my + 0.65);
      if (pm.visible) {
        const flash = Math.sin(this.time * 14) > 0;
        const tLeft = Math.max(0, tcas.time_left || 0).toFixed(1);
        this._drawPill(
          ctx,
          pm.x,
          pm.y,
          `⚠ COLLISION ${tLeft}s`,
          flash ? '#dc2626' : '#991b1b',
          '#ffffff',
          '#fde047'
        );
      }
    } else if (tcas.resolved_timer && tcas.resolved_timer > 0) {
      const pm = this._project(mx, mz, my + 0.65);
      if (pm.visible) {
        this._drawPill(ctx, pm.x, pm.y, '✓ TCAS CLEAR!', '#15803d', '#ecfdf5', '#86efac');
      }
    }
  }

  // --------------------------------------------------------------------------
  // Tower Console Micro-Labels
  // --------------------------------------------------------------------------

  _drawConsoleLabels(ctx, state) {
    if (!this.levelStatic || !this.levelStatic.tiles) return;
    const { width, height, tiles } = this.levelStatic;
    const anyOccupied = !!(state.runways && state.runways.some((r) => r.occupied));
    const tcasActive = !!(state.tcas && state.tcas.active);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const tk = tiles[y * width + x];
        const def = CONSOLE_LABELS[tk];
        if (!def) continue;

        const p = this._project(x + 0.5, y + 0.5, 0.92);
        if (!p.visible) continue;

        let bg = def.bg;
        let fg = def.fg;
        let border = def.border;
        let text = def.text;

        if (tk === 11 && anyOccupied) {
          const pulse = Math.sin(this.time * 12) > 0;
          bg = pulse ? 'rgba(245, 158, 11, 0.98)' : 'rgba(180, 83, 9, 0.95)';
          fg = pulse ? '#0f172a' : '#fef3c7';
          border = '#fde047';
        } else if (tk === 12 && tcasActive) {
          const pulse = Math.sin(this.time * 16) > 0;
          bg = pulse ? 'rgba(239, 68, 68, 0.98)' : 'rgba(153, 27, 27, 0.95)';
          fg = '#ffffff';
          border = '#fde047';
        }

        this._drawConsoleMicroLabel(ctx, p.x, p.y, text, bg, fg, border);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Stations: Strip Badges, Progress Bars, Checkmarks, Overheat Warnings & Fire
  // --------------------------------------------------------------------------

  _drawStations(ctx, state) {
    if (!state.stations) return;

    for (const st of state.stations) {
      const cx = st.x + 0.5;
      const cy = st.y + 0.5;

      // 1. Strip / Extinguisher badge above console/desk
      if (st.item) {
        const p = this._project(cx, cy, 1.48);
        if (p.visible && (st.state === 0 || st.state === 1)) {
          this._drawStripBadge(ctx, p.x, p.y - (st.state === 1 ? 15 : 0), st.item.k);
        }
      }

      // 2. Active progress bar (state === 1: Working / Processing)
      if (st.state === 1) {
        const p = this._project(cx, cy, 1.28);
        if (p.visible) {
          this._drawProgressBar(ctx, p.x, p.y, st.progress || 0, '#22c55e');
        }
      }

      // 3. Ready green checkmark (state === 2)
      if (st.state === 2) {
        const bob = Math.sin(this.time * 6) * 3;
        const p = this._project(cx, cy, 1.65);
        if (p.visible) {
          this._drawCheckBadge(ctx, p.x, p.y + bob);
        }
      }

      // 4. Escalating blinking red '!' overheat warning (state 3 = slow, 4 = fast/frantic)
      if (st.state === 3 || st.state === 4) {
        const frantic = st.state === 4 && (st.overcook || 0) >= 8.0;
        const freq = frantic ? 5.0 : st.state === 4 ? 3.5 : 1.0;
        const blink = Math.sin(this.time * Math.PI * 2 * freq) >= -0.15;
        const p = this._project(cx, cy, 1.78);
        if (p.visible && blink) {
          const scale = frantic ? 1.28 : st.state === 4 ? 1.14 : 1.0;
          this._drawWarnBadge(ctx, p.x, p.y, scale);
        }
      }

      // 5. Active Electrical Fire (state === 5 or fire > 0)
      if (st.state === 5 || (st.fire && st.fire > 0)) {
        const p = this._project(cx, cy, 1.68);
        if (p.visible) {
          const flicker = Math.sin(this.time * 18 + st.x) * 2.5;
          this._drawFireBadge(ctx, p.x, p.y + flicker, st.fire || 1.0);
        }
      }
    }
  }

  _drawLooseItems(ctx, state) {
    if (!state.loose) return;
    for (const lo of state.loose) {
      if (!lo.item) continue;
      const p = this._project(lo.x, lo.y, (lo.z || 0) + 0.72);
      if (!p.visible) continue;
      this._drawStripBadge(ctx, p.x, p.y, lo.item.k, lo.thrown ? 0.92 : 0.85);
    }
  }

  // --------------------------------------------------------------------------
  // Players: Colorblind Badges, Carried Strip Badge, Emotes & Respawn Rings
  // --------------------------------------------------------------------------

  _drawPlayers(ctx, state) {
    if (!state.players) return;
    const isSolo = state.players.length === 2 && typeof state.active_solo_idx === 'number';

    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      const colorIdx = (typeof pl.color === 'number' ? pl.color : i) % 5;
      const bg = PLAYER_COLORS[colorIdx];
      const fg = PLAYER_TEXT[colorIdx];

      // Respawn countdown ring when fallen into stairwell void
      if (pl.respawn_t && pl.respawn_t > 0) {
        const p = this._project(pl.x, pl.y, 1.1);
        if (p.visible) {
          const maxT = state.assist_mode ? 2.0 : 5.0;
          this._drawRespawnRing(ctx, p.x, p.y, pl.respawn_t, maxT, bg, `P${i + 1}`);
        }
        continue;
      }

      // Overhead P1-P5 badge
      const head = this._project(pl.x, pl.y, 1.75);
      if (head.visible) {
        const isActiveSolo = isSolo && state.active_solo_idx === i;
        this._drawPlayerTag(ctx, head.x, head.y, `P${i + 1}`, bg, fg, isActiveSolo);

        // Carried Flight Strip / Extinguisher badge above player tag
        const hasHeld = pl.held && pl.held.k > 0;
        if (hasHeld) {
          this._drawStripBadge(ctx, head.x, head.y - 23, pl.held.k, 0.92);
        }

        // Emote speech bubble
        if (pl.emote && pl.emote > 0 && pl.emote_t > 0) {
          const label = EMOTE_LABELS[pl.emote] || 'RADIO!';
          const offsetY = hasHeld ? -48 : -29;
          this._drawEmoteBubble(ctx, head.x, head.y + offsetY, label);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Environmental Telegraphs: Sliding Catwalks, Crosswind, Electrical Sparks
  // --------------------------------------------------------------------------

  _drawEnvironmentalTelegraphs(ctx, state) {
    const tcasActive = !!(state.tcas && state.tcas.active);
    const bannerBaseY = tcasActive ? 104 : 56;

    // 1. Sliding Catwalks
    if (state.platforms) {
      let anyWarning = false;
      for (const plat of state.platforms) {
        if (plat.state === 1 || plat.state === 2) {
          if (plat.state === 1) anyWarning = true;
          const cx = plat.x + (plat.w || 2) * 0.5;
          const cy = plat.y + (plat.h || 2) * 0.5;
          const p = this._project(cx, cy, 0.9);
          if (p.visible) {
            const flash = Math.sin(this.time * 14) > 0;
            const txt = plat.state === 1
              ? `⇄ SHIFT ${Math.max(0, plat.warn_t || 0).toFixed(1)}s`
              : '⇄ SHIFTING';
            this._drawPill(
              ctx,
              p.x,
              p.y,
              txt,
              flash ? '#f59e0b' : '#78350f',
              flash ? '#0f172a' : '#fef3c7',
              '#fde047'
            );
          }
        }
      }
      if (anyWarning) {
        this._drawTopBanner(ctx, '⚠ CATWALK SHIFTING — CLEAR THE BRIDGE!', '#f59e0b', '#0f172a', bannerBaseY);
      }
    }

    // 2. Crosswind Gusts
    if (state.wind && (state.wind.state === 1 || state.wind.state === 2)) {
      const active = state.wind.state === 2;
      const dx = state.wind.dx || 1;
      const dy = state.wind.dy || 0;
      const angle = Math.atan2(dy, dx);

      this._drawTopBanner(
        ctx,
        active ? '💨 CROSSWIND GUST ACTIVE!' : '⚠ CROSSWIND INCOMING — BRACE!',
        active ? '#0284c7' : '#0369a1',
        '#f8fafc',
        bannerBaseY + 34
      );

      ctx.save();
      ctx.strokeStyle = active ? 'rgba(125, 211, 252, 0.7)' : 'rgba(186, 230, 253, 0.42)';
      ctx.lineWidth = active ? 3.5 : 2.2;
      ctx.lineCap = 'round';
      const speed = active ? 320 : 120;
      const count = active ? 7 : 4;
      for (let i = 0; i < count; i++) {
        const yPos = this.cssHeight * (0.24 + (i / count) * 0.56);
        const shift = ((this.time * speed + i * 190) % (this.cssWidth + 160)) - 80;
        const xPos = dx >= 0 ? shift : this.cssWidth - shift;
        ctx.save();
        ctx.translate(xPos, yPos);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(-36, 0);
        ctx.lineTo(24, 0);
        ctx.lineTo(12, -9);
        ctx.moveTo(24, 0);
        ctx.lineTo(12, 9);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. Incoming Electrical Spark Surge Reticle (Level 7)
    if (state.spark && state.spark.active) {
      const p = this._project(state.spark.x + 0.5, state.spark.y + 0.5, 1.05);
      if (p.visible) {
        const pulse = 1 + Math.sin(this.time * 20) * 0.16;
        const r = 24 * pulse;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-r - 6, 0); ctx.lineTo(-r + 5, 0);
        ctx.moveTo(r - 5, 0); ctx.lineTo(r + 6, 0);
        ctx.moveTo(0, -r - 6); ctx.lineTo(0, -r + 5);
        ctx.moveTo(0, r - 5); ctx.lineTo(0, r + 6);
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.font = '900 13px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡', 0, 0);
        ctx.restore();
      }
    }
  }

  // --------------------------------------------------------------------------
  // Floating Score & Event Popups
  // --------------------------------------------------------------------------

  _drawPopups(ctx, dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.z += dt * 1.15;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      const p = this._project(pop.x, pop.y, pop.z);
      if (!p.visible) continue;

      const alpha = Math.min(1, pop.life / (pop.maxLife * 0.35));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(18 * pop.scale)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
      ctx.strokeText(pop.text, p.x, p.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, p.x, p.y);
      ctx.restore();
    }
  }

  // --------------------------------------------------------------------------
  // Crisp Vector Drawing Helpers
  // --------------------------------------------------------------------------

  _drawStripBadge(ctx, x, y, itemKind, scale = 1) {
    const info = ITEM_BADGES[itemKind];
    if (!info) return;
    ctx.save();
    ctx.translate(x, y);
    const pulseScale = info.pulse ? 1 + Math.sin(this.time * 14) * 0.08 : 1;
    ctx.scale(scale * pulseScale, scale * pulseScale);

    ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
    const textW = ctx.measureText(info.code).width;
    const w = Math.max(30, textW + 12);
    const h = 18;

    this._roundRect(ctx, -w / 2, -h / 2, w, h, 5);
    ctx.fillStyle = info.bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = info.border;
    ctx.stroke();

    ctx.fillStyle = info.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.code, 0, 0.5);
    ctx.restore();
  }

  _drawConsoleMicroLabel(ctx, x, y, text, bg, fg, border) {
    ctx.save();
    ctx.font = '900 9px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 10;
    const h = 15;
    this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 4);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawMiniTag(ctx, x, y, text, bg, fg, border) {
    ctx.save();
    ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 12;
    const h = 18;
    this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 5);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawProgressBar(ctx, x, y, progress, color, w = 48) {
    const h = 9;
    const pct = Math.max(0, Math.min(1, progress));
    ctx.save();
    this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 4);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke();

    if (pct > 0.01) {
      this._roundRect(ctx, x - w / 2 + 1.5, y - h / 2 + 1.5, (w - 3) * pct, h - 3, 2.5);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }

  _drawCheckBadge(ctx, x, y) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#16a34a';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ecfdf5';
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 5.5, y + 0.5);
    ctx.lineTo(x - 1.2, y + 4.8);
    ctx.lineTo(x + 6.2, y - 4.5);
    ctx.stroke();
    ctx.restore();
  }

  _drawWarnBadge(ctx, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(14, 11);
    ctx.lineTo(-14, 11);
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 2);
    ctx.restore();
  }

  _drawFireBadge(ctx, x, y, intensity) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fde047';
    ctx.stroke();
    ctx.font = '15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔥', x, y + 1);
    ctx.restore();

    if (intensity < 0.99) {
      this._drawProgressBar(ctx, x, y + 20, intensity, '#ef4444');
    }
  }

  _drawPlayerTag(ctx, x, y, label, bg, fg, isActiveSolo) {
    const w = 32;
    const h = 18;
    ctx.save();
    this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 9);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = isActiveSolo ? 2.8 : 1.8;
    ctx.strokeStyle = isActiveSolo ? '#fde047' : '#ffffff';
    ctx.stroke();

    ctx.fillStyle = fg;
    ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }

  _drawEmoteBubble(ctx, x, y, text) {
    ctx.save();
    ctx.font = '900 11px "Segoe UI", system-ui, sans-serif';
    const w = Math.max(50, ctx.measureText(text).width + 16);
    const h = 22;
    this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x - 5, y + h / 2);
    ctx.lineTo(x + 5, y + h / 2);
    ctx.lineTo(x, y + h / 2 + 6);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawRespawnRing(ctx, x, y, rem, maxT, color, label) {
    const frac = Math.max(0, Math.min(1, rem / Math.max(0.1, maxT)));
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - frac));
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${rem.toFixed(1)}s`, x, y + 1);
    ctx.font = '800 9px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(label, x, y - 28);
    ctx.restore();
  }

  _drawPill(ctx, x, y, text, bg, fg, border) {
    ctx.save();
    ctx.font = '900 11px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 18;
    const h = 22;
    this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 999);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = border;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  _drawTopBanner(ctx, text, bg, fg, y = 56) {
    ctx.save();
    ctx.font = '900 13px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 28;
    const h = 28;
    const x = this.cssWidth / 2;
    this._roundRect(ctx, x - w / 2, y, w, h, 999);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + h / 2 + 0.5);
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
}
