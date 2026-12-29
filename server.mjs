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
} from './server/auth.mjs';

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

if (!fs.existsSync(INDEX_PATH)) {
  console.error('Erro: dist/index.html não encontrado. Execute "npm run build" antes de iniciar.');
  process.exit(1);
}

const htmlBuffer = fs.readFileSync(INDEX_PATH);

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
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
    shopUnlocks: row.shop_unlocks_json || { towers: {}, village: { village_hp: 0, starting_reis: 0, sell_refund: 0 } },
    settings: row.settings_json || {},
    stats: {
      totalKills: row.total_kills,
      totalBossesDefeated: row.total_bosses,
      levelsCompleted: row.levels_completed,
    },
    updatedAt: row.updated_at,
  };
}

function sanitizeProgressInput(body = {}) {
  const unlockedLevel = Math.max(1, Math.min(100, Math.round(Number(body.unlockedLevel) || 1)));
  const currentLevel = Math.max(1, Math.min(100, Math.round(Number(body.currentLevel) || 1)));
  const credits = Math.max(0, Math.round(Number(body.credits) || 0));
  const starsByLevel = body.starsByLevel && typeof body.starsByLevel === 'object' ? body.starsByLevel : {};
  const totalStars = Object.values(starsByLevel).reduce((acc, s) => acc + Math.max(0, Math.min(3, Math.round(Number(s) || 0))), 0);
  const shopUnlocks = body.shopUnlocks && typeof body.shopUnlocks === 'object'
    ? body.shopUnlocks
    : { towers: {}, village: { village_hp: 0, starting_reis: 0, sell_refund: 0 } };
  const settings = body.settings && typeof body.settings === 'object' ? body.settings : {};
  const totalKills = Math.max(0, Math.round(Number(body.stats?.totalKills) || 0));
  const totalBosses = Math.max(0, Math.round(Number(body.stats?.totalBossesDefeated) || 0));
  const levelsCompleted = Math.max(0, Math.round(Number(body.stats?.levelsCompleted) || 0));

  return {
    unlockedLevel,
    currentLevel,
    credits,
    totalStars: Math.min(300, totalStars),
    totalKills,
    totalBosses,
    levelsCompleted,
    starsByLevel,
    shopUnlocks,
    settings,
  };
}

async function handleApi(req, res, pathname) {
  const method = req.method || 'GET';

  if (pathname === '/api/health' || pathname === '/health') {
    const db = getDbStatus();
    return sendJson(res, 200, { status: 'ok', game: 'Volante do Sertão', postgres: db });
  }

  if (!isDbReady()) {
    return sendJson(res, 503, {
      error: 'PostgreSQL não configurado neste servidor. Defina DATABASE_URL para habilitar login e ranking.',
      offlineMode: true,
    });
  }

  try {
    // --- AUTH ---
    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readBodyJson(req);
      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (username.length < 3 || username.length > 24 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
        return sendJson(res, 400, { error: 'Usuário deve ter entre 3 e 24 caracteres (letras, números, _ ou .).' });
      }
      if (!email.includes('@') || email.length < 5) {
        return sendJson(res, 400, { error: 'Informe um e-mail válido.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'A senha precisa ter pelo menos 6 caracteres.' });
      }

      const existing = await query('SELECT id FROM users WHERE LOWER(username) = LOWER($1) OR email = $2', [username, email]);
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
          total_kills, total_bosses, levels_completed, stars_json, shop_unlocks_json, settings_json
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb)
        RETURNING *`,
        [
          user.id,
          initial.unlockedLevel,
          initial.currentLevel,
          initial.credits,
          initial.totalStars,
          initial.totalKills,
          initial.totalBosses,
          initial.levelsCompleted,
          JSON.stringify(initial.starsByLevel),
          JSON.stringify(initial.shopUnlocks),
          JSON.stringify(initial.settings),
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
        { 'Set-Cookie': buildSessionCookie(token) }
      );
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readBodyJson(req);
      const identifier = String(body.identifier || body.email || body.username || '').trim();
      const password = String(body.password || '');

      if (!identifier || !password) {
        return sendJson(res, 400, { error: 'Informe usuário/e-mail e senha.' });
      }

      const found = await query(
        'SELECT id, username, email, password_hash FROM users WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1) LIMIT 1',
        [identifier]
      );
      const user = found.rows[0];
      if (!user || !verifyPassword(password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Usuário/e-mail ou senha inválidos.' });
      }

      const progRes = await query('SELECT * FROM user_progress WHERE user_id = $1', [user.id]);
      const token = signJwt({ sub: user.id, username: user.username });
      return sendJson(
        res,
        200,
        {
          user: { id: user.id, username: user.username, email: user.email },
          progress: formatProgressRow(progRes.rows[0]),
        },
        { 'Set-Cookie': buildSessionCookie(token) }
      );
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie() });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 200, { user: null, progress: null });

      const userRes = await query('SELECT id, username, email FROM users WHERE id = $1', [claims.sub]);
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

      const updated = await query(
        `INSERT INTO user_progress (
          user_id, unlocked_level, current_level, credits, total_stars,
          total_kills, total_bosses, levels_completed, stars_json, shop_unlocks_json, settings_json, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb, NOW())
        ON CONFLICT (user_id) DO UPDATE SET
          unlocked_level = GREATEST(user_progress.unlocked_level, EXCLUDED.unlocked_level),
          current_level = EXCLUDED.current_level,
          credits = EXCLUDED.credits,
          total_stars = EXCLUDED.total_stars,
          total_kills = GREATEST(user_progress.total_kills, EXCLUDED.total_kills),
          total_bosses = GREATEST(user_progress.total_bosses, EXCLUDED.total_bosses),
          levels_completed = GREATEST(user_progress.levels_completed, EXCLUDED.levels_completed),
          stars_json = EXCLUDED.stars_json,
          shop_unlocks_json = EXCLUDED.shop_unlocks_json,
          settings_json = EXCLUDED.settings_json,
          updated_at = NOW()
        RETURNING *`,
        [
          claims.sub,
          p.unlockedLevel,
          p.currentLevel,
          p.credits,
          p.totalStars,
          p.totalKills,
          p.totalBosses,
          p.levelsCompleted,
          JSON.stringify(p.starsByLevel),
          JSON.stringify(p.shopUnlocks),
          JSON.stringify(p.settings),
        ]
      );
      return sendJson(res, 200, { progress: formatProgressRow(updated.rows[0]) });
    }

    // --- HISTÓRICO DE PARTIDAS ---
    if (pathname === '/api/matches' && method === 'POST') {
      const claims = getAuthUser(req);
      if (!claims) return sendJson(res, 401, { error: 'Faça login para registrar histórico.' });
      const b = await readBodyJson(req);

      const level = Math.max(1, Math.min(100, Math.round(Number(b.level) || 1)));
      const result = b.result === 'victory' ? 'victory' : 'defeat';
      const wavesCleared = Math.max(0, Math.min(10, Math.round(Number(b.wavesCleared) || 0)));
      const stars = Math.max(0, Math.min(3, Math.round(Number(b.stars) || 0)));
      const kills = Math.max(0, Math.round(Number(b.kills) || 0));
      const bossKills = Math.max(0, Math.round(Number(b.bossKills) || 0));
      const creditsEarned = Math.max(0, Math.round(Number(b.creditsEarned) || 0));
      const livesRemaining = Math.max(0, Math.round(Number(b.livesRemaining) || 0));
      const durationSec = Math.max(0, Math.round(Number(b.durationSec) || 0));

      const ins = await query(
        `INSERT INTO match_history (
          user_id, level, result, waves_cleared, stars, kills, boss_kills, credits_earned, lives_remaining, duration_sec
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING id, level, result, waves_cleared, stars, kills, boss_kills, credits_earned, lives_remaining, duration_sec, played_at`,
        [claims.sub, level, result, wavesCleared, stars, kills, bossKills, creditsEarned, livesRemaining, durationSec]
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

    // --- RANKING GLOBAL ---
    if (pathname === '/api/ranking' && method === 'GET') {
      const claims = getAuthUser(req);
      const topRes = await query(
        `SELECT
           ROW_NUMBER() OVER (ORDER BY p.unlocked_level DESC, p.total_stars DESC, p.total_kills DESC, p.updated_at ASC) AS rank,
           u.id AS user_id,
           u.username,
           p.unlocked_level,
           p.current_level,
           p.total_stars,
           p.total_kills,
           p.levels_completed
         FROM user_progress p
         JOIN users u ON u.id = p.user_id
         ORDER BY p.unlocked_level DESC, p.total_stars DESC, p.total_kills DESC, p.updated_at ASC
         LIMIT 50`
      );

      let myRank = null;
      if (claims) {
        const meRes = await query(
          `SELECT * FROM (
             SELECT
               ROW_NUMBER() OVER (ORDER BY p.unlocked_level DESC, p.total_stars DESC, p.total_kills DESC, p.updated_at ASC) AS rank,
               u.id AS user_id,
               u.username,
               p.unlocked_level,
               p.current_level,
               p.total_stars,
               p.total_kills,
               p.levels_completed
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

const server = http.createServer(async (req, res) => {
  const pathname = (req.url || '/').split('?')[0];

  if (pathname === '/health' || pathname.startsWith('/api/')) {
    return handleApi(req, res, pathname);
  }

  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': htmlBuffer.length,
    'Cache-Control': 'public, max-age=300',
  });
  res.end(htmlBuffer);
});

initDatabase().finally(() => {
  server.listen(PORT, HOST, () => {
    console.log(`Volante do Sertão online em http://${HOST}:${PORT} (PostgreSQL: ${isDbReady() ? 'conectado' : 'modo localStorage'})`);
  });
});
