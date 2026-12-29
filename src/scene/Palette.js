/**
 * Paleta fechada do sertão (issue #95) — fonte única de cor do Lampião
 * Defense. Inspirada nos princípios de harmonia de tower defenses
 * cartoon (poucas cores vivas repetidas em mapa, bonecos e interface),
 * sem copiar arte de nenhum jogo.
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
  ink: 0x2b1a10, // contorno e texto principal
  inkSoft: 0x4a3220,
  leather: 0x8a5a30, // couro / madeira média
  leatherDark: 0x5a3a1e,
  wood: 0xa9743f,
  sand: 0xe8c98a, // caminho claro
  sandLight: 0xf6e3b4, // miolo do caminho / destaques
  parchment: 0xf7ead0, // painéis da UI
  parchmentMid: 0xeed9ae,
  cream: 0xfffaf0, // texto sobre acento
  stone: 0x9a8a76,
  stoneDark: 0x6e5f4e,

  // Acentos saturados (identidade e estados)
  gold: 0xf2b33d, // réis, Lampião, recompensa
  goldBright: 0xffd23f,
  terracotta: 0xd94f30, // perigo, bacamarte, dano
  red: 0xc92c28, // vidas, chefes
  orange: 0xf07f2e,
  cactus: 0x4da33a, // verde vivo: sucesso, curandeira
  cactusDark: 0x2f6e1e,
  teal: 0x1fb6a6, // laçador / água
  sky: 0x35a7e8, // luneta / informação
  purple: 0x9b4de8, // canhão / especial
  pink: 0xef6fa5, // sanfona / flores
  magenta: 0xc23a6b,

  // Ambiente
  skyWarm: 0xf2c078, // fundo da cena
  fogWarm: 0xecc088,
  sun: 0xfff1cf,
  hemiSky: 0xfff6dc,
  hemiGround: 0xa9743f,
  dust: 0xf4deb0,
});

/** Cor de identidade de cada personagem (aura, lenço, cartão no roster). */
export const ARCHETYPE_COLORS = Object.freeze({
  volante: PALETTE.gold,
  bacamarte: PALETTE.terracotta,
  lacador: PALETTE.teal,
  canhao: PALETTE.purple,
  luneta: PALETTE.sky,
  cisterna: 0x25c2c9,
  arrependido: PALETTE.orange,
  sanfoneiro: PALETTE.pink,
  curandeira: 0x63c74d,
  lampiao: PALETTE.goldBright,
});

/** Lenço/identidade dos mobs: quentes e ameaçadores, fora da paleta dos heróis. */
export const ENEMY_COLORS = Object.freeze({
  cabra: PALETTE.terracotta,
  coiteiro: 0x7a9a3a,
  rifle: PALETTE.orange,
  chefe_bando: PALETTE.red,
  chefe_regiao: PALETTE.goldBright,
  carro_boi: PALETTE.red,
});

/** Estados de leitura rápida (vida, escudo, sucesso, erro). */
export const STATE_COLORS = Object.freeze({
  hpGood: 0x58c94e,
  hpMid: PALETTE.gold,
  hpLow: 0xe04030,
  shield: PALETTE.goldBright,
  success: PALETTE.cactus,
  danger: PALETTE.red,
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
