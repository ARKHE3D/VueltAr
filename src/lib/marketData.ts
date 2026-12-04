import ccxt from 'ccxt';
import type {
  CriptoYaApiResponse,
  DolarApiEntry,
  DollarRatesSnapshot,
  GlobalSpotSnapshot,
} from '../utils/arbitrage.ts';

const DOLAR_API_URL = 'https://dolarapi.com/v1/dolares';
const FIAT_CACHE_TTL_MS = 60_000; // 1 minute cache as specified
const CCXT_CACHE_TTL_MS = 20_000; // 20s cache for global spot prices

export interface FiatApiPayload {
  fetchedAt: string;
  cached: boolean;
  source: string;
  oficial: { compra: number | null; venta: number | null; fechaActualizacion?: string };
  blue: { compra: number | null; venta: number | null; fechaActualizacion?: string };
  mep: { compra: number | null; venta: number | null; fechaActualizacion?: string };
  ccl: { compra: number | null; venta: number | null; fechaActualizacion?: string };
  snapshot: DollarRatesSnapshot;
}

let cachedFiat: { payload: FiatApiPayload; fetchedAtMs: number } | null = null;
let inFlightFiat: Promise<FiatApiPayload | null> | null = null;

let cachedGlobalSpot: { data: GlobalSpotSnapshot; fetchedAtMs: number } | null = null;
let inFlightGlobalSpot: Promise<GlobalSpotSnapshot | null> | null = null;

function posNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

export function parseDolarApiEntries(
  entries: DolarApiEntry[],
  fetchedAt: string = new Date().toISOString()
): FiatApiPayload {
  const byCasa = new Map<string, DolarApiEntry>();
  for (const item of entries) {
    if (item && typeof item.casa === 'string') {
      byCasa.set(item.casa.toLowerCase(), item);
    }
  }

  const oficialRaw = byCasa.get('oficial');
  const blueRaw = byCasa.get('blue');
  const mepRaw = byCasa.get('bolsa');
  const cclRaw = byCasa.get('contadoconliqui');
  const mayoristaRaw = byCasa.get('mayorista');
  const tarjetaRaw = byCasa.get('tarjeta');
  const criptoRaw = byCasa.get('cripto');

  const oficial = {
    compra: posNum(oficialRaw?.compra),
    venta: posNum(oficialRaw?.venta),
    fechaActualizacion: oficialRaw?.fechaActualizacion,
  };
  const blue = {
    compra: posNum(blueRaw?.compra),
    venta: posNum(blueRaw?.venta),
    fechaActualizacion: blueRaw?.fechaActualizacion,
  };
  const mep = {
    compra: posNum(mepRaw?.compra),
    venta: posNum(mepRaw?.venta),
    fechaActualizacion: mepRaw?.fechaActualizacion,
  };
  const ccl = {
    compra: posNum(cclRaw?.compra),
    venta: posNum(cclRaw?.venta),
    fechaActualizacion: cclRaw?.fechaActualizacion,
  };

  const snapshot: DollarRatesSnapshot = {
    fetchedAt,
    source: 'dolarapi.com/v1/dolares',
    oficialAsk: oficial.venta,
    oficialBid: oficial.compra,
    mepAl30Ci: mep.venta ?? mep.compra,
    mepAl3024hs: mep.compra ?? mep.venta,
    cclAl30Ci: ccl.venta ?? ccl.compra,
    blueAsk: blue.venta,
    blueBid: blue.compra,
    mayorista: posNum(mayoristaRaw?.venta) ?? posNum(mayoristaRaw?.compra),
    tarjeta: posNum(tarjetaRaw?.venta),
    criptoUsdtAsk: posNum(criptoRaw?.venta),
    criptoUsdtBid: posNum(criptoRaw?.compra),
  };

  return {
    fetchedAt,
    cached: false,
    source: 'dolarapi.com/v1/dolares',
    oficial,
    blue,
    mep,
    ccl,
    snapshot,
  };
}

export async function fetchDolarApiFiat(forceFresh = false): Promise<FiatApiPayload | null> {
  const now = Date.now();
  if (!forceFresh && cachedFiat && now - cachedFiat.fetchedAtMs < FIAT_CACHE_TTL_MS) {
    return { ...cachedFiat.payload, cached: true };
  }

  if (inFlightFiat) {
    return inFlightFiat;
  }

  inFlightFiat = (async () => {
    try {
      const response = await fetch(DOLAR_API_URL, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ArbAR-Terminal/2.0',
        },
        signal: AbortSignal.timeout(8_000),
      });

      if (!response.ok) {
        return cachedFiat ? { ...cachedFiat.payload, cached: true } : null;
      }

      const raw = (await response.json()) as DolarApiEntry[];
      if (!Array.isArray(raw) || raw.length === 0) {
        return cachedFiat ? { ...cachedFiat.payload, cached: true } : null;
      }

      const parsed = parseDolarApiEntries(raw, new Date().toISOString());
      cachedFiat = { payload: parsed, fetchedAtMs: Date.now() };
      return parsed;
    } catch {
      return cachedFiat ? { ...cachedFiat.payload, cached: true } : null;
    }
  })().finally(() => {
    inFlightFiat = null;
  });

  return inFlightFiat;
}

interface CcxtExchangeSpec {
  id: 'binance' | 'bybit' | 'okx';
  name: string;
  create: () => InstanceType<typeof ccxt.Exchange>;
  symbols: string[];
}

function createCcxtSpecs(): CcxtExchangeSpec[] {
  return [
    {
      id: 'binance',
      name: 'Binance Spot',
      create: () =>
        new ccxt.binance({
          enableRateLimit: true,
          timeout: 6500,
          options: { defaultType: 'spot' },
        }),
      symbols: ['USDT/ARS', 'USDC/USDT', 'BTC/ARS'],
    },
    {
      id: 'bybit',
      name: 'Bybit Spot',
      create: () =>
        new ccxt.bybit({
          enableRateLimit: true,
          timeout: 6500,
          options: { defaultType: 'spot' },
        }),
      symbols: ['USDT/ARS', 'USDC/USDT', 'USDT/EUR'],
    },
    {
      id: 'okx',
      name: 'OKX Spot',
      create: () =>
        new ccxt.okx({
          enableRateLimit: true,
          timeout: 6500,
          options: { defaultType: 'spot' },
        }),
      symbols: ['USDT/USD', 'USDC/USDT'],
    },
  ];
}

async function tryExchangeSpot(
  spec: CcxtExchangeSpec,
  referenceArsPerUsd: number | null
): Promise<GlobalSpotSnapshot | null> {
  const exchange = spec.create();

  for (const symbol of spec.symbols) {
    try {
      const ticker = await exchange.fetchTicker(symbol);
      const last = posNum(ticker.last) ?? posNum(ticker.close) ?? posNum(ticker.ask) ?? posNum(ticker.bid);
      const bid = posNum(ticker.bid) ?? last;
      const ask = posNum(ticker.ask) ?? last;

      if (!last || !bid || !ask) continue;

      if (symbol === 'USDT/ARS') {
        return {
          exchangeId: spec.id,
          exchangeName: spec.name,
          symbol,
          bid,
          ask,
          last,
          priceArs: last,
          priceUsd: referenceArsPerUsd ? last / referenceArsPerUsd : 1,
          isFallbackExchange: spec.id !== 'binance',
          isImpliedArs: false,
          fetchedAt: new Date().toISOString(),
          source: `ccxt:${spec.id}`,
        };
      }

      if (symbol === 'USDT/USD' || symbol === 'USDC/USDT') {
        // USDC/USDT gives inverse parity (~1.000), USDT/USD gives direct USD price (~1.000)
        const usdtUsd = symbol === 'USDC/USDT' ? 1 / last : last;
        const impliedArs = referenceArsPerUsd ? usdtUsd * referenceArsPerUsd : null;
        return {
          exchangeId: spec.id,
          exchangeName: spec.name,
          symbol,
          bid,
          ask,
          last: usdtUsd,
          priceArs: impliedArs,
          priceUsd: usdtUsd,
          isFallbackExchange: spec.id !== 'binance',
          isImpliedArs: true,
          fetchedAt: new Date().toISOString(),
          source: `ccxt:${spec.id}`,
        };
      }
    } catch {
      // Try next symbol or next fallback exchange
    }
  }

  return null;
}

export async function fetchCcxtGlobalSpot(
  referenceArsPerUsd: number | null = null,
  forceFresh = false
): Promise<GlobalSpotSnapshot | null> {
  const now = Date.now();
  if (
    !forceFresh &&
    cachedGlobalSpot &&
    now - cachedGlobalSpot.fetchedAtMs < CCXT_CACHE_TTL_MS
  ) {
    if (
      cachedGlobalSpot.data.isImpliedArs &&
      referenceArsPerUsd &&
      cachedGlobalSpot.data.priceUsd
    ) {
      return {
        ...cachedGlobalSpot.data,
        priceArs: cachedGlobalSpot.data.priceUsd * referenceArsPerUsd,
      };
    }
    return cachedGlobalSpot.data;
  }

  if (inFlightGlobalSpot) {
    return inFlightGlobalSpot;
  }

  inFlightGlobalSpot = (async () => {
    const specs = createCcxtSpecs();
    for (const spec of specs) {
      const result = await tryExchangeSpot(spec, referenceArsPerUsd);
      if (result) {
        cachedGlobalSpot = { data: result, fetchedAtMs: Date.now() };
        return result;
      }
    }
    return cachedGlobalSpot?.data ?? null;
  })().finally(() => {
    inFlightGlobalSpot = null;
  });

  return inFlightGlobalSpot;
}

const STABLECOIN_CACHE_TTL_MS = 20_000;
const stablecoinCache: Partial<
  Record<'usdc' | 'dai', { data: CriptoYaApiResponse; fetchedAtMs: number }>
> = {};
const inFlightStablecoin: Partial<
  Record<'usdc' | 'dai', Promise<CriptoYaApiResponse | null>>
> = {};

export async function fetchCriptoYaStablecoin(
  coin: 'usdc' | 'dai',
  forceFresh = false
): Promise<CriptoYaApiResponse | null> {
  const now = Date.now();
  const cached = stablecoinCache[coin];
  if (!forceFresh && cached && now - cached.fetchedAtMs < STABLECOIN_CACHE_TTL_MS) {
    return cached.data;
  }

  if (inFlightStablecoin[coin]) {
    return inFlightStablecoin[coin] ?? null;
  }

  const url = `https://criptoya.com/api/${coin}/ars/1`;
  const req = (async () => {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ArbAR-Terminal/2.0',
        },
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        return stablecoinCache[coin]?.data ?? null;
      }
      const raw = (await response.json()) as CriptoYaApiResponse;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return stablecoinCache[coin]?.data ?? null;
      }
      stablecoinCache[coin] = { data: raw, fetchedAtMs: Date.now() };
      return raw;
    } catch {
      return stablecoinCache[coin]?.data ?? null;
    }
  })().finally(() => {
    delete inFlightStablecoin[coin];
  });

  inFlightStablecoin[coin] = req;
  return req;
}

