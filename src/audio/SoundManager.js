/**
 * Motor de Áudio Balístico Realista via Web Audio API (EPIC-09).
 * - Síntese multicamada com ruído branco/rosa filtrado + transiente balístico + punch grave
 * - Compressor master anti-clipping (limpo mesmo em 4x com dezenas de tiros)
 * - Eco curto de cânion (slapback delay filtrado) + variação orgânica de pitch/ganho (±8%)
 * - Zero arquivos externos: 100% offline e leve no build HTML único.
 */
export class SoundManager {
  constructor(initialMuted = false) {
    this.muted = Boolean(initialMuted);
    this._ctx = null;
    this._master = null;
    this._echoSend = null;
    this._whiteBuf = null;
    this._pinkBuf = null;
    this._driveCurve = null;
    this._lastShotAt = 0;
    this._lastHitAt = 0;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this._ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this._ctx = ctx;

      // Compressor master para segurar picos em ondas intensas (4x)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 8;
      comp.attack.value = 0.002;
      comp.release.value = 0.14;
      comp.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = 0.72;
      master.connect(comp);
      this._master = master;

      // Eco sutil de cânion aberto do sertão (slapback delay filtrado)
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.095;
      const echoFilter = ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 1550;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.22;
      const wet = ctx.createGain();
      wet.gain.value = 0.2;

      delay.connect(echoFilter);
      echoFilter.connect(feedback);
      feedback.connect(delay);
      echoFilter.connect(wet);
      wet.connect(master);
      this._echoSend = delay;

      this._buildNoiseBuffers(ctx);
      this._driveCurve = this._makeDistortionCurve(28);
    }

    if (this._ctx.state === 'suspended') {
      this._ctx.resume().catch(() => {});
    }
    return this._ctx;
  }

  _buildNoiseBuffers(ctx) {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const white = ctx.createBuffer(1, length, ctx.sampleRate);
    const pink = ctx.createBuffer(1, length, ctx.sampleRate);
    const wData = white.getChannelData(0);
    const pData = pink.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const r = Math.random() * 2 - 1;
      wData[i] = r;
      // Filtro aproximado de ruído rosa (Paul Kellet)
      b0 = 0.99886 * b0 + r * 0.0555179;
      b1 = 0.99332 * b1 + r * 0.0750759;
      b2 = 0.96900 * b2 + r * 0.1538520;
      b3 = 0.86650 * b3 + r * 0.3104856;
      b4 = 0.55000 * b4 + r * 0.5329522;
      b5 = -0.7616 * b5 - r * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + r * 0.5362) * 0.12;
      b6 = r * 0.115926;
    }

    this._whiteBuf = white;
    this._pinkBuf = pink;
  }

  _makeDistortionCurve(amount) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  _jitter(spread = 0.08) {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _playNoise({
    bufferType = 'white',
    filterType = 'bandpass',
    freqStart = 1400,
    freqEnd = 400,
    q = 1.0,
    duration = 0.1,
    volume = 0.25,
    attack = 0.001,
    delay = 0,
    echo = true,
    saturate = false,
  }) {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = bufferType === 'pink' ? this._pinkBuf : this._whiteBuf;
    // Offset aleatório no buffer para nunca soar idêntico
    const offset = Math.random() * 0.65;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);

    let lastNode = src;
    lastNode.connect(filter);
    lastNode = filter;

    if (saturate && this._driveCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this._driveCurve;
      lastNode.connect(shaper);
      lastNode = shaper;
    }

    lastNode.connect(gain);
    gain.connect(this._master);
    if (echo && this._echoSend) {
      gain.connect(this._echoSend);
    }

    src.start(now, offset, duration + 0.02);
  }

  _playTone({
    type = 'triangle',
    freqStart = 180,
    freqEnd = 48,
    duration = 0.08,
    volume = 0.16,
    delay = 0,
    echo = false,
  }) {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);

    osc.connect(gain);
    gain.connect(this._master);
    if (echo && this._echoSend) gain.connect(this._echoSend);

    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  /**
   * Disparos realistas específicos por arma / torre (TASK-09.1 e TASK-09.2).
   */
  playShoot(towerType) {
    const now = performance.now();
    if (now - this._lastShotAt < 38) return;
    this._lastShotAt = now;

    const j = this._jitter(0.085);

    if (towerType === 'volante') {
      // Rifle / Carabina: estalo supersônico agudo + corpo seco + coice grave + clique metálico
      this._playNoise({
        bufferType: 'white',
        filterType: 'highpass',
        freqStart: 2200 * j,
        freqEnd: 950 * j,
        duration: 0.032,
        volume: 0.28,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 1050 * j,
        freqEnd: 380 * j,
        q: 0.9,
        duration: 0.095,
        volume: 0.32,
        saturate: true,
        echo: true,
      });
      this._playTone({
        type: 'triangle',
        freqStart: 175 * j,
        freqEnd: 46,
        duration: 0.055,
        volume: 0.22,
      });
      // Estalo sutil do ferrolho/cápsula
      this._playNoise({
        bufferType: 'white',
        filterType: 'bandpass',
        freqStart: 4200 * j,
        freqEnd: 2800,
        q: 3.0,
        duration: 0.022,
        volume: 0.055,
        delay: 0.048,
        echo: false,
      });
    } else if (towerType === 'bacamarte') {
      // Bacamarte / Morteiro de pólvora negra: estouro largo + grave pesado + estilhaço
      this._playTone({
        type: 'sine',
        freqStart: 132 * j,
        freqEnd: 34,
        duration: 0.2,
        volume: 0.34,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 1200 * j,
        freqEnd: 200,
        duration: 0.24,
        volume: 0.38,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'white',
        filterType: 'bandpass',
        freqStart: 2600 * j,
        freqEnd: 900,
        q: 1.2,
        duration: 0.085,
        volume: 0.2,
        echo: true,
      });
    } else if (towerType === 'lacador') {
      // Estalo autêntico de chicote / laço de couro no ar
      this._playNoise({
        bufferType: 'white',
        filterType: 'bandpass',
        freqStart: 580 * j,
        freqEnd: 2600 * j,
        q: 2.2,
        duration: 0.065,
        volume: 0.14,
        attack: 0.015,
        echo: false,
      });
      this._playNoise({
        bufferType: 'white',
        filterType: 'highpass',
        freqStart: 2600 * j,
        freqEnd: 1600,
        duration: 0.024,
        volume: 0.26,
        delay: 0.048,
        saturate: true,
        echo: true,
      });
    } else {
      // Canhão do Sertão / Foguetão: estampido de artilharia + sibilo de foguete
      this._playTone({
        type: 'sine',
        freqStart: 108 * j,
        freqEnd: 26,
        duration: 0.3,
        volume: 0.42,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 1450 * j,
        freqEnd: 150,
        duration: 0.32,
        volume: 0.44,
        saturate: true,
        echo: true,
      });
      // Sibilo de pólvora / foguetão
      this._playNoise({
        bufferType: 'white',
        filterType: 'bandpass',
        freqStart: 3200 * j,
        freqEnd: 1400,
        q: 1.8,
        duration: 0.18,
        volume: 0.12,
        delay: 0.03,
        echo: false,
      });
    }
  }

  playExplosion() {
    const j = this._jitter(0.1);
    this._playTone({
      type: 'sine',
      freqStart: 95 * j,
      freqEnd: 24,
      duration: 0.34,
      volume: 0.36,
      echo: true,
    });
    this._playNoise({
      bufferType: 'pink',
      filterType: 'lowpass',
      freqStart: 950 * j,
      freqEnd: 110,
      duration: 0.38,
      volume: 0.4,
      saturate: true,
      echo: true,
    });
  }

  /**
   * Feedback sonoro diferenciado por tipo de acerto (TASK-09.3).
   */
  playHit(kind = 'normal') {
    const now = performance.now();
    if (now - this._lastHitAt < 55) return;
    this._lastHitAt = now;

    const j = this._jitter(0.1);
    if (kind === 'shield') {
      // Ricochete metálico/mágico no escudo do chefe
      this._playTone({ type: 'sine', freqStart: 1320 * j, freqEnd: 880 * j, duration: 0.09, volume: 0.12 });
    } else if (kind === 'crit') {
      // Impacto crítico perfurante
      this._playNoise({
        bufferType: 'white',
        filterType: 'bandpass',
        freqStart: 2800 * j,
        freqEnd: 1200,
        q: 2.0,
        duration: 0.05,
        volume: 0.16,
        echo: false,
      });
      this._playTone({ type: 'triangle', freqStart: 620 * j, freqEnd: 940 * j, duration: 0.08, volume: 0.1 });
    }
  }

  playBossAbility() {
    this._playTone({ type: 'sawtooth', freqStart: 165, freqEnd: 290, duration: 0.25, volume: 0.16, echo: true });
    this._playTone({ type: 'triangle', freqStart: 330, freqEnd: 220, duration: 0.28, volume: 0.12, delay: 0.12, echo: true });
  }

  playBuild() {
    // Pancada de madeira / alvenaria
    this._playNoise({
      bufferType: 'pink',
      filterType: 'bandpass',
      freqStart: 420,
      freqEnd: 180,
      q: 1.5,
      duration: 0.07,
      volume: 0.2,
      echo: false,
    });
    this._playTone({ type: 'triangle', freqStart: 310, freqEnd: 490, duration: 0.09, volume: 0.1 });
    this._playTone({ type: 'triangle', freqStart: 490, freqEnd: 660, duration: 0.09, volume: 0.09, delay: 0.055 });
  }

  playShopBuy() {
    this._playTone({ type: 'triangle', freqStart: 587, freqEnd: 880, duration: 0.11, volume: 0.12 });
    this._playTone({ type: 'sine', freqStart: 880, freqEnd: 1174, duration: 0.16, volume: 0.11, delay: 0.08 });
  }

  playUiClick() {
    this._playNoise({
      bufferType: 'white',
      filterType: 'bandpass',
      freqStart: 1600,
      freqEnd: 900,
      q: 2.5,
      duration: 0.02,
      volume: 0.08,
      echo: false,
    });
  }

  playCoin() {
    this._playTone({ type: 'sine', freqStart: 1080, freqEnd: 1560, duration: 0.085, volume: 0.085 });
  }

  playWaveStart(isBoss = false) {
    // Zabumba grave + triângulo metálico do sertão
    this._playTone({ type: 'sine', freqStart: 138, freqEnd: 56, duration: 0.25, volume: 0.22, echo: true });
    this._playTone({
      type: 'triangle',
      freqStart: isBoss ? 520 : 1240,
      freqEnd: isBoss ? 360 : 1480,
      duration: 0.16,
      volume: 0.09,
      delay: 0.08,
      echo: true,
    });
    if (isBoss) {
      this._playTone({ type: 'sawtooth', freqStart: 185, freqEnd: 88, duration: 0.36, volume: 0.15, delay: 0.18, echo: true });
    }
  }

  playVillageHit() {
    this._playNoise({
      bufferType: 'pink',
      filterType: 'lowpass',
      freqStart: 600,
      freqEnd: 150,
      duration: 0.22,
      volume: 0.26,
      echo: false,
    });
    this._playTone({ type: 'sawtooth', freqStart: 200, freqEnd: 78, duration: 0.26, volume: 0.18 });
  }

  playVictory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, idx) => {
      this._playTone({ type: 'triangle', freqStart: f, freqEnd: f * 1.01, duration: 0.22, volume: 0.12, delay: idx * 0.1, echo: true });
    });
  }

  playDefeat() {
    const notes = [392, 349, 311, 246];
    notes.forEach((f, idx) => {
      this._playTone({ type: 'sawtooth', freqStart: f, freqEnd: f * 0.96, duration: 0.26, volume: 0.1, delay: idx * 0.14 });
    });
  }
}
