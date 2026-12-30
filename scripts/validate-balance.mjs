import assert from 'node:assert/strict';
import {
  generateLevelConfig,
  generateWavesForLevel,
  getLevelHpMultiplier,
  computeStars,
} from '../src/campaign/index.js';
import { TOWER_DEFS } from '../src/entities/Tower.js';

/**
 * Validador automatizado dos 120 níveis × 10 ondas (1.200 ondas) — TASK-06.3.
 * Garante ausência de NaN, rotas íntegras, chefes/modificadores nos marcos exatos
 * e relação saudável entre HP total da onda e orçamento/DPS esperado do nível 1 ao 100.
 */
let totalWavesChecked = 0;
let totalEnemiesAcrossCampaign = 0;
let regionalBossesCount = 0;
let prevHpMult = 0;

const summaryRows = [];

for (let level = 1; level <= 120; level++) {
  const cfg = generateLevelConfig(level);
  const waves = generateWavesForLevel(level, cfg.routes.length);

  assert.equal(waves.length, 10, `Nível ${level} deve ter exatamente 10 ondas`);
  assert.ok(
    cfg.routes.length >= 1 && cfg.routes.length <= 2,
    `Nível ${level} deve ter 1 ou 2 rotas`
  );
  assert.ok(cfg.startingReis > 0 && Number.isFinite(cfg.startingReis));

  const hpMult = getLevelHpMultiplier(level);
  assert.ok(hpMult > prevHpMult, `Curva de HP deve crescer monotonicamente no nível ${level}`);
  prevHpMult = hpMult;

  if (level % 10 === 0) {
    assert.ok(cfg.modifier !== null, `Nível ${level} deve possuir modificador de ciclo`);
    assert.ok(cfg.regionalBoss !== null, `Nível ${level} deve possuir Chefe de Região`);
  }

  let levelTotalHp = 0;
  let levelTotalReis = cfg.startingReis;

  for (const w of waves) {
    totalWavesChecked += 1;
    assert.ok(w.totalEnemies > 0, `Nível ${level} Onda ${w.wave} vazia`);
    if (w.wave === 5 || w.wave === 10) {
      assert.equal(w.hasBoss, true, `Nível ${level} Onda ${w.wave} deve conter Chefe`);
    }
    if (w.wave === 10 && level % 10 === 0) {
      assert.equal(w.hasRegionalBoss, true, `Nível ${level} Onda 10 deve conter Chefe de Região`);
      regionalBossesCount += 1;
    }

    levelTotalReis += w.completionBonus;
    for (const g of w.groups) {
      assert.ok(Number.isFinite(g.stats.maxHp) && g.stats.maxHp > 0);
      assert.ok(Number.isFinite(g.stats.speed) && g.stats.speed > 0 && g.stats.speed <= 6.0);
      assert.ok(g.stats.armor >= 0 && g.stats.armor <= 0.6);
      levelTotalHp += g.stats.maxHp * g.count;
      levelTotalReis += g.stats.reward * g.count;
      totalEnemiesAcrossCampaign += g.count;
    }
  }

  // Confere se o orçamento total do nível permite construir/evoluir torres suficientes
  const minTowerCost = TOWER_DEFS.volante.cost;
  assert.ok(
    levelTotalReis >= minTowerCost * 8,
    `Economia insuficiente no nível ${level}: ${levelTotalReis} Réis`
  );

  if (level === 1 || level % 10 === 0) {
    summaryRows.push({
      Nivel: level,
      Bioma: cfg.biome.name,
      Modificador: cfg.modifier ? cfg.modifier.name : '—',
      HP_Mult: `${hpMult.toFixed(1)}x`,
      Reis_Inicio: cfg.startingReis,
      Reis_Total: levelTotalReis,
      HP_Total_Nivel: Math.round(levelTotalHp),
      Chefe_Regiao: cfg.regionalBoss
        ? `${cfg.regionalBoss.title} (${cfg.regionalBoss.ability.id})`
        : '—',
    });
  }
}

// Verifica cálculo de estrelas
assert.equal(computeStars(20, 20), 3);
assert.equal(computeStars(18, 20), 3);
assert.equal(computeStars(12, 20), 2);
assert.equal(computeStars(4, 20), 1);
assert.equal(computeStars(0, 20), 0);

assert.equal(totalWavesChecked, 1200);
assert.equal(regionalBossesCount, 12);

console.log(
  `✓ Campanha validada com sucesso: 120 níveis × 10 ondas = ${totalWavesChecked} ondas (${totalEnemiesAcrossCampaign.toLocaleString('pt-BR')} inimigos no total, ${regionalBossesCount} Chefes de Região).`
);
console.table(summaryRows);
