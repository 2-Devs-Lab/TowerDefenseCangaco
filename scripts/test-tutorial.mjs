import assert from 'node:assert/strict';
import { TutorialFlow, shouldOfferTutorial, TUTORIAL_STEPS } from '../src/ui/Tutorial.js';

// Save novo recebe oferta; quem já jogou/fez/pulou, não.
assert.equal(shouldOfferTutorial({ settings: {}, starsByLevel: {}, unlockedLevel: 1 }), true);
assert.equal(
  shouldOfferTutorial({ settings: { tutorialDone: true }, starsByLevel: {}, unlockedLevel: 1 }),
  false
);
assert.equal(
  shouldOfferTutorial({ settings: {}, starsByLevel: { 1: 2 }, unlockedLevel: 2 }),
  false
);
assert.equal(
  shouldOfferTutorial({ settings: { freePlayUnlocked: true }, starsByLevel: {}, unlockedLevel: 1 }),
  false
);
assert.equal(shouldOfferTutorial(null), false);

// Fluxo avança só no evento certo de cada passo.
const flow = new TutorialFlow();
assert.equal(flow.active, false);
flow.start();
assert.equal(flow.current.id, 'objetivo');
assert.equal(flow.notify('tower_placed'), false);
assert.equal(flow.notify('next'), true);
assert.equal(flow.current.id, 'construir');
assert.equal(flow.notify('wave_started'), false);
assert.equal(flow.notify('tower_placed'), true);
assert.equal(flow.current.id, 'onda');
assert.equal(flow.notify('wave_started'), true);
assert.equal(flow.current.id, 'ritmo');
assert.equal(flow.notify('next'), true);
assert.equal(flow.finished, true);
assert.equal(flow.active, false);

// Pular encerra de qualquer passo.
const skipped = new TutorialFlow();
skipped.start();
skipped.skip();
assert.equal(skipped.finished, true);
assert.equal(skipped.notify('next'), false);

assert.equal(TUTORIAL_STEPS.length, 4);
console.log('✓ Testes do tutorial (oferta, fluxo, pular) passaram com sucesso!');
