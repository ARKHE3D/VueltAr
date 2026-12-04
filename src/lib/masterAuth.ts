import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { systemConfig } from '../db/schema.ts';
import { DomainError } from '../db/operators.ts';

const MASTER_KEY_CONFIG_KEY = 'master_key_hash';
const MASTER_TOKEN_PREFIX = 'mstr.';
const MASTER_TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 horas

// Secreto efímero por instancia si no se definió MASTER_SESSION_SECRET en entorno (nunca un literal fijo)
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);

function getSessionSigningKey(): Buffer {
  const envSecret = process.env.MASTER_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash('sha256').update(envSecret).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

export function getConfiguredAdminEmails(): string[] {
  return (process.env.ADMIN_EMAIL || 'HiSebastian@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isConfiguredAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return getConfiguredAdminEmails().includes(email.trim().toLowerCase());
}

export interface MasterTokenPayload {
  uid: string;
  email: string;
  role: 'ADMIN';
  iat: number;
  exp: number;
}

export function createMasterToken(email: string): {
  token: string;
  expiresAt: string;
  payload: MasterTokenPayload;
} {
  const now = Date.now();
  const normalizedEmail = email.trim().toLowerCase();
  const payload: MasterTokenPayload = {
    uid: `master:${normalizedEmail}`,
    email: normalizedEmail,
    role: 'ADMIN',
    iat: now,
    exp: now + MASTER_TOKEN_TTL_MS,
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${MASTER_TOKEN_PREFIX}${payloadB64}.${sig}`,
    expiresAt: new Date(payload.exp).toISOString(),
    payload,
  };
}

export function verifyMasterToken(token: string): MasterTokenPayload | null {
  if (!token || !token.startsWith(MASTER_TOKEN_PREFIX)) {
    return null;
  }

  const body = token.slice(MASTER_TOKEN_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0 || dotIdx === body.length - 1) {
    return null;
  }

  const payloadB64 = body.slice(0, dotIdx);
  const providedSig = body.slice(dotIdx + 1);

  const expectedSig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as MasterTokenPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.email !== 'string' ||
      parsed.role !== 'ADMIN' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    if (!isConfiguredAdminEmail(parsed.email)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function timingSafeCompareStrings(aRaw: string, bRaw: string): boolean {
  const hashA = crypto.createHash('sha256').update(aRaw).digest();
  const hashB = crypto.createHash('sha256').update(bRaw).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function getMasterKeyStatus(): Promise<{
  hasMasterKeyConfigured: boolean;
  usingEnvKey: boolean;
  primaryAdminEmail: string;
}> {
  const envKey = process.env.MASTER_ACCESS_KEY?.trim();
  const primaryAdminEmail =
    (process.env.ADMIN_EMAIL || 'HiSebastian@gmail.com').split(',')[0]?.trim() ||
    'HiSebastian@gmail.com';

  if (envKey && envKey.length >= 6) {
    return {
      hasMasterKeyConfigured: true,
      usingEnvKey: true,
      primaryAdminEmail,
    };
  }

  const rows = await db
    .select({ key: systemConfig.key })
    .from(systemConfig)
    .where(eq(systemConfig.key, MASTER_KEY_CONFIG_KEY))
    .limit(1);

  return {
    hasMasterKeyConfigured: rows.length > 0,
    usingEnvKey: false,
    primaryAdminEmail,
  };
}

export async function setupFirstRunMasterKey(params: {
  email: string;
  masterKey: string;
}): Promise<{ token: string; email: string; expiresAt: string }> {
  const cleanEmail = params.email.trim();
  const cleanKey = params.masterKey.trim();

  if (!isConfiguredAdminEmail(cleanEmail)) {
    throw new DomainError(
      403,
      'INVALID_MASTER_EMAIL',
      'Ese correo no está autorizado como Administrador Maestro.'
    );
  }

  if (cleanKey.length < 8 || cleanKey.length > 128) {
    throw new DomainError(
      400,
      'WEAK_MASTER_KEY',
      'La clave maestra debe tener al menos 8 caracteres.'
    );
  }

  if (process.env.MASTER_ACCESS_KEY?.trim()) {
    throw new DomainError(
      409,
      'MASTER_KEY_ALREADY_CONFIGURED',
      'La clave maestra ya está configurada en las variables seguras del servidor.'
    );
  }

  const keyHash = await bcrypt.hash(cleanKey, 12);

  // Inserción atómica única: si ya existe master_key_hash, bloquea sobreescritura
  const inserted = await db
    .insert(systemConfig)
    .values({
      key: MASTER_KEY_CONFIG_KEY,
      value: keyHash,
      updatedAt: new Date(),
    })
    .onConflictDoNothing({ target: systemConfig.key })
    .returning({ key: systemConfig.key });

  if (inserted.length === 0) {
    throw new DomainError(
      409,
      'MASTER_KEY_ALREADY_CONFIGURED',
      'La clave maestra ya fue creada anteriormente. Iniciá sesión con tu clave.'
    );
  }

  const issued = createMasterToken(cleanEmail);
  return {
    token: issued.token,
    email: issued.payload.email,
    expiresAt: issued.expiresAt,
  };
}

export async function verifyMasterKeyLogin(params: {
  email: string;
  masterKey: string;
}): Promise<{ token: string; email: string; expiresAt: string }> {
  const cleanEmail = params.email.trim();
  const cleanKey = params.masterKey.trim();

  if (!isConfiguredAdminEmail(cleanEmail)) {
    throw new DomainError(
      401,
      'INVALID_MASTER_CREDENTIALS',
      'Correo o clave maestra incorrectos.'
    );
  }

  if (!cleanKey) {
    throw new DomainError(400, 'EMPTY_MASTER_KEY', 'Ingresá tu clave maestra.');
  }

  const envKey = process.env.MASTER_ACCESS_KEY?.trim();
  if (envKey && envKey.length >= 6) {
    const matches = timingSafeCompareStrings(cleanKey, envKey);
    if (!matches) {
      throw new DomainError(
        401,
        'INVALID_MASTER_CREDENTIALS',
        'Correo o clave maestra incorrectos.'
      );
    }
    const issued = createMasterToken(cleanEmail);
    return {
      token: issued.token,
      email: issued.payload.email,
      expiresAt: issued.expiresAt,
    };
  }

  const rows = await db
    .select()
    .from(systemConfig)
    .where(eq(systemConfig.key, MASTER_KEY_CONFIG_KEY))
    .limit(1);

  if (!rows[0]) {
    throw new DomainError(
      409,
      'MASTER_KEY_NOT_CONFIGURED',
      'Todavía no creaste tu clave maestra. Creala por única vez desde esta pantalla.'
    );
  }

  const valid = await bcrypt.compare(cleanKey, rows[0].value);
  if (!valid) {
    throw new DomainError(
      401,
      'INVALID_MASTER_CREDENTIALS',
      'Correo o clave maestra incorrectos.'
    );
  }

  const issued = createMasterToken(cleanEmail);
  return {
    token: issued.token,
    email: issued.payload.email,
    expiresAt: issued.expiresAt,
  };
}
