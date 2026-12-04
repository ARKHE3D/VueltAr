import { useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  Lock,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import {
  buildExecutionSteps,
  buildRealSpreadSeries,
  calculateBreakevenMetrics,
  ESTIMATED_FEE_RATE,
  formatArs,
  formatSignedArs,
  formatSignedPct,
  formatUsdt,
  getExchangeExecutionProfile,
  type ArbitrageRoute,
  type CuilProfile,
  type ExchangeQuote,
  type ExchangeSpeedTier,
} from '../utils/arbitrage';
import { speakArgentineWarning } from '../utils/audioAlert';
import { PodiumBadge } from './PodiumBadge';
import { Sparkline } from './Sparkline';
import { DualCuilSelector, type RouteCuilAssignment } from './DualCuilSelector';

interface RankedRoutesListProps {
  routes: ArbitrageRoute[];
  quotesById: Record<string, ExchangeQuote>;
  spreadHistoryMap: Record<string, number[]>;
  capitalArs: number;
  safeRounds: number;
  titularesCount: number;
  cuilProfiles: CuilProfile[];
  cuilAssignments: Record<string, RouteCuilAssignment>;
  onChangeCuilAssignment: (routeId: string, next: RouteCuilAssignment) => void;
  revealedRoutes: Record<string, string[]>;
  isAdmin: boolean;
  revealingRouteId: string | null;
  savingOperationRouteId: string | null;
  revealActionLabel: string;
  onRevealRoute: (route: ArbitrageRoute) => void;
  onRegisterOperation: (route: ArbitrageRoute, isRevealed: boolean) => void;
  onCompleteRound: (route: ArbitrageRoute, elapsedSec: number) => void;
  onToast?: (msg: string) => void;
}

const INITIAL_VISIBLE_COUNT = 8;

function speedTierTextClass(tier: ExchangeSpeedTier): string {
  if (tier === 'fast') return 'text-[#0ECB81]';
  if (tier === 'medium') return 'text-[#FCD535]';
  return 'text-[#F6465D]';
}

function splitStepHeading(step: string): { heading: string | null; body: string } {
  const idx = step.indexOf(': ');
  if (idx > 0 && idx <= 68) {
    return {
      heading: step.slice(0, idx),
      body: step.slice(idx + 2),
    };
  }
  return { heading: null, body: step };
}

export function RankedRoutesList({
  routes,
  quotesById,
  spreadHistoryMap,
  capitalArs,
  safeRounds,
  cuilProfiles,
  cuilAssignments,
  onChangeCuilAssignment,
  revealedRoutes,
  isAdmin,
  revealingRouteId,
  savingOperationRouteId,
  revealActionLabel,
  onRevealRoute,
  onRegisterOperation,
  onCompleteRound,
  onToast,
}: RankedRoutesListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openedAtMap, setOpenedAtMap] = useState<Record<string, number>>({});
  const [checkedStepsMap, setCheckedStepsMap] = useState<Record<string, boolean[]>>({});
  const [showAll, setShowAll] = useState(false);

  const profitableRoutes = routes.filter((r) => r.isProfitable && r.netProfitArs > 0);
  const estRounds = Math.min(8, Math.max(1, safeRounds));
  const visibleRoutes = showAll
    ? profitableRoutes
    : profitableRoutes.slice(0, INITIAL_VISIBLE_COUNT);
  const hiddenCount = Math.max(0, profitableRoutes.length - visibleRoutes.length);

  const copyAmountQuietly = async (rawValue: string, label: string) => {
    try {
      await navigator.clipboard.writeText(rawValue);
      onToast?.(`${label} copiado. Abrí la app y pegalo.`);
    } catch {
      onToast?.(`Monto listo: ${label}`);
    }
  };

  const toggleExpand = (route: ArbitrageRoute) => {
    setExpandedId((prev) => {
      if (prev !== route.id) {
        setOpenedAtMap((m) => (m[route.id] ? m : { ...m, [route.id]: Date.now() }));
        const buyProfile = getExchangeExecutionProfile(route.buyExchangeId, route.buyExchangeName);
        const sellProfile = getExchangeExecutionProfile(
          route.sellExchangeId,
          route.sellExchangeName
        );
        const breakeven = calculateBreakevenMetrics(
          route.buyPrice,
          route.sellPrice,
          ESTIMATED_FEE_RATE
        );

        if (buyProfile.speedTier === 'slow' || sellProfile.speedTier === 'slow') {
          speakArgentineWarning(
            `¡Ojo che! Una de estas plataformas tiene liquidez más lenta. Chequeá que haya comprador antes de transferir.`,
            { tone: 'warning', dedupeKey: `slow-route-${route.id}` }
          );
        } else if (breakeven.isTightMargin) {
          speakArgentineWarning(
            `Atención che: el margen es finito. Tu piso para no perder es ${Math.ceil(breakeven.breakevenSellPrice).toLocaleString('es-AR')} pesos. No vendas abajo de eso.`,
            { tone: 'warning', dedupeKey: `tight-breakeven-${route.id}` }
          );
        }
        return route.id;
      }
      return null;
    });
  };

  const toggleStep = (routeId: string, idx: number, totalSteps: number) => {
    setCheckedStepsMap((prev) => {
      const current = Array.from({ length: totalSteps }, (_, i) => Boolean(prev[routeId]?.[i]));
      current[idx] = !current[idx];
      return {
        ...prev,
        [routeId]: current,
      };
    });
  };

  const handleFinish = (route: ArbitrageRoute, totalSteps: number) => {
    const started = openedAtMap[route.id] ?? Date.now();
    const elapsedSec = Math.max(1, Math.round((Date.now() - started) / 1000));
    onCompleteRound(route, elapsedSec);
    setCheckedStepsMap((prev) => ({
      ...prev,
      [route.id]: Array.from({ length: totalSteps }, () => false),
    }));
  };

  return (
    <div data-testid="routes-list" className="space-y-2.5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {visibleRoutes.map((route, idx) => {
          const rank = idx + 1;
          const isPositive = route.isProfitable;
          const isTop3 = rank <= 3 && isPositive;
          const isRevealed = isAdmin || Boolean(revealedRoutes[route.id]);
          const isRevealing = revealingRouteId === route.id;
          const isSaving = savingOperationRouteId === route.id;
          const isExpanded = expandedId === route.id && isRevealed;
          const totalRoundsProfit = route.netProfitArs * estRounds;

          const buyProfile = getExchangeExecutionProfile(route.buyExchangeId, route.buyExchangeName);
          const sellProfile = getExchangeExecutionProfile(
            route.sellExchangeId,
            route.sellExchangeName
          );
          const worstSpeedTier: ExchangeSpeedTier =
            buyProfile.speedTier === 'slow' || sellProfile.speedTier === 'slow'
              ? 'slow'
              : buyProfile.speedTier === 'medium' || sellProfile.speedTier === 'medium'
              ? 'medium'
              : 'fast';
          const routeSpeedSummary =
            worstSpeedTier === 'fast'
              ? 'Liquidez rápida'
              : worstSpeedTier === 'medium'
              ? 'Velocidad media'
              : 'Liquidez lenta · Revisar';

          const breakeven = calculateBreakevenMetrics(
            route.buyPrice,
            route.sellPrice,
            ESTIMATED_FEE_RATE
          );

          const buyQuote = quotesById[route.buyExchangeId];
          const sellQuote = quotesById[route.sellExchangeId];
          const sparkValues = buildRealSpreadSeries({
            buyAsk: buyQuote?.ask ?? route.buyPrice,
            buyTotalAsk: route.buyTotalAsk,
            sellBid: sellQuote?.bid ?? route.sellPrice,
            sellTotalBid: route.sellTotalBid,
            liveHistory: spreadHistoryMap[route.id],
          });

          const steps = isRevealed
            ? revealedRoutes[route.id]?.length
              ? revealedRoutes[route.id]
              : buildExecutionSteps(route, capitalArs)
            : [];
          const checked = Array.from(
            { length: steps.length },
            (_, i) => Boolean(checkedStepsMap[route.id]?.[i])
          );

          const copyCapitalRaw = String(Math.round(capitalArs));
          const copyUsdtRaw = route.usdtAmount.toFixed(2);

          return (
            <article
              key={route.id}
              data-top3={isTop3 ? 'true' : 'false'}
              className={`rounded-xl border p-3.5 sm:p-4 space-y-3 transition-all duration-300 bg-[#1E2329] ${
                isTop3 ? 'top3-glow' : 'border-[#2B3139] hover:border-[#474D57]'
              }`}
            >
              {/* Primary Eye-Lock Row: Rank + Route Title + Big Net Profit */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="pt-0.5 shrink-0">
                    <PodiumBadge rank={rank} />
                  </div>

                  <div className="min-w-0 space-y-1">
                    {isRevealed ? (
                      <h3 className="text-base font-extrabold text-[#EAECEF] leading-snug flex flex-wrap items-center gap-1.5">
                        <span>{route.buyExchangeName}</span>
                        <ArrowRight
                          className="w-4 h-4 theme-accent-text shrink-0"
                          aria-hidden="true"
                        />
                        <span>{route.sellExchangeName}</span>
                      </h3>
                    ) : (
                      <h3 className="text-base font-extrabold text-[#EAECEF] leading-snug flex items-center gap-1.5">
                        <Lock
                          className="w-4 h-4 theme-accent-text shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {route.buyCategoryLabel} → {route.sellCategoryLabel}
                        </span>
                      </h3>
                    )}

                    {isRevealed ? (
                      <div className="text-xs sm:text-sm font-mono tabular-nums text-[#B7BDC6]">
                        Compra {formatArs(route.buyPrice, 2)} · Venta {formatArs(route.sellPrice, 2)}
                      </div>
                    ) : (
                      <div className="text-xs sm:text-sm font-mono tabular-nums text-[#9CA3AF]">
                        {estRounds}v est.:{' '}
                        <span className="text-[#FCD535] font-bold">
                          {formatSignedArs(totalRoundsProfit)}
                        </span>
                      </div>
                    )}

                    {/* Clean unboxed liquidity & breakeven metadata */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className={`font-bold ${speedTierTextClass(worstSpeedTier)}`}>
                        {routeSpeedSummary}
                      </span>
                      {isRevealed && (
                        <>
                          <span className="text-[#5E6673]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums text-[#B7BDC6]">
                            Piso venta: {formatArs(breakeven.breakevenSellPrice, 2)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Big Profit Anchor */}
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div
                    className={`text-xl sm:text-2xl font-extrabold leading-none tracking-tight ${
                      isPositive ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                    }`}
                  >
                    {formatSignedArs(route.netProfitArs)}
                  </div>
                  <div className="mt-1 flex items-center justify-end gap-2">
                    <span className="hidden sm:inline-block">
                      <Sparkline values={sparkValues} positive={isPositive} />
                    </span>
                    <span
                      className={`text-sm font-extrabold ${
                        isPositive ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                      }`}
                    >
                      {formatSignedPct(route.netSpreadPct)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Multi-CUIL selector (auto-appears only when operator configured 2+ titulares) */}
              <DualCuilSelector
                routeId={route.id}
                buyLegLabel={isRevealed ? route.buyExchangeName : 'USDT'}
                sellLegLabel={isRevealed ? route.sellExchangeName : 'USDT'}
                cuilProfiles={cuilProfiles}
                assignment={cuilAssignments[route.id]}
                onChange={onChangeCuilAssignment}
              />

              {/* Accesos directos para verificar precios y operar rápido */}
              {isRevealed && (
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={buyProfile.appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      void copyAmountQuietly(copyCapitalRaw, formatArs(capitalArs))
                    }
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#0ECB81]/12 hover:bg-[#0ECB81]/22 border border-[#0ECB81]/40 text-xs font-extrabold text-[#0ECB81] transition-colors"
                  >
                    <span className="truncate">Comprar · {buyProfile.appShortName}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                  <a
                    href={sellProfile.appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      void copyAmountQuietly(copyUsdtRaw, `${copyUsdtRaw} USDT`)
                    }
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#00D1FF]/12 hover:bg-[#00D1FF]/22 border border-[#00D1FF]/40 text-xs font-extrabold text-[#00D1FF] transition-colors"
                  >
                    <span className="truncate">Vender · {sellProfile.appShortName}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              )}

              {/* Thumb-Friendly Full-Width Action Bar */}
              <div className="grid grid-cols-2 gap-2">
                {!isRevealed ? (
                  <button
                    type="button"
                    disabled={isRevealing}
                    onClick={() => {
                      setOpenedAtMap((m) => ({ ...m, [route.id]: Date.now() }));
                      setExpandedId(route.id);
                      onRevealRoute(route);
                    }}
                    title={revealActionLabel}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl disabled:opacity-60 font-extrabold text-sm theme-accent-btn"
                  >
                    <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isRevealing ? 'Destapando...' : 'Destapar'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleExpand(route)}
                    aria-expanded={isExpanded}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] border border-[#2B3139] theme-accent-text font-extrabold text-sm transition-colors"
                  >
                    <span>{isExpanded ? 'Ocultar guía' : 'Ver paso a paso'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => onRegisterOperation(route, isRevealed)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] disabled:opacity-60 border border-[#2B3139] text-[#EAECEF] font-bold text-sm transition-colors"
                >
                  <BookmarkCheck className="w-4 h-4 text-[#0ECB81] shrink-0" aria-hidden="true" />
                  <span>{isSaving ? 'Guardando...' : 'Registrar'}</span>
                </button>
              </div>

              {/* Clear, Complete Step-by-Step Operating Sheet */}
              {isRevealed && isExpanded && (
                <div className="pt-3 border-t border-[#2B3139] space-y-3">
                  {/* Live Breakeven Floor Guard */}
                  <div
                    className={`rounded-xl p-3.5 border flex items-start justify-between gap-2.5 ${
                      breakeven.safetyMarginArs >= 0
                        ? 'bg-[#0B0E11] border-[#FCD535]/45'
                        : 'bg-[#F6465D]/10 border-[#F6465D]/50'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-extrabold text-[#FCD535] flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Piso para no perder</span>
                      </div>
                      <div className="text-sm font-bold text-[#EAECEF]">
                        No vendas abajo de{' '}
                        <span className="font-mono tabular-nums font-black text-[#FCD535]">
                          {formatArs(breakeven.breakevenSellPrice, 2)}
                        </span>{' '}
                        por USDT
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                        Colchón actual:{' '}
                        <strong
                          className={
                            breakeven.safetyMarginArs >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                          }
                        >
                          {formatSignedArs(breakeven.safetyMarginArs, 2)}/USDT (
                          {formatSignedPct(breakeven.safetyMarginPct)})
                        </strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        speakArgentineWarning(
                          `Tu piso para no perder en ${route.sellExchangeName} es ${Math.ceil(breakeven.breakevenSellPrice).toLocaleString('es-AR')} pesos por U S D T. Si el precio baja de ahí, esperá y no vendas a pérdida.`,
                          { tone: 'info', force: true }
                        )
                      }
                      aria-label="Escuchar piso de venta"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#1E2329] border border-[#2B3139] text-[#FCD535] shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Quick Visual Summary + Liquidity Semaphore + 1-Tap Copy & Open App */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="bg-[#161A1E] border border-[#0ECB81]/40 rounded-xl p-3 space-y-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-[#0ECB81]">
                          1. Comprás USDT en
                        </div>
                        <div className="text-base font-extrabold text-[#EAECEF]">
                          {route.buyExchangeName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                          {formatArs(route.buyPrice, 2)}/USDT ·{' '}
                          <span className={`font-sans font-bold ${speedTierTextClass(buyProfile.speedTier)}`}>
                            {buyProfile.speedLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#9CA3AF] leading-snug">
                          {buyProfile.liquidityNote}
                        </p>
                      </div>

                      <a
                        href={buyProfile.appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          void copyAmountQuietly(copyCapitalRaw, formatArs(capitalArs))
                        }
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-[#0ECB81]/15 hover:bg-[#0ECB81]/25 border border-[#0ECB81]/45 text-xs font-extrabold text-[#0ECB81] transition-colors"
                      >
                        <span className="truncate">
                          Copiar {formatArs(capitalArs)} y abrir {buyProfile.appShortName}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>

                    <div className="bg-[#161A1E] border border-[#00D1FF]/40 rounded-xl p-3 space-y-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-[#00D1FF]">
                          2. Vendés USDT en
                        </div>
                        <div className="text-base font-extrabold text-[#EAECEF]">
                          {route.sellExchangeName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                          {formatArs(route.sellPrice, 2)}/USDT ·{' '}
                          <span className={`font-sans font-bold ${speedTierTextClass(sellProfile.speedTier)}`}>
                            {sellProfile.speedLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[#9CA3AF] leading-snug">
                          {sellProfile.liquidityNote}
                        </p>
                      </div>

                      <a
                        href={sellProfile.appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          void copyAmountQuietly(copyUsdtRaw, `${copyUsdtRaw} USDT`)
                        }
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-[#00D1FF]/15 hover:bg-[#00D1FF]/25 border border-[#00D1FF]/45 text-xs font-extrabold text-[#00D1FF] transition-colors"
                      >
                        <span className="truncate">
                          Copiar {copyUsdtRaw} USDT y abrir {sellProfile.appShortName}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  {/* Plain-language Money Flow Summary */}
                  <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#EAECEF]">
                    Ponés <strong>{formatArs(capitalArs)}</strong> → Comprás{' '}
                    <strong>{formatUsdt(route.usdtAmount)}</strong> → Cobrás{' '}
                    <strong className="text-[#0ECB81]">{formatArs(route.netProceedsArs)}</strong>
                  </div>

                  {/* Detailed Interactive Step Checklist */}
                  <div className="space-y-2">
                    {steps.map((step, sIdx) => {
                      const { heading, body } = splitStepHeading(step);
                      const isDone = checked[sIdx];
                      return (
                        <label
                          key={sIdx}
                          className={`flex items-start gap-3 cursor-pointer p-3 rounded-xl border transition-colors ${
                            isDone
                              ? 'bg-[#0ECB81]/10 border-[#0ECB81]/40'
                              : 'bg-[#161A1E] border-[#2B3139]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => toggleStep(route.id, sIdx, steps.length)}
                            className="mt-0.5 w-5 h-5 accent-[#0ECB81] shrink-0"
                          />
                          <div className="space-y-0.5 text-sm leading-relaxed">
                            <div className="font-extrabold text-[#EAECEF]">
                              Paso {sIdx + 1}
                              {heading ? ` · ${heading}` : ''}
                            </div>
                            <p className="text-[#D1D5DB]">{body}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleFinish(route, steps.length)}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#0ECB81] hover:brightness-110 text-[#0B0E11] font-extrabold text-sm transition-all"
                  >
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    <span>¡Ya cobré {formatSignedArs(route.netProfitArs)}!</span>
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full min-h-[46px] rounded-xl bg-[#1E2329] hover:bg-[#252B33] border border-[#2B3139] text-sm font-bold text-[#EAECEF] transition-colors"
        >
          Ver {hiddenCount} rutas más
        </button>
      )}
    </div>
  );
}
