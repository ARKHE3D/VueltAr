import { useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  GitBranch,
  Lock,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  calculateBreakevenMetrics,
  CHAIN_ESTIMATED_FEE_RATE,
  formatArs,
  formatSignedArs,
  formatSignedPct,
  formatStablecoin,
  getExchangeExecutionProfile,
  type ChainArbitrageOpportunity,
  type ExchangeSpeedTier,
} from '../utils/arbitrage';
import { speakArgentineWarning } from '../utils/audioAlert';
import { PodiumBadge } from './PodiumBadge';

interface ChainRoutesListProps {
  chains: ChainArbitrageOpportunity[];
  capitalArs: number;
  revealedChainIds: Record<string, number>;
  isAdmin: boolean;
  savingChainId: string | null;
  onRevealChain: (chain: ChainArbitrageOpportunity) => void;
  onRegisterChain: (chain: ChainArbitrageOpportunity, isRevealed: boolean) => void;
  onCompleteChainRound: (chain: ChainArbitrageOpportunity, elapsedSec: number) => void;
  onToast?: (msg: string) => void;
}

const INITIAL_VISIBLE_CHAINS = 6;

function speedTierTextClass(tier: ExchangeSpeedTier): string {
  if (tier === 'fast') return 'text-[#0ECB81]';
  if (tier === 'medium') return 'text-[#FCD535]';
  return 'text-[#F6465D]';
}

function splitStepHeading(step: string): { heading: string | null; body: string } {
  const idx = step.indexOf(': ');
  if (idx > 0 && idx <= 76) {
    return {
      heading: step.slice(0, idx),
      body: step.slice(idx + 2),
    };
  }
  return { heading: null, body: step };
}

export function ChainRoutesList({
  chains,
  capitalArs,
  revealedChainIds,
  isAdmin,
  savingChainId,
  onRevealChain,
  onRegisterChain,
  onCompleteChainRound,
  onToast,
}: ChainRoutesListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openedAtMap, setOpenedAtMap] = useState<Record<string, number>>({});
  const [checkedStepsMap, setCheckedStepsMap] = useState<Record<string, boolean[]>>({});
  const [showAll, setShowAll] = useState(false);

  const profitableChains = chains.filter((c) => c.isProfitable && c.netProfitArs > 0);

  if (profitableChains.length === 0) {
    return (
      <div className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-6 text-center space-y-2">
        <GitBranch className="w-7 h-7 mx-auto text-[#0ECB81]" aria-hidden="true" />
        <p className="text-base font-extrabold text-[#EAECEF]">
          Sin cadenas con ganancia neta positiva en este instante.
        </p>
        <p className="text-sm text-[#9CA3AF]">
          Ocultamos las operaciones a pérdida para cuidar tu capital. Tocá &quot;Actualizar&quot; para revisar USDT, USDC y DAI en vivo.
        </p>
      </div>
    );
  }

  const visibleChains = showAll
    ? profitableChains
    : profitableChains.slice(0, INITIAL_VISIBLE_CHAINS);
  const hiddenCount = Math.max(0, profitableChains.length - visibleChains.length);

  const copyAmountQuietly = async (rawValue: string, label: string) => {
    try {
      await navigator.clipboard.writeText(rawValue);
      onToast?.(`${label} copiado. Abrí la app y pegalo.`);
    } catch {
      onToast?.(`Monto listo: ${label}`);
    }
  };

  const toggleExpand = (chain: ChainArbitrageOpportunity) => {
    setExpandedId((prev) => {
      if (prev !== chain.id) {
        setOpenedAtMap((m) => (m[chain.id] ? m : { ...m, [chain.id]: Date.now() }));
        const buyProfile = getExchangeExecutionProfile(chain.buyExchangeId, chain.buyExchangeName);
        const sellProfile = getExchangeExecutionProfile(
          chain.sellExchangeId,
          chain.sellExchangeName
        );
        const breakeven = calculateBreakevenMetrics(
          chain.buyPrice,
          chain.sellPrice,
          CHAIN_ESTIMATED_FEE_RATE
        );

        if (buyProfile.speedTier === 'slow' || sellProfile.speedTier === 'slow') {
          speakArgentineWarning(
            '¡Ojo che! Una de las apps de esta cadena tiene liquidez más lenta. Verificá las puntas antes de mandar plata.',
            { tone: 'warning', dedupeKey: `slow-chain-${chain.id}` }
          );
        } else if (breakeven.isTightMargin) {
          speakArgentineWarning(
            `Atención che: tu piso para no perder en esta cadena es ${Math.ceil(breakeven.breakevenSellPrice).toLocaleString('es-AR')} pesos. Si baja de ahí, no vendas.`,
            { tone: 'warning', dedupeKey: `tight-chain-${chain.id}` }
          );
        }
        return chain.id;
      }
      return null;
    });
  };

  const toggleStep = (chainId: string, idx: number, totalSteps: number) => {
    setCheckedStepsMap((prev) => {
      const current = Array.from({ length: totalSteps }, (_, i) => Boolean(prev[chainId]?.[i]));
      current[idx] = !current[idx];
      return { ...prev, [chainId]: current };
    });
  };

  const handleFinish = (chain: ChainArbitrageOpportunity) => {
    const started = openedAtMap[chain.id] ?? revealedChainIds[chain.id] ?? Date.now();
    const elapsedSec = Math.max(1, Math.round((Date.now() - started) / 1000));
    onCompleteChainRound(chain, elapsedSec);
    setCheckedStepsMap((prev) => ({
      ...prev,
      [chain.id]: Array.from({ length: chain.steps.length }, () => false),
    }));
  };

  return (
    <section aria-label="Cadenas 3x multi-moneda USDT USDC DAI" className="space-y-3">
      {/* Compact high-clarity explainer header */}
      <div className="bg-[#161A1E] border border-[#2B3139] rounded-xl px-3.5 py-3 flex items-start gap-2.5">
        <Sparkles className="w-5 h-5 theme-accent-text shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm leading-snug">
          <span className="font-extrabold text-[#EAECEF]">
            Cadenas en 3 pasos (USDT ↔ USDC ↔ DAI):
          </span>{' '}
          <span className="text-[#B7BDC6]">
            Comprás la moneda estable más barata, hacés cambio 1:1 y vendés la que paga más alto. Ya descuenta 1,35% de comisiones.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {visibleChains.map((chain, idx) => {
          const rank = idx + 1;
          const isPositive = chain.isProfitable;
          const isTop3 = rank <= 3 && isPositive;
          const isRevealed = isAdmin || Boolean(revealedChainIds[chain.id]);
          const isExpanded = expandedId === chain.id && isRevealed;
          const isSaving = savingChainId === chain.id;
          const checked = Array.from(
            { length: chain.steps.length },
            (_, i) => Boolean(checkedStepsMap[chain.id]?.[i])
          );

          const buyProfile = getExchangeExecutionProfile(chain.buyExchangeId, chain.buyExchangeName);
          const sellProfile = getExchangeExecutionProfile(
            chain.sellExchangeId,
            chain.sellExchangeName
          );
          const worstSpeedTier: ExchangeSpeedTier =
            buyProfile.speedTier === 'slow' || sellProfile.speedTier === 'slow'
              ? 'slow'
              : buyProfile.speedTier === 'medium' || sellProfile.speedTier === 'medium'
              ? 'medium'
              : 'fast';
          const chainSpeedSummary =
            worstSpeedTier === 'fast'
              ? 'Liquidez rápida'
              : worstSpeedTier === 'medium'
              ? 'Velocidad media'
              : 'Liquidez lenta · Revisar';

          const breakeven = calculateBreakevenMetrics(
            chain.buyPrice,
            chain.sellPrice,
            CHAIN_ESTIMATED_FEE_RATE
          );
          const copyCapitalRaw = String(Math.round(capitalArs));
          const copyCoinRaw = chain.coinAmount.toFixed(2);

          return (
            <article
              key={chain.id}
              data-top3={isTop3 ? 'true' : 'false'}
              className={`rounded-xl border p-3.5 sm:p-4 space-y-3 transition-all duration-300 bg-[#1E2329] ${
                isTop3 ? 'top3-glow' : 'border-[#2B3139] hover:border-[#474D57]'
              }`}
            >
              {/* Primary Eye-Lock Row */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="pt-0.5 shrink-0">
                    <PodiumBadge rank={rank} />
                  </div>

                  <div className="min-w-0 space-y-1">
                    {isRevealed ? (
                      <h3 className="text-base font-extrabold text-[#EAECEF] leading-snug flex flex-wrap items-center gap-1.5">
                        <span>
                          {chain.buyCoin} ({chain.buyExchangeName})
                        </span>
                        <ArrowRight
                          className="w-4 h-4 theme-accent-text shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {chain.sellCoin} ({chain.sellExchangeName})
                        </span>
                      </h3>
                    ) : (
                      <h3 className="text-base font-extrabold text-[#EAECEF] leading-snug flex items-center gap-1.5">
                        <Lock
                          className="w-4 h-4 theme-accent-text shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          {chain.buyCoin} → {chain.sellCoin}
                        </span>
                      </h3>
                    )}

                    <div className="text-xs sm:text-sm font-mono tabular-nums text-[#B7BDC6]">
                      {isRevealed
                        ? `Compra ${formatArs(chain.buyPrice, 2)} · Venta ${formatArs(chain.sellPrice, 2)}`
                        : `${chain.buyCategoryLabel} → Cambio 1:1 → ${chain.sellCategoryLabel}`}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className={`font-bold ${speedTierTextClass(worstSpeedTier)}`}>
                        {chainSpeedSummary}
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

                {/* Big Net Profit */}
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div
                    className={`text-xl sm:text-2xl font-extrabold leading-none tracking-tight ${
                      isPositive ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                    }`}
                  >
                    {formatSignedArs(chain.netProfitArs)}
                  </div>
                  <div
                    className={`mt-1 text-sm font-extrabold ${
                      isPositive ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                    }`}
                  >
                    {formatSignedPct(chain.netSpreadPct)}
                  </div>
                </div>
              </div>

              {/* Accesos directos a billeteras para verificar y operar rápido */}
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
                    <span className="truncate">
                      {chain.buyCoin} · {buyProfile.appShortName}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                  <a
                    href={sellProfile.appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      void copyAmountQuietly(copyCoinRaw, `${copyCoinRaw} ${chain.sellCoin}`)
                    }
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#00D1FF]/12 hover:bg-[#00D1FF]/22 border border-[#00D1FF]/40 text-xs font-extrabold text-[#00D1FF] transition-colors"
                  >
                    <span className="truncate">
                      {chain.sellCoin} · {sellProfile.appShortName}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              )}

              {/* Action Row */}
              <div className="grid grid-cols-2 gap-2">
                {!isRevealed ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenedAtMap((m) => ({ ...m, [chain.id]: Date.now() }));
                      setExpandedId(chain.id);
                      onRevealChain(chain);
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl font-extrabold text-sm theme-accent-btn"
                  >
                    <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Destapar cadena</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleExpand(chain)}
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
                  onClick={() => onRegisterChain(chain, isRevealed)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] disabled:opacity-60 border border-[#2B3139] text-[#EAECEF] font-bold text-sm transition-colors"
                >
                  <BookmarkCheck className="w-4 h-4 text-[#0ECB81] shrink-0" aria-hidden="true" />
                  <span>{isSaving ? 'Guardando...' : 'Registrar'}</span>
                </button>
              </div>

              {/* Expanded 3-Hop Visual Guide & Checklist */}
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
                        <span>Piso sin pérdida (comisiones 1,35%)</span>
                      </div>
                      <div className="text-sm font-bold text-[#EAECEF]">
                        No vendas {chain.sellCoin} abajo de{' '}
                        <span className="font-mono tabular-nums font-black text-[#FCD535]">
                          {formatArs(breakeven.breakevenSellPrice, 2)}
                        </span>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                        Colchón actual:{' '}
                        <strong
                          className={
                            breakeven.safetyMarginArs >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                          }
                        >
                          {formatSignedArs(breakeven.safetyMarginArs, 2)}/{chain.sellCoin} (
                          {formatSignedPct(breakeven.safetyMarginPct)})
                        </strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        speakArgentineWarning(
                          `Tu piso para no perder vendiendo ${chain.sellCoin} en ${chain.sellExchangeName} es ${Math.ceil(breakeven.breakevenSellPrice).toLocaleString('es-AR')} pesos. Si baja de ahí, esperá y no vendas a pérdida.`,
                          { tone: 'info', force: true }
                        )
                      }
                      aria-label="Escuchar piso de venta"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#1E2329] border border-[#2B3139] text-[#FCD535] shrink-0"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Visual 3-Stage Map + 1-Tap Open App */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="bg-[#161A1E] border border-[#0ECB81]/40 rounded-xl p-3 space-y-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-[#0ECB81]">
                          1. Comprás {chain.buyCoin}
                        </div>
                        <div className="text-base font-extrabold text-[#EAECEF]">
                          {chain.buyExchangeName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                          {formatArs(chain.buyPrice, 2)}/{chain.buyCoin}
                        </div>
                        <div className={`text-xs font-bold ${speedTierTextClass(buyProfile.speedTier)}`}>
                          {buyProfile.speedLabel}
                        </div>
                      </div>
                      <a
                        href={buyProfile.appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          void copyAmountQuietly(copyCapitalRaw, formatArs(capitalArs))
                        }
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#0ECB81]/15 border border-[#0ECB81]/45 text-xs font-extrabold text-[#0ECB81]"
                      >
                        <span className="truncate">Copiar ARS y abrir</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>

                    <div className="bg-[#161A1E] border border-[#FCD535]/40 rounded-xl p-3 space-y-2 flex flex-col justify-between">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-[#FCD535]">
                          2. Puente 1:1
                        </div>
                        <div className="text-base font-extrabold text-[#EAECEF]">
                          {chain.buyCoin} → {chain.sellCoin}
                        </div>
                        <div className="text-xs text-[#B7BDC6]">
                          {chain.samePlatformSwap ? 'En la misma billetera (sin red)' : 'Cambio directo 1:1'}
                        </div>
                      </div>
                      <a
                        href={
                          chain.samePlatformSwap
                            ? buyProfile.appUrl
                            : 'https://www.binance.com/es-AR/convert'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#FCD535]/15 border border-[#FCD535]/45 text-xs font-extrabold text-[#FCD535]"
                      >
                        <span className="truncate">
                          {chain.samePlatformSwap
                            ? `Cambiar en ${buyProfile.appShortName}`
                            : 'Abrir conversor 1:1'}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>

                    <div className="bg-[#161A1E] border border-[#00D1FF]/40 rounded-xl p-3 space-y-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-[#00D1FF]">
                          3. Vendés {chain.sellCoin}
                        </div>
                        <div className="text-base font-extrabold text-[#EAECEF]">
                          {chain.sellExchangeName}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                          {formatArs(chain.sellPrice, 2)}/{chain.sellCoin}
                        </div>
                        <div className={`text-xs font-bold ${speedTierTextClass(sellProfile.speedTier)}`}>
                          {sellProfile.speedLabel}
                        </div>
                      </div>
                      <a
                        href={sellProfile.appUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          void copyAmountQuietly(copyCoinRaw, `${copyCoinRaw} ${chain.sellCoin}`)
                        }
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#00D1FF]/15 border border-[#00D1FF]/45 text-xs font-extrabold text-[#00D1FF]"
                      >
                        <span className="truncate">
                          Copiar {chain.sellCoin} y abrir
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  {/* Money Flow Summary */}
                  <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#EAECEF]">
                    Ponés <strong>{formatArs(capitalArs)}</strong> → Comprás{' '}
                    <strong>{formatStablecoin(chain.coinAmount, chain.buyCoin)}</strong> → Cobrás{' '}
                    <strong className="text-[#0ECB81]">{formatArs(chain.netProceedsArs)}</strong>
                  </div>

                  {/* Detailed Interactive Steps */}
                  <div className="space-y-2">
                    {chain.steps.map((step, sIdx) => {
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
                            onChange={() => toggleStep(chain.id, sIdx, chain.steps.length)}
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
                    onClick={() => handleFinish(chain)}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#0ECB81] hover:brightness-110 text-[#0B0E11] font-extrabold text-sm transition-all"
                  >
                    <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    <span>¡Ya cobré {formatSignedArs(chain.netProfitArs)}!</span>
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
          Ver {hiddenCount} cadenas más
        </button>
      )}
    </section>
  );
}
