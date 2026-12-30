import assert from 'node:assert/strict';
import {
  D_MIXOLYDIAN_PITCH_CLASSES,
  MUSIC_FLOURISH_VICTORY,
  MUSIC_MELODIES,
  MUSIC_MELODY,
  MUSIC_PATTERNS,
  MUSIC_PHRASE_DEFEAT,
  MUSIC_PROGRESSION,
  MUSIC_SCENES,
  MUSIC_STEPS_PER_BAR,
  MUSIC_TEMPO_BPM,
  midiToFreq,
  resolveMusicScene,
} from '../src/audio/CangacoMusic.js';
import { SoundManager } from '../src/audio/SoundManager.js';
import { sanitizeSettings } from '../server/security.mjs';

/**
 * Música de cangaço e tiros realistas (issue #81): a composição é original
 * em Ré mixolídio, os padrões cabem no compasso e o SoundManager respeita
 * mute/música desligada sem depender de navegador para não quebrar.
 */

// Composição: 8 compassos, melodia inteira dentro do modo nordestino.
assert.equal(MUSIC_PROGRESSION.length, 8);
assert.equal(MUSIC_MELODY.length, 8);
assert.ok(MUSIC_TEMPO_BPM >= 110 && MUSIC_TEMPO_BPM <= 160, 'Andamento de baião/xote');
const inMode = (midi) => D_MIXOLYDIAN_PITCH_CLASSES.includes(((midi % 12) + 12) % 12);
for (const bar of MUSIC_MELODY) {
  assert.ok(bar.length >= 3, 'Cada compasso tem frase de sanfona');
  for (const [step, midi, dur] of bar) {
    assert.ok(step >= 0 && step < MUSIC_STEPS_PER_BAR, 'Passo dentro do compasso');
    assert.ok(dur > 0 && step + dur <= MUSIC_STEPS_PER_BAR + 4, 'Duração sã');
    assert.ok(inMode(midi), `Nota ${midi} dentro de Ré mixolídio`);
  }
}
for (const { root, chord } of MUSIC_PROGRESSION) {
  assert.ok(inMode(root), 'Baixo dentro do modo');
  for (const note of chord) assert.ok(inMode(note), 'Acorde dentro do modo');
}
for (const pattern of Object.values(MUSIC_PATTERNS)) {
  for (const [step] of pattern) {
    assert.ok(step >= 0 && step < MUSIC_STEPS_PER_BAR, 'Padrão rítmico dentro do compasso');
  }
}
// Todas as frases novas (variação, acampamento, chefe, contracanto do
// Sanfoneiro) são originais, têm 8 compassos e ficam no modo.
for (const [name, melody] of Object.entries(MUSIC_MELODIES)) {
  assert.equal(melody.length, 8, `Frase ${name} com 8 compassos`);
  for (const bar of melody) {
    assert.ok(bar.length >= 1, `Frase ${name} canta em todo compasso`);
    for (const [step, midi, dur] of bar) {
      assert.ok(step >= 0 && step < MUSIC_STEPS_PER_BAR, `Passo de ${name} no compasso`);
      assert.ok(dur > 0, `Duração de ${name} sã`);
      assert.ok(inMode(midi), `Nota ${midi} de ${name} dentro de Ré mixolídio`);
    }
  }
}
for (const midi of [...MUSIC_FLOURISH_VICTORY, ...MUSIC_PHRASE_DEFEAT]) {
  assert.ok(inMode(midi), 'Floreio/frase dentro do modo');
}
assert.ok(
  MUSIC_FLOURISH_VICTORY[MUSIC_FLOURISH_VICTORY.length - 1] > MUSIC_FLOURISH_VICTORY[0],
  'Floreio de vitória sobe'
);
assert.ok(
  MUSIC_PHRASE_DEFEAT[MUSIC_PHRASE_DEFEAT.length - 1] < MUSIC_PHRASE_DEFEAT[0],
  'Frase de derrota desce'
);

// Trilhas por momento: sanfona protagonista em todas, chefe mais rápido
// e intenso que a batalha, derrota a mais lenta e calma.
assert.deepEqual(Object.keys(MUSIC_SCENES).sort(), ['battle', 'boss', 'camp', 'defeat', 'victory']);
for (const scene of Object.values(MUSIC_SCENES)) {
  assert.ok(MUSIC_MELODIES[scene.melody], 'Cena aponta para frase existente');
  assert.ok(scene.sanfonaForce >= 0.7, 'Sanfona protagonista na cena');
  assert.ok(scene.bpm >= 60 && scene.bpm <= 160, 'Andamento são');
}
assert.ok(MUSIC_SCENES.boss.bpm > MUSIC_SCENES.battle.bpm, 'Chefe acelera');
assert.ok(MUSIC_SCENES.boss.intensity > MUSIC_SCENES.battle.intensity, 'Chefe tensiona');
assert.ok(MUSIC_SCENES.camp.bpm < MUSIC_SCENES.battle.bpm, 'Acampamento é xote calmo');
assert.ok(MUSIC_SCENES.defeat.bpm < MUSIC_SCENES.camp.bpm, 'Derrota é a mais lenta');
assert.equal(resolveMusicScene('boss'), 'boss');
assert.equal(resolveMusicScene('desconhecida'), 'camp');
assert.ok(Math.abs(midiToFreq(69) - 440) < 0.001);
assert.ok(Math.abs(midiToFreq(62) - 293.66) < 0.1, 'Ré4 ≈ 293,66 Hz');

// SoundManager sem navegador (Node): nada quebra, mute e música são respeitados.
const sm = new SoundManager(false, true);
assert.equal(sm.musicEnabled, true);
assert.equal(sm.startMusic(), false, 'Sem AudioContext, música não finge tocar');
sm.setMusicIntensity(5);
assert.equal(sm._musicIntensityTarget, 1, 'Intensidade tem teto');
sm.setMusicIntensity(-2);
assert.equal(sm._musicIntensityTarget, 0, 'Intensidade tem piso');
for (const type of ['volante', 'bacamarte', 'lacador', 'canhao', 'luneta', 'cisterna']) {
  sm.playShoot(type); // não pode lançar sem window/AudioContext
}
sm.playWaveStart(true);
sm.playVictory();
sm.playDefeat();
assert.equal(sm.toggleMusic(), false);
assert.equal(sm.toggleMusic(), true);
// Cenas e camada do Sanfoneiro sem navegador: estado muda sem quebrar.
sm.setMusicScene('camp');
assert.equal(sm.musicScene, 'camp', 'Acampamento é a cena inicial/do menu');
sm.setMusicScene('battle', { intensity: 0.55 });
assert.equal(sm.musicScene, 'battle');
assert.equal(sm._musicIntensityTarget, 0.55);
sm.playWaveStart(true);
assert.equal(sm.musicScene, 'boss', 'Onda de chefe tensiona a trilha');
sm.playWaveStart(false);
assert.equal(sm.musicScene, 'battle', 'Onda comum volta para a batalha');
sm.playVictory({ flourishOnly: true });
assert.equal(sm.musicScene, 'battle', 'Marco do sem limites não sai da batalha');
sm.playVictory();
assert.equal(sm.musicScene, 'victory');
sm.playDefeat();
assert.equal(sm.musicScene, 'defeat');
sm.setMusicScene('inventada');
assert.equal(sm.musicScene, 'camp', 'Cena desconhecida cai no acampamento');
assert.equal(sm.setSanfoneiroLayer(0), 0);
assert.equal(sm.setSanfoneiroLayer(1), 1, 'Sanfoneiro em campo entra na trilha');
assert.equal(sm.setSanfoneiroLayer(5), 1, 'Vários sanfoneiros não empilham volume');
assert.equal(sm.setSanfoneiroLayer(-1), 0);
sm.setMuted(true);
assert.equal(sm.muted, true);
assert.equal(sm._musicTimer, null, 'Mute para a música');
sm.playShoot('canhao');
sm.setMuted(false);

// Preferência de música sincroniza na nuvem com padrão ligado.
assert.equal(sanitizeSettings({}).music, true);
assert.equal(sanitizeSettings({ music: false }).music, false);
assert.equal(sanitizeSettings({ music: 'sim' }).music, true);

// --- Regressão "som bugando" (pós-sanfona): grafo que só crescia,
// agendador disparando notas atrasadas e tiros sem teto de vozes.
// Contexto falso mínimo para exercitar o SoundManager como no navegador.
class FakeParam {
  constructor(value = 0) {
    this.value = value;
  }
  setValueAtTime(v) {
    this.value = v;
  }
  linearRampToValueAtTime(v) {
    this.value = v;
  }
  exponentialRampToValueAtTime(v) {
    this.value = v;
  }
  setTargetAtTime(v) {
    this.value = v;
  }
  cancelScheduledValues() {}
}
class FakeNode {
  constructor(ctx) {
    this.ctx = ctx;
    this.disconnects = 0;
    ctx.nodes.push(this);
  }
  connect() {}
  disconnect() {
    this.disconnects += 1;
  }
}
class FakeSource extends FakeNode {
  constructor(ctx) {
    super(ctx);
    this.frequency = new FakeParam(440);
    this.detune = new FakeParam(0);
    this.onended = null;
    this.stopped = false;
    ctx.sources.push(this);
  }
  start() {}
  stop() {
    this.stopped = true;
  }
  end() {
    this.onended?.();
  }
}
class FakeCtx {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.state = 'running';
    this.destination = {};
    this.nodes = [];
    this.sources = [];
    FakeCtx.last = this;
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  createDynamicsCompressor() {
    const n = new FakeNode(this);
    n.threshold = new FakeParam();
    n.knee = new FakeParam();
    n.ratio = new FakeParam();
    n.attack = new FakeParam();
    n.release = new FakeParam();
    return n;
  }
  createGain() {
    const n = new FakeNode(this);
    n.gain = new FakeParam(1);
    return n;
  }
  createDelay() {
    const n = new FakeNode(this);
    n.delayTime = new FakeParam();
    return n;
  }
  createBiquadFilter() {
    const n = new FakeNode(this);
    n.frequency = new FakeParam();
    n.Q = new FakeParam();
    n.type = '';
    return n;
  }
  createBuffer(channels, length) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createWaveShaper() {
    return new FakeNode(this);
  }
  createOscillator() {
    return new FakeSource(this);
  }
  createBufferSource() {
    return new FakeSource(this);
  }
}
globalThis.window = {
  AudioContext: FakeCtx,
  addEventListener() {},
  removeEventListener() {},
};
const endAll = (ctx) => {
  for (const src of [...ctx.sources]) src.end();
};

const sm2 = new SoundManager(false, true);
assert.equal(sm2.startMusic(), true, 'Música começa com contexto');
const ctx2 = FakeCtx.last;
assert.equal(sm2.startMusic(), false, 'Segundo start não empilha agendador');
assert.ok(sm2._musicVoices.size > 0, 'Notas registradas para limpeza');
// Trocas repetidas de cena/menu/batalha: um agendador, cena final vence.
for (let i = 0; i < 30; i += 1) {
  sm2.setMusicScene(i % 2 ? 'camp' : 'battle');
  sm2.setSanfoneiroLayer(i % 3);
  sm2.startMusic();
}
sm2.setMusicScene('boss');
ctx2.currentTime += 2;
sm2._scheduleMusic();
assert.equal(sm2.musicScene, 'boss', 'Última cena vence sem sobreposição');
// Aba oculta por 10 min: voltar não dispara minutos de notas atrasadas.
const sourcesBefore = ctx2.sources.length;
ctx2.currentTime += 600;
sm2._scheduleMusic();
assert.ok(
  ctx2.sources.length - sourcesBefore < 80,
  'Ressincroniza em vez de agendar o atraso inteiro'
);
assert.ok(sm2._musicNextTime > ctx2.currentTime - 0.25, 'Relógio da música ressincronizado');
// Limpeza: terminar as fontes esvazia o registro e desconecta os nós.
endAll(ctx2);
assert.equal(sm2._musicVoices.size, 0, 'Nós da música liberados no fim das notas');
assert.ok(
  ctx2.nodes.some((n) => n.disconnects > 0),
  'Cadeias desconectadas'
);
// Parar silencia o agendado; religar não sobrepõe a trilha antiga.
ctx2.currentTime += 1;
sm2._scheduleMusic();
assert.ok(sm2._musicVoices.size > 0);
sm2.stopMusic();
assert.equal(sm2._musicTimer, null);
assert.ok(
  [...sm2._musicVoices].every((e) => e.src.stopped),
  'Stop silencia notas já agendadas'
);
endAll(ctx2);
assert.equal(sm2._musicVoices.size, 0);
assert.equal(sm2.startMusic(), true, 'Religa depois de parar');
sm2.stopMusic();
endAll(ctx2);

// Muitos tiros: teto de vozes vale para todas as camadas, não só detalhe.
for (let i = 0; i < 200; i += 1) {
  sm2._playNoise({ duration: 0.2, volume: 0.3, optional: i % 3 === 0 });
  sm2._playTone({ duration: 0.2, volume: 0.2 });
}
assert.ok(sm2._voices.size <= sm2._maxVoices + 4, 'Teto de vozes de efeito respeitado');
assert.ok(sm2._voiceDuck() < 0.6, 'Ganho recua com a horda de tiros');
endAll(ctx2);
assert.equal(sm2._voices.size, 0, 'Vozes de efeito liberadas');
assert.equal(sm2._activeVoices, 0);
// Contexto interrompido (iOS) tenta retomar ao tocar.
ctx2.state = 'interrupted';
sm2.playUiClick();
assert.equal(ctx2.state, 'running', 'Recupera de interrupted');
endAll(ctx2);
delete globalThis.window;

console.log(
  '✓ Áudio validado: sanfona protagonista em Ré mixolídio com trilhas por momento ' +
    '(acampamento/batalha/chefe/vitória/derrota), contracanto do Sanfoneiro, ' +
    'tiros por torre sem quebrar fora do navegador, mute/música respeitados e ' +
    'regressão do som bugando coberta (limpeza de nós, ressincronização ' +
    'pós-aba-oculta, um agendador e teto de vozes).'
);
