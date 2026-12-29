import { generateWavesForLevel } from '../src/campaign/WaveGenerator.js';
import { getStartingReis } from '../src/campaign/BalanceCurves.js';
import { TOWER_DEFS, computeTowerStats } from '../src/entities/Tower.js';

/**
 * Simulação abstrata de referência para o balanceamento (issue #77).
 *
 * Modelo 1D determinístico: inimigos percorrem uma trilha de 55 unidades,
 * torres ocupam posições ao longo dela e atiram no alvo mais avançado dentro
 * do alcance. Inclui armadura, crítico esperado, AoE por proximidade na
 * trilha, lentidão/atordoamento, queimadura/sangramento e os cangaceiros que
 * descem do Carro de Boi. Não substitui playtest, mas serve como régua
 * reproduzível: 3 torres no máximo não podem carregar o fim da campanha e
 * uma defesa completa com upgrades precisa vencer com esforço.
 */

export const PATH_LENGTH = 55;

export function towerInvestment(def, level, specId, overchargeRank) {
  let total = def.cost;
  if (level >= 2) total += def.upgradeCosts[0];
  if (level >= 3) total += def.upgradeCosts[1];
  if (specId) total += def.specCost;
  for (let i = 0; i < overchargeRank; i++) {
    total += Math.round(def.overchargeBaseCost * Math.pow(1.55, i));
  }
  return total;
}

export function makeTower(typeId, position, { level = 1, spec = 0, overcharge = 0 } = {}) {
  const def = TOWER_DEFS[typeId];
  const specId = level >= 4 ? Object.keys(def.specs)[spec] : null;
  const stats = computeTowerStats(def, level, specId, overcharge);
  // Crítico entra como valor esperado para a simulação ser determinística.
  stats.damage = Math.round(stats.damage * (1 + stats.critChance * (stats.critMult - 1)));
  return {
    typeId,
    def,
    position,
    stats,
    cooldown: 0,
    investment: towerInvestment(def, level, specId, overcharge),
  };
}

/** Três torres no máximo absoluto: especialização + sobrecarga ★5. */
export function threeMaxTowers() {
  return [
    makeTower('canhao', 16, { level: 4, spec: 0, overcharge: 5 }),
    makeTower('luneta', 29, { level: 4, spec: 0, overcharge: 5 }),
    makeTower('volante', 42, { level: 4, spec: 0, overcharge: 5 }),
  ];
}

/** Defesa completa: muitas torres evoluídas/especializadas, sobrecarga parcial. */
export function fullDefense(level) {
  const oc = level >= 70 ? 3 : level >= 40 ? 2 : 1;
  const plan = [
    ['lacador', 7, 0],
    ['volante', 12, 0],
    ['bacamarte', 17, 0],
    ['cisterna', 21, 0],
    ['canhao', 25, 0],
    ['luneta', 29, 0],
    ['bacamarte', 33, 1],
    ['arrependido', 37, 1],
    ['sanfoneiro', 40, 0],
    ['cisterna', 43, 1],
    ['canhao', 44, 1],
    ['luneta', 48, 1],
    ['lacador', 51, 1],
    ...(level >= 70
      ? [
          ['canhao', 20, 0],
          ['bacamarte', 46, 0],
          ['luneta', 35, 1],
        ]
      : []),
  ];
  return plan.map(([typeId, position, spec]) =>
    makeTower(typeId, position, {
      level: 4,
      spec,
      overcharge: level >= 90 && (typeId === 'canhao' || typeId === 'luneta') ? oc + 1 : oc,
    })
  );
}

/** Defesa inicial plausível com o orçamento de abertura do nível 1. */
export function starterDefense() {
  return [
    makeTower('volante', 16, { level: 2 }),
    makeTower('lacador', 27, { level: 1 }),
    makeTower('bacamarte', 38, { level: 1 }),
  ];
}

function spawnSchedule(waveDef) {
  const queue = [];
  let time = 0;
  for (const group of waveDef.groups) {
    time += group.delayBefore || 0;
    for (let i = 0; i < group.count; i++) {
      queue.push({
        at: time,
        typeId: group.typeId,
        stats: group.stats,
        riderStats: group.riderStats || null,
      });
      time += group.interval;
    }
  }
  return queue.sort((a, b) => a.at - b.at);
}

function makeEnemy(item, position = 0) {
  const s = item.stats;
  return {
    typeId: item.typeId,
    hp: s.maxHp,
    maxHp: s.maxHp,
    speed: s.speed,
    armor: s.armor || 0,
    ballisticResist: s.ballisticResist || 0,
    slowResistance: s.slowResistance || 0,
    villageDamage: s.villageDamage || 1,
    isBoss: Boolean(s.isBoss),
    spawnOnDeath: s.spawnOnDeath || null,
    riderStats: item.riderStats || null,
    position,
    alive: true,
    slowFactor: 0,
    slowTimer: 0,
    stunTimer: 0,
    burnDps: 0,
    burnTimer: 0,
    bleedDps: 0,
    bleedTimer: 0,
  };
}

function damageEnemy(enemy, rawDamage, stats) {
  const effectiveArmor = Math.max(0, enemy.armor * (1 - Math.min(1, stats.armorPierce || 0)));
  let amount = rawDamage * (1 - effectiveArmor);
  amount = Math.max(1, amount);
  enemy.hp -= amount;
  if (enemy.hp <= 0) enemy.alive = false;
  return amount;
}

/**
 * Simula uma onda contra uma defesa fixa.
 * Retorna vazamentos (dano à vila), abates, duração e HP restante dos que vazaram.
 */
export function simulateWave(level, waveNumber, towers, { maxTime = 600 } = {}) {
  const waveDef = generateWavesForLevel(level, 1)[waveNumber - 1];
  const queue = spawnSchedule(waveDef);
  const enemies = [];
  const dt = 0.1;
  let time = 0;
  let kills = 0;
  let leakedDamage = 0;
  let leakedCount = 0;
  let ridersSpawned = 0;

  const collectDeaths = () => {
    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      if (enemy.alive) continue;
      enemies.splice(i, 1);
      if (enemy.position >= PATH_LENGTH) {
        leakedDamage += enemy.villageDamage;
        leakedCount += 1;
        continue;
      }
      kills += 1;
      if (enemy.spawnOnDeath && enemy.riderStats) {
        for (let r = 0; r < enemy.spawnOnDeath.count; r++) {
          enemies.push(
            makeEnemy(
              { typeId: enemy.spawnOnDeath.typeId, stats: enemy.riderStats },
              Math.max(0, enemy.position - r * 0.55)
            )
          );
          ridersSpawned += 1;
        }
      }
    }
  };

  while (time < maxTime && (queue.length > 0 || enemies.length > 0)) {
    time += dt;
    while (queue.length > 0 && queue[0].at <= time) {
      enemies.push(makeEnemy(queue.shift()));
    }

    // Buff do Sanfoneiro (maior bônus, sem acumular) acelera aliados no alcance.
    const buffFor = (tower) => {
      let best = 0;
      for (const src of towers) {
        if (src === tower || !(src.stats.buffFireRate > 0)) continue;
        if (Math.abs(src.position - tower.position) <= src.stats.range) {
          best = Math.max(best, src.stats.buffFireRate);
        }
      }
      return best;
    };

    // Torres atiram no inimigo mais avançado dentro do alcance.
    for (const tower of towers) {
      tower.cooldown -= dt;
      if (tower.cooldown > 0) continue;
      const inRange = enemies
        .filter((e) => e.alive && Math.abs(e.position - tower.position) <= tower.stats.range)
        .sort((a, b) => b.position - a.position);
      const target = inRange[0];
      if (!target) {
        tower.cooldown = 0;
        continue;
      }
      tower.cooldown = 1 / (tower.stats.fireRate * (1 + buffFor(tower)));
      const bossMult = target.isBoss ? tower.stats.bossBonus || 1 : 1;
      const victims =
        tower.stats.aoeRadius > 0
          ? enemies.filter(
              (e) => e.alive && Math.abs(e.position - target.position) <= tower.stats.aoeRadius
            )
          : [target];
      for (const victim of victims) {
        damageEnemy(victim, tower.stats.damage * (victim.isBoss ? bossMult : 1), tower.stats);
        if (!victim.alive) continue;
        if (tower.stats.slowFactor > 0) {
          const effective = Math.min(0.75, tower.stats.slowFactor * (1 - victim.slowResistance));
          if (effective >= victim.slowFactor) victim.slowFactor = effective;
          victim.slowTimer = Math.max(victim.slowTimer, tower.stats.slowDuration);
        }
        if (tower.stats.stunDuration > 0) {
          victim.stunTimer = Math.max(
            victim.stunTimer,
            tower.stats.stunDuration * (1 - victim.slowResistance * 0.7)
          );
        }
        if (tower.stats.burnDps > 0) {
          victim.burnDps = Math.max(victim.burnDps, tower.stats.burnDps);
          victim.burnTimer = Math.max(victim.burnTimer, tower.stats.burnDuration);
        }
        if (tower.stats.bleedDps > 0) {
          victim.bleedDps = Math.max(victim.bleedDps, tower.stats.bleedDps);
          victim.bleedTimer = Math.max(victim.bleedTimer, 3);
        }
      }
      collectDeaths();
    }

    // Inimigos avançam e sofrem dano contínuo.
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      if (enemy.burnTimer > 0) {
        enemy.burnTimer -= dt;
        damageEnemy(enemy, enemy.burnDps * dt, { armorPierce: 0.5 });
      }
      if (enemy.alive && enemy.bleedTimer > 0) {
        enemy.bleedTimer -= dt;
        damageEnemy(enemy, enemy.bleedDps * dt, { armorPierce: 0.8 });
      }
      if (!enemy.alive) continue;
      if (enemy.slowTimer > 0) {
        enemy.slowTimer -= dt;
        if (enemy.slowTimer <= 0) enemy.slowFactor = 0;
      }
      if (enemy.stunTimer > 0) enemy.stunTimer -= dt;
      const speed = enemy.stunTimer > 0 ? 0 : enemy.speed * (1 - enemy.slowFactor);
      enemy.position += speed * dt;
      if (enemy.position >= PATH_LENGTH) enemy.alive = false;
    }
    collectDeaths();
  }

  return {
    level,
    wave: waveNumber,
    durationSec: Number(time.toFixed(1)),
    kills,
    leakedDamage,
    leakedCount,
    ridersSpawned,
    investment: towers.reduce((acc, t) => acc + t.investment, 0),
    won: leakedDamage < 20,
  };
}

/** Orçamento total de Réis que o nível entrega (início + recompensas + bônus). */
export function levelReisBudget(level) {
  const waves = generateWavesForLevel(level, 1);
  return Math.round(
    getStartingReis(level) +
      waves.reduce(
        (acc, wave) =>
          acc +
          wave.completionBonus +
          wave.groups.reduce((sum, group) => sum + group.count * group.stats.reward, 0),
        0
      )
  );
}
