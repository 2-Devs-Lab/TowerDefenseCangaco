import assert from 'node:assert/strict';
import { PRNG, levelSeed, clamp, lerp, smoothstep, dist2D } from '../src/utils/index.js';
import { EventBus, GameState, GameEngine, GAME_PHASE } from '../src/core/index.js';

// 1. PRNG determinístico (TASK-01.5)
const a = new PRNG(levelSeed(42, 7));
const b = new PRNG(levelSeed(42, 7));
const seqA = Array.from({ length: 20 }, () => a.next());
const seqB = Array.from({ length: 20 }, () => b.next());
assert.deepEqual(seqA, seqB, 'PRNG deve produzir sequência idêntica para mesma seed');
assert.notEqual(levelSeed(1, 1), levelSeed(1, 2), 'Seeds de ondas distintas devem diferir');

const list = [1, 2, 3, 4, 5];
const shufA = new PRNG(99).shuffle(list);
const shufB = new PRNG(99).shuffle(list);
assert.deepEqual(shufA, shufB, 'Shuffle deve ser determinístico');
assert.deepEqual(list, [1, 2, 3, 4, 5], 'Shuffle não pode mutar array original');

// 2. MathUtils
assert.equal(clamp(15, 0, 10), 10);
assert.equal(lerp(0, 100, 0.25), 25);
assert.equal(smoothstep(0, 1, 0.5), 0.5);
assert.equal(dist2D(0, 0, 3, 4), 5);

// 3. EventBus + GameState (TASK-01.2)
const bus = new EventBus();
const state = new GameState(bus);
const phases = [];
bus.on('state:phase', ({ phase }) => phases.push(phase));

state.setPhase(GAME_PHASE.PLAYING);
assert.equal(state.phase, GAME_PHASE.PLAYING);
state.togglePause();
assert.equal(state.phase, GAME_PHASE.PAUSED);
assert.equal(state.isPaused, true);
state.togglePause();
assert.equal(state.phase, GAME_PHASE.PLAYING);
assert.deepEqual(phases, [GAME_PHASE.PLAYING, GAME_PHASE.PAUSED, GAME_PHASE.PLAYING]);

assert.equal(state.spendReis(50), true);
assert.equal(state.reis, 100);
assert.equal(state.spendReis(999), false);
assert.equal(state.reis, 100);

state.damageVillage(20);
assert.equal(state.lives, 0);
assert.equal(state.phase, GAME_PHASE.DEFEAT);

// 4. GameEngine sub-stepping em 4x e pausa (TASK-01.2)
state.resetForLevel({ level: 1, lives: 20, reis: 150 });
state.setPhase(GAME_PHASE.PLAYING);
state.setSpeed(4);

const engine = new GameEngine({ gameState: state, eventBus: bus, maxRawDt: 0.05, maxSimStep: 0.033 });
const simSteps = [];
let realtimeCalls = 0;
let renderCalls = 0;

engine.addSimUpdater((dt) => simSteps.push(dt));
engine.addRealtimeUpdater(() => { realtimeCalls += 1; });
engine.addRenderer(() => { renderCalls += 1; });

// rawDt = 0.04 * 4x = 0.16s -> deve dividir em múltiplos sub-steps <= 0.033s
engine.stepFrame(0.04);
assert.ok(simSteps.length >= 5, `Esperado >= 5 sub-steps em 4x, obteve ${simSteps.length}`);
assert.ok(simSteps.every((s) => s <= 0.0330001), 'Nenhum sub-step pode exceder maxSimStep');
const totalSim = simSteps.reduce((acc, v) => acc + v, 0);
assert.ok(Math.abs(totalSim - 0.16) < 1e-6, `Soma dos sub-steps deveria ser 0.16, obteve ${totalSim}`);
assert.equal(realtimeCalls, 1);
assert.equal(renderCalls, 1);

// Em pausa: simulação congela, mas câmera/render continuam ativos
const prevCount = simSteps.length;
state.togglePause();
engine.stepFrame(0.04);
assert.equal(simSteps.length, prevCount, 'Simulação não pode avançar durante pausa');
assert.equal(realtimeCalls, 2, 'Câmera/tempo real deve continuar rodando durante pausa');
assert.equal(renderCalls, 2, 'Renderização deve continuar rodando durante pausa');

console.log('✓ Todos os testes da EPIC-01 passaram com sucesso!');
