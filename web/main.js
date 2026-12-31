// ============================================================================
// RUNWAY RUSH — Main Application Shell, WASM Bootstrap & 60Hz Game Loop
// ============================================================================

import { RunwayRenderer3D } from './renderer3d.js';
import { WorldOverlay2D } from './overlay2d.js';
import { GameHUD, loadSavedStars } from './hud.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { NetClient } from './net.js';

const FIXED_DT = 1 / 60;
const HOST_BROADCAST_INTERVAL = 1 / 30; // 30 Hz state_snapshot broadcast
const CLIENT_INPUT_INTERVAL = 1 / 60;

const LEVEL_MECHANIC_TAGS = [
  ['Open Cab', 'Takeoff & Landing', 'Ground Clear'],
  ['1-Tile Aisles', 'Live TCAS Alert'],
  ['Split Tower', 'Throw Strips', 'Storms & Divert'],
  ['Twin Runways', 'MAYDAY Strips', 'Conveyor'],
  ['Sliding Catwalks', 'Twin Runways'],
  ['Slick Floor', 'Crosswind', 'Pneumatic Lifts'],
  ['Occupied Start', 'Console Surges', 'All Hazards'],
];

const PLAYER_BADGE_CLASSES = ['p1-badge', 'p2-badge', 'p3-badge', 'p4-badge', 'p5-badge'];
const PLAYER_SHAPES = ['shape-circle', 'shape-triangle', 'shape-square', 'shape-hex', 'shape-star'];

const decoder = new TextDecoder();

function readWasmJson(wasm, ptrFn, lenFn) {
  const ptr = ptrFn();
  const len = lenFn();
  if (!len) return null;
  const bytes = new Uint8Array(wasm.memory.buffer, ptr, len);
  return JSON.parse(decoder.decode(bytes));
}

async function loadWasmModule() {
  const candidates = [
    './runway_rush.wasm',
    '../wasm/target/wasm32-unknown-unknown/release/runway_rush.wasm',
  ];
  let lastErr = null;
  for (const url of candidates) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) {
        lastErr = new Error(`HTTP ${resp.status} for ${url}`);
        continue;
      }
      if (WebAssembly.instantiateStreaming) {
        try {
          const { instance } = await WebAssembly.instantiateStreaming(resp.clone(), {});
          return instance.exports;
        } catch {
          // Fallback to ArrayBuffer if server doesn't send application/wasm MIME type
        }
      }
      const bytes = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      return instance.exports;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Failed to load runway_rush.wasm');
}

class RunwayRushApp {
  constructor() {
    this.wasm = null;
    this.levelMetaList = [];

    this.glCanvas = document.getElementById('gl-canvas');
    this.overlayCanvas = document.getElementById('overlay-canvas');

    this.renderer = new RunwayRenderer3D(this.glCanvas);
    this.overlay = new WorldOverlay2D(this.overlayCanvas, this.renderer);
    this.hud = new GameHUD();
    this.audio = new SoundEngine();
    this.input = new InputManager();
    this.net = new NetClient();

    // App state
    this.screen = 'menu'; // 'menu' | 'playing' | 'paused' | 'results'
    this.mode = 'local';  // 'local' | 'online'
    this.selectedLevelIdx = 0;
    this.localPlayerCount = 1;
    this.assistMode = false;

    this.currentLevelStatic = null;
    this.latestState = null;
    this.resultsShown = false;

    // Remote inputs map (slot -> { mx, my, btn }) for Host
    this.remoteInputs = new Map();
    this._lastNetStateTick = -1;
    this._hostBroadcastAcc = 0;
    this._clientInputAcc = 0;
    this._lastSentInput = '';

    // 60Hz Fixed-Timestep Accumulator
    this._lastFrameTime = performance.now();
    this._accumulator = 0;

    this._cacheDom();
    this._bindUI();
    this._bindNetCallbacks();
    this._bindInputCallbacks();
    this._syncMuteButtons();
    this._updateCrewDimming();
    this._updateGamepadLabel(this.input.getConnectedGamepadCount());

    window.addEventListener('resize', () => {
      this.overlay.resize();
    });
  }

  _cacheDom() {
    this.menuOverlay = document.getElementById('menu-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.pauseLevelTitle = document.getElementById('pause-level-title');
    this.wasmStatus = document.getElementById('wasm-status');

    this.tabLocal = document.getElementById('tab-local');
    this.tabOnline = document.getElementById('tab-online');
    this.panelLocal = document.getElementById('panel-local');
    this.panelOnline = document.getElementById('panel-online');

    this.chkAssist = document.getElementById('chk-assist');
    this.chkSplitGamepad = document.getElementById('chk-split-gamepad');
    this.gamepadStatus = document.getElementById('gamepad-status');
    this.countBtns = Array.from(document.querySelectorAll('#player-count-group .count-btn'));
    this.crewRows = Array.from(document.querySelectorAll('#crew-bindings .binding-row'));

    this.levelGrid = document.getElementById('level-grid');
    this.campaignStarTotal = document.getElementById('campaign-star-total');
    this.btnLaunchGame = document.getElementById('btn-launch-game');

    // Online lobby DOM
    this.onlineConnectView = document.getElementById('online-connect-view');
    this.onlineLobbyView = document.getElementById('online-lobby-view');
    this.inputPlayerName = document.getElementById('input-player-name');
    this.inputRoomCode = document.getElementById('input-room-code');
    this.btnCreateRoom = document.getElementById('btn-create-room');
    this.btnJoinRoom = document.getElementById('btn-join-room');
    this.btnCopyCode = document.getElementById('btn-copy-code');
    this.btnLeaveRoom = document.getElementById('btn-leave-room');
    this.lobbyRoomCode = document.getElementById('lobby-room-code');
    this.lobbyPlayerCount = document.getElementById('lobby-player-count');
    this.lobbyPlayerList = document.getElementById('lobby-player-list');
    this.lobbyRoleHint = document.getElementById('lobby-role-hint');
    this.onlineError = document.getElementById('online-error');

    // Mute buttons
    this.muteBtns = [
      document.getElementById('btn-menu-mute'),
      document.getElementById('btn-hud-mute'),
      document.getElementById('btn-pause-mute'),
    ];
  }

  _bindUI() {
    // Mode Tabs
    this.tabLocal.addEventListener('click', () => this._setMode('local'));
    this.tabOnline.addEventListener('click', () => this._setMode('online'));

    // Player Count (1-5P)
    this.countBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.localPlayerCount = Number(btn.dataset.count) || 1;
        this.countBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this._updateCrewDimming();
      });
    });

    // Assist Mode & Split-Gamepad
    this.chkAssist.addEventListener('change', () => {
      this.assistMode = this.chkAssist.checked;
    });
    this.chkSplitGamepad.addEventListener('change', () => {
      this.input.setSplitGamepad(this.chkSplitGamepad.checked);
    });

    // Launch Shift
    this.btnLaunchGame.addEventListener('click', () => {
      this.audio.unlock();
      this.startShift(this.selectedLevelIdx);
    });

    // Mute Toggles
    this.muteBtns.forEach((btn) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        this.audio.toggleMute();
        this._syncMuteButtons();
      });
    });

    // HUD Buttons
    document.getElementById('btn-hud-retry').addEventListener('click', () => this.restartShift());
    document.getElementById('btn-hud-pause').addEventListener('click', () => this.togglePause());

    // Pause Modal Buttons
    document.getElementById('btn-resume').addEventListener('click', () => this.resumeShift());
    document.getElementById('btn-pause-retry').addEventListener('click', () => this.restartShift());
    document.getElementById('btn-pause-lobby').addEventListener('click', () => this.returnToMenu());

    // Results Modal Buttons
    document.getElementById('btn-results-retry').addEventListener('click', () => this.restartShift());
    document.getElementById('btn-results-next').addEventListener('click', () => {
      const next = Math.min(this.levelMetaList.length - 1, this.selectedLevelIdx + 1);
      this.selectedLevelIdx = next;
      this.startShift(next);
    });
    document.getElementById('btn-results-lobby').addEventListener('click', () => this.returnToMenu());

    // Online Room Buttons
    this.btnCreateRoom.addEventListener('click', async () => {
      this._showOnlineError('');
      try {
        await this.net.createRoom(this.inputPlayerName.value);
      } catch (err) {
        this._showOnlineError(err.message);
      }
    });

    this.btnJoinRoom.addEventListener('click', async () => {
      this._showOnlineError('');
      try {
        await this.net.joinRoom(this.inputRoomCode.value, this.inputPlayerName.value);
      } catch (err) {
        this._showOnlineError(err.message);
      }
    });

    this.btnCopyCode.addEventListener('click', () => {
      if (this.net.roomCode && navigator.clipboard) {
        navigator.clipboard.writeText(this.net.roomCode).catch(() => {});
        this.btnCopyCode.textContent = 'Copied!';
        setTimeout(() => { this.btnCopyCode.textContent = 'Copy'; }, 1200);
      }
    });

    this.btnLeaveRoom.addEventListener('click', () => {
      this.net.disconnect();
      this._renderOnlineLobby();
    });
  }

  _bindInputCallbacks() {
    this.input.onRetry = () => {
      if (this.screen === 'playing' || this.screen === 'paused' || this.screen === 'results') {
        this.restartShift();
      }
    };
    this.input.onPause = () => {
      if (this.screen === 'playing' || this.screen === 'paused') {
        this.togglePause();
      }
    };
    this.input.onGamepadCountChange = (count) => {
      this._updateGamepadLabel(count);
    };
  }

  _bindNetCallbacks() {
    this.net.onRoomState = () => {
      this._renderOnlineLobby();
    };
    this.net.onRemoteInput = (msg) => {
      this.remoteInputs.set(msg.slot, {
        mx: Number(msg.mx) || 0,
        my: Number(msg.my) || 0,
        btn: Number(msg.btn) || 0,
      });
    };
    this.net.onLevelStatic = (levelStatic) => {
      // Non-host client receives match start static data
      if (!levelStatic) return;
      this.selectedLevelIdx = levelStatic.level_idx || 0;
      this.currentLevelStatic = levelStatic;
      this.renderer.setLevelStatic(levelStatic);
      this.overlay.setLevelStatic(levelStatic);
      this._enterGameplayUI();
    };
    this.net.onStateSnapshot = (state) => {
      if (!state) return;
      this.latestState = state;
      if (state.tick !== this._lastNetStateTick) {
        this._lastNetStateTick = state.tick;
        this._onNewSimulationState(state);
      }
    };
    this.net.onError = (message) => {
      this._showOnlineError(message);
    };
    this.net.onConnectionChange = (connected) => {
      if (!connected) {
        this._renderOnlineLobby();
        this.hud.setRoomCode(null);
      }
    };
  }

  async init() {
    try {
      this.wasm = await loadWasmModule();
      this.levelMetaList = readWasmJson(
        this.wasm,
        this.wasm.get_level_meta_json_ptr,
        this.wasm.get_level_meta_json_len
      ) || [];

      this.wasmStatus.textContent = `WASM Ready · ${this.levelMetaList.length} Control Towers Loaded`;
      this.wasmStatus.classList.add('ready');
      this._renderLevelCards();

      // Load Level 0 preview in background behind menu
      this.wasm.game_init(1, 0, 0);
      this.currentLevelStatic = readWasmJson(
        this.wasm,
        this.wasm.get_level_static_json_ptr,
        this.wasm.get_level_static_json_len
      );
      this.wasm.game_tick(0.0);
      this.latestState = readWasmJson(
        this.wasm,
        this.wasm.get_state_json_ptr,
        this.wasm.get_state_json_len
      );
      if (this.currentLevelStatic) {
        this.renderer.setLevelStatic(this.currentLevelStatic);
        this.overlay.setLevelStatic(this.currentLevelStatic);
      }
    } catch (err) {
      console.error('WASM init failed:', err);
      this.wasmStatus.textContent = `WASM Error: ${err.message}`;
      this.wasmStatus.classList.add('error');
      this.btnLaunchGame.disabled = true;
    }

    this._lastFrameTime = performance.now();
    requestAnimationFrame((now) => this._loop(now));
  }

  // --------------------------------------------------------------------------
  // Menu, Lobby & Campaign Rendering
  // --------------------------------------------------------------------------

  _setMode(mode) {
    this.mode = mode;
    this.tabLocal.classList.toggle('active', mode === 'local');
    this.tabOnline.classList.toggle('active', mode === 'online');
    this.panelLocal.classList.toggle('hidden', mode !== 'local');
    this.panelOnline.classList.toggle('hidden', mode !== 'online');
    this._updateLaunchButtonState();
  }

  _updateCrewDimming() {
    this.crewRows.forEach((row, idx) => {
      row.classList.toggle('dimmed', idx >= this.localPlayerCount);
    });
  }

  _updateGamepadLabel(count) {
    this.gamepadStatus.textContent = `🎮 ${count} Gamepad${count === 1 ? '' : 's'}`;
  }

  _syncMuteButtons() {
    const muted = this.audio.isMuted();
    const icon = muted ? '🔇' : '🔊';
    if (this.muteBtns[0]) this.muteBtns[0].textContent = icon;
    if (this.muteBtns[1]) this.muteBtns[1].textContent = icon;
    if (this.muteBtns[2]) this.muteBtns[2].textContent = muted ? 'Unmute Audio 🔇' : 'Mute Audio 🔊';
  }

  _showOnlineError(msg) {
    if (!msg) {
      this.onlineError.classList.add('hidden');
      this.onlineError.textContent = '';
    } else {
      this.onlineError.textContent = msg;
      this.onlineError.classList.remove('hidden');
    }
  }

  _renderOnlineLobby() {
    const inRoom = this.net.isInRoom;
    this.onlineConnectView.classList.toggle('hidden', inRoom);
    this.onlineLobbyView.classList.toggle('hidden', !inRoom);

    if (inRoom) {
      this.lobbyRoomCode.textContent = this.net.roomCode;
      this.lobbyPlayerCount.textContent = String(this.net.players.length);
      this.lobbyPlayerList.innerHTML = '';
      for (const pl of this.net.players) {
        const cIdx = pl.slot % 5;
        const row = document.createElement('div');
        row.className = 'lobby-player-item';
        const hostTag = pl.slot === this.net.hostSlot ? ' · HOST' : '';
        const youTag = pl.slot === this.net.yourSlot ? ' (YOU)' : '';
        row.innerHTML = `
          <span class="p-badge ${PLAYER_BADGE_CLASSES[cIdx]}"><span class="${PLAYER_SHAPES[cIdx]}"></span>P${pl.slot + 1}</span>
          <span>${this._escapeHtml(pl.name || 'Crew')}${youTag}${hostTag}</span>
        `;
        this.lobbyPlayerList.appendChild(row);
      }
      this.lobbyRoleHint.textContent = this.net.isHost
        ? 'You are the Host. Pick any control tower on the right and click LAUNCH SHIFT!'
        : 'Waiting for the Host to launch the shift…';
    }

    this._updateLaunchButtonState();
  }

  _updateLaunchButtonState() {
    if (!this.wasm) {
      this.btnLaunchGame.disabled = true;
      return;
    }
    if (this.mode === 'online') {
      this.btnLaunchGame.disabled = !this.net.isHost;
    } else {
      this.btnLaunchGame.disabled = false;
    }
  }

  _renderLevelCards() {
    const saved = loadSavedStars();
    let totalStars = 0;
    this.levelGrid.innerHTML = '';

    this.levelMetaList.forEach((meta, idx) => {
      const earned = saved[idx] || 0;
      totalStars += earned;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card' + (idx === this.selectedLevelIdx ? ' selected' : '');
      card.addEventListener('click', () => {
        this.selectedLevelIdx = idx;
        this._renderLevelCards();
      });

      const starsHtml = [1, 2, 3, 4].map((s) => {
        const glyph = s === 4 ? '✦' : '★';
        const cls = s <= earned ? (s === 4 ? 'lit-mastery' : 'lit') : '';
        return `<span class="${cls}">${glyph}</span>`;
      }).join('');

      const tags = (LEVEL_MECHANIC_TAGS[idx] || []).map((t) => `<span class="level-tag">${t}</span>`).join('');
      const graceTag = meta.prep_grace ? '<span class="level-tag grace">PREP GRACE</span>' : '';

      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">Tower ${idx + 1}</span>
          <span class="level-stars">${starsHtml}</span>
        </div>
        <div class="level-name">${this._escapeHtml(meta.name)}</div>
        <div class="level-sub">${this._escapeHtml(meta.subtitle)} · ${Math.floor(meta.duration / 60)}:${String(meta.duration % 60).padStart(2, '0')}</div>
        <div class="level-tags">${graceTag}${tags}</div>
      `;
      this.levelGrid.appendChild(card);
    });

    this.campaignStarTotal.textContent = `★ ${totalStars} / ${this.levelMetaList.length * 4} Stars`;
  }

  // --------------------------------------------------------------------------
  // Shift Lifecycle: Start, Restart, Pause, Resume, Results, Menu
  // --------------------------------------------------------------------------

  _activePlayerCount() {
    if (this.net.isInRoom) {
      return Math.max(1, Math.min(5, this.net.players.length || 1));
    }
    return this.localPlayerCount;
  }

  _isAuthoritative() {
    return !this.net.isInRoom || this.net.isHost;
  }

  startShift(levelIdx) {
    if (!this.wasm) return;
    if (this.net.isInRoom && !this.net.isHost) return;

    this.selectedLevelIdx = levelIdx;
    const pCount = this._activePlayerCount();

    this.wasm.game_init(pCount, levelIdx, this.assistMode ? 1 : 0);
    this.currentLevelStatic = readWasmJson(
      this.wasm,
      this.wasm.get_level_static_json_ptr,
      this.wasm.get_level_static_json_len
    );
    this.wasm.game_tick(0.0);
    this.latestState = readWasmJson(
      this.wasm,
      this.wasm.get_state_json_ptr,
      this.wasm.get_state_json_len
    );

    if (this.currentLevelStatic) {
      this.renderer.setLevelStatic(this.currentLevelStatic);
      this.overlay.setLevelStatic(this.currentLevelStatic);
    }

    if (this.net.isHost) {
      this.net.startGame(levelIdx, this.assistMode);
      this.net.sendHostStatic(this.currentLevelStatic);
      this.net.sendHostState(this.latestState);
    }

    this._enterGameplayUI();
  }

  restartShift() {
    if (!this.wasm) return;
    if (this.net.isInRoom && !this.net.isHost) return;

    this.wasm.game_restart();
    this.currentLevelStatic = readWasmJson(
      this.wasm,
      this.wasm.get_level_static_json_ptr,
      this.wasm.get_level_static_json_len
    );
    this.wasm.game_tick(0.0);
    this.latestState = readWasmJson(
      this.wasm,
      this.wasm.get_state_json_ptr,
      this.wasm.get_state_json_len
    );

    if (this.currentLevelStatic) {
      this.renderer.setLevelStatic(this.currentLevelStatic);
      this.overlay.setLevelStatic(this.currentLevelStatic);
    }

    if (this.net.isHost) {
      this.net.restartGame();
      this.net.sendHostStatic(this.currentLevelStatic);
      this.net.sendHostState(this.latestState);
    }

    this._enterGameplayUI();
  }

  _enterGameplayUI() {
    this.screen = 'playing';
    this.resultsShown = false;
    this._accumulator = 0;
    this._hostBroadcastAcc = 0;
    this.remoteInputs.clear();

    this.menuOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.hud.reset();
    this.hud.setRoomCode(this.net.isInRoom ? this.net.roomCode : null);
    this.hud.show();
    this.overlay.reset();

    this.input.setGameplayActive(true);
    this.audio.setUrgentMode(false);
    this.audio.startMusic();
  }

  togglePause() {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      const meta = this.levelMetaList[this.selectedLevelIdx];
      this.pauseLevelTitle.textContent = meta
        ? `Tower ${meta.idx + 1}: ${meta.name}`
        : 'Shift Paused';
      this.pauseOverlay.classList.remove('hidden');
      this.input.setGameplayActive(false);
      this.audio.stopMusic();
    } else if (this.screen === 'paused') {
      this.resumeShift();
    }
  }

  resumeShift() {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.pauseOverlay.classList.add('hidden');
    this.input.setGameplayActive(true);
    this._accumulator = 0;
    this.audio.startMusic();
  }

  returnToMenu() {
    this.screen = 'menu';
    this.input.setGameplayActive(false);
    this.audio.stopMusic();
    this.hud.hide();
    this.hud.hideResults();
    this.pauseOverlay.classList.add('hidden');
    this.menuOverlay.classList.remove('hidden');
    this._renderLevelCards();
    this._renderOnlineLobby();
  }

  // --------------------------------------------------------------------------
  // 60Hz Fixed-Timestep Simulation & Render Loop
  // --------------------------------------------------------------------------

  _loop(now) {
    const rawDt = (now - this._lastFrameTime) / 1000;
    this._lastFrameTime = now;
    const clampedDt = Math.min(0.05, Math.max(0, rawDt));

    if (this.screen === 'playing') {
      if (this._isAuthoritative() && this.wasm) {
        this._accumulator += clampedDt;
        let steps = 0;
        while (this._accumulator >= FIXED_DT && steps < 4) {
          this._stepAuthoritative(FIXED_DT);
          this._accumulator -= FIXED_DT;
          steps++;
        }
        // Broadcast 30Hz state snapshot if online Host
        if (this.net.isHost && this.latestState) {
          this._hostBroadcastAcc += clampedDt;
          if (this._hostBroadcastAcc >= HOST_BROADCAST_INTERVAL) {
            this._hostBroadcastAcc = 0;
            this.net.sendHostState(this.latestState);
          }
        }
      } else if (this.net.isInRoom) {
        // Non-host online client: send local input to host
        this._clientInputAcc += clampedDt;
        if (this._clientInputAcc >= CLIENT_INPUT_INTERVAL) {
          this._clientInputAcc = 0;
          const inp = this.input.pollSingleOnline();
          const sig = `${inp.mx.toFixed(2)},${inp.my.toFixed(2)},${inp.btn}`;
          if (sig !== this._lastSentInput || inp.btn !== 0) {
            this._lastSentInput = sig;
            this.net.sendInput(inp.mx, inp.my, inp.btn);
          }
        }
      }
    }

    // Always render 3D diorama + 2D overlay
    if (this.latestState) {
      this.renderer.render(this.latestState, clampedDt);
      if (this.screen === 'playing' || this.screen === 'paused' || this.screen === 'results') {
        this.overlay.render(this.latestState, clampedDt);
        const meta = this.levelMetaList[this.selectedLevelIdx];
        this.hud.update(this.latestState, meta, this._activePlayerCount());
      } else {
        this.overlay.render(null, clampedDt);
      }
    }

    requestAnimationFrame((t) => this._loop(t));
  }

  _stepAuthoritative(dt) {
    const pCount = this._activePlayerCount();

    if (this.net.isHost) {
      // Slot 0 = Host local input, Slots 1..N-1 = Remote clients
      const hostInp = this.input.pollSingleOnline();
      this.wasm.game_set_input(0, hostInp.mx, hostInp.my, hostInp.btn);
      for (let slot = 1; slot < pCount; slot++) {
        const rem = this.remoteInputs.get(slot) || { mx: 0, my: 0, btn: 0 };
        this.wasm.game_set_input(slot, rem.mx, rem.my, rem.btn);
      }
    } else {
      const localInputs = this.input.pollAll(pCount);
      for (let i = 0; i < pCount; i++) {
        const inp = localInputs[i];
        this.wasm.game_set_input(i, inp.mx, inp.my, inp.btn);
      }
    }

    this.wasm.game_tick(dt);
    const state = readWasmJson(
      this.wasm,
      this.wasm.get_state_json_ptr,
      this.wasm.get_state_json_len
    );
    if (state) {
      this.latestState = state;
      this._onNewSimulationState(state);
    }
  }

  _onNewSimulationState(state) {
    // Feed events to audio & 2D popups
    if (state.events && state.events.length) {
      this.audio.handleEvents(state.events, state);
      this.overlay.pushEvents(state);
    }

    // Adaptive music speed shift in final 30s
    const isUrgent = state.phase === 1 && (state.time_left || 0) <= 30.0;
    this.audio.setUrgentMode(isUrgent);

    // Trigger End-of-Round Results modal when phase === 2 (Ended)
    if (state.phase === 2 && !this.resultsShown) {
      this.resultsShown = true;
      this.screen = 'results';
      this.input.setGameplayActive(false);
      this.audio.stopMusic();

      const meta = this.levelMetaList[this.selectedLevelIdx];
      this.hud.showResults(
        state,
        meta,
        this._activePlayerCount(),
        this.levelMetaList.length,
        this.audio
      );
      this._renderLevelCards();
    }
  }

  _escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

const app = new RunwayRushApp();
app.init();
