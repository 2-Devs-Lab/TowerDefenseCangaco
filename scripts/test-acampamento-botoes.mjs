import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  COSMETICS,
  mergeProgressionStates,
  normalizeProgressionState,
} from '../src/core/Expansion.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const camp = read('src/ui/CampMenu.js');
const shop = read('src/ui/ShopModal.js');
const css = read('src/ui/styles/cordel.css');
const save = read('src/storage/SaveManager.js');

// Tela principal limpa: funções em botões que abrem painéis, sem seções.
for (const panel of ['bando', 'desafios', 'talentos', 'skins'])
  assert.match(camp, new RegExp(`fnBtn\\('${panel}'`), `botão abre painel ${panel}`);
assert.match(camp, /Desafios semanais/, 'botão fixo de desafios semanais');
assert.match(camp, /data-camp-panel-overlay/, 'painel em overlay');
assert.match(camp, /data-camp-panel-close/, 'painel fecha no botão');
assert.match(camp, /Escape/, 'painel fecha no Esc');
assert.doesNotMatch(camp, /camp-section/, 'sem seções empilhadas na tela principal');
assert.doesNotMatch(camp, /data-buy-power/, 'feitiços saíram do acampamento');
assert.match(camp, /data-camp-shop/, 'Armaria acessível das funções');

// Feitiços compram na Armaria, aba própria com estoque.
assert.match(shop, /id: 'powers', label: '🧨 Feitiços'/, 'aba de feitiços na Armaria');
assert.match(shop, /buyPower\(def\.id\)/, 'comprar feitiço na Armaria');
assert.match(shop, /POWER_STOCK_CAP/, 'teto de estoque visível');

// Skins: equipar e desequipar.
assert.match(camp, /Desequipar/, 'botão desequipar na coleção');
assert.match(
  save,
  /equipped = state\.cosmetics\[key\] !== cosmeticId/,
  'toggle equipar/desequipar'
);

// Desequipar sobrevive ao merge com a nuvem (updatedAt mais recente vence).
const hat = COSMETICS.find((c) => c.kind === 'hat');
const unlocked = { [hat.achievementId]: '2026-12-30' };
const equippedOld = normalizeProgressionState(
  { cosmetics: { equippedHat: hat.id, updatedAt: 1000 } },
  unlocked
);
const unequippedNew = normalizeProgressionState(
  { cosmetics: { equippedHat: null, updatedAt: 2000 } },
  unlocked
);
assert.equal(
  mergeProgressionStates(equippedOld, unequippedNew, unlocked).cosmetics.equippedHat,
  null,
  'desequipar recente não ressuscita no merge'
);
assert.equal(
  mergeProgressionStates(unequippedNew, equippedOld, unlocked).cosmetics.equippedHat,
  null,
  'ordem do merge não importa'
);
const equippedNewer = normalizeProgressionState(
  { cosmetics: { equippedHat: hat.id, updatedAt: 3000 } },
  unlocked
);
assert.equal(
  mergeProgressionStates(unequippedNew, equippedNewer, unlocked).cosmetics.equippedHat,
  hat.id,
  'equipar mais recente vence'
);
// Legado sem marca mantém comportamento antigo.
assert.equal(
  mergeProgressionStates({ cosmetics: { equippedHat: hat.id } }, { cosmetics: {} }, unlocked)
    .cosmetics.equippedHat,
  hat.id
);

// Painéis acessíveis no celular.
assert.match(css, /\.camp-functions/, 'grade de funções');
assert.match(css, /\.camp-panel-overlay/, 'overlay do painel');
assert.match(css, /max-height: 92dvh/, 'painel cabe no celular');
assert.match(css, /\.camp-fn-btn \{[^}]*min-height: 64px/s, 'alvo de toque das funções');

console.log('✓ Testes do acampamento em botões passaram com sucesso!');
