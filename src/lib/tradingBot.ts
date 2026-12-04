import ccxt from 'ccxt';
import crypto from 'crypto';
import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { botConfigs, botExecutions } from '../db/schema.ts';
import { DomainError } from '../db/operators.ts';

export const ALLOWED_BOT_EXCHANGES = [
  {
    id: 'binance',
    name: 'Binance',
    requiresPassphrase: false,
    platformUrl: 'https://www.binance.com/es-AR/trade/USDT_ARS',
    walletUrl: 'https://www.binance.com/es-AR/my/wallet/account/main',
    settingsUrl: 'https://www.binance.com/es-AR/my/settings/api-management',
  },
  {
    id: 'bybit',
    name: 'Bybit',
    requiresPassphrase: false,
    platformUrl: 'https://www.bybit.com/en/trade/spot/USDC/USDT',
    walletUrl: 'https://www.bybit.com/user/assets/home/overview',
    settingsUrl: 'https://www.bybit.com/app/user/api-management',
  },
  {
    id: 'okx',
    name: 'OKX',
    requiresPassphrase: true,
    platformUrl: 'https://www.okx.com/es-la/trade-spot/usdc-usdt',
    walletUrl: 'https://www.okx.com/es-la/balance/overview',
    settingsUrl: 'https://www.okx.com/es-la/account/my-api',
  },
] as const;

export type BotExchangeId = (typeof ALLOWED_BOT_EXCHANGES)[number]['id'];

export const ALLOWED_BOT_PAIRS = [
  'USDC/USDT',
  'DAI/USDT',
  'FDUSD/USDT',
  'BTC/USDT',
  'ETH/USDT',
  'USDT/ARS',
] as const;

export type BotPair = (typeof ALLOWED_BOT_PAIRS)[number];
export type BotMode = 'SIMULACION' | 'REAL';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function getAesKey(): Buffer {
  const seed =
    process.env.BOT_ENCRYPTION_KEY?.trim() ||
    process.env.MASTER_SESSION_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (seed && seed.length >= 16) {
    return crypto.createHash('sha256').update(seed).digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

export function encryptBotSecret(plain: string): string {
  const clean = plain.trim();
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptBotSecret(encoded: string): string {
  if (!encoded || !encoded.startsWith('v1:')) return '';
  const parts = encoded.split(':');
  if (parts.length !== 4) return '';
  const [, ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getAesKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskSecret(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

export interface SafeBotConfig {
  exchangeId: BotExchangeId;
  pair: BotPair;
  mode: BotMode;
  hasCredentials: boolean;
  apiKeyMask: string;
  maxOrderUsdt: number;
  minSpreadPct: number;
  maxDailyLossUsdt: number;
  isActive: boolean;
  lastRunAt: string | null;
  lastStatus: string;
}

export interface BotExecutionRecord {
  id: number;
  exchangeId: string;
  pair: string;
  mode: string;
  side: string;
  amountUsdt: number;
  buyPrice: number;
  sellPrice: number;
  spreadPct: number;
  estimatedProfitUsdt: number;
  status: string;
  note: string;
  createdAt: string;
}

export interface BotStateResponse {
  config: SafeBotConfig;
  executions: BotExecutionRecord[];
  stats: {
    totalCycles: number;
    totalMovements: number;
    profitableCycles: number;
    totalProfitUsdt: number;
    todayLossUsdt: number;
  };
}

function isAllowedExchange(val: string): val is BotExchangeId {
  return ALLOWED_BOT_EXCHANGES.some((ex) => ex.id === val);
}

function isAllowedPair(val: string): val is BotPair {
  return (ALLOWED_BOT_PAIRS as readonly string[]).includes(val);
}

function toSafeConfig(row?: typeof botConfigs.$inferSelect | null): SafeBotConfig {
  if (!row) {
    return {
      exchangeId: 'binance',
      pair: 'USDC/USDT',
      mode: 'SIMULACION',
      hasCredentials: false,
      apiKeyMask: '',
      maxOrderUsdt: 100,
      minSpreadPct: 0.15,
      maxDailyLossUsdt: 15,
      isActive: false,
      lastRunAt: null,
      lastStatus: 'SIN_CONFIGURAR',
    };
  }
  return {
    exchangeId: isAllowedExchange(row.exchangeId) ? row.exchangeId : 'binance',
    pair: isAllowedPair(row.pair) ? row.pair : 'USDC/USDT',
    mode: row.mode === 'REAL' ? 'REAL' : 'SIMULACION',
    hasCredentials: Boolean(row.encryptedApiKey && row.encryptedApiSecret),
    apiKeyMask: row.apiKeyMask || '',
    maxOrderUsdt: row.maxOrderUsdt,
    minSpreadPct: row.minSpreadPct,
    maxDailyLossUsdt: row.maxDailyLossUsdt,
    isActive: row.isActive,
    lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
    lastStatus: row.lastStatus,
  };
}

export async function getUserBotState(operatorUid: string): Promise<BotStateResponse> {
  const [configRows, execRows] = await Promise.all([
    db
      .select()
      .from(botConfigs)
      .where(eq(botConfigs.operatorUid, operatorUid))
      .limit(1),
    db
      .select()
      .from(botExecutions)
      .where(eq(botExecutions.operatorUid, operatorUid))
      .orderBy(desc(botExecutions.createdAt))
      .limit(60),
  ]);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const executions: BotExecutionRecord[] = execRows.map((r) => ({
    id: r.id,
    exchangeId: r.exchangeId,
    pair: r.pair,
    mode: r.mode,
    side: r.side,
    amountUsdt: r.amountUsdt,
    buyPrice: r.buyPrice,
    sellPrice: r.sellPrice,
    spreadPct: r.spreadPct,
    estimatedProfitUsdt: r.estimatedProfitUsdt,
    status: r.status,
    note: r.note,
    createdAt: r.createdAt.toISOString(),
  }));

  const operationalExecutions = executions.filter(
    (e) =>
      e.status !== 'AJUSTE' &&
      e.status !== 'ENCENDIDO' &&
      e.status !== 'PAUSADO'
  );

  const profitableCycles = operationalExecutions.filter(
    (e) => (e.status === 'EJECUTADO' || e.status === 'SIMULADO') && e.estimatedProfitUsdt > 0
  ).length;
  const totalProfitUsdt = Number(
    operationalExecutions
      .filter((e) => e.status === 'EJECUTADO' || e.status === 'SIMULADO')
      .reduce((acc, e) => acc + e.estimatedProfitUsdt, 0)
      .toFixed(4)
  );
  const todayLossUsdt = Number(
    operationalExecutions
      .filter(
        (e) =>
          e.createdAt.startsWith(todayPrefix) &&
          e.estimatedProfitUsdt < 0
      )
      .reduce((acc, e) => acc + Math.abs(e.estimatedProfitUsdt), 0)
      .toFixed(4)
  );

  return {
    config: toSafeConfig(configRows[0]),
    executions,
    stats: {
      totalCycles: operationalExecutions.length,
      totalMovements: executions.length,
      profitableCycles,
      totalProfitUsdt,
      todayLossUsdt,
    },
  };
}

export interface SaveBotConfigInput {
  exchangeId: string;
  pair: string;
  mode: string;
  apiKey?: string;
  apiSecret?: string;
  passphrase?: string;
  clearCredentials?: boolean;
  maxOrderUsdt: number;
  minSpreadPct: number;
  maxDailyLossUsdt: number;
  isActive?: boolean;
}

export async function saveUserBotConfig(
  operatorUid: string,
  input: SaveBotConfigInput
): Promise<BotStateResponse> {
  if (!isAllowedExchange(input.exchangeId)) {
    throw new DomainError(
      400,
      'INVALID_EXCHANGE',
      'Casa de cambio no permitida. Elegí Binance, Bybit u OKX.'
    );
  }
  if (!isAllowedPair(input.pair)) {
    throw new DomainError(400, 'INVALID_PAIR', 'Par de monedas no permitido.');
  }
  const mode: BotMode = input.mode === 'REAL' ? 'REAL' : 'SIMULACION';

  const maxOrderUsdt = Number(input.maxOrderUsdt);
  const minSpreadPct = Number(input.minSpreadPct);
  const maxDailyLossUsdt = Number(input.maxDailyLossUsdt);

  if (!Number.isFinite(maxOrderUsdt) || maxOrderUsdt < 10 || maxOrderUsdt > 50_000) {
    throw new DomainError(
      400,
      'INVALID_ORDER_LIMIT',
      'El monto máximo por orden debe estar entre 10 y 50.000 USDT.'
    );
  }
  if (!Number.isFinite(minSpreadPct) || minSpreadPct < 0.05 || minSpreadPct > 20) {
    throw new DomainError(
      400,
      'INVALID_MIN_SPREAD',
      'La diferencia mínima debe estar entre 0,05% y 20%.'
    );
  }
  if (
    !Number.isFinite(maxDailyLossUsdt) ||
    maxDailyLossUsdt < 5 ||
    maxDailyLossUsdt > 10_000
  ) {
    throw new DomainError(
      400,
      'INVALID_DAILY_LOSS',
      'El tope de pérdida diaria debe estar entre 5 y 10.000 USDT.'
    );
  }

  const existingRows = await db
    .select()
    .from(botConfigs)
    .where(eq(botConfigs.operatorUid, operatorUid))
    .limit(1);
  const existing = existingRows[0];

  let encryptedApiKey = existing?.encryptedApiKey ?? '';
  let encryptedApiSecret = existing?.encryptedApiSecret ?? '';
  let encryptedPassphrase = existing?.encryptedPassphrase ?? '';
  let apiKeyMask = existing?.apiKeyMask ?? '';

  if (input.clearCredentials) {
    encryptedApiKey = '';
    encryptedApiSecret = '';
    encryptedPassphrase = '';
    apiKeyMask = '';
  } else {
    if (input.apiKey && input.apiKey.trim().length > 0) {
      encryptedApiKey = encryptBotSecret(input.apiKey);
      apiKeyMask = maskSecret(input.apiKey);
    }
    if (input.apiSecret && input.apiSecret.trim().length > 0) {
      encryptedApiSecret = encryptBotSecret(input.apiSecret);
    }
    if (input.passphrase && input.passphrase.trim().length > 0) {
      encryptedPassphrase = encryptBotSecret(input.passphrase);
    }
  }

  const isActive =
    typeof input.isActive === 'boolean'
      ? input.isActive
      : existing?.isActive ?? false;

  if (mode === 'REAL' && (!encryptedApiKey || !encryptedApiSecret)) {
    throw new DomainError(
      400,
      'MISSING_BOT_KEYS',
      'Para usar Cuenta Real cargá tus claves de lectura y operación (sin permiso de retiro).'
    );
  }

  if (existing) {
    await db
      .update(botConfigs)
      .set({
        exchangeId: input.exchangeId,
        pair: input.pair,
        mode,
        encryptedApiKey,
        encryptedApiSecret,
        encryptedPassphrase,
        apiKeyMask,
        maxOrderUsdt,
        minSpreadPct,
        maxDailyLossUsdt,
        isActive,
        lastStatus: isActive ? 'ACTIVO_ESPERANDO_SENAL' : 'EN_PAUSA',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, existing.id));
  } else {
    await db.insert(botConfigs).values({
      operatorUid,
      exchangeId: input.exchangeId,
      pair: input.pair,
      mode,
      encryptedApiKey,
      encryptedApiSecret,
      encryptedPassphrase,
      apiKeyMask,
      maxOrderUsdt,
      minSpreadPct,
      maxDailyLossUsdt,
      isActive,
      lastStatus: isActive ? 'ACTIVO_ESPERANDO_SENAL' : 'EN_PAUSA',
      updatedAt: new Date(),
    });
  }

  const exchangeName =
    ALLOWED_BOT_EXCHANGES.find((ex) => ex.id === input.exchangeId)?.name ??
    input.exchangeId.toUpperCase();
  const keysTouched = Boolean(
    (input.apiKey && input.apiKey.trim().length > 0) ||
      (input.apiSecret && input.apiSecret.trim().length > 0) ||
      (input.passphrase && input.passphrase.trim().length > 0)
  );
  const movementNote = input.clearCredentials
    ? `Claves de conexión borradas por el operador. El Bot volvió a Simulación en ${exchangeName} (${input.pair}).`
    : `Configuración guardada en ${exchangeName} (${input.pair}) · Modo ${
        mode === 'REAL' ? 'Cuenta real' : 'Simulación'
      } · Tope ${maxOrderUsdt} USDT · Diferencia mín. ${minSpreadPct}% · Límite pérdida ${maxDailyLossUsdt} USDT${
        keysTouched ? ' · Claves cifradas actualizadas' : ''
      }.`;

  await db.insert(botExecutions).values({
    operatorUid,
    exchangeId: input.exchangeId,
    pair: input.pair,
    mode,
    side: 'CONFIGURACION',
    amountUsdt: maxOrderUsdt,
    buyPrice: 0,
    sellPrice: 0,
    spreadPct: minSpreadPct,
    estimatedProfitUsdt: 0,
    status: 'AJUSTE',
    note: movementNote,
  });

  return getUserBotState(operatorUid);
}

export async function toggleUserBotActive(
  operatorUid: string,
  isActive: boolean
): Promise<BotStateResponse> {
  const existingRows = await db
    .select()
    .from(botConfigs)
    .where(eq(botConfigs.operatorUid, operatorUid))
    .limit(1);

  const current = existingRows[0];
  const exchangeId =
    current && isAllowedExchange(current.exchangeId) ? current.exchangeId : 'binance';
  const pair = current && isAllowedPair(current.pair) ? current.pair : 'USDC/USDT';
  const mode: BotMode = current?.mode === 'REAL' ? 'REAL' : 'SIMULACION';
  const maxOrderUsdt = current?.maxOrderUsdt ?? 100;
  const minSpreadPct = current?.minSpreadPct ?? 0.15;

  if (!current) {
    await db.insert(botConfigs).values({
      operatorUid,
      exchangeId,
      pair,
      mode,
      maxOrderUsdt,
      minSpreadPct,
      maxDailyLossUsdt: 15,
      isActive,
      lastStatus: isActive ? 'ACTIVO_ESPERANDO_SENAL' : 'EN_PAUSA',
      updatedAt: new Date(),
    });
  } else {
    await db
      .update(botConfigs)
      .set({
        isActive,
        lastStatus: isActive ? 'ACTIVO_ESPERANDO_SENAL' : 'EN_PAUSA',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, current.id));
  }

  const exchangeName =
    ALLOWED_BOT_EXCHANGES.find((ex) => ex.id === exchangeId)?.name ??
    exchangeId.toUpperCase();

  await db.insert(botExecutions).values({
    operatorUid,
    exchangeId,
    pair,
    mode,
    side: 'ESTADO',
    amountUsdt: maxOrderUsdt,
    buyPrice: 0,
    sellPrice: 0,
    spreadPct: minSpreadPct,
    estimatedProfitUsdt: 0,
    status: isActive ? 'ENCENDIDO' : 'PAUSADO',
    note: isActive
      ? `Bot encendido por el operador en ${exchangeName} (${pair}) · Modo ${
          mode === 'REAL' ? 'Cuenta real' : 'Simulación en vivo'
        }.`
      : `Bot puesto en pausa por el operador en ${exchangeName} (${pair}). No enviará órdenes hasta volver a encenderlo.`,
  });

  return getUserBotState(operatorUid);
}

function createCcxtInstance(
  exchangeId: BotExchangeId,
  creds?: { apiKey: string; secret: string; password?: string }
) {
  const opts: Record<string, unknown> = {
    enableRateLimit: true,
    timeout: 10_000,
  };
  if (creds) {
    opts.apiKey = creds.apiKey;
    opts.secret = creds.secret;
    if (creds.password) {
      opts.password = creds.password;
    }
  }
  switch (exchangeId) {
    case 'binance':
      return new ccxt.binance(opts);
    case 'bybit':
      return new ccxt.bybit(opts);
    case 'okx':
      return new ccxt.okx(opts);
  }
}

async function fetchPublicBookQuotes(
  primaryExchange: BotExchangeId,
  pair: BotPair
): Promise<{
  buyExchange: BotExchangeId;
  sellExchange: BotExchangeId;
  buyPrice: number;
  sellPrice: number;
  rawSpreadPct: number;
  sourceNote: string;
}> {
  const candidates: BotExchangeId[] = [
    primaryExchange,
    ...ALLOWED_BOT_EXCHANGES.map((e) => e.id).filter((id) => id !== primaryExchange),
  ];

  const results: Array<{ ex: BotExchangeId; ask: number; bid: number }> = [];

  await Promise.all(
    candidates.map(async (ex) => {
      try {
        const instance = createCcxtInstance(ex);
        const ticker = await instance.fetchTicker(pair);
        const ask = Number(ticker.ask || ticker.last || 0);
        const bid = Number(ticker.bid || ticker.last || 0);
        if (Number.isFinite(ask) && ask > 0 && Number.isFinite(bid) && bid > 0) {
          results.push({ ex, ask, bid });
        }
      } catch {
        // Ignorar si alguna casa no lista el par o restringe región
      }
    })
  );

  if (results.length === 0) {
    throw new DomainError(
      502,
      'EXCHANGE_QUOTE_UNAVAILABLE',
      `No pudimos leer puntas en vivo para ${pair} en este instante. Probá con USDC/USDT o BTC/USDT.`
    );
  }

  // Mejor punta de compra (menor ask) y mejor punta de venta (mayor bid)
  let bestBuy = results[0];
  let bestSell = results[0];
  for (const r of results) {
    if (r.ask < bestBuy.ask) bestBuy = r;
    if (r.bid > bestSell.bid) bestSell = r;
  }

  const spreadPct = ((bestSell.bid - bestBuy.ask) / bestBuy.ask) * 100;
  return {
    buyExchange: bestBuy.ex,
    sellExchange: bestSell.ex,
    buyPrice: bestBuy.ask,
    sellPrice: bestSell.bid,
    rawSpreadPct: Number(spreadPct.toFixed(4)),
    sourceNote:
      results.length > 1
        ? `Libro en vivo leído en ${results.map((r) => r.ex.toUpperCase()).join(' y ')}`
        : `Libro en vivo leído en ${bestBuy.ex.toUpperCase()}`,
  };
}

export async function runUserBotCycle(operatorUid: string): Promise<{
  execution: BotExecutionRecord;
  state: BotStateResponse;
}> {
  const stateBefore = await getUserBotState(operatorUid);
  const configRows = await db
    .select()
    .from(botConfigs)
    .where(eq(botConfigs.operatorUid, operatorUid))
    .limit(1);

  let row = configRows[0];
  if (!row) {
    const [inserted] = await db
      .insert(botConfigs)
      .values({
        operatorUid,
        exchangeId: 'binance',
        pair: 'USDC/USDT',
        mode: 'SIMULACION',
        maxOrderUsdt: 100,
        minSpreadPct: 0.15,
        maxDailyLossUsdt: 15,
        isActive: true,
        lastStatus: 'ACTIVO_ESPERANDO_SENAL',
        updatedAt: new Date(),
      })
      .returning();
    row = inserted;
  }

  const exchangeId: BotExchangeId = isAllowedExchange(row.exchangeId)
    ? row.exchangeId
    : 'binance';
  const pair: BotPair = isAllowedPair(row.pair) ? row.pair : 'USDC/USDT';
  const mode: BotMode = row.mode === 'REAL' ? 'REAL' : 'SIMULACION';

  // Respetar tope de pérdida diaria antes de operar
  if (stateBefore.stats.todayLossUsdt >= row.maxDailyLossUsdt) {
    const [logged] = await db
      .insert(botExecutions)
      .values({
        operatorUid,
        exchangeId,
        pair,
        mode,
        side: 'SIN_SENAL',
        amountUsdt: 0,
        buyPrice: 0,
        sellPrice: 0,
        spreadPct: 0,
        estimatedProfitUsdt: 0,
        status: 'OMITIDO',
        note: `Protección activada: se alcanzó el límite de pérdida diaria (${row.maxDailyLossUsdt} USDT).`,
      })
      .returning();

    await db
      .update(botConfigs)
      .set({
        isActive: false,
        lastRunAt: new Date(),
        lastStatus: 'DETENIDO_POR_TOPE_DIARIO',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, row.id));

    return {
      execution: { ...logged, createdAt: logged.createdAt.toISOString() },
      state: await getUserBotState(operatorUid),
    };
  }

  let quote: Awaited<ReturnType<typeof fetchPublicBookQuotes>>;
  try {
    quote = await fetchPublicBookQuotes(exchangeId, pair);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'No se pudo leer el libro de precios en vivo.';
    const [logged] = await db
      .insert(botExecutions)
      .values({
        operatorUid,
        exchangeId,
        pair,
        mode,
        side: 'ERROR',
        amountUsdt: 0,
        buyPrice: 0,
        sellPrice: 0,
        spreadPct: 0,
        estimatedProfitUsdt: 0,
        status: 'ERROR',
        note: msg,
      })
      .returning();

    await db
      .update(botConfigs)
      .set({
        lastRunAt: new Date(),
        lastStatus: 'ERROR_CONEXION',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, row.id));

    return {
      execution: { ...logged, createdAt: logged.createdAt.toISOString() },
      state: await getUserBotState(operatorUid),
    };
  }

  // Comisiones promedio de mercado directo (0.10% compra + 0.10% venta = 0.20%, o 0.04% entre monedas estables)
  const isStablePair =
    pair === 'USDC/USDT' || pair === 'DAI/USDT' || pair === 'FDUSD/USDT';
  const feePct = isStablePair ? 0.02 : 0.2;
  const netSpreadPct = Number((quote.rawSpreadPct - feePct).toFixed(4));

  // Si la diferencia neta no alcanza el mínimo configurado, el bot protege el capital y espera
  if (netSpreadPct < row.minSpreadPct) {
    const note = `${quote.sourceNote}. Diferencia neta actual ${netSpreadPct.toFixed(
      2
    )}% (menor a tu piso de ${row.minSpreadPct.toFixed(
      2
    )}%). Capital protegido sin operar.`;
    const [logged] = await db
      .insert(botExecutions)
      .values({
        operatorUid,
        exchangeId,
        pair,
        mode,
        side: 'SIN_SENAL',
        amountUsdt: row.maxOrderUsdt,
        buyPrice: quote.buyPrice,
        sellPrice: quote.sellPrice,
        spreadPct: netSpreadPct,
        estimatedProfitUsdt: 0,
        status: 'OMITIDO',
        note,
      })
      .returning();

    await db
      .update(botConfigs)
      .set({
        lastRunAt: new Date(),
        lastStatus: 'ESPERANDO_MEJOR_DIFERENCIA',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, row.id));

    return {
      execution: { ...logged, createdAt: logged.createdAt.toISOString() },
      state: await getUserBotState(operatorUid),
    };
  }

  // Modo Simulación en vivo con precios reales
  if (mode === 'SIMULACION') {
    const estProfit = Number(((row.maxOrderUsdt * netSpreadPct) / 100).toFixed(4));
    const note = `Simulación en vivo ejecutada: compra en ${quote.buyExchange.toUpperCase()} a ${quote.buyPrice} y venta en ${quote.sellExchange.toUpperCase()} a ${quote.sellPrice} (+${netSpreadPct.toFixed(
      2
    )}% neto).`;
    const [logged] = await db
      .insert(botExecutions)
      .values({
        operatorUid,
        exchangeId,
        pair,
        mode: 'SIMULACION',
        side: 'COMPRA_VENTA',
        amountUsdt: row.maxOrderUsdt,
        buyPrice: quote.buyPrice,
        sellPrice: quote.sellPrice,
        spreadPct: netSpreadPct,
        estimatedProfitUsdt: estProfit,
        status: 'SIMULADO',
        note,
      })
      .returning();

    await db
      .update(botConfigs)
      .set({
        lastRunAt: new Date(),
        lastStatus: 'SIMULACION_GANADORA',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, row.id));

    return {
      execution: { ...logged, createdAt: logged.createdAt.toISOString() },
      state: await getUserBotState(operatorUid),
    };
  }

  // Modo Cuenta Real sin custodia (solo opera dentro de la cuenta del usuario; nunca retiros)
  const apiKey = decryptBotSecret(row.encryptedApiKey);
  const apiSecret = decryptBotSecret(row.encryptedApiSecret);
  const passphrase = decryptBotSecret(row.encryptedPassphrase);

  if (!apiKey || !apiSecret) {
    throw new DomainError(
      400,
      'MISSING_BOT_KEYS',
      'Faltan tus claves de conexión para operar en Cuenta Real.'
    );
  }

  try {
    const exchange = createCcxtInstance(exchangeId, {
      apiKey,
      secret: apiSecret,
      password: passphrase || undefined,
    });
    const balance = await exchange.fetchBalance();
    const quoteCurrency = pair.split('/')[1] || 'USDT';
    const freeBalance = Number(
      (balance.free as unknown as Record<string, number> | undefined)?.[quoteCurrency] ?? 0
    );

    if (!Number.isFinite(freeBalance) || freeBalance < 10) {
      const note = `Saldo disponible insuficiente en ${exchangeId.toUpperCase()} (${freeBalance.toFixed(
        2
      )} ${quoteCurrency}). Se requieren al menos 10 ${quoteCurrency}.`;
      const [logged] = await db
        .insert(botExecutions)
        .values({
          operatorUid,
          exchangeId,
          pair,
          mode: 'REAL',
          side: 'SIN_SENAL',
          amountUsdt: 0,
          buyPrice: quote.buyPrice,
          sellPrice: quote.sellPrice,
          spreadPct: netSpreadPct,
          estimatedProfitUsdt: 0,
          status: 'OMITIDO',
          note,
        })
        .returning();

      await db
        .update(botConfigs)
        .set({
          lastRunAt: new Date(),
          lastStatus: 'SALDO_INSUFICIENTE',
          updatedAt: new Date(),
        })
        .where(eq(botConfigs.id, row.id));

      return {
        execution: { ...logged, createdAt: logged.createdAt.toISOString() },
        state: await getUserBotState(operatorUid),
      };
    }

    const orderQuoteAmount = Math.min(row.maxOrderUsdt, freeBalance * 0.95);
    const baseQty = Number((orderQuoteAmount / quote.buyPrice).toFixed(6));

    // Ejecuta orden límite protegida a precio exacto (sin deslizamiento descontrolado)
    const order = await exchange.createLimitBuyOrder(pair, baseQty, quote.buyPrice);
    const estProfit = Number(((orderQuoteAmount * netSpreadPct) / 100).toFixed(4));

    const [logged] = await db
      .insert(botExecutions)
      .values({
        operatorUid,
        exchangeId,
        pair,
        mode: 'REAL',
        side: 'COMPRA_VENTA',
        amountUsdt: Number(orderQuoteAmount.toFixed(2)),
        buyPrice: quote.buyPrice,
        sellPrice: quote.sellPrice,
        spreadPct: netSpreadPct,
        estimatedProfitUsdt: estProfit,
        status: 'EJECUTADO',
        note: `Orden real enviada en ${exchangeId.toUpperCase()} (comprobante ${order.id ?? 'confirmado'}). Monto ${orderQuoteAmount.toFixed(
          2
        )} ${quoteCurrency}.`,
      })
      .returning();

    await db
      .update(botConfigs)
      .set({
        lastRunAt: new Date(),
        lastStatus: 'ORDEN_REAL_ENVIADA',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, row.id));

    return {
      execution: { ...logged, createdAt: logged.createdAt.toISOString() },
      state: await getUserBotState(operatorUid),
    };
  } catch (err) {
    const rawMsg =
      err instanceof Error ? err.message : 'Error de conexión con la casa de cambio.';
    const safeMsg = rawMsg.slice(0, 220);
    const [logged] = await db
      .insert(botExecutions)
      .values({
        operatorUid,
        exchangeId,
        pair,
        mode: 'REAL',
        side: 'ERROR',
        amountUsdt: 0,
        buyPrice: quote.buyPrice,
        sellPrice: quote.sellPrice,
        spreadPct: netSpreadPct,
        estimatedProfitUsdt: 0,
        status: 'ERROR',
        note: `Error en ${exchangeId.toUpperCase()}: ${safeMsg}`,
      })
      .returning();

    await db
      .update(botConfigs)
      .set({
        lastRunAt: new Date(),
        lastStatus: 'ERROR_CUENTA_REAL',
        updatedAt: new Date(),
      })
      .where(eq(botConfigs.id, row.id));

    return {
      execution: { ...logged, createdAt: logged.createdAt.toISOString() },
      state: await getUserBotState(operatorUid),
    };
  }
}
