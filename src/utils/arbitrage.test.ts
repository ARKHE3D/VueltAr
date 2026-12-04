import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExecutionSteps,
  buildRealSpreadSeries,
  calculateBreakevenMetrics,
  calculateCuilCapacity,
  calculateRevealCharge,
  calculateRouteMetrics,
  calculateSplitCuilAllocation,
  computeArbitrageScan,
  computeChainArbitrageOpportunities,
  computeDollarArbitrageOpportunities,
  computeOperatorLevel,
  evaluateArgentinaMarketStatus,
  evaluateOptimalWindows,
  extractRefCodeFromText,
  formatDualCuilSummary,
  getCommissionTier,
  getDollarOpportunityAppLinks,
  getExchangeExecutionProfile,
  MAX_CUIL_TITULARES,
  parseCapitalInput,
  parseCriptoYaDolar,
  parseCriptoYaQuotes,
  resolvePaymentDestination,
  sanitizeWhatsappNumber,
  type CriptoYaApiResponse,
  type CriptoYaDolarApiResponse,
  type GlobalSpotSnapshot,
} from './arbitrage';
import { parseDolarApiEntries } from '../lib/marketData';
import { createMasterToken, verifyMasterToken } from '../lib/masterAuth';
import { decryptBotSecret, encryptBotSecret, maskSecret } from '../lib/tradingBot';

const SAMPLE_CRYPTOYA_RESPONSE: CriptoYaApiResponse = {
  binancep2p: { ask: 1740, totalAsk: 1740, bid: 1732, totalBid: 1732, time: 1796142000 },
  bybit: { ask: 1745, totalAsk: 1745, bid: 1744, totalBid: 1744, time: 1796142000 },
  lemoncashp2p: { ask: 1710, totalAsk: 1735, bid: 1705, totalBid: 1690, time: 1796142000 },
  huobip2p: { ask: 0, totalAsk: 0, bid: 1330, totalBid: 1330, time: 1796141400 },
  weexp2p: { ask: 1738, totalAsk: 1738, bid: 0, totalBid: 0, time: 1796141996 },
  broken: { ask: -10, totalAsk: 0, bid: 0, totalBid: 0, time: 0 },
};

test('parseCriptoYaQuotes filters zero and negative prices cleanly', () => {
  const quotes = parseCriptoYaQuotes(SAMPLE_CRYPTOYA_RESPONSE, 1796142010);
  const ids = quotes.map((q) => q.id);

  assert.equal(ids.includes('broken'), false);
  assert.equal(ids.includes('huobip2p'), true);
  assert.equal(ids.includes('weexp2p'), true);

  const huobi = quotes.find((q) => q.id === 'huobip2p');
  assert.equal(huobi?.hasBuyPrice, false);
  assert.equal(huobi?.hasSellPrice, true);

  const weex = quotes.find((q) => q.id === 'weexp2p');
  assert.equal(weex?.hasBuyPrice, true);
  assert.equal(weex?.hasSellPrice, false);
});

test('calculateRouteMetrics computes exact 1.1% fee deduction and net profit', () => {
  const quotes = parseCriptoYaQuotes(SAMPLE_CRYPTOYA_RESPONSE, 1796142010);
  const buy = quotes.find((q) => q.id === 'lemoncashp2p')!;
  const sell = quotes.find((q) => q.id === 'bybit')!;

  const route = calculateRouteMetrics(buy, sell, 500_000, 0.011, 'base');

  assert.equal(route.buyPrice, 1710);
  assert.equal(route.sellPrice, 1744);
  assert.equal(route.grossSpreadArs, 34);
  assert.ok(Math.abs(route.grossSpreadPct - ((34 / 1710) * 100)) < 1e-9);

  const expectedUsdt = 500_000 / 1710;
  const expectedGrossProceeds = expectedUsdt * 1744;
  const expectedFees = expectedGrossProceeds * 0.011;
  const expectedNetProceeds = expectedGrossProceeds - expectedFees;
  const expectedNetProfit = expectedNetProceeds - 500_000;

  assert.ok(Math.abs(route.usdtAmount - expectedUsdt) < 1e-9);
  assert.ok(Math.abs(route.estimatedFeesArs - expectedFees) < 1e-9);
  assert.ok(Math.abs(route.netProceedsArs - expectedNetProceeds) < 1e-9);
  assert.ok(Math.abs(route.netProfitArs - expectedNetProfit) < 1e-9);
  assert.equal(route.isProfitable, true);
  assert.equal(route.hasGatewayFeeWarning, false);
});

test('computeArbitrageScan finds best route and scales linearly with capital', () => {
  const scan500k = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 500_000, {
    nowSeconds: 1796142010,
    priceMode: 'base',
  });
  const scan1m = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 1_000_000, {
    nowSeconds: 1796142010,
    priceMode: 'base',
  });

  assert.equal(scan500k.lowestBuyExchange?.id, 'lemoncashp2p');
  assert.equal(scan500k.highestSellExchange?.id, 'bybit');
  assert.equal(scan500k.bestRoute?.buyExchangeId, 'lemoncashp2p');
  assert.equal(scan500k.bestRoute?.sellExchangeId, 'bybit');

  assert.ok(
    Math.abs((scan1m.bestRoute?.netProfitArs ?? 0) - (scan500k.bestRoute?.netProfitArs ?? 0) * 2) <
      1e-6
  );
  assert.equal(
    scan500k.routes.some((r) => r.buyExchangeId === r.sellExchangeId),
    false
  );
});

test('computeArbitrageScan handles totalAsk/totalBid mode and negative spreads', () => {
  const scanTotal = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 500_000, {
    nowSeconds: 1796142010,
    priceMode: 'total',
  });

  assert.equal(scanTotal.bestRoute?.buyExchangeId, 'lemoncashp2p');
  assert.equal(scanTotal.bestRoute?.buyPrice, 1735);
  assert.equal(scanTotal.bestRoute?.sellPrice, 1744);
  assert.equal(scanTotal.bestRoute?.isProfitable, false);
  assert.ok((scanTotal.bestRoute?.netProfitArs ?? 0) < 0);
});

test('parseCapitalInput supports Argentine thousand separators and rejects invalid values', () => {
  assert.equal(parseCapitalInput('500000'), 500000);
  assert.equal(parseCapitalInput('500.000'), 500000);
  assert.equal(parseCapitalInput('$ 1.250.000,50'), 1250000.5);
  assert.equal(parseCapitalInput(''), null);
  assert.equal(parseCapitalInput('0'), null);
  assert.equal(parseCapitalInput('-5000'), null);
  assert.equal(parseCapitalInput('abc'), null);
});

test('evaluateOptimalWindows identifies active and upcoming windows accurately', () => {
  const activeDate = new Date(2026, 11, 1, 11, 45, 0);
  const activeStatus = evaluateOptimalWindows(activeDate);
  assert.equal(activeStatus.activeWindow?.id, 'w1');

  const prepDate = new Date(2026, 11, 1, 15, 10, 0);
  const prepStatus = evaluateOptimalWindows(prepDate);
  assert.equal(prepStatus.activeWindow, null);
  assert.equal(prepStatus.nextWindow?.id, 'w2');
  assert.equal(prepStatus.nextWindow?.diffMins, 20);
});

test('calculateCuilCapacity and buildExecutionSteps compute multi-cuil rounds and real exchange steps', () => {
  const cap = calculateCuilCapacity(
    [
      { id: 'c1', name: 'Titular 1', used: 500_000, limit: 2_500_000 },
      { id: 'c2', name: 'Titular 2', used: 0, limit: 2_500_000 },
    ],
    500_000
  );
  assert.equal(cap.remainingCupo, 4_500_000);
  assert.equal(cap.safeRounds, 9);
  assert.equal(cap.titularesCount, 2);

  const scan = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 500_000);
  const steps = buildExecutionSteps(scan.bestRoute!, 500_000);
  assert.equal(steps.length, 5);
  assert.ok(steps[0].includes('Lemon Cash'));
  assert.ok(steps[2].includes('Bybit'));
  assert.ok(steps[3].includes('Bybit'));
});

test('getCommissionTier returns 12%, 10%, and 8% based on capital brackets', () => {
  assert.equal(getCommissionTier(100_000).ratePct, 12);
  assert.equal(getCommissionTier(499_999).ratePct, 12);
  assert.equal(getCommissionTier(500_000).ratePct, 10);
  assert.equal(getCommissionTier(1_499_999).ratePct, 10);
  assert.equal(getCommissionTier(1_500_000).ratePct, 8);
  assert.equal(getCommissionTier(3_000_000).ratePct, 8);
});

test('calculateRevealCharge enforces Pro Pass, free trial, referral bonus, anti-evasion, 12/10/8% net-profit fees, 4th-round lock, and ADMIN bypass', () => {
  // 1) Clean free trial
  const trial = calculateRevealCharge({
    netProfitArs: 15_000,
    capitalArs: 500_000,
    freeTrialUsed: false,
    trialBypassBlocked: false,
    unpaidRevealsCount: 0,
    role: 'OPERADOR',
  });
  assert.equal(trial.allowed, true);
  assert.equal(trial.isTrial, true);
  assert.equal(trial.feeAmountArs, 0);

  // 2) Active Pro Pass -> $0 and bypasses unpaid lock
  const proPass = calculateRevealCharge({
    netProfitArs: 25_000,
    capitalArs: 500_000,
    freeTrialUsed: true,
    trialBypassBlocked: true,
    unpaidRevealsCount: 3,
    role: 'OPERADOR',
    hasActiveProPass: true,
  });
  assert.equal(proPass.allowed, true);
  assert.equal(proPass.code, 'PRO_PASS');
  assert.equal(proPass.feeAmountArs, 0);

  // 3) Referral bonus credit -> $0 when not locked
  const refBonus = calculateRevealCharge({
    netProfitArs: 18_000,
    capitalArs: 500_000,
    freeTrialUsed: true,
    trialBypassBlocked: false,
    unpaidRevealsCount: 1,
    role: 'OPERADOR',
    referralBonusReveals: 2,
  });
  assert.equal(refBonus.allowed, true);
  assert.equal(refBonus.code, 'REFERRAL_BONUS');
  assert.equal(refBonus.feeAmountArs, 0);

  // 4) Device fingerprint evasion blocked -> charges immediately (12% on net) even if freeTrialUsed was false
  const evasion = calculateRevealCharge({
    netProfitArs: 10_000,
    capitalArs: 200_000,
    freeTrialUsed: false,
    trialBypassBlocked: true,
    unpaidRevealsCount: 0,
    role: 'OPERADOR',
  });
  assert.equal(evasion.allowed, true);
  assert.equal(evasion.isTrial, false);
  assert.equal(evasion.feeRatePct, 12);
  assert.equal(evasion.feeAmountArs, 1_200);

  // 5) Mid capital tier (10% on net)
  const midTier = calculateRevealCharge({
    netProfitArs: 20_000,
    capitalArs: 500_000,
    freeTrialUsed: true,
    trialBypassBlocked: false,
    unpaidRevealsCount: 2,
    role: 'OPERADOR',
  });
  assert.equal(midTier.allowed, true);
  assert.equal(midTier.feeRatePct, 10);
  assert.equal(midTier.feeAmountArs, 2_000);

  // 6) High capital tier (8% on net)
  const highTier = calculateRevealCharge({
    netProfitArs: 40_000,
    capitalArs: 1_500_000,
    freeTrialUsed: true,
    trialBypassBlocked: false,
    unpaidRevealsCount: 1,
    role: 'OPERADOR',
  });
  assert.equal(highTier.allowed, true);
  assert.equal(highTier.feeRatePct, 8);
  assert.equal(highTier.feeAmountArs, 3_200);

  // 7) 4th round (3/3 unpaid) triggers PAYMENT_REQUIRED
  const blocked = calculateRevealCharge({
    netProfitArs: 20_000,
    capitalArs: 500_000,
    freeTrialUsed: true,
    trialBypassBlocked: false,
    unpaidRevealsCount: 3,
    role: 'OPERADOR',
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, 'PAYMENT_REQUIRED');

  // 8) ADMIN role bypasses lock and charges $0
  const admin = calculateRevealCharge({
    netProfitArs: 20_000,
    capitalArs: 500_000,
    freeTrialUsed: true,
    trialBypassBlocked: true,
    unpaidRevealsCount: 5,
    role: 'ADMIN',
  });
  assert.equal(admin.allowed, true);
  assert.equal(admin.code, 'ADMIN_BYPASS');
  assert.equal(admin.feeAmountArs, 0);
});

test('sanitizeWhatsappNumber and extractRefCodeFromText handle valid and invalid inputs', () => {
  assert.equal(sanitizeWhatsappNumber('+54 9 11 5555-8929'), '5491155558929');
  assert.equal(sanitizeWhatsappNumber('123'), null);
  assert.equal(extractRefCodeFromText('Transferencia Ref: vuelta-8929 pagada'), 'VUELTA-8929');
  assert.equal(extractRefCodeFromText('Transferencia Ref: radar-8929 pagada'), 'RADAR-8929');
  assert.equal(extractRefCodeFromText('Sin código'), null);
});

test('parseCriptoYaDolar and computeDollarArbitrageOpportunities rank real Dollar and MEP spreads', () => {
  const sampleDolar: CriptoYaDolarApiResponse = {
    mayorista: { price: 1617 },
    oficial: { price: 1640, ask: 1640, bid: 1590 },
    tarjeta: { price: 2132 },
    blue: { ask: 1665, bid: 1645 },
    cripto: { usdt: { ask: 1741, bid: 1732 } },
    mep: { al30: { ci: { price: 1655 }, '24hs': { price: 1660 } } },
    ccl: { al30: { ci: { price: 1750 }, '24hs': { price: 1752 } } },
  };

  const parsed = parseCriptoYaDolar(sampleDolar, '2026-12-01T12:00:00.000Z');
  assert.equal(parsed.oficialAsk, 1640);
  assert.equal(parsed.mepAl30Ci, 1655);
  assert.equal(parsed.cclAl30Ci, 1750);
  assert.equal(parsed.blueBid, 1645);

  const usdtScan = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 500_000);
  const opps = computeDollarArbitrageOpportunities(parsed, usdtScan, 500_000);

  assert.ok(opps.length >= 4);
  // Best opportunity is Oficial (1640) -> Bybit USDT (1744)
  assert.equal(opps[0].id, 'dolar_oficial__usdt');
  assert.equal(opps[0].requiredCuilRole, 'dolar');
  assert.equal(opps[0].isProfitable, true);
  assert.ok(opps[0].netProfitArs > 0);

  // Sorted descending by netSpreadPct
  for (let i = 1; i < opps.length; i++) {
    assert.ok(opps[i - 1].netSpreadPct >= opps[i].netSpreadPct);
  }
});

test('calculateSplitCuilAllocation validates separate CUILs for Dolar Oficial and Dolar MEP', () => {
  const singleOnly = calculateSplitCuilAllocation(
    [{ id: 'c1', name: 'Titular 1', used: 0, limit: 2_500_000, trackRole: 'dolar' }],
    500_000
  );
  assert.equal(singleOnly.hasDedicatedDolar, true);
  assert.equal(singleOnly.hasDedicatedMep, false);
  assert.equal(singleOnly.isProperlySeparated, false);

  const separated = calculateSplitCuilAllocation(
    [
      { id: 'c1', name: 'Karina', used: 500_000, limit: 2_500_000, trackRole: 'dolar' },
      { id: 'c2', name: 'Socio MEP', used: 0, limit: 2_500_000, trackRole: 'mep' },
    ],
    500_000
  );
  assert.equal(separated.isProperlySeparated, true);
  assert.equal(separated.dolarRemainingCupo, 2_000_000);
  assert.equal(separated.mepRemainingCupo, 2_500_000);
  assert.equal(separated.combinedRounds, 9);
});

test('routes sort strictly by netProfitArs desc, sparkline uses real data, and dual CUIL summary formats clearly', () => {
  const scan = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 500_000);
  for (let i = 1; i < scan.routes.length; i++) {
    assert.ok(scan.routes[i - 1].netProfitArs >= scan.routes[i].netProfitArs);
  }

  const series = buildRealSpreadSeries({
    buyAsk: 1710,
    buyTotalAsk: 1735,
    sellBid: 1744,
    sellTotalBid: 1738,
  });
  assert.equal(series.length, 4);
  assert.ok(series[3] > series[0]);

  const liveSeries = buildRealSpreadSeries({
    buyAsk: 1710,
    buyTotalAsk: 1735,
    sellBid: 1744,
    sellTotalBid: 1738,
    liveHistory: [0.4, 0.7, 0.9, 1.1],
  });
  assert.deepEqual(liveSeries, [0.4, 0.7, 0.9, 1.1]);

  assert.equal(MAX_CUIL_TITULARES, 3);
  assert.equal(
    formatDualCuilSummary({
      buyLegLabel: 'MEP',
      sellLegLabel: 'USDT',
      buyCuilName: 'Titular A',
      sellCuilName: 'Titular B',
    }),
    'Compra MEP: Titular A | Venta USDT: Titular B'
  );
});

test('evaluateArgentinaMarketStatus enforces dynamic themes, MEP weekend/holiday locks, and >1.5% surge override', () => {
  // Argentina is UTC-3 (no DST). 2026-12-01 is Tuesday.
  const bankingDate = new Date('2026-12-01T15:00:00.000Z'); // 12:00 AR
  const banking = evaluateArgentinaMarketStatus(bankingDate, 0.8);
  assert.equal(banking.themeKey, 'banking');
  assert.equal(banking.accentHex, '#00D1FF');
  assert.equal(banking.isMepOpen, true);
  assert.equal(banking.pillLabel, '🟢 Mercado Abierto');

  const p2pPeakDate = new Date('2026-12-02T00:30:00.000Z'); // 21:30 AR Tue
  const p2pPeak = evaluateArgentinaMarketStatus(p2pPeakDate, 1.1);
  assert.equal(p2pPeak.themeKey, 'p2p_peak');
  assert.equal(p2pPeak.accentHex, '#FCD535');

  const transitionDate = new Date('2026-12-01T19:00:00.000Z'); // 16:00 AR Tue
  const transition = evaluateArgentinaMarketStatus(transitionDate, 0.6);
  assert.equal(transition.themeKey, 'transition');
  assert.equal(transition.accentHex, '#0ECB81');

  const nightDate = new Date('2026-12-01T06:00:00.000Z'); // 03:00 AR Tue
  const night = evaluateArgentinaMarketStatus(nightDate, 0.5);
  assert.equal(night.themeKey, 'night');
  assert.equal(night.accentHex, '#8B5CF6');
  assert.equal(night.pillLabel, '🌙 Modo Madrugada');

  // 2026-12-05 is Saturday
  const weekendDate = new Date('2026-12-05T15:00:00.000Z'); // 12:00 AR Sat
  const weekend = evaluateArgentinaMarketStatus(weekendDate, 0.9);
  assert.equal(weekend.isWeekend, true);
  assert.equal(weekend.isMepOpen, false);
  assert.equal(weekend.themeKey, 'night');
  assert.equal(weekend.accentHex, '#8B5CF6');

  // 2026-12-25 is Friday (Navidad holiday in Argentina)
  const holidayDate = new Date('2026-12-25T15:00:00.000Z'); // 12:00 AR
  const holiday = evaluateArgentinaMarketStatus(holidayDate, 0.4);
  assert.equal(holiday.isHoliday, true);
  assert.equal(holiday.isMepOpen, false);

  // Surge override (> 1.5% forces Neon Yellow regardless of hour)
  const surge = evaluateArgentinaMarketStatus(bankingDate, 1.85);
  assert.equal(surge.themeKey, 'surge');
  assert.equal(surge.accentHex, '#FCD535');
  assert.equal(surge.isSurgeOverride, true);
  assert.equal(surge.pillLabel, '🔥 Oportunidad Detectada');
});

test('computeOperatorLevel maps XP tiers to Levels 1, 2, and 3 with distinct accents', () => {
  const l1 = computeOperatorLevel(0);
  assert.equal(l1.level, 1);
  assert.equal(l1.accentHex, '#FCD535');

  const l2 = computeOperatorLevel(5);
  assert.equal(l2.level, 2);
  assert.equal(l2.accentHex, '#00D1FF');

  const l3 = computeOperatorLevel(15);
  assert.equal(l3.level, 3);
  assert.equal(l3.accentHex, '#0ECB81');
});

test('parseDolarApiEntries and computeDollarArbitrageOpportunities build DolarAPI MEP/Blue and CCXT global routes with parking locks', () => {
  const fiat = parseDolarApiEntries([
    { moneda: 'USD', casa: 'oficial', nombre: 'Oficial', compra: 1580, venta: 1620 },
    { moneda: 'USD', casa: 'blue', nombre: 'Blue', compra: 1680, venta: 1700 },
    { moneda: 'USD', casa: 'bolsa', nombre: 'Bolsa', compra: 1645, venta: 1650 },
    { moneda: 'USD', casa: 'contadoconliqui', nombre: 'Contado con liquidación', compra: 1720, venta: 1735 },
  ]);

  assert.equal(fiat.oficial.venta, 1620);
  assert.equal(fiat.blue.compra, 1680);
  assert.equal(fiat.mep.venta, 1650);
  assert.equal(fiat.ccl.venta, 1735);

  const usdtScan = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 500_000);
  const globalSpot: GlobalSpotSnapshot = {
    exchangeId: 'binance',
    exchangeName: 'Binance Spot',
    symbol: 'USDT/ARS',
    bid: 1715,
    ask: 1718,
    last: 1716,
    priceArs: 1716,
    priceUsd: 1,
    isFallbackExchange: false,
    isImpliedArs: false,
    fetchedAt: '2026-12-01T15:00:00.000Z',
    source: 'ccxt:binance',
  };

  const weekendStatus = evaluateArgentinaMarketStatus(new Date('2026-12-05T15:00:00.000Z'), 0.5);
  const weekendOpps = computeDollarArbitrageOpportunities(fiat.snapshot, usdtScan, 500_000, {
    globalSpot,
    marketStatus: weekendStatus,
  });

  const mepToUsdt = weekendOpps.find((o) => o.id === 'dolar_mep__usdt');
  assert.ok(mepToUsdt);
  assert.equal(mepToUsdt.usesMep, true);
  assert.equal(mepToUsdt.parkingBadge, '⏳ Espera legal: 1 día hábil');
  assert.equal(mepToUsdt.isDisabled, true);

  const usdtToBlue = weekendOpps.find((o) => o.id === 'usdt_criptoya__dolar_blue');
  assert.ok(usdtToBlue);
  assert.equal(usdtToBlue.usesMep, false);
  assert.equal(usdtToBlue.isDisabled, false);

  const ccxtOpp = weekendOpps.find(
    (o) => o.id === 'ccxt_global__criptoya_local' || o.id === 'criptoya_local__ccxt_global'
  );
  assert.ok(ccxtOpp);
  assert.equal(ccxtOpp.isDisabled, false);
});

test('computeChainArbitrageOpportunities crosses USDT/USDC/DAI, deducts 1.35% fees, rejects outliers, and builds 5 clear steps', () => {
  const now = 1796142010;
  const usdtRaw: CriptoYaApiResponse = {
    fiwind: { ask: 1700, totalAsk: 1700, bid: 1690, totalBid: 1690, time: now },
    binancep2p: { ask: 1720, totalAsk: 1720, bid: 1715, totalBid: 1715, time: now },
  };
  const usdcRaw: CriptoYaApiResponse = {
    lemoncash: { ask: 1730, totalAsk: 1730, bid: 1765, totalBid: 1765, time: now },
    fiwind: { ask: 1715, totalAsk: 1715, bid: 1745, totalBid: 1745, time: now },
    broken_outlier: { ask: 500, totalAsk: 500, bid: 3500, totalBid: 3500, time: now },
  };
  const daiRaw: CriptoYaApiResponse = {
    belo: { ask: 1705, totalAsk: 1705, bid: 1740, totalBid: 1740, time: now },
  };

  const chains = computeChainArbitrageOpportunities(
    { USDT: usdtRaw, USDC: usdcRaw, DAI: daiRaw },
    500_000,
    { nowSeconds: now, priceMode: 'base' }
  );

  assert.ok(chains.length >= 3);
  // Broken outlier should be rejected
  assert.equal(
    chains.some((c) => c.buyExchangeId === 'broken_outlier' || c.sellExchangeId === 'broken_outlier'),
    false
  );
  // Top chain should be USDT (Fiwind 1700) -> USDC (Lemon Cash 1765)
  assert.equal(chains[0].buyCoin, 'USDT');
  assert.equal(chains[0].sellCoin, 'USDC');
  assert.equal(chains[0].buyExchangeId, 'fiwind');
  assert.equal(chains[0].sellExchangeId, 'lemoncash');
  assert.equal(chains[0].feeRatePct, 1.35);
  assert.equal(chains[0].isProfitable, true);
  assert.equal(chains[0].steps.length, 5);

  const expectedCoins = 500_000 / 1700;
  const expectedNetProceeds = expectedCoins * 1765 * (1 - 0.0135);
  const expectedNetProfit = expectedNetProceeds - 500_000;
  assert.ok(Math.abs(chains[0].netProfitArs - expectedNetProfit) < 1e-6);

  // Same-platform swap chain should be detected cleanly
  const sameAppChain = chains.find(
    (c) => c.buyExchangeId === 'fiwind' && c.sellExchangeId === 'fiwind' && c.buyCoin === 'USDT' && c.sellCoin === 'USDC'
  );
  assert.ok(sameAppChain);
  assert.equal(sameAppChain.samePlatformSwap, true);

  // Strictly sorted descending by netProfitArs
  for (let i = 1; i < chains.length; i++) {
    assert.ok(chains[i - 1].netProfitArs >= chains[i].netProfitArs);
  }
});

test('resolvePaymentDestination routes to Mercado Pago seba.digital below limit and auto-switches to Lemon Sebas.digital once reached', () => {
  const underLimit = resolvePaymentDestination({
    mpMonthlyCollectedArs: 250_000,
    mpMonthlyLimitArs: 500_000,
    forceLemon: false,
  });
  assert.equal(underLimit.activeChannel, 'MERCADOPAGO');
  assert.equal(underLimit.alias, 'seba.digital');
  assert.equal(underLimit.platformName, 'Mercado Pago');
  assert.equal(underLimit.switchedToLemon, false);
  assert.equal(underLimit.mpUsagePct, 50);

  const atLimit = resolvePaymentDestination({
    mpMonthlyCollectedArs: 500_000,
    mpMonthlyLimitArs: 500_000,
    forceLemon: false,
  });
  assert.equal(atLimit.activeChannel, 'LEMON');
  assert.equal(atLimit.alias, 'Sebas.digital');
  assert.equal(atLimit.platformName, 'Lemon Cash');
  assert.equal(atLimit.switchedToLemon, true);
  assert.equal(atLimit.mpUsagePct, 100);

  const manualLemon = resolvePaymentDestination({
    mpMonthlyCollectedArs: 10_000,
    mpMonthlyLimitArs: 500_000,
    forceLemon: true,
  });
  assert.equal(manualLemon.activeChannel, 'LEMON');
  assert.equal(manualLemon.alias, 'Sebas.digital');
  assert.equal(manualLemon.switchedToLemon, true);
});

test('calculateBreakevenMetrics and getExchangeExecutionProfile compute exact no-loss floor and speed semaphore', () => {
  const b = calculateBreakevenMetrics(1700, 1745, 0.011);
  // 1700 / (1 - 0.011) = 1718.9079878...
  assert.ok(Math.abs(b.breakevenSellPrice - 1700 / 0.989) < 1e-6);
  assert.ok(b.safetyMarginArs > 26);
  assert.equal(b.isTightMargin, false);

  const tight = calculateBreakevenMetrics(1700, 1721, 0.011);
  assert.equal(tight.isTightMargin, true);

  const fiwind = getExchangeExecutionProfile('fiwind');
  assert.equal(fiwind.speedTier, 'fast');
  assert.equal(fiwind.appUrl, 'https://app.fiwind.io/');

  const ripio = getExchangeExecutionProfile('ripio');
  assert.equal(ripio.speedTier, 'medium');

  const unknownEx = getExchangeExecutionProfile('exchange_raro_xyz', 'Raro');
  assert.equal(unknownEx.speedTier, 'slow');
});

test('createMasterToken and verifyMasterToken validate authentic tokens and reject tampered or non-admin tokens', () => {
  const issued = createMasterToken('HiSebastian@gmail.com');
  assert.ok(issued.token.startsWith('mstr.'));

  const verified = verifyMasterToken(issued.token);
  assert.ok(verified);
  assert.equal(verified.email, 'hisebastian@gmail.com');
  assert.equal(verified.role, 'ADMIN');

  // Tampered signature must fail
  const tampered = `${issued.token.slice(0, -4)}AAAA`;
  assert.equal(verifyMasterToken(tampered), null);

  // Non-admin email token must fail even if signed
  const outsider = createMasterToken('otro@gmail.com');
  assert.equal(verifyMasterToken(outsider.token), null);
});

test('encryptBotSecret, decryptBotSecret, and maskSecret round-trip and reject tampered ciphertext', () => {
  const original = 'sk_live_clave_secreta_998877';
  const encrypted = encryptBotSecret(original);
  assert.ok(encrypted.startsWith('v1:'));
  assert.notEqual(encrypted, original);

  const decrypted = decryptBotSecret(encrypted);
  assert.equal(decrypted, original);

  assert.equal(maskSecret(original), '••••8877');
  assert.equal(maskSecret('abc'), '••••');

  // Tampered auth tag must throw
  const parts = encrypted.split(':');
  parts[2] = '0'.repeat(parts[2].length);
  assert.throws(() => decryptBotSecret(parts.join(':')));
});

test('getExchangeExecutionProfile and getDollarOpportunityAppLinks provide direct official https links for wallets and dollar routes', () => {
  for (const id of ['fiwind', 'lemoncash', 'belo', 'binancep2p', 'bybit', 'astropay', 'wallbit', 'takenos', 'cocoscrypto', 'mexc', 'eldoradop2p']) {
    const p = getExchangeExecutionProfile(id);
    assert.ok(p.appUrl.startsWith('https://'));
    assert.notEqual(p.appUrl, 'https://criptoya.com/');
  }

  const sampleDolar: CriptoYaDolarApiResponse = {
    oficial: { price: 1640, ask: 1640, bid: 1590 },
    blue: { ask: 1665, bid: 1645 },
    cripto: { usdt: { ask: 1741, bid: 1732 } },
    mep: { al30: { ci: { price: 1655 }, '24hs': { price: 1660 } } },
    ccl: { al30: { ci: { price: 1750 }, '24hs': { price: 1752 } } },
  };
  const parsed = parseCriptoYaDolar(sampleDolar);
  const scan = computeArbitrageScan(SAMPLE_CRYPTOYA_RESPONSE, 500_000);
  const opps = computeDollarArbitrageOpportunities(parsed, scan, 500_000);
  for (const opp of opps) {
    const links = getDollarOpportunityAppLinks(opp);
    assert.ok(links.buyLinks.length >= 1);
    assert.ok(links.sellLinks.length >= 1);
    assert.ok(links.buyLinks.every((l) => l.url.startsWith('https://')));
    assert.ok(links.sellLinks.every((l) => l.url.startsWith('https://')));
  }
});



