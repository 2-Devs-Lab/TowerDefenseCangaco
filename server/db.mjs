import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_PATH = path.resolve(__dirname, '../db/migrations/001_init.sql');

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

  const useSsl =
    process.env.PGSSL === 'true' ||
    connectionString.includes('sslmode=require') ||
    (!connectionString.includes('localhost') && !connectionString.includes('127.0.0.1'));

  _pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000,
  });

  try {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
    await _pool.query(sql);
    _dbReady = true;
    _dbError = null;
    console.log('[DB] PostgreSQL conectado e migrations aplicadas com sucesso.');
    return true;
  } catch (err) {
    _dbReady = false;
    _dbError = err.message;
    console.error('[DB] Falha ao conectar/migrar PostgreSQL:', err.message);
    return false;
  }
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
