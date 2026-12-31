// ============================================================================
// RUNWAY RUSH — 2D World-Space Diegetic Overlay (WorldOverlay2D)
// Projects crisp Overcooked-style icons, progress bars, burn alarms,
// emotes, respawn rings, hazard telegraphs & floating popups over WebGL2.
// ============================================================================

const PLAYER_COLORS = ['#3b82f6', '#ef4444', '#22c55e', '#eab308', '#a855f7'];
const PLAYER_TEXT   = ['#ffffff', '#ffffff', '#052e16', '#422006', '#ffffff'];

const EMOTE_LABELS = {
  1: 'MOVE!',
  2: 'FUEL!',
  3: 'TRAYS!',
  4: 'FIRE!',
};

// ComponentMask bits
const COMP_DEFS = [
  { bit: 1,  code: 'P', label: 'PLAN',  bg: '#2563eb' },
  { bit: 2,  code: 'F', label: 'FUEL',  bg: '#d97706' },
  { bit: 4,  code: 'C', label: 'CARGO', bg: '#7c3aed' },
  { bit: 8,  code: 'D', label: 'DEICE', bg: '#0891b2' },
  { bit: 16, code: 'V', label: 'VIP',   bg: '#db2777' },
];

// Single item icon metadata (ItemKind 1..14)
const ITEM_BADGES = {
  1:  { code: 'P',  bg: '#60a5fa', raw: true },  // RawPlan
  2:  { code: 'F',  bg: '#fbbf24', raw: true },  // RawFuel
  3:  { code: 'C',  bg: '#a78bfa', raw: true },  // RawCargo
  4:  { code: 'D',  bg: '#67e8f9', raw: true },  // RawDeIce
  5:  { code: '★',  bg: '#db2777', raw: false }, // VipPass
  6:  { code: 'P✓', bg: '#2563eb', raw: false }, // ClearedPlan
  7:  { code: 'F✓', bg: '#d97706', raw: false }, // PressurizedFuel
  8:  { code: 'C✓', bg: '#7c3aed', raw: false }, // InspectedCargo
  9:  { code: 'D~', bg: '#22d3ee', raw: true },  // MixedDeIce
  10: { code: 'D✓', bg: '#0891b2', raw: false }, // HotDeIce
  12: { code: '✕',  bg: '#78716c', raw: false }, // DirtyTray
  13: { code: '🧯', bg: '#dc2626', raw: false }, // FireExtinguisher
  14: { code: '☠',  bg: '#1c1917', raw: false }, // BurntWaste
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

  _project(simX, simY, simZ) {
    if (!this.renderer || typeof this.renderer.project !== 'function') {
      return { x: 0, y: 0, visible: false };
    }
    return this.renderer.project(simX, simY, simZ);
  }

  pushEvents(state) {
    if (!state || !state.events || !state.events.length) return;
    const comboMult = state.combo_mult || 1;

    for (const ev of state.events) {
      const ex = typeof ev.x === 'number' ? ev.x : (this.levelStatic ? this.levelStatic.width * 0.5 : 7);
      const ey = typeof ev.y === 'number' ? ev.y : (this.levelStatic ? this.levelStatic.height * 0.5 : 4.5);

      if (ev.k === 11) {
        // DispatchOk: ev.v is total points earned
        const pts = ev.v || 60;
        this.popups.push({
          x: ex, y: ey, z: 1.6,
          text: `+${pts}`,
          color: '#4ade80',
          scale: 1.25,
          life: 1.35,
          maxLife: 1.35,
        });
        if (comboMult >= 2) {
          this.popups.push({
            x: ex, y: ey - 0.35, z: 2.1,
            text: `${comboMult}x COMBO!`,
            color: comboMult >= 4 ? '#fde047' : '#fb923c',
            scale: 1.05,
            life: 1.25,
            maxLife: 1.25,
          });
        }
      } else if (ev.k === 12) {
        // DispatchBad
        this.popups.push({
          x: ex, y: ey, z: 1.6,
          text: 'WRONG FLIGHT!',
          color: '#f87171',
          scale: 1.0,
          life: 1.1,
          maxLife: 1.1,
        });
      } else if (ev.k === 13) {
        // TicketExpire
        this.popups.push({
          x: ex, y: ey, z: 1.8,
          text: '-10 EXPIRED!',
          color: '#ef4444',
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
          text: 'FIRE!',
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

    this._drawEnvironmentalTelegraphs(ctx, state);
    this._drawStations(ctx, state);
    this._drawLooseItems(ctx, state);
    this._drawPlayers(ctx, state);
    this._drawPopups(ctx, dt);
  }

  // --------------------------------------------------------------------------
  // Stations: Icon Bubbles, Progress Bars, Checkmarks, Burn Warnings & Fire
  // --------------------------------------------------------------------------

  _drawStations(ctx, state) {
    if (!state.stations) return;
    const width = this.levelStatic ? this.levelStatic.width : 16;
    const tiles = this.levelStatic ? this.levelStatic.tiles : null;

    for (const st of state.stations) {
      const cx = st.x + 0.5;
      const cy = st.y + 0.5;
      const tileKind = tiles ? tiles[st.y * width + st.x] : 0;

      // 1. Dirty tray stack badge on TrayReturn (tileKind 15)
      if (tileKind === 15 && st.stack > 0) {
        const p = this._project(cx, cy, 1.35);
        if (p.visible) {
          this._drawPill(ctx, p.x, p.y, `DIRTY ×${st.stack}`, '#475569', '#f8fafc', '#f59e0b');
        }
      }

      // 2. Item / Tray floating icon bubble above station
      if (st.item) {
        const p = this._project(cx, cy, 1.45);
        if (p.visible) {
          if (st.item.k === 11) {
            this._drawTrayBubble(ctx, p.x, p.y, st.item.m || 0);
          } else if (st.state === 0 || st.state === 1) {
            this._drawItemBubble(ctx, p.x, p.y - (st.state === 1 ? 16 : 0), st.item.k);
          }
        }
      }

      // 3. Active progress bar (state === 1: Working / Cooking)
      if (st.state === 1) {
        const p = this._project(cx, cy, 1.25);
        if (p.visible) {
          this._drawProgressBar(ctx, p.x, p.y, st.progress || 0, '#22c55e');
        }
      }

      // 4. Ready green checkmark (state === 2)
      if (st.state === 2) {
        const bob = Math.sin(this.time * 6) * 3;
        const p = this._project(cx, cy, 1.65);
        if (p.visible) {
          this._drawCheckBadge(ctx, p.x, p.y + bob);
        }
      }

      // 5. Escalating blinking red '!' burn warning (state 3 = slow, 4 = fast, 5 = frantic)
      if (st.state === 3 || st.state === 4 || st.state === 5) {
        const freq = st.state === 5 ? 5.0 : st.state === 4 ? 2.5 : 1.0;
        const blink = Math.sin(this.time * Math.PI * 2 * freq) >= -0.15;
        const p = this._project(cx, cy, 1.75);
        if (p.visible && blink) {
          const scale = st.state === 5 ? 1.28 : st.state === 4 ? 1.12 : 1.0;
          this._drawWarnBadge(ctx, p.x, p.y, scale);
        }
      }

      // 6. Active Fire (state === 6 or fire > 0)
      if (st.state === 6 || (st.fire && st.fire > 0)) {
        const p = this._project(cx, cy, 1.65);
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
      const p = this._project(lo.x, lo.y, (lo.z || 0) + 0.75);
      if (!p.visible) continue;
      if (lo.item.k === 11) {
        this._drawTrayBubble(ctx, p.x, p.y, lo.item.m || 0);
      } else if (!lo.thrown) {
        this._drawItemBubble(ctx, p.x, p.y, lo.item.k, 0.86);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Players: Colorblind Badges, Held Tray Bubble, Emotes & Respawn Rings
  // --------------------------------------------------------------------------

  _drawPlayers(ctx, state) {
    if (!state.players) return;
    const isSolo = state.players.length === 2 && typeof state.active_solo_idx === 'number';

    for (let i = 0; i < state.players.length; i++) {
      const pl = state.players[i];
      const colorIdx = (typeof pl.color === 'number' ? pl.color : i) % 5;
      const bg = PLAYER_COLORS[colorIdx];
      const fg = PLAYER_TEXT[colorIdx];

      // Respawn countdown ring when fallen into void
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
        this._drawPlayerTag(ctx, head.x, head.y, `P${i + 1}`, colorIdx, bg, fg, isActiveSolo);

        // Held ClearanceTray bubble above badge so teammates see what's assembled
        if (pl.held && pl.held.k === 11 && pl.held.m > 0) {
          this._drawTrayBubble(ctx, head.x, head.y - 26, pl.held.m);
        }

        // Emote speech bubble
        if (pl.emote && pl.emote > 0 && pl.emote_t > 0) {
          const label = EMOTE_LABELS[pl.emote] || '!';
          const offsetY = (pl.held && pl.held.k === 11 && pl.held.m > 0) ? -54 : -30;
          this._drawEmoteBubble(ctx, head.x, head.y + offsetY, label);
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Environmental Telegraphs: Airbridges, Crosswind, Electrical Sparks
  // --------------------------------------------------------------------------

  _drawEnvironmentalTelegraphs(ctx, state) {
    // 1. Shifting Airbridges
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
        this._drawTopBanner(ctx, '⚠ AIRBRIDGE SHIFTING SOON — CLEAR THE BRIDGE!', '#f59e0b', '#0f172a');
      }
    }

    // 2. Jet-Blast Crosswind
    if (state.wind && (state.wind.state === 1 || state.wind.state === 2)) {
      const active = state.wind.state === 2;
      const dx = state.wind.dx || 1;
      const dy = state.wind.dy || 0;
      const angle = Math.atan2(dy, dx);

      this._drawTopBanner(
        ctx,
        active ? '💨 JET-BLAST CROSSWIND ACTIVE!' : '⚠ CROSSWIND INCOMING — BRACE!',
        active ? '#0284c7' : '#0369a1',
        '#f8fafc',
        active ? 54 : 54
      );

      // Animated directional wind arrows across screen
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

    // 3. Incoming Electrical Spark Reticle (Level 7)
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

        // Crosshair ticks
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
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.strokeText(pop.text, p.x, p.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, p.x, p.y);
      ctx.restore();
    }
  }

  // --------------------------------------------------------------------------
  // Crisp Vector Drawing Helpers
  // --------------------------------------------------------------------------

  _drawTrayBubble(ctx, x, y, mask) {
    const active = COMP_DEFS.filter((c) => (mask & c.bit) !== 0);
    const chipSize = 18;
    const gap = 3;
    const count = Math.max(1, active.length);
    const totalW = count * chipSize + (count - 1) * gap + 10;
    const totalH = 24;

    ctx.save();
    this._roundRect(ctx, x - totalW / 2, y - totalH / 2, totalW, totalH, 8);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = active.length > 0 ? '#fbbf24' : '#94a3b8';
    ctx.stroke();

    if (active.length === 0) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', x, y + 0.5);
    } else {
      let cx = x - totalW / 2 + 5 + chipSize / 2;
      for (const comp of active) {
        ctx.beginPath();
        ctx.arc(cx, y, chipSize / 2 - 1, 0, Math.PI * 2);
        ctx.fillStyle = comp.bg;
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 10px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(comp.code, cx, y + 0.5);
        cx += chipSize + gap;
      }
    }
    ctx.restore();
  }

  _drawItemBubble(ctx, x, y, itemKind, scale = 1) {
    const info = ITEM_BADGES[itemKind];
    if (!info) return;
    const r = 12 * scale;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = info.bg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = info.raw ? '#0f172a' : '#f8fafc';
    ctx.stroke();

    ctx.fillStyle = info.raw ? '#0f172a' : '#ffffff';
    ctx.font = `900 ${Math.round(10 * scale)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.code, x, y + 0.5);
    ctx.restore();
  }

  _drawProgressBar(ctx, x, y, progress, color) {
    const w = 46;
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

  _drawPlayerTag(ctx, x, y, label, colorIdx, bg, fg, isActiveSolo) {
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
    const w = Math.max(48, ctx.measureText(text).width + 16);
    const h = 22;
    this._roundRect(ctx, x - w / 2, y - h / 2, w, h, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Pointer triangle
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
    const w = ctx.measureText(text).width + 16;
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

  _drawTopBanner(ctx, text, bg, fg, y = 18) {
    ctx.save();
    ctx.font = '900 13px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 28;
    const h = 30;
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
