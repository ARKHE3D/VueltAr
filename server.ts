import 'dotenv/config';
import cors from 'cors';
import crypto from 'crypto';
import express, { type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  computeArbitrageScan,
  computeChainArbitrageOpportunities,
  computeDollarArbitrageOpportunities,
  DEFAULT_CAPITAL_ARS,
  evaluateArgentinaMarketStatus,
  parseCriptoYaDolar,
  type CriptoYaApiResponse,
  type CriptoYaDolarApiResponse,
  type DollarRatesSnapshot,
  type PriceMode,
  type SpreadAlertPayload,
} from './src/utils/arbitrage.ts';
import {
  fetchCcxtGlobalSpot,
  fetchCriptoYaStablecoin,
  fetchDolarApiFiat,
} from './src/lib/marketData.ts';
import { findPaidPlan, PAYMENT_CONFIG, type PaidPlanId } from './src/config/affiliates.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getMasterKeyStatus,
  setupFirstRunMasterKey,
  verifyMasterKeyLogin,
} from './src/lib/masterAuth.ts';
import {
  getUserBotState,
  runUserBotCycle,
  saveUserBotConfig,
  toggleUserBotActive,
} from './src/lib/tradingBot.ts';
import {
  buildVirtualMasterOperator,
  DomainError,
  getActivePaymentDestination,
  getAdminOverview,
  getOperatorByUid,
  getOperatorMovements,
  grantProPassAtomic,
  recordCompletedRound,
  registerOrUpdateOperator,
  revealRouteAtomic,
  settleOperatorDebtAtomic,
  submitPaymentReceipt,
  updatePaymentRoutingConfig,
} from './src/db/operators.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CRYPTOYA_URL = 'https://criptoya.com/api/usdt/ars/1';
const CRYPTOYA_DOLAR_URL = 'https://criptoya.com/api/dolar';

let cachedCriptoYaData: { data: CriptoYaApiResponse; fetchedAtMs: number } | null = null;
let inFlightCriptoYa: Promise<CriptoYaApiResponse> | null = null;
let cachedDolarData: { data: CriptoYaDolarApiResponse; fetchedAtMs: number } | null = null;
let inFlightDolar: Promise<CriptoYaDolarApiResponse | null> | null = null;
const CRYPTOYA_CACHE_TTL_MS = 8_000;

async function fetchLiveCriptoYa(forceFresh = false): Promise<CriptoYaApiResponse> {
  const now = Date.now();
  if (
    !forceFresh &&
    cachedCriptoYaData &&
    now - cachedCriptoYaData.fetchedAtMs < CRYPTOYA_CACHE_TTL_MS
  ) {
    return cachedCriptoYaData.data;
  }

  if (inFlightCriptoYa) {
    return inFlightCriptoYa;
  }

  inFlightCriptoYa = (async () => {
    const upstream = await fetch(CRYPTOYA_URL, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'VueltaAR-Monitor/1.0',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!upstream.ok) {
      throw new DomainError(
        502,
        'CRYPTOYA_UPSTREAM_ERROR',
        `CriptoYa respondió con estado ${upstream.status}. Intentá nuevamente en unos segundos.`
      );
    }

    const rawData = (await upstream.json()) as CriptoYaApiResponse;
    if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
      throw new DomainError(
        502,
        'CRYPTOYA_INVALID_FORMAT',
        'La respuesta de CriptoYa no tiene el formato esperado.'
      );
    }

    cachedCriptoYaData = { data: rawData, fetchedAtMs: Date.now() };
    return rawData;
  })().finally(() => {
    inFlightCriptoYa = null;
  });

  return inFlightCriptoYa;
}

async function fetchLiveCriptoYaDolar(
  forceFresh = false
): Promise<CriptoYaDolarApiResponse | null> {
  const now = Date.now();
  if (
    !forceFresh &&
    cachedDolarData &&
    now - cachedDolarData.fetchedAtMs < CRYPTOYA_CACHE_TTL_MS
  ) {
    return cachedDolarData.data;
  }

  if (inFlightDolar) {
    return inFlightDolar;
  }

  inFlightDolar = (async () => {
    try {
      const upstream = await fetch(CRYPTOYA_DOLAR_URL, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'VueltaAR-Monitor/1.0',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) return cachedDolarData?.data ?? null;
      const rawData = (await upstream.json()) as CriptoYaDolarApiResponse;
      if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
        return cachedDolarData?.data ?? null;
      }
      cachedDolarData = { data: rawData, fetchedAtMs: Date.now() };
      return rawData;
    } catch {
      return cachedDolarData?.data ?? null;
    }
  })().finally(() => {
    inFlightDolar = null;
  });

  return inFlightDolar;
}

function handleRouteError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof DomainError) {
    res.status(error.statusCode).json({
      error: error.message,
      code: error.code,
      ...(error.details ?? {}),
    });
    return;
  }

  const message =
    error instanceof Error && error.name === 'TimeoutError'
      ? 'Tiempo de espera agotado al consultar servicio externo.'
      : error instanceof Error
      ? error.message
      : fallbackMessage;

  res.status(500).json({ error: message || fallbackMessage });
}

function verifyMercadoPagoSignature(
  req: express.Request,
  paymentId: string
): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret) return true; // No secret configured: rely on live MP API lookup

  const xSignature = req.headers['x-signature'];
  const xRequestId = req.headers['x-request-id'];
  if (typeof xSignature !== 'string' || typeof xRequestId !== 'string') {
    return false;
  }

  const parts = Object.fromEntries(
    xSignature.split(',').map((kv) => {
      const [k, v] = kv.trim().split('=');
      return [k, v];
    })
  );
  if (!parts.ts || !parts.v1) return false;

  const manifest = `id:${paymentId};request-id:${xRequestId};ts:${parts.ts};`;
  const computed = crypto
    .createHmac('sha256', secret)
    .update(manifest)
    .digest('hex');

  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(parts.v1, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function createServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'vueltaar' });
  });

  // ==========================================================================
  // ACCESO MAESTRO (CORREO + CLAVE MAESTRA) CON LÍMITE DE INTENTOS
  // ==========================================================================
  const masterAuthAttempts = new Map<string, { count: number; resetAt: number }>();
  const MASTER_AUTH_WINDOW_MS = 15 * 60 * 1000;
  const MASTER_AUTH_MAX_ATTEMPTS = 8;

  function enforceMasterRateLimit(req: express.Request, res: express.Response): boolean {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const record = masterAuthAttempts.get(ip);
    if (!record || record.resetAt <= now) {
      masterAuthAttempts.set(ip, { count: 1, resetAt: now + MASTER_AUTH_WINDOW_MS });
      return true;
    }
    if (record.count >= MASTER_AUTH_MAX_ATTEMPTS) {
      res.status(429).json({
        error: 'Demasiados intentos fallidos. Esperá unos minutos antes de volver a intentar.',
      });
      return false;
    }
    record.count += 1;
    return true;
  }

  app.get('/api/master/status', async (_req, res) => {
    try {
      const status = await getMasterKeyStatus();
      res.json(status);
    } catch (error) {
      handleRouteError(res, error, 'No se pudo consultar el estado del Acceso Maestro.');
    }
  });

  app.post('/api/master/setup', async (req, res) => {
    if (!enforceMasterRateLimit(req, res)) return;
    try {
      const { email, masterKey } = req.body ?? {};
      const result = await setupFirstRunMasterKey({
        email: String(email ?? ''),
        masterKey: String(masterKey ?? ''),
      });
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'No se pudo crear la clave maestra.');
    }
  });

  app.post('/api/master/login', async (req, res) => {
    if (!enforceMasterRateLimit(req, res)) return;
    try {
      const { email, masterKey } = req.body ?? {};
      const result = await verifyMasterKeyLogin({
        email: String(email ?? ''),
        masterKey: String(masterKey ?? ''),
      });
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'No se pudo validar el Acceso Maestro.');
    }
  });

  let latestSpreadAlert: SpreadAlertPayload | null = null;
  const BACKGROUND_MONITOR_INTERVAL_MS = 45_000;

  async function buildFullArbitrageScan(
    capitalArs: number,
    priceMode: PriceMode,
    forceFresh = true
  ) {
    const [rawData, usdcRawData, daiRawData, fiatPayload] = await Promise.all([
      fetchLiveCriptoYa(forceFresh),
      fetchCriptoYaStablecoin('usdc', false),
      fetchCriptoYaStablecoin('dai', false),
      fetchDolarApiFiat(false),
    ]);

    const result = computeArbitrageScan(rawData, capitalArs, {
      priceMode,
      maxRoutes: 24,
    });

    const chainOpportunities = computeChainArbitrageOpportunities(
      {
        USDT: rawData,
        USDC: usdcRawData,
        DAI: daiRawData,
      },
      capitalArs,
      {
        priceMode,
        maxChains: 12,
      }
    );

    let dollarRates: DollarRatesSnapshot | null = fiatPayload?.snapshot ?? null;
    if (!dollarRates) {
      const fallbackRawDolar = await fetchLiveCriptoYaDolar(forceFresh);
      if (fallbackRawDolar) {
        dollarRates = parseCriptoYaDolar(fallbackRawDolar, result.fetchedAt);
      }
    }

    const referenceArs =
      dollarRates?.mepAl30Ci ??
      dollarRates?.cclAl30Ci ??
      result.lowestBuyExchange?.ask ??
      null;
    const globalSpot = await fetchCcxtGlobalSpot(referenceArs, false);

    const baseMarketStatus = evaluateArgentinaMarketStatus(new Date(), 0);
    const dollarOpportunities = dollarRates
      ? computeDollarArbitrageOpportunities(dollarRates, result, capitalArs, {
          globalSpot,
          marketStatus: baseMarketStatus,
        })
      : [];

    const activeDollarTop = dollarOpportunities.find((o) => !o.isDisabled);
    const topChain = chainOpportunities[0] ?? null;
    const topCryptoSpread = result.bestRoute?.netSpreadPct ?? 0;
    const topDollarSpread = activeDollarTop?.netSpreadPct ?? 0;
    const topChainSpread = topChain?.netSpreadPct ?? 0;
    const topSpreadPct = Math.max(topCryptoSpread, topDollarSpread, topChainSpread);

    const marketStatus = evaluateArgentinaMarketStatus(new Date(), topSpreadPct);

    let activeAlert: SpreadAlertPayload | null = null;
    if (topSpreadPct > 1.5) {
      const isChainWinner =
        topChain && topChainSpread >= topCryptoSpread && topChainSpread >= topDollarSpread;
      const isDollarWinner =
        !isChainWinner && activeDollarTop && topDollarSpread >= topCryptoSpread;
      activeAlert = {
        id: isChainWinner
          ? `${topChain.id}:${Math.round(topSpreadPct * 10)}`
          : isDollarWinner
          ? `${activeDollarTop.id}:${Math.round(topSpreadPct * 10)}`
          : `${result.bestRoute?.id ?? 'crypto'}:${Math.round(topSpreadPct * 10)}`,
        spreadPct: Number(topSpreadPct.toFixed(2)),
        profitArs: Math.round(
          isChainWinner
            ? topChain.netProfitArs
            : isDollarWinner
            ? activeDollarTop.netProfitArs
            : result.bestRoute?.netProfitArs ?? 0
        ),
        routeHint: isChainWinner
          ? topChain.blindCategoryLabel
          : isDollarWinner
          ? activeDollarTop.blindCategoryLabel ?? activeDollarTop.title
          : `${result.bestRoute?.buyCategoryLabel ?? 'Cripto'} → ${result.bestRoute?.sellCategoryLabel ?? 'P2P'} (Modo Ciego)`,
        marketType: isDollarWinner
          ? activeDollarTop.marketType ?? 'fiat_blue'
          : 'crypto_24_7',
        detectedAt: result.fetchedAt,
      };
      latestSpreadAlert = activeAlert;
    }

    result.dollarRates = dollarRates;
    result.dollarOpportunities = dollarOpportunities;
    result.chainOpportunities = chainOpportunities;
    result.globalSpot = globalSpot;
    result.marketStatus = marketStatus;
    result.activeAlert = activeAlert;

    return result;
  }

  // Monitor silencioso en segundo plano para alertas > 1.5%
  const runBackgroundSpreadMonitor = async () => {
    try {
      await buildFullArbitrageScan(DEFAULT_CAPITAL_ARS, 'base', false);
    } catch {
      // Non-fatal background check
    }
  };
  const monitorInterval = setInterval(() => {
    void runBackgroundSpreadMonitor();
  }, BACKGROUND_MONITOR_INTERVAL_MS);
  monitorInterval.unref?.();

  // ==========================================================================
  // DOLARAPI FIAT (CACHEADO 1 MINUTO) + MONITOR DE ALERTAS
  // ==========================================================================
  app.get('/api/fiat', async (_req, res) => {
    try {
      const fiat = await fetchDolarApiFiat(false);
      if (fiat) {
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.json(fiat);
        return;
      }

      const fallbackDolar = await fetchLiveCriptoYaDolar(false);
      if (fallbackDolar) {
        const snapshot = parseCriptoYaDolar(fallbackDolar, new Date().toISOString());
        res.json({
          fetchedAt: snapshot.fetchedAt,
          cached: false,
          source: 'criptoya.com/api/dolar (fallback)',
          oficial: { compra: snapshot.oficialBid, venta: snapshot.oficialAsk },
          blue: { compra: snapshot.blueBid, venta: snapshot.blueAsk },
          mep: { compra: snapshot.mepAl3024hs, venta: snapshot.mepAl30Ci },
          ccl: { compra: snapshot.cclAl30Ci, venta: snapshot.cclAl30Ci },
          snapshot,
        });
        return;
      }

      res.status(502).json({
        error: 'No se pudo obtener la cotización de dólar fiat desde DolarAPI.',
      });
    } catch (error) {
      handleRouteError(res, error, 'Error consultando DolarAPI.');
    }
  });

  app.get('/api/alerts/latest', async (_req, res) => {
    try {
      if (!latestSpreadAlert) {
        await runBackgroundSpreadMonitor();
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        thresholdPct: 1.5,
        alert: latestSpreadAlert,
        marketStatus: evaluateArgentinaMarketStatus(
          new Date(),
          latestSpreadAlert?.spreadPct ?? 0
        ),
      });
    } catch (error) {
      handleRouteError(res, error, 'Error consultando monitor de alertas.');
    }
  });

  app.get('/api/arbitrage', async (req, res) => {
    const rawCapital = req.query.capital;
    let capitalArs = DEFAULT_CAPITAL_ARS;

    if (rawCapital !== undefined) {
      const parsed = Number(rawCapital);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1_000_000_000_000) {
        res.status(400).json({
          error: 'El capital de trabajo debe ser un número positivo válido.',
        });
        return;
      }
      capitalArs = parsed;
    }

    const rawMode = req.query.mode;
    const priceMode: PriceMode = rawMode === 'total' ? 'total' : 'base';

    try {
      const result = await buildFullArbitrageScan(capitalArs, priceMode, true);
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch (error) {
      if (error instanceof DomainError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      const message =
        error instanceof Error && error.name === 'TimeoutError'
          ? 'Tiempo de espera agotado al consultar cotizaciones externas.'
          : 'No se pudo conectar con la API pública de CriptoYa / DolarAPI.';
      res.status(502).json({ error: message });
    }
  });

  // ==========================================================================
  // PERFIL DE OPERADOR & REGISTRO ANTI-EVASIÓN
  // ==========================================================================
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const operator = await getOperatorByUid(req.user!.uid);
      if (!operator) {
        if (req.isMasterSession) {
          const masterEmail = req.user!.email ?? 'HiSebastian@gmail.com';
          res.json({
            registered: true,
            isMasterSession: true,
            email: masterEmail,
            operator: buildVirtualMasterOperator(masterEmail, req.user!.uid),
            movements: [],
          });
          return;
        }
        res.json({
          registered: false,
          isMasterSession: false,
          email: req.user!.email ?? '',
          operator: null,
          movements: [],
        });
        return;
      }
      const recentMovements = await getOperatorMovements(operator.id, 15);
      res.json({
        registered: true,
        isMasterSession: Boolean(req.isMasterSession || operator.role === 'ADMIN'),
        email: req.user!.email ?? operator.email,
        operator,
        movements: recentMovements,
      });
    } catch (error) {
      handleRouteError(res, error, 'Error al consultar la sesión.');
    }
  });

  app.post('/api/auth/register-operator', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const operator = await registerOrUpdateOperator({
        uid: req.user!.uid,
        email: req.user!.email ?? String(body.email ?? ''),
        nombre: String(body.nombre ?? req.user!.name ?? ''),
        whatsapp: String(body.whatsapp ?? ''),
        pin: String(body.pin ?? ''),
        deviceFingerprint: String(body.deviceFingerprint ?? ''),
        whatsappOptIn: body.whatsappOptIn !== false,
        goalType: String(body.goalType ?? 'Salir de Deudas'),
        goalTarget: Number(body.goalTarget ?? 300000),
        referralCodeUsed:
          typeof body.referralCodeUsed === 'string' ? body.referralCodeUsed : undefined,
      });

      const recentMovements = await getOperatorMovements(operator.id, 15);
      res.json({ operator, movements: recentMovements });
    } catch (error) {
      handleRouteError(res, error, 'No se pudo completar el registro del operador.');
    }
  });

  // ==========================================================================
  // PAY-PER-SIGNAL IRREVERSIBLE: POST /api/reveal-route
  // ==========================================================================
  app.post('/api/reveal-route', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { buyExchangeId, sellExchangeId, capitalArs, mode } = req.body ?? {};
      const parsedCapital = Number(capitalArs);
      if (
        typeof buyExchangeId !== 'string' ||
        typeof sellExchangeId !== 'string' ||
        !Number.isFinite(parsedCapital) ||
        parsedCapital <= 0 ||
        parsedCapital > 1_000_000_000_000
      ) {
        res.status(400).json({ error: 'Parámetros de ruta o capital inválidos.' });
        return;
      }

      const priceMode: PriceMode = mode === 'total' ? 'total' : 'base';
      // Recalculamos en el servidor con CriptoYa real para evitar manipulación de ganancia bruta
      const rawData = await fetchLiveCriptoYa();
      const scan = computeArbitrageScan(rawData, parsedCapital, {
        priceMode,
        maxRoutes: 200,
      });

      const targetRoute = scan.routes.find(
        (r) => r.buyExchangeId === buyExchangeId && r.sellExchangeId === sellExchangeId
      );

      if (!targetRoute) {
        res.status(404).json({
          error: 'Esa ruta dejó de estar disponible en CriptoYa. Actualizá el radar.',
        });
        return;
      }

      const result = await revealRouteAtomic({
        uid: req.user!.uid,
        email: req.user!.email,
        isMasterSession: req.isMasterSession,
        route: targetRoute,
        capitalArs: parsedCapital,
      });

      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'No se pudo destapar la ruta.');
    }
  });

  // ==========================================================================
  // BOT AUTOMÁTICO SIN CUSTODIA (CON PLAN DIFERENCIADO Y ACCESO MAESTRO)
  // ==========================================================================
  async function checkHasBotAccess(req: AuthRequest): Promise<boolean> {
    if (req.isMasterSession) return true;
    const op = await getOperatorByUid(req.user!.uid);
    if (!op) return false;
    return op.role === 'ADMIN' || op.hasActiveBotPass;
  }

  app.get('/api/bot/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const hasAccess = await checkHasBotAccess(req);
      if (!hasAccess) {
        res.json({
          hasAccess: false,
          state: null,
        });
        return;
      }
      const state = await getUserBotState(req.user!.uid);
      res.json({ hasAccess: true, state });
    } catch (error) {
      handleRouteError(res, error, 'No se pudo cargar el estado del Bot Automático.');
    }
  });

  app.post('/api/bot/config', requireAuth, async (req: AuthRequest, res) => {
    try {
      const hasAccess = await checkHasBotAccess(req);
      if (!hasAccess) {
        res.status(402).json({
          code: 'BOT_PLAN_REQUIRED',
          error:
            'El Bot Automático requiere tener activo el Plan Bot Mensual o Trimestral.',
        });
        return;
      }
      const body = req.body ?? {};
      const state = await saveUserBotConfig(req.user!.uid, {
        exchangeId: String(body.exchangeId ?? 'binance'),
        pair: String(body.pair ?? 'USDC/USDT'),
        mode: String(body.mode ?? 'SIMULACION'),
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        apiSecret: typeof body.apiSecret === 'string' ? body.apiSecret : undefined,
        passphrase: typeof body.passphrase === 'string' ? body.passphrase : undefined,
        clearCredentials: body.clearCredentials === true,
        maxOrderUsdt: Number(body.maxOrderUsdt ?? 100),
        minSpreadPct: Number(body.minSpreadPct ?? 0.15),
        maxDailyLossUsdt: Number(body.maxDailyLossUsdt ?? 15),
        isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
      });
      res.json({ hasAccess: true, state });
    } catch (error) {
      handleRouteError(res, error, 'No se pudo guardar la configuración del Bot Automático.');
    }
  });

  app.post('/api/bot/toggle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const hasAccess = await checkHasBotAccess(req);
      if (!hasAccess) {
        res.status(402).json({
          code: 'BOT_PLAN_REQUIRED',
          error:
            'El Bot Automático requiere tener activo el Plan Bot Mensual o Trimestral.',
        });
        return;
      }
      const isActive = Boolean(req.body?.isActive);
      const state = await toggleUserBotActive(req.user!.uid, isActive);
      res.json({ hasAccess: true, state });
    } catch (error) {
      handleRouteError(res, error, 'No se pudo cambiar el estado del Bot Automático.');
    }
  });

  app.post('/api/bot/run-cycle', requireAuth, async (req: AuthRequest, res) => {
    try {
      const hasAccess = await checkHasBotAccess(req);
      if (!hasAccess) {
        res.status(402).json({
          code: 'BOT_PLAN_REQUIRED',
          error:
            'El Bot Automático requiere tener activo el Plan Bot Mensual o Trimestral.',
        });
        return;
      }
      const result = await runUserBotCycle(req.user!.uid);
      res.json({ hasAccess: true, ...result });
    } catch (error) {
      handleRouteError(res, error, 'No se pudo ejecutar el ciclo del Bot Automático.');
    }
  });

  // ==========================================================================
  // MÉTRICAS DE COBRO (NO ALTERA DEUDA)
  // ==========================================================================
  app.post('/api/rounds/complete', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { routeSummary, capitalArs, netProfitArs, elapsedSec } = req.body ?? {};
      const result = await recordCompletedRound({
        uid: req.user!.uid,
        routeSummary: String(routeSummary ?? 'Ruta USDT/ARS'),
        capitalArs: Number(capitalArs) || DEFAULT_CAPITAL_ARS,
        netProfitArs: Number(netProfitArs) || 0,
        elapsedSec: Number(elapsedSec) || 120,
      });

      if (!result) {
        res.status(404).json({ error: 'Operador no registrado.' });
        return;
      }
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'Error al registrar vuelta completada.');
    }
  });

  // ==========================================================================
  // LIQUIDACIÓN MANUAL (OCR/COMPROBANTE) Y CHECKOUT MERCADO PAGO / PASE PRO
  // ==========================================================================
  app.post('/api/payments/receipt', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { amountArs, paymentType, receiptFileName, ocrExtractedText } = req.body ?? {};
      const matchedPlan = findPaidPlan(paymentType);
      const safeType: 'DEBT' | PaidPlanId = matchedPlan ? matchedPlan.id : 'DEBT';

      const result = await submitPaymentReceipt({
        uid: req.user!.uid,
        amountArs: Number(amountArs) || 0,
        paymentType: safeType,
        receiptFileName: String(receiptFileName ?? 'comprobante'),
        ocrExtractedText: String(ocrExtractedText ?? ''),
      });
      res.json(result);
    } catch (error) {
      handleRouteError(res, error, 'No se pudo enviar el comprobante.');
    }
  });

  app.get('/api/payments/destination', async (_req, res) => {
    try {
      const dest = await getActivePaymentDestination();
      res.json({
        activeChannel: dest.activeChannel,
        alias: dest.alias,
        platformName: dest.platformName,
        transferUrl: dest.transferUrl,
        switchedToLemon: dest.switchedToLemon,
        switchNotice: dest.switchedToLemon
          ? `Por límite de Mercado Pago, ahora recibimos transferencias en ${dest.platformName} al alias ${dest.alias}.`
          : null,
      });
    } catch (error) {
      handleRouteError(res, error, 'No se pudo consultar el destino de pago.');
    }
  });

  app.post(
    '/api/payments/mercadopago-preference',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const operator = await getOperatorByUid(req.user!.uid);
        if (!operator) {
          res.status(404).json({ error: 'Operador no registrado.' });
          return;
        }
        const selectedPlan = findPaidPlan(req.body?.paymentType);
        const amountToCharge = selectedPlan ? selectedPlan.priceArs : operator.unpaidFeeDue;
        const itemTitle = selectedPlan
          ? `${selectedPlan.name} VueltaAR (${operator.paymentRefCode})`
          : `Liquidación VueltaAR (${operator.paymentRefCode})`;

        if (amountToCharge <= 0) {
          res.status(400).json({ error: 'No tenés saldo pendiente para liquidar.' });
          return;
        }

        // Auto-failover: if Mercado Pago hit its monthly limit (or Admin switched), route to Lemon Cash (Sebas.digital)
        const destination = await getActivePaymentDestination();
        if (destination.switchedToLemon) {
          res.json({
            mode: 'lemon_alias_transfer',
            initPoint: destination.transferUrl,
            alias: destination.alias,
            platformName: destination.platformName,
            switchedToLemon: true,
            paymentRefCode: operator.paymentRefCode,
            amountArs: amountToCharge,
          });
          return;
        }

        const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN?.trim();
        const staticLink = (
          process.env.MERCADOPAGO_PAYMENT_LINK ||
          PAYMENT_CONFIG.staticPaymentLink ||
          ''
        ).trim();

        if (!mpToken) {
          if (staticLink) {
            res.json({
              mode: 'payment_link',
              initPoint: staticLink,
              alias: destination.alias,
              platformName: destination.platformName,
              switchedToLemon: false,
              paymentRefCode: operator.paymentRefCode,
              amountArs: amountToCharge,
            });
            return;
          }

          res.json({
            mode: 'alias_transfer',
            initPoint: destination.transferUrl,
            alias: destination.alias,
            platformName: destination.platformName,
            switchedToLemon: false,
            paymentRefCode: operator.paymentRefCode,
            amountArs: amountToCharge,
          });
          return;
        }

        const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
          .split(',')[0]
          .trim();
        const proto = forwardedProto || req.protocol || 'https';
        const host = req.get('host') || 'localhost:3000';
        const baseUrl = (process.env.APP_URL || `${proto}://${host}`).replace(/\/+$/, '');
        const isHttps = baseUrl.startsWith('https://');

        const preferenceBody: Record<string, unknown> = {
          items: [
            {
              title: itemTitle,
              quantity: 1,
              currency_id: 'ARS',
              unit_price: Math.max(1, Math.round(amountToCharge)),
            },
          ],
          payer: operator.email ? { email: operator.email } : undefined,
          external_reference: operator.paymentRefCode,
          statement_descriptor: 'VUELTAAR',
          back_urls: {
            success: `${baseUrl}/?mp_status=approved`,
            pending: `${baseUrl}/?mp_status=pending`,
            failure: `${baseUrl}/?mp_status=failure`,
          },
          ...(isHttps
            ? {
                notification_url: `${baseUrl}/api/webhooks/mercadopago`,
                auto_return: 'approved',
              }
            : {}),
        };

        const mpRes = await fetch('https://api.mercadopago.com/checkout/preferences', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${mpToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(preferenceBody),
          signal: AbortSignal.timeout(10000),
        });

        const mpPayload = (await mpRes.json()) as {
          init_point?: string;
          sandbox_init_point?: string;
          id?: string;
          message?: string;
        };

        const resolvedUrl = mpPayload.init_point || mpPayload.sandbox_init_point;
        if (!mpRes.ok || !resolvedUrl) {
          res.status(502).json({
            error: mpPayload.message || 'No se pudo generar el link de Mercado Pago.',
          });
          return;
        }

        res.json({
          mode: 'checkout_pro',
          preferenceId: mpPayload.id,
          initPoint: resolvedUrl,
          alias: PAYMENT_CONFIG.alias,
          paymentRefCode: operator.paymentRefCode,
          amountArs: operator.unpaidFeeDue,
        });
      } catch (error) {
        handleRouteError(res, error, 'Error generando preferencia de Mercado Pago.');
      }
    }
  );

  // ==========================================================================
  // WEBHOOK MERCADO PAGO (VALIDACIÓN REAL + LIQUIDACIÓN ATÓMICA)
  // ==========================================================================
  app.post('/api/webhooks/mercadopago', async (req, res) => {
    try {
      const topic = String(req.query.topic || req.body?.type || req.body?.action || '');
      const paymentIdRaw = req.query['data.id'] || req.body?.data?.id || req.body?.id;

      if (!paymentIdRaw || (topic && !topic.includes('payment'))) {
        res.status(200).json({ received: true, ignored: true });
        return;
      }

      const paymentId = String(paymentIdRaw);
      if (!verifyMercadoPagoSignature(req, paymentId)) {
        res.status(401).json({ error: 'Firma de webhook inválida.' });
        return;
      }

      const mpToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
      if (!mpToken) {
        res.status(503).json({ error: 'MERCADOPAGO_ACCESS_TOKEN no configurado.' });
        return;
      }

      const paymentRes = await fetch(
        `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
        {
          headers: { Authorization: `Bearer ${mpToken}` },
          signal: AbortSignal.timeout(10000),
        }
      );

      if (!paymentRes.ok) {
        res.status(502).json({ error: 'No se pudo consultar el pago en Mercado Pago.' });
        return;
      }

      const paymentData = (await paymentRes.json()) as {
        status?: string;
        external_reference?: string;
        transaction_amount?: number;
      };

      if (paymentData.status !== 'approved') {
        res.status(200).json({ received: true, status: paymentData.status ?? 'pending' });
        return;
      }

      const refCode = paymentData.external_reference?.trim();
      if (!refCode) {
        res.status(200).json({ received: true, missingReference: true });
        return;
      }

      const settled = await settleOperatorDebtAtomic({
        paymentRefCode: refCode,
        provider: 'MERCADOPAGO',
        mpPaymentId: paymentId,
        paidAmountArs: Number(paymentData.transaction_amount) || 0,
        reviewedByUid: 'MERCADOPAGO_WEBHOOK',
      });

      res.status(200).json({
        received: true,
        settled: true,
        alreadyProcessed: settled.alreadyProcessed,
        paymentRefCode: refCode,
      });
    } catch (error) {
      handleRouteError(res, error, 'Error procesando webhook de Mercado Pago.');
    }
  });

  // ==========================================================================
  // PANEL ADMIN PROTEGIDO
  // ==========================================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const overview = await getAdminOverview();
      res.json(overview);
    } catch (error) {
      handleRouteError(res, error, 'Error al cargar datos de administración.');
    }
  });

  app.post('/api/admin/settle', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const { operatorId, receiptId } = req.body ?? {};
      const parsedId = Number(operatorId);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        res.status(400).json({ error: 'ID de operador inválido.' });
        return;
      }

      const settled = await settleOperatorDebtAtomic({
        targetOperatorId: parsedId,
        receiptId: receiptId ? Number(receiptId) : undefined,
        provider: 'MANUAL_TRANSFER',
        reviewedByUid: req.user!.uid,
      });

      res.json(settled);
    } catch (error) {
      handleRouteError(res, error, 'No se pudo aprobar la liquidación.');
    }
  });

  app.post('/api/admin/grant-pro', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const { operatorId, planId, paidAmountArs } = req.body ?? {};
      const parsedId = Number(operatorId);
      const validPlan = findPaidPlan(planId);
      if (!Number.isInteger(parsedId) || parsedId <= 0 || !validPlan) {
        res.status(400).json({ error: 'Operador o plan seleccionado inválido.' });
        return;
      }

      const granted = await grantProPassAtomic({
        targetOperatorId: parsedId,
        planId: validPlan.id,
        paidAmountArs: typeof paidAmountArs === 'number' ? paidAmountArs : undefined,
        reviewedByUid: req.user!.uid,
      });

      res.json(granted);
    } catch (error) {
      handleRouteError(res, error, 'No se pudo activar el plan seleccionado.');
    }
  });

  app.post(
    '/api/admin/payment-routing',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const { mpMonthlyLimitArs, forceLemon } = req.body ?? {};
        const updated = await updatePaymentRoutingConfig({
          adminUid: req.user!.uid,
          mpMonthlyLimitArs:
            typeof mpMonthlyLimitArs === 'number' ? mpMonthlyLimitArs : undefined,
          forceLemon: typeof forceLemon === 'boolean' ? forceLemon : undefined,
        });
        res.json({ paymentRouting: updated });
      } catch (error) {
        handleRouteError(res, error, 'No se pudo actualizar el enrutamiento de cobros.');
      }
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VueltaAR servidor activo en http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
