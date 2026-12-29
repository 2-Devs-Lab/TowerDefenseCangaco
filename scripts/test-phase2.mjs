import assert from 'node:assert/strict';
import fs from 'node:fs';
process.env.JWT_SECRET = 'teste-local-apenas-com-mais-de-32-caracteres-1234567890';
const { hashPassword, verifyPassword, signJwt, verifyJwt } = await import('../server/auth.mjs');
import { computeCreditsReward, TOWER_SHOP_TIERS } from '../src/campaign/ShopConfig.js';
import { SaveManager } from '../src/storage/SaveManager.js';

// 1. Segurança Auth: scrypt + JWT HS256 (EPIC-11)
const hash = hashPassword('segredo123');
assert.equal(verifyPassword('segredo123', hash), true);
assert.equal(verifyPassword('errada', hash), false);

const token = signJwt({ sub: 7, username: 'lampiao_dev' }, 3600);
const claims = verifyJwt(token);
assert.equal(claims?.sub, 7);
assert.equal(claims?.username, 'lampiao_dev');
assert.equal(verifyJwt(`${token}tampered`), null, 'Token adulterado deve ser rejeitado');

// 2. Schema PostgreSQL (TASK-11.1)
const sql = fs.readFileSync('db/migrations/001_init.sql', 'utf8');
assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS users'));
assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS user_progress'));
assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS match_history'));
assert.ok(sql.includes('idx_user_progress_ranking'));

// 3. Créditos permanentes e Armaria / Loja (EPIC-10)
const first3Stars = computeCreditsReward({ level: 1, stars: 3, prevStars: 0, isFirstClear: true });
const replaySameStars = computeCreditsReward({
  level: 1,
  stars: 3,
  prevStars: 3,
  isFirstClear: false,
});
assert.ok(first3Stars > 80, `1ª vitória com 3★ deveria render >80 Créditos, obteve ${first3Stars}`);
assert.ok(
  replaySameStars < first3Stars,
  'Replay sem novas estrelas deve dar menos créditos que 1ª vitória'
);

const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};

// Testa migração de save antigo v1 -> v2
store.set(
  'volante_sertao_save_v1',
  JSON.stringify({ version: 1, unlockedLevel: 5, starsByLevel: { 1: 3 } })
);
const save = new SaveManager();
assert.equal(save.data.version, 2);
assert.equal(save.data.unlockedLevel, 5);
assert.equal(save.getCredits(), 0);
assert.equal(save.isTowerTierUnlocked('volante', 'lvl3'), false);

// Vence nível 2 -> ganha créditos e compra Nível 3 do Volante + Muralha de Taipa
const res = save.recordVictory({ level: 2, stars: 3, kills: 45, bossKills: 2 });
assert.ok(res.creditsEarned > 90);
assert.ok(save.getCredits() >= TOWER_SHOP_TIERS.volante[0].cost);

const bought = save.unlockTowerTier('volante', 'lvl3', TOWER_SHOP_TIERS.volante[0].cost);
assert.equal(bought, true);
assert.equal(save.isTowerTierUnlocked('volante', 'lvl3'), true);

// Compra melhoria da vila (+5 vidas)
save.data.credits += 100;
assert.equal(save.upgradeVillageItem('village_hp'), true);
assert.equal(save.getShopBonusLives(), 5);

// Mesclagem de progresso vindo da nuvem PostgreSQL sem regredir
save.applyCloudProgress({
  unlockedLevel: 12,
  currentLevel: 12,
  credits: 500,
  starsByLevel: { 1: 1, 10: 3 },
  shopUnlocks: { towers: { 'tower:canhao:lvl3': true }, village: { sell_refund: 2 } },
});
assert.equal(save.data.unlockedLevel, 12);
assert.equal(save.getStars(1), 3, 'Estrela local melhor não pode regredir no merge');
assert.equal(save.getStars(10), 3);
assert.equal(save.isTowerTierUnlocked('canhao', 'lvl3'), true);
assert.equal(save.getShopSellRefundRate(), 0.8);

console.log('✓ Todos os testes da Fase 2 (Áudio/Armaria/Auth/PostgreSQL) passaram com sucesso!');
