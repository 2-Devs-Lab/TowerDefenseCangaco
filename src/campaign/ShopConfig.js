import { TOWER_LIST } from '../entities/Tower.js';

/**
 * Configuração da Armaria / Loja Permanente do Sertão (EPIC-10).
 * Créditos permanentes são ganhos ao vencer fases e conquistar novas estrelas,
 * liberando Nível 3, Especializações (Nível 4), Sobrecarga (★1..★5) e bônus da Vila.
 */

export const TOWER_SHOP_TIERS = Object.freeze({
  volante: [
    {
      key: 'lvl3',
      title: 'Carabina Nível 3',
      desc: 'Libera evolução para Nível 3 do Atirador em todas as fases.',
      cost: 65,
      requires: null,
    },
    {
      key: 'spec',
      title: 'Especializações (Nível 4)',
      desc: 'Libera Olho de Gavião e Rajada de Repetição.',
      cost: 150,
      requires: 'lvl3',
    },
    {
      key: 'overcharge',
      title: 'Patentes de Sobrecarga (★1–★5)',
      desc: 'Libera sobrecarga escalável para ondas avançadas (40–100).',
      cost: 260,
      requires: 'spec',
    },
  ],
  bacamarte: [
    {
      key: 'lvl3',
      title: 'Morteiro Nível 3',
      desc: 'Libera evolução para Nível 3 do Bacamarteiro.',
      cost: 80,
      requires: null,
    },
    {
      key: 'spec',
      title: 'Especializações (Nível 4)',
      desc: 'Libera Pólvora Brava e Brasa Viva.',
      cost: 175,
      requires: 'lvl3',
    },
    {
      key: 'overcharge',
      title: 'Patentes de Sobrecarga (★1–★5)',
      desc: 'Libera sobrecarga explosiva para níveis tardios.',
      cost: 290,
      requires: 'spec',
    },
  ],
  lacador: [
    {
      key: 'lvl3',
      title: 'Cerca de Espinhos Nível 3',
      desc: 'Libera evolução para Nível 3 do Laçador.',
      cost: 70,
      requires: null,
    },
    {
      key: 'spec',
      title: 'Especializações (Nível 4)',
      desc: 'Libera Espinho de Mandacaru e Rede de Laço.',
      cost: 155,
      requires: 'lvl3',
    },
    {
      key: 'overcharge',
      title: 'Patentes de Sobrecarga (★1–★5)',
      desc: 'Libera sobrecarga de controle para chefes tardios.',
      cost: 265,
      requires: 'spec',
    },
  ],
  canhao: [
    {
      key: 'lvl3',
      title: 'Canhão Pesado Nível 3',
      desc: 'Libera evolução para Nível 3 do Canhão do Sertão.',
      cost: 95,
      requires: null,
    },
    {
      key: 'spec',
      title: 'Especializações (Nível 4)',
      desc: 'Libera Tiro Quebra-Couro e Foguetão de Cordel.',
      cost: 200,
      requires: 'lvl3',
    },
    {
      key: 'overcharge',
      title: 'Patentes de Sobrecarga (★1–★5)',
      desc: 'Libera sobrecarga anti-chefe até o nível 100.',
      cost: 320,
      requires: 'spec',
    },
  ],
  luneta: [
    {
      key: 'lvl3',
      title: 'Luneta Nível 3',
      desc: 'Libera evolução para Nível 3 da Carabina de Luneta.',
      cost: 110,
      requires: null,
    },
    {
      key: 'spec',
      title: 'Especializações (Nível 4)',
      desc: 'Libera Tiro Certeiro e Olho no Horizonte.',
      cost: 220,
      requires: 'lvl3',
    },
    {
      key: 'overcharge',
      title: 'Patentes de Sobrecarga (★1–★5)',
      desc: 'Libera sobrecarga de precisão para o fim da campanha.',
      cost: 340,
      requires: 'spec',
    },
  ],
  cisterna: [
    {
      key: 'lvl3',
      title: 'Cisterna Nível 3',
      desc: 'Libera evolução para Nível 3 da Cisterna do Beato.',
      cost: 95,
      requires: null,
    },
    {
      key: 'spec',
      title: 'Especializações (Nível 4)',
      desc: 'Libera Enxurrada e Poço Fundo.',
      cost: 200,
      requires: 'lvl3',
    },
    {
      key: 'overcharge',
      title: 'Patentes de Sobrecarga (★1–★5)',
      desc: 'Libera sobrecarga de controle em área.',
      cost: 320,
      requires: 'spec',
    },
  ],
  arrependido: [
    { key: 'lvl3', title: 'Arrependido Nível 3', desc: 'Libera evolução para Nível 3 do Cangaceiro Arrependido.', cost: 90, requires: null },
    { key: 'spec', title: 'Especializações (Nível 4)', desc: 'Libera Gatilho Relâmpago e Bala de Prata.', cost: 185, requires: 'lvl3' },
    { key: 'overcharge', title: 'Patentes de Sobrecarga (★1–★5)', desc: 'Libera sobrecarga dos dois revólveres.', cost: 300, requires: 'spec' },
  ],
  sanfoneiro: [
    { key: 'lvl3', title: 'Sanfoneiro Nível 3', desc: 'Libera evolução para Nível 3 do Sanfoneiro.', cost: 95, requires: null },
    { key: 'spec', title: 'Especializações (Nível 4)', desc: 'Libera Forró Pesado e Xote da Coragem.', cost: 195, requires: 'lvl3' },
    { key: 'overcharge', title: 'Patentes de Sobrecarga (★1–★5)', desc: 'Libera sobrecarga do baião aliado.', cost: 310, requires: 'spec' },
  ],
  curandeira: [
    { key: 'lvl3', title: 'Curandeira Nível 3', desc: 'Libera evolução para Nível 3 da Curandeira.', cost: 100, requires: null },
    { key: 'spec', title: 'Especializações (Nível 4)', desc: 'Libera Reza Forte e Parteira do Sertão.', cost: 205, requires: 'lvl3' },
    { key: 'overcharge', title: 'Patentes de Sobrecarga (★1–★5)', desc: 'Libera sobrecarga da cura da vila.', cost: 320, requires: 'spec' },
  ],
  lampiao: [
    { key: 'lvl3', title: 'Lampião Nível 3', desc: 'Libera evolução para Nível 3 do Rei do Cangaço.', cost: 180, requires: null },
    { key: 'spec', title: 'Especializações (Nível 4)', desc: 'Libera Rei do Sertão e Bando Inteiro.', cost: 340, requires: 'lvl3' },
    { key: 'overcharge', title: 'Patentes de Sobrecarga (★1–★5)', desc: 'Libera sobrecarga lendária do herói.', cost: 460, requires: 'spec' },
  ],
});

export const VILLAGE_SHOP_ITEMS = Object.freeze([
  {
    id: 'village_hp',
    icon: '🏰',
    name: 'Muralha de Taipa',
    desc: 'Aumenta permanentemente a Vida Máxima da Vila em todas as fases.',
    ranks: [
      { bonusLabel: '+5 Vidas', value: 5, cost: 70 },
      { bonusLabel: '+10 Vidas', value: 10, cost: 140 },
      { bonusLabel: '+15 Vidas', value: 15, cost: 230 },
    ],
  },
  {
    id: 'starting_reis',
    icon: '💰',
    name: 'Cofre do Delegado',
    desc: 'Comece cada nível com mais Réis extras para montar a defesa inicial.',
    ranks: [
      { bonusLabel: '+35 Réis iniciais', value: 35, cost: 80 },
      { bonusLabel: '+75 Réis iniciais', value: 75, cost: 160 },
      { bonusLabel: '+125 Réis iniciais', value: 125, cost: 260 },
    ],
  },
  {
    id: 'sell_refund',
    icon: '⚖️',
    name: 'Comércio Justo',
    desc: 'Aumenta o reembolso em Réis ao vender personagens posicionados.',
    ranks: [
      { bonusLabel: '75% de reembolso', value: 0.75, cost: 90 },
      { bonusLabel: '80% de reembolso', value: 0.8, cost: 180 },
    ],
  },
]);

export function getTowerUnlockKey(typeId, tierKey) {
  return `tower:${typeId}:${tierKey}`;
}

/**
 * Calcula Créditos permanentes ganhos ao vencer um nível (TASK-10.1).
 */
export function computeCreditsReward({ level, stars, prevStars = 0, isFirstClear = false }) {
  const L = Math.max(1, Math.min(100, Math.round(level)));
  const newStars = Math.max(0, stars - prevStars);

  if (isFirstClear) {
    const clearBase = 40 + Math.floor(L * 1.5);
    const starBonus = newStars * (22 + Math.floor(L * 0.45));
    return clearBase + starBonus;
  }

  if (newStars > 0) {
    return 16 + Math.floor(L * 0.35) + newStars * (22 + Math.floor(L * 0.45));
  }

  // Recompensa moderada em replay já com 3 estrelas (evita farm infinito quebrado)
  return 14 + Math.floor(L * 0.25);
}

export function getAllTowerShopTabs() {
  return TOWER_LIST.map((def) => ({
    id: def.id,
    name: def.shortName,
    fullName: def.name,
    icon: def.icon,
    cssColor: def.cssColor,
    tiers: TOWER_SHOP_TIERS[def.id] || [],
  }));
}
