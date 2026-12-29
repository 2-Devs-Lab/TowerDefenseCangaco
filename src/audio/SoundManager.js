import {
  MUSIC_MELODY,
  MUSIC_PATTERNS,
  MUSIC_PROGRESSION,
  MUSIC_STEPS_PER_BAR,
  MUSIC_TEMPO_BPM,
  midiToFreq,
} from './CangacoMusic.js';

/**
 * Motor de Áudio Balístico Realista via Web Audio API (EPIC-09).
 * - Síntese multicamada com ruído branco/rosa filtrado + transiente balístico + punch grave
 * - Compressor master anti-clipping (limpo mesmo em 4x com dezenas de tiros)
 * - Eco curto de cânion (slapback delay filtrado) + variação orgânica de pitch/ganho (±8%)
 * - Zero arquivos externos: 100% offline e leve no build HTML único.
 */
export class SoundManager {
  constructor(initialMuted = false, initialMusicEnabled = true) {
    this.muted = Boolean(initialMuted);
    // Música de cangaço (issue #81): baião original sintetizado, com
    // intensidade calma entre ondas e cheia durante a horda.
    this.musicEnabled = initialMusicEnabled !== false;
    this._musicIntensity = 0.25;
    this._musicIntensityTarget = 0.25;
    this._musicTimer = null;
    this._musicBus = null;
    this._musicStep = 0;
    this._musicBar = 0;
    this._musicNextTime = 0;
    // Limite de vozes simultâneas: com dezenas de torres atirando, as
    // camadas opcionais (cauda de eco, detalhes) cedem lugar ao estampido.
    this._activeVoices = 0;
    this._maxVoices = 30;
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
      if (typeof window === 'undefined') return null;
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

      // Barramento da música abaixo dos efeitos: a horda e os tiros mandam.
      const musicBus = ctx.createGain();
      musicBus.gain.value = 0.42;
      musicBus.connect(master);
      this._musicBus = musicBus;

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

    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < length; i++) {
      const r = Math.random() * 2 - 1;
      wData[i] = r;
      // Filtro aproximado de ruído rosa (Paul Kellet)
      b0 = 0.99886 * b0 + r * 0.0555179;
      b1 = 0.99332 * b1 + r * 0.0750759;
      b2 = 0.969 * b2 + r * 0.153852;
      b3 = 0.8665 * b3 + r * 0.3104856;
      b4 = 0.55 * b4 + r * 0.5329522;
      b5 = -0.7616 * b5 - r * 0.016898;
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
    if (this.muted) {
      this.stopMusic();
    } else if (this.musicEnabled) {
      this.startMusic();
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Liga/desliga só a música (o botão 🎵 da HUD), sem mexer nos efeitos. */
  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    if (this.musicEnabled && !this.muted) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
    return this.musicEnabled;
  }

  toggleMusic() {
    return this.setMusicEnabled(!this.musicEnabled);
  }

  /**
   * Intensidade do baião: 0 = só viola/baixa calma, 1 = zabumba, triângulo
   * e sanfona cheios durante a onda. A transição é suave (sem corte seco).
   */
  setMusicIntensity(value) {
    const v = Number(value);
    this._musicIntensityTarget = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.25;
    if (this.musicEnabled && !this.muted) this.startMusic();
  }

  startMusic() {
    if (this.muted || !this.musicEnabled || this._musicTimer) return false;
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    this._musicNextTime = ctx.currentTime + 0.08;
    this._musicStep = 0;
    this._musicBar = 0;
    // Agendador com folga (lookahead): agenda notas ~0,18s à frente para o
    // ritmo não tremer com o frame rate do jogo.
    this._musicTimer = setInterval(() => this._scheduleMusic(), 90);
    this._scheduleMusic();
    return true;
  }

  stopMusic() {
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
  }

  _scheduleMusic() {
    const ctx = this._ctx;
    if (!ctx || this.muted || !this.musicEnabled) return;
    const stepDur = 60 / MUSIC_TEMPO_BPM / 4;
    while (this._musicNextTime < ctx.currentTime + 0.18) {
      this._playMusicStep(this._musicBar, this._musicStep, this._musicNextTime, stepDur);
      this._musicNextTime += stepDur;
      this._musicStep += 1;
      if (this._musicStep >= MUSIC_STEPS_PER_BAR) {
        this._musicStep = 0;
        this._musicBar = (this._musicBar + 1) % MUSIC_PROGRESSION.length;
      }
    }
    // Intensidade desliza em direção ao alvo a cada tick do agendador.
    this._musicIntensity += (this._musicIntensityTarget - this._musicIntensity) * 0.12;
  }

  _playMusicStep(bar, step, time, stepDur) {
    const intensity = this._musicIntensity;
    const { root, chord } = MUSIC_PROGRESSION[bar];

    for (const [s, force] of MUSIC_PATTERNS.zabumba) {
      if (s === step) this._zabumba(time, force * (0.18 + 0.82 * intensity));
    }
    if (intensity > 0.35) {
      for (const [s, force] of MUSIC_PATTERNS.zabumbaSlap) {
        if (s === step) this._zabumbaSlap(time, force * intensity);
      }
    }
    for (const [s, force] of MUSIC_PATTERNS.triangle) {
      if (s === step) this._triangleHit(time, force * (0.25 + 0.75 * intensity), s % 4 === 2);
    }
    for (const [s, chordIndex] of MUSIC_PATTERNS.viola) {
      if (s === step) {
        // Calma: dedilhado espaçado; onda: dedilhado completo e mais presente.
        if (intensity < 0.4 && s % 4 !== 0) continue;
        const octave = s >= 8 ? 12 : 0;
        this._violaPluck(time, chord[chordIndex] + octave, 0.5 + 0.5 * intensity);
      }
    }
    for (const [s, offset] of MUSIC_PATTERNS.bass) {
      if (s === step) this._bassNote(time, root + offset, stepDur * 5);
    }
    // Sanfona canta a melodia quando a horda aperta; na calma, só a nota
    // longa de abertura de cada frase, bem baixinha.
    for (const [s, midi, durSteps] of MUSIC_MELODY[bar]) {
      if (s !== step) continue;
      if (intensity > 0.45) {
        this._sanfonaNote(time, midi, durSteps * stepDur * 0.92, 0.16 + 0.5 * intensity);
      } else if (s === 0 && bar % 2 === 0) {
        this._sanfonaNote(time, midi - 12, durSteps * stepDur * 1.6, 0.14);
      }
    }
  }

  /** Zabumba: pele grave com queda de pitch + corpo de madeira. */
  _zabumba(time, force) {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(54, time + 0.13);
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(0.5 * force, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.24);
    osc.connect(gain);
    gain.connect(this._musicBus);
    osc.start(time);
    osc.stop(time + 0.28);
    this._musicNoise(time, { type: 'lowpass', freq: 900, duration: 0.05, volume: 0.1 * force });
  }

  /** Tapa na pele aguda da zabumba (a "resposta" do baião). */
  _zabumbaSlap(time, force) {
    this._musicNoise(time, {
      type: 'bandpass',
      freq: 2100,
      q: 1.1,
      duration: 0.045,
      volume: 0.14 * force,
    });
  }

  /** Triângulo de forró: parciais metálicos agudos, aberto ou fechado. */
  _triangleHit(time, force, open) {
    const ctx = this._ctx;
    const base = 5230;
    for (const [mult, vol] of [
      [1, 1],
      [1.51, 0.55],
      [2.09, 0.3],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = base * mult;
      const dur = open ? 0.16 : 0.045;
      gain.gain.setValueAtTime(0.0005, time);
      gain.gain.linearRampToValueAtTime(0.028 * force * vol, time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);
      osc.connect(gain);
      gain.connect(this._musicBus);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  /** Viola caipira dedilhada: corda com ataque rápido e brilho que apaga. */
  _violaPluck(time, midi, force) {
    const ctx = this._ctx;
    const freq = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, time);
    filter.frequency.exponentialRampToValueAtTime(900, time + 0.16);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(0.11 * force, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.24);
    filter.connect(gain);
    gain.connect(this._musicBus);
    // Par de cordas levemente desafinadas, como a viola de 10 cordas.
    for (const detune of [-5, 5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + 0.28);
    }
  }

  /** Sanfona: duas palhetas desafinadas por filtro passa-baixa morno. */
  _sanfonaNote(time, midi, duration, force) {
    const ctx = this._ctx;
    const freq = midiToFreq(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    const gain = ctx.createGain();
    const attack = Math.min(0.045, duration * 0.3);
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(0.085 * force, time + attack);
    gain.gain.setValueAtTime(0.085 * force, time + Math.max(attack, duration - 0.05));
    gain.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    filter.connect(gain);
    gain.connect(this._musicBus);
    for (const detune of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.03);
    }
  }

  /** Baixo de marcação: raiz e quinta em triângulo redondo. */
  _bassNote(time, midi, duration) {
    const ctx = this._ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = midiToFreq(midi);
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(0.16, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    osc.connect(gain);
    gain.connect(this._musicBus);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  _musicNoise(time, { type, freq, q = 0.8, duration, volume }) {
    const ctx = this._ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._whiteBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._musicBus);
    src.start(time, Math.random() * 0.6, duration + 0.02);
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
    optional = false,
  }) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    if (optional && this._activeVoices >= this._maxVoices) return;
    this._activeVoices += 1;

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

    src.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
    };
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
    optional = false,
  }) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    if (optional && this._activeVoices >= this._maxVoices) return;
    this._activeVoices += 1;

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

    osc.onended = () => {
      this._activeVoices = Math.max(0, this._activeVoices - 1);
    };
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  /**
   * Disparos realistas por torre (issue #81): cada tiro é montado em camadas
   * como um estampido de verdade — transiente (o "crack" supersônico), corpo
   * grave da explosão, mecanismo da arma e cauda de eco do sertão aberto.
   * Pitch e volume variam ±8% a cada tiro para nunca soar repetido, e as
   * camadas de detalhe são opcionais: com muitas torres atirando, o limite
   * de vozes + compressor seguram o volume sem estourar.
   */
  playShoot(towerType) {
    const now = performance.now();
    const minInterval =
      { volante: 45, bacamarte: 60, lacador: 50, cisterna: 70, arrependido: 35, sanfoneiro: 120, curandeira: 120 }[
        towerType
      ] ?? 0;
    this._lastShotByType = this._lastShotByType || {};
    if (now - (this._lastShotByType[towerType] || 0) < minInterval) return;
    this._lastShotByType[towerType] = now;
    this._lastShotAt = now;

    const j = this._jitter(0.08);
    const v = this._jitter(0.1);

    if (towerType === 'luneta') {
      // Carabina de Luneta: rifle de precisão — crack supersônico seco,
      // estrondo grave e a cauda longa do tiro ecoando no cânion.
      this._playNoise({
        filterType: 'highpass',
        freqStart: 3400 * j,
        freqEnd: 1200,
        duration: 0.025,
        volume: 0.34 * v,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 900 * j,
        freqEnd: 240,
        q: 0.8,
        duration: 0.16,
        volume: 0.4 * v,
        saturate: true,
        echo: true,
      });
      this._playTone({
        type: 'sine',
        freqStart: 150 * j,
        freqEnd: 38,
        duration: 0.14,
        volume: 0.3 * v,
        echo: true,
      });
      // Cauda distante: dois ecos cada vez mais abafados.
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 700,
        freqEnd: 180,
        duration: 0.3,
        volume: 0.1,
        delay: 0.16,
        echo: false,
        optional: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 450,
        freqEnd: 140,
        duration: 0.4,
        volume: 0.05,
        delay: 0.34,
        echo: false,
        optional: true,
      });
      // Ferrolho ciclando para o próximo tiro.
      this._playNoise({
        filterType: 'bandpass',
        freqStart: 2600,
        freqEnd: 1500,
        q: 3,
        duration: 0.03,
        volume: 0.07,
        delay: 0.42,
        echo: false,
        optional: true,
      });
      this._playNoise({
        filterType: 'bandpass',
        freqStart: 1900,
        freqEnd: 1100,
        q: 3,
        duration: 0.03,
        volume: 0.06,
        delay: 0.58,
        echo: false,
        optional: true,
      });
    } else if (towerType === 'volante') {
      // Repetição do Volante: tiro seco e rápido de carabina, com o clique
      // da alavanca entre um disparo e outro.
      this._playNoise({
        filterType: 'highpass',
        freqStart: 2600 * j,
        freqEnd: 1000,
        duration: 0.02,
        volume: 0.26 * v,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 1150 * j,
        freqEnd: 380,
        q: 0.9,
        duration: 0.085,
        volume: 0.3 * v,
        saturate: true,
        echo: true,
      });
      this._playTone({
        type: 'triangle',
        freqStart: 180 * j,
        freqEnd: 48,
        duration: 0.05,
        volume: 0.2 * v,
      });
      this._playNoise({
        filterType: 'bandpass',
        freqStart: 3800,
        freqEnd: 2200,
        q: 3,
        duration: 0.02,
        volume: 0.05,
        delay: 0.07,
        echo: false,
        optional: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 600,
        freqEnd: 200,
        duration: 0.18,
        volume: 0.05,
        delay: 0.11,
        echo: false,
        optional: true,
      });
    } else if (towerType === 'bacamarte') {
      // Bacamarte/espingarda de pólvora negra: estouro largo e espalhado,
      // com o chuvisco dos chumbos e a fumaça chiando depois.
      this._playNoise({
        filterType: 'highpass',
        freqStart: 1800 * j,
        freqEnd: 700,
        duration: 0.03,
        volume: 0.24 * v,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 1500 * j,
        freqEnd: 160,
        duration: 0.3,
        volume: 0.44 * v,
        saturate: true,
        echo: true,
      });
      this._playTone({
        type: 'sine',
        freqStart: 125 * j,
        freqEnd: 32,
        duration: 0.24,
        volume: 0.36 * v,
        echo: true,
      });
      for (let i = 0; i < 3; i++) {
        this._playNoise({
          filterType: 'bandpass',
          freqStart: (2400 + i * 700) * j,
          freqEnd: 1200,
          q: 2.4,
          duration: 0.025,
          volume: 0.05,
          delay: 0.05 + i * 0.045,
          echo: false,
          optional: true,
        });
      }
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 900,
        freqEnd: 500,
        q: 0.7,
        duration: 0.35,
        volume: 0.045,
        delay: 0.18,
        attack: 0.06,
        echo: false,
        optional: true,
      });
    } else if (towerType === 'lacador') {
      // Laço de couro: o assobio da corda girando e o estalo final.
      this._playNoise({
        filterType: 'bandpass',
        freqStart: 520 * j,
        freqEnd: 2800 * j,
        q: 2.4,
        duration: 0.075,
        volume: 0.13 * v,
        attack: 0.02,
        echo: false,
      });
      this._playNoise({
        filterType: 'highpass',
        freqStart: 3000 * j,
        freqEnd: 1700,
        duration: 0.022,
        volume: 0.27 * v,
        delay: 0.055,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 700,
        freqEnd: 350,
        q: 1.4,
        duration: 0.09,
        volume: 0.06,
        delay: 0.08,
        echo: false,
        optional: true,
      });
    } else if (towerType === 'cisterna') {
      // Cisterna do Beato: jato de água sob pressão, gotas e o baque molhado.
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 2600 * j,
        freqEnd: 900,
        q: 0.8,
        duration: 0.22,
        volume: 0.2 * v,
        attack: 0.015,
        echo: true,
      });
      this._playNoise({
        filterType: 'highpass',
        freqStart: 4200 * j,
        freqEnd: 2600,
        duration: 0.16,
        volume: 0.08 * v,
        delay: 0.03,
        echo: false,
        optional: true,
      });
      this._playTone({
        type: 'sine',
        freqStart: 320 * j,
        freqEnd: 140,
        duration: 0.16,
        volume: 0.1 * v,
        delay: 0.05,
        echo: true,
      });
      for (let i = 0; i < 3; i++) {
        this._playTone({
          type: 'sine',
          freqStart: (900 + i * 260) * j,
          freqEnd: 520,
          duration: 0.05,
          volume: 0.035,
          delay: 0.14 + i * 0.06,
          echo: false,
          optional: true,
        });
      }
    } else if (towerType === 'arrependido') {
      // Dois revólveres alternando: estampido seco e curto, sem eco longo.
      this._playNoise({
        filterType: 'highpass',
        freqStart: 3000 * j,
        freqEnd: 1300,
        duration: 0.018,
        volume: 0.22 * v,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 1400 * j,
        freqEnd: 500,
        q: 1,
        duration: 0.07,
        volume: 0.26 * v,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        filterType: 'bandpass',
        freqStart: 4200,
        freqEnd: 2600,
        q: 3,
        duration: 0.018,
        volume: 0.045,
        delay: 0.045,
        echo: false,
        optional: true,
      });
    } else if (towerType === 'lampiao') {
      // Rifle do Rei: crack de autoridade, corpo grave e eco de cânion.
      this._playNoise({
        filterType: 'highpass',
        freqStart: 3200 * j,
        freqEnd: 1100,
        duration: 0.024,
        volume: 0.32 * v,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 1000 * j,
        freqEnd: 260,
        q: 0.8,
        duration: 0.18,
        volume: 0.42 * v,
        saturate: true,
        echo: true,
      });
      this._playTone({
        type: 'sine',
        freqStart: 140 * j,
        freqEnd: 36,
        duration: 0.2,
        volume: 0.34 * v,
        echo: true,
      });
    } else if (towerType === 'sanfoneiro') {
      // Acorde curto de sanfona marcando o compasso do baião.
      for (const freq of [293.66, 369.99, 440]) {
        this._playTone({
          type: 'sawtooth',
          freqStart: freq * j,
          freqEnd: freq * j,
          duration: 0.16,
          volume: 0.035 * v,
          echo: false,
          optional: true,
        });
      }
    } else if (towerType === 'curandeira') {
      // Garrafada: tilintar de vidro e sopro de ervas.
      this._playTone({
        type: 'sine',
        freqStart: 1320 * j,
        freqEnd: 980,
        duration: 0.12,
        volume: 0.06 * v,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 1800 * j,
        freqEnd: 800,
        q: 0.9,
        duration: 0.14,
        volume: 0.07 * v,
        attack: 0.02,
        echo: false,
        optional: true,
      });
    } else {
      // Canhão do Sertão / Foguetão: artilharia — sub-grave que treme o
      // peito, estrondo largo, anel metálico do tubo e rumble distante.
      this._playTone({
        type: 'sine',
        freqStart: 105 * j,
        freqEnd: 24,
        duration: 0.42,
        volume: 0.48 * v,
        echo: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 1700 * j,
        freqEnd: 110,
        duration: 0.42,
        volume: 0.5 * v,
        saturate: true,
        echo: true,
      });
      this._playNoise({
        filterType: 'highpass',
        freqStart: 2200 * j,
        freqEnd: 900,
        duration: 0.035,
        volume: 0.2 * v,
        saturate: true,
        echo: true,
      });
      this._playTone({
        type: 'triangle',
        freqStart: 1240 * j,
        freqEnd: 1180,
        duration: 0.3,
        volume: 0.045,
        delay: 0.04,
        echo: true,
        optional: true,
      });
      this._playNoise({
        bufferType: 'pink',
        filterType: 'lowpass',
        freqStart: 320,
        freqEnd: 90,
        duration: 0.7,
        volume: 0.14,
        delay: 0.22,
        attack: 0.05,
        echo: false,
        optional: true,
      });
    }
  }

  /** Sons dos poderes comprados (issue #86). */
  playPower(powerId) {
    if (powerId === 'dinamite' || powerId === 'fogueira_sao_joao') {
      this.playExplosion();
      return;
    }
    if (powerId === 'chuva_de_balas' || powerId === 'reforco_volante') {
      for (let i = 0; i < 4; i++) {
        setTimeout(() => this.playShoot(i % 2 ? 'arrependido' : 'volante'), i * 70);
      }
      return;
    }
    if (powerId === 'poeira_do_sertao') {
      this._playNoise({
        bufferType: 'pink',
        filterType: 'bandpass',
        freqStart: 500,
        freqEnd: 1600,
        q: 0.7,
        duration: 0.7,
        volume: 0.22,
        attack: 0.12,
        echo: true,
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
      this._playTone({
        type: 'sine',
        freqStart: 1320 * j,
        freqEnd: 880 * j,
        duration: 0.09,
        volume: 0.12,
      });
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
      this._playTone({
        type: 'triangle',
        freqStart: 620 * j,
        freqEnd: 940 * j,
        duration: 0.08,
        volume: 0.1,
      });
    }
  }

  playBossAbility() {
    this._playTone({
      type: 'sawtooth',
      freqStart: 165,
      freqEnd: 290,
      duration: 0.25,
      volume: 0.16,
      echo: true,
    });
    this._playTone({
      type: 'triangle',
      freqStart: 330,
      freqEnd: 220,
      duration: 0.28,
      volume: 0.12,
      delay: 0.12,
      echo: true,
    });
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
    this._playTone({
      type: 'triangle',
      freqStart: 490,
      freqEnd: 660,
      duration: 0.09,
      volume: 0.09,
      delay: 0.055,
    });
  }

  playShopBuy() {
    this._playTone({
      type: 'triangle',
      freqStart: 587,
      freqEnd: 880,
      duration: 0.11,
      volume: 0.12,
    });
    this._playTone({
      type: 'sine',
      freqStart: 880,
      freqEnd: 1174,
      duration: 0.16,
      volume: 0.11,
      delay: 0.08,
    });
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
    this._playTone({
      type: 'sine',
      freqStart: 1080,
      freqEnd: 1560,
      duration: 0.085,
      volume: 0.085,
    });
  }

  playWaveStart(isBoss = false) {
    // A horda chegou: o baião enche (zabumba + sanfona) durante a onda.
    this.setMusicIntensity(1);
    // Zabumba grave + triângulo metálico do sertão
    this._playTone({
      type: 'sine',
      freqStart: 138,
      freqEnd: 56,
      duration: 0.25,
      volume: 0.22,
      echo: true,
    });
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
      this._playTone({
        type: 'sawtooth',
        freqStart: 185,
        freqEnd: 88,
        duration: 0.36,
        volume: 0.15,
        delay: 0.18,
        echo: true,
      });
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
    this.setMusicIntensity(0.2);
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, idx) => {
      this._playTone({
        type: 'triangle',
        freqStart: f,
        freqEnd: f * 1.01,
        duration: 0.22,
        volume: 0.12,
        delay: idx * 0.1,
        echo: true,
      });
    });
  }

  playDefeat() {
    this.setMusicIntensity(0.12);
    const notes = [392, 349, 311, 246];
    notes.forEach((f, idx) => {
      this._playTone({
        type: 'sawtooth',
        freqStart: f,
        freqEnd: f * 0.96,
        duration: 0.26,
        volume: 0.1,
        delay: idx * 0.14,
      });
    });
  }
}
