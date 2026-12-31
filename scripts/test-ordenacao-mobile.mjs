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
  /@media \(min-width: 901px\)[\s\S]*\.hud-bottom \{\s*width: 248px;/,
  'desktop'
);
assert.match(
  auditCss,
  /@media \(max-width: 720px\) and \(orientation: portrait\)[\s\S]*flex: 0 0 144px;/,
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

// Ao puxar ou clicar para posicionar, quem aparece na célula é o próprio
// boneco 3D de campo (Tower reutilizado em pool), sem fantasma DOM/CSS,
// sem silhueta paralela e sem cálculo de tamanho em pixels a cada movimento.
const towerMenu = read('src/ui/TowerMenu.js');
const placement = read('src/systems/GridPlacementSystem.js');
const main = read('src/main.js');
assert.doesNotMatch(css, /character-drag/, 'sem CSS de fantasma DOM do arraste');
assert.doesNotMatch(towerMenu, /character-drag|drag\.ghost|cloneNode/, 'arraste sem elemento DOM');
assert.match(
  towerMenu,
  /placementSystem\.previewAtClient\(e\.clientX, e\.clientY\)/,
  'arraste atualiza a prévia 3D'
);
assert.match(towerMenu, /window\.addEventListener\('pointermove', move/, 'arraste na janela');
assert.match(
  towerMenu,
  /window\.addEventListener\('pointercancel', cancel\)/,
  'cancelamento limpa'
);
assert.match(towerMenu, /dragstart/, 'sem imagem nativa de arraste');
assert.match(towerMenu, /startPlacingHero\(hero\)/, 'herói usa a mesma prévia 3D');
assert.match(towerMenu, /startPlacing\(def\.id\)/, 'personagem usa a mesma prévia 3D');
assert.match(placement, /import \{ Tower, TOWER_DEFS \}/, 'prévia reutiliza o Tower de campo');
assert.match(placement, /_previewPool = new Map\(\)/, 'pool de prévias por personagem/herói');
assert.match(
  placement,
  /new Tower\(\{[\s\S]*?heroDef: this\.activeHeroDef \|\| null/,
  'prévia é o Tower exato'
);
assert.match(placement, /previewGroup\.add\(preview\.mesh\)/, 'boneco 3D entra na célula do mapa');
assert.match(placement, /getCosmetic/, 'prévia veste o cosmético equipado');
assert.match(
  main,
  /getCosmetic: \(\) => this\._equippedCosmetic\(\)/,
  'main passa o cosmético atual'
);
assert.match(main, /placementSystem\.updatePreview\(rawDt\)/, 'prévia anima no loop principal');
assert.doesNotMatch(
  placement,
  /ghostMat|ghostMesh|CapsuleGeometry|dragPreviewAtClient|characterSize|rangeDiameter/,
  'sem silhueta nem fantasma em pixels'
);
assert.match(placement, /this\.padMat\.color\.setHex\(color\)/, 'base indica válido/inválido');
assert.match(placement, /this\.rangeMat\.color\.setHex\(color\)/, 'anel indica válido/inválido');
assert.match(placement, /clientX < rect\.left/, 'fora do mapa a prévia some');
const indexHtml = read('index.html');
assert.match(
  indexHtml,
  /build-marker[^>]*>\s*v0\.3\.3 · sem cortes · fora da estrada\s*</,
  'marcador de build visível'
);
assert.match(css, /\.build-marker \{/, 'marcador de build estilizado');

console.log('✓ Ordenação por valor e layout desktop/mobile OK');

// Cortes do print desktop: HUD contido, cartas em colunas próprias e
// painel do personagem posicionado pela medida real, sem cobrir o HUD.
const cortesCss = css.slice(css.indexOf('Correção de cortes do print desktop'));
assert.ok(cortesCss.length > 1000, 'camada final sem cortes presente');
assert.match(cortesCss, /\.hud-top \{[\s\S]*?max-width: calc\(100dvw - 24px\);/, 'HUD contido');
assert.match(cortesCss, /right: calc\(272px/, 'HUD não entra na coluna de cartas');
assert.match(
  cortesCss,
  /\.camera-hint \{[\s\S]*?white-space: normal;/,
  'rodapé de atalhos quebra dentro da tela'
);
assert.match(
  cortesCss,
  /grid-template-columns: auto minmax\(0, 1fr\) auto;/,
  'carta com coluna própria para o atalho'
);
assert.match(cortesCss, /\.tower-cost \{[\s\S]*?max-width: 100%;/, 'preço contido na carta');
assert.match(cortesCss, /\.lock-badge \{[\s\S]*?right: -4px;/, 'cadeado não sai da carta');
assert.match(cortesCss, /\.tower-inspector \{[\s\S]*?overflow-y: auto;/, 'painel rola por dentro');
assert.match(towerMenu, /this\.inspectorEl\.offsetWidth/, 'painel medido de verdade');
assert.match(towerMenu, /hudRect\.bottom/, 'painel não cobre o HUD');
assert.match(towerMenu, /dockOnRight/, 'painel não entra na coluna de cartas');
assert.doesNotMatch(towerMenu, /clamp\(screen\.x, 148/, 'sem clamp fixo antigo do painel');
console.log('✓ Sem cortes de HUD, painel, rodapé e cartas OK');
