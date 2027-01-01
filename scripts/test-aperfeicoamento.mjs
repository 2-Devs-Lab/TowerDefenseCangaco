import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { TOWER_DEFS, computeTowerStats, getCharacterRigSpec } =
  await import('../src/entities/Tower.js');
const { initialQualityLevel, AdaptiveQuality } = await import('../src/core/AdaptiveQuality.js');
const { SoundManager } = await import('../src/audio/SoundManager.js');
const { TUTORIAL_STEPS } = await import('../src/ui/Tutorial.js');
const { CoopRoom } = await import('../src/core/Coop.js');
const { shouldAcceptCoopSeq } = await import('../src/network/CoopClient.js');

// Visual: arma fora do corpo nos 10 e escala cartoon dos mobs preservada.
for (const typeId of Object.keys(TOWER_DEFS)) {
  const rig = getCharacterRigSpec(typeId);
  assert.ok(rig.weaponRearZ > rig.bodyFrontZ, `${typeId}: arma fora do corpo`);
}
const enemySource = read('src/entities/Enemy.js');
assert.match(enemySource, /_bodyBaseScale = \{ x: s \* 1\.14, y: s \* 0\.94, z: s \* 1\.14 \}/);
assert.match(enemySource, /popScale\(this\._animTime/);
assert.match(read('src/scene/MapBuilder.js'), /_animatedDecor\.length >= 42/);
assert.match(read('src/scene/AssetFactory.js'), /userData\.sway/);

// Balanceamento: Lampião continua o mais forte e único, sem esmagar o resto.
const maxDps = (typeId) => {
  const def = TOWER_DEFS[typeId];
  return Math.max(
    ...Object.keys(def.specs).map((specId) => {
      const s = computeTowerStats(def, 4, specId, 5);
      return s.damage * s.fireRate * (1 + s.critChance * (s.critMult - 1));
    })
  );
};
assert.ok(maxDps('lampiao') > maxDps('luneta'), 'Lampião segue lendário');
assert.ok(maxDps('lampiao') < maxDps('luneta') * 2.8, 'Lampião sem pico absurdo');
assert.ok(computeTowerStats(TOWER_DEFS.sanfoneiro, 1).buffFireRate >= 0.2);
assert.ok(computeTowerStats(TOWER_DEFS.curandeira, 1).healPerSec >= 0.08);

// Tutorial: gesto de puxar o boneco, curto e sem card.
const buildStep = TUTORIAL_STEPS.find((step) => step.id === 'construir');
assert.match(buildStep.title, /Puxe o boneco/);
assert.match(buildStep.text, /Segure um boneco/);
assert.ok(buildStep.text.length < 150, 'tutorial curto');
assert.match(read('src/ui/Tutorial.js'), /tutorial-gesture-boneco/);
assert.match(read('src/ui/styles/cordel.css'), /@keyframes tutorialDrag/);
assert.match(read('src/ui/styles/cordel.css'), /reduce-motion.*tutorial-gesture/s);

// Performance: celular não começa em high; áudio encolhe em 4x/6x.
assert.equal(initialQualityLevel({ coarsePointer: true, viewportWidth: 390 }), 'medium');
assert.equal(
  initialQualityLevel({ coarsePointer: true, viewportWidth: 390, hardwareConcurrency: 4 }),
  'low'
);
assert.equal(initialQualityLevel({ viewportWidth: 1440 }), 'high');
const quality = new AdaptiveQuality({ start: 'medium', downSamples: 2 });
assert.equal(quality.sample(30), null);
assert.equal(quality.sample(30), 'low', 'desce rápido sob pressão');
const sound = new SoundManager(false, false);
assert.equal(sound.setGameSpeed(1), 30);
assert.equal(sound.setGameSpeed(4), 20);
assert.equal(sound.setGameSpeed(6), 16);
sound._voices = new Set(Array.from({ length: 10 }, () => ({})));
assert.equal(sound._claimVoice(true), -1, 'camada opcional cede em 6x');

// Coop: revisão sobe, pausa/velocidade idempotentes, seq velha descartada.
const room = new CoopRoom({ code: 'SERTAO-POLISH', host: { id: 1, username: 'dono' } });
room.addPlayer({ id: 2, username: 'parceiro' });
room.setReady(2, true);
room.start(1);
const revision = room.snapshot(1).revision;
assert.ok(revision > 0);
assert.equal(room.setPaused(2, true).event.changed, true);
assert.equal(room.setPaused(1, true).event.changed, false, 'pausa repetida não avisa de novo');
assert.equal(room.setSpeed(2, 6).event.changed, true);
assert.equal(room.setSpeed(1, 6).event.changed, false);
assert.ok(room.snapshot(1).revision > revision, 'revisão acompanha o estado');
assert.equal(shouldAcceptCoopSeq(10, 11), true);
assert.equal(shouldAcceptCoopSeq(10, 10), false);
assert.equal(shouldAcceptCoopSeq(10, 9), false);
assert.match(read('server/coop.mjs'), /entry\.seq/);
assert.match(read('src/network/CoopClient.js'), /_scheduleReconnect/);
assert.match(read('src/main.js'), /addEventListener\('online'/);

console.log('✓ Aperfeiçoamento geral: visual, balanceamento, tutorial, performance e coop.');
