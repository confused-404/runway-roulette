// ============================================================================
// RUNWAY RUSH — 1-5 Player Keyboard + Gamepad + Split-Gamepad Input Manager
// Button Bitmask (docs/WASM_CONTRACT.md):
//   1 = BTN_PICKUP, 2 = BTN_ACTION, 4 = BTN_DASH, 8 = BTN_EMOTE, 16 = BTN_SWITCH
// ============================================================================

export const BTN_PICKUP = 1;
export const BTN_ACTION = 2;
export const BTN_DASH   = 4;
export const BTN_EMOTE  = 8;
export const BTN_SWITCH = 16;

const PREVENT_DEFAULT_CODES = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'
]);

const DEADZONE = 0.24;

export class InputManager {
  constructor() {
    this.keysDown = new Set();
    // Latched rising-edge keys per tick so quick taps between 60Hz ticks are never lost
    this.keysLatched = new Set();

    this.splitGamepad = false;
    this.gameplayActive = false;

    this.onRetry = null;
    this.onPause = null;
    this.onGamepadCountChange = null;

    this._lastGamepadCount = 0;

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handleBlur = this._handleBlur.bind(this);
    this._handleGamepadChange = this._handleGamepadChange.bind(this);

    window.addEventListener('keydown', this._handleKeyDown);
    window.addEventListener('keyup', this._handleKeyUp);
    window.addEventListener('blur', this._handleBlur);
    window.addEventListener('gamepadconnected', this._handleGamepadChange);
    window.addEventListener('gamepaddisconnected', this._handleGamepadChange);
  }

  setGameplayActive(active) {
    this.gameplayActive = !!active;
    if (!active) {
      this.keysLatched.clear();
    }
  }

  setSplitGamepad(enabled) {
    this.splitGamepad = !!enabled;
  }

  getConnectedGamepadCount() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let count = 0;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) count++;
    }
    return count;
  }

  _handleGamepadChange() {
    const count = this.getConnectedGamepadCount();
    this._lastGamepadCount = count;
    if (this.onGamepadCountChange) this.onGamepadCountChange(count);
  }

  _isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  _handleKeyDown(e) {
    if (this._isTypingTarget(e.target)) return;

    const code = e.code;

    // Global hotkeys
    if (!e.repeat) {
      if (code === 'KeyR' && this.onRetry) {
        e.preventDefault();
        this.onRetry();
        return;
      }
      if ((code === 'Escape' || code === 'KeyP') && this.onPause) {
        e.preventDefault();
        this.onPause();
        return;
      }
    }

    if (this.gameplayActive && PREVENT_DEFAULT_CODES.has(code)) {
      e.preventDefault();
    }

    if (!this.keysDown.has(code)) {
      this.keysLatched.add(code);
    }
    this.keysDown.add(code);
  }

  _handleKeyUp(e) {
    this.keysDown.delete(e.code);
  }

  _handleBlur() {
    this.keysDown.clear();
    this.keysLatched.clear();
  }

  _kHold(code) {
    return this.keysDown.has(code);
  }

  _kPress(code) {
    return this.keysDown.has(code) || this.keysLatched.has(code);
  }

  _readKeyboardSlot(slot) {
    let mx = 0;
    let my = 0;
    let btn = 0;

    if (slot === 0) {
      // P1: WASD + Space (Pick/Drop) + E/Left Ctrl (Action/Work/Throw) + Left Shift (Dash) + Q (Emote) + Tab (1P Switch)
      if (this._kHold('KeyW')) my -= 1;
      if (this._kHold('KeyS')) my += 1;
      if (this._kHold('KeyA')) mx -= 1;
      if (this._kHold('KeyD')) mx += 1;

      if (this._kPress('Space')) btn |= BTN_PICKUP;
      if (this._kHold('KeyE') || this._kHold('ControlLeft') || this._kPress('KeyE') || this._kPress('ControlLeft')) {
        btn |= BTN_ACTION;
      }
      if (this._kPress('ShiftLeft')) btn |= BTN_DASH;
      if (this._kPress('KeyQ')) btn |= BTN_EMOTE;
      if (this._kPress('Tab')) btn |= BTN_SWITCH;
    } else if (slot === 1) {
      // P2: Arrow Keys + Enter/Slash (Pick/Drop) + Right Shift/Period (Action/Work/Throw) + Right Ctrl/Quote (Dash) + M (Emote)
      if (this._kHold('ArrowUp')) my -= 1;
      if (this._kHold('ArrowDown')) my += 1;
      if (this._kHold('ArrowLeft')) mx -= 1;
      if (this._kHold('ArrowRight')) mx += 1;

      if (this._kPress('Enter') || this._kPress('Slash')) btn |= BTN_PICKUP;
      if (this._kHold('ShiftRight') || this._kHold('Period') || this._kPress('ShiftRight') || this._kPress('Period')) {
        btn |= BTN_ACTION;
      }
      if (this._kPress('ControlRight') || this._kPress('Quote')) btn |= BTN_DASH;
      if (this._kPress('KeyM')) btn |= BTN_EMOTE;
    } else if (slot === 2) {
      // P3: IJKL + U (Pick/Drop) + O (Action/Work/Throw) + H (Dash) + Y (Emote)
      if (this._kHold('KeyI')) my -= 1;
      if (this._kHold('KeyK')) my += 1;
      if (this._kHold('KeyJ')) mx -= 1;
      if (this._kHold('KeyL')) mx += 1;

      if (this._kPress('KeyU')) btn |= BTN_PICKUP;
      if (this._kHold('KeyO') || this._kPress('KeyO')) btn |= BTN_ACTION;
      if (this._kPress('KeyH')) btn |= BTN_DASH;
      if (this._kPress('KeyY')) btn |= BTN_EMOTE;
    }

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    return { mx, my, btn };
  }

  _readGamepadInputs() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const connected = [];
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) connected.push(pads[i]);
    }

    if (connected.length !== this._lastGamepadCount) {
      this._lastGamepadCount = connected.length;
      if (this.onGamepadCountChange) this.onGamepadCountChange(connected.length);
    }

    const out = [];
    const pressed = (pad, idx) => Boolean(pad.buttons[idx] && pad.buttons[idx].pressed);

    for (const pad of connected) {
      if (!this.splitGamepad) {
        // Standard full-controller mapping
        let mx = pad.axes[0] || 0;
        let my = pad.axes[1] || 0;
        if (Math.hypot(mx, my) < DEADZONE) {
          mx = 0;
          my = 0;
        }
        // D-Pad override/assist
        if (pressed(pad, 12)) my = -1;
        if (pressed(pad, 13)) my = 1;
        if (pressed(pad, 14)) mx = -1;
        if (pressed(pad, 15)) mx = 1;

        const len = Math.hypot(mx, my);
        if (len > 1) { mx /= len; my /= len; }

        let btn = 0;
        if (pressed(pad, 0)) btn |= BTN_PICKUP;                 // A / Cross
        if (pressed(pad, 2) || pressed(pad, 3)) btn |= BTN_ACTION; // X / Y / Square / Triangle
        if (pressed(pad, 1)) btn |= BTN_DASH;                   // B / Circle
        if (pressed(pad, 4)) btn |= BTN_EMOTE;                  // LB
        if (pressed(pad, 5)) btn |= BTN_SWITCH;                 // RB (Solo switch)
        out.push({ mx, my, btn });
      } else {
        // Split-Gamepad Mode: 1 controller drives 2 players!
        // Left Half (Player A): Left Stick / D-Pad + LB(4) Pick + LT(6) Action + L3(10)/Back(8) Dash
        let lmx = pad.axes[0] || 0;
        let lmy = pad.axes[1] || 0;
        if (Math.hypot(lmx, lmy) < DEADZONE) { lmx = 0; lmy = 0; }
        if (pressed(pad, 12)) lmy = -1;
        if (pressed(pad, 13)) lmy = 1;
        if (pressed(pad, 14)) lmx = -1;
        if (pressed(pad, 15)) lmx = 1;
        const llen = Math.hypot(lmx, lmy);
        if (llen > 1) { lmx /= llen; lmy /= llen; }

        let lbtn = 0;
        if (pressed(pad, 4)) lbtn |= BTN_PICKUP;
        if (pressed(pad, 6)) lbtn |= BTN_ACTION;
        if (pressed(pad, 10) || pressed(pad, 8)) lbtn |= BTN_DASH;
        out.push({ mx: lmx, my: lmy, btn: lbtn });

        // Right Half (Player B): Right Stick + RB(5)/A(0) Pick + RT(7)/X(2) Action + B(1)/R3(11) Dash + Y(3) Emote
        let rmx = pad.axes[2] || 0;
        let rmy = pad.axes[3] || 0;
        if (Math.hypot(rmx, rmy) < DEADZONE) { rmx = 0; rmy = 0; }
        const rlen = Math.hypot(rmx, rmy);
        if (rlen > 1) { rmx /= rlen; rmy /= rlen; }

        let rbtn = 0;
        if (pressed(pad, 5) || pressed(pad, 0)) rbtn |= BTN_PICKUP;
        if (pressed(pad, 7) || pressed(pad, 2)) rbtn |= BTN_ACTION;
        if (pressed(pad, 1) || pressed(pad, 11)) rbtn |= BTN_DASH;
        if (pressed(pad, 3)) rbtn |= BTN_EMOTE;
        out.push({ mx: rmx, my: rmy, btn: rbtn });
      }
    }
    return out;
  }

  /**
   * Samples inputs for `playerCount` local players (1..5).
   * Combines Keyboard slots (P1..P3) with connected Gamepad slots (1..5).
   * Call once per fixed simulation tick; clears latched key taps after sampling.
   */
  pollAll(playerCount) {
    const padInputs = this._readGamepadInputs();
    const results = [];

    for (let i = 0; i < playerCount; i++) {
      const kb = i < 3 ? this._readKeyboardSlot(i) : { mx: 0, my: 0, btn: 0 };
      const gp = padInputs[i] || { mx: 0, my: 0, btn: 0 };

      let mx = Math.abs(gp.mx) > 0.01 ? gp.mx : kb.mx;
      let my = Math.abs(gp.my) > 0.01 ? gp.my : kb.my;
      const btn = kb.btn | gp.btn;

      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      results.push({ mx, my, btn });
    }

    this.keysLatched.clear();
    return results;
  }

  /**
   * Samples input for a single online client (Keyboard P1 OR Gamepad 1).
   */
  pollSingleOnline() {
    return this.pollAll(1)[0];
  }
}
