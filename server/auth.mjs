import crypto from 'node:crypto';

const COOKIE_NAME = 'vs_session';
const KNOWN_PLACEHOLDER_SECRETS = new Set([
  'volante-sertao-dev-secret-change-in-production',
  'troque-esta-chave-por-uma-secreta-forte',
  'sua-chave-secreta-forte',
  'change-me',
  'secret',
]);

/**
 * Um segredo JWT só é aceito se tiver entropia mínima plausível:
 * pelo menos 32 caracteres e não ser um placeholder conhecido/público.
 */
export function isStrongJwtSecret(secret) {
  return (
    typeof secret === 'string' &&
    secret.length >= 32 &&
    !KNOWN_PLACEHOLDER_SECRETS.has(secret.trim().toLowerCase())
  );
}

function requiresStrongSecret(env = process.env) {
  return env.NODE_ENV === 'production' || Boolean(env.DATABASE_URL);
}

/**
 * Valida a configuração do JWT na inicialização.
 * Com banco configurado ou em produção, JWT_SECRET forte é obrigatório.
 * Fora disso, o segredo efêmero de desenvolvimento só é usado com opt-in
 * explícito ALLOW_INSECURE_DEV_JWT_SECRET=true (uso local, sem banco).
 */
export function assertJwtConfig(env = process.env) {
  if (isStrongJwtSecret(env.JWT_SECRET)) return;
  if (requiresStrongSecret(env)) {
    throw new Error(
      'JWT_SECRET ausente ou fraca: defina uma chave aleatória com pelo menos 32 caracteres antes de subir com DATABASE_URL ou NODE_ENV=production.'
    );
  }
  if (env.ALLOW_INSECURE_DEV_JWT_SECRET !== 'true') {
    throw new Error(
      'JWT_SECRET ausente ou fraca. Defina uma chave com pelo menos 32 caracteres ou, apenas para desenvolvimento local sem banco, ALLOW_INSECURE_DEV_JWT_SECRET=true.'
    );
  }
}

let devSecret = null;
function getSecret() {
  assertJwtConfig();
  if (isStrongJwtSecret(process.env.JWT_SECRET)) return process.env.JWT_SECRET;
  // Segredo aleatório por processo: nunca é um valor público/conhecido e
  // as sessões de desenvolvimento expiram ao reiniciar o servidor.
  if (!devSecret) devSecret = crypto.randomBytes(32).toString('hex');
  return devSecret;
}

/**
 * Gera hash seguro de senha com salt aleatório usando scrypt (nativo do Node).
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verifica senha comparando em tempo constante (timingSafeEqual).
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

/**
 * Assina token JWT (HS256) sem dependências externas.
 */
export function signJwt(payload, expiresInSec = 60 * 60 * 24 * 30) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec }));
  const data = `${header}.${body}`;
  const sig = base64UrlEncode(crypto.createHmac('sha256', getSecret()).update(data).digest());
  return `${data}.${sig}`;
}

/**
 * Verifica assinatura e expiração de um JWT HS256.
 */
export function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;
  const data = `${header}.${body}`;
  const expected = base64UrlEncode(crypto.createHmac('sha256', getSecret()).update(data).digest());

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body));
    const now = Math.floor(Date.now() / 1000);
    if (parsed.exp && parsed.exp < now) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function getTokenFromRequest(req) {
  const auth = req.headers?.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req.headers?.cookie || '');
  return cookies[COOKIE_NAME] || null;
}

export function isSecureRequest(req) {
  if (!req) return process.env.NODE_ENV === 'production';
  if (req.socket?.encrypted) return true;
  const forwardedProto = String(req.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwardedProto === 'https' || process.env.NODE_ENV === 'production';
}

export function buildSessionCookie(token, maxAgeSec = 60 * 60 * 24 * 30, options = {}) {
  const secure = options.secure ?? process.env.NODE_ENV === 'production';
  const sameSite = options.crossSite && secure ? 'None' : 'Lax';
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=${sameSite}; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`;
}

export function buildClearSessionCookie(options = {}) {
  const secure = options.secure ?? process.env.NODE_ENV === 'production';
  const sameSite = options.crossSite && secure ? 'None' : 'Lax';
  return `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=${sameSite}; Max-Age=0${secure ? '; Secure' : ''}`;
}
