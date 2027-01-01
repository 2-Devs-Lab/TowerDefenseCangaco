import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const {
  COOP_MAX_PLAYERS,
  COOP_QUICK_CHAT,
  COOP_TOWER_CATALOG,
  CoopRoom,
  ROAD_PLACEMENT_CLEARANCE,
  buildCoopRoutes,
  buildPlacementGrid,
  distanceToRoutes,
  sampleRoutePoints,
  coopCreditsReward,
  coopMapSpec,
  coopRoomUrl,
  generateRoomCode,
  parseCoopRoomParam,
  parseRoomCode,
  scaleWavesForCoop,
} = await import('../src/core/Coop.js');
const { generateWavesForLevel } = await import('../src/campaign/WaveGenerator.js');
const { getStartingReis, getWaveCompletionBonus } =
  await import('../src/campaign/BalanceCurves.js');
const { TOWER_DEFS } = await import('../src/entities/Tower.js');
const { CoopService } = await import('../server/coop.mjs');
const { GameEngine } = await import('../src/core/GameEngine.js');
const { GameState, GAME_PHASE } = await import('../src/core/GameState.js');
const { EventBus } = await import('../src/core/EventBus.js');
const { RateLimiter } = await import('../server/security.mjs');

// Código compartilhável e link ?sala=
const code = generateRoomCode(() => 0.5);
assert.match(code, /^SERTAO-[A-HJ-KM-NP-Z2-9]{4}$/);
assert.equal(parseRoomCode('sertao-7k2p'), 'SERTAO-7K2P');
assert.equal(parseRoomCode('7K2P'), 'SERTAO-7K2P');
assert.equal(parseRoomCode('SERTAO-IO01'), null, 'letras ambíguas rejeitadas');
assert.equal(parseRoomCode('lixo'), null);
assert.equal(parseCoopRoomParam('?sala=SERTAO-7K2P'), 'SERTAO-7K2P');
assert.equal(
  coopRoomUrl('https://jogo.exemplo/', 'SERTAO-7K2P'),
  'https://jogo.exemplo/?sala=SERTAO-7K2P'
);

// Mapa maior, metade das vidas, dificuldade escala com o bando
const spec2 = coopMapSpec(2);
const spec10 = coopMapSpec(10);
assert.ok(spec2.mapSize > 22, 'mapa coop maior que o solo');
assert.ok(spec10.mapSize > spec2.mapSize, 'mapa cresce com o bando');
assert.ok(spec10.gridCols > spec2.gridCols, 'grade maior com mais jogadores');
assert.equal(spec2.maxLives, 10, 'vidas pela metade (20 -> 10)');
assert.equal(spec10.maxLives, 10);
assert.ok(spec10.entrances > spec2.entrances, 'mais entradas com mais jogadores');
assert.ok(spec10.hpMultiplier > spec2.hpMultiplier && spec2.hpMultiplier > 1);
assert.ok(spec10.countMultiplier > spec2.countMultiplier && spec2.countMultiplier > 1);
assert.ok(spec10.extraBosses > 0 && spec10.extraCarts > 0, 'chefes/bois extras no bando grande');

// Rotas determinísticas e grade compartilhada cliente/servidor
const a = buildCoopRoutes(20, 6);
const b = buildCoopRoutes(20, 6);
assert.deepEqual(a.routes, b.routes, 'mesmas rotas para todo o bando');
assert.equal(a.routes.length, a.spec.entrances);
const grid = buildPlacementGrid({
  routes: a.routes,
  villagePos: a.villagePos,
  spawnPositions: a.spawnPositions,
  gridCols: a.spec.gridCols,
  gridRows: a.spec.gridRows,
  cellSize: a.spec.cellSize,
});
const buildable = grid.flat().filter((c) => c.buildable);
assert.ok(buildable.length > 80, `espaço de construção no mapa maior (${buildable.length})`);
assert.ok(
  grid[0].every((c) => !c.buildable),
  'borda reservada'
);

// Ondas escaladas sem mutar as originais
const soloWaves = generateWavesForLevel(30, 3);
const coopWaves = scaleWavesForCoop(soloWaves, 6);
const total = (waves) => waves.reduce((acc, w) => acc + w.totalEnemies, 0);
assert.ok(total(coopWaves) > total(soloWaves) * 1.8, 'horda coop bem maior');
const soloHp = soloWaves[9].groups[0].stats.maxHp;
assert.ok(coopWaves[9].groups[0].stats.maxHp > soloHp * 2, 'HP coop escala');
assert.equal(soloWaves[9].groups[0].stats.maxHp, soloHp, 'onda solo intacta');
const bosses = (waves) =>
  waves
    .flatMap((w) => w.groups)
    .filter((g) => g.stats.isBoss)
    .reduce((acc, g) => acc + g.count, 0);
assert.ok(bosses(coopWaves) > bosses(soloWaves), 'chefes extras nas ondas 5/10');

// Catálogo econômico do servidor espelha TOWER_DEFS
for (const [id, def] of Object.entries(TOWER_DEFS)) {
  const catalog = COOP_TOWER_CATALOG[id];
  assert.ok(catalog, `catálogo coop tem ${id}`);
  assert.equal(catalog.cost, def.cost, `${id} custo`);
  assert.deepEqual(catalog.upgradeCosts, def.upgradeCosts, `${id} upgrades`);
  assert.equal(catalog.specCost, def.specCost, `${id} especialização`);
  assert.equal(catalog.overchargeBaseCost, def.overchargeBaseCost, `${id} sobrecarga`);
  assert.deepEqual(catalog.specs, Object.keys(def.specs), `${id} specs`);
  assert.equal(catalog.unlockAchievementId, def.unlockAchievementId, `${id} liberação`);
}

// Sala: espera, pronto, dono, transferência e teto de 10
const room = new CoopRoom({
  code: 'SERTAO-TEST',
  host: { id: 1, username: 'dono' },
  level: 10,
  startingReisForLevel: getStartingReis,
  waveBonusFor: getWaveCompletionBonus,
});
assert.equal(room.addPlayer({ id: 2, username: 'parceiro' }).ok, true);
assert.equal(room.start(2).ok, false, 'só o dono inicia');
assert.equal(room.start(1).ok, false, 'precisa todo mundo pronto');
room.setReady(2, true);
assert.equal(room.setLevel(2, 20).ok, false, 'só o dono escolhe nível');
room.setLevel(1, 20);
const started = room.start(1);
assert.equal(started.ok, true);
assert.equal(room.maxLives, 10, 'metade das vidas na partida');
assert.ok(room.players.get(1).reis > 0 && room.players.get(2).reis > 0, 'Réis individuais');
assert.equal(room.addPlayer({ id: 3, username: 'atrasado' }).ok, false, 'não entra no meio');

const full = new CoopRoom({ code: 'SERTAO-FULL', host: { id: 1, username: 'dono' } });
for (let i = 2; i <= COOP_MAX_PLAYERS; i++) {
  assert.equal(full.addPlayer({ id: i, username: `p${i}` }).ok, true);
}
assert.equal(full.addPlayer({ id: 99, username: 'extra' }).ok, false, 'teto de 10');
full.removePlayer(1);
assert.equal(full.hostId, 2, 'dono transfere ao sair');

// Posicionamento/economia validados pelo servidor
const cell = room.grid.flat().find((c) => c.buildable);
const placed = room.placeTower(1, { typeId: 'volante', row: cell.row, col: cell.col });
assert.equal(placed.ok, true);
const towerKey = placed.event.tower.key;
assert.equal(
  room.placeTower(2, { typeId: 'volante', row: cell.row, col: cell.col }).ok,
  false,
  'célula ocupada'
);
assert.equal(room.placeTower(1, { typeId: 'volante', row: 0, col: 0 }).ok, false, 'borda inválida');
assert.equal(room.upgradeTower(2, { key: towerKey }).ok, false, 'só o dono evolui');
room.players.get(1).reis = 100000;
assert.equal(room.upgradeTower(1, { key: towerKey }).ok, true);
assert.equal(room.upgradeTower(1, { key: towerKey }).ok, true);
assert.equal(room.specializeTower(1, { key: towerKey, specId: 'eagle_eye' }).ok, true);
assert.equal(room.overchargeTower(1, { key: towerKey }).ok, true);
const reisBeforeSell = room.players.get(1).reis;
assert.equal(room.sellTower(1, { key: towerKey }).ok, true);
assert.ok(room.players.get(1).reis > reisBeforeSell, 'venda devolve 70%');

// Poder com cooldown e alvo validado
assert.equal(
  room.usePower(1, { powerId: 'dinamite', x: 999, z: 0 }).ok,
  false,
  'alvo fora do mapa'
);
assert.equal(room.usePower(1, { powerId: 'dinamite', x: 0, z: 0 }).ok, true);
assert.equal(room.usePower(1, { powerId: 'dinamite', x: 0, z: 0 }).ok, false, 'cooldown');

// Ondas, abate deduplicado, vazamento e vitória autoritativa
assert.equal(room.startWave(2).ok, false, 'só o dono chama onda');
assert.equal(room.startWave(1).event.wave, 1);
const kill = room.reportKill(2, { enemyUid: 'w1s0', ownerId: 1, reward: 25 });
assert.equal(kill.event.type, 'kill_credited');
const reisAfterKill = room.players.get(1).reis;
assert.equal(
  room.reportKill(1, { enemyUid: 'w1s0', ownerId: 1, reward: 25 }).event.type,
  'kill_duplicate'
);
assert.equal(room.players.get(1).reis, reisAfterKill, 'abate não credita duas vezes');
assert.equal(room.reportLeak(2, { enemyUid: 'w1s1', damage: 1 }).event.lives, 9);
assert.equal(room.reportLeak(1, { enemyUid: 'w1s1', damage: 1 }).event.type, 'leak_duplicate');
assert.equal(room.lives, 9, 'vazamento desconta uma vez');
assert.equal(room.reportHeal(1, { amount: 1 }).ok, false, 'sem Curandeira não cura');
const healerCell = room.grid
  .flat()
  .find((c) => c.buildable && !(c.row === cell.row && c.col === cell.col));
room.players.get(1).reis = 100000;
assert.equal(
  room.placeTower(1, { typeId: 'curandeira', row: healerCell.row, col: healerCell.col }).ok,
  true
);
assert.equal(room.reportHeal(1, { amount: 1 }).event.lives, 10, 'cura respeita teto');
for (let wave = 1; wave <= 10; wave++) {
  if (wave > 1) assert.equal(room.startWave(1).event.wave, wave);
  const done = room.reportWaveComplete(2, { wave });
  if (wave < 10) assert.equal(done.event.type, 'wave_completed');
  else {
    assert.equal(done.event.type, 'match_victory');
    assert.ok(done.event.creditsEach > 0, 'créditos para todos');
  }
}
assert.equal(room.phase, 'victory');
assert.equal(room.claimReward(), true);
assert.equal(room.claimReward(), false, 'recompensa uma vez por sala');
// Sem limites coop depois da vitória
assert.equal(room.startEndless(1).ok, true);
assert.equal(room.startWave(1).event.endlessWave, 1);
room.reportWaveComplete(1, { wave: 11 });
assert.equal(room.endlessWaves, 1);
const defeat = room.reportLeak(1, { enemyUid: 'w11s0', damage: 5 });
room.reportLeak(1, { enemyUid: 'w11s1', damage: 5 });
assert.equal(room.phase, 'defeat');
assert.ok(defeat.ok);

// Chat rápido só com frases do catálogo
assert.ok(COOP_QUICK_CHAT.length >= 8);
assert.equal(room.chat(1, { phraseId: 'ajuda' }).ok, true);
assert.equal(room.chat(1, { phraseId: 'texto livre' }).ok, false);

// Recompensa com teto anti-farm
assert.ok(coopCreditsReward(100, 10, 3) <= 320);
assert.ok(coopCreditsReward(50, 6, 3) > coopCreditsReward(50, 2, 3));

// Servidor: login é pré-requisito da rota; serviço valida sala/estoque
const queries = [];
const service = new CoopService({
  isDbReady: () => true,
  query: async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('SELECT achievements_json')) {
      return {
        rows: [
          {
            achievements_json: { unlocked: {}, stats: {} },
            power_stock_json: { dinamite: 1 },
            unlocked_level: 5,
          },
        ],
      };
    }
    return { rows: [] };
  },
  createLimiter: new RateLimiter({ windowMs: 60000, max: 10 }),
  joinLimiter: new RateLimiter({ windowMs: 60000, max: 30 }),
  actionLimiter: new RateLimiter({ windowMs: 60000, max: 240 }),
});
const host = { id: 1, username: 'dono' };
const guest = { id: 2, username: 'parceiro' };
const created = service.createRoom(host, { level: 5 }, 'ip');
assert.equal(created.status, 201);
const roomCode = created.room.code;
assert.equal(service.joinRoom(guest, 'SERTAO-XXXX', 'ip').status, 404);
assert.equal(service.joinRoom(guest, roomCode, 'ip').status, 200);
await service.act(guest, roomCode, { type: 'ready', ready: true }, 'ip');
const startResult = await service.act(host, roomCode, { type: 'start' }, 'ip');
assert.equal(startResult.event.type, 'match_started');
// Personagem bloqueado na conta não posiciona (Luneta sem conquista)
const entry = service.rooms.get(roomCode);
const freeCell = entry.room.grid.flat().find((c) => c.buildable);
const locked = await service.act(
  host,
  roomCode,
  { type: 'place_tower', typeId: 'luneta', row: freeCell.row, col: freeCell.col },
  'ip'
);
assert.equal(locked.status, 403, 'liberação conferida no servidor');
// Poder baixa estoque no banco uma vez; segunda vez sem estoque/cooldown
const power1 = await service.act(
  host,
  roomCode,
  { type: 'use_power', powerId: 'dinamite', x: 0, z: 0 },
  'ip'
);
assert.equal(power1.status, 200);
assert.ok(queries.some((q) => q.sql.includes('UPDATE user_progress SET power_stock_json')));
const power2 = await service.act(
  guest,
  roomCode,
  { type: 'use_power', powerId: 'dinamite', x: 0, z: 0 },
  'ip'
);
assert.equal(power2.status, 200, 'estoque do stub ainda tinha 1 para o parceiro');
// Expiração limpa salas
service.sweep(Date.now() + 3 * 60 * 60 * 1000);
assert.equal(service.rooms.size, 0, 'sala expirada removida');

// Integração cliente/servidor presente no código
const server = read('server.mjs');
assert.ok(server.includes('/api/coop/rooms'), 'rotas coop no servidor');
assert.ok(server.includes('Faça login para jogar coop'), 'coop exige login');
assert.ok(server.includes('text/event-stream'), 'tempo real via SSE');
const main = read('src/main.js');
assert.ok(main.includes('parseCoopRoomParam'), 'link ?sala= tratado');
assert.ok(main.includes('scaleWavesForCoop'), 'ondas coop escaladas no cliente');
assert.ok(main.includes('report_kill') && main.includes('report_leak'), 'relatos deduplicados');
const camp = read('src/ui/CampMenu.js');
assert.ok(camp.includes('Coop em Sala'), 'botão coop no acampamento');
const camera = read('src/scene/IsometricCamera.js');
assert.ok(camera.includes('setMapSize'), 'câmera enquadra mapa maior');

// --- Issue #92: tab não para, pausa global e saída limpa ---

// Motor: solo corta o delta (tab pausa o relógio); coop recupera o
// tempo real em sub-passos limitados, sem renderizar em fundo.
{
  const bus = new EventBus();
  const state = new GameState(bus);
  state.setPhase(GAME_PHASE.PLAYING);
  const engine = new GameEngine({ gameState: state, eventBus: bus });
  let simTime = 0;
  let maxStep = 0;
  let renders = 0;
  engine.addSimUpdater((dt) => {
    simTime += dt;
    maxStep = Math.max(maxStep, dt);
  });
  engine.addRenderer(() => {
    renders += 1;
  });
  engine.stepFrame(10); // solo: 10s de tab viram só o clamp de 0,05s
  assert.ok(Math.abs(simTime - 0.05) < 1e-9, 'solo mantém clamp anti-salto');
  engine.setRealtimeCatchUp(true);
  simTime = 0;
  engine.stepFrame(10, { render: false }); // coop: recupera os 10s
  assert.ok(Math.abs(simTime - 10) < 1e-6, 'coop recupera tempo real do tab');
  assert.ok(maxStep <= 0.033 + 1e-9, 'catch-up em sub-passos seguros');
  assert.equal(renders, 1, 'sem renderizar com a aba oculta');
  simTime = 0;
  engine.stepFrame(3600); // teto de catch-up
  assert.ok(Math.abs(simTime - engine.maxCatchUpSeconds) < 1e-6, 'catch-up limitado');
  state.setSpeed(4);
  simTime = 0;
  engine.stepFrame(2);
  assert.ok(Math.abs(simTime - 8) < 1e-6, 'catch-up respeita velocidade da sala');
  engine.setRealtimeCatchUp(false);
}

// Pausa/velocidade globais: qualquer jogador, estado no snapshot.
{
  const r = new CoopRoom({ code: 'SERTAO-PAUSA', host: { id: 1, username: 'dono' } });
  r.addPlayer({ id: 2, username: 'parceiro' });
  assert.equal(r.setPaused(2, true).ok, false, 'sem partida não pausa');
  r.setReady(2, true);
  r.start(1);
  const paused = r.setPaused(2, true);
  assert.equal(paused.ok, true, 'parceiro pausa para todos');
  assert.equal(paused.event.pausedBy.username, 'parceiro', 'aviso de quem pausou');
  assert.equal(r.snapshot(1).paused, true, 'snapshot leva a pausa (reconexão/tab)');
  assert.equal(r.snapshot(1).pausedBy.id, 2);
  assert.equal(r.setPaused(99, false).ok, false, 'quem não está na sala não pausa');
  const resumed = r.setPaused(1, false);
  assert.equal(resumed.ok, true, 'qualquer um retoma');
  assert.equal(r.snapshot(2).paused, false);
  assert.equal(r.snapshot(2).pausedBy, null);
  assert.equal(r.setSpeed(2, 4).ok, true, 'parceiro muda velocidade do bando');
  assert.equal(r.snapshot(1).speed, 4, 'velocidade consistente no snapshot');
  assert.equal(r.setSpeed(2, 3).ok, false, 'velocidade inválida recusada');
  // Chamar onda despausa para todos.
  r.setPaused(2, true);
  r.startWave(1);
  assert.equal(r.paused, false, 'onda nova retoma o bando');
  assert.equal(r.pausedBy, null);
}

// Saída limpa: remover do servidor libera criar/entrar em outra sala.
{
  const svc = new CoopService({
    isDbReady: () => true,
    query: async () => ({ rows: [] }),
    createLimiter: new RateLimiter({ windowMs: 60000, max: 10 }),
    joinLimiter: new RateLimiter({ windowMs: 60000, max: 30 }),
    actionLimiter: new RateLimiter({ windowMs: 60000, max: 240 }),
  });
  const a = { id: 1, username: 'a' };
  const b = { id: 2, username: 'b' };
  const first = svc.createRoom(a, { level: 1 }, 'ip');
  svc.joinRoom(b, first.room.code, 'ip');
  await svc.act(b, first.room.code, { type: 'ready', ready: true }, 'ip');
  await svc.act(a, first.room.code, { type: 'start' }, 'ip');
  assert.equal(svc.createRoom(a, { level: 1 }, 'ip').status, 409, 'em partida não cria outra sala');
  const left = await svc.act(a, first.room.code, { type: 'leave' }, 'ip');
  assert.equal(left.status, 200, 'sair remove do servidor');
  assert.equal(svc.rooms.get(first.room.code).room.players.has(1), false, 'vínculo removido');
  assert.equal(svc.rooms.get(first.room.code).room.hostId, 2, 'dono transfere');
  const second = svc.createRoom(a, { level: 1 }, 'ip');
  assert.equal(second.status, 201, 'depois de sair cria outra sala sem resíduo');
  assert.notEqual(second.room.code, first.room.code);
  // Último a sair apaga a sala.
  await svc.act(b, first.room.code, { type: 'leave' }, 'ip');
  assert.equal(svc.rooms.has(first.room.code), false, 'sala vazia removida');
}

// Cliente: confirmação de menu, ressincronização e relógio coop ligados.
{
  const mainSrc = read('src/main.js');
  assert.ok(mainSrc.includes('_coopConfirmLeave'), 'menu em coop pede confirmação');
  assert.ok(mainSrc.includes('visibilitychange'), 'volta do tab ressincroniza');
  assert.ok(mainSrc.includes('setRealtimeCatchUp'), 'coop liga relógio de tempo real');
  const hud = read('src/ui/HudController.js');
  assert.ok(hud.includes('showCoopLeaveConfirm'), 'modal de confirmação na HUD');
  const html = read('index.html');
  assert.ok(html.includes('Sair da sala?'), 'texto da confirmação');
  assert.ok(html.includes('Continuar jogando'), 'cancelar mantém na partida');
  const client = read('src/network/CoopClient.js');
  assert.ok(client.includes('resync()'), 'cliente ressincroniza via snapshot');
}

// Estrada: nenhuma célula construível sobre a curva real (Catmull-Rom do
// Three), em todos os 120 níveis/biomas/capítulo 2 e nos tamanhos de coop.
{
  const THREE = await import('three');
  const { generateLevelConfig } = await import('../src/campaign/LevelGenerator.js');
  const threePoints = (routes) =>
    routes.map((route) =>
      new THREE.CatmullRomCurve3(
        route.map((p) => new THREE.Vector3(p.x, 0, p.z)),
        false,
        'catmullrom',
        0.42
      )
        .getPoints(240)
        .map((p) => ({ x: p.x, z: p.z }))
    );
  const auditGrid = (routes, grid, label) => {
    const sampled = threePoints(routes);
    const buildableCells = grid.flat().filter((c) => c.buildable);
    assert.ok(
      buildableCells.length >= 35,
      `${label}: espaço para construir (${buildableCells.length})`
    );
    for (const cell of buildableCells) {
      assert.ok(
        distanceToRoutes(cell.x, cell.z, sampled) >= ROAD_PLACEMENT_CLEARANCE - 0.02,
        `${label}: célula ${cell.row},${cell.col} fora da estrada`
      );
      assert.equal(cell.blockedReason, null, `${label}: construível sem motivo de bloqueio`);
    }
    for (const reason of ['border', 'road', 'village', 'spawn']) {
      assert.ok(
        grid.flat().some((c) => c.blockedReason === reason && !c.buildable),
        `${label}: ${reason} bloqueado`
      );
    }
  };
  // Amostragem pura bate com a curva do Three.
  const probe = generateLevelConfig(10).routes[0];
  const pure = sampleRoutePoints(probe, 24);
  const three = threePoints([probe])[0];
  assert.ok(pure.length > 100 && three.length > 100, 'curva amostrada');
  assert.ok(
    Math.abs(pure[Math.floor(pure.length / 2)].x - three[Math.floor(three.length / 2)].x) < 0.05,
    'amostragem pura acompanha o Three'
  );
  for (let level = 1; level <= 120; level++) {
    const cfg = generateLevelConfig(level);
    auditGrid(
      cfg.routes,
      buildPlacementGrid({
        routes: cfg.routes,
        villagePos: cfg.villagePos,
        spawnPositions: cfg.spawnPositions,
        gridCols: 15,
        gridRows: 15,
        cellSize: 1.36,
      }),
      `nível ${level} ${cfg.biome.id}`
    );
  }
  for (const players of [1, 2, 4, 7, 10]) {
    for (const level of [1, 50, 101, 120]) {
      const coop = buildCoopRoutes(level, players);
      auditGrid(
        coop.routes,
        buildPlacementGrid({
          routes: coop.routes,
          villagePos: coop.villagePos,
          spawnPositions: coop.spawnPositions,
          gridCols: coop.spec.gridCols,
          gridRows: coop.spec.gridRows,
          cellSize: coop.spec.cellSize,
        }),
        `coop ${players} nível ${level}`
      );
    }
  }
  // Servidor recusa estrada/vila/entrada/borda, não só a prévia do cliente.
  const roadRoom = new CoopRoom({
    code: 'SERTAO-ROAD',
    host: { id: 1, username: 'dono' },
    level: 10,
  });
  roadRoom.start(1);
  roadRoom.players.get(1).reis = 100000;
  for (const reason of ['road', 'village', 'spawn', 'border']) {
    const blocked = roadRoom.grid.flat().find((c) => c.blockedReason === reason);
    assert.equal(
      roadRoom.placeTower(1, { typeId: 'volante', row: blocked.row, col: blocked.col }).ok,
      false,
      `servidor recusa ${reason}`
    );
    assert.equal(
      roadRoom.placeHero(1, { heroId: 'ze_do_rifle', row: blocked.row, col: blocked.col }).ok,
      false,
      `servidor recusa herói em ${reason}`
    );
  }
  const mapBuilder = read('src/scene/MapBuilder.js');
  assert.match(
    mapBuilder,
    /const roadScale = 22 \/ mapSize;/,
    'estrada com largura constante no coop'
  );
  assert.match(
    mapBuilder,
    /isCoop[\s\S]*?\? 0[\s\S]*?: Math\.min\(/,
    'decoração interior não diverge do servidor coop'
  );
  assert.match(mapBuilder, /cell\.blockedReason = 'decor';/, 'decoração solo bloqueia a célula');
  const placement = read('src/systems/GridPlacementSystem.js');
  assert.match(
    placement,
    /_isValidPlacement\(cell\)[\s\S]*?!cell\.buildable \|\| cell\.tower/,
    'prévia usa a mesma validade'
  );
  console.log('✓ Estrada: 120 níveis, capítulo 2 e coop sem personagem sobre a trilha');
}

console.log(
  '✓ Testes do coop em salas (código, mapa maior, metade das vidas, escala, sala autoritativa e SSE) passaram!'
);
