import { useSettingsStore } from '../stores/settingsStore.js';

/**
 * Web Audio API synthesizer for Pit Wall cues (no external audio assets).
 * Strictly gated by `settingsStore.soundEnabled` (off by default) and volume-capped.
 */
class PitAudioEngine {
  constructor() {
    this.ctx = null;
  }

  _ensureCtx() {
    if (typeof window === 'undefined') return null;
    const enabled = useSettingsStore.getState().soundEnabled;
    if (!enabled) return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration, type = 'triangle', gainPeak = 0.06) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.min(0.12, gainPeak), now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playKeyTick() {
    this._tone(640, 0.03, 'triangle', 0.035);
  }

  playErrorThud() {
    this._tone(135, 0.09, 'sawtooth', 0.065);
  }

  playCountdownBeep(isGo = false) {
    this._tone(isGo ? 880 : 440, isGo ? 0.22 : 0.11, 'sine', 0.08);
  }

  playFinishChime() {
    this._tone(523.25, 0.14, 'triangle', 0.07);
    setTimeout(() => this._tone(659.25, 0.18, 'triangle', 0.07), 90);
    setTimeout(() => this._tone(783.99, 0.26, 'triangle', 0.08), 180);
  }
}

export const pitAudio = new PitAudioEngine();
