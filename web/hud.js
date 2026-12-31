// ============================================================================
// RUNWAY RUSH — HTML HUD Manager, Ticket Rail, Combo Flame & Results Confetti
// ============================================================================

const STORAGE_STARS_KEY = 'runway_rush_stars_v1';

export const RECIPE_DEFS = [
  { id: 0, name: 'Commuter',      comps: ['plan'] },
  { id: 1, name: 'Hopper',        comps: ['plan', 'fuel'] },
  { id: 2, name: 'Cargo',         comps: ['plan', 'fuel', 'cargo'] },
  { id: 3, name: 'VIP Jet',       comps: ['plan', 'cargo', 'vip'] },
  { id: 4, name: 'De-Ice',        comps: ['plan', 'fuel', 'deice'] },
  { id: 5, name: 'Transatlantic', comps: ['plan', 'fuel', 'cargo', 'deice'] },
];

const COMP_CHIP_INFO = {
  plan:  { icon: '📋', label: 'PLAN',  cls: 'plan' },
  fuel:  { icon: '⛽', label: 'FUEL',  cls: 'fuel' },
  cargo: { icon: '📦', label: 'CARGO', cls: 'cargo' },
  deice: { icon: '❄️', label: 'DEICE', cls: 'deice' },
  vip:   { icon: '👑', label: 'VIP',   cls: 'vip' },
};

const PLAYER_SHAPES = ['shape-circle', 'shape-triangle', 'shape-square', 'shape-hex', 'shape-star'];
const PLAYER_BADGE_CLASSES = ['p1-badge', 'p2-badge', 'p3-badge', 'p4-badge', 'p5-badge'];

export function loadSavedStars() {
  try {
    const raw = localStorage.getItem(STORAGE_STARS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveEarnedStars(levelIdx, stars) {
  const map = loadSavedStars();
  const prev = map[levelIdx] || 0;
  if (stars > prev) {
    map[levelIdx] = stars;
    try {
      localStorage.setItem(STORAGE_STARS_KEY, JSON.stringify(map));
    } catch {}
    return true;
  }
  return false;
}

export class GameHUD {
  constructor() {
    this.hudLayer = document.getElementById('hud-layer');
    this.ticketRail = document.getElementById('ticket-rail');
    this.scoreEl = document.getElementById('hud-score');
    this.comboBadge = document.getElementById('combo-badge');
    this.comboMultEl = document.getElementById('hud-combo-mult');
    this.starFillEl = document.getElementById('hud-star-fill');
    this.starNextEl = document.getElementById('hud-star-next');
    this.timerPanel = document.getElementById('timer-panel');
    this.timerEl = document.getElementById('hud-timer');
    this.prepBadge = document.getElementById('prep-badge');
    this.assistBadge = document.getElementById('assist-badge');
    this.roomBadge = document.getElementById('hud-room-badge');
    this.roomCodeEl = document.getElementById('hud-room-code');
    this.playersEl = document.getElementById('hud-players');
    this.soloHintEl = document.getElementById('hud-solo-hint');

    // Results modal elements
    this.resultsOverlay = document.getElementById('results-overlay');
    this.resultsTitle = document.getElementById('results-level-title');
    this.resultsStars = Array.from(document.querySelectorAll('#results-stars .result-star'));
    this.resultsCaption = document.getElementById('results-star-caption');
    this.resDispatched = document.getElementById('res-dispatched');
    this.resTips = document.getElementById('res-tips');
    this.resFailed = document.getElementById('res-failed');
    this.resMaxCombo = document.getElementById('res-max-combo');
    this.resTotalScore = document.getElementById('res-total-score');
    this.resThresholds = document.getElementById('results-thresholds');
    this.btnNextLevel = document.getElementById('btn-results-next');
    this.confettiCanvas = document.getElementById('confetti-canvas');

    this._ticketNodes = new Map();
    this._displayScore = 0;
    this._lastPlayerSignature = '';
    this._confettiRaf = null;
    this._confettiParticles = [];
    this._starTimers = [];
  }

  show() {
    this.hudLayer.classList.remove('hidden');
  }

  hide() {
    this.hudLayer.classList.add('hidden');
  }

  reset() {
    this._displayScore = 0;
    this.scoreEl.textContent = '0';
    this.ticketRail.innerHTML = '';
    this._ticketNodes.clear();
    this._lastPlayerSignature = '';
    this.hideResults();
  }

  setRoomCode(code) {
    if (code) {
      this.roomCodeEl.textContent = code;
      this.roomBadge.classList.remove('hidden');
    } else {
      this.roomBadge.classList.add('hidden');
    }
  }

  update(state, levelMeta, playerCount) {
    if (!state) return;

    // 1. Assist badge
    this.assistBadge.classList.toggle('hidden', !state.assist_mode);

    // 2. Smooth Score roll-up
    const targetScore = state.score || 0;
    if (this._displayScore !== targetScore) {
      const diff = targetScore - this._displayScore;
      const step = Math.abs(diff) < 3 ? diff : Math.round(diff * 0.28);
      this._displayScore += step;
      this.scoreEl.textContent = String(this._displayScore);
    }

    // 3. Combo Multiplier + Flame intensity (1x..4x)
    const mult = Math.max(1, Math.min(4, state.combo_mult || 1));
    this.comboMultEl.textContent = `${mult}x`;
    this.comboBadge.classList.remove('level-1', 'level-2', 'level-3', 'level-4');
    this.comboBadge.classList.add(`level-${mult}`);

    // 4. Star Progress Bar
    const thresholds = this._getThresholds(levelMeta, playerCount);
    this._updateStarProgress(targetScore, thresholds);

    // 5. Countdown Clock + PREP Grace + Final 30s Urgent Flash
    const secs = Math.max(0, Math.ceil(state.time_left || 0));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    this.timerEl.textContent = `${mm}:${ss}`;

    const isPrep = state.phase === 0;
    const isUrgent = state.phase === 1 && (state.time_left || 0) <= 30.0;
    this.prepBadge.classList.toggle('hidden', !isPrep);
    this.timerPanel.classList.toggle('prep-mode', isPrep);
    this.timerPanel.classList.toggle('urgent', isUrgent);

    // 6. Departure Ticket Rail (up to 5 FIFO tickets)
    this._updateTickets(state.tickets || []);

    // 7. Player Pills Strip
    this._updatePlayersStrip(state, playerCount);
  }

  _getThresholds(levelMeta, playerCount) {
    const idx = Math.max(0, Math.min(4, (playerCount || 1) - 1));
    if (levelMeta && levelMeta.stars && levelMeta.stars[idx]) {
      return levelMeta.stars[idx];
    }
    return [160, 280, 420, 560];
  }

  _updateStarProgress(score, thresholds) {
    let nextIdx = 0;
    while (nextIdx < thresholds.length && score >= thresholds[nextIdx]) {
      nextIdx++;
    }
    if (nextIdx >= thresholds.length) {
      this.starFillEl.style.width = '100%';
      this.starNextEl.textContent = '✦ MAX';
      return;
    }
    const prev = nextIdx === 0 ? 0 : thresholds[nextIdx - 1];
    const target = thresholds[nextIdx];
    const pct = Math.max(0, Math.min(100, ((score - prev) / Math.max(1, target - prev)) * 100));
    this.starFillEl.style.width = `${pct.toFixed(1)}%`;
    const starGlyph = nextIdx === 3 ? '✦' : '★'.repeat(nextIdx + 1);
    this.starNextEl.textContent = `${starGlyph} ${target}`;
  }

  _updateTickets(tickets) {
    const visible = tickets.slice(0, 5);
    const activeIds = new Set(visible.map((t) => t.id));

    // Remove resolved tickets
    for (const [id, node] of this._ticketNodes.entries()) {
      if (!activeIds.has(id)) {
        node.remove();
        this._ticketNodes.delete(id);
      }
    }

    // Create or update in FIFO order
    visible.forEach((tk, idx) => {
      let card = this._ticketNodes.get(tk.id);
      if (!card) {
        card = this._createTicketCard(tk);
        this._ticketNodes.set(tk.id, card);
        this.ticketRail.appendChild(card);
      }
      // Ensure DOM order matches FIFO array
      if (this.ticketRail.children[idx] !== card) {
        this.ticketRail.insertBefore(card, this.ticketRail.children[idx] || null);
      }

      const frac = Math.max(0, Math.min(1, (tk.time_left || 0) / Math.max(1, tk.max_time || 60)));
      const fill = card._fillEl;
      fill.style.width = `${(frac * 100).toFixed(1)}%`;
      fill.classList.remove('green', 'yellow', 'red');
      if (frac > 0.6) fill.classList.add('green');
      else if (frac >= 0.25) fill.classList.add('yellow');
      else fill.classList.add('red');

      card.classList.toggle('fifo-head', idx === 0);
      card.classList.toggle('expired-once', !!tk.expired_once);
      card.classList.toggle('critical', frac < 0.25);
    });
  }

  _createTicketCard(tk) {
    const recipe = RECIPE_DEFS[tk.recipe] || RECIPE_DEFS[0];
    const card = document.createElement('div');
    card.className = 'ticket-card';

    const track = document.createElement('div');
    track.className = 'ticket-patience-track';
    const fill = document.createElement('div');
    fill.className = 'ticket-patience-fill green';
    track.appendChild(fill);
    card.appendChild(track);
    card._fillEl = fill;

    const header = document.createElement('div');
    header.className = 'ticket-header';
    const nameEl = document.createElement('div');
    nameEl.className = 'ticket-name';
    nameEl.textContent = recipe.name;
    header.appendChild(nameEl);
    card.appendChild(header);

    const compsEl = document.createElement('div');
    compsEl.className = 'ticket-components';
    for (const cKey of recipe.comps) {
      const info = COMP_CHIP_INFO[cKey];
      const chip = document.createElement('span');
      chip.className = `comp-chip ${info.cls}`;
      chip.textContent = `${info.icon} ${info.label}`;
      compsEl.appendChild(chip);
    }
    card.appendChild(compsEl);

    return card;
  }

  _updatePlayersStrip(state, playerCount) {
    const isSolo = playerCount === 1;
    this.soloHintEl.classList.toggle('hidden', !isSolo);

    const players = state.players || [];
    const activeSolo = isSolo ? (state.active_solo_idx || 0) : -1;
    const sig = `${players.length}:${activeSolo}`;
    if (sig === this._lastPlayerSignature) return;
    this._lastPlayerSignature = sig;

    this.playersEl.innerHTML = '';
    for (let i = 0; i < players.length; i++) {
      const pl = players[i];
      const cIdx = (typeof pl.color === 'number' ? pl.color : i) % 5;
      const pill = document.createElement('div');
      pill.className = 'hud-player-pill' + (activeSolo === i ? ' active-solo' : '');
      const label = isSolo ? (i === 0 ? '1P-A' : '1P-B') : `P${i + 1}`;
      pill.innerHTML = `<span class="p-badge ${PLAYER_BADGE_CLASSES[cIdx]}"><span class="${PLAYER_SHAPES[cIdx]}"></span>${label}</span>`;
      this.playersEl.appendChild(pill);
    }
  }

  // --------------------------------------------------------------------------
  // End-of-Round Results Modal + Animated 1-4 Stars + Confetti Canvas
  // --------------------------------------------------------------------------

  showResults(state, levelMeta, playerCount, totalLevels, soundEngine) {
    this._clearStarTimers();
    const stats = state.stats || {};
    const earned = Math.max(0, Math.min(4, stats.stars || 0));
    const levelIdx = levelMeta ? levelMeta.idx : 0;
    const isNewBest = saveEarnedStars(levelIdx, earned);

    this.resultsTitle.textContent = levelMeta
      ? `Level ${levelIdx + 1}: ${levelMeta.name} — ${levelMeta.subtitle}`
      : 'Shift Complete';

    this.resDispatched.textContent = String(stats.dispatched || 0);
    this.resTips.textContent = `+${stats.tips || 0}`;
    this.resFailed.textContent = String(stats.failed || 0);
    this.resMaxCombo.textContent = `${Math.max(1, stats.max_combo || 1)}x`;
    this.resTotalScore.textContent = String(state.score || 0);

    const thresholds = this._getThresholds(levelMeta, playerCount);
    this.resThresholds.textContent = `Star Targets (${playerCount}P): ★ ${thresholds[0]}  ·  ★★ ${thresholds[1]}  ·  ★★★ ${thresholds[2]}  ·  ✦ ${thresholds[3]}`;

    this.btnNextLevel.classList.toggle('hidden', levelIdx >= totalLevels - 1);

    // Reset star visual states before staggered pop-in
    this.resultsStars.forEach((el) => el.classList.remove('earned'));
    const bestSuffix = isNewBest && earned > 0 ? ' • NEW BEST!' : '';
    this.resultsCaption.textContent = earned === 4
      ? `4★ MASTERY ACHIEVED!${bestSuffix}`
      : earned > 0
        ? `${earned} / 3 Stars Earned${bestSuffix}`
        : 'Keep practicing — hit ★1 to clear!';

    this.resultsOverlay.classList.remove('hidden');

    // Staggered star animations + audio chimes
    for (let s = 1; s <= earned; s++) {
      const tId = window.setTimeout(() => {
        const el = this.resultsStars[s - 1];
        if (el) el.classList.add('earned');
        if (soundEngine) soundEngine.playStarChime(s);
      }, 280 * s);
      this._starTimers.push(tId);
    }

    if (earned >= 1) {
      this._startConfetti(earned >= 3 ? 130 : 75);
    }
  }

  hideResults() {
    this._clearStarTimers();
    this._stopConfetti();
    this.resultsOverlay.classList.add('hidden');
  }

  _clearStarTimers() {
    for (const id of this._starTimers) clearTimeout(id);
    this._starTimers = [];
  }

  _startConfetti(count) {
    this._stopConfetti();
    const canvas = this.confettiCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);

    const colors = ['#fbbf24', '#38bdf8', '#22c55e', '#f43f5e', '#a855f7', '#ffffff'];
    this._confettiParticles = [];
    for (let i = 0; i < count; i++) {
      this._confettiParticles.push({
        x: Math.random() * w,
        y: -20 - Math.random() * h * 0.5,
        vx: (Math.random() - 0.5) * 180,
        vy: 140 + Math.random() * 240,
        size: 6 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        color: colors[i % colors.length],
      });
    }

    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);

      let alive = 0;
      for (const p of this._confettiParticles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.rot += p.vrot * dt;
        if (p.y < h + 30) alive++;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      }

      if (alive > 0) {
        this._confettiRaf = requestAnimationFrame(tick);
      } else {
        this._confettiRaf = null;
      }
    };
    this._confettiRaf = requestAnimationFrame(tick);
  }

  _stopConfetti() {
    if (this._confettiRaf !== null) {
      cancelAnimationFrame(this._confettiRaf);
      this._confettiRaf = null;
    }
    if (this.confettiCanvas) {
      const ctx = this.confettiCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, this.confettiCanvas.width, this.confettiCanvas.height);
    }
  }
}
