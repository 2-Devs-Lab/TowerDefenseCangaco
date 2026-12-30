import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Canvas 2D mínimo para as texturas procedurais rodarem em Node.
const ctxStub = new Proxy(
  {},
  {
    get: (_t, k) => (k === 'canvas' ? {} : () => ({ addColorStop() {} })),
    set: () => true,
  }
);
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub, style: {} }),
};

const { TOWER_LIST, compareTowerDefsByCost } = await import('../src/entities/Tower.js');
const { getAllTowerShopTabs } = await import('../src/campaign/ShopConfig.js');
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Ordem final pedida pelo Ramon: custo em Réis crescente, atalho na posição.
const expected = [
  ['volante', 'Volante', 60, '1'],
  ['lacador', 'Vaqueiro', 70, '2'],
  ['bacamarte', 'Bacamarte', 90, '3'],
  ['arrependido', 'Rebelde', 95, '4'],
  ['cisterna', 'Beato', 110, '5'],
  ['sanfoneiro', 'Sanfona', 120, '6'],
  ['canhao', 'Canhão', 125, '7'],
  ['curandeira', 'Curandeira', 130, '8'],
  ['luneta', 'Luneta', 150, '9'],
  ['lampiao', 'Lampião', 450, '0'],
];
assert.deepEqual(
  TOWER_LIST.map((def) => [def.id, def.shortName, def.cost, def.shortcut]),
  expected,
  'bonecos do mais barato ao mais caro, com atalho acompanhando a carta'
);
for (let i = 1; i < TOWER_LIST.length; i++) {
  assert.ok(
    compareTowerDefsByCost(TOWER_LIST[i - 1], TOWER_LIST[i]) < 0,
    `${TOWER_LIST[i - 1].id} vem antes de ${TOWER_LIST[i].id}`
  );
}

// Empate de preço desempata pelo nome, sem depender da ordem de declaração.
assert.deepEqual(
  [
    { name: 'Zé do Laço', cost: 100 },
    { name: 'Ana da Luneta', cost: 100 },
    { name: 'Bento do Bacamarte', cost: 90 },
  ]
    .sort(compareTowerDefsByCost)
    .map((def) => def.name),
  ['Bento do Bacamarte', 'Ana da Luneta', 'Zé do Laço']
);

// Batalha, acampamento e Armaria consomem a mesma lista ordenada.
assert.match(read('src/ui/TowerMenu.js'), /for \(const def of TOWER_LIST\)/, 'cartas da batalha');
assert.match(read('src/ui/CampMenu.js'), /TOWER_LIST\.map\(\(def\)/, 'grade do acampamento');
assert.deepEqual(
  getAllTowerShopTabs().map((tab) => tab.id),
  expected.map(([id]) => id),
  'abas da Armaria na mesma ordem por preço'
);

// Bloqueado não pula para o fim: fica na posição do preço e, na fase,
// continua mostrando só o cadeado (sem custo/meta de desbloqueio).
const lockedIds = TOWER_LIST.filter((def) => def.unlockAchievementId).map((def) => def.id);
assert.deepEqual(lockedIds, [
  'arrependido',
  'cisterna',
  'sanfoneiro',
  'curandeira',
  'luneta',
  'lampiao',
]);
const dock = read('src/ui/TowerMenu.js');
assert.ok(dock.includes('🔒 Bloqueado'), 'carta bloqueada só com cadeado na fase');
assert.ok(!dock.includes('unlockLabel'), 'sem requisito de desbloqueio na fase');
assert.ok(
  !dock.includes('unlockKillCost') && !dock.includes('unlockCreditCost'),
  'sem custo de desbloqueio na fase'
);

// Teclado resolve pelo atalho exibido na carta, sem mapeamento escondido.
assert.match(
  read('src/main.js'),
  /TOWER_LIST\.find\(\(d\) => d\.shortcut === e\.key\)/,
  'atalho seleciona o boneco da posição correspondente'
);

console.log('✓ Bonecos ordenados por preço, atalhos e listas OK');
