import { PAYMENT_CONFIG } from '../config/affiliates.ts';

export const DEFAULT_CAPITAL_ARS = 500_000;
export const ESTIMATED_FEE_RATE = 0.011; // 1.1% comisiones estimadas
export const CHAIN_ESTIMATED_FEE_RATE = 0.0135; // 1.35% (1.1% compra/venta + 0.25% swap/red puente)
export const DEFAULT_CUIL_MONTHLY_LIMIT = 2_500_000;

export type ExchangeCategory = 'exchange' | 'p2p' | 'billetera';
export type PriceMode = 'base' | 'total';

export interface CriptoYaRawQuote {
  ask?: number;
  totalAsk?: number;
  bid?: number;
  totalBid?: number;
  time?: number;
}

export type CriptoYaApiResponse = Record<string, CriptoYaRawQuote>;

export interface ExchangeMetadata {
  name: string;
  category: ExchangeCategory;
  categoryLabel: string;
}

export interface ExchangeQuote {
  id: string;
  name: string;
  category: ExchangeCategory;
  categoryLabel: string;
  ask: number;
  totalAsk: number;
  bid: number;
  totalBid: number;
  time: number;
  ageSeconds: number;
  hasBuyPrice: boolean;
  hasSellPrice: boolean;
  internalSpreadPct: number | null;
  hiddenBuyFeePct: number;
  hiddenSellFeePct: number;
}

export interface ArbitrageRoute {
  id: string;
  buyExchangeId: string;
  buyExchangeName: string;
  buyCategory: ExchangeCategory;
  buyCategoryLabel: string;
  sellExchangeId: string;
  sellExchangeName: string;
  sellCategory: ExchangeCategory;
  sellCategoryLabel: string;
  buyPrice: number;
  sellPrice: number;
  buyTotalAsk: number;
  sellTotalBid: number;
  grossSpreadArs: number;
  grossSpreadPct: number;
  feeRatePct: number;
  feeArsPerUsdt: number;
  netSpreadArs: number;
  netSpreadPct: number;
  usdtAmount: number;
  grossProceedsArs: number;
  estimatedFeesArs: number;
  netProceedsArs: number;
  netProfitArs: number;
  isProfitable: boolean;
  hasGatewayFeeWarning: boolean;
  buyHiddenFeePct: number;
  sellHiddenFeePct: number;
}

export type CuilTrackRole = 'dolar' | 'mep' | 'crypto';

export interface DollarRatesSnapshot {
  fetchedAt: string;
  source: string;
  oficialAsk: number | null;
  oficialBid: number | null;
  mepAl30Ci: number | null;
  mepAl3024hs: number | null;
  cclAl30Ci: number | null;
  blueAsk: number | null;
  blueBid: number | null;
  mayorista: number | null;
  tarjeta: number | null;
  criptoUsdtAsk: number | null;
  criptoUsdtBid: number | null;
}

export interface DolarApiEntry {
  moneda?: string;
  casa?: string;
  nombre?: string;
  compra?: number;
  venta?: number;
  fechaActualizacion?: string;
}

export interface GlobalSpotSnapshot {
  exchangeId: 'binance' | 'bybit' | 'okx';
  exchangeName: string;
  symbol: string;
  bid: number;
  ask: number;
  last: number;
  priceArs: number | null;
  priceUsd: number;
  isFallbackExchange: boolean;
  isImpliedArs: boolean;
  fetchedAt: string;
  source: string;
}

export type DynamicThemeKey = 'banking' | 'p2p_peak' | 'night' | 'transition' | 'surge';

export interface ArgentinaMarketStatus {
  timezone: 'America/Argentina/Buenos_Aires';
  localDateKey: string; // YYYY-MM-DD
  localHour: number;
  localMinute: number;
  isWeekend: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  isMepOpen: boolean;
  mepBlockedReason: string | null;
  cryptoAlwaysOpen: true;
  isSurgeOverride: boolean;
  topSpreadPct: number;
  themeKey: DynamicThemeKey;
  accentHex: string;
  pillLabel: string;
  pillVariant: 'open' | 'night' | 'surge';
  scheduleLabel: string;
}

export interface SpreadAlertPayload {
  id: string;
  spreadPct: number;
  profitArs: number;
  routeHint: string;
  marketType: 'crypto_24_7' | 'fiat_mep' | 'fiat_blue' | 'global_ccxt';
  detectedAt: string;
}

export interface DollarArbitrageOpportunity {
  id: string;
  title: string;
  sourceLabel: string;
  buyLabel: string;
  buyPrice: number;
  sellLabel: string;
  sellPrice: number;
  usdAmount: number;
  grossSpreadPct: number;
  feeRatePct: number;
  netSpreadPct: number;
  netProfitArs: number;
  netProceedsArs: number;
  isProfitable: boolean;
  requiredCuilRole: 'dolar' | 'mep' | 'split_dolar_mep';
  cuilStrategyLabel: string;
  warningNote: string;
  steps: string[];
  usesMep?: boolean;
  parkingBadge?: string;
  isDisabled?: boolean;
  disabledReason?: string | null;
  marketType?: 'crypto_24_7' | 'fiat_mep' | 'fiat_blue' | 'global_ccxt';
  blindCategoryLabel?: string;
}

export type StablecoinSymbol = 'USDT' | 'USDC' | 'DAI';

export interface ChainArbitrageOpportunity {
  id: string;
  buyCoin: StablecoinSymbol;
  sellCoin: StablecoinSymbol;
  buyExchangeId: string;
  buyExchangeName: string;
  buyCategory: ExchangeCategory;
  buyCategoryLabel: string;
  sellExchangeId: string;
  sellExchangeName: string;
  sellCategory: ExchangeCategory;
  sellCategoryLabel: string;
  buyPrice: number;
  sellPrice: number;
  coinAmount: number;
  grossSpreadPct: number;
  feeRatePct: number;
  netSpreadPct: number;
  netProfitArs: number;
  netProceedsArs: number;
  isProfitable: boolean;
  samePlatformSwap: boolean;
  bridgeLabel: string;
  blindCategoryLabel: string;
  steps: string[];
}

export interface ArbitrageScanResult {
  capitalArs: number;
  feeRatePct: number;
  priceMode: PriceMode;
  fetchedAt: string;
  source: string;
  activeExchangesCount: number;
  profitableRoutesCount: number;
  lowestBuyExchange: ExchangeQuote | null;
  highestSellExchange: ExchangeQuote | null;
  bestRoute: ArbitrageRoute | null;
  routes: ArbitrageRoute[];
  quotes: ExchangeQuote[];
  dollarRates?: DollarRatesSnapshot | null;
  dollarOpportunities?: DollarArbitrageOpportunity[];
  chainOpportunities?: ChainArbitrageOpportunity[];
  globalSpot?: GlobalSpotSnapshot | null;
  marketStatus?: ArgentinaMarketStatus;
  activeAlert?: SpreadAlertPayload | null;
}

export const MAX_CUIL_TITULARES = 3;

export type CuilColorId = 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';

export const CUIL_COLOR_OPTIONS: {
  id: CuilColorId;
  label: string;
  hex: string;
  dotClass: string;
  textClass: string;
}[] = [
  { id: 'emerald', label: 'Esmeralda', hex: '#34d399', dotClass: 'bg-emerald-400', textClass: 'text-emerald-300' },
  { id: 'sky', label: 'Azul Cielo', hex: '#38bdf8', dotClass: 'bg-sky-400', textClass: 'text-sky-300' },
  { id: 'amber', label: 'Ámbar', hex: '#fbbf24', dotClass: 'bg-amber-400', textClass: 'text-amber-300' },
  { id: 'rose', label: 'Rosa', hex: '#fb7185', dotClass: 'bg-rose-400', textClass: 'text-rose-300' },
  { id: 'violet', label: 'Violeta', hex: '#a78bfa', dotClass: 'bg-violet-400', textClass: 'text-violet-300' },
];

export function getCuilColorMeta(color?: CuilColorId) {
  return CUIL_COLOR_OPTIONS.find((c) => c.id === color) ?? CUIL_COLOR_OPTIONS[0];
}

export interface CuilProfile {
  id: string;
  name: string;
  used: number;
  limit: number;
  color?: CuilColorId;
  trackRole?: CuilTrackRole;
}

export interface OptimalWindow {
  id: string;
  label: string;
  startH: number;
  startM: number;
  endH: number;
  endM: number;
  desc: string;
}

export interface EvaluatedWindow extends OptimalWindow {
  isActive: boolean;
  timeRange: string;
}

export interface OptimalWindowStatus {
  activeWindow: EvaluatedWindow | null;
  nextWindow: (EvaluatedWindow & { diffMins: number }) | null;
  windows: EvaluatedWindow[];
}

export interface CompletedRoundLog {
  id: string;
  time: string;
  routeLabel: string;
  buyExchangeName: string;
  sellExchangeName: string;
  capitalArs: number;
  netProfitArs: number;
  netSpreadPct: number;
  elapsedSec: number;
  cuilName: string;
}

export const OPTIMAL_WINDOWS: OptimalWindow[] = [
  { id: 'w1', label: 'Apertura Bancaria / MEP', startH: 11, startM: 0, endH: 12, endM: 30, desc: 'Primeros cruces MEP vs USDT' },
  { id: 'w2', label: 'Cierre Cambiario', startH: 15, startM: 30, endH: 17, endM: 0, desc: 'Descalce de cierre bancario' },
  { id: 'w3', label: 'Picos Nocturnos P2P', startH: 20, startM: 30, endH: 23, endM: 30, desc: 'Alta demanda sin bancos' },
  { id: 'w4', label: 'Brecha Madrugada', startH: 1, startM: 0, endH: 4, endM: 30, desc: 'Liquidez baja y diferencias altas' },
];

const EXCHANGE_DIRECTORY: Record<string, ExchangeMetadata> = {
  binance: { name: 'Binance Directo', category: 'exchange', categoryLabel: 'Plataforma' },
  binancep2p: { name: 'Binance P2P', category: 'p2p', categoryLabel: 'P2P' },
  bybit: { name: 'Bybit Directo', category: 'exchange', categoryLabel: 'Plataforma' },
  bybitp2p: { name: 'Bybit P2P', category: 'p2p', categoryLabel: 'P2P' },
  okexp2p: { name: 'OKX P2P', category: 'p2p', categoryLabel: 'P2P' },
  bitgetp2p: { name: 'Bitget P2P', category: 'p2p', categoryLabel: 'P2P' },
  kucoinp2p: { name: 'KuCoin P2P', category: 'p2p', categoryLabel: 'P2P' },
  bingxp2p: { name: 'BingX P2P', category: 'p2p', categoryLabel: 'P2P' },
  mexcp2p: { name: 'MEXC P2P', category: 'p2p', categoryLabel: 'P2P' },
  mexc: { name: 'MEXC Directo', category: 'exchange', categoryLabel: 'Plataforma' },
  eldoradop2p: { name: 'El Dorado P2P', category: 'p2p', categoryLabel: 'P2P' },
  weexp2p: { name: 'Weex P2P', category: 'p2p', categoryLabel: 'P2P' },
  huobip2p: { name: 'HTX P2P', category: 'p2p', categoryLabel: 'P2P' },
  lemoncash: { name: 'Lemon Cash', category: 'billetera', categoryLabel: 'Billetera' },
  lemoncashp2p: { name: 'Lemon P2P', category: 'p2p', categoryLabel: 'P2P' },
  belo: { name: 'Belo', category: 'billetera', categoryLabel: 'Billetera' },
  fiwind: { name: 'Fiwind', category: 'billetera', categoryLabel: 'Billetera' },
  ripio: { name: 'Ripio', category: 'billetera', categoryLabel: 'Billetera' },
  ripioexchange: { name: 'Ripio Mercado', category: 'exchange', categoryLabel: 'Plataforma' },
  satoshitango: { name: 'SatoshiTango', category: 'exchange', categoryLabel: 'Plataforma' },
  tiendacrypto: { name: 'TiendaCrypto', category: 'exchange', categoryLabel: 'Plataforma' },
  letsbit: { name: "Let'sBit", category: 'billetera', categoryLabel: 'Billetera' },
  decrypto: { name: 'Decrypto', category: 'exchange', categoryLabel: 'Plataforma' },
  bitsoalpha: { name: 'Bitso Alpha', category: 'exchange', categoryLabel: 'Plataforma' },
  cryptomktpro: { name: 'CryptoMKT', category: 'exchange', categoryLabel: 'Plataforma' },
  cocoscrypto: { name: 'Cocos Cripto', category: 'billetera', categoryLabel: 'Billetera' },
  vitawallet: { name: 'Vita', category: 'billetera', categoryLabel: 'Billetera' },
  takenos: { name: 'Takenos', category: 'billetera', categoryLabel: 'Billetera' },
  wallbit: { name: 'Wallbit', category: 'billetera', categoryLabel: 'Billetera' },
  astropay: { name: 'AstroPay', category: 'billetera', categoryLabel: 'Billetera' },
  saldo: { name: 'Saldo.com.ar', category: 'p2p', categoryLabel: 'P2P' },
  universalcoins: { name: 'UniversalCoins', category: 'exchange', categoryLabel: 'Plataforma' },
  peanut: { name: 'Peanut', category: 'billetera', categoryLabel: 'Billetera' },
  nexo: { name: 'Nexo', category: 'exchange', categoryLabel: 'Plataforma' },
};

export function getExchangeMetadata(id: string): ExchangeMetadata {
  const normalized = id.toLowerCase();
  if (EXCHANGE_DIRECTORY[normalized]) {
    return EXCHANGE_DIRECTORY[normalized];
  }
  if (normalized.endsWith('p2p')) {
    const base = normalized.slice(0, -3);
    const label = base.charAt(0).toUpperCase() + base.slice(1) + ' P2P';
    return { name: label, category: 'p2p', categoryLabel: 'P2P' };
  }
  const formatted = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  return { name: formatted, category: 'exchange', categoryLabel: 'Plataforma' };
}

function isValidPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function parseCriptoYaQuotes(
  raw: CriptoYaApiResponse,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): ExchangeQuote[] {
  const quotes: ExchangeQuote[] = [];

  for (const [id, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object') continue;

    const ask = isValidPositiveNumber(entry.ask) ? entry.ask : 0;
    const totalAsk = isValidPositiveNumber(entry.totalAsk) ? entry.totalAsk : ask;
    const bid = isValidPositiveNumber(entry.bid) ? entry.bid : 0;
    const totalBid = isValidPositiveNumber(entry.totalBid) ? entry.totalBid : bid;

    const hasBuyPrice = ask > 0 && totalAsk > 0;
    const hasSellPrice = bid > 0 && totalBid > 0;

    if (!hasBuyPrice && !hasSellPrice) continue;

    const meta = getExchangeMetadata(id);
    const time = typeof entry.time === 'number' && Number.isFinite(entry.time) ? entry.time : nowSeconds;
    const ageSeconds = Math.max(0, nowSeconds - time);

    const internalSpreadPct =
      hasBuyPrice && hasSellPrice ? ((ask - bid) / bid) * 100 : null;

    const hiddenBuyFeePct =
      hasBuyPrice && ask > 0 ? Math.max(0, ((totalAsk - ask) / ask) * 100) : 0;
    const hiddenSellFeePct =
      hasSellPrice && bid > 0 ? Math.max(0, ((bid - totalBid) / bid) * 100) : 0;

    quotes.push({
      id,
      name: meta.name,
      category: meta.category,
      categoryLabel: meta.categoryLabel,
      ask,
      totalAsk,
      bid,
      totalBid,
      time,
      ageSeconds,
      hasBuyPrice,
      hasSellPrice,
      internalSpreadPct,
      hiddenBuyFeePct,
      hiddenSellFeePct,
    });
  }

  return quotes;
}

export function calculateRouteMetrics(
  buy: ExchangeQuote,
  sell: ExchangeQuote,
  capitalArs: number,
  feeRate: number = ESTIMATED_FEE_RATE,
  priceMode: PriceMode = 'base'
): ArbitrageRoute {
  const buyPrice = priceMode === 'total' ? buy.totalAsk : buy.ask;
  const sellPrice = priceMode === 'total' ? sell.totalBid : sell.bid;

  const grossSpreadArs = sellPrice - buyPrice;
  const grossSpreadPct = (grossSpreadArs / buyPrice) * 100;

  const usdtAmount = capitalArs / buyPrice;
  const grossProceedsArs = usdtAmount * sellPrice;
  const estimatedFeesArs = grossProceedsArs * feeRate;
  const netProceedsArs = grossProceedsArs - estimatedFeesArs;
  const netProfitArs = netProceedsArs - capitalArs;

  const feeArsPerUsdt = sellPrice * feeRate;
  const netSpreadArs = grossSpreadArs - feeArsPerUsdt;
  const netSpreadPct = (netProfitArs / capitalArs) * 100;

  const hasGatewayFeeWarning =
    priceMode === 'base' && (buy.hiddenBuyFeePct > 1.5 || sell.hiddenSellFeePct > 1.5);

  return {
    id: `${buy.id}__${sell.id}`,
    buyExchangeId: buy.id,
    buyExchangeName: buy.name,
    buyCategory: buy.category,
    buyCategoryLabel: buy.categoryLabel,
    sellExchangeId: sell.id,
    sellExchangeName: sell.name,
    sellCategory: sell.category,
    sellCategoryLabel: sell.categoryLabel,
    buyPrice,
    sellPrice,
    buyTotalAsk: buy.totalAsk,
    sellTotalBid: sell.totalBid,
    grossSpreadArs,
    grossSpreadPct,
    feeRatePct: feeRate * 100,
    feeArsPerUsdt,
    netSpreadArs,
    netSpreadPct,
    usdtAmount,
    grossProceedsArs,
    estimatedFeesArs,
    netProceedsArs,
    netProfitArs,
    isProfitable: netSpreadPct > 0,
    hasGatewayFeeWarning,
    buyHiddenFeePct: buy.hiddenBuyFeePct,
    sellHiddenFeePct: sell.hiddenSellFeePct,
  };
}

export interface ScanOptions {
  feeRate?: number;
  priceMode?: PriceMode;
  maxRoutes?: number;
  nowSeconds?: number;
  fetchedAt?: string;
}

export function computeArbitrageScan(
  raw: CriptoYaApiResponse,
  capitalArs: number = DEFAULT_CAPITAL_ARS,
  options: ScanOptions = {}
): ArbitrageScanResult {
  const safeCapital =
    typeof capitalArs === 'number' && Number.isFinite(capitalArs) && capitalArs > 0
      ? capitalArs
      : DEFAULT_CAPITAL_ARS;
  const feeRate = options.feeRate ?? ESTIMATED_FEE_RATE;
  const priceMode: PriceMode = options.priceMode ?? 'base';
  const maxRoutes = options.maxRoutes ?? 24;
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  const fetchedAt = options.fetchedAt ?? new Date().toISOString();

  const quotes = parseCriptoYaQuotes(raw, nowSeconds);

  const buyers = quotes
    .filter((q) => q.hasBuyPrice)
    .sort((a, b) =>
      priceMode === 'total' ? a.totalAsk - b.totalAsk : a.ask - b.ask
    );

  const sellers = quotes
    .filter((q) => q.hasSellPrice)
    .sort((a, b) =>
      priceMode === 'total' ? b.totalBid - a.totalBid : b.bid - a.bid
    );

  const lowestBuyExchange = buyers[0] ?? null;
  const highestSellExchange = sellers[0] ?? null;

  const allRoutes: ArbitrageRoute[] = [];
  for (const buy of buyers) {
    for (const sell of sellers) {
      if (buy.id === sell.id) continue;
      allRoutes.push(calculateRouteMetrics(buy, sell, safeCapital, feeRate, priceMode));
    }
  }

  allRoutes.sort((a, b) => b.netProfitArs - a.netProfitArs || b.netSpreadPct - a.netSpreadPct);

  const profitableRoutesCount = allRoutes.filter((r) => r.isProfitable).length;
  const limit = Math.max(maxRoutes, profitableRoutesCount);
  const routes = allRoutes.slice(0, limit);
  const bestRoute = routes[0] ?? null;

  const sortedQuotes = [...quotes].sort((a, b) => {
    const aAsk = a.hasBuyPrice ? (priceMode === 'total' ? a.totalAsk : a.ask) : Number.POSITIVE_INFINITY;
    const bAsk = b.hasBuyPrice ? (priceMode === 'total' ? b.totalAsk : b.ask) : Number.POSITIVE_INFINITY;
    return aAsk - bAsk;
  });

  return {
    capitalArs: safeCapital,
    feeRatePct: feeRate * 100,
    priceMode,
    fetchedAt,
    source: 'criptoya.com/api/usdt/ars/1',
    activeExchangesCount: quotes.length,
    profitableRoutesCount,
    lowestBuyExchange,
    highestSellExchange,
    bestRoute,
    routes,
    quotes: sortedQuotes,
  };
}

export function evaluateOptimalWindows(date: Date = new Date()): OptimalWindowStatus {
  const totalMins = date.getHours() * 60 + date.getMinutes();
  let activeWindow: EvaluatedWindow | null = null;
  let nextWindow: (EvaluatedWindow & { diffMins: number }) | null = null;
  let minDiff = Number.POSITIVE_INFINITY;

  const windows: EvaluatedWindow[] = OPTIMAL_WINDOWS.map((w) => {
    const startMins = w.startH * 60 + w.startM;
    const endMins = w.endH * 60 + w.endM;
    const isActive = totalMins >= startMins && totalMins <= endMins;
    const timeRange = `${String(w.startH).padStart(2, '0')}:${String(w.startM).padStart(2, '0')}–${String(w.endH).padStart(2, '0')}:${String(w.endM).padStart(2, '0')}`;
    const evaluated: EvaluatedWindow = { ...w, isActive, timeRange };

    if (isActive && !activeWindow) {
      activeWindow = evaluated;
    } else if (!isActive) {
      let diff = startMins - totalMins;
      if (diff < 0) diff += 1440;
      if (diff < minDiff) {
        minDiff = diff;
        nextWindow = { ...evaluated, diffMins: diff };
      }
    }
    return evaluated;
  });

  return { activeWindow, nextWindow, windows };
}

export function calculateCuilCapacity(
  profiles: CuilProfile[],
  capitalPerRound: number
): {
  totalLimit: number;
  totalUsed: number;
  remainingCupo: number;
  safeRounds: number;
  titularesCount: number;
} {
  const safeCap = Math.max(1, capitalPerRound);
  const list = profiles.length > 0 ? profiles : [{ id: 'p1', name: 'Titular Principal', used: 0, limit: DEFAULT_CUIL_MONTHLY_LIMIT }];
  const totalLimit = list.reduce((sum, p) => sum + Math.max(0, Number(p.limit) || 0), 0);
  const totalUsed = list.reduce((sum, p) => sum + Math.max(0, Number(p.used) || 0), 0);
  const remainingCupo = Math.max(0, totalLimit - totalUsed);
  const safeRounds = Math.max(1, Math.min(12, Math.floor(remainingCupo / safeCap) || 1));

  return {
    totalLimit,
    totalUsed,
    remainingCupo,
    safeRounds,
    titularesCount: list.length,
  };
}

interface ExchangeAppGuide {
  appName: string;
  buyWhere: string;
  sellWhere: string;
  preferredNetwork: string;
}

function getExchangeAppGuide(
  id: string,
  name: string,
  category: ExchangeCategory
): ExchangeAppGuide {
  const key = id.toLowerCase();

  if (key === 'binancep2p') {
    return {
      appName: 'App Binance (sección P2P)',
      buyWhere:
        'Entrá a "P2P" → pestaña "Comprar" → moneda USDT en ARS. Filtrá por tu banco/billetera y elegí un comerciante verificado (tilde amarillo y +98% completadas).',
      sellWhere:
        'Pasá tus USDT a la billetera "Fondos", entrá a "P2P" → pestaña "Vender" → USDT en ARS y elegí un comprador verificado con tu mismo banco/billetera.',
      preferredNetwork: 'BEP20 (BNB Smart Chain) o Polygon',
    };
  }
  if (key === 'binance') {
    return {
      appName: 'App Binance (Directo / Convertir)',
      buyWhere:
        'Ingresá pesos o entrá a "Operar → Mercado directo" (par USDT/ARS) o "Convertir" para comprar USDT al precio del momento.',
      sellWhere:
        'Entrá a "Operar → Mercado directo" (par USDT/ARS) para vender tus USDT por pesos, o pasalos a "Fondos" y vendelos en Binance P2P para cobrar directo en tu banco.',
      preferredNetwork: 'BEP20 (Red BNB) o Polygon',
    };
  }
  if (key === 'fiwind') {
    return {
      appName: 'App Fiwind',
      buyWhere:
        'Tocá "Depositar → Pesos (ARS)", copiá tu CVU/Alias propio, transferí desde tu banco y luego tocá "Comprar → USDT".',
      sellWhere:
        'Tocá "Vender → USDT" para pasarlos a pesos al instante, y luego "Retirar → Pesos (ARS)" hacia tu CBU/CVU bancario propio.',
      preferredNetwork: 'Polygon, BEP20 o Arbitrum',
    };
  }
  if (key === 'lemoncash' || key === 'lemoncashp2p') {
    return {
      appName: key === 'lemoncashp2p' ? 'App Lemon Cash (P2P)' : 'App Lemon Cash',
      buyWhere:
        key === 'lemoncashp2p'
          ? 'Abrí Lemon Cash, entrá al mercado P2P, elegí una oferta verificada en ARS y transferí desde tu cuenta propia.'
          : 'Tocá "Depositar" para cargar pesos a tu CVU de Lemon desde tu banco, y después tocá "Comprar → USDT".',
      sellWhere:
        key === 'lemoncashp2p'
          ? 'Entrá al P2P de Lemon Cash → "Vender USDT", elegí un comprador confiable y confirmá el cobro en tu cuenta antes de liberar.'
          : 'Tocá tus USDT → "Vender por pesos (ARS)" y luego "Enviar" para transferir la plata a tu banco/billetera.',
      preferredNetwork: 'Polygon o BEP20',
    };
  }
  if (key === 'belo') {
    return {
      appName: 'App Belo',
      buyWhere:
        'Tocá "Depositar → Pesos", transferí desde tu banco a tu CVU de Belo y después entrá a "Intercambiar" para pasar ARS a USDT.',
      sellWhere:
        'Entrá a "Intercambiar" para vender tus USDT a pesos (ARS) y luego tocá "Enviar" para retirarlos a tu CBU/CVU propio.',
      preferredNetwork: 'Polygon o BEP20',
    };
  }
  if (key === 'bybitp2p' || key === 'bybit') {
    return {
      appName: key === 'bybitp2p' ? 'App Bybit (P2P)' : 'App Bybit (Directo)',
      buyWhere:
        key === 'bybitp2p'
          ? 'Entrá a "Comprar Cripto → Comercio P2P" → "Comprar USDT" en ARS, filtrá vendedores verificados (+98%) y transferí desde tu banco.'
          : 'Ingresá a "Operar → Mercado directo" (par USDT/ARS) o comprá vía Bybit P2P para obtener los USDT al precio publicado.',
      sellWhere:
        key === 'bybitp2p'
          ? 'Mové los USDT a "Cuenta de Financiación", entrá a "Comercio P2P → Vender USDT" en ARS y elegí un comprador verificado con tu banco.'
          : 'Vendé los USDT en el mercado directo USDT/ARS (o pasalos a Financiación para venderlos en Bybit P2P y recibir pesos directo en tu banco).',
      preferredNetwork: 'BEP20 (Red BNB) o Polygon',
    };
  }
  if (key === 'okexp2p' || key === 'okx') {
    return {
      appName: key === 'okexp2p' ? 'App OKX (P2P)' : 'App OKX (Directo)',
      buyWhere:
        'Entrá a "Comprar Cripto → Comercio P2P" → "Comprar USDT" en ARS, elegí un comerciante verificado (+98%) y transferí desde tu cuenta bancaria propia.',
      sellWhere:
        'Pasá tus USDT a la "Cuenta de Fondos", entrá a "Comercio P2P → Vender USDT" en ARS y vendelos a un comprador verificado que use tu banco.',
      preferredNetwork: 'Polygon, Arbitrum o TRC20',
    };
  }
  if (key === 'ripio' || key === 'ripioexchange') {
    return {
      appName: key === 'ripioexchange' ? 'App Ripio Mercado' : 'App Ripio',
      buyWhere:
        'Cargá pesos desde tu banco a tu CVU de Ripio y entrá a "Comprar USDT" (en el libro directo USDT/ARS pagás menos comisión).',
      sellWhere:
        'Vendé tus USDT contra ARS dentro de la app y tocá "Retirar pesos" hacia tu cuenta bancaria propia.',
      preferredNetwork: 'Polygon o TRC20',
    };
  }

  if (category === 'p2p') {
    return {
      appName: `App ${name}`,
      buyWhere: `Abrí ${name}, entrá a la sección P2P → "Comprar USDT" en ARS, filtrá vendedores verificados (+98% de órdenes) y pagá por transferencia desde tu cuenta propia.`,
      sellWhere: `Pasá los USDT a tu billetera de Fondos en ${name}, entrá a P2P → "Vender USDT" en ARS y elegí un comprador verificado con tu mismo banco o billetera.`,
      preferredNetwork: 'BEP20 (BNB Smart Chain) o TRC20',
    };
  }

  if (category === 'billetera') {
    return {
      appName: `App ${name}`,
      buyWhere: `Abrí ${name}, tocá "Depositar pesos (ARS)" para transferir desde tu banco a tu CVU propio y comprá USDT directo en la app.`,
      sellWhere: `Abrí ${name}, tocá "Vender USDT" para cambiarlos a pesos (ARS) al instante y retirá la plata a tu cuenta bancaria propia.`,
      preferredNetwork: 'Polygon o BEP20',
    };
  }

  return {
    appName: `App ${name}`,
    buyWhere: `Abrí ${name}, depositá pesos desde tu cuenta bancaria propia (mismo CUIL) y comprá USDT en el mercado USDT/ARS.`,
    sellWhere: `Abrí ${name}, vendé los USDT en el mercado USDT/ARS y retirá los pesos a tu cuenta bancaria propia.`,
    preferredNetwork: 'BEP20 (BNB Smart Chain) o Polygon',
  };
}

export function buildExecutionSteps(route: ArbitrageRoute, capitalArs: number): string[] {
  const buyGuide = getExchangeAppGuide(
    route.buyExchangeId,
    route.buyExchangeName,
    route.buyCategory
  );
  const sellGuide = getExchangeAppGuide(
    route.sellExchangeId,
    route.sellExchangeName,
    route.sellCategory
  );

  const step1BuyApp = `Dónde comprar (${buyGuide.appName}): ${buyGuide.buyWhere}`;
  const step2BuyAmount = `Cuánto comprar: Usá tus ${formatArs(capitalArs)} para comprar aprox. ${formatUsdt(route.usdtAmount)} cerca de ${formatArs(route.buyPrice, 2)} por USDT. Antes de confirmar, revisá que el precio no haya subido.`;
  const step3Transfer = `Cómo pasar los USDT a ${sellGuide.appName}: Abrí ${sellGuide.appName} → tocá "Depositar" → elegí USDT → seleccioná una red barata (${sellGuide.preferredNetwork}) y copiá la dirección. Luego volvé a ${buyGuide.appName} → "Retirar USDT", pegá esa dirección y elegí EXACTAMENTE LA MISMA RED antes de enviar.`;
  const step4SellApp = `Dónde y cómo vender (${sellGuide.appName}): Apenas lleguen los ${formatUsdt(route.usdtAmount)}, ${sellGuide.sellWhere} Buscá vender cerca de ${formatArs(route.sellPrice, 2)}/USDT.`;
  const step5Cashout =
    route.sellCategory === 'p2p'
      ? `Cómo cobrar seguro: Abrí tu banco/billetera y verificá que ya estén acreditados los ~${formatArs(route.netProceedsArs)}. NUNCA liberes los USDT en P2P hasta ver el dinero real en tu cuenta. Ganancia neta estimada: ${formatSignedArs(route.netProfitArs)}.`
      : `Cómo cobrar y cerrar la vuelta: Verificá que el retiro de ~${formatArs(route.netProceedsArs)} llegue a tu banco/billetera propia. Ganancia neta estimada: ${formatSignedArs(route.netProfitArs)}.`;

  return [step1BuyApp, step2BuyAmount, step3Transfer, step4SellApp, step5Cashout];
}

export function formatArs(value: number, fractionDigits = 0): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatSignedArs(value: number, fractionDigits = 0): string {
  const absFormatted = formatArs(Math.abs(value), fractionDigits);
  if (value > 0) return `+${absFormatted}`;
  if (value < 0) return `-${absFormatted}`;
  return absFormatted;
}

export function formatUsdt(value: number): string {
  return (
    new Intl.NumberFormat('es-AR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value) + ' USDT'
  );
}

export function formatSignedPct(value: number): string {
  const abs = Math.abs(value).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value > 0) return `+${abs}%`;
  if (value < 0) return `-${abs}%`;
  return `${abs}%`;
}

export function parseCapitalInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let normalized = trimmed.replace(/[$\s]/g, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

export function formatRelativeAge(ageSeconds: number): string {
  if (ageSeconds < 60) return `hace ${Math.round(ageSeconds)}s`;
  const mins = Math.floor(ageSeconds / 60);
  if (mins < 60) return `hace ${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `hace ${hrs}h`;
}

export interface CommissionTierInfo {
  id: 'starter' | 'growth' | 'pro';
  label: string;
  rate: number;
  ratePct: number;
}

export function getCommissionTier(capitalArs: number): CommissionTierInfo {
  if (capitalArs < 500_000) {
    return { id: 'starter', label: 'Capital < $500.000', rate: 0.12, ratePct: 12 };
  }
  if (capitalArs < 1_500_000) {
    return { id: 'growth', label: 'Capital $500.000 a $1.499.999', rate: 0.1, ratePct: 10 };
  }
  return { id: 'pro', label: 'Capital >= $1.500.000', rate: 0.08, ratePct: 8 };
}

export interface RevealChargeInput {
  netProfitArs?: number;
  grossProfitArs?: number;
  capitalArs: number;
  freeTrialUsed: boolean;
  trialBypassBlocked: boolean;
  unpaidRevealsCount: number;
  role: string;
  hasActiveProPass?: boolean;
  referralBonusReveals?: number;
}

export interface RevealChargeOutcome {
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
  feeAmountArs: number;
  eventType:
    | 'TRIAL_GRATIS'
    | 'PRO_PASS_REVEAL'
    | 'REFERRAL_BONUS'
    | 'REVEAL_DEBT'
    | 'BLOCKED';
}

export function calculateRevealCharge(input: RevealChargeInput): RevealChargeOutcome {
  const isAdmin = input.role === 'ADMIN';

  if (isAdmin) {
    return {
      allowed: true,
      code: 'ADMIN_BYPASS',
      isTrial: false,
      feeRatePct: 0,
      feeAmountArs: 0,
      eventType: 'TRIAL_GRATIS',
    };
  }

  if (input.hasActiveProPass) {
    return {
      allowed: true,
      code: 'PRO_PASS',
      isTrial: false,
      feeRatePct: 0,
      feeAmountArs: 0,
      eventType: 'PRO_PASS_REVEAL',
    };
  }

  if (input.unpaidRevealsCount >= 3) {
    return {
      allowed: false,
      code: 'PAYMENT_REQUIRED',
      isTrial: false,
      feeRatePct: 0,
      feeAmountArs: 0,
      eventType: 'BLOCKED',
    };
  }

  if ((input.referralBonusReveals ?? 0) > 0) {
    return {
      allowed: true,
      code: 'REFERRAL_BONUS',
      isTrial: true,
      feeRatePct: 0,
      feeAmountArs: 0,
      eventType: 'REFERRAL_BONUS',
    };
  }

  if (!input.freeTrialUsed && !input.trialBypassBlocked) {
    return {
      allowed: true,
      code: 'FREE_TRIAL',
      isTrial: true,
      feeRatePct: 0,
      feeAmountArs: 0,
      eventType: 'TRIAL_GRATIS',
    };
  }

  const tier = getCommissionTier(input.capitalArs);
  // Cobro justo sobre ganancia NETA estimada (fallback a gross si no se pasó net)
  const rawProfit =
    typeof input.netProfitArs === 'number'
      ? input.netProfitArs
      : input.grossProfitArs ?? 0;
  const safeNetProfit = Math.max(0, Number.isFinite(rawProfit) ? rawProfit : 0);
  const feeAmountArs = Math.round(safeNetProfit * tier.rate);

  return {
    allowed: true,
    code: 'FEE_CHARGED',
    isTrial: false,
    feeRatePct: tier.ratePct,
    feeAmountArs,
    eventType: 'REVEAL_DEBT',
  };
}

export function sanitizeWhatsappNumber(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 8 || digits.length > 16) return null;
  return digits;
}

export function extractRefCodeFromText(text: string): string | null {
  const match = text.toUpperCase().match(/(?:VUELTA|RADAR)-[A-Z0-9]{4,8}/);
  return match ? match[0] : null;
}

export interface CriptoYaDolarApiResponse {
  mayorista?: { price?: number };
  oficial?: { price?: number; ask?: number; bid?: number };
  ahorro?: { ask?: number; bid?: number };
  tarjeta?: { price?: number };
  blue?: { ask?: number; bid?: number };
  cripto?: {
    usdt?: { ask?: number; bid?: number };
    usdc?: { ask?: number; bid?: number };
  };
  mep?: {
    al30?: {
      ci?: { price?: number };
      '24hs'?: { price?: number };
    };
  };
  ccl?: {
    al30?: {
      ci?: { price?: number };
      '24hs'?: { price?: number };
    };
  };
}

function posOrNull(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
}

export function parseCriptoYaDolar(
  raw: CriptoYaDolarApiResponse,
  fetchedAt: string = new Date().toISOString()
): DollarRatesSnapshot {
  const oficialAsk = posOrNull(raw.oficial?.ask) ?? posOrNull(raw.oficial?.price);
  const oficialBid = posOrNull(raw.oficial?.bid) ?? posOrNull(raw.oficial?.price);
  const mepAl30Ci =
    posOrNull(raw.mep?.al30?.ci?.price) ?? posOrNull(raw.mep?.al30?.['24hs']?.price);
  const mepAl3024hs = posOrNull(raw.mep?.al30?.['24hs']?.price) ?? mepAl30Ci;
  const cclAl30Ci =
    posOrNull(raw.ccl?.al30?.ci?.price) ?? posOrNull(raw.ccl?.al30?.['24hs']?.price);

  return {
    fetchedAt,
    source: 'criptoya.com/api/dolar',
    oficialAsk,
    oficialBid,
    mepAl30Ci,
    mepAl3024hs,
    cclAl30Ci,
    blueAsk: posOrNull(raw.blue?.ask),
    blueBid: posOrNull(raw.blue?.bid),
    mayorista: posOrNull(raw.mayorista?.price),
    tarjeta: posOrNull(raw.tarjeta?.price),
    criptoUsdtAsk: posOrNull(raw.cripto?.usdt?.ask),
    criptoUsdtBid: posOrNull(raw.cripto?.usdt?.bid),
  };
}

// Feriados nacionales argentinos (mercado bursátil BYMA / MEP cerrado)
const ARGENTINA_HOLIDAYS: Record<string, string> = {
  '2026-01-01': 'Año Nuevo',
  '2026-02-16': 'Carnaval',
  '2026-02-17': 'Carnaval',
  '2026-03-24': 'Día de la Memoria',
  '2026-04-02': 'Día del Veterano y Malvinas',
  '2026-04-03': 'Viernes Santo',
  '2026-05-01': 'Día del Trabajador',
  '2026-05-25': 'Revolución de Mayo',
  '2026-06-15': 'Paso a la Inmortalidad de Güemes',
  '2026-06-20': 'Día de la Bandera',
  '2026-07-09': 'Día de la Independencia',
  '2026-08-17': 'Paso a la Inmortalidad de San Martín',
  '2026-10-12': 'Diversidad Cultural',
  '2026-11-23': 'Soberanía Nacional',
  '2026-12-08': 'Inmaculada Concepción',
  '2026-12-25': 'Navidad',
  '2027-01-01': 'Año Nuevo',
  '2027-02-08': 'Carnaval',
  '2027-02-09': 'Carnaval',
  '2027-03-24': 'Día de la Memoria',
  '2027-03-26': 'Viernes Santo',
  '2027-04-02': 'Día del Veterano y Malvinas',
  '2027-05-01': 'Día del Trabajador',
  '2027-05-25': 'Revolución de Mayo',
  '2027-06-20': 'Día de la Bandera',
  '2027-07-09': 'Día de la Independencia',
  '2027-12-08': 'Inmaculada Concepción',
  '2027-12-25': 'Navidad',
};

export function getArgentinaTimeParts(date: Date = new Date()): {
  dateKey: string;
  hour: number;
  minute: number;
  weekdayIndex: number; // 0=Sun, 6=Sat
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const year = get('year');
    const month = get('month');
    const day = get('day');
    const rawHour = Number(get('hour'));
    const hour = Number.isFinite(rawHour) ? rawHour % 24 : date.getHours();
    const minute = Number(get('minute')) || 0;
    const wk = get('weekday').toLowerCase();
    const weekdayMap: Record<string, number> = {
      sun: 0,
      mon: 1,
      tue: 2,
      wed: 3,
      thu: 4,
      fri: 5,
      sat: 6,
    };
    const weekdayIndex = weekdayMap[wk.slice(0, 3)] ?? date.getDay();
    return {
      dateKey: `${year}-${month}-${day}`,
      hour,
      minute,
      weekdayIndex,
    };
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return {
      dateKey: `${y}-${m}-${d}`,
      hour: date.getHours(),
      minute: date.getMinutes(),
      weekdayIndex: date.getDay(),
    };
  }
}

export function evaluateArgentinaMarketStatus(
  date: Date = new Date(),
  topSpreadPct = 0
): ArgentinaMarketStatus {
  const { dateKey, hour, minute, weekdayIndex } = getArgentinaTimeParts(date);
  const isWeekend = weekdayIndex === 0 || weekdayIndex === 6;
  const holidayName = ARGENTINA_HOLIDAYS[dateKey] ?? null;
  const isHoliday = Boolean(holidayName);
  const isMepOpen = !isWeekend && !isHoliday;
  const mepBlockedReason = isWeekend
    ? 'Mercado MEP cerrado los fines de semana (BYMA opera lunes a viernes). Cripto USDT opera 24/7.'
    : isHoliday
    ? `Feriado nacional (${holidayName}): mercado bursátil MEP deshabilitado. Cripto USDT opera 24/7.`
    : null;

  const isSurgeOverride = Number.isFinite(topSpreadPct) && topSpreadPct > 1.5;

  let themeKey: DynamicThemeKey;
  let accentHex: string;
  let pillLabel: string;
  let pillVariant: 'open' | 'night' | 'surge';
  let scheduleLabel: string;

  if (isSurgeOverride) {
    themeKey = 'surge';
    accentHex = '#FCD535';
    pillLabel = '🔥 Oportunidad Detectada';
    pillVariant = 'surge';
    scheduleLabel = `Diferencia > 1,5% detectada (+${topSpreadPct.toFixed(2)}%)`;
  } else if (isWeekend || (hour >= 1 && hour < 8)) {
    themeKey = 'night';
    accentHex = '#8B5CF6';
    pillLabel = '🌙 Modo Madrugada';
    pillVariant = 'night';
    scheduleLabel = isWeekend
      ? 'Fin de semana · Cripto 24/7 activo'
      : 'Madrugada (01:00–08:00 hs) · Cripto 24/7';
  } else if (hour >= 10 && hour < 15) {
    themeKey = 'banking';
    accentHex = '#00D1FF';
    pillLabel = '🟢 Mercado Abierto';
    pillVariant = 'open';
    scheduleLabel = 'Horario Bancario / MEP (10:00–15:00 hs)';
  } else if (hour >= 20 || hour === 0) {
    themeKey = 'p2p_peak';
    accentHex = '#FCD535';
    pillLabel = '🟢 Mercado Abierto';
    pillVariant = 'open';
    scheduleLabel = 'Picos Nocturnos P2P (20:00–00:00 hs)';
  } else {
    // 08:00-10:00 y 15:00-20:00 (transición confirmada: Verde Neón)
    themeKey = 'transition';
    accentHex = '#0ECB81';
    pillLabel = '🟢 Mercado Abierto';
    pillVariant = 'open';
    scheduleLabel = 'Sesión Activa · Cripto 24/7 y Pesos';
  }

  return {
    timezone: 'America/Argentina/Buenos_Aires',
    localDateKey: dateKey,
    localHour: hour,
    localMinute: minute,
    isWeekend,
    isHoliday,
    holidayName,
    isMepOpen,
    mepBlockedReason,
    cryptoAlwaysOpen: true,
    isSurgeOverride,
    topSpreadPct,
    themeKey,
    accentHex,
    pillLabel,
    pillVariant,
    scheduleLabel,
  };
}

export interface OperatorLevelMeta {
  level: 1 | 2 | 3;
  title: string;
  accentHex: string;
  nextLevelXp: number | null;
  progressPct: number;
}

export function computeOperatorLevel(xp: number): OperatorLevelMeta {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  if (safeXp >= 15) {
    return {
      level: 3,
      title: 'Nivel 3 · Operador Maestro',
      accentHex: '#0ECB81',
      nextLevelXp: null,
      progressPct: 100,
    };
  }
  if (safeXp >= 5) {
    return {
      level: 2,
      title: 'Nivel 2 · Operador Táctico',
      accentHex: '#00D1FF',
      nextLevelXp: 15,
      progressPct: Math.round(((safeXp - 5) / 10) * 100),
    };
  }
  return {
    level: 1,
    title: 'Nivel 1 · Radar Inicial',
    accentHex: '#FCD535',
    nextLevelXp: 5,
    progressPct: Math.round((safeXp / 5) * 100),
  };
}

function buildDollarOpportunity(params: {
  id: string;
  title: string;
  sourceLabel?: string;
  buyLabel: string;
  buyPrice: number;
  sellLabel: string;
  sellPrice: number;
  capitalArs: number;
  feeRate: number;
  requiredCuilRole: 'dolar' | 'mep' | 'split_dolar_mep';
  cuilStrategyLabel: string;
  warningNote: string;
  steps: string[];
  usesMep?: boolean;
  isDisabled?: boolean;
  disabledReason?: string | null;
  marketType?: 'crypto_24_7' | 'fiat_mep' | 'fiat_blue' | 'global_ccxt';
  blindCategoryLabel?: string;
}): DollarArbitrageOpportunity {
  const usdAmount = params.capitalArs / params.buyPrice;
  const grossProceeds = usdAmount * params.sellPrice;
  const feesArs = grossProceeds * params.feeRate;
  const netProceedsArs = grossProceeds - feesArs;
  const netProfitArs = netProceedsArs - params.capitalArs;
  const grossSpreadPct = ((params.sellPrice - params.buyPrice) / params.buyPrice) * 100;
  const netSpreadPct = (netProfitArs / params.capitalArs) * 100;
  const usesMep = Boolean(params.usesMep);

  return {
    id: params.id,
    title: params.title,
    sourceLabel: params.sourceLabel ?? 'DolarAPI + CriptoYa',
    buyLabel: params.buyLabel,
    buyPrice: params.buyPrice,
    sellLabel: params.sellLabel,
    sellPrice: params.sellPrice,
    usdAmount,
    grossSpreadPct,
    feeRatePct: params.feeRate * 100,
    netSpreadPct,
    netProfitArs,
    netProceedsArs,
    isProfitable: netSpreadPct > 0,
    requiredCuilRole: params.requiredCuilRole,
    cuilStrategyLabel: params.cuilStrategyLabel,
    warningNote: params.warningNote,
    steps: params.steps,
    usesMep,
    parkingBadge: usesMep ? '⏳ Espera legal: 1 día hábil' : undefined,
    isDisabled: Boolean(params.isDisabled),
    disabledReason: params.disabledReason ?? null,
    marketType: params.marketType ?? (usesMep ? 'fiat_mep' : 'fiat_blue'),
    blindCategoryLabel: params.blindCategoryLabel ?? 'Arbitraje Pesos / Cripto',
  };
}

export function computeDollarArbitrageOpportunities(
  dolar: DollarRatesSnapshot,
  usdtScan: Pick<ArbitrageScanResult, 'highestSellExchange' | 'priceMode'> & {
    lowestBuyExchange?: ExchangeQuote | null;
    quotes?: ExchangeQuote[];
  },
  capitalArs: number = DEFAULT_CAPITAL_ARS,
  options?: {
    globalSpot?: GlobalSpotSnapshot | null;
    marketStatus?: ArgentinaMarketStatus;
  }
): DollarArbitrageOpportunity[] {
  const safeCap =
    typeof capitalArs === 'number' && Number.isFinite(capitalArs) && capitalArs > 0
      ? capitalArs
      : DEFAULT_CAPITAL_ARS;

  const marketStatus = options?.marketStatus ?? evaluateArgentinaMarketStatus();
  const mepDisabled = !marketStatus.isMepOpen;
  const mepDisabledReason = marketStatus.mepBlockedReason;

  const opportunities: DollarArbitrageOpportunity[] = [];
  const bestUsdtSell = usdtScan.highestSellExchange;
  const bestUsdtSellPrice = bestUsdtSell
    ? usdtScan.priceMode === 'total'
      ? bestUsdtSell.totalBid
      : bestUsdtSell.bid
    : dolar.criptoUsdtBid;
  const bestUsdtSellName = bestUsdtSell ? bestUsdtSell.name : 'USDT Mercado Cripto';

  const bestUsdtBuy = usdtScan.lowestBuyExchange ?? null;
  const bestUsdtBuyPrice = bestUsdtBuy
    ? usdtScan.priceMode === 'total'
      ? bestUsdtBuy.totalAsk
      : bestUsdtBuy.ask
    : dolar.criptoUsdtAsk;
  const bestUsdtBuyName = bestUsdtBuy ? bestUsdtBuy.name : 'CriptoYa USDT';

  const binanceP2PQuote = (usdtScan.quotes ?? []).find(
    (q) => q.id === 'binancep2p' && q.hasSellPrice
  );
  const binanceP2PSellPrice = binanceP2PQuote
    ? usdtScan.priceMode === 'total'
      ? binanceP2PQuote.totalBid
      : binanceP2PQuote.bid
    : bestUsdtSellPrice;

  // RUTA SOLICITADA 1: Compra Dólar MEP (DolarAPI) -> Vende USDT (Binance P2P)
  if (dolar.mepAl30Ci && binanceP2PSellPrice) {
    const usd = safeCap / dolar.mepAl30Ci;
    const sellTargetName = binanceP2PQuote ? 'Binance P2P' : bestUsdtSellName;
    opportunities.push(
      buildDollarOpportunity({
        id: 'dolar_mep__usdt',
        title: 'Compra Dólar MEP (DolarAPI) → Vende USDT (Binance P2P)',
        sourceLabel: 'DolarAPI + CriptoYa P2P',
        buyLabel: 'Dólar MEP (App Bursátil)',
        buyPrice: dolar.mepAl30Ci,
        sellLabel: binanceP2PQuote ? 'USDT (Binance P2P)' : `${bestUsdtSellName} (USDT)`,
        sellPrice: binanceP2PSellPrice,
        capitalArs: safeCap,
        feeRate: 0.011,
        requiredCuilRole: 'mep',
        cuilStrategyLabel: 'CUIL 2 (Dedicado Dólar MEP)',
        usesMep: true,
        isDisabled: mepDisabled,
        disabledReason: mepDisabledReason,
        marketType: 'fiat_mep',
        blindCategoryLabel: 'Dólar MEP → Venta USDT en P2P',
        warningNote:
          '⏳ Espera legal obligatoria: después de comprar MEP tenés que esperar 1 día hábil para recibir los dólares. Solo disponible lunes a viernes hábiles.',
        steps: [
          `Dónde comprar Dólar MEP (Cocos, Balanz, IOL, Ualá o Fiwind): Abrí tu app bursátil con tu CUIL de MEP (lunes a viernes de 10 a 16 hs) y transferí ${formatArs(safeCap)} desde tu banco propio.`,
          `Cómo comprar el MEP: Tocá el botón "Dólar MEP" (o comprá bono AL30 en pesos) por ${formatArs(safeCap)} para obtener aprox. ${usd.toFixed(2)} USD a ~${formatArs(dolar.mepAl30Ci, 2)}. Esperá 1 día hábil legal hasta que se acrediten los dólares en tu cuenta.`,
          `Cómo pasar tus dólares a USDT: Transferí esos ${usd.toFixed(2)} USD desde tu caja de ahorro en dólares a una app que reciba USD y los cambie a USDT 1:1 (ej. Fiwind, Buenbit o Lemon). Luego envialos a ${sellTargetName} por red BEP20 o Polygon.`,
          `Dónde y cómo vender (${sellTargetName}): Abrí la app ${sellTargetName}, pasá los USDT a tu billetera "Fondos", entrá a "P2P → Vender USDT" en ARS y elegí un comprador verificado (+98%) cerca de ${formatArs(binanceP2PSellPrice, 2)}/USDT.`,
          `Cómo cobrar seguro: Revisá tu banco/billetera y confirmá que ya tenés acreditados los pesos antes de tocar "Liberar USDT".`,
        ],
      })
    );
  }

  // RUTA SOLICITADA 2: Compra USDT (CriptoYa) -> Vende Dólar Blue (DolarAPI)
  if (bestUsdtBuyPrice && dolar.blueBid) {
    const usd = safeCap / bestUsdtBuyPrice;
    opportunities.push(
      buildDollarOpportunity({
        id: 'usdt_criptoya__dolar_blue',
        title: 'Compra USDT (CriptoYa) → Vende Dólar Blue (DolarAPI)',
        sourceLabel: 'CriptoYa + DolarAPI Blue',
        buyLabel: `USDT (${bestUsdtBuyName})`,
        buyPrice: bestUsdtBuyPrice,
        sellLabel: 'Dólar Blue (Efectivo)',
        sellPrice: dolar.blueBid,
        capitalArs: safeCap,
        feeRate: 0.011,
        requiredCuilRole: 'dolar',
        cuilStrategyLabel: 'Cripto 24/7 → Efectivo Blue',
        usesMep: false,
        isDisabled: false,
        marketType: 'fiat_blue',
        blindCategoryLabel: 'Compra USDT → Venta Dólar Blue',
        warningNote:
          'Esta ruta se vende en dólar billete (Blue). Preguntá antes la comisión del operador/casa de cambio para confirmar que te quede ganancia neta.',
        steps: [
          `Dónde comprar USDT (${bestUsdtBuyName}): Abrí la app ${bestUsdtBuyName}, ingresá ${formatArs(safeCap)} desde tu banco propio (o vía P2P si corresponde) y comprá aprox. ${usd.toFixed(2)} USDT cerca de ${formatArs(bestUsdtBuyPrice, 2)}/USDT.`,
          `Cómo pasar USDT a dólares billete: Coordiná con tu operador/financiera de confianza el envío de los ${usd.toFixed(2)} USDT por red TRC20 o BEP20 a cambio de billetes USD (chequeá que la comisión sea baja).`,
          `Dónde vender (Mercado Blue): Vendé los dólares billete tomando como piso el precio comprador Blue de referencia (${formatArs(dolar.blueBid, 2)} por dólar).`,
          `Cierre y control: Contá los pesos recibidos y verificá que superen tus ${formatArs(safeCap)} iniciales más cualquier costo de movilidad o comisión.`,
        ],
      })
    );
  }

  // RUTA GLOBAL CCXT: Cruce Mercado Global Spot (CCXT) vs Local (CriptoYa)
  const globalSpot = options?.globalSpot ?? null;
  if (globalSpot?.priceArs && bestUsdtSellPrice && bestUsdtBuyPrice) {
    const buyGlobalSellLocalSpread = bestUsdtSellPrice - globalSpot.priceArs;
    const buyLocalSellGlobalSpread = globalSpot.priceArs - bestUsdtBuyPrice;
    if (buyGlobalSellLocalSpread >= buyLocalSellGlobalSpread) {
      const usd = safeCap / globalSpot.priceArs;
      opportunities.push(
        buildDollarOpportunity({
          id: 'ccxt_global__criptoya_local',
          title: `Compra ${globalSpot.exchangeName} (CCXT) → Vende ${bestUsdtSellName} (CriptoYa)`,
          sourceLabel: `CCXT (${globalSpot.exchangeName}) + CriptoYa`,
          buyLabel: `${globalSpot.exchangeName} (${globalSpot.symbol})`,
          buyPrice: globalSpot.priceArs,
          sellLabel: `${bestUsdtSellName} (Local)`,
          sellPrice: bestUsdtSellPrice,
          capitalArs: safeCap,
          feeRate: 0.011,
          requiredCuilRole: 'dolar',
          cuilStrategyLabel: 'Mercado Global → Mercado Local',
          usesMep: false,
          isDisabled: false,
          marketType: 'global_ccxt',
          blindCategoryLabel: 'Compra Mercado Global → Venta App Local',
          warningNote: globalSpot.isImpliedArs
            ? `Referencia internacional ${globalSpot.symbol} convertida a pesos para comparar el precio global contra lo que pagan las apps locales.`
            : `Precio directo real ${globalSpot.symbol} en ${globalSpot.exchangeName} comparado contra ${bestUsdtSellName}.`,
          steps: [
            `Dónde comprar (${globalSpot.exchangeName}): Abrí la app ${globalSpot.exchangeName}, entrá a "Operar → Mercado directo" (par ${globalSpot.symbol}) y comprá aprox. ${usd.toFixed(2)} USDT a referencia ${formatArs(globalSpot.priceArs, 2)}.`,
            `Cómo mover los USDT a ${bestUsdtSellName}: Abrí ${bestUsdtSellName} → "Depositar USDT" → elegí red BEP20 o Polygon y copiá la dirección. En ${globalSpot.exchangeName} tocá "Retirar USDT", pegá la dirección y usá exactamente la misma red.`,
            `Dónde y cómo vender (${bestUsdtSellName}): Apenas acrediten los USDT en ${bestUsdtSellName}, vendelos por pesos (en "Vender USDT" o en sección P2P si es P2P) cerca de ${formatArs(bestUsdtSellPrice, 2)}/USDT.`,
            `Cómo cobrar: Retirá los pesos a tu cuenta bancaria propia (o verificá el ingreso en tu banco antes de liberar si vendiste por P2P).`,
          ],
        })
      );
    } else {
      const usd = safeCap / bestUsdtBuyPrice;
      opportunities.push(
        buildDollarOpportunity({
          id: 'criptoya_local__ccxt_global',
          title: `Compra ${bestUsdtBuyName} (CriptoYa) → Vende ${globalSpot.exchangeName} (Global)`,
          sourceLabel: `CriptoYa + Global (${globalSpot.exchangeName})`,
          buyLabel: `${bestUsdtBuyName} (Local)`,
          buyPrice: bestUsdtBuyPrice,
          sellLabel: `${globalSpot.exchangeName} (${globalSpot.symbol})`,
          sellPrice: globalSpot.priceArs,
          capitalArs: safeCap,
          feeRate: 0.011,
          requiredCuilRole: 'dolar',
          cuilStrategyLabel: 'Mercado Local → Mercado Global',
          usesMep: false,
          isDisabled: false,
          marketType: 'global_ccxt',
          blindCategoryLabel: 'Compra App Local → Venta Mercado Global',
          warningNote: globalSpot.isImpliedArs
            ? `Referencia internacional ${globalSpot.symbol} convertida a pesos para detectar descuento local frente al exterior.`
            : `Arbitraje directo desde ${bestUsdtBuyName} hacia el mercado directo de ${globalSpot.exchangeName}.`,
          steps: [
            `Dónde comprar (${bestUsdtBuyName}): Abrí la app ${bestUsdtBuyName}, ingresá ${formatArs(safeCap)} desde tu banco propio y comprá aprox. ${usd.toFixed(2)} USDT a ${formatArs(bestUsdtBuyPrice, 2)}/USDT.`,
            `Cómo transferir a ${globalSpot.exchangeName}: En ${globalSpot.exchangeName} tocá "Depositar USDT", elegí red BEP20 o Polygon y copiá la dirección. Enviá tus USDT desde ${bestUsdtBuyName} usando exactamente esa misma red.`,
            `Dónde y cómo vender (${globalSpot.exchangeName}): Entrá a "Operar → Mercado directo" (${globalSpot.symbol}) en ${globalSpot.exchangeName} para vender cerca de la referencia ${formatArs(globalSpot.priceArs, 2)} (o pasá a P2P para liquidar en pesos).`,
            `Cierre: Confirmá el saldo acreditado y retirá los pesos a tu cuenta bancaria propia.`,
          ],
        })
      );
    }
  }

  if (dolar.oficialAsk && bestUsdtSellPrice) {
    const usd = safeCap / dolar.oficialAsk;
    opportunities.push(
      buildDollarOpportunity({
        id: 'dolar_oficial__usdt',
        title: `Dólar Oficial (Banco) → Vende USDT en ${bestUsdtSellName}`,
        sourceLabel: 'DolarAPI + CriptoYa',
        buyLabel: 'Tu Banco (Dólar Oficial)',
        buyPrice: dolar.oficialAsk,
        sellLabel: `${bestUsdtSellName} (USDT)`,
        sellPrice: bestUsdtSellPrice,
        capitalArs: safeCap,
        feeRate: 0.011,
        requiredCuilRole: 'dolar',
        cuilStrategyLabel: 'CUIL 1 (Compra Dólar Oficial)',
        usesMep: false,
        isDisabled: false,
        marketType: 'fiat_blue',
        blindCategoryLabel: 'Dólar Oficial Banco → Venta USDT',
        warningNote:
          'Usá un CUIL exclusivo para comprar Dólar Oficial en tu banco y no lo cruces con Dólar MEP para respetar la restricción vigente.',
        steps: [
          `Dónde comprar Dólar Oficial (App de tu Banco / Brubank / Galicia / BBVA / Santander): Abrí tu Homebanking con tu CUIL de Dólar Oficial, entrá a "Dólares → Comprar" y cambiá ${formatArs(safeCap)} por aprox. ${usd.toFixed(2)} USD a ${formatArs(dolar.oficialAsk, 2)}.`,
          `Cómo pasar tus dólares a cripto (Fiwind, Lemon o Buenbit): Abrí una app cripto que reciba transferencias bancarias en USD (por ejemplo Fiwind), copiá tu CBU en dólares y transferí los ${usd.toFixed(2)} USD desde tu banco (mismo titular). Luego convertilos a USDT (~1:1).`,
          `Cómo enviar a ${bestUsdtSellName}: Si vendés en otra app (${bestUsdtSellName}), tocá "Depositar USDT" en ${bestUsdtSellName}, elegí red BEP20 o Polygon, y enviá tus USDT desde la billetera donde los convertiste.`,
          `Dónde y cómo vender (${bestUsdtSellName}): Abrí ${bestUsdtSellName} y vendé los ~${usd.toFixed(2)} USDT por pesos cerca de ${formatArs(bestUsdtSellPrice, 2)}/USDT (si es P2P, elegí comprador verificado +98% y no liberes hasta ver los pesos en tu banco).`,
          `Cobro final: Retirá los pesos a tu cuenta bancaria propia y registrá la ganancia.`,
        ],
      })
    );
  }

  if (dolar.oficialAsk && dolar.mepAl30Ci) {
    const usd = safeCap / dolar.oficialAsk;
    opportunities.push(
      buildDollarOpportunity({
        id: 'dolar_oficial__mep',
        title: 'Compra Dólar Oficial → Venta Dólar MEP (2 CUILs)',
        sourceLabel: 'DolarAPI Oficial + MEP',
        buyLabel: 'Tu Banco (Dólar Oficial)',
        buyPrice: dolar.oficialAsk,
        sellLabel: 'App Bursátil (Dólar MEP)',
        sellPrice: dolar.mepAl30Ci,
        capitalArs: safeCap,
        feeRate: 0.006,
        requiredCuilRole: 'split_dolar_mep',
        cuilStrategyLabel: 'CUIL A (Oficial) + CUIL B (MEP)',
        usesMep: true,
        isDisabled: mepDisabled,
        disabledReason: mepDisabledReason,
        marketType: 'fiat_mep',
        blindCategoryLabel: 'Dólar Oficial → Venta MEP (Multi-CUIL)',
        warningNote:
          'OBLIGATORIO usar 2 titulares distintos (CUIL A solo Oficial, CUIL B solo MEP) y respetar 1 día hábil de espera legal en horario bursátil.',
        steps: [
          `Dónde comprar (Banca digital del Titular A): Abrí la app bancaria del CUIL A, entrá a "Comprar Dólares" y comprá aprox. ${usd.toFixed(2)} USD al oficial (${formatArs(dolar.oficialAsk, 2)}) usando ${formatArs(safeCap)}.`,
          `Separación de CUILs: Nunca vendas MEP con el mismo CUIL que compró Oficial. Cada titular opera únicamente su mercado (Titular A compra Oficial; Titular B liquida dólares vía MEP).`,
          `Dónde y cómo vender MEP (Cocos, Balanz o IOL del Titular B): Abrí la app bursátil del Titular B en día hábil (10 a 16 hs), ingresá dólares y tocá "Vender Dólar MEP" (bono AL30D → AL30) cerca de ${formatArs(dolar.mepAl30Ci, 2)}.`,
          `Cómo cobrar: Retirá los pesos acreditados desde la app bursátil hacia el banco del Titular B (comisión bursátil estimada 0,6%).`,
        ],
      })
    );
  }

  if (dolar.mepAl30Ci && dolar.cclAl30Ci) {
    const usd = safeCap / dolar.mepAl30Ci;
    opportunities.push(
      buildDollarOpportunity({
        id: 'dolar_mep__ccl',
        title: 'Dólar MEP → Dólar CCL (Apps Bursátiles)',
        sourceLabel: 'DolarAPI MEP + CCL',
        buyLabel: 'App Bursátil (Dólar MEP)',
        buyPrice: dolar.mepAl30Ci,
        sellLabel: 'Cuenta Exterior / CCL',
        sellPrice: dolar.cclAl30Ci,
        capitalArs: safeCap,
        feeRate: 0.008,
        requiredCuilRole: 'mep',
        cuilStrategyLabel: 'CUIL 2 (Dedicado Dólar MEP)',
        usesMep: true,
        isDisabled: mepDisabled,
        disabledReason: mepDisabledReason,
        marketType: 'fiat_mep',
        blindCategoryLabel: 'Dólar MEP → Venta CCL (Exterior)',
        warningNote:
          'Requiere cuenta en dólares en el exterior a tu nombre (ej. cuenta en EE. UU. / Wallbit / Takenos) y respetar 1 día hábil de espera legal.',
        steps: [
          `Dónde comprar MEP (Balanz, IOL o Cocos): Abrí tu app bursátil en día hábil (10 a 16 hs), depositá ${formatArs(safeCap)} y comprá ~${usd.toFixed(2)} USD MEP a ${formatArs(dolar.mepAl30Ci, 2)} (esperando 1 día hábil legal).`,
          `Cómo pasar de MEP a CCL: Desde tu agente bursátil comprá el bono en dólares locales (AL30D) y vendelo en especie cable (AL30C) para recibir saldo CCL (dólares en el exterior) cerca de ${formatArs(dolar.cclAl30Ci, 2)}.`,
          `Cómo cobrar y cerrar: Recibí el saldo en tu cuenta del exterior o liquidalo contra pesos por canal habilitado verificando que la comisión cable (~0,8%) mantenga tu margen positivo.`,
        ],
      })
    );
  }

  return opportunities.sort(
    (a, b) => b.netProfitArs - a.netProfitArs || b.netSpreadPct - a.netSpreadPct
  );
}

export interface SplitCuilAllocationSummary {
  dolarCuils: CuilProfile[];
  mepCuils: CuilProfile[];
  cryptoCuils: CuilProfile[];
  hasDedicatedDolar: boolean;
  hasDedicatedMep: boolean;
  isProperlySeparated: boolean;
  dolarRemainingCupo: number;
  mepRemainingCupo: number;
  combinedRounds: number;
}

export function calculateSplitCuilAllocation(
  profiles: CuilProfile[],
  capitalPerRound: number
): SplitCuilAllocationSummary {
  const safeCap = Math.max(1, capitalPerRound);
  const normalized = profiles.map((p, idx) => ({
    ...p,
    trackRole: p.trackRole ?? (idx === 0 ? 'dolar' : idx === 1 ? 'mep' : 'crypto'),
  }));

  const dolarCuils = normalized.filter((p) => p.trackRole === 'dolar');
  const mepCuils = normalized.filter((p) => p.trackRole === 'mep');
  const cryptoCuils = normalized.filter((p) => p.trackRole === 'crypto');

  const dolarRemainingCupo = dolarCuils.reduce(
    (s, p) => s + Math.max(0, p.limit - p.used),
    0
  );
  const mepRemainingCupo = mepCuils.reduce(
    (s, p) => s + Math.max(0, p.limit - p.used),
    0
  );
  const cryptoRemainingCupo = cryptoCuils.reduce(
    (s, p) => s + Math.max(0, p.limit - p.used),
    0
  );

  const hasDedicatedDolar = dolarCuils.length > 0;
  const hasDedicatedMep = mepCuils.length > 0;
  const isProperlySeparated = hasDedicatedDolar && hasDedicatedMep;
  const totalFree = dolarRemainingCupo + mepRemainingCupo + cryptoRemainingCupo;
  const combinedRounds = Math.max(1, Math.min(20, Math.floor(totalFree / safeCap) || 1));

  return {
    dolarCuils,
    mepCuils,
    cryptoCuils,
    hasDedicatedDolar,
    hasDedicatedMep,
    isProperlySeparated,
    dolarRemainingCupo,
    mepRemainingCupo,
    combinedRounds,
  };
}

export function buildRealSpreadSeries(params: {
  buyAsk: number;
  buyTotalAsk: number;
  sellBid: number;
  sellTotalBid: number;
  feeRate?: number;
  liveHistory?: number[];
}): number[] {
  const history = (params.liveHistory ?? []).filter((v) => Number.isFinite(v));
  if (history.length >= 3) {
    return history.slice(-10);
  }

  const fee = params.feeRate ?? ESTIMATED_FEE_RATE;
  const calc = (buy: number, sell: number) => {
    if (!Number.isFinite(buy) || buy <= 0 || !Number.isFinite(sell) || sell <= 0) return 0;
    return (((sell * (1 - fee)) - buy) / buy) * 100;
  };

  const s1 = calc(params.buyTotalAsk || params.buyAsk, params.sellTotalBid || params.sellBid);
  const s2 = calc(params.buyTotalAsk || params.buyAsk, params.sellBid);
  const s3 = calc(params.buyAsk, params.sellTotalBid || params.sellBid);
  const s4 = calc(params.buyAsk, params.sellBid);

  const base = [s1, s2, s3, s4];
  if (history.length > 0) {
    return [...base.slice(0, 4 - Math.min(2, history.length)), ...history];
  }
  return base;
}

export function formatDualCuilSummary(params: {
  buyLegLabel: string;
  sellLegLabel: string;
  buyCuilName: string;
  sellCuilName: string;
}): string {
  return `Compra ${params.buyLegLabel}: ${params.buyCuilName} | Venta ${params.sellLegLabel}: ${params.sellCuilName}`;
}

export function formatStablecoin(value: number, coin: StablecoinSymbol): string {
  return `${new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)} ${coin}`;
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export interface ChainScanOptions {
  priceMode?: PriceMode;
  feeRate?: number;
  maxChains?: number;
  nowSeconds?: number;
}

export function computeChainArbitrageOpportunities(
  quotesByCoin: Partial<Record<StablecoinSymbol, CriptoYaApiResponse | null>>,
  capitalArs: number = DEFAULT_CAPITAL_ARS,
  options: ChainScanOptions = {}
): ChainArbitrageOpportunity[] {
  const safeCapital =
    typeof capitalArs === 'number' && Number.isFinite(capitalArs) && capitalArs > 0
      ? capitalArs
      : DEFAULT_CAPITAL_ARS;
  const priceMode: PriceMode = options.priceMode ?? 'base';
  const feeRate = options.feeRate ?? CHAIN_ESTIMATED_FEE_RATE;
  const maxChains = options.maxChains ?? 12;
  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);

  const coins: StablecoinSymbol[] = ['USDT', 'USDC', 'DAI'];
  const parsedByCoin: Record<StablecoinSymbol, ExchangeQuote[]> = {
    USDT: [],
    USDC: [],
    DAI: [],
  };

  for (const coin of coins) {
    const raw = quotesByCoin[coin];
    if (!raw || typeof raw !== 'object') continue;
    parsedByCoin[coin] = parseCriptoYaQuotes(raw, nowSeconds);
  }

  // Reference median price across all valid quotes to reject stale/broken outlier books
  const allValidPrices: number[] = [];
  for (const coin of coins) {
    for (const q of parsedByCoin[coin]) {
      const pBuy = priceMode === 'total' ? q.totalAsk : q.ask;
      const pSell = priceMode === 'total' ? q.totalBid : q.bid;
      if (q.hasBuyPrice && pBuy > 0) allValidPrices.push(pBuy);
      if (q.hasSellPrice && pSell > 0) allValidPrices.push(pSell);
    }
  }
  const refMedian = computeMedian(allValidPrices);
  const isSanePrice = (price: number): boolean => {
    if (!Number.isFinite(price) || price <= 0) return false;
    if (!refMedian) return true;
    return price >= refMedian * 0.7 && price <= refMedian * 1.3;
  };

  const MAX_STALE_SECONDS = 6 * 3600; // 6h staleness safeguard for thin USDC/DAI books
  const allChains: ChainArbitrageOpportunity[] = [];

  for (const buyCoin of coins) {
    const buyQuotes = parsedByCoin[buyCoin].filter((q) => {
      const p = priceMode === 'total' ? q.totalAsk : q.ask;
      return q.hasBuyPrice && isSanePrice(p) && q.ageSeconds <= MAX_STALE_SECONDS;
    });

    for (const sellCoin of coins) {
      if (buyCoin === sellCoin) continue;

      const sellQuotes = parsedByCoin[sellCoin].filter((q) => {
        const p = priceMode === 'total' ? q.totalBid : q.bid;
        return q.hasSellPrice && isSanePrice(p) && q.ageSeconds <= MAX_STALE_SECONDS;
      });

      for (const buy of buyQuotes) {
        const buyPrice = priceMode === 'total' ? buy.totalAsk : buy.ask;
        const buyGuide = getExchangeAppGuide(buy.id, buy.name, buy.category);

        for (const sell of sellQuotes) {
          const sellPrice = priceMode === 'total' ? sell.totalBid : sell.bid;
          const grossSpreadPct = ((sellPrice - buyPrice) / buyPrice) * 100;
          if (grossSpreadPct <= -2) continue;

          const coinAmount = safeCapital / buyPrice;
          const grossProceedsArs = coinAmount * sellPrice;
          const netProceedsArs = grossProceedsArs * (1 - feeRate);
          const netProfitArs = netProceedsArs - safeCapital;
          const netSpreadPct = (netProfitArs / safeCapital) * 100;

          const sellGuide = getExchangeAppGuide(sell.id, sell.name, sell.category);
          const samePlatformSwap = buy.id === sell.id;
          const bridgeLabel = samePlatformSwap
            ? `Cambio 1:1 directo en ${buy.name} (sin retiro de red)`
            : `Puente 1:1 ${buyCoin} → ${sellCoin} · Red barata (${sellGuide.preferredNetwork})`;

          const step1Buy = `Dónde comprar ${buyCoin} (${buyGuide.appName}): ${buyGuide.buyWhere.replace(/USDT/g, buyCoin)}`;
          const step2Amount = `Cuánto comprar: Invertí ${formatArs(safeCapital)} para comprar aprox. ${formatStablecoin(coinAmount, buyCoin)} cerca de ${formatArs(buyPrice, 2)} por ${buyCoin}.`;
          const step3Bridge = samePlatformSwap
            ? `Cambio 1:1 sin salir de ${buyGuide.appName}: Dentro de la misma app, entrá a "Convertir / Cambiar" y cambiá tus ${formatStablecoin(coinAmount, buyCoin)} por ${sellCoin} (paridad ~1:1). Ahorrás comisión de red y tiempo.`
            : `Cómo convertir ${buyCoin} → ${sellCoin} y pasarlo a ${sellGuide.appName}: Si ${buyGuide.appName} permite convertir ${buyCoin} a ${sellCoin} 1:1 hacelo ahí (o en Binance Convertir / Fiwind) y luego retirá ${sellCoin} hacia ${sellGuide.appName} eligiendo EXACTAMENTE LA MISMA RED barata (${sellGuide.preferredNetwork}).`;
          const step4Sell = `Dónde y cómo vender ${sellCoin} (${sellGuide.appName}): Apenas se acrediten los ~${formatStablecoin(coinAmount, sellCoin)}, ${sellGuide.sellWhere.replace(/USDT/g, sellCoin)} Buscá vender cerca de ${formatArs(sellPrice, 2)}/${sellCoin}.`;
          const step5Cashout =
            sell.category === 'p2p'
              ? `Cómo cobrar seguro: Verificá en tu banco/billetera que ya estén acreditados los ~${formatArs(netProceedsArs)} antes de liberar los ${sellCoin} en P2P. Ganancia neta estimada (descontando 1,35% de comisiones): ${formatSignedArs(netProfitArs)}.`
              : `Cómo cobrar y cerrar la cadena: Confirmá que el retiro de ~${formatArs(netProceedsArs)} llegue a tu CBU/CVU propio. Ganancia neta estimada (descontando 1,35% de comisiones): ${formatSignedArs(netProfitArs)}.`;

          allChains.push({
            id: `chain_${buyCoin.toLowerCase()}_${buy.id}__${sellCoin.toLowerCase()}_${sell.id}`,
            buyCoin,
            sellCoin,
            buyExchangeId: buy.id,
            buyExchangeName: buy.name,
            buyCategory: buy.category,
            buyCategoryLabel: buy.categoryLabel,
            sellExchangeId: sell.id,
            sellExchangeName: sell.name,
            sellCategory: sell.category,
            sellCategoryLabel: sell.categoryLabel,
            buyPrice,
            sellPrice,
            coinAmount,
            grossSpreadPct,
            feeRatePct: feeRate * 100,
            netSpreadPct,
            netProfitArs,
            netProceedsArs,
            isProfitable: netSpreadPct > 0,
            samePlatformSwap,
            bridgeLabel,
            blindCategoryLabel: `Cadena 3x: ${buyCoin} (${buy.categoryLabel}) → ${sellCoin} (${sell.categoryLabel})`,
            steps: [step1Buy, step2Amount, step3Bridge, step4Sell, step5Cashout],
          });
        }
      }
    }
  }

  allChains.sort((a, b) => b.netProfitArs - a.netProfitArs || b.netSpreadPct - a.netSpreadPct);
  const profitableCount = allChains.filter((c) => c.isProfitable).length;
  return allChains.slice(0, Math.max(maxChains, Math.min(20, profitableCount)));
}

export interface PaymentDestinationInfo {
  activeChannel: 'MERCADOPAGO' | 'LEMON';
  alias: string;
  platformName: string;
  transferUrl: string;
  mpMonthlyCollectedArs: number;
  mpMonthlyLimitArs: number;
  mpUsagePct: number;
  switchedToLemon: boolean;
  forceLemon: boolean;
  switchReason: string | null;
}

export function resolvePaymentDestination(params: {
  mpMonthlyCollectedArs: number;
  mpMonthlyLimitArs?: number;
  forceLemon?: boolean;
}): PaymentDestinationInfo {
  const limit =
    Number.isFinite(params.mpMonthlyLimitArs) && (params.mpMonthlyLimitArs ?? 0) > 0
      ? Math.round(params.mpMonthlyLimitArs!)
      : PAYMENT_CONFIG.mercadoPagoMonthlyLimitArs;
  const collected = Math.max(0, Math.round(params.mpMonthlyCollectedArs || 0));
  const forceLemon = Boolean(params.forceLemon);
  const limitReached = collected >= limit;
  const switchedToLemon = forceLemon || limitReached;
  const mpUsagePct = Math.min(100, Math.round((collected / Math.max(1, limit)) * 100));

  return {
    activeChannel: switchedToLemon ? 'LEMON' : 'MERCADOPAGO',
    alias: switchedToLemon ? PAYMENT_CONFIG.fallbackAlias : PAYMENT_CONFIG.alias,
    platformName: switchedToLemon
      ? PAYMENT_CONFIG.fallbackPlatformName
      : PAYMENT_CONFIG.primaryPlatformName,
    transferUrl: switchedToLemon
      ? PAYMENT_CONFIG.lemonTransferUrl
      : PAYMENT_CONFIG.mercadoPagoTransferUrl,
    mpMonthlyCollectedArs: collected,
    mpMonthlyLimitArs: limit,
    mpUsagePct,
    switchedToLemon,
    forceLemon,
    switchReason: forceLemon
      ? 'Cambio manual activo a Lemon Cash (Sebas.digital).'
      : limitReached
      ? `Tope mensual de Mercado Pago (${formatArs(limit)}) alcanzado. Cobros derivados automáticamente a Lemon Cash (Sebas.digital).`
      : null,
  };
}

export interface BreakevenMetrics {
  breakevenSellPrice: number;
  safetyMarginArs: number;
  safetyMarginPct: number;
  isTightMargin: boolean;
}

/**
 * Precio mínimo de venta para empatar ($0 ganancia/pérdida) después de comisiones.
 * Si vendés por debajo de `breakevenSellPrice`, perdés plata en la vuelta.
 */
export function calculateBreakevenMetrics(
  buyPrice: number,
  sellPrice: number,
  feeRate: number = ESTIMATED_FEE_RATE
): BreakevenMetrics {
  const safeBuy = Math.max(0.01, buyPrice);
  const safeSell = Math.max(0, sellPrice);
  const safeFee = Math.min(0.25, Math.max(0, feeRate));
  const breakevenSellPrice = safeBuy / (1 - safeFee);
  const safetyMarginArs = safeSell - breakevenSellPrice;
  const safetyMarginPct = (safetyMarginArs / breakevenSellPrice) * 100;
  const isTightMargin = safetyMarginPct >= 0 && safetyMarginPct < 0.35;

  return {
    breakevenSellPrice,
    safetyMarginArs,
    safetyMarginPct,
    isTightMargin,
  };
}

export type ExchangeSpeedTier = 'fast' | 'medium' | 'slow';

export interface ExchangeExecutionProfile {
  speedTier: ExchangeSpeedTier;
  speedLabel: string;
  liquidityNote: string;
  appUrl: string;
  appShortName: string;
}

const EXCHANGE_EXECUTION_PROFILES: Record<string, ExchangeExecutionProfile> = {
  fiwind: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~2 min)',
    liquidityNote: 'Acredita pesos CVU y retiros cripto al instante.',
    appUrl: 'https://app.fiwind.io/',
    appShortName: 'Fiwind',
  },
  lemoncash: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~2 min)',
    liquidityNote: 'Opera 24/7 con acreditación rápida en ARS y redes baratas.',
    appUrl: 'https://lemon.me/',
    appShortName: 'Lemon Cash',
  },
  lemoncashp2p: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Alta liquidez local; verificá reputación antes de liberar.',
    appUrl: 'https://lemon.me/',
    appShortName: 'Lemon Cash',
  },
  belo: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~2 min)',
    liquidityNote: 'CVU instantáneo y retiros rápidos por Polygon/Arbitrum.',
    appUrl: 'https://belo.app/',
    appShortName: 'Belo',
  },
  binance: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~2 min)',
    liquidityNote: 'Máxima liquidez global en mercado directo y conversión sin comisión.',
    appUrl: 'https://www.binance.com/es-AR/trade/USDT_ARS',
    appShortName: 'Binance',
  },
  binancep2p: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Mayor volumen P2P de Argentina. Filtrá comerciantes verificados.',
    appUrl: 'https://p2p.binance.com/es-AR/trade/sell/USDT?fiat=ARS&payment=all-payments',
    appShortName: 'Binance P2P',
  },
  bybit: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Buena liquidez en mercado directo y retiros rápidos por BEP20/TRC20.',
    appUrl: 'https://www.bybit.com/fiat/trade/otc/?actionType=0&token=USDT&fiat=ARS',
    appShortName: 'Bybit',
  },
  bybitp2p: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Puntas P2P competitivas. Revisá órdenes completadas >95%.',
    appUrl: 'https://www.bybit.com/fiat/trade/otc/?actionType=0&token=USDT&fiat=ARS',
    appShortName: 'Bybit P2P',
  },
  okexp2p: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Buena velocidad P2P y retiros baratos por Arbitrum/Polygon.',
    appUrl: 'https://www.okx.com/es-la/p2p-markets/ars/sell-usdt',
    appShortName: 'OKX P2P',
  },
  okx: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Alta liquidez global en monedas estables.',
    appUrl: 'https://www.okx.com/es-la/p2p-markets/ars/sell-usdt',
    appShortName: 'OKX',
  },
  cocos: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Ágil para pesos y MEP en horario bancario.',
    appUrl: 'https://cocos.capital/',
    appShortName: 'Cocos',
  },
  buenbit: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Confiable; la diferencia puede moverse en picos de demanda.',
    appUrl: 'https://www.buenbit.com/',
    appShortName: 'Buenbit',
  },
  bitso: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Buena liquidez en orden limitada; chequeá comisión de retiro.',
    appUrl: 'https://bitso.com/',
    appShortName: 'Bitso',
  },
  bitsoalpha: {
    speedTier: 'medium',
    speedLabel: 'Media (~6 min)',
    liquidityNote: 'Libro Alpha con menor comisión; revisá profundidad de punta.',
    appUrl: 'https://alpha.bitso.com/',
    appShortName: 'Bitso Alpha',
  },
  letsbit: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Revisá horario de acreditación y límite diario antes de enviar.',
    appUrl: 'https://letsbit.io/',
    appShortName: "Let'sBit",
  },
  tiendacrypto: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Buena alternativa local; chequeá demora de retiro de red.',
    appUrl: 'https://www.tiendacrypto.com/',
    appShortName: 'TiendaCrypto',
  },
  ripio: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Usá el libro abierto de Ripio para evitar comisiones altas de compra simple.',
    appUrl: 'https://www.ripio.com/ar/',
    appShortName: 'Ripio',
  },
  ripiotrade: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Libro abierto; revisá que haya volumen suficiente en tu punta.',
    appUrl: 'https://trade.ripio.com/',
    appShortName: 'Ripio Mercado',
  },
  satoshitango: {
    speedTier: 'medium',
    speedLabel: 'Media (~12 min)',
    liquidityNote: 'Validá comisión de depósito/retiro antes de girar capital grande.',
    appUrl: 'https://www.satoshitango.com/es-AR/',
    appShortName: 'SatoshiTango',
  },
  decrypto: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Chequeá acreditación de transferencia bancaria previa.',
    appUrl: 'https://www.decrypto.la/',
    appShortName: 'Decrypto',
  },
  pluscrypto: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Revisá liquidez disponible antes de mandar todo el capital.',
    appUrl: 'https://www.pluscrypto.com.ar/',
    appShortName: 'PlusCrypto',
  },
  kucoinp2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'P2P con menos contrapartes ARS que Binance; revisá reputación.',
    appUrl: 'https://www.kucoin.com/es/otc/sell/USDT-ARS',
    appShortName: 'KuCoin P2P',
  },
  bingxp2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Verificá comerciantes activos antes de enviar USDT.',
    appUrl: 'https://bingx.com/es-es/p2p/',
    appShortName: 'BingX P2P',
  },
  bitgetp2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Liquidez media en ARS; filtrá comerciantes verificados.',
    appUrl: 'https://www.bitget.com/es/p2p-trade/sell/USDT?fiatName=ARS',
    appShortName: 'Bitget P2P',
  },
  mexc: {
    speedTier: 'medium',
    speedLabel: 'Media (~6 min)',
    liquidityNote: 'Plataforma global; chequeá red de retiro antes de enviar.',
    appUrl: 'https://www.mexc.com/es-ES/buy-crypto/p2p',
    appShortName: 'MEXC',
  },
  mexcp2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Revisá reputación y límite mínimo de la contraparte.',
    appUrl: 'https://www.mexc.com/es-ES/buy-crypto/p2p',
    appShortName: 'MEXC P2P',
  },
  eldoradop2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Billetera P2P regional; verificá puntas activas antes de enviar.',
    appUrl: 'https://eldorado.io/',
    appShortName: 'El Dorado',
  },
  weexp2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Verificá vendedores activos antes de operar.',
    appUrl: 'https://www.weex.com/',
    appShortName: 'Weex P2P',
  },
  huobip2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'HTX P2P: filtrá comerciantes verificados con +98% completadas.',
    appUrl: 'https://www.htx.com/es-es/fiat-crypto/trade/sell-usdt-ars/',
    appShortName: 'HTX P2P',
  },
  htxp2p: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'HTX P2P: filtrá comerciantes verificados con +98% completadas.',
    appUrl: 'https://www.htx.com/es-es/fiat-crypto/trade/sell-usdt-ars/',
    appShortName: 'HTX P2P',
  },
  ripioexchange: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Libro abierto; revisá que haya volumen suficiente en tu punta.',
    appUrl: 'https://trade.ripio.com/',
    appShortName: 'Ripio Mercado',
  },
  cryptomktpro: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Plataforma regulada local; chequeá comisiones del libro.',
    appUrl: 'https://www.cryptomkt.com/es-ar/',
    appShortName: 'CryptoMKT',
  },
  cocoscrypto: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~3 min)',
    liquidityNote: 'Ágil para pesos, MEP y cripto desde la misma aplicación.',
    appUrl: 'https://cocos.capital/',
    appShortName: 'Cocos',
  },
  vitawallet: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Billetera regional; verificá acreditación en pesos.',
    appUrl: 'https://www.vitawallet.io/',
    appShortName: 'Vita',
  },
  takenos: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Útil para cobrar dólares del exterior y pasar a cripto.',
    appUrl: 'https://www.takenos.com/',
    appShortName: 'Takenos',
  },
  wallbit: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Cuenta en dólares y cripto en un solo lugar.',
    appUrl: 'https://www.wallbit.io/',
    appShortName: 'Wallbit',
  },
  astropay: {
    speedTier: 'fast',
    speedLabel: 'Rápida (~4 min)',
    liquidityNote: 'Billetera rápida para depósitos y movimientos locales.',
    appUrl: 'https://www.astropay.com/',
    appShortName: 'AstroPay',
  },
  saldo: {
    speedTier: 'medium',
    speedLabel: 'Media (~12 min)',
    liquidityNote: 'Intercambio entre personas; revisá tiempos de acreditación.',
    appUrl: 'https://saldo.com.ar/',
    appShortName: 'Saldo.com.ar',
  },
  universalcoins: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Plataforma local; revisá puntas antes de transferir.',
    appUrl: 'https://universalcoins.net/',
    appShortName: 'UniversalCoins',
  },
  peanut: {
    speedTier: 'medium',
    speedLabel: 'Media (~10 min)',
    liquidityNote: 'Billetera cripto; verificá red de retiro compatible.',
    appUrl: 'https://peanut.me/',
    appShortName: 'Peanut',
  },
  nexo: {
    speedTier: 'medium',
    speedLabel: 'Media (~8 min)',
    liquidityNote: 'Plataforma internacional; revisá retiros gratuitos disponibles.',
    appUrl: 'https://nexo.com/',
    appShortName: 'Nexo',
  },
};

export function getExchangeExecutionProfile(
  exchangeId: string,
  fallbackName?: string
): ExchangeExecutionProfile {
  const key = exchangeId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (EXCHANGE_EXECUTION_PROFILES[key]) {
    return EXCHANGE_EXECUTION_PROFILES[key];
  }

  // Known slow / lower-liquidity P2P or small exchanges
  if (key.includes('p2p')) {
    return {
      speedTier: 'slow',
      speedLabel: 'Lenta / Poca liquidez',
      liquidityNote:
        'Pocas puntas activas en ARS: confirmá que haya comprador antes de mandar cripto.',
      appUrl: 'https://criptoya.com/',
      appShortName: fallbackName || exchangeId,
    };
  }

  return {
    speedTier: 'slow',
    speedLabel: 'Lenta / Validar antes',
    liquidityNote:
      'Plataforma secundaria: probá primero con monto chico y chequeá tiempos de retiro.',
    appUrl: 'https://criptoya.com/',
    appShortName: fallbackName || exchangeId,
  };
}

export interface QuickAppLink {
  name: string;
  url: string;
}

function matchExchangeLinkFromLabel(label: string): QuickAppLink | null {
  const normalized = label.toLowerCase();
  const candidates: Array<{ match: string; id: string }> = [
    { match: 'binance p2p', id: 'binancep2p' },
    { match: 'binance', id: 'binance' },
    { match: 'bybit p2p', id: 'bybitp2p' },
    { match: 'bybit', id: 'bybit' },
    { match: 'okx', id: 'okexp2p' },
    { match: 'fiwind', id: 'fiwind' },
    { match: 'lemon', id: 'lemoncash' },
    { match: 'belo', id: 'belo' },
    { match: 'buenbit', id: 'buenbit' },
    { match: 'ripio', id: 'ripio' },
    { match: 'bitso', id: 'bitsoalpha' },
    { match: 'cocos', id: 'cocos' },
    { match: 'satoshitango', id: 'satoshitango' },
    { match: 'letsbit', id: 'letsbit' },
    { match: "let'sbit", id: 'letsbit' },
    { match: 'tiendacrypto', id: 'tiendacrypto' },
    { match: 'decrypto', id: 'decrypto' },
    { match: 'astropay', id: 'astropay' },
    { match: 'wallbit', id: 'wallbit' },
    { match: 'takenos', id: 'takenos' },
    { match: 'kucoin', id: 'kucoinp2p' },
    { match: 'bitget', id: 'bitgetp2p' },
    { match: 'bingx', id: 'bingxp2p' },
    { match: 'mexc', id: 'mexcp2p' },
    { match: 'htx', id: 'huobip2p' },
    { match: 'el dorado', id: 'eldoradop2p' },
  ];

  for (const c of candidates) {
    if (normalized.includes(c.match)) {
      const profile = getExchangeExecutionProfile(c.id);
      return { name: profile.appShortName, url: profile.appUrl };
    }
  }
  return null;
}

export function getDollarOpportunityAppLinks(opp: DollarArbitrageOpportunity): {
  buyLinks: QuickAppLink[];
  sellLinks: QuickAppLink[];
} {
  const matchedBuy = matchExchangeLinkFromLabel(opp.buyLabel);
  const matchedSell = matchExchangeLinkFromLabel(opp.sellLabel);

  switch (opp.id) {
    case 'dolar_mep__usdt':
      return {
        buyLinks: [
          { name: 'Cocos', url: 'https://cocos.capital/' },
          { name: 'Balanz', url: 'https://www.balanz.com/' },
          { name: 'Fiwind', url: 'https://app.fiwind.io/' },
        ],
        sellLinks: [
          matchedSell ?? {
            name: 'Binance P2P',
            url: 'https://p2p.binance.com/es-AR/trade/sell/USDT?fiat=ARS&payment=all-payments',
          },
          { name: 'Lemon Cash', url: 'https://lemon.me/' },
        ],
      };
    case 'usdt_criptoya__dolar_blue':
      return {
        buyLinks: [
          matchedBuy ?? { name: 'Fiwind', url: 'https://app.fiwind.io/' },
          { name: 'Lemon Cash', url: 'https://lemon.me/' },
        ],
        sellLinks: [{ name: 'Cotización Blue', url: 'https://dolarhoy.com/' }],
      };
    case 'ccxt_global__criptoya_local':
      return {
        buyLinks: [
          matchedBuy ?? {
            name: 'Binance',
            url: 'https://www.binance.com/es-AR/trade/USDT_ARS',
          },
        ],
        sellLinks: [
          matchedSell ?? { name: 'Fiwind', url: 'https://app.fiwind.io/' },
        ],
      };
    case 'criptoya_local__ccxt_global':
      return {
        buyLinks: [
          matchedBuy ?? { name: 'Fiwind', url: 'https://app.fiwind.io/' },
        ],
        sellLinks: [
          matchedSell ?? {
            name: 'Binance',
            url: 'https://www.binance.com/es-AR/trade/USDT_ARS',
          },
        ],
      };
    case 'dolar_oficial__usdt':
      return {
        buyLinks: [
          { name: 'Brubank', url: 'https://www.brubank.com/' },
          { name: 'Galicia', url: 'https://www.galicia.ar/' },
          { name: 'Fiwind USD', url: 'https://app.fiwind.io/' },
        ],
        sellLinks: [
          matchedSell ?? {
            name: 'Binance P2P',
            url: 'https://p2p.binance.com/es-AR/trade/sell/USDT?fiat=ARS&payment=all-payments',
          },
          { name: 'Lemon Cash', url: 'https://lemon.me/' },
        ],
      };
    case 'dolar_oficial__mep':
      return {
        buyLinks: [
          { name: 'Brubank', url: 'https://www.brubank.com/' },
          { name: 'Galicia', url: 'https://www.galicia.ar/' },
        ],
        sellLinks: [
          { name: 'Cocos MEP', url: 'https://cocos.capital/' },
          { name: 'Balanz', url: 'https://www.balanz.com/' },
          { name: 'IOL', url: 'https://www.invertironline.com/' },
        ],
      };
    case 'dolar_mep__ccl':
      return {
        buyLinks: [
          { name: 'Balanz', url: 'https://www.balanz.com/' },
          { name: 'Cocos', url: 'https://cocos.capital/' },
          { name: 'IOL', url: 'https://www.invertironline.com/' },
        ],
        sellLinks: [
          { name: 'Wallbit', url: 'https://www.wallbit.io/' },
          { name: 'Takenos', url: 'https://www.takenos.com/' },
        ],
      };
    default:
      return {
        buyLinks: [matchedBuy ?? { name: 'Fiwind', url: 'https://app.fiwind.io/' }],
        sellLinks: [
          matchedSell ?? {
            name: 'Binance P2P',
            url: 'https://p2p.binance.com/es-AR/trade/sell/USDT?fiat=ARS&payment=all-payments',
          },
        ],
      };
  }
}




