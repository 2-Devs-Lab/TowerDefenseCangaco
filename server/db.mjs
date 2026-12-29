import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../db/migrations');

let _pool = null;
let _dbReady = false;
let _dbError = null;

/**
 * Inicializa o pool PostgreSQL via DATABASE_URL e executa a migration 001_init.sql.
 * Se DATABASE_URL não estiver definida, o jogo continua rodando normalmente em modo offline/localStorage.
 */
export async function initDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    _dbReady = false;
    _dbError = 'DATABASE_URL não configurada (rodando em modo offline/localStorage).';
    console.warn(`[DB] ${_dbError}`);
    return false;
  }

  const isInternalOrLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1') ||
    connectionString.includes('.railway.internal');

  const useSsl =
    process.env.PGSSL === 'true' ||
    connectionString.includes('sslmode=require') ||
    !isInternalOrLocal;

  _pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000,
  });

  const sql = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => fs.readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'))
    .join('\n');
  const maxAttempts = 6;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await _pool.query(sql);
      _dbReady = true;
      _dbError = null;
      console.log('[DB] PostgreSQL conectado e migrations aplicadas com sucesso.');
      return true;
    } catch (err) {
      _dbError = err.message;
      console.warn(`[DB] Tentativa ${attempt}/${maxAttempts} falhou: ${err.message}`);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
  }

  _dbReady = false;
  console.error('[DB] Falha ao conectar/migrar PostgreSQL após tentativas:', _dbError);
  return false;
}

export function isDbReady() {
  return _dbReady && _pool !== null;
}

export function getDbStatus() {
  return { connected: _dbReady, error: _dbError };
}

export async function query(text, params = []) {
  if (!_pool || !_dbReady) {
    throw new Error(_dbError || 'Banco PostgreSQL indisponível.');
  }
  return _pool.query(text, params);
}
