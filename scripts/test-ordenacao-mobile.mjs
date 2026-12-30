import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { POWER_LIST } = await import('../src/core/Powers.js');
const { COOP_TOWER_LIST } = await import('../src/core/Coop.js');
const { COSMETICS_BY_VALUE, HERO_DEFS, TALENTS_BY_COST } = await import('../src/core/Expansion.js');
const { weeklyMissionStatus } = await import('../src/core/Retention.js');
const { TOWER_LIST } = await import('../src/entities/Tower.js');
const { VILLAGE_SHOP_ITEMS, getAllTowerShopTabs } = await import('../src/campaign/ShopConfig.js');

const ascending = (values, label) => {
  for (let i = 1; i < values.length; i++) {
    assert.ok(values[i - 1] <= values[i], `${label}: ${values[i - 1]} <= ${values[i]}`);
  }
};

assert.deepEqual(
  POWER_LIST.map((p) => [p.id, p.creditCost]),
  [
    ['dinamite', 30],
    ['poeira_do_sertao', 35],
    ['fogueira_sao_joao', 40],
    ['chuva_de_balas', 45],
    ['reforco_volante', 50],
  ],
  'feitiços por valor na Armaria e na barra'
);
ascending(
  TOWER_LIST.map((d) => d.cost),
  'bando'
);
ascending(
  COOP_TOWER_LIST.map((d) => d.cost),
  'catálogo coop'
);
ascending(
  HERO_DEFS.map((h) => h.unlockKills),
  'heróis por abates'
);
ascending(
  HERO_DEFS.map((h) => h.deployCost),
  'heróis por Réis'
);
ascending(
  TALENTS_BY_COST.map((t) => t.cost),
  'talentos'
);
ascending(
  weeklyMissionStatus(null).map((m) => m.reward),
  'missões semanais'
);
for (const kind of ['hat', 'skin']) {
  ascending(
    COSMETICS_BY_VALUE.filter((c) => c.kind === kind).map((c) => c.progressionValue),
    `skins ${kind}`
  );
}
ascending(
  getAllTowerShopTabs().map((tab) => TOWER_LIST.find((d) => d.id === tab.id).cost),
  'abas da Armaria'
);
for (const tab of getAllTowerShopTabs()) {
  ascending(
    tab.tiers.map((tier) => tier.cost),
    `patentes ${tab.id}`
  );
}
ascending(
  VILLAGE_SHOP_ITEMS.map((item) => item.ranks[0].cost),
  'vila'
);

const shop = read('src/ui/ShopModal.js');
assert.match(shop, /for \(const def of POWER_LIST\)/, 'Armaria consome feitiços ordenados');
assert.match(
  shop,
  /villageItems = \[\.\.\.VILLAGE_SHOP_ITEMS\]\.sort/,
  'vila ordena pelo próximo valor'
);
assert.match(shop, /\[\.\.\.towerTab\.tiers\]\.sort/, 'patentes ordenadas na exibição');
assert.match(
  read('src/ui/HudController.js'),
  /for \(const def of POWER_LIST\)/,
  'barra de feitiços ordenada'
);
assert.match(read('src/ui/CampMenu.js'), /TALENTS_BY_COST\.map/, 'talentos ordenados no painel');
assert.match(read('src/ui/CampMenu.js'), /COSMETICS_BY_VALUE\.map/, 'skins ordenadas no painel');

const css = read('src/ui/styles/cordel.css');
const auditCss = css.slice(css.indexOf('Auditoria geral desktop/mobile'));
assert.ok(auditCss.length > 1000, 'camada final de auditoria presente');
assert.match(
  auditCss,
  /@media \(min-width: 901px\)[\s\S]*\.hud-bottom \{\s*width: 212px;/,
  'desktop'
);
assert.match(
  auditCss,
  /@media \(max-width: 720px\) and \(orientation: portrait\)[\s\S]*flex: 0 0 132px;/,
  'carta mobile com espaço para nome e preço'
);
assert.match(auditCss, /\.wave-cta-panel \{[\s\S]*display: grid;/, 'painel da onda em grade');
assert.match(
  auditCss,
  /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);/,
  'cinco feitiços cabem'
);
assert.match(
  auditCss,
  /#btn-toggle-menus \{[\s\S]*grid-column: 1 \/ -1;/,
  'esconder menus inteiro'
);
assert.match(
  auditCss,
  /@media \(max-height: 500px\) and \(max-width: 960px\) and \(orientation: landscape\)/,
  'paisagem auditada'
);
assert.match(auditCss, /overflow-wrap: anywhere;/, 'textos longos não vazam');
assert.match(
  auditCss,
  /\.tower-shortcut \{\s*display: none;/,
  'atalho não rouba espaço no retrato'
);

// Bug da faixa clara ao puxar o boneco: o clone do arraste vai para o body
// e herdava `.tower-card { width: 100% }` das regras finais (desktop e
// paisagem), esticando pela tela. Fantasma precisa de seletor mais forte,
// largura de carta limitada e medidas travadas inline a partir da origem.
const dragCss = css.slice(css.indexOf('.tower-card.drag-ghost {'));
assert.ok(
  css.indexOf('.tower-card.drag-ghost {') > css.indexOf('Auditoria geral desktop/mobile'),
  'regra do fantasma depois da auditoria que põe width:100% nas cartas'
);
assert.match(
  dragCss,
  /\.tower-card\.drag-ghost \{[\s\S]*?width: min\(184px, calc\(100vw - 24px\)\);/,
  'fantasma com largura de carta, nunca 100% da tela'
);
assert.match(dragCss, /max-width: calc\(100vw - 24px\);/, 'fantasma contido na tela');
assert.match(dragCss, /flex: none;/, 'fantasma fora do flex do dock');
assert.match(dragCss, /pointer-events: none;/, 'fantasma não intercepta o toque');
assert.doesNotMatch(dragCss, /width: 100%;/, 'fantasma sem largura total');
const towerMenu = read('src/ui/TowerMenu.js');
assert.match(
  towerMenu,
  /drag\.ghost\.style\.width = `\$\{Math\.min\(Math\.max\(rect\.width, 118\), 184\)\}px`;/,
  'largura do fantasma travada inline'
);
assert.match(
  towerMenu,
  /drag\.ghost\.style\.height = `\$\{Math\.max\(rect\.height, 52\)\}px`;/,
  'altura do fantasma travada inline'
);
assert.match(towerMenu, /window\.addEventListener\('pointermove', move/, 'arraste na janela');
assert.match(
  towerMenu,
  /window\.addEventListener\('pointercancel', cancel\)/,
  'cancelamento limpa'
);
assert.match(towerMenu, /current\.ghost\?\.remove\(\)/, 'fantasma removido ao soltar/cancelar');
assert.match(towerMenu, /dragstart/, 'sem imagem nativa de arraste');

console.log('✓ Ordenação por valor e layout desktop/mobile OK');
