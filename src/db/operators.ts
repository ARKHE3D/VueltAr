import bcrypt from 'bcryptjs';
import { and, desc, eq, ne, or } from 'drizzle-orm';
import { db } from './index.ts';
import { movements, operators, paymentReceipts } from './schema.ts';
import {
  findPaidPlan,
  PAYMENT_CONFIG,
  REFERRAL_REWARD_CONFIG,
  type PaidPlanId,
} from '../config/affiliates.ts';
import {
  buildExecutionSteps,
  calculateRevealCharge,
  extractRefCodeFromText,
  formatArs,
  getArgentinaTimeParts,
  resolvePaymentDestination,
  sanitizeWhatsappNumber,
  type ArbitrageRoute,
  type PaymentDestinationInfo,
} from '../utils/arbitrage.ts';

export type OperatorRow = typeof operators.$inferSelect;
export type MovementRow = typeof movements.$inferSelect;
export type PaymentReceiptRow = typeof paymentReceipts.$inferSelect;

export interface SafeOperator {
  id: number;
  uid: string;
  email: string;
  nombre: string;
  whatsapp: string;
  role: string;
  estado: string;
  whatsappOptIn: boolean;
  freeTrialUsed: boolean;
  trialBypassBlocked: boolean;
  unpaidRevealsCount: number;
  unpaidGrossProfit: number;
  unpaidFeeDue: number;
  totalPaidFees: number;
  goalType: string;
  goalTarget: number;
  goalSaved: number;
  completedRoundsCount: number;
  avgExecutionSec: number;
  paymentRefCode: string;
  proPlanName: string;
  proPassExpiresAt: string | null;
  hasActiveProPass: boolean;
  botPassExpiresAt: string | null;
  hasActiveBotPass: boolean;
  referralCode: string;
  referralBonusReveals: number;
  referralsCount: number;
  lastActivityAt: string;
  createdAt: string;
}

function buildFallbackReferralCode(row: OperatorRow): string {
  const digits = row.paymentRefCode.replace(/[^A-Z0-9]/gi, '').slice(-4) || String(row.id).padStart(4, '0');
  return `VUELTA-${digits.toUpperCase()}`;
}

export function isProPassActive(expiresAt: Date | null | undefined, nowMs = Date.now()): boolean {
  return Boolean(expiresAt && expiresAt.getTime() > nowMs);
}

export function buildVirtualMasterOperator(email: string, uid: string): SafeOperator {
  const nowIso = new Date().toISOString();
  return {
    id: 0,
    uid,
    email,
    nombre: 'Sebastián · Maestro',
    whatsapp: '+5490000000000',
    role: 'ADMIN',
    estado: 'ACTIVO',
    whatsappOptIn: true,
    freeTrialUsed: true,
    trialBypassBlocked: false,
    unpaidRevealsCount: 0,
    unpaidGrossProfit: 0,
    unpaidFeeDue: 0,
    totalPaidFees: 0,
    goalType: 'Cuenta Maestra',
    goalTarget: 1_000_000,
    goalSaved: 0,
    completedRoundsCount: 0,
    avgExecutionSec: 0,
    paymentRefCode: 'VUELTA-MAESTRO',
    proPlanName: 'BOT_QUARTERLY',
    proPassExpiresAt: null,
    hasActiveProPass: true,
    botPassExpiresAt: null,
    hasActiveBotPass: true,
    referralCode: 'VUELTA-0001',
    referralBonusReveals: 99,
    referralsCount: 0,
    lastActivityAt: nowIso,
    createdAt: nowIso,
  };
}

export function sanitizeOperator(row: OperatorRow): SafeOperator {
  const isAdmin = row.role === 'ADMIN' || isAdminEmail(row.email);
  const activePro = isAdmin || isProPassActive(row.proPassExpiresAt);
  const activeBot = isAdmin || isProPassActive(row.botPassExpiresAt);
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    nombre: row.nombre,
    whatsapp: row.whatsapp,
    role: isAdmin ? 'ADMIN' : row.role,
    estado: row.estado,
    whatsappOptIn: row.whatsappOptIn,
    freeTrialUsed: row.freeTrialUsed,
    trialBypassBlocked: row.trialBypassBlocked,
    unpaidRevealsCount: row.unpaidRevealsCount,
    unpaidGrossProfit: row.unpaidGrossProfit,
    unpaidFeeDue: row.unpaidFeeDue,
    totalPaidFees: row.totalPaidFees,
    goalType: row.goalType,
    goalTarget: row.goalTarget,
    goalSaved: row.goalSaved,
    completedRoundsCount: row.completedRoundsCount,
    avgExecutionSec: row.avgExecutionSec,
    paymentRefCode: row.paymentRefCode,
    proPlanName: activeBot
      ? row.proPlanName.startsWith('BOT_')
        ? row.proPlanName
        : 'BOT_MONTHLY'
      : activePro
      ? row.proPlanName
      : 'PAY_PER_SIGNAL',
    proPassExpiresAt: row.proPassExpiresAt ? row.proPassExpiresAt.toISOString() : null,
    hasActiveProPass: activePro,
    botPassExpiresAt: row.botPassExpiresAt ? row.botPassExpiresAt.toISOString() : null,
    hasActiveBotPass: activeBot,
    referralCode: row.referralCode || buildFallbackReferralCode(row),
    referralBonusReveals: row.referralBonusReveals ?? 0,
    referralsCount: row.referralsCount ?? 0,
    lastActivityAt: row.lastActivityAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function isAdminEmail(email: string): boolean {
  const configured = (process.env.ADMIN_EMAIL || 'HiSebastian@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return configured.includes(email.trim().toLowerCase());
}

export class DomainError extends Error {
  statusCode: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export async function getOperatorByUid(uid: string): Promise<SafeOperator | null> {
  try {
    const rows = await db
      .select()
      .from(operators)
      .where(eq(operators.uid, uid))
      .limit(1);
    const row = rows[0];
    if (!row) return null;

    if (!row.referralCode) {
      const code = buildFallbackReferralCode(row);
      const [updated] = await db
        .update(operators)
        .set({ referralCode: code })
        .where(eq(operators.id, row.id))
        .returning();
      return sanitizeOperator(updated ?? row);
    }

    return sanitizeOperator(row);
  } catch (error) {
    console.error('Error fetching operator by uid:', error);
    throw new Error('Error al consultar el perfil del operador.');
  }
}

export async function getOperatorMovements(
  operatorId: number,
  limit = 20
): Promise<MovementRow[]> {
  try {
    return await db
      .select()
      .from(movements)
      .where(eq(movements.operatorId, operatorId))
      .orderBy(desc(movements.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('Error fetching operator movements:', error);
    throw new Error('Error al consultar movimientos del operador.');
  }
}

export interface RegisterOperatorInput {
  uid: string;
  email: string;
  nombre: string;
  whatsapp: string;
  pin: string;
  deviceFingerprint: string;
  whatsappOptIn: boolean;
  goalType: string;
  goalTarget: number;
  referralCodeUsed?: string;
}

export async function registerOrUpdateOperator(
  input: RegisterOperatorInput
): Promise<SafeOperator> {
  const cleanWhatsapp = sanitizeWhatsappNumber(input.whatsapp);
  if (!cleanWhatsapp) {
    throw new DomainError(
      400,
      'INVALID_WHATSAPP',
      'Ingresá un número de WhatsApp válido (ej: +54 9 11 5555-8929).'
    );
  }

  const trimmedPin = input.pin.trim();
  if (!/^\d{4,6}$/.test(trimmedPin)) {
    throw new DomainError(
      400,
      'INVALID_PIN',
      'El PIN de seguridad debe tener entre 4 y 6 dígitos numéricos.'
    );
  }

  const trimmedName = input.nombre.trim();
  if (trimmedName.length < 2 || trimmedName.length > 60) {
    throw new DomainError(
      400,
      'INVALID_NAME',
      'Ingresá tu nombre o alias operativo (2 a 60 caracteres).'
    );
  }

  const cleanFp = input.deviceFingerprint.trim().slice(0, 128);
  if (cleanFp.length < 8) {
    throw new DomainError(
      400,
      'INVALID_DEVICE',
      'No se pudo validar la huella del dispositivo.'
    );
  }

  const safeGoalTarget =
    Number.isFinite(input.goalTarget) && input.goalTarget > 0
      ? Math.min(100_000_000, Math.round(input.goalTarget))
      : 300_000;

  const normalizedRefUsed = (input.referralCodeUsed ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);

  const pinHash = await bcrypt.hash(trimmedPin, 10);
  const role = isAdminEmail(input.email) ? 'ADMIN' : 'OPERADOR';

  try {
    const result = await db.transaction(async (tx) => {
      const existingByUid = await tx
        .select()
        .from(operators)
        .where(eq(operators.uid, input.uid))
        .limit(1);

      const existingWhatsappOwner = await tx
        .select()
        .from(operators)
        .where(and(eq(operators.whatsapp, cleanWhatsapp), ne(operators.uid, input.uid)))
        .limit(1);

      if (existingWhatsappOwner.length > 0) {
        throw new DomainError(
          409,
          'WHATSAPP_ALREADY_REGISTERED',
          'Ese número de WhatsApp ya está vinculado a otra cuenta de operador.'
        );
      }

      // Anti-evasión: detectar si este dispositivo ya consumió prueba gratis en otra cuenta
      const fpMatches = await tx
        .select()
        .from(operators)
        .where(
          and(
            eq(operators.deviceFingerprint, cleanFp),
            ne(operators.uid, input.uid),
            or(eq(operators.freeTrialUsed, true), eq(operators.trialBypassBlocked, true))
          )
        )
        .limit(1);

      const deviceAlreadyUsedTrial = fpMatches.length > 0;

      // Buscar referidor válido si ingresó un código (evita auto-referirse o referir desde el mismo dispositivo)
      let referrerId: number | null = null;
      if (normalizedRefUsed.length >= 5) {
        const refRows = await tx
          .select()
          .from(operators)
          .where(
            or(
              eq(operators.referralCode, normalizedRefUsed),
              eq(operators.paymentRefCode, normalizedRefUsed)
            )
          )
          .limit(1);

        const candidate = refRows[0];
        if (
          candidate &&
          candidate.uid !== input.uid &&
          candidate.deviceFingerprint !== cleanFp
        ) {
          referrerId = candidate.id;
        }
      }

      if (existingByUid[0]) {
        const current = existingByUid[0];
        const nextBypass = current.trialBypassBlocked || deviceAlreadyUsedTrial;
        const ownReferralCode = current.referralCode || buildFallbackReferralCode(current);
        const [updated] = await tx
          .update(operators)
          .set({
            email: input.email,
            nombre: trimmedName,
            whatsapp: cleanWhatsapp,
            pinHash,
            deviceFingerprint: cleanFp,
            role: current.role === 'ADMIN' || role === 'ADMIN' ? 'ADMIN' : 'OPERADOR',
            whatsappOptIn: input.whatsappOptIn,
            goalType: input.goalType.trim() || current.goalType,
            goalTarget: safeGoalTarget,
            trialBypassBlocked: nextBypass,
            freeTrialUsed: current.freeTrialUsed || nextBypass,
            referralCode: ownReferralCode,
            referredByOperatorId: current.referredByOperatorId ?? referrerId,
            lastActivityAt: new Date(),
          })
          .where(eq(operators.id, current.id))
          .returning();

        return updated;
      }

      const suffixBase = cleanWhatsapp.slice(-4);
      let refCode = `VUELTA-${suffixBase}`;
      const existingRef = await tx
        .select({ id: operators.id })
        .from(operators)
        .where(eq(operators.paymentRefCode, refCode))
        .limit(1);

      if (existingRef.length > 0) {
        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        refCode = `VUELTA-${randomSuffix}`;
      }

      const ownReferralCode = `VUELTA-${refCode.slice(-4)}`;

      const [created] = await tx
        .insert(operators)
        .values({
          uid: input.uid,
          email: input.email,
          nombre: trimmedName,
          whatsapp: cleanWhatsapp,
          pinHash,
          deviceFingerprint: cleanFp,
          role,
          estado: 'ACTIVO',
          whatsappOptIn: input.whatsappOptIn,
          freeTrialUsed: deviceAlreadyUsedTrial,
          trialBypassBlocked: deviceAlreadyUsedTrial,
          unpaidRevealsCount: 0,
          unpaidGrossProfit: 0,
          unpaidFeeDue: 0,
          totalPaidFees: 0,
          goalType: input.goalType.trim() || 'Salir de Deudas',
          goalTarget: safeGoalTarget,
          goalSaved: 0,
          completedRoundsCount: 0,
          avgExecutionSec: 0,
          paymentRefCode: refCode,
          proPlanName: 'PAY_PER_SIGNAL',
          referralCode: ownReferralCode,
          referredByOperatorId: referrerId,
          referralBonusReveals: 0,
          referralsCount: 0,
          referralRewardClaimed: false,
        })
        .returning();

      return created;
    });

    return sanitizeOperator(result);
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Error registering/updating operator:', error);
    throw new Error('No se pudo guardar el perfil del operador.');
  }
}

export interface RevealRouteResult {
  allowed: boolean;
  code:
    | 'PAYMENT_REQUIRED'
    | 'ADMIN_BYPASS'
    | 'PRO_PASS'
    | 'REFERRAL_BONUS'
    | 'FREE_TRIAL'
    | 'FEE_CHARGED';
  isTrial: boolean;
  feeRatePct: number;
  feeChargedArs: number;
  netProfitArs: number;
  grossProfitArs: number;
  route: ArbitrageRoute;
  steps: string[];
  operator: SafeOperator;
}

export async function revealRouteAtomic(params: {
  uid: string;
  email?: string;
  isMasterSession?: boolean;
  route: ArbitrageRoute;
  capitalArs: number;
}): Promise<RevealRouteResult> {
  const { uid, route, capitalArs, isMasterSession, email } = params;

  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(operators)
        .where(eq(operators.uid, uid))
        .for('update');

      const op = rows[0];
      if (!op) {
        if (isMasterSession) {
          const netProfitArs = Math.max(0, route.netProfitArs);
          const grossProfitArs = Math.max(0, route.grossProceedsArs - capitalArs);
          return {
            allowed: true,
            code: 'ADMIN_BYPASS',
            isTrial: false,
            feeRatePct: 0,
            feeChargedArs: 0,
            netProfitArs,
            grossProfitArs,
            route,
            steps: buildExecutionSteps(route, capitalArs),
            operator: buildVirtualMasterOperator(email || 'HiSebastian@gmail.com', uid),
          };
        }
        throw new DomainError(
          403,
          'OPERATOR_PROFILE_REQUIRED',
          'Completá tu registro con WhatsApp y clave numérica antes de destapar rutas reales.'
        );
      }

      const activePro = isProPassActive(op.proPassExpiresAt);
      const netProfitArs = Math.max(0, route.netProfitArs);
      const grossProfitArs = Math.max(0, route.grossProceedsArs - capitalArs);

      const charge = calculateRevealCharge({
        netProfitArs,
        grossProfitArs,
        capitalArs,
        freeTrialUsed: op.freeTrialUsed,
        trialBypassBlocked: op.trialBypassBlocked,
        unpaidRevealsCount: op.unpaidRevealsCount,
        role: op.role,
        hasActiveProPass: activePro,
        referralBonusReveals: op.referralBonusReveals,
      });

      if (!charge.allowed) {
        throw new DomainError(
          402,
          'PAYMENT_REQUIRED',
          'Alcanzaste las 3 rutas del bloque actual. Liquidá tu saldo o activá Pase Libre para seguir sin límites.',
          {
            unpaidRevealsCount: op.unpaidRevealsCount,
            unpaidFeeDue: op.unpaidFeeDue,
            unpaidGrossProfit: op.unpaidGrossProfit,
            paymentRefCode: op.paymentRefCode,
            operator: sanitizeOperator(op),
          }
        );
      }

      let updatedOp = op;

      if (charge.code === 'REFERRAL_BONUS') {
        const [saved] = await tx
          .update(operators)
          .set({
            referralBonusReveals: Math.max(0, op.referralBonusReveals - 1),
            lastActivityAt: new Date(),
          })
          .where(eq(operators.id, op.id))
          .returning();
        updatedOp = saved;
      } else if (charge.code === 'FREE_TRIAL') {
        const [saved] = await tx
          .update(operators)
          .set({
            freeTrialUsed: true,
            lastActivityAt: new Date(),
          })
          .where(eq(operators.id, op.id))
          .returning();
        updatedOp = saved;
      } else if (charge.code === 'FEE_CHARGED') {
        const nextCount = op.unpaidRevealsCount + 1;
        const nextEstado = nextCount >= 3 ? 'BLOQUEADO_PAGO' : 'ACTIVO';
        const [saved] = await tx
          .update(operators)
          .set({
            freeTrialUsed: true,
            unpaidRevealsCount: nextCount,
            unpaidGrossProfit: op.unpaidGrossProfit + netProfitArs,
            unpaidFeeDue: op.unpaidFeeDue + charge.feeAmountArs,
            estado: nextEstado,
            lastActivityAt: new Date(),
          })
          .where(eq(operators.id, op.id))
          .returning();
        updatedOp = saved;
      } else {
        const [saved] = await tx
          .update(operators)
          .set({ lastActivityAt: new Date() })
          .where(eq(operators.id, op.id))
          .returning();
        updatedOp = saved;
      }

      const routeSummary = `${route.buyExchangeName} → ${route.sellExchangeName}`;
      await tx.insert(movements).values({
        operatorId: op.id,
        eventType: charge.eventType,
        routeId: route.id,
        routeSummary,
        capitalArs,
        grossProfitArs: netProfitArs,
        feeRatePct: charge.feeRatePct,
        feeAmountArs: charge.feeAmountArs,
        metadataJson: JSON.stringify({
          buyPrice: route.buyPrice,
          sellPrice: route.sellPrice,
          netSpreadPct: route.netSpreadPct,
          netProfitArs: route.netProfitArs,
          grossProfitArs,
        }),
      });

      return {
        allowed: true,
        code: charge.code,
        isTrial: charge.isTrial,
        feeRatePct: charge.feeRatePct,
        feeChargedArs: charge.feeAmountArs,
        netProfitArs,
        grossProfitArs,
        route,
        steps: buildExecutionSteps(route, capitalArs),
        operator: sanitizeOperator(updatedOp),
      };
    });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Error in revealRouteAtomic:', error);
    throw new Error('No se pudo procesar el destape de la ruta.');
  }
}

export async function recordCompletedRound(params: {
  uid: string;
  routeSummary: string;
  capitalArs: number;
  netProfitArs: number;
  elapsedSec: number;
}): Promise<{ operator: SafeOperator; referralBonusAwarded: boolean } | null> {
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(operators)
        .where(eq(operators.uid, params.uid))
        .for('update');

      const op = rows[0];
      if (!op) return null;

      const prevCount = op.completedRoundsCount;
      const nextCount = prevCount + 1;
      const cleanElapsed = Math.max(10, Math.min(86400, Math.round(params.elapsedSec)));
      const nextAvgSec = Math.round(
        (op.avgExecutionSec * prevCount + cleanElapsed) / nextCount
      );
      const addedGoal = Math.max(0, params.netProfitArs);

      let referralBonusAwarded = false;
      let extraBonusForSelf = 0;
      let markClaimed = op.referralRewardClaimed;

      // Si llegó referido y completa su primera vuelta rentable, premiamos a ambos
      if (op.referredByOperatorId && !op.referralRewardClaimed && addedGoal > 0) {
        const refRows = await tx
          .select()
          .from(operators)
          .where(eq(operators.id, op.referredByOperatorId))
          .for('update');

        const referrer = refRows[0];
        if (referrer) {
          await tx
            .update(operators)
            .set({
              referralBonusReveals:
                referrer.referralBonusReveals + REFERRAL_REWARD_CONFIG.referrerBonusReveals,
              referralsCount: referrer.referralsCount + 1,
            })
            .where(eq(operators.id, referrer.id));

          await tx.insert(movements).values({
            operatorId: referrer.id,
            eventType: 'REFERRAL_REWARD',
            routeId: '',
            routeSummary: `Premio referido (+${REFERRAL_REWARD_CONFIG.referrerBonusReveals} destapes) por ${op.nombre}`,
            capitalArs: 0,
            grossProfitArs: 0,
            feeRatePct: 0,
            feeAmountArs: 0,
            metadataJson: JSON.stringify({ referredOperatorId: op.id }),
          });

          extraBonusForSelf = REFERRAL_REWARD_CONFIG.referredBonusReveals;
          markClaimed = true;
          referralBonusAwarded = true;
        }
      }

      // IMPORTANTE: Registrar cobro NO modifica unpaidFeeDue ni unpaidRevealsCount
      const [updated] = await tx
        .update(operators)
        .set({
          completedRoundsCount: nextCount,
          goalSaved: op.goalSaved + addedGoal,
          avgExecutionSec: nextAvgSec,
          referralBonusReveals: op.referralBonusReveals + extraBonusForSelf,
          referralRewardClaimed: markClaimed,
          lastActivityAt: new Date(),
        })
        .where(eq(operators.id, op.id))
        .returning();

      await tx.insert(movements).values({
        operatorId: op.id,
        eventType: 'ROUND_COMPLETED',
        routeId: '',
        routeSummary: params.routeSummary.slice(0, 120),
        capitalArs: params.capitalArs,
        grossProfitArs: addedGoal,
        feeRatePct: 0,
        feeAmountArs: 0,
        metadataJson: JSON.stringify({
          elapsedSec: cleanElapsed,
          netProfitArs: params.netProfitArs,
        }),
      });

      return { operator: sanitizeOperator(updated), referralBonusAwarded };
    });
  } catch (error) {
    console.error('Error recording completed round:', error);
    throw new Error('No se pudo registrar la vuelta completada.');
  }
}

export async function submitPaymentReceipt(params: {
  uid: string;
  amountArs: number;
  paymentType?: 'DEBT' | PaidPlanId;
  receiptFileName: string;
  ocrExtractedText: string;
}): Promise<{ receipt: PaymentReceiptRow; detectedRefCode: string | null }> {
  try {
    const rows = await db
      .select()
      .from(operators)
      .where(eq(operators.uid, params.uid))
      .limit(1);

    const op = rows[0];
    if (!op) {
      throw new DomainError(
        404,
        'OPERATOR_NOT_FOUND',
        'No encontramos tu perfil de operador.'
      );
    }

    const plan = findPaidPlan(params.paymentType);
    const paymentType: 'DEBT' | PaidPlanId = plan ? plan.id : 'DEBT';
    const safeAmount = plan
      ? plan.priceArs
      : Number.isFinite(params.amountArs) && params.amountArs > 0
      ? params.amountArs
      : Math.max(1, op.unpaidFeeDue);

    const detectedRef = extractRefCodeFromText(
      `${params.ocrExtractedText} ${params.receiptFileName}`
    );

    const [created] = await db
      .insert(paymentReceipts)
      .values({
        operatorId: op.id,
        amountArs: safeAmount,
        paymentRefCode: detectedRef || op.paymentRefCode,
        paymentType,
        provider: 'MANUAL_TRANSFER',
        receiptFileName: params.receiptFileName.slice(0, 140),
        ocrExtractedText: params.ocrExtractedText.slice(0, 2000),
        status: 'PENDING_REVIEW',
      })
      .returning();

    return { receipt: created, detectedRefCode: detectedRef };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Error submitting payment receipt:', error);
    throw new Error('No se pudo registrar el comprobante de pago.');
  }
}

export async function grantProPassAtomic(params: {
  targetOperatorId: number;
  planId: PaidPlanId;
  paidAmountArs?: number;
  reviewedByUid: string;
}): Promise<{ operator: SafeOperator }> {
  const plan = findPaidPlan(params.planId);
  if (!plan) {
    throw new DomainError(400, 'INVALID_PLAN', 'Plan seleccionado inválido.');
  }

  try {
    return await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(operators)
        .where(eq(operators.id, params.targetOperatorId))
        .for('update');
      const op = rows[0];
      if (!op) {
        throw new DomainError(404, 'OPERATOR_NOT_FOUND', 'Operador no encontrado.');
      }

      const now = Date.now();
      const baseProMs =
        op.proPassExpiresAt && op.proPassExpiresAt.getTime() > now
          ? op.proPassExpiresAt.getTime()
          : now;
      const nextProExpiry = new Date(baseProMs + plan.durationDays * 86_400_000);

      let nextBotExpiry = op.botPassExpiresAt;
      if (plan.includesBot) {
        const baseBotMs =
          op.botPassExpiresAt && op.botPassExpiresAt.getTime() > now
            ? op.botPassExpiresAt.getTime()
            : now;
        nextBotExpiry = new Date(baseBotMs + plan.durationDays * 86_400_000);
      }

      const revenue =
        typeof params.paidAmountArs === 'number' && params.paidAmountArs >= 0
          ? params.paidAmountArs
          : plan.priceArs;

      const [updatedOp] = await tx
        .update(operators)
        .set({
          proPlanName: plan.id,
          proPassExpiresAt: nextProExpiry,
          botPassExpiresAt: nextBotExpiry,
          totalPaidFees: op.totalPaidFees + revenue,
          unpaidRevealsCount: 0,
          unpaidFeeDue: 0,
          unpaidGrossProfit: 0,
          estado: 'ACTIVO',
          lastActivityAt: new Date(),
        })
        .where(eq(operators.id, op.id))
        .returning();

      await tx.insert(movements).values({
        operatorId: op.id,
        eventType: plan.includesBot ? 'BOT_PASS_ACTIVATED' : 'PRO_PASS_ACTIVATED',
        routeId: plan.id,
        routeSummary: `${plan.name} activado (${plan.durationDays} días)`,
        capitalArs: 0,
        grossProfitArs: 0,
        feeRatePct: 0,
        feeAmountArs: revenue,
        metadataJson: JSON.stringify({
          planId: plan.id,
          expiresAt: (plan.includesBot ? nextBotExpiry : nextProExpiry)?.toISOString() ?? null,
          reviewedByUid: params.reviewedByUid,
        }),
      });

      return { operator: sanitizeOperator(updatedOp) };
    });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Error granting Plan:', error);
    throw new Error('No se pudo activar el plan elegido.');
  }
}

export async function settleOperatorDebtAtomic(params: {
  targetOperatorId?: number;
  paymentRefCode?: string;
  receiptId?: number;
  provider: 'MANUAL_TRANSFER' | 'MERCADOPAGO';
  mpPaymentId?: string;
  paidAmountArs?: number;
  reviewedByUid: string;
}): Promise<{ operator: SafeOperator; alreadyProcessed: boolean; activatedPlan?: PaidPlanId }> {
  try {
    return await db.transaction(async (tx) => {
      if (params.mpPaymentId) {
        const existingMp = await tx
          .select()
          .from(paymentReceipts)
          .where(eq(paymentReceipts.mpPaymentId, params.mpPaymentId))
          .limit(1);
        if (existingMp.length > 0) {
          const opRows = await tx
            .select()
            .from(operators)
            .where(eq(operators.id, existingMp[0].operatorId))
            .limit(1);
          if (opRows[0]) {
            return { operator: sanitizeOperator(opRows[0]), alreadyProcessed: true };
          }
        }
      }

      let receiptRow: PaymentReceiptRow | null = null;
      if (params.receiptId) {
        const rRows = await tx
          .select()
          .from(paymentReceipts)
          .where(eq(paymentReceipts.id, params.receiptId))
          .limit(1);
        receiptRow = rRows[0] ?? null;
      }

      let opRows: OperatorRow[] = [];
      if (params.targetOperatorId) {
        opRows = await tx
          .select()
          .from(operators)
          .where(eq(operators.id, params.targetOperatorId))
          .for('update');
      } else if (params.paymentRefCode) {
        opRows = await tx
          .select()
          .from(operators)
          .where(eq(operators.paymentRefCode, params.paymentRefCode))
          .for('update');
      }

      const op = opRows[0];
      if (!op) {
        throw new DomainError(
          404,
          'OPERATOR_NOT_FOUND',
          'No se encontró el operador a liquidar.'
        );
      }

      const paymentType = receiptRow?.paymentType ?? 'DEBT';
      const paidPlan = findPaidPlan(paymentType);

      const settledFee = paidPlan
        ? receiptRow?.amountArs ?? paidPlan.priceArs
        : op.unpaidFeeDue > 0
        ? op.unpaidFeeDue
        : Math.max(0, receiptRow?.amountArs ?? params.paidAmountArs ?? 0);

      let nextProPlanName = op.proPlanName;
      let nextProExpiresAt = op.proPassExpiresAt;
      let nextBotExpiresAt = op.botPassExpiresAt;

      if (paidPlan) {
        const now = Date.now();
        const baseProMs =
          op.proPassExpiresAt && op.proPassExpiresAt.getTime() > now
            ? op.proPassExpiresAt.getTime()
            : now;
        nextProPlanName = paidPlan.id;
        nextProExpiresAt = new Date(baseProMs + paidPlan.durationDays * 86_400_000);

        if (paidPlan.includesBot) {
          const baseBotMs =
            op.botPassExpiresAt && op.botPassExpiresAt.getTime() > now
              ? op.botPassExpiresAt.getTime()
              : now;
          nextBotExpiresAt = new Date(baseBotMs + paidPlan.durationDays * 86_400_000);
        }
      }

      const [updatedOp] = await tx
        .update(operators)
        .set({
          totalPaidFees: op.totalPaidFees + settledFee,
          unpaidRevealsCount: 0,
          unpaidFeeDue: 0,
          unpaidGrossProfit: 0,
          proPlanName: nextProPlanName,
          proPassExpiresAt: nextProExpiresAt,
          botPassExpiresAt: nextBotExpiresAt,
          estado: 'ACTIVO',
          lastActivityAt: new Date(),
        })
        .where(eq(operators.id, op.id))
        .returning();

      if (params.receiptId) {
        await tx
          .update(paymentReceipts)
          .set({
            status: 'APPROVED',
            reviewedByUid: params.reviewedByUid,
            reviewedAt: new Date(),
          })
          .where(eq(paymentReceipts.id, params.receiptId));
      } else if (params.provider === 'MERCADOPAGO') {
        await tx.insert(paymentReceipts).values({
          operatorId: op.id,
          amountArs: settledFee > 0 ? settledFee : params.paidAmountArs ?? 1,
          paymentRefCode: op.paymentRefCode,
          paymentType: paidPlan ? paidPlan.id : 'DEBT',
          provider: 'MERCADOPAGO',
          mpPaymentId: params.mpPaymentId ?? null,
          receiptFileName: 'aviso-mercadopago',
          ocrExtractedText: `Pago aprobado Mercado Pago ID ${params.mpPaymentId ?? ''}`,
          status: 'APPROVED',
          reviewedByUid: params.reviewedByUid,
          reviewedAt: new Date(),
        });
      } else {
        await tx
          .update(paymentReceipts)
          .set({
            status: 'APPROVED',
            reviewedByUid: params.reviewedByUid,
            reviewedAt: new Date(),
          })
          .where(
            and(
              eq(paymentReceipts.operatorId, op.id),
              eq(paymentReceipts.status, 'PENDING_REVIEW')
            )
          );
      }

      await tx.insert(movements).values({
        operatorId: op.id,
        eventType: paidPlan
          ? paidPlan.includesBot
            ? 'BOT_PASS_ACTIVATED'
            : 'PRO_PASS_ACTIVATED'
          : params.provider === 'MERCADOPAGO'
          ? 'PAYMENT_SETTLED_MP'
          : 'ADMIN_SETTLEMENT',
        routeId: paidPlan ? paidPlan.id : '',
        routeSummary: paidPlan
          ? `${paidPlan.name} aprobado (${op.paymentRefCode})`
          : params.provider === 'MERCADOPAGO'
          ? `Liquidación automática Mercado Pago (${op.paymentRefCode})`
          : `Liquidación aprobada por Maestro (${op.paymentRefCode})`,
        capitalArs: 0,
        grossProfitArs: 0,
        feeRatePct: 0,
        feeAmountArs: settledFee,
        metadataJson: JSON.stringify({
          reviewedByUid: params.reviewedByUid,
          mpPaymentId: params.mpPaymentId ?? null,
          receiptId: params.receiptId ?? null,
          activatedPlan: paidPlan?.id ?? null,
        }),
      });

      return {
        operator: sanitizeOperator(updatedOp),
        alreadyProcessed: false,
        activatedPlan: paidPlan?.id,
      };
    });
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Error settling operator debt:', error);
    throw new Error('No se pudo procesar la liquidación del operador.');
  }
}

export async function getActivePaymentDestination(): Promise<PaymentDestinationInfo> {
  const defaultLimit =
    Number(process.env.MERCADOPAGO_MONTHLY_LIMIT_ARS) ||
    PAYMENT_CONFIG.mercadoPagoMonthlyLimitArs;

  try {
    const [approvedReceipts, latestConfigRows] = await Promise.all([
      db
        .select()
        .from(paymentReceipts)
        .where(eq(paymentReceipts.status, 'APPROVED'))
        .orderBy(desc(paymentReceipts.createdAt))
        .limit(500),
      db
        .select()
        .from(movements)
        .where(eq(movements.eventType, 'PAYMENT_ROUTING_CONFIG'))
        .orderBy(desc(movements.createdAt))
        .limit(1),
    ]);

    let configuredLimit = defaultLimit;
    let forceLemon = false;

    const latestConfig = latestConfigRows[0];
    if (latestConfig?.metadataJson) {
      try {
        const parsed = JSON.parse(latestConfig.metadataJson) as {
          mpMonthlyLimitArs?: number;
          forceLemon?: boolean;
        };
        if (
          typeof parsed.mpMonthlyLimitArs === 'number' &&
          parsed.mpMonthlyLimitArs >= 50_000
        ) {
          configuredLimit = Math.round(parsed.mpMonthlyLimitArs);
        }
        if (typeof parsed.forceLemon === 'boolean') {
          forceLemon = parsed.forceLemon;
        }
      } catch {
        // ignore malformed config JSON
      }
    }

    const currentMonthPrefix = getArgentinaTimeParts(new Date()).dateKey.slice(0, 7);
    const mpMonthlyCollectedArs = approvedReceipts
      .filter((r) => {
        const refDate = r.reviewedAt ?? r.createdAt;
        const receiptMonth = getArgentinaTimeParts(refDate).dateKey.slice(0, 7);
        if (receiptMonth !== currentMonthPrefix) return false;
        const text = `${r.provider} ${r.ocrExtractedText ?? ''}`.toLowerCase();
        // Exclude receipts already paid explicitly to Lemon
        if (text.includes('sebas.digital') || text.includes('lemon')) return false;
        return true;
      })
      .reduce((sum, r) => sum + Math.max(0, r.amountArs), 0);

    return resolvePaymentDestination({
      mpMonthlyCollectedArs,
      mpMonthlyLimitArs: configuredLimit,
      forceLemon,
    });
  } catch (error) {
    console.error('Error computing active payment destination:', error);
    return resolvePaymentDestination({
      mpMonthlyCollectedArs: 0,
      mpMonthlyLimitArs: defaultLimit,
      forceLemon: false,
    });
  }
}

export async function updatePaymentRoutingConfig(params: {
  adminUid: string;
  mpMonthlyLimitArs?: number;
  forceLemon?: boolean;
}): Promise<PaymentDestinationInfo> {
  const current = await getActivePaymentDestination();
  const nextLimit =
    typeof params.mpMonthlyLimitArs === 'number' &&
    Number.isFinite(params.mpMonthlyLimitArs) &&
    params.mpMonthlyLimitArs >= 50_000
      ? Math.min(50_000_000, Math.round(params.mpMonthlyLimitArs))
      : current.mpMonthlyLimitArs;
  const nextForceLemon =
    typeof params.forceLemon === 'boolean' ? params.forceLemon : current.forceLemon;

  // Find any operator id to attach the config movement row (admin or first operator)
  const adminRows = await db
    .select({ id: operators.id })
    .from(operators)
    .orderBy(desc(operators.id))
    .limit(1);

  if (adminRows[0]) {
    await db.insert(movements).values({
      operatorId: adminRows[0].id,
      eventType: 'PAYMENT_ROUTING_CONFIG',
      routeId: nextForceLemon ? 'LEMON' : 'AUTO',
      routeSummary: nextForceLemon
        ? `Alias forzado a Lemon Cash (${PAYMENT_CONFIG.fallbackAlias})`
        : `Tope Mercado Pago actualizado a ${formatArs(nextLimit)}`,
      capitalArs: nextLimit,
      grossProfitArs: 0,
      feeRatePct: 0,
      feeAmountArs: 0,
      metadataJson: JSON.stringify({
        adminUid: params.adminUid,
        mpMonthlyLimitArs: nextLimit,
        forceLemon: nextForceLemon,
      }),
    });
  }

  return resolvePaymentDestination({
    mpMonthlyCollectedArs: current.mpMonthlyCollectedArs,
    mpMonthlyLimitArs: nextLimit,
    forceLemon: nextForceLemon,
  });
}

export async function getAdminOverview() {
  try {
    const [allOperators, pendingReceipts, allMovements] = await Promise.all([
      db.select().from(operators).orderBy(desc(operators.lastActivityAt)),
      db
        .select()
        .from(paymentReceipts)
        .where(eq(paymentReceipts.status, 'PENDING_REVIEW'))
        .orderBy(desc(paymentReceipts.createdAt))
        .limit(50),
      db.select().from(movements).orderBy(desc(movements.createdAt)).limit(500),
    ]);

    const safeOps = allOperators.map(sanitizeOperator);
    const opById = new Map<number, SafeOperator>();
    for (const op of safeOps) {
      opById.set(op.id, op);
    }

    const totalPendingFees = safeOps.reduce((sum, o) => sum + o.unpaidFeeDue, 0);
    const totalCollectedFees = safeOps.reduce((sum, o) => sum + o.totalPaidFees, 0);
    const activeProCount = safeOps.filter((o) => o.hasActiveProPass).length;
    const activeBotCount = safeOps.filter((o) => o.hasActiveBotPass).length;
    const totalReferralsCount = safeOps.reduce((sum, o) => sum + o.referralsCount, 0);

    const proPassRevenue = allMovements
      .filter((m) => m.eventType === 'PRO_PASS_ACTIVATED' || m.eventType === 'BOT_PASS_ACTIVATED')
      .reduce((sum, m) => sum + Math.max(0, m.feeAmountArs), 0);
    const botPassRevenue = allMovements
      .filter((m) => m.eventType === 'BOT_PASS_ACTIVATED')
      .reduce((sum, m) => sum + Math.max(0, m.feeAmountArs), 0);
    const debtCollectedFees = Math.max(0, totalCollectedFees - proPassRevenue);

    const completedMovements = allMovements.filter(
      (m) => m.eventType === 'ROUND_COMPLETED'
    );

    const totalCompletedRounds = Math.max(
      completedMovements.length,
      safeOps.reduce((sum, o) => sum + o.completedRoundsCount, 0)
    );
    const totalVolumeOperatedArs = completedMovements.reduce(
      (sum, m) => sum + Math.max(0, m.capitalArs),
      0
    );
    const totalUserProfitArs = Math.max(
      completedMovements.reduce((sum, m) => sum + Math.max(0, m.grossProfitArs), 0),
      safeOps.reduce((sum, o) => sum + Math.max(0, o.goalSaved), 0)
    );

    // Mejor operación individual (para publicidad / caso de éxito)
    let biggestSingleTrade: {
      operatorName: string;
      routeSummary: string;
      capitalArs: number;
      profitArs: number;
      createdAt: string;
    } | null = null;

    // Best single profit per operator + top routes aggregation
    const bestByOpId = new Map<number, number>();
    const routeStats = new Map<
      string,
      { routeSummary: string; count: number; totalProfitArs: number }
    >();

    for (const m of completedMovements) {
      const profit = Math.max(0, m.grossProfitArs);
      const prevBest = bestByOpId.get(m.operatorId) ?? 0;
      if (profit > prevBest) bestByOpId.set(m.operatorId, profit);

      if (!biggestSingleTrade || profit > biggestSingleTrade.profitArs) {
        const op = opById.get(m.operatorId);
        biggestSingleTrade = {
          operatorName: op?.nombre ?? `Operador #${m.operatorId}`,
          routeSummary: m.routeSummary,
          capitalArs: m.capitalArs,
          profitArs: profit,
          createdAt: m.createdAt.toISOString(),
        };
      }

      const routeKey = m.routeSummary.trim() || 'Ruta USDT/ARS';
      const existing = routeStats.get(routeKey) ?? {
        routeSummary: routeKey,
        count: 0,
        totalProfitArs: 0,
      };
      existing.count += 1;
      existing.totalProfitArs += profit;
      routeStats.set(routeKey, existing);
    }

    const topWinners = [...safeOps]
      .sort(
        (a, b) =>
          b.goalSaved - a.goalSaved ||
          b.completedRoundsCount - a.completedRoundsCount
      )
      .slice(0, 10)
      .map((op, index) => ({
        rank: index + 1,
        id: op.id,
        nombre: op.nombre,
        paymentRefCode: op.paymentRefCode,
        totalProfitArs: op.goalSaved,
        completedRoundsCount: op.completedRoundsCount,
        avgExecutionSec: op.avgExecutionSec,
        bestSingleProfitArs: bestByOpId.get(op.id) ?? 0,
        hasActiveProPass: op.hasActiveProPass,
        referralsCount: op.referralsCount,
      }));

    const topRoutes = Array.from(routeStats.values())
      .sort((a, b) => b.totalProfitArs - a.totalProfitArs || b.count - a.count)
      .slice(0, 6)
      .map((r) => ({
        routeSummary: r.routeSummary,
        count: r.count,
        totalProfitArs: r.totalProfitArs,
        avgProfitArs: r.count > 0 ? Math.round(r.totalProfitArs / r.count) : 0,
      }));

    const recentOperations = completedMovements.slice(0, 25).map((m) => {
      const op = opById.get(m.operatorId);
      return {
        id: m.id,
        operatorName: op?.nombre ?? `Operador #${m.operatorId}`,
        routeSummary: m.routeSummary,
        capitalArs: m.capitalArs,
        profitArs: m.grossProfitArs,
        createdAt: m.createdAt.toISOString(),
      };
    });

    const optInContacts = safeOps
      .filter((o) => o.whatsappOptIn)
      .map((o) => ({
        id: o.id,
        nombre: o.nombre,
        whatsapp: o.whatsapp,
        paymentRefCode: o.paymentRefCode,
      }));

    const champion = topWinners[0] ?? null;
    const championFirstName = champion ? champion.nombre.split(' ')[0] : 'Un operador';
    const marketingCopies = [
      {
        id: 'whatsapp_proof',
        title: 'Mensaje WhatsApp / Estados (Prueba Social)',
        text: `🔥 Así viene VueltaAR en vivo:\n✅ ${totalCompletedRounds} vueltas de arbitraje completadas\n💰 ${formatArs(totalUserProfitArs)} en ganancias netas registradas por la comunidad\n🏆 Mayor ganador: ${championFirstName} con ${formatArs(champion?.totalProfitArs ?? 0)}\n\nProbá tu 1° jugada GRATIS y destapá las rutas en vivo 👇`,
      },
      {
        id: 'reels_hook',
        title: 'Guion corto TikTok / Videos cortos Instagram',
        text: biggestSingleTrade
          ? `¿Sabías que con arbitraje cripto y Cadenas en 3 pasos podés sacarle diferencia al dólar todos los días? Hoy en VueltaAR un operador metió ${formatArs(biggestSingleTrade.profitArs)} limpios en una sola vuelta con ${formatArs(biggestSingleTrade.capitalArs)}. Y la 1° jugada es 100% gratis.`
          : `Mientras todos miran el dólar quieto, en VueltaAR cruzamos USDT, USDC, DAI y MEP en tiempo real con el paso a paso exacto de qué billetera usar. Ya somos ${safeOps.length} operadores activos. Probá tu 1° jugada gratis hoy.`,
      },
      {
        id: 'pro_promo',
        title: 'Promo Pase Libre y Bot Automático (Para usuarios activos)',
        text: `🚀 ¿Operás varias vueltas por día? Activá el Pase Libre de VueltaAR (desde $7.900/semana) o el Plan Bot Automático ($49.900/mes) para operar en automático en tu propia cuenta de Binance/Bybit sin entregar tu plata. ¡Se paga solo con tus primeras vueltas!`,
      },
    ];

    const paymentRouting = await getActivePaymentDestination();

    return {
      metrics: {
        activeOperatorsCount: safeOps.length,
        activeProCount,
        activeBotCount,
        totalPendingFees,
        totalCollectedFees,
        debtCollectedFees,
        proPassRevenue,
        botPassRevenue,
        optInContactsCount: optInContacts.length,
        totalCompletedRounds,
        totalVolumeOperatedArs,
        totalUserProfitArs,
        totalReferralsCount,
      },
      paymentRouting,
      topWinners,
      biggestSingleTrade,
      topRoutes,
      recentOperations,
      marketingCopies,
      operators: safeOps,
      optInContacts,
      pendingReceipts,
      recentMovements: allMovements.slice(0, 40),
    };
  } catch (error) {
    console.error('Error fetching admin overview:', error);
    throw new Error('No se pudo cargar el panel administrativo.');
  }
}
