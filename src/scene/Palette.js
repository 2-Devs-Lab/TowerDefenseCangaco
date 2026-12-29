/**
 * Paleta fechada do sertão — fonte única de cor do Lampião Defense.
 * Estilo cartoon saturado (referência de vídeo do Ramon): cores chapadas
 * e vivas repetidas em mapa, bonecos e interface, contorno escuro grosso
 * e leitura instantânea, sem copiar arte de nenhum jogo.
 *
 * Regras:
 * - Toda cor "de marca" nasce aqui: mapa, personagens, mobs, UI e
 *   acampamento leem estes tokens (número p/ Three.js, string p/ CSS).
 * - Neutros quentes (areia, couro, nanquim) seguram o fundo; os acentos
 *   saturados identificam arquétipo/estado à primeira vista.
 * - Texto sobre pergaminho usa `ink`; texto sobre acento usa `cream`.
 */

export const PALETTE = Object.freeze({
  // Neutros quentes
  ink: 0x241105, // contorno grosso e texto principal
  inkSoft: 0x4a2c12,
  leather: 0xa8641e, // couro / madeira média
  leatherDark: 0x6b3d12,
  wood: 0xc47e2e,
  sand: 0xe6d3a3, // caminho de pedra claro
  sandLight: 0xfaf0d2, // miolo do caminho / destaques
  parchment: 0xfff3d6, // painéis da UI
  parchmentMid: 0xffe3a1,
  cream: 0xfffaf0, // texto sobre acento
  stone: 0xb8a888,
  stoneDark: 0x7d6a4e,

  // Acentos saturados (identidade e estados)
  gold: 0xffa812, // réis, Lampião, recompensa
  goldBright: 0xffcf1f,
  terracotta: 0xf0441e, // perigo, bacamarte, dano
  red: 0xe01e1e, // vidas, chefes
  orange: 0xff7a00,
  cactus: 0x2fbf2f, // verde vivo: sucesso, curandeira, botão JOGAR
  cactusDark: 0x1e8a1e,
  teal: 0x00c2b8, // laçador / água
  sky: 0x1e9ef0, // luneta / informação
  purple: 0x9b30f0, // canhão / especial
  pink: 0xff4f9a, // sanfona / flores
  magenta: 0xe01e6e,

  // Ambiente
  skyWarm: 0x6fd3f2, // céu cartoon saturado
  fogWarm: 0xbdeaf7,
  sun: 0xfff1cf,
  hemiSky: 0xfff6dc,
  hemiGround: 0xc47e2e,
  dust: 0xf4deb0,
});

/** Cor de identidade de cada personagem (aura, lenço, cartão no roster). */
export const ARCHETYPE_COLORS = Object.freeze({
  volante: PALETTE.gold,
  bacamarte: PALETTE.terracotta,
  lacador: PALETTE.teal,
  canhao: PALETTE.purple,
  luneta: PALETTE.sky,
  cisterna: 0x00d0e0,
  arrependido: PALETTE.orange,
  sanfoneiro: PALETTE.pink,
  curandeira: 0x4fe04f,
  lampiao: PALETTE.goldBright,
});

/** Lenço/identidade dos mobs: quentes e ameaçadores, fora da paleta dos heróis. */
export const ENEMY_COLORS = Object.freeze({
  cabra: PALETTE.terracotta,
  coiteiro: 0x6fbf1e,
  rifle: PALETTE.orange,
  chefe_bando: PALETTE.red,
  chefe_regiao: PALETTE.goldBright,
  carro_boi: PALETTE.red,
});

/** Estados de leitura rápida (vida, escudo, sucesso, erro). */
export const STATE_COLORS = Object.freeze({
  hpGood: 0x2fe02f,
  hpMid: PALETTE.gold,
  hpLow: 0xff2a1e,
  shield: PALETTE.goldBright,
  success: PALETTE.cactus,
  danger: PALETTE.red,
});

/** Tokens do estilo cartoon: contorno grosso e sombra suave. */
export const CARTOON_STYLE = Object.freeze({
  outlineScale: 1.55, // multiplica a espessura pedida de cada peça
  outlineDefault: 0.058, // contorno padrão de peça grande
  contactShadowOpacity: 0.3,
});

/** Converte um token numérico em string CSS `#rrggbb`. */
export function cssColor(hex) {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/** Luminância relativa (WCAG) de uma cor 0xRRGGBB, 0..1. */
export function relativeLuminance(hex) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = channel((hex >> 16) & 0xff);
  const g = channel((hex >> 8) & 0xff);
  const b = channel(hex & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste WCAG entre duas cores (1..21). */
export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}
