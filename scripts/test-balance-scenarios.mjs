import assert from 'node:assert/strict';
import {
  fullDefense,
  levelReisBudget,
  simulateWave,
  starterDefense,
  threeMaxTowers,
} from './balance-simulation.mjs';
import { generateWavesForLevel } from '../src/campaign/WaveGenerator.js';
import { ENEMY_BASE_STATS } from '../src/campaign/BalanceCurves.js';

/**
 * Cenários de referência da dificuldade extrema progressiva (issue #77).
 *
 * Régua: 3 torres no máximo absoluto (especialização + sobrecarga ★5) NÃO
 * podem carregar o meio/fim da campanha; uma defesa completa, com muitas
 * torres evoluídas e upgrades comprados com o orçamento do próprio nível,
 * vence com esforço (vaza dano, mas não perde a vila de 20 vidas).
 */

// Início jogável: defesa inicial plausível segura a onda 1 sem vazar.
const starter = simulateWave(1, 1, starterDefense());
assert.equal(starter.leakedDamage, 0, 'Defesa inicial deve segurar a onda 1 do nível 1');
assert.ok(starter.investment <= 400, 'Defesa inicial cabe no orçamento de abertura + 1ª onda');

// Meio/fim: 3 torres no máximo perdem; defesa completa vence com esforço.
for (const level of [50, 80, 100]) {
  const threeMax = simulateWave(level, 10, threeMaxTowers());
  assert.ok(
    threeMax.leakedDamage >= 20,
    `Nível ${level}: 3 torres no máximo deveriam perder a onda 10 (vazou ${threeMax.leakedDamage})`
  );

  const full = simulateWave(level, 10, fullDefense(level));
  assert.ok(
    full.leakedDamage < 20,
    `Nível ${level}: defesa completa deveria vencer a onda 10 (vazou ${full.leakedDamage})`
  );
  assert.ok(full.leakedDamage > 0, `Nível ${level}: vitória completa deve exigir esforço`);
  assert.ok(
    full.investment <= levelReisBudget(level) * 1.05,
    `Nível ${level}: defesa completa (${full.investment}) cabe no orçamento (${levelReisBudget(level)})`
  );
}

// Ondas finais pressionam mais que as iniciais no mesmo nível.
for (const level of [25, 50, 100]) {
  const early = simulateWave(level, 1, threeMaxTowers());
  const late = simulateWave(level, 10, threeMaxTowers());
  assert.ok(late.leakedDamage > early.leakedDamage, `Nível ${level}: onda 10 mais dura que a 1`);
}

// Carro de Boi: entra do nível 8, é lento/resistente e solta 4 cangaceiros.
assert.equal(ENEMY_BASE_STATS.carro_boi.spawnOnDeath.count, 4);
assert.ok(ENEMY_BASE_STATS.carro_boi.speed < ENEMY_BASE_STATS.cabra.speed);
assert.ok(ENEMY_BASE_STATS.carro_boi.hp > ENEMY_BASE_STATS.chefe_bando.hp);
const cartsAt = (level) =>
  generateWavesForLevel(level, 1)
    .flatMap((wave) => wave.groups)
    .filter((group) => group.typeId === 'carro_boi')
    .reduce((acc, group) => acc + group.count, 0);
assert.equal(cartsAt(1), 0, 'Sem Carro de Boi no nível 1');
assert.ok(cartsAt(8) >= 1, 'Carro de Boi estreia no nível 8');
assert.ok(cartsAt(100) > cartsAt(25), 'Mais Carros de Boi no fim da campanha');
const cartWave = simulateWave(50, 10, fullDefense(50));
assert.ok(cartWave.ridersSpawned >= 4, 'Cangaceiros descem do Carro de Boi destruído');

// Economia sustenta upgrade durante as ondas sem inflar o começo.
assert.ok(levelReisBudget(100) > levelReisBudget(50) * 1.5);
assert.ok(levelReisBudget(1) < 5000, 'Orçamento do nível 1 continua enxuto');

console.log(
  '✓ Balanceamento extremo validado: 3 torres no máximo perdem nos níveis 50/80/100, ' +
    'defesa completa vence com esforço dentro do orçamento e o Carro de Boi solta 4 cangaceiros.'
);
for (const level of [25, 50, 80, 100]) {
  const threeMax = simulateWave(level, 10, threeMaxTowers());
  const full = simulateWave(level, 10, fullDefense(level));
  console.log(
    `  Nível ${level} onda 10: 3 no máximo vazam ${threeMax.leakedDamage} de dano; ` +
      `defesa completa vaza ${full.leakedDamage} (investimento ${full.investment}/${levelReisBudget(level)} Réis).`
  );
}
