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

// Ao puxar, arrasta o bonequinho direto, não a carta: personagem pequeno,
// proporcional à célula do mapa, transparente no body, sem clone do dock,
// sem fundo/etiqueta de card e com anel de alcance sobre o mapa.
const dragCss = css.slice(css.indexOf('.character-drag-ghost {'));
assert.ok(
  css.indexOf('.character-drag-ghost {') > css.indexOf('Auditoria geral desktop/mobile'),
  'regra do bonequinho depois da auditoria que põe width:100% nas cartas'
);
assert.match(dragCss, /--drag-size: 40px;/, 'bonequinho pequeno por padrão');
assert.match(dragCss, /width: calc\(var\(--drag-size\) \* 1\.2\);/, 'largura proporcional à célula');
assert.doesNotMatch(dragCss, /width: 132px;/, 'sem fantasma gigante de 132px');
assert.match(dragCss, /max-width: calc\(100vw - 24px\);/, 'bonequinho contido na tela');
assert.match(dragCss, /pointer-events: none;/, 'bonequinho não intercepta o toque');
assert.doesNotMatch(dragCss, /width: 100%;/, 'bonequinho sem largura total');
assert.match(dragCss, /\.character-drag-range \{/, 'anel de alcance do arraste');
assert.match(
  dragCss,
  /\.character-drag-ghost\.over-map \.character-drag-range \{[\s\S]*?opacity: 1;/,
  'alcance só aparece sobre o mapa'
);
assert.match(dragCss, /\.character-drag-ghost\.invalid \.character-drag-range/, 'alcance inválido');
assert.match(
  dragCss,
  /\.character-drag-ghost \{[\s\S]*?background: transparent;/,
  'sem fundo de card'
);
assert.match(dragCss, /\.character-drag-ghost \{[\s\S]*?border: 0;/, 'sem borda de card');
assert.match(
  dragCss,
  /\.character-drag-ghost \{[\s\S]*?box-shadow: none;/,
  'sem sombra retangular'
);
assert.doesNotMatch(dragCss, /character-drag-label/, 'sem etiqueta nome/preço');
assert.doesNotMatch(css, /^\.drag-ghost \{/m, 'classe antiga do card removida');
assert.match(dragCss, /\.character-drag-head \{/, 'cabeça/retrato do bonequinho');
assert.match(dragCss, /\.character-drag-head \{[\s\S]*?width: calc\(var\(--drag-size\) \* 0\.62\);/, 'cabeça proporcional');
assert.doesNotMatch(dragCss, /width: 86px;/, 'sem cabeça gigante de 86px');
assert.match(dragCss, /\.character-drag-torso \{/, 'corpo do bonequinho');
assert.match(dragCss, /\.character-drag-legs \{/, 'pernas do bonequinho');
assert.match(dragCss, /\.character-drag-tool \{/, 'ferramenta do bonequinho');
const towerMenu = read('src/ui/TowerMenu.js');
assert.doesNotMatch(towerMenu, /cloneNode/, 'arraste não clona a carta');
assert.match(towerMenu, /character-drag-ghost\$\{meta\.hero/, 'fantasma é só o bonequinho');
assert.doesNotMatch(
  towerMenu,
  /character-drag-label|(?<!character-)drag-ghost/,
  'sem etiqueta nem classe de card'
);
assert.match(towerMenu, /head\.textContent = '🤠'/, 'rosto do cangaceiro no arraste');
assert.match(towerMenu, /tool\.textContent = meta\.icon/, 'ferramenta identifica o personagem');
assert.doesNotMatch(towerMenu, /meta\.name/, 'nome não vira etiqueta no arraste');
assert.match(towerMenu, /hero: true/, 'herói arrasta como bonequinho');
assert.match(towerMenu, /icon: def\.icon/, 'personagem arrasta como bonequinho');
assert.match(towerMenu, /dragPreviewAtClient/, 'prévia com alcance durante o arraste');
assert.match(towerMenu, /classList\.toggle\('over-map'/, 'anel ligado sobre o mapa');
assert.match(towerMenu, /window\.addEventListener\('pointermove', move/, 'arraste na janela');
assert.match(
  towerMenu,
  /window\.addEventListener\('pointercancel', cancel\)/,
  'cancelamento limpa'
);
assert.match(towerMenu, /current\.ghost\?\.remove\(\)/, 'bonequinho removido ao soltar/cancelar');
assert.match(towerMenu, /dragstart/, 'sem imagem nativa de arraste');
const placement = read('src/systems/GridPlacementSystem.js');
assert.match(placement, /dragPreviewAtClient\(clientX, clientY\)/, 'alcance em pixels');
assert.match(placement, /rangeDiameter/, 'diâmetro do alcance calculado');
assert.match(placement, /characterSize/, 'tamanho do fantasma calculado');
assert.match(placement, /cellSize \|\| 1\.36/, 'tamanho derivado da célula do mapa');
assert.match(placement, /Math\.max\(cellPx \* 0\.95, 32\), 54/, 'fantasma entre 32 e 54px');
assert.match(towerMenu, /--drag-size/, 'fantasma recebe o tamanho da célula');
const indexHtml = read('index.html');
assert.match(indexHtml, /build-marker[^>]*>v0\.3\.2 · boneco menor</, 'marcador de build visível');
assert.match(dragCss, /\.build-marker \{/, 'marcador de build estilizado');

console.log('✓ Ordenação por valor e layout desktop/mobile OK');
