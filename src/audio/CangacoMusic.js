/**
 * Composição original de baião/xote para o Volante do Sertão (issue #81).
 *
 * Tema instrumental criado para o jogo, sem nenhuma melodia de terceiros:
 * modo mixolídio de Ré (Ré Mi Fá# Sol Lá Si Dó), o som "nordestino" da
 * sétima menor, sobre a progressão I – ♭VII – IV típica do forró pé de serra.
 * A partitura é dado puro (testável em Node); quem toca é o SoundManager,
 * sintetizando zabumba, triângulo, viola, sanfona e baixo via WebAudio.
 */

// 138 BPM em semicolcheias: passo = 60 / 138 / 4 ≈ 0,109s; compasso ≈ 1,74s.
export const MUSIC_TEMPO_BPM = 138;
export const MUSIC_STEPS_PER_BAR = 16;

/** Frequência de uma nota MIDI (A4 = 69 = 440 Hz). */
export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Ré mixolídio: classes de altura permitidas (Ré=2 ... Dó=0).
export const D_MIXOLYDIAN_PITCH_CLASSES = Object.freeze([2, 4, 6, 7, 9, 11, 0]);

/**
 * Progressão de 8 compassos: Ré | Ré | Dó | Sol | Ré | Ré | Dó Sol | Ré.
 * `root` é o baixo (MIDI), `chord` são as notas do acorde para viola/sanfona.
 */
export const MUSIC_PROGRESSION = Object.freeze([
  { name: 'D', root: 38, chord: [62, 66, 69] },
  { name: 'D', root: 38, chord: [62, 66, 69] },
  { name: 'C', root: 36, chord: [60, 64, 67] },
  { name: 'G', root: 43, chord: [59, 62, 67] },
  { name: 'D', root: 38, chord: [62, 66, 69] },
  { name: 'D', root: 38, chord: [62, 66, 69] },
  { name: 'C', root: 36, chord: [60, 64, 67] },
  { name: 'D', root: 38, chord: [62, 66, 69] },
]);

/**
 * Melodia original da sanfona, um item por compasso: [passo, nota MIDI, duração em passos].
 * Frase de pergunta e resposta com o Dó natural (♭VII) como marca do modo.
 */
export const MUSIC_MELODY = Object.freeze([
  [
    [0, 74, 3],
    [4, 72, 2],
    [6, 74, 2],
    [8, 78, 4],
    [12, 76, 4],
  ],
  [
    [0, 74, 3],
    [4, 71, 2],
    [6, 69, 2],
    [8, 71, 4],
    [12, 74, 4],
  ],
  [
    [0, 72, 3],
    [4, 71, 2],
    [6, 72, 2],
    [8, 76, 4],
    [12, 74, 4],
  ],
  [
    [0, 71, 3],
    [4, 74, 2],
    [6, 76, 2],
    [8, 79, 4],
    [12, 76, 4],
  ],
  [
    [0, 74, 3],
    [4, 72, 2],
    [6, 74, 2],
    [8, 78, 4],
    [12, 81, 4],
  ],
  [
    [0, 79, 3],
    [4, 78, 2],
    [6, 76, 2],
    [8, 74, 4],
    [12, 71, 4],
  ],
  [
    [0, 72, 3],
    [4, 74, 2],
    [6, 76, 2],
    [8, 74, 3],
    [11, 72, 2],
    [13, 71, 3],
  ],
  [
    [0, 69, 4],
    [4, 71, 4],
    [8, 74, 8],
  ],
]);

/**
 * Padrões rítmicos por passo (16 semicolcheias), intensidade 0..1.
 * Zabumba do baião: grave marcado no tempo e na síncope; triângulo
 * alternando batida fechada/aberta; viola dedilhando o acorde; baixo
 * marcando raiz e quinta.
 */
export const MUSIC_PATTERNS = Object.freeze({
  // [passo, força] — o "tum" grave e o tapa de pele da zabumba.
  zabumba: Object.freeze([
    [0, 1],
    [3, 0.55],
    [6, 0.8],
    [8, 0.9],
    [11, 0.55],
    [14, 0.75],
  ]),
  zabumbaSlap: Object.freeze([
    [4, 0.5],
    [12, 0.6],
  ]),
  // Triângulo: semicolcheias com acento no contratempo.
  triangle: Object.freeze([
    [0, 0.35],
    [2, 0.8],
    [4, 0.35],
    [6, 0.8],
    [8, 0.35],
    [10, 0.8],
    [12, 0.35],
    [14, 0.9],
  ]),
  // Viola: dedilhado em colcheias sobre as notas do acorde (índices).
  viola: Object.freeze([
    [0, 0],
    [2, 1],
    [4, 2],
    [6, 1],
    [8, 0],
    [10, 2],
    [12, 1],
    [14, 2],
  ]),
  // Baixo: raiz no tempo, quinta na síncope (deslocamento em semitons).
  bass: Object.freeze([
    [0, 0],
    [6, 7],
    [8, 0],
    [14, 7],
  ]),
});
