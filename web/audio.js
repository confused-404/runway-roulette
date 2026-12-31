// ============================================================================
// RUNWAY RUSH — Authentic ATC Procedural Web Audio Synthesizer & Music Engine
// Zero external audio files. Handles all EventKinds 0..25 via Web Audio API.
// ============================================================================

const STORAGE_MUTE_KEY = 'runway_rush_muted_v1';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.noiseBuffer = null;

    this.muted = localStorage.getItem(STORAGE_MUTE_KEY) === '1';
    this.musicPlaying = false;
    this.urgentMode = false;
    this._musicTimer = null;
    this._nextNoteTime = 0;
    this._step = 0;
    this._lastWarnTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.sfxGain.gain.value = 0.85;
      this.musicGain.gain.value = 0.28;

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this._createNoiseBuffer(1.8);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer(durationSec) {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * durationSec);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(mute) {
    this.muted = !!mute;
    localStorage.setItem(STORAGE_MUTE_KEY, this.muted ? '1' : '0');
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  // --------------------------------------------------------------------------
  // Adaptive Procedural Background Music (128 BPM Aviation Groove -> 154 BPM)
  // --------------------------------------------------------------------------

  startMusic() {
    this.unlock();
    if (!this.ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    this._step = 0;
    this._nextNoteTime = this.ctx.currentTime + 0.06;
    this._musicTimer = window.setInterval(() => this._scheduleMusic(), 25);
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this._musicTimer !== null) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
  }

  setUrgentMode(isUrgent) {
    this.urgentMode = !!isUrgent;
  }

  _scheduleMusic() {
    if (!this.ctx || !this.musicPlaying) return;
    const lookahead = 0.12;
    const bpm = this.urgentMode ? 154 : 128;
    const stepDur = (60 / bpm) / 4; // 16th note

    while (this._nextNoteTime < this.ctx.currentTime + lookahead) {
      this._playMusicStep(this._step, this._nextNoteTime, stepDur);
      this._nextNoteTime += stepDur;
      this._step = (this._step + 1) % 32;
    }
  }

  _playMusicStep(step, t, dur) {
    if (this.muted) return;

    const kickSteps = this.urgentMode
      ? [0, 4, 8, 12, 16, 20, 24, 28]
      : [0, 6, 8, 16, 22, 26];
    if (kickSteps.includes(step)) {
      this._musicKick(t, this.urgentMode ? 0.42 : 0.3);
    }

    const snareSteps = this.urgentMode ? [4, 12, 20, 28, 30] : [4, 12, 20, 28];
    if (snareSteps.includes(step)) {
      this._musicSnare(t, this.urgentMode ? 0.24 : 0.16);
    }

    if (this.urgentMode || step % 2 === 0) {
      const accent = step % 4 === 2 ? 0.11 : 0.06;
      this._musicHat(t, accent);
    }

    const bassPattern = this.urgentMode
      ? [130.8, 0, 155.6, 130.8, 174.6, 0, 196.0, 174.6, 146.8, 0, 174.6, 146.8, 196.0, 220.0, 246.9, 196.0]
      : [130.8, 0, 0, 164.8, 196.0, 0, 220.0, 0, 174.6, 0, 0, 220.0, 196.0, 0, 146.8, 196.0];
    const bassFreq = bassPattern[step % 16];
    if (bassFreq > 0) {
      this._musicTone(bassFreq, t, dur * 1.4, 'triangle', this.urgentMode ? 0.26 : 0.22);
    }

    const chordMap = {
      0: [261.6, 329.6, 392.0, 466.2],
      6: [261.6, 329.6, 392.0, 466.2],
      10: [349.2, 440.0, 523.3, 622.3],
      16: [293.7, 349.2, 440.0, 523.3],
      24: [392.0, 493.9, 587.3, 698.5],
      28: [392.0, 493.9, 587.3, 698.5],
    };
    const chord = chordMap[step];
    if (chord) {
      const wave = this.urgentMode ? 'sawtooth' : 'sine';
      const vol = this.urgentMode ? 0.045 : 0.055;
      for (const freq of chord) {
        this._musicTone(freq, t, dur * (this.urgentMode ? 1.5 : 2.5), wave, vol);
      }
    }
  }

  _musicTone(freq, t, dur, type, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _musicKick(t, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  _musicSnare(t, vol) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(t);
    src.stop(t + 0.1);
  }

  _musicHat(t, vol) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7200, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(t);
    src.stop(t + 0.04);
  }

  // --------------------------------------------------------------------------
  // Diegetic ATC Event SFX (Matches EventKind 0..25 in docs/WASM_CONTRACT.md)
  // --------------------------------------------------------------------------

  handleEvents(events, state) {
    if (!events || !events.length || this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const comboMult = state ? (state.combo_mult || 1) : 1;
    for (const ev of events) {
      switch (ev.k) {
        case 0: this.playPickup(); break;
        case 1: this.playDrop(); break;
        case 2: this.playThrow(); break;
        case 3: this.playCatch(); break;
        case 4: this.playDash(); break;
        case 5: this.playDashBump(); break;
        case 6: this.playWorkTick(); break;
        case 7: this.playItemReady(); break;
        case 8: this.playWarnBeep(ev.v || 1); break;
        case 9: this.playIgnite(); break;
        case 10: this.playExtinguish(); break;
        case 11: this.playClearanceOk(comboMult); break;
        case 12: this.playClearanceBad(); break;
        case 13: this.playTicketExpire(); break;
        case 14: this.playPlatformWarn(); break;
        case 15: this.playWindWarn(); break;
        case 16: this.playPortalWarp(); break;
        case 17: this.playFallVoid(); break;
        case 18: this.playCountdownTick(ev.v || 5); break;
        case 19: this.playRoundEnd(); break;
        case 20: this.playRunwayBlocked(); break;
        case 21: this.playGroundCleared(); break;
        case 22: this.playTcasWarn(); break;
        case 23: this.playTcasResolved(); break;
        case 24: this.playTcasFail(); break;
        case 25: this.playStormStart(); break;
      }
    }
  }

  _osc(type, fStart, fEnd, dur, vol, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, t);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + dur);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, filterType, freqStart, freqEnd, vol, delay = 0) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // 0: Crisp paper strip snap
  playPickup() {
    this._osc('sine', 380, 740, 0.075, 0.24);
    this._noise(0.035, 'highpass', 2600, 4200, 0.14);
  }

  // 1: Soft console drop thud
  playDrop() {
    this._osc('triangle', 190, 82, 0.085, 0.28);
  }

  // 2: Strip throw whoosh
  playThrow() {
    this._noise(0.14, 'bandpass', 650, 2300, 0.22);
    this._osc('sine', 280, 560, 0.11, 0.14);
  }

  // 3: Snappy catch
  playCatch() {
    this._osc('triangle', 480, 840, 0.065, 0.25);
    this._noise(0.04, 'highpass', 2400, 1200, 0.18);
  }

  // 4: Dash air-burst
  playDash() {
    this._noise(0.14, 'bandpass', 1400, 380, 0.3);
    this._osc('sine', 240, 110, 0.12, 0.18);
  }

  // 5: DashBump comic boing
  playDashBump() {
    this._osc('square', 220, 110, 0.08, 0.2);
    this._osc('sine', 160, 340, 0.12, 0.24, 0.03);
  }

  // 6: WorkTick (clearance stamp / keyboard click)
  playWorkTick() {
    this._osc('triangle', 960, 440, 0.036, 0.18);
    this._noise(0.025, 'bandpass', 3000, 1800, 0.11);
  }

  // 7: ItemReady (ATC radar ping / ready chime)
  playItemReady() {
    this._osc('sine', 659.25, 659.25, 0.16, 0.24, 0);
    this._osc('sine', 987.77, 987.77, 0.26, 0.26, 0.09);
  }

  // 8: WarnBeep (3-stage escalating overheat alarm)
  playWarnBeep(stage = 1) {
    const now = this.ctx ? this.ctx.currentTime : 0;
    if (now - this._lastWarnTime < 0.09) return;
    this._lastWarnTime = now;
    const freq = stage >= 3 ? 1360 : stage === 2 ? 1100 : 880;
    this._osc('square', freq, freq * 0.96, 0.085, 0.18);
  }

  // 9: Ignite (electrical arc + fire roar)
  playIgnite() {
    this._noise(0.45, 'lowpass', 1500, 260, 0.44);
    this._osc('sawtooth', 160, 52, 0.35, 0.25);
  }

  // 10: Extinguish (halon foam hiss)
  playExtinguish() {
    this._noise(0.12, 'highpass', 2600, 3900, 0.18);
  }

  // 11: ClearanceOk (radio squelch + roger beep + jet takeoff swoosh + combo triad)
  playClearanceOk(comboMult = 1) {
    const pitchScale = Math.pow(1.06, Math.min(4, Math.max(1, comboMult)) - 1);
    // VHF radio squelch burst
    this._noise(0.06, 'bandpass', 1900, 2600, 0.2, 0);
    // Crisp roger beep
    this._osc('sine', 1240 * pitchScale, 1240 * pitchScale, 0.075, 0.22, 0.045);
    // Ascending clearance triad
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this._osc('triangle', f * pitchScale, f * pitchScale, 0.2, 0.22, 0.09 + idx * 0.055);
    });
    // Jet takeoff swoosh
    this._noise(0.55, 'bandpass', 380, 2600, 0.26, 0.08);
  }

  // 12: ClearanceBad (harsh radio static buzz)
  playClearanceBad() {
    this._noise(0.14, 'bandpass', 1400, 900, 0.24, 0);
    this._osc('sawtooth', 165, 140, 0.16, 0.26, 0);
    this._osc('sawtooth', 130, 110, 0.22, 0.26, 0.14);
  }

  // 13: TicketExpire (descending horn)
  playTicketExpire() {
    this._osc('sawtooth', 311.1, 277.2, 0.18, 0.22, 0);
    this._osc('sawtooth', 261.6, 196.0, 0.32, 0.24, 0.16);
  }

  // 14: PlatformWarn (catwalk klaxon)
  playPlatformWarn() {
    this._osc('square', 520, 520, 0.12, 0.18, 0);
    this._osc('square', 440, 440, 0.12, 0.18, 0.16);
  }

  // 15: WindWarn (crosswind howl)
  playWindWarn() {
    this._noise(0.6, 'bandpass', 320, 1250, 0.32, 0);
    this._osc('sine', 280, 490, 0.45, 0.12, 0.05);
  }

  // 16: PortalWarp (pneumatic lift thump + sweep)
  playPortalWarp() {
    this._osc('sine', 180, 960, 0.16, 0.26, 0);
    this._osc('triangle', 960, 320, 0.12, 0.16, 0.08);
  }

  // 17: FallVoid (descending whistle + thud)
  playFallVoid() {
    this._osc('sine', 680, 120, 0.36, 0.24, 0);
    this._osc('triangle', 110, 45, 0.16, 0.26, 0.32);
  }

  // 18: CountdownTick (final 10..1 seconds)
  playCountdownTick(secLeft = 5) {
    const freq = secLeft <= 3 ? 1180 : 880;
    this._osc('sine', freq, freq * 0.9, 0.09, 0.28, 0);
  }

  // 19: RoundEnd (final tower horn + cadence)
  playRoundEnd() {
    this._osc('sawtooth', 261.6, 261.6, 0.5, 0.22, 0);
    this._osc('sawtooth', 392.0, 392.0, 0.5, 0.22, 0);
    this._osc('triangle', 523.25, 523.25, 0.65, 0.26, 0.12);
  }

  // 20: RunwayBlocked (urgent double-honk alert)
  playRunwayBlocked() {
    this._osc('sawtooth', 440, 420, 0.12, 0.24, 0);
    this._osc('square', 330, 320, 0.12, 0.18, 0);
    this._osc('sawtooth', 440, 410, 0.15, 0.24, 0.16);
    this._osc('square', 330, 315, 0.15, 0.18, 0.16);
  }

  // 21: GroundCleared (crisp taxi-clear bell)
  playGroundCleared() {
    this._osc('sine', 880.0, 880.0, 0.18, 0.24, 0);
    this._osc('sine', 1318.5, 1318.5, 0.28, 0.24, 0.08);
    this._osc('triangle', 1760.0, 1760.0, 0.22, 0.14, 0.14);
  }

  // 22: TcasWarn (urgent "WHOOP-WHOOP" two-tone rising cockpit klaxon)
  playTcasWarn() {
    // First WHOOP
    this._osc('sawtooth', 460, 1180, 0.18, 0.28, 0);
    this._osc('square', 460, 1180, 0.18, 0.14, 0);
    // Second WHOOP
    this._osc('sawtooth', 460, 1260, 0.2, 0.3, 0.22);
    this._osc('square', 460, 1260, 0.2, 0.15, 0.22);
    // Cockpit alert chime tail
    this._osc('triangle', 980, 740, 0.16, 0.2, 0.46);
  }

  // 23: TcasResolved (triumphant harmonic separation chime)
  playTcasResolved() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((f, i) => {
      this._osc('triangle', f, f, 0.36, 0.24, i * 0.055);
      this._osc('sine', f * 2, f * 2, 0.28, 0.1, i * 0.055 + 0.02);
    });
  }

  // 24: TcasFail (harsh collision buzzer + low boom)
  playTcasFail() {
    this._osc('sawtooth', 145, 72, 0.55, 0.36, 0);
    this._osc('square', 210, 95, 0.48, 0.26, 0.04);
    this._noise(0.55, 'lowpass', 900, 180, 0.42, 0);
  }

  // 25: StormStart (low rolling thunder rumble)
  playStormStart() {
    this._noise(1.1, 'lowpass', 380, 90, 0.45, 0);
    this._osc('sine', 95, 38, 0.75, 0.32, 0.04);
    this._noise(0.65, 'lowpass', 620, 140, 0.28, 0.35);
  }

  // Star Tally Fanfare on Results screen (starIndex = 1..4)
  playStarChime(starIndex = 1) {
    this.unlock();
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    const base = freqs[Math.min(3, Math.max(0, starIndex - 1))];
    this._osc('triangle', base, base, 0.32, 0.28, 0);
    this._osc('sine', base * 1.5, base * 1.5, 0.38, 0.2, 0.06);
  }
}
