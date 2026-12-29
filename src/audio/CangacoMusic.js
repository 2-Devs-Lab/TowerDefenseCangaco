/**
 * Composição original de baião/xote para o Lampião Defense (issue #81).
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

/**
 * Variação da melodia principal (segunda volta do loop da batalha):
 * mesma harmonia, frase mais aguda e sincopada, para a sanfona não
 * repetir a mesma volta a partida inteira.
 */
export const MUSIC_MELODY_VARIATION = Object.freeze([
  [
    [0, 78, 2],
    [3, 76, 1],
    [4, 74, 2],
    [6, 72, 2],
    [8, 74, 3],
    [12, 78, 4],
  ],
  [
    [0, 76, 2],
    [3, 74, 1],
    [4, 71, 2],
    [6, 74, 2],
    [8, 76, 4],
    [12, 74, 4],
  ],
  [
    [0, 76, 3],
    [4, 74, 2],
    [6, 72, 2],
    [8, 71, 4],
    [12, 72, 4],
  ],
  [
    [0, 74, 2],
    [3, 76, 1],
    [4, 79, 3],
    [8, 76, 4],
    [12, 74, 4],
  ],
  [
    [0, 78, 2],
    [3, 81, 1],
    [4, 79, 2],
    [6, 78, 2],
    [8, 76, 4],
    [12, 74, 4],
  ],
  [
    [0, 74, 3],
    [4, 76, 2],
    [6, 78, 2],
    [8, 79, 4],
    [12, 76, 4],
  ],
  [
    [0, 72, 2],
    [3, 74, 1],
    [4, 76, 2],
    [6, 74, 2],
    [8, 72, 3],
    [12, 71, 4],
  ],
  [
    [0, 74, 4],
    [4, 72, 2],
    [6, 71, 2],
    [8, 74, 8],
  ],
]);

/**
 * Tema do acampamento: xote preguiçoso de fogueira, notas longas e
 * espaçadas para a sanfona "respirar" o fole entre uma frase e outra.
 */
export const MUSIC_MELODY_CAMP = Object.freeze([
  [
    [0, 74, 6],
    [8, 72, 4],
    [12, 71, 4],
  ],
  [
    [0, 69, 6],
    [8, 71, 8],
  ],
  [
    [0, 72, 6],
    [8, 71, 4],
    [12, 69, 4],
  ],
  [
    [0, 71, 6],
    [8, 74, 8],
  ],
  [
    [0, 74, 6],
    [8, 76, 4],
    [12, 74, 4],
  ],
  [
    [0, 72, 6],
    [8, 71, 8],
  ],
  [
    [0, 69, 4],
    [6, 71, 4],
    [12, 72, 4],
  ],
  [[0, 74, 12]],
]);

/**
 * Tema de chefe: motivo curto e repetido no registro grave da sanfona,
 * com o Dó natural (♭VII) martelando — tensão sem sair do modo.
 */
export const MUSIC_MELODY_BOSS = Object.freeze([
  [
    [0, 62, 2],
    [3, 62, 1],
    [4, 66, 2],
    [6, 62, 2],
    [8, 60, 3],
    [12, 62, 4],
  ],
  [
    [0, 62, 2],
    [3, 62, 1],
    [4, 67, 2],
    [6, 66, 2],
    [8, 64, 4],
    [12, 62, 4],
  ],
  [
    [0, 60, 2],
    [3, 60, 1],
    [4, 64, 2],
    [6, 60, 2],
    [8, 59, 3],
    [12, 60, 4],
  ],
  [
    [0, 59, 2],
    [3, 62, 1],
    [4, 67, 3],
    [8, 66, 4],
    [12, 64, 4],
  ],
  [
    [0, 62, 2],
    [3, 62, 1],
    [4, 66, 2],
    [6, 62, 2],
    [8, 60, 3],
    [12, 62, 4],
  ],
  [
    [0, 62, 2],
    [3, 66, 1],
    [4, 69, 3],
    [8, 67, 4],
    [12, 66, 4],
  ],
  [
    [0, 60, 2],
    [3, 64, 1],
    [4, 67, 2],
    [6, 64, 2],
    [8, 62, 3],
    [11, 60, 2],
    [13, 59, 3],
  ],
  [
    [0, 57, 4],
    [4, 59, 4],
    [8, 62, 8],
  ],
]);

/**
 * Camada do Sanfoneiro em campo: contracanto em terças/sextas abaixo da
 * melodia principal, entrando só quando há um Sanfoneiro colocado —
 * é ele "tocando junto" com a trilha.
 */
export const MUSIC_MELODY_SANFONEIRO = Object.freeze([
  [
    [2, 69, 2],
    [6, 71, 2],
    [10, 74, 2],
    [14, 72, 2],
  ],
  [
    [2, 67, 2],
    [6, 69, 2],
    [10, 71, 2],
    [14, 69, 2],
  ],
  [
    [2, 67, 2],
    [6, 69, 2],
    [10, 72, 2],
    [14, 71, 2],
  ],
  [
    [2, 67, 2],
    [6, 71, 2],
    [10, 74, 2],
    [14, 72, 2],
  ],
  [
    [2, 69, 2],
    [6, 71, 2],
    [10, 74, 2],
    [14, 76, 2],
  ],
  [
    [2, 74, 2],
    [6, 72, 2],
    [10, 71, 2],
    [14, 69, 2],
  ],
  [
    [2, 67, 2],
    [6, 69, 2],
    [10, 71, 2],
    [14, 67, 2],
  ],
  [
    [2, 66, 2],
    [6, 67, 2],
    [10, 69, 6],
  ],
]);

/** Floreio de vitória: subida rápida da escala até a tônica aguda. */
export const MUSIC_FLOURISH_VICTORY = Object.freeze([62, 66, 69, 71, 72, 74, 76, 78, 81]);

/** Frase de derrota: descida lenta e espaçada até a tônica grave. */
export const MUSIC_PHRASE_DEFEAT = Object.freeze([74, 72, 71, 69, 66, 62]);

/**
 * Trilhas por momento do jogo. A sanfona é protagonista em todas;
 * muda o andamento, a intensidade da percussão e qual melodia ela canta.
 * `melody` aponta para a frase de 8 compassos da cena.
 */
export const MUSIC_SCENES = Object.freeze({
  camp: Object.freeze({
    label: 'Acampamento',
    bpm: 104,
    intensity: 0.32,
    melody: 'camp',
    sanfonaForce: 0.85,
    percussion: 0.35,
  }),
  battle: Object.freeze({
    label: 'Batalha',
    bpm: MUSIC_TEMPO_BPM,
    intensity: 0.72,
    melody: 'main',
    sanfonaForce: 1,
    percussion: 1,
  }),
  boss: Object.freeze({
    label: 'Chefe',
    bpm: 146,
    intensity: 1,
    melody: 'boss',
    sanfonaForce: 1.1,
    percussion: 1.15,
  }),
  victory: Object.freeze({
    label: 'Vitória',
    bpm: 132,
    intensity: 0.5,
    melody: 'variation',
    sanfonaForce: 1,
    percussion: 0.7,
  }),
  defeat: Object.freeze({
    label: 'Derrota',
    bpm: 76,
    intensity: 0.18,
    melody: 'camp',
    sanfonaForce: 0.7,
    percussion: 0.15,
  }),
});

export const MUSIC_MELODIES = Object.freeze({
  main: MUSIC_MELODY,
  variation: MUSIC_MELODY_VARIATION,
  camp: MUSIC_MELODY_CAMP,
  boss: MUSIC_MELODY_BOSS,
  sanfoneiro: MUSIC_MELODY_SANFONEIRO,
});

/** Resolve o nome da cena; nome desconhecido cai no acampamento. */
export function resolveMusicScene(name) {
  return MUSIC_SCENES[name] ? name : 'camp';
}
