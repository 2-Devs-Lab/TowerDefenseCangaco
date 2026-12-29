/**
 * Sintetizador leve de efeitos sonoros temáticos via Web Audio API (TASK-08.2).
 * Zero arquivos externos — mantém o build em arquivo único HTML ultraleve e offline.
 */
export class SoundManager {
  constructor(initialMuted = false) {
    this.muted = Boolean(initialMuted);
    this._ctx = null;
    this._lastShotAt = 0;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this._ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this._ctx = new AudioCtx();
    }
    if (this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }
    return this._ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone({ type = 'triangle', freqStart = 440, freqEnd = 220, duration = 0.1, volume = 0.08, delay = 0 }) {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playShoot(towerType) {
    const now = performance.now();
    if (now - this._lastShotAt < 45) return; // evita saturação sonora em 4x
    this._lastShotAt = now;

    if (towerType === 'volante') {
      this._tone({ type: 'square', freqStart: 780, freqEnd: 190, duration: 0.065, volume: 0.05 });
    } else if (towerType === 'bacamarte') {
      this._tone({ type: 'sawtooth', freqStart: 190, freqEnd: 55, duration: 0.16, volume: 0.08 });
    } else if (towerType === 'lacador') {
      this._tone({ type: 'triangle', freqStart: 540, freqEnd: 920, duration: 0.09, volume: 0.06 });
    } else {
      this._tone({ type: 'sawtooth', freqStart: 240, freqEnd: 48, duration: 0.22, volume: 0.09 });
    }
  }

  playExplosion() {
    this._tone({ type: 'sawtooth', freqStart: 130, freqEnd: 38, duration: 0.22, volume: 0.085 });
  }

  playBuild() {
    this._tone({ type: 'triangle', freqStart: 320, freqEnd: 520, duration: 0.1, volume: 0.08 });
    this._tone({ type: 'triangle', freqStart: 520, freqEnd: 680, duration: 0.09, volume: 0.07, delay: 0.06 });
  }

  playCoin() {
    this._tone({ type: 'sine', freqStart: 980, freqEnd: 1320, duration: 0.09, volume: 0.065 });
  }

  playWaveStart(isBoss = false) {
    // Zabumba + triângulo nordestino estilizado
    this._tone({ type: 'sine', freqStart: 145, freqEnd: 65, duration: 0.24, volume: 0.12 });
    this._tone({ type: 'triangle', freqStart: isBoss ? 520 : 880, freqEnd: isBoss ? 390 : 1120, duration: 0.18, volume: 0.07, delay: 0.08 });
    if (isBoss) {
      this._tone({ type: 'sawtooth', freqStart: 190, freqEnd: 95, duration: 0.35, volume: 0.09, delay: 0.18 });
    }
  }

  playVillageHit() {
    this._tone({ type: 'sawtooth', freqStart: 210, freqEnd: 85, duration: 0.26, volume: 0.12 });
  }

  playVictory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, idx) => {
      this._tone({ type: 'triangle', freqStart: f, freqEnd: f * 1.01, duration: 0.22, volume: 0.08, delay: idx * 0.1 });
    });
  }

  playDefeat() {
    const notes = [392, 349, 311, 246];
    notes.forEach((f, idx) => {
      this._tone({ type: 'sawtooth', freqStart: f, freqEnd: f * 0.96, duration: 0.25, volume: 0.07, delay: idx * 0.14 });
    });
  }
}
