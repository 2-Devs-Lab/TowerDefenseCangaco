import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase, isDbReady, getDbStatus, query } from './server/db.mjs';
import {
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  getTokenFromRequest,
  buildSessionCookie,
  buildClearSessionCookie,
  assertJwtConfig,
  isSecureRequest,
} from './server/auth.mjs';
import {
  RateLimiter,
  getClientIp,
  sanitizeMatchInput,
  sanitizeProgressInput,
  sanitizePowerStock,
  sanitizeEndlessRecord,
  sanitizeRetention,
  sanitizeProgression,
  sanitizeAchievements,
  sanitizeShopUnlocks,
  mergeShopUnlocks,
  sanitizeTelemetryInput,
  summarizeTelemetryRows,
  sanitizeDailyCounterInput,
  summarizeDailyCounterRows,
} from './server/security.mjs';
import { RANKING_SCORE_SQL, countAchievements } from './server/ranking.mjs';
import { CoopService } from './server/coop.mjs';

import { mergeAchievementStates } from './src/core/Achievements.js';
import { mergeEndlessRecords } from './src/core/EndlessMode.js';
import { currentWeekKey, mergeRetentionStates } from './src/core/Retention.js';
import { mergeProgressionStates } from './src/core/Expansion.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const HOST = '0.0.0.0';
const INDEX_PATH = path.join(__dirname, 'dist', 'index.html');

// Carrega .env local se existir (sem precisar de dotenv externo)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (k && !(k in process.env)) process.env[k] = v;
  }
}

try {
  assertJwtConfig();
} catch (err) {
  console.error(`Erro de configuração: ${err.message}`);
  process.exit(1);
}

if (!fs.existsSync(INDEX_PATH)) {
  console.error('Erro: dist/index.html não encontrado. Execute "npm run build" antes de iniciar.');
  process.exit(1);
}

const htmlBuffer = fs.readFileSync(INDEX_PATH);

const SECURITY_HEADERS = {
  // O build é um HTML único com script/style inline; a CSP libera só isso,
  // imagens data:/blob: geradas pelo jogo e conexões com a própria origem.
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const DEFAULT_CORS_ORIGINS = new Set([
  'app://lampiao',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
]);
function corsHeaders(req) {
  const origin = String(req?.headers?.origin || '');
  if (!origin) return {};
  const configured = new Set(
    String(process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
  );
  const localDev = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!DEFAULT_CORS_ORIGINS.has(origin) && !configured.has(origin) && !localDev) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
function isCrossSiteClient(req) {
  return Object.keys(corsHeaders(req)).length > 0;
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    ...(res._corsHeaders || {}),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

const loginLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const registerLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
const telemetryLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 120 });
const dailyLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 60 });
// Coop (issue #90): criação/entrada limitadas contra abuso de códigos.
const coopService = new CoopService({
  query,
  isDbReady,
  createLimiter: new RateLimiter({ windowMs: 15 * 60 * 1000, max: 10 }),
  joinLimiter: new RateLimiter({ windowMs: 15 * 60 * 1000, max: 30 }),
  actionLimiter: new RateLimiter({ windowMs: 60 * 1000, max: 240 }),
});

function rateLimitOr429(req, res, limiter, identifier) {
  const key = `${getClientIp(req)}:${String(identifier || '')
    .trim()
    .toLowerCase()}`;
  const result = limiter.check(key);
  if (!result.allowed) {
    sendJson(
      res,
      429,
      { error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
      { 'Retry-After': String(result.retryAfterSec) }
    );
    return { key, blocked: true };
  }
  return { key, blocked: false };
}

function readBodyJson(req, maxBytes = 128 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload muito grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req) {
  const token = getTokenFromRequest(req);
  if (!token) return null;
  return verifyJwt(token);
}

function formatProgressRow(row) {
  if (!row) return null;
  return {
    unlockedLevel: row.unlocked_level,
    currentLevel: row.current_level,
    credits: row.credits,
    totalStars: row.total_stars,
    starsByLevel: row.stars_json || {},
    shopUnlocks: sanitizeShopUnlocks(row.shop_unlocks_json || {}),
    settings: row.settings_json || {},
    achievements: sanitizeAchievements(row.achievements_json || {}),
    powerStock: sanitizePowerStock(row.power_stock_json || {}),
    endlessRecord: sanitizeEndlessRecord(row.endless_record_json || {}),
    retention: sanitizeRetention(row.retention_json || {}),
    progression: sanitizeProgression(
      row.progression_json || {},
      sanitizeAchievements(row.achievements_json || {})
    ),
    stats: {
      totalKills: row.total_kills,
      killsSpent: row.kills_spent || 0,
      totalBossesDefeated: row.total_bosses,
      levelsCompleted: row.levels_completed,
    },
    updatedAt: row.updated_at,
  };
}

async function handleApi(req, res, pathname) {
  const method = req.method || 'GET';
  res._corsHeaders = corsHeaders(req);
  if (method === 'OPTIONS') {
    res.writeHead(Object.keys(res._corsHeaders).length ? 204 : 403, {
      ...SECURITY_HEADERS,
      ...res._corsHeaders,
      'Content-Length': '0',
    });
    return res.end();
  }

  if (pathname === '/api/health' || pathname === '/health') {
    const db = getDbStatus();
    return sendJson(res, 200, {
      status: 'ok',
      game: 'Lampião Defense',
      postgres: { connected: db.connected },
    });
  }

  // --- TELEMETRIA AGREGADA DE PLAYTEST (anônima, só contadores) ---
  if (pathname === '/api/telemetry' && method === 'POST') {
    const limit = rateLimitOr429(req, res, telemetryLimiter, 'telemetry');
    if (limit.blocked) return;
    let event;
    try {
      event = sanitizeTelemetryInput(await readBodyJson(req, 4 * 1024));
    } catch {
      return sendJson(res, 400, { error: 'Evento de telemetria inválido.' });
    }
    if (!event) return sendJson(res, 400, { error: 'Evento de telemetria inválido.' });
    if (!isDbReady()) return sendJson(res, 202, { ok: true, stored: false });
    try {
      await query(
        `INSERT INTO telemetry_level_counters (level, event, event_count, total_duration_sec, updated_at)
         VALUES ($1, $2, 1, $3, NOW())
         ON CONFLICT (level, event) DO UPDATE SET
           event_count = telemetry_level_counters.event_count + 1,
           total_duration_sec = telemetry_level_counters.total_duration_sec + EXCLUDED.total_duration_sec,
           updated_at = NOW()`,
        [event.level, event.event, event.durationSec]
      );
      return sendJson(res, 202, { ok: true, stored: true });
    } catch {
      return sendJson(res, 202, { ok: true, stored: false });
    }
  }

  if (pathname === '/api/telemetry/summary' && method === 'GET') {
    if (!isDbReady()) return sendJson(res, 200, { levels: [] });
    try {
      const rows = await query(
        'SELECT level, event, event_count, total_duration_sec FROM telemetry_level_counters ORDER BY level'
      );
      return sendJson(res, 200, { levels: summarizeTelemetryRows(rows.rows) });
    } catch {
      return sendJson(res, 200, { levels: [] });
    }
  }

  // --- DESAFIO DIÁRIO: contadores agregados anônimos (issue #76) ---
  if (pathname === '/api/daily-challenge/result' && method === 'POST') {
    const limit = rateLimitOr429(req, res, dailyLimiter, 'daily-challenge');
    if (limit.blocked) return;
    let event;
    try {
      event = sanitizeDailyCounterInput(await readBodyJson(req, 4 * 1024));
    } catch {
      return sendJson(res, 400, { error: 'Resultado do desafio inválido.' });
    }
    if (!event) return sendJson(res, 400, { error: 'Resultado do desafio inválido.' });
    if (!isDbReady()) return sendJson(res, 202, { ok: true, stored: false });
    try {
      await query(
        `INSERT INTO daily_challenge_counters
           (challenge_date, result, event_count, total_waves_cleared, total_duration_sec, updated_at)
         VALUES ($1, $2, 1, $3, $4, NOW())
         ON CONFLICT (challenge_date, result) DO UPDATE SET
           event_count = daily_challenge_counters.event_count + 1,
           total_waves_cleared =
             daily_challenge_counters.total_waves_cleared + EXCLUDED.total_waves_cleared,
           total_duration_sec =
             daily_challenge_counters.total_duration_sec + EXCLUDED.total_duration_sec,
           updated_at = NOW()`,
        [event.date, event.result, event.wavesCleared, event.durationSec]
      );
      return sendJson(res, 202, { ok: true, stored: true });
    } catch {
      return sendJson(res, 202, { ok: true, stored: false });
    }
  }

  if (pathname === '/api/daily-challenge/summary' && method === 'GET') {
    if (!isDbReady()) return sendJson(res, 200, { days: [] });
    try {
      const rows = await query(
        `SELECT challenge_date, result, event_count, total_waves_cleared, total_duration_sec
         FROM daily_challenge_counters
         ORDER BY challenge_date DESC
         LIMIT 28`
      );
      return sendJson(res, 200, { days: summarizeDailyCounterRows(rows.rows) });
    } catch {
      return sendJson(res, 200, { days: [] });
    }
  }

  if (!isDbReady()) {
    return sendJson(res, 503, {
      error:
        'PostgreSQL não configurado neste servidor. Defina DATABASE_URL para habilitar login e ranking.',
      offlineMode: true,
    });
  }

  try {
    // --- AUTH ---
    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readBodyJson(req);
      const username = String(body.username || '').trim();
      const email = String(body.email || '')
        .trim()
        .toLowerCase();
      const password = String(body.password || '');

      const registerLimit = rateLimitOr429(req, res, registerLimiter, email || username);
      if (registerLimit.blocked) return;

      if (username.length < 3 || username.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
        return sendJson(res, 400, {
          error: 'Usuário deve ter entre 3 e 24 caracteres (letras, números, _ ou .).',
        });
      }
      if (!email.includes('@') || email.length < 5) {
        return sendJson(res, 400, { error: 'Informe um e-mail válido.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'A senha precisa ter pelo menos 6 caracteres.' });
      }

      const existing = await query(
        'SELECT id FROM users WHERE LOWER(username) = LOWER($1) OR email = $2',
        [username, email]
      );
      if (existing.rows.length > 0) {
        return sendJson(res, 409, { error: 'Usuário ou e-mail já cadastrado.' });
      }

      const passwordHash = hashPassword(password);
      const inserted = await query(
        'INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id, username, email, created_at',
        [username, email, passwordHash]
      );
      const user = inserted.rows[0];

      // Migra progresso local do visitante ao criar a conta
      const initial = sanitizeProgressInput(body.initialProgress || {});
      const progRes = await query(
        `INSERT INTO user_progress (
          user_id, unlocked_level, current_level, credits, total_stars,
          total_kills, kills_spent, total_bosses, levels_completed, stars_json, shop_unlocks_json, settings_json, achievements_json, achievements_count, power_stock_json, endless_record_json, retention_json, progression_json
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14,$15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb)
        RETURNING *`,
        [
          user.id,
          initial.unlockedLevel,
          initial.currentLevel,
          initial.credits,
          initial.totalStars,
          initial.totalKills,
          initial.killsSpent,
          initial.totalBosses,
          initial.levelsCompleted,
          JSON.stringify(initial.starsByLevel),
          JSON.stringify(initial.shopUnlocks),
          JSON.stringify(initial.settings),
          JSON.stringify(initial.achievements),
          countAchievements(initial.achievements),
          JSON.stringify(initial.powerStock),
          JSON.stringify(initial.endlessRecord),
          JSON.stringify(initial.retention),
          JSON.stringify(initial.progression),
        ]
      );

      const token = signJwt({ sub: user.id, username: user.username });
      return sendJson(
        res,
        201,
        {
          user: { id: user.id, username: user.username, email: user.email },
          progress: formatProgressRow(progRes.rows[0]),
        },
        {
          'Set-Cookie': buildSessionCookie(token, undefined, {
            secure: isSecureRequest(req),
            crossSite: isCrossSiteClient(req),
          }),
        }
      );
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readBodyJson(req);
      const identifier = String(body.identifier || body.email || body.username || '').trim();
      const password = String(body.password || '');

      if (!identifier || !password) {
        return sendJson(res, 400, { error: 'Informe usuário/e-mail e senha.' });
      }

      const loginLimit = rateLimitOr429(req, res, loginLimiter, identifier);
      if (loginLimit.blocked) return;

      const found = await query(
        'SELECT id, username, email, password_hash FROM users WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1) LIMIT 1',
        [identifier]
      );
      const user = found.rows[0];
      if (!user || !verifyPassword(password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Usuário/e-mail ou senha inválidos.' });
      }

      loginLimiter.reset(loginLimit.key);
      const progRes = await query('SELECT * FROM user_progress WHERE user_id = $1', [user.id]);
      const token = signJwt({ sub: user.id, username: user.username });
      return sendJson(
        res,
        200,
        {
          user: { id: user.id, username: user.username, email: user.email },
          progress: formatProgressRow(progRes.rows[0]),
        },
        {
          'Set-Cookie': buildSessionCookie(token, undefined, {
            secure: isSecureRequest(req),
            crossSite: isCrossSiteClient(req),
          }),
        }
      );
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      return sendJson(
        res,
        200,
        { ok: true },
        {
          'Set-Cookie': buildClearSessionCookie({
            secure: isSecureRequest(req),
            crossSite: isCrossSiteClient(req),
          }),
        }
      );
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 200, { user: null, progress: null });

      const userRes = await query('SELECT id, username, email FROM users WHERE id = $1', [
        claims.sub,
      ]);
      if (userRes.rows.length === 0) return sendJson(res, 200, { user: null, progress: null });
      const progRes = await query('SELECT * FROM user_progress WHERE user_id = $1', [claims.sub]);
      return sendJson(res, 200, {
        user: userRes.rows[0],
        progress: formatProgressRow(progRes.rows[0]),
      });
    }

    // --- PROGRESSO & LOJA ---
    if (pathname === '/api/progress' && method === 'GET') {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 401, { error: 'Faça login para acessar seu progresso.' });
      const progRes = await query('SELECT * FROM user_progress WHERE user_id = $1', [claims.sub]);
      return sendJson(res, 200, { progress: formatProgressRow(progRes.rows[0]) });
    }

    if (pathname === '/api/progress' && method === 'PUT') {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 401, { error: 'Faça login para salvar na nuvem.' });
      const p = sanitizeProgressInput(await readBodyJson(req));
      // Conquistas nunca regridem: mescla com o que já está salvo.
      const existingProg = await query(
        'SELECT achievements_json, shop_unlocks_json, endless_record_json, retention_json, progression_json FROM user_progress WHERE user_id = $1',
        [claims.sub]
      );
      p.achievements = mergeAchievementStates(
        existingProg.rows[0]?.achievements_json || {},
        p.achievements
      );
      p.endlessRecord = mergeEndlessRecords(
        existingProg.rows[0]?.endless_record_json || {},
        p.endlessRecord
      );
      p.retention = mergeRetentionStates(existingProg.rows[0]?.retention_json || {}, p.retention);
      p.progression = mergeProgressionStates(
        existingProg.rows[0]?.progression_json || {},
        p.progression,
        p.achievements.unlocked
      );
      // Personagens comprados e tiers da Armaria nunca somem por save velho.
      p.shopUnlocks = mergeShopUnlocks(
        existingProg.rows[0]?.shop_unlocks_json || {},
        p.shopUnlocks
      );

      const updated = await query(
        `INSERT INTO user_progress (
          user_id, unlocked_level, current_level, credits, total_stars,
          total_kills, kills_spent, total_bosses, levels_completed, stars_json, shop_unlocks_json, settings_json, achievements_json, achievements_count, power_stock_json, endless_record_json, retention_json, progression_json, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14,$15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
          unlocked_level = GREATEST(user_progress.unlocked_level, EXCLUDED.unlocked_level),
          current_level = EXCLUDED.current_level,
          credits = EXCLUDED.credits,
          total_stars = EXCLUDED.total_stars,
          total_kills = GREATEST(user_progress.total_kills, EXCLUDED.total_kills),
          kills_spent = LEAST(GREATEST(user_progress.kills_spent, EXCLUDED.kills_spent), GREATEST(user_progress.total_kills, EXCLUDED.total_kills)),
          total_bosses = GREATEST(user_progress.total_bosses, EXCLUDED.total_bosses),
          levels_completed = GREATEST(user_progress.levels_completed, EXCLUDED.levels_completed),
          stars_json = EXCLUDED.stars_json,
          shop_unlocks_json = EXCLUDED.shop_unlocks_json,
          settings_json = EXCLUDED.settings_json,
          achievements_json = EXCLUDED.achievements_json,
          achievements_count = EXCLUDED.achievements_count,
          power_stock_json = EXCLUDED.power_stock_json,
          endless_record_json = EXCLUDED.endless_record_json,
          retention_json = EXCLUDED.retention_json,
          progression_json = EXCLUDED.progression_json,
          updated_at = NOW()
        RETURNING *`,
        [
          claims.sub,
          p.unlockedLevel,
          p.currentLevel,
          p.credits,
          p.totalStars,
          p.totalKills,
          p.killsSpent,
          p.totalBosses,
          p.levelsCompleted,
          JSON.stringify(p.starsByLevel),
          JSON.stringify(p.shopUnlocks),
          JSON.stringify(p.settings),
          JSON.stringify(p.achievements),
          countAchievements(p.achievements),
          JSON.stringify(p.powerStock),
          JSON.stringify(p.endlessRecord),
          JSON.stringify(p.retention),
          JSON.stringify(p.progression),
        ]
      );
      return sendJson(res, 200, { progress: formatProgressRow(updated.rows[0]) });
    }

    // --- HISTÓRICO DE PARTIDAS ---
    if (pathname === '/api/matches' && method === 'POST') {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 401, { error: 'Faça login para registrar histórico.' });
      const match = sanitizeMatchInput(await readBodyJson(req));
      const {
        level,
        result,
        wavesCleared,
        stars,
        kills,
        bossKills,
        creditsEarned,
        livesRemaining,
        durationSec,
      } = match;

      const ins = await query(
        `INSERT INTO match_history (
          user_id, level, result, waves_cleared, stars, kills, boss_kills, credits_earned, lives_remaining, duration_sec
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING id, level, result, waves_cleared, stars, kills, boss_kills, credits_earned, lives_remaining, duration_sec, played_at`,
        [
          claims.sub,
          level,
          result,
          wavesCleared,
          stars,
          kills,
          bossKills,
          creditsEarned,
          livesRemaining,
          durationSec,
        ]
      );
      return sendJson(res, 201, { match: ins.rows[0] });
    }

    if (pathname === '/api/matches/me' && method === 'GET') {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 401, { error: 'Faça login para consultar seu histórico.' });

      const rows = await query(
        `SELECT id, level, result, waves_cleared, stars, kills, boss_kills, credits_earned, lives_remaining, duration_sec, played_at
         FROM match_history
         WHERE user_id = $1
         ORDER BY played_at DESC
         LIMIT 30`,
        [claims.sub]
      );
      return sendJson(res, 200, { matches: rows.rows });
    }

    // --- COOP EM SALAS (issue #90): só jogador logado cria/entra ---
    if (pathname.startsWith('/api/coop/')) {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 401, { error: 'Faça login para jogar coop em sala.' });
      const user = { id: claims.sub, username: claims.username };
      const ipKey = getClientIp(req);

      if (pathname === '/api/coop/rooms' && method === 'POST') {
        const body = await readBodyJson(req, 4 * 1024);
        const result = coopService.createRoom(
          user,
          { level: body.level, isPublic: body.isPublic !== false },
          ipKey
        );
        return sendJson(
          res,
          result.status,
          result.error ? { error: result.error } : { room: result.room }
        );
      }

      if (pathname === '/api/coop/rooms' && method === 'GET') {
        return sendJson(res, 200, { rooms: coopService.listPublicRooms() });
      }
      if (pathname === '/api/coop/ranking/weekly' && method === 'GET') {
        const weekKey = currentWeekKey();
        if (!isDbReady()) return sendJson(res, 200, { weekKey, ranking: [] });
        const rows = await query(
          `SELECT ROW_NUMBER() OVER (ORDER BY score DESC, created_at ASC) AS rank,
             room_code, host_username, players, player_count, level, stars, kills, score, created_at
           FROM coop_weekly_results WHERE week_key = $1
           ORDER BY score DESC, created_at ASC LIMIT 50`,
          [weekKey]
        );
        return sendJson(res, 200, { weekKey, ranking: rows.rows });
      }

      const roomMatch = pathname.match(/^\/api\/coop\/rooms\/([^/]+)(\/(join|events|actions))?$/);
      if (roomMatch) {
        const code = decodeURIComponent(roomMatch[1]);
        const sub = roomMatch[3] || '';
        if (!sub && method === 'GET') {
          const result = coopService.getRoom(user, code);
          return sendJson(
            res,
            result.status,
            result.error ? { error: result.error } : { room: result.room }
          );
        }
        if (sub === 'join' && method === 'POST') {
          const result = coopService.joinRoom(user, code, ipKey);
          return sendJson(
            res,
            result.status,
            result.error ? { error: result.error } : { room: result.room }
          );
        }
        if (sub === 'events' && method === 'GET') {
          if (!coopService.canSubscribe(user, code)) {
            return sendJson(res, 403, { error: 'Entre na sala para acompanhar.' });
          }
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            ...(res._corsHeaders || {}),
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
          if (!coopService.subscribe(user, code, res)) {
            res.end();
          }
          return;
        }
        if (sub === 'actions' && method === 'POST') {
          const body = await readBodyJson(req, 8 * 1024);
          const result = await coopService.act(user, code, body, ipKey);
          return sendJson(
            res,
            result.status,
            result.error ? { error: result.error } : { event: result.event, room: result.room }
          );
        }
      }
      return sendJson(res, 404, { error: 'Endpoint coop não encontrado.' });
    }

    // --- RANKING SEMANAL (semana atual, pontos de retenção) ---
    if (pathname === '/api/ranking/weekly' && method === 'GET') {
      const claims = getAuthUser(req);
      const weekKey = currentWeekKey();
      // Alias da subconsulta é `weekly`: referenciar p.updated_at aqui
      // fora dela quebrava a consulta inteira (500) e o ranking semanal
      // nunca apresentava informação.
      const rankedRes = await query(
        `WITH weekly AS (
           SELECT u.id AS user_id, u.username,
             COALESCE((p.retention_json->'week'->>'score')::int, 0) AS weekly_score,
             p.updated_at
           FROM user_progress p JOIN users u ON u.id = p.user_id
           WHERE p.retention_json->'week'->>'weekKey' = $1
             AND COALESCE((p.retention_json->'week'->>'score')::int, 0) > 0
         ), ranked AS (
           SELECT ROW_NUMBER() OVER (ORDER BY weekly_score DESC, updated_at ASC) AS rank, *
           FROM weekly
         )
         SELECT * FROM ranked ORDER BY rank ASC`,
        [weekKey]
      );
      const ranking = rankedRes.rows.slice(0, 50);
      const me = claims
        ? rankedRes.rows.find((row) => Number(row.user_id) === Number(claims.sub)) || null
        : null;
      return sendJson(res, 200, { weekKey, ranking, me, total: rankedRes.rows.length });
    }

    // --- RANKING GLOBAL ---
    if (pathname === '/api/ranking' && method === 'GET') {
      const claims = getAuthUser(req);
      const topRes = await query(
        `SELECT
           ROW_NUMBER() OVER (ORDER BY ${RANKING_SCORE_SQL} DESC, p.total_kills DESC, p.updated_at ASC) AS rank,
           ${RANKING_SCORE_SQL} AS ranking_score,
           u.id AS user_id,
           u.username,
           p.unlocked_level,
           p.current_level,
           p.total_stars,
           p.total_kills,
           p.levels_completed,
           COALESCE(p.achievements_count, 0) AS achievements_count
         FROM user_progress p
         JOIN users u ON u.id = p.user_id
         ORDER BY ranking_score DESC, p.total_kills DESC, p.updated_at ASC
         LIMIT 50`
      );

      let myRank = null;
      if (claims) {
        const meRes = await query(
          `SELECT * FROM (
             SELECT
               ROW_NUMBER() OVER (ORDER BY ${RANKING_SCORE_SQL} DESC, p.total_kills DESC, p.updated_at ASC) AS rank,
           ${RANKING_SCORE_SQL} AS ranking_score,
               u.id AS user_id,
               u.username,
               p.unlocked_level,
               p.current_level,
               p.total_stars,
               p.total_kills,
               p.levels_completed,
               COALESCE(p.achievements_count, 0) AS achievements_count
             FROM user_progress p
             JOIN users u ON u.id = p.user_id
           ) ranked
           WHERE user_id = $1`,
          [claims.sub]
        );
        myRank = meRes.rows[0] || null;
      }

      return sendJson(res, 200, { ranking: topRes.rows, me: myRank });
    }

    return sendJson(res, 404, { error: 'Endpoint não encontrado.' });
  } catch (err) {
    console.error('[API Error]', pathname, err.message);
    return sendJson(res, 500, { error: 'Erro interno ao processar requisição.' });
  }
}

// Assets públicos do banner do acampamento: o Vite copia public/ para
// dist/ ao lado do HTML único; o servidor entrega só estes arquivos
// conhecidos (nada de servir o diretório inteiro), com Range para o
// vídeo tocar em streaming no iPhone/Safari.
// Mapa fixo rota → caminho absoluto constante: nenhum dado da
// requisição entra na montagem do caminho (CodeQL path expression).
const STATIC_ASSETS = {
  '/banner-cangaceiros-fogueira.mp4': {
    contentType: 'video/mp4',
    filePaths: [
      path.join(__dirname, 'dist', 'banner-cangaceiros-fogueira.mp4'),
      path.join(__dirname, 'public', 'banner-cangaceiros-fogueira.mp4'),
    ],
  },
  '/banner-cangaceiros-fogueira.jpg': {
    contentType: 'image/jpeg',
    filePaths: [
      path.join(__dirname, 'dist', 'banner-cangaceiros-fogueira.jpg'),
      path.join(__dirname, 'public', 'banner-cangaceiros-fogueira.jpg'),
    ],
  },
  '/manifest.webmanifest': {
    contentType: 'application/manifest+json; charset=utf-8',
    cacheControl: 'no-store, no-cache, must-revalidate, max-age=0',
    filePaths: [
      path.join(__dirname, 'dist', 'manifest.webmanifest'),
      path.join(__dirname, 'public', 'manifest.webmanifest'),
    ],
  },
  '/sw.js': {
    contentType: 'text/javascript; charset=utf-8',
    cacheControl: 'no-store, no-cache, must-revalidate, max-age=0',
    filePaths: [path.join(__dirname, 'dist', 'sw.js'), path.join(__dirname, 'public', 'sw.js')],
  },
  '/icons/icon-192.png': {
    contentType: 'image/png',
    filePaths: [
      path.join(__dirname, 'dist', 'icons', 'icon-192.png'),
      path.join(__dirname, 'public', 'icons', 'icon-192.png'),
    ],
  },
  '/icons/icon-512.png': {
    contentType: 'image/png',
    filePaths: [
      path.join(__dirname, 'dist', 'icons', 'icon-512.png'),
      path.join(__dirname, 'public', 'icons', 'icon-512.png'),
    ],
  },
  '/icons/icon-maskable-512.png': {
    contentType: 'image/png',
    filePaths: [
      path.join(__dirname, 'dist', 'icons', 'icon-maskable-512.png'),
      path.join(__dirname, 'public', 'icons', 'icon-maskable-512.png'),
    ],
  },
  '/icons/apple-touch-icon.png': {
    contentType: 'image/png',
    filePaths: [
      path.join(__dirname, 'dist', 'icons', 'apple-touch-icon.png'),
      path.join(__dirname, 'public', 'icons', 'apple-touch-icon.png'),
    ],
  },
};

function serveStaticAsset(req, res, pathname) {
  const { contentType, filePaths, cacheControl } = STATIC_ASSETS[pathname];
  let stat;
  let filePath;
  for (const candidate of filePaths) {
    try {
      stat = fs.statSync(candidate);
      filePath = candidate;
      break;
    } catch {
      // tenta o próximo caminho conhecido
    }
  }
  if (!stat) {
    return sendJson(res, 404, { error: 'Arquivo não encontrado.' });
  }
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    // Nome versionado (?v=1 no cliente): pode cachear forte.
    'Cache-Control': cacheControl || 'public, max-age=31536000, immutable',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : stat.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : stat.size - 1;
    start = Math.max(0, start);
    end = Math.min(end, stat.size - 1);
    if (start > end) {
      res.writeHead(416, { ...headers, 'Content-Range': `bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1,
    });
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  if (req.method === 'HEAD') return res.end();
  return fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const pathname = (req.url || '/').split('?')[0];

  if (pathname === '/health' || pathname.startsWith('/api/')) {
    return handleApi(req, res, pathname);
  }

  if (STATIC_ASSETS[pathname]) {
    return serveStaticAsset(req, res, pathname);
  }

  if (pathname !== '/' && pathname !== '/index.html') {
    return sendJson(res, 404, { error: 'Página não encontrada.' });
  }

  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': htmlBuffer.length,
    // HTML único: nunca guardar em cache HTTP, para o jogador receber a
    // versão nova no celular; offline fica por conta do service worker.
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
    Expires: '0',
  });
  res.end(req.method === 'HEAD' ? undefined : htmlBuffer);
});

initDatabase().finally(() => {
  server.listen(PORT, HOST, () => {
    console.log(
      `Lampião Defense online em http://${HOST}:${PORT} (PostgreSQL: ${isDbReady() ? 'conectado' : 'modo localStorage'})`
    );
  });
});
