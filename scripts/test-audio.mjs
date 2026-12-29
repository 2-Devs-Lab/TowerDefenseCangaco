import assert from 'node:assert/strict';
import {
  D_MIXOLYDIAN_PITCH_CLASSES,
  MUSIC_MELODY,
  MUSIC_PATTERNS,
  MUSIC_PROGRESSION,
  MUSIC_STEPS_PER_BAR,
  MUSIC_TEMPO_BPM,
  midiToFreq,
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
sm.setMuted(true);
assert.equal(sm.muted, true);
assert.equal(sm._musicTimer, null, 'Mute para a música');
sm.playShoot('canhao');
sm.setMuted(false);

// Preferência de música sincroniza na nuvem com padrão ligado.
assert.equal(sanitizeSettings({}).music, true);
assert.equal(sanitizeSettings({ music: false }).music, false);
assert.equal(sanitizeSettings({ music: 'sim' }).music, true);

console.log(
  '✓ Áudio validado: baião original em Ré mixolídio (8 compassos), padrões no compasso, ' +
    'tiros por torre sem quebrar fora do navegador e mute/música respeitados.'
);
