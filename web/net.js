// ============================================================================
// RUNWAY RUSH — WebSocket Multiplayer Client (1-5 Player Online Rooms)
// Matches Section 5 of docs/WASM_CONTRACT.md
// ============================================================================

export class NetClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.roomCode = null;
    this.hostSlot = 0;
    this.yourSlot = 0;
    this.players = [];

    this.onRoomState = null;
    this.onRemoteInput = null;
    this.onLevelStatic = null;
    this.onStateSnapshot = null;
    this.onStartGame = null;
    this.onRestartGame = null;
    this.onError = null;
    this.onConnectionChange = null;
  }

  get isInRoom() {
    return Boolean(this.roomCode && this.connected);
  }

  get isHost() {
    return this.isInRoom && this.yourSlot === this.hostSlot;
  }

  _defaultWsUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}`;
  }

  connect(url = this._defaultWsUrl()) {
    return new Promise((resolve, reject) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }
      this.disconnect(true);

      let settled = false;
      try {
        this.ws = new WebSocket(url);
      } catch (err) {
        reject(new Error('Could not open WebSocket connection.'));
        return;
      }

      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect(true);
          reject(new Error('Connection timed out. Is the RUNWAY RUSH server running?'));
        }
      }, 4500);

      this.ws.onopen = () => {
        clearTimeout(timeout);
        this.connected = true;
        if (this.onConnectionChange) this.onConnectionChange(true);
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      this.ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        this._handleMessage(msg);
      };

      this.ws.onerror = () => {
        clearTimeout(timeout);
        if (!settled) {
          settled = true;
          reject(new Error('Could not reach multiplayer server.'));
        }
      };

      this.ws.onclose = () => {
        clearTimeout(timeout);
        const wasConnected = this.connected;
        this.connected = false;
        this.roomCode = null;
        this.players = [];
        if (wasConnected && this.onConnectionChange) {
          this.onConnectionChange(false);
        }
      };
    });
  }

  disconnect(silent = false) {
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try { ws.close(); } catch {}
    }
    this.connected = false;
    this.roomCode = null;
    this.players = [];
    if (!silent && this.onConnectionChange) {
      this.onConnectionChange(false);
    }
  }

  _send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  async createRoom(name) {
    await this.connect();
    this._send({ type: 'create_room', name: (name || 'Host').trim().slice(0, 14) });
  }

  async joinRoom(code, name) {
    const cleanCode = (code || '').trim().toUpperCase();
    if (!cleanCode) throw new Error('Enter a room code first.');
    await this.connect();
    this._send({
      type: 'join_room',
      code: cleanCode,
      name: (name || 'Crew').trim().slice(0, 14),
    });
  }

  startGame(levelIdx, assistMode) {
    this._send({ type: 'start_game', level_idx: levelIdx, assist_mode: !!assistMode });
  }

  restartGame() {
    this._send({ type: 'restart_game' });
  }

  sendInput(mx, my, btn) {
    this._send({ type: 'input', mx, my, btn });
  }

  sendHostStatic(levelStatic) {
    this._send({ type: 'host_static', data: levelStatic });
  }

  sendHostState(state) {
    this._send({ type: 'host_state', data: state });
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'room_state':
        this.roomCode = msg.code;
        this.hostSlot = msg.host_slot;
        this.yourSlot = msg.your_slot;
        this.players = msg.players || [];
        if (this.onRoomState) this.onRoomState(msg);
        break;
      case 'remote_input':
        if (this.onRemoteInput) this.onRemoteInput(msg);
        break;
      case 'level_static':
        if (this.onLevelStatic) this.onLevelStatic(msg.data);
        break;
      case 'state_snapshot':
        if (this.onStateSnapshot) this.onStateSnapshot(msg.data);
        break;
      case 'start_game':
        if (this.onStartGame) this.onStartGame(msg);
        break;
      case 'restart_game':
        if (this.onRestartGame) this.onRestartGame(msg);
        break;
      case 'error':
        if (this.onError) this.onError(msg.message || 'Multiplayer error');
        break;
    }
  }
}
