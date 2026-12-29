import assert from 'node:assert/strict';
import { sanitizeTelemetryInput, summarizeTelemetryRows } from '../server/security.mjs';

// Eventos válidos passam só com evento/nível/duração limitados.
assert.deepEqual(sanitizeTelemetryInput({ event: 'level_start', level: 1 }), {
  event: 'level_start',
  level: 1,
  durationSec: 0,
});
assert.deepEqual(
  sanitizeTelemetryInput({ event: 'level_abandon', level: 100, durationSec: 999999, userId: 7 }),
  { event: 'level_abandon', level: 100, durationSec: 6 * 60 * 60 }
);

// Inválidos são rejeitados (sem vazar campo identificador).
assert.equal(sanitizeTelemetryInput({ event: 'level_cheat', level: 1 }), null);
assert.equal(sanitizeTelemetryInput({ event: 'level_start', level: 0 }), null);
assert.equal(sanitizeTelemetryInput({ event: 'level_start', level: 101 }), null);
assert.equal(sanitizeTelemetryInput({ event: 'level_start', level: 1.5 }), null);
assert.equal(sanitizeTelemetryInput(null), null);
assert.equal(sanitizeTelemetryInput('level_start'), null);

// Resumo agregado por nível com taxa de abandono e duração média.
const summary = summarizeTelemetryRows([
  { level: 2, event: 'level_start', event_count: '10', total_duration_sec: '0' },
  { level: 1, event: 'level_start', event_count: 20, total_duration_sec: 0 },
  { level: 1, event: 'level_complete', event_count: 12, total_duration_sec: 3600 },
  { level: 1, event: 'level_abandon', event_count: 5, total_duration_sec: 300 },
  { level: 2, event: 'level_abandon', event_count: 10, total_duration_sec: 60 },
  { level: 999, event: 'level_start', event_count: 1, total_duration_sec: 0 },
]);
assert.deepEqual(summary, [
  {
    level: 1,
    starts: 20,
    completes: 12,
    abandons: 5,
    abandonRate: 0.25,
    avgCompleteDurationSec: 300,
  },
  { level: 2, starts: 10, completes: 0, abandons: 10, abandonRate: 1, avgCompleteDurationSec: 0 },
]);
assert.deepEqual(summarizeTelemetryRows([]), []);

console.log('✓ Testes de telemetria (validação e resumo agregado) passaram com sucesso!');
