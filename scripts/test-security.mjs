import assert from 'node:assert/strict';

// Segredo forte só para este processo de teste (não é segredo real).
process.env.JWT_SECRET = 'teste-local-apenas-com-mais-de-32-caracteres-1234567890';
delete process.env.DATABASE_URL;
delete process.env.ALLOW_INSECURE_DEV_JWT_SECRET;

const { assertJwtConfig, isStrongJwtSecret, buildSessionCookie, isSecureRequest } =
  await import('../server/auth.mjs');
const { RateLimiter, sanitizeMatchInput, sanitizeProgressInput } =
  await import('../server/security.mjs');

// 1. JWT: placeholder público e segredo curto são recusados
assert.equal(isStrongJwtSecret('volante-sertao-dev-secret-change-in-production'), false);
assert.equal(isStrongJwtSecret('curto'), false);
assert.equal(isStrongJwtSecret(process.env.JWT_SECRET), true);
assert.throws(
  () => assertJwtConfig({ DATABASE_URL: 'postgresql://x', JWT_SECRET: '' }),
  /JWT_SECRET/,
  'Com DATABASE_URL, subir sem JWT_SECRET forte deve falhar'
);
assert.throws(
  () => assertJwtConfig({ NODE_ENV: 'production', JWT_SECRET: 'fraca' }),
  /JWT_SECRET/,
  'Em produção, segredo fraco deve falhar'
);
assert.throws(() => assertJwtConfig({}), /ALLOW_INSECURE_DEV_JWT_SECRET/);
assert.doesNotThrow(() => assertJwtConfig({ ALLOW_INSECURE_DEV_JWT_SECRET: 'true' }));
assert.throws(
  () =>
    assertJwtConfig({
      ALLOW_INSECURE_DEV_JWT_SECRET: 'true',
      DATABASE_URL: 'postgresql://x',
    }),
  /JWT_SECRET/,
  'Opt-in de dev não pode valer com banco configurado'
);

// 2. Cookie Secure atrás de proxy HTTPS / produção
assert.equal(isSecureRequest({ headers: { 'x-forwarded-proto': 'https' }, socket: {} }), true);
assert.ok(buildSessionCookie('abc', 60, { secure: true }).includes('; Secure'));
assert.ok(!buildSessionCookie('abc', 60, { secure: false }).includes('; Secure'));

// 3. Rate limit: bloqueia após o teto e libera após a janela
let nowMs = 1_000_000;
const limiter = new RateLimiter({ windowMs: 60_000, max: 3, now: () => nowMs });
assert.equal(limiter.check('ip:user').allowed, true);
assert.equal(limiter.check('ip:user').allowed, true);
assert.equal(limiter.check('ip:user').allowed, true);
const blocked = limiter.check('ip:user');
assert.equal(blocked.allowed, false);
assert.ok(blocked.retryAfterSec >= 1 && blocked.retryAfterSec <= 60);
assert.equal(limiter.check('ip:outro').allowed, true, 'Outro identificador não é bloqueado');
nowMs += 60_001;
assert.equal(limiter.check('ip:user').allowed, true, 'Janela expirada libera novas tentativas');
limiter.reset('ip:user');
assert.equal(limiter.check('ip:user').remaining, 2);

// 4. Anti-cheat: progresso absurdo é limitado sem quebrar save legítimo
const legit = sanitizeProgressInput({
  unlockedLevel: 12,
  currentLevel: 12,
  credits: 500,
  starsByLevel: { 1: 3, 10: 3, 11: 2 },
  shopUnlocks: {
    towers: { 'tower:canhao:lvl3': true },
    village: { village_hp: 1, starting_reis: 0, sell_refund: 2 },
  },
  settings: {
    autoCall: true,
    defaultSpeed: 2,
    muted: false,
    menusHidden: true,
    dailyCardMinimized: true,
    freePlayUnlocked: true,
  },
  stats: { totalKills: 3000, totalBossesDefeated: 12, levelsCompleted: 11 },
});
assert.equal(legit.unlockedLevel, 12);
assert.equal(legit.credits, 500);
assert.equal(legit.totalStars, 8);
assert.equal(legit.settings.freePlayUnlocked, false, 'Modo Livre não vai para a nuvem');
assert.equal(legit.settings.menusHidden, true, 'Preferência de menus escondidos sincroniza');
assert.equal(legit.settings.dailyCardMinimized, true, 'Desafio minimizado sincroniza');
assert.equal(legit.shopUnlocks.towers['tower:canhao:lvl3'], true);

const cheat = sanitizeProgressInput({
  unlockedLevel: 100,
  currentLevel: 100,
  credits: 999_999_999,
  starsByLevel: { 1: 3, 999: 3, abc: 3, 50: 99 },
  shopUnlocks: {
    towers: { 'tower:canhao:lvl3': true, 'tower:hack:spec': true, qualquer: true },
    village: { village_hp: 99, starting_reis: -5, sell_refund: 99, extra: 1 },
  },
  settings: { autoCall: 'sim', defaultSpeed: 99, muted: 1, admin: true },
  stats: { totalKills: 10 ** 12, totalBossesDefeated: 10 ** 9, levelsCompleted: 10 ** 9 },
});
assert.deepEqual(Object.keys(cheat.starsByLevel).sort(), ['1', '50']);
assert.equal(cheat.starsByLevel['50'], 3);
assert.equal(cheat.unlockedLevel, 51, 'Desbloqueio limitado ao maior nível com estrela + 1');
assert.equal(cheat.currentLevel, 51);
assert.ok(cheat.credits <= 50_000);
assert.equal(cheat.shopUnlocks.towers['tower:hack:spec'], undefined);
assert.equal(cheat.shopUnlocks.village.village_hp, 3);
assert.equal(cheat.shopUnlocks.village.sell_refund, 2);
assert.deepEqual(cheat.settings, {
  autoCall: false,
  defaultSpeed: 1,
  muted: false,
  music: true,
  musicVolume: 0.8,
  sfxVolume: 0.9,
  freePlayUnlocked: false,
  tutorialDone: false,
  menusHidden: false,
  dailyCardMinimized: false,
  textScale: 'normal',
  highContrast: false,
  colorblind: false,
  reduceMotion: false,
  vibration: true,
  qualityMode: 'auto',
  settingsUpdatedAt: 0,
});
assert.ok(cheat.totalKills <= 5_000_000);

// 5. Anti-cheat: partida com valores absurdos é limitada e consistente
const match = sanitizeMatchInput({
  level: 100,
  result: 'victory',
  wavesCleared: 3,
  stars: 99,
  kills: 999_999,
  bossKills: 999,
  creditsEarned: 999_999,
  livesRemaining: 999,
  durationSec: 999_999,
});
assert.equal(match.wavesCleared, 10);
assert.equal(match.stars, 3);
assert.ok(match.kills <= 5_000);
assert.ok(match.bossKills <= 20);
assert.ok(match.creditsEarned <= 500);
assert.ok(match.livesRemaining <= 50);
assert.ok(match.durationSec <= 6 * 60 * 60);

const defeat = sanitizeMatchInput({
  level: 5,
  result: 'defeat',
  wavesCleared: 10,
  stars: 3,
  creditsEarned: 100,
});
assert.equal(defeat.wavesCleared, 9);
assert.equal(defeat.stars, 0);
assert.equal(defeat.creditsEarned, 0);

console.log('✓ Testes de segurança (JWT, rate limit, anti-cheat, cookie) passaram com sucesso!');
