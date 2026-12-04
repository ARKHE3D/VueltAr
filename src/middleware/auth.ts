import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { isConfiguredAdminEmail, verifyMasterToken } from '../lib/masterAuth.ts';
import { db } from '../db/index.ts';
import { operators } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  operator?: typeof operators.$inferSelect;
  isMasterSession?: boolean;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autorizado: falta la sesión activa.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'No autorizado: sesión vacía.' });
    return;
  }

  // Ruta 1: Sesión de Acceso Maestro firmada por el servidor (clave maestra)
  if (token.startsWith('mstr.')) {
    const masterPayload = verifyMasterToken(token);
    if (!masterPayload) {
      res
        .status(401)
        .json({ error: 'Tu sesión de Acceso Maestro venció o no es válida. Ingresá de nuevo.' });
      return;
    }

    req.isMasterSession = true;
    req.user = {
      uid: masterPayload.uid,
      email: masterPayload.email,
      email_verified: true,
      name: 'Administrador Maestro',
      aud: 'vueltaar-master',
      auth_time: Math.floor(masterPayload.iat / 1000),
      exp: Math.floor(masterPayload.exp / 1000),
      iat: Math.floor(masterPayload.iat / 1000),
      iss: 'vueltaar-master',
      sub: masterPayload.uid,
      firebase: {
        identities: {},
        sign_in_provider: 'custom',
      },
    } as DecodedIdToken;
    next();
    return;
  }

  // Ruta 2: Sesión estándar con Google / Firebase
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.isMasterSession =
      Boolean(decoded.email_verified) && isConfiguredAdminEmail(decoded.email);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Sesión inválida o expirada. Volvé a iniciar sesión.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ error: 'No autorizado.' });
    return;
  }

  if (req.isMasterSession) {
    next();
    return;
  }

  try {
    const rows = await db
      .select()
      .from(operators)
      .where(eq(operators.uid, req.user.uid))
      .limit(1);

    const op = rows[0];
    const emailIsAdmin =
      Boolean(req.user.email_verified) && isConfiguredAdminEmail(req.user.email);

    if ((!op || op.role !== 'ADMIN') && !emailIsAdmin) {
      res.status(403).json({ error: 'Acceso restringido al Administrador Maestro.' });
      return;
    }
    if (op) {
      req.operator = op;
    }
    next();
  } catch (error) {
    console.error('Error verifying admin role:', error);
    res.status(500).json({ error: 'Error al verificar permisos de administrador.' });
  }
};
