import {
  MUSIC_FLOURISH_VICTORY,
  MUSIC_MELODIES,
  MUSIC_PATTERNS,
  MUSIC_PHRASE_DEFEAT,
  MUSIC_PROGRESSION,
  MUSIC_SCENES,
  MUSIC_STEPS_PER_BAR,
  midiToFreq,
  resolveMusicScene,
} from './CangacoMusic.js';

/**
 * Motor de Áudio Balístico Realista via Web Audio API (EPIC-09).
 * - Síntese multicamada com ruído branco/rosa filtrado + transiente balístico + punch grave
 * - Compressor master anti-clipping (limpo mesmo em 4x com dezenas de tiros)
 * - Eco curto de cânion (slapback delay filtrado) + variação orgânica de pitch/ganho (±8%)
 * - Zero arquivos externos: 100% offline e leve no build HTML único.
 */
export class SoundManager {
  constructor(initialMuted = false, initialMusicEnabled = true, volumes = {}) {
    this.muted = Boolean(initialMuted);
    // Música de cangaço (issue #81): baião original sintetizado, com
    // intensidade calma entre ondas e cheia durante a horda.
    this.musicEnabled = initialMusicEnabled !== false;
    this.musicVolume = Math.max(0, Math.min(1, Number(volumes.musicVolume ?? 0.8)));
    this.sfxVolume = Math.max(0, Math.min(1, Number(volumes.sfxVolume ?? 0.9)));
    this._sfxBus = null;
    // Trilha por momento: acampamento calmo, batalha intensa, chefe
    // tenso, vitória/derrota com frase própria. A troca de cena espera
    // o próximo compasso e o andamento desliza — sem corte seco.
    this._musicScene = 'camp';
    this._musicScenePending = null;
    this._musicBpm = MUSIC_SCENES.camp.bpm;
    this._musicIntensity = MUSIC_SCENES.camp.intensity;
    this._musicIntensityTarget = MUSIC_SCENES.camp.intensity;
    this._musicLoop = 0;
    // Camada extra do Sanfoneiro em campo (0 = ninguém tocando junto).
    this._sanfoneiroLevel = 0;
    this._sanfoneiroTarget = 0;
    this._musicTimer = null;
    this._musicBus = null;
    this._musicStep = 0;
    this._musicBar = 0;
    this._musicNextTime = 0;
    // Limite de vozes simultâneas: com dezenas de torres atirando, as
    // camadas opcionais (cauda de eco, detalhes) cedem lugar ao estampido.
    this._activeVoices = 0;
    this._maxVoices = 30;
    this._gameSpeed = 1;
    // Registro de tudo que está soando/agendado. Sem desconectar os nós
    // ao fim de cada nota/tiro, o grafo de áudio só cresce (a sanfona
    // cria várias palhetas por nota) e o som começa a picotar/chiado
    // depois de alguns minutos — principalmente no celular.
    this._voices = new Set();
    this._musicVoices = new Set();
    this._maxMusicVoices = 160;
    this._lastShotByType = {};
    this._lastPhraseAt = 0;
    this._recoverBound = null;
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
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 12;
      comp.attack.value = 0.001;
      comp.release.value = 0.18;
      comp.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = 0.62;
      master.connect(comp);
      this._master = master;

      // Efeitos têm barramento próprio: volume de som separado da música.
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.sfxVolume;
      sfxBus.connect(master);
      this._sfxBus = sfxBus;
      this._master = sfxBus;

      // Barramento da música abaixo dos efeitos: a horda e os tiros mandam.
      const musicBus = ctx.createGain();
      musicBus.gain.value = 0.34 * this.musicVolume;
      musicBus.connect(master);
      this._musicBus = musicBus;

      // Eco sutil de cânion aberto do sertão (slapback delay filtrado)
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.095;
      const echoFilter = ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 1550;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.14;
      const wet = ctx.createGain();
      wet.gain.value = 0.12;

      delay.connect(echoFilter);
      echoFilter.connect(feedback);
      feedback.connect(delay);
      echoFilter.connect(wet);
      wet.connect(sfxBus);
      this._echoSend = delay;

      this._buildNoiseBuffers(ctx);
      this._driveCurve = this._makeDistortionCurve(28);
      this._installRecoveryHooks(ctx);
    }

    // iOS usa também o estado 'interrupted' (ligação, troca de app):
    // qualquer estado que não seja 'running' tenta retomar.
    if (this._ctx.state !== 'running' && typeof this._ctx.resume === 'function') {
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

  /**
   * Recuperação ao voltar de aba oculta/troca de app: retoma o contexto
   * (suspended/interrupted no iOS) e ressincroniza o agendador da música
   * em vez de disparar de uma vez todas as notas que ficaram para trás.
   */
  _installRecoveryHooks(ctx) {
    if (this._recoverBound || typeof window === 'undefined') return;
    this._recoverBound = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!this.muted && ctx.state !== 'running' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      this._resyncMusicClock();
    };
    window.addEventListener?.('focus', this._recoverBound);
    window.addEventListener?.('pageshow', this._recoverBound);
    if (typeof document !== 'undefined') {
      document.addEventListener?.('visibilitychange', this._recoverBound);
    }
    ctx.onstatechange = () => {
      if (ctx.state === 'running') this._resyncMusicClock();
    };
  }

  _resyncMusicClock() {
    if (!this._ctx || !this._musicTimer) return;
    if (this._musicNextTime < this._ctx.currentTime - 0.25) {
      this._musicNextTime = this._ctx.currentTime + 0.06;
      this._musicStep = 0;
    }
  }

  /**
   * Registra uma fonte (oscilador/ruído) e os nós da sua cadeia para
   * desconectar tudo no onended. `music` entra no conjunto que o
   * stopMusic silencia; efeitos entram no orçamento de vozes.
   */
  _trackSource(src, nodes, { music = false, priority = 1, gainNode = null } = {}) {
    const entry = { src, nodes, music, priority, gainNode, ended: false };
    (music ? this._musicVoices : this._voices).add(entry);
    if (!music) this._activeVoices = this._voices.size;
    src.onended = () => {
      if (entry.ended) return;
      entry.ended = true;
      (music ? this._musicVoices : this._voices).delete(entry);
      if (!music) this._activeVoices = this._voices.size;
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          /* nó já desconectado */
        }
      }
      try {
        src.disconnect();
      } catch {
        /* idem */
      }
    };
    return entry;
  }

  /** Silencia uma voz com fade curto (sem clique) e para a fonte. */
  _stopVoice(entry, when) {
    if (entry.ended) return;
    const gain = entry.gainNode?.gain;
    if (gain) {
      try {
        gain.cancelScheduledValues(when);
        gain.setTargetAtTime(0.0005, when, 0.012);
      } catch {
        /* parâmetro sem automação no ambiente de teste */
      }
    }
    try {
      entry.src.stop(when + 0.05);
    } catch {
      /* fonte ainda não iniciada ou já parada */
      entry.src.onended?.();
    }
  }

  /**
   * Orçamento de vozes de efeito: no teto, detalhe opcional é descartado
   * e camada principal rouba a voz mais antiga de menor prioridade.
   * Antes só o opcional respeitava o teto e dezenas de tiros simultâneos
   * saturavam o compressor e a CPU do celular.
   */
  /**
   * Em 4x/6x a mesma onda gera muito mais tiros por segundo real.
   * Reduzir vozes/camadas opcionais mantém o estampido principal sem
   * saturar compressor nem CPU do celular.
   */
  setGameSpeed(speed) {
    this._gameSpeed = [1, 2, 4, 6].includes(speed) ? speed : 1;
    this._maxVoices = this._gameSpeed >= 6 ? 16 : this._gameSpeed >= 4 ? 20 : 30;
    return this._maxVoices;
  }

  _claimVoice(optional) {
    const priority = optional ? 0 : 1;
    if (optional && this._gameSpeed >= 4 && this._voices.size >= 10) return -1;
    if (this._voices.size < this._maxVoices) return priority;
    if (optional) return -1;
    let victim = null;
    for (const entry of this._voices) {
      if (!victim || entry.priority < victim.priority) victim = entry;
      if (victim.priority === 0) break;
    }
    if (victim && this._ctx) this._stopVoice(victim, this._ctx.currentTime);
    return this._voices.size < this._maxVoices + 4 ? priority : -1;
  }

  /** Ganho que recua conforme a horda de tiros cresce (anti-saturação). */
  _voiceDuck() {
    return 1 / Math.sqrt(1 + this._voices.size / 7);
  }

  /** Teto de nós da música: enfeite cede, melodia da sanfona fica. */
  _musicCrowded(limit) {
    return this._musicVoices.size >= limit;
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

  /** Volumes separados 0..1: música e efeitos, aplicados ao vivo. */
  setVolumes({ musicVolume, sfxVolume } = {}) {
    if (Number.isFinite(Number(musicVolume))) {
      this.musicVolume = Math.max(0, Math.min(1, Number(musicVolume)));
    }
    if (Number.isFinite(Number(sfxVolume))) {
      this.sfxVolume = Math.max(0, Math.min(1, Number(sfxVolume)));
    }
    const t = this._ctx?.currentTime || 0;
    this._musicBus?.gain.setTargetAtTime(0.34 * this.musicVolume, t, 0.03);
    this._sfxBus?.gain.setTargetAtTime(this.sfxVolume, t, 0.03);
    return { musicVolume: this.musicVolume, sfxVolume: this.sfxVolume };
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

  /**
   * Troca a trilha do momento (camp | battle | boss | victory | defeat).
   * Se a música já está tocando, a cena nova entra no próximo compasso
   * e o andamento desliza até o novo BPM: transição suave, sem corte.
   */
  setMusicScene(name, { intensity = null } = {}) {
    const scene = resolveMusicScene(name);
    const cfg = MUSIC_SCENES[scene];
    this._musicIntensityTarget =
      intensity === null ? cfg.intensity : Math.max(0, Math.min(1, Number(intensity) || 0));
    if (this._musicTimer && scene !== this._musicScene) {
      this._musicScenePending = scene;
    } else {
      this._musicScene = scene;
      this._musicScenePending = null;
    }
    if (this.musicEnabled && !this.muted) this.startMusic();
    return scene;
  }

  get musicScene() {
    return this._musicScenePending || this._musicScene;
  }

  /**
   * Sanfoneiro em campo reforça a trilha: com um colocado, entra um
   * contracanto de sanfona por cima da melodia (mais sanfoneiros não
   * empilham volume, igual ao buff de cadência). Entra/sai deslizando.
   */
  setSanfoneiroLayer(count) {
    const n = Number(count);
    this._sanfoneiroTarget = Number.isFinite(n) && n > 0 ? 1 : 0;
    return this._sanfoneiroTarget;
  }

  startMusic() {
    if (this.muted || !this.musicEnabled) return false;
    if (this._musicTimer) {
      // Um único agendador: chamadas repetidas (menu/batalha/onda) só
      // ressincronizam o relógio, nunca empilham outra música por cima.
      this._ensureCtx();
      this._resyncMusicClock();
      return false;
    }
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
    // Silencia também o que já estava agendado à frente: sem isso,
    // desligar/ligar rápido sobrepunha a trilha antiga com a nova.
    if (this._ctx) {
      for (const entry of [...this._musicVoices]) {
        this._stopVoice(entry, this._ctx.currentTime);
      }
    }
    this._musicScenePending = null;
  }

  _scheduleMusic() {
    const ctx = this._ctx;
    if (!ctx || this.muted || !this.musicEnabled) return;
    // Aba oculta estrangula o setInterval, mas o relógio do áudio segue:
    // sem ressincronizar, ao voltar o while agendava minutos de notas no
    // passado de uma vez — estouro de som e travada. Pula o que passou.
    this._resyncMusicClock();
    let guard = 0;
    while (this._musicNextTime < ctx.currentTime + 0.18 && guard < 64) {
      guard += 1;
      // Andamento desliza até o BPM da cena: acelerar/frear sem tranco.
      const targetBpm = MUSIC_SCENES[this._musicScene].bpm;
      this._musicBpm += (targetBpm - this._musicBpm) * 0.08;
      const stepDur = 60 / this._musicBpm / 4;
      this._playMusicStep(this._musicBar, this._musicStep, this._musicNextTime, stepDur);
      this._musicNextTime += stepDur;
      this._musicStep += 1;
      if (this._musicStep >= MUSIC_STEPS_PER_BAR) {
        this._musicStep = 0;
        this._musicBar += 1;
        if (this._musicBar >= MUSIC_PROGRESSION.length) {
          this._musicBar = 0;
          this._musicLoop += 1;
        }
        // Cena nova só entra na virada do compasso.
        if (this._musicScenePending) {
          this._musicScene = this._musicScenePending;
          this._musicScenePending = null;
        }
      }
    }
    // Intensidade e camada do Sanfoneiro deslizam a cada tick.
    this._musicIntensity += (this._musicIntensityTarget - this._musicIntensity) * 0.12;
    this._sanfoneiroLevel += (this._sanfoneiroTarget - this._sanfoneiroLevel) * 0.1;
  }

  _playMusicStep(bar, step, time, stepDur) {
    const intensity = this._musicIntensity;
    const scene = MUSIC_SCENES[this._musicScene];
    const perc = scene.percussion;
    const { root, chord } = MUSIC_PROGRESSION[bar];

    for (const [s, force] of MUSIC_PATTERNS.zabumba) {
      if (s === step) this._zabumba(time, force * perc * (0.18 + 0.82 * intensity));
    }
    if (intensity > 0.35) {
      for (const [s, force] of MUSIC_PATTERNS.zabumbaSlap) {
        if (s === step) this._zabumbaSlap(time, force * perc * intensity);
      }
    }
    for (const [s, force] of MUSIC_PATTERNS.triangle) {
      if (s === step) {
        this._triangleHit(time, force * perc * (0.25 + 0.75 * intensity), s % 4 === 2);
      }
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

    // Sanfona protagonista: canta a melodia inteira em toda cena —
    // no acampamento espaçada e respirando, na batalha cheia, no chefe
    // grave e martelada. Na batalha, a segunda volta usa a variação.
    let melodyKey = scene.melody;
    if (this._musicScene === 'battle' && this._musicLoop % 2 === 1) melodyKey = 'variation';
    const melody = MUSIC_MELODIES[melodyKey][bar];
    for (const [s, midi, durSteps] of melody) {
      if (s !== step) continue;
      const long = this._musicScene === 'camp' || this._musicScene === 'defeat';
      this._sanfonaNote(
        time,
        midi,
        durSteps * stepDur * (long ? 1.05 : 0.92),
        scene.sanfonaForce * (0.45 + 0.55 * intensity)
      );
    }
    // Mão esquerda da sanfona: acorde curto no contratempo (o "pah"
    // do fole), presente sem roubar a melodia.
    if ((step === 4 || step === 12) && intensity > 0.22) {
      this._sanfonaChord(time, chord, stepDur * 1.8, 0.32 * scene.sanfonaForce * intensity);
    }
    // Sanfoneiro em campo: contracanto por cima, deslizando ao entrar.
    if (this._sanfoneiroLevel > 0.04 && this._musicScene !== 'defeat') {
      for (const [s, midi, durSteps] of MUSIC_MELODIES.sanfoneiro[bar]) {
        if (s === step) {
          this._sanfonaNote(
            time,
            midi,
            durSteps * stepDur * 0.9,
            0.55 * this._sanfoneiroLevel * (0.4 + 0.6 * intensity)
          );
        }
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
    this._trackSource(osc, [gain], { music: true, gainNode: gain });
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
    if (this._musicCrowded(120)) return;
    const ctx = this._ctx;
    const base = 5230;
    for (const [mult, vol] of [
      [1, 1],
      [1.51, 0.55],
      [2.09, 0.3],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      // Triângulo (não quadrada): parcial aguda sem aliasing/chiado.
      osc.type = 'triangle';
      osc.frequency.value = base * mult;
      const dur = open ? 0.16 : 0.045;
      gain.gain.setValueAtTime(0.0005, time);
      gain.gain.linearRampToValueAtTime(0.028 * force * vol, time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);
      osc.connect(gain);
      gain.connect(this._musicBus);
      this._trackSource(osc, [gain], { music: true, gainNode: gain });
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  /** Viola caipira dedilhada: corda com ataque rápido e brilho que apaga. */
  _violaPluck(time, midi, force) {
    if (this._musicCrowded(120)) return;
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
      this._trackSource(osc, [filter, gain], { music: true, gainNode: gain });
      osc.start(time);
      osc.stop(time + 0.28);
    }
  }

  /**
   * Sanfona de palhetas: três palhetas em musette (desafinadas entre si,
   * o coro típico do instrumento) mais a palheta de oitava, filtro que
   * abre com o fole e envelope que "respira" — ataque macio, leve queda
   * e novo fôlego, com vibrato entrando nas notas longas e um fio de
   * sopro do fole por baixo.
   */
  _sanfonaNote(time, midi, duration, force, { lean = false } = {}) {
    if (this._musicCrowded(lean ? 120 : this._maxMusicVoices)) return;
    const ctx = this._ctx;
    const freq = midiToFreq(midi);
    const peak = 0.11 * force;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.6;
    // O fole abrindo clareia o timbre ao longo da nota.
    filter.frequency.setValueAtTime(950, time);
    filter.frequency.linearRampToValueAtTime(2100, time + Math.min(0.22, duration));
    filter.frequency.linearRampToValueAtTime(1300, time + duration);
    const gain = ctx.createGain();
    const attack = Math.min(0.06, duration * 0.35);
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(peak, time + attack);
    // Respiração do fole: cede um pouco e volta a empurrar.
    const mid = time + duration * 0.55;
    if (duration > 0.18) {
      gain.gain.linearRampToValueAtTime(peak * 0.78, mid);
      gain.gain.linearRampToValueAtTime(peak * 0.95, time + duration * 0.82);
    }
    // Sem salto de ganho (clique): desce em rampa até o fim da nota.
    gain.gain.linearRampToValueAtTime(peak * 0.9, time + Math.max(attack, duration - 0.045));
    gain.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    filter.connect(gain);
    gain.connect(this._musicBus);

    // Vibrato tardio, como o fole tremendo no fim da nota longa.
    let vibrato = null;
    if (duration > 0.3) {
      vibrato = ctx.createOscillator();
      vibrato.frequency.value = 5.2;
      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0, time);
      vibGain.gain.linearRampToValueAtTime(6, time + Math.min(duration, 0.45));
      vibrato.connect(vibGain);
      this._trackSource(vibrato, [vibGain], { music: true, gainNode: gain });
      vibrato.start(time);
      vibrato.stop(time + duration + 0.03);
      vibrato._gainNode = vibGain;
    }
    // `lean` (acordes da mão esquerda): duas palhetas, sem sopro —
    // mesmo timbre, metade dos nós, para não pesar no celular.
    const reeds = lean
      ? [
          [-7, 0.9, 1],
          [7, 0.9, 1],
        ]
      : [
          [-9, 0.85, 1],
          [0, 1, 1],
          [9, 0.85, 1],
          [4, 0.32, 2],
        ];
    for (const [detune, vol, mult] of reeds) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq * mult;
      osc.detune.value = detune;
      const reedGain = ctx.createGain();
      reedGain.gain.value = vol;
      osc.connect(reedGain);
      reedGain.connect(filter);
      if (vibrato) vibrato._gainNode.connect(osc.detune);
      this._trackSource(osc, [reedGain, filter, gain], { music: true, gainNode: gain });
      osc.start(time);
      osc.stop(time + duration + 0.03);
    }
    if (lean) return;
    // Sopro do fole: ruído filtrado bem baixinho acompanhando a nota.
    this._musicNoise(time, {
      type: 'bandpass',
      freq: Math.min(3200, freq * 3),
      q: 1.4,
      duration: Math.min(duration, 0.5),
      volume: 0.012 * force,
    });
  }

  /** Acorde da mão esquerda da sanfona (botões dos baixos). */
  _sanfonaChord(time, chord, duration, force) {
    for (const midi of chord) {
      this._sanfonaNote(time, midi - 12, duration, force * 0.55, { lean: true });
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
    this._trackSource(osc, [gain], { music: true, gainNode: gain });
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  _musicNoise(time, { type, freq, q = 0.8, duration, volume }) {
    if (this._musicCrowded(130)) return;
    const ctx = this._ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._whiteBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    // Ataque em rampa curta: começar no volume cheio estalava.
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._musicBus);
    this._trackSource(src, [filter, gain], { music: true, gainNode: gain });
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
    const priority = this._claimVoice(optional);
    if (priority < 0) return;
    volume *= this._voiceDuck();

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

    this._trackSource(src, [filter, gain, ...(saturate ? [lastNode] : [])], {
      priority,
      gainNode: gain,
    });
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
    const priority = this._claimVoice(optional);
    if (priority < 0) return;
    volume *= this._voiceDuck();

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

    this._trackSource(osc, [gain], { priority, gainNode: gain });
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
    const baseInterval =
      {
        volante: 45,
        bacamarte: 60,
        lacador: 50,
        cisterna: 70,
        arrependido: 35,
        sanfoneiro: 120,
        curandeira: 120,
      }[towerType] ?? 0;
    const minInterval = baseInterval * (1 + Math.max(0, this._gameSpeed - 1) * 0.42);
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
    // A horda chegou: batalha intensa; onda de chefe troca para a
    // trilha tensa (motivo grave martelado, andamento mais rápido).
    this.setMusicScene(isBoss ? 'boss' : 'battle', { intensity: 1 });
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

  /**
   * Vitória: floreio de sanfona subindo a escala até a tônica aguda,
   * com zabumba e triângulo marcando, e a trilha cai para a cena de
   * vitória. `flourishOnly` é para marcos do sem limites, onde a
   * batalha continua e a trilha não pode sair da onda.
   */
  playVictory({ flourishOnly = false } = {}) {
    if (!flourishOnly) this.setMusicScene('victory');
    // Chamadas repetidas (coop/sem limites) não empilham o floreio.
    const nowMs = performance.now();
    if (nowMs - this._lastPhraseAt < 900) return;
    this._lastPhraseAt = nowMs;
    if (!this.musicEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.03;
    const step = 0.085;
    MUSIC_FLOURISH_VICTORY.forEach((midi, i) => {
      const last = i === MUSIC_FLOURISH_VICTORY.length - 1;
      this._sanfonaNote(t0 + i * step, midi, last ? 0.85 : step * 1.7, last ? 1.15 : 0.85);
    });
    const hit = t0 + MUSIC_FLOURISH_VICTORY.length * step;
    this._zabumba(hit, 0.9);
    this._triangleHit(hit, 0.9, true);
    this._sanfonaChord(hit, [62, 66, 69], 0.8, 0.7);
  }

  /**
   * Derrota: frase melancólica da sanfona descendo devagar até a
   * tônica grave, e a trilha fica na cena lenta de derrota até o
   * jogador voltar ao acampamento ou tentar de novo.
   */
  playDefeat() {
    this.setMusicScene('defeat');
    const nowMs = performance.now();
    if (nowMs - this._lastPhraseAt < 900) return;
    this._lastPhraseAt = nowMs;
    if (!this.musicEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.05;
    MUSIC_PHRASE_DEFEAT.forEach((midi, i) => {
      const last = i === MUSIC_PHRASE_DEFEAT.length - 1;
      this._sanfonaNote(t0 + i * 0.34, midi, last ? 1.4 : 0.42, 0.8);
    });
    this._zabumba(t0, 0.35);
  }
}
