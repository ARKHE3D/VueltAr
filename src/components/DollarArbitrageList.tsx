import { useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  Lock,
} from 'lucide-react';
import {
  buildRealSpreadSeries,
  formatArs,
  formatSignedArs,
  formatSignedPct,
  getDollarOpportunityAppLinks,
  type CuilProfile,
  type DollarArbitrageOpportunity,
  type DollarRatesSnapshot,
} from '../utils/arbitrage';
import { PodiumBadge } from './PodiumBadge';
import { Sparkline } from './Sparkline';
import { DualCuilSelector, type RouteCuilAssignment } from './DualCuilSelector';

interface DollarArbitrageListProps {
  dollarRates?: DollarRatesSnapshot | null;
  opportunities: DollarArbitrageOpportunity[];
  spreadHistoryMap: Record<string, number[]>;
  capitalArs: number;
  cuilProfiles: CuilProfile[];
  cuilAssignments: Record<string, RouteCuilAssignment>;
  onChangeCuilAssignment: (routeId: string, next: RouteCuilAssignment) => void;
  revealedDollarIds: Record<string, number>;
  isAdmin?: boolean;
  hideWhenEmpty?: boolean;
  onRevealDollarOpportunity: (opp: DollarArbitrageOpportunity) => void;
  savingOperationId: string | null;
  viewMode: 'list' | 'cards';
  onOpenCuilConfig: () => void;
  onRegisterDollarOperation: (
    opp: DollarArbitrageOpportunity,
    isRevealed: boolean
  ) => void;
  onToast?: (msg: string) => void;
}

function getLegLabels(opp: DollarArbitrageOpportunity): { buyLeg: string; sellLeg: string } {
  switch (opp.id) {
    case 'dolar_mep__usdt':
      return { buyLeg: 'MEP', sellLeg: 'USDT' };
    case 'usdt_criptoya__dolar_blue':
      return { buyLeg: 'USDT', sellLeg: 'Blue' };
    case 'ccxt_global__criptoya_local':
      return { buyLeg: 'Mercado Global', sellLeg: 'USDT Local' };
    case 'criptoya_local__ccxt_global':
      return { buyLeg: 'USDT Local', sellLeg: 'Mercado Global' };
    case 'dolar_oficial__usdt':
      return { buyLeg: 'Oficial', sellLeg: 'USDT' };
    case 'dolar_oficial__mep':
      return { buyLeg: 'Oficial', sellLeg: 'MEP' };
    case 'dolar_mep__ccl':
      return { buyLeg: 'MEP', sellLeg: 'CCL' };
    default:
      return { buyLeg: 'Pesos', sellLeg: 'USDT' };
  }
}

function splitStepHeading(step: string): { heading: string | null; body: string } {
  const idx = step.indexOf(': ');
  if (idx > 0 && idx <= 80) {
    return {
      heading: step.slice(0, idx),
      body: step.slice(idx + 2),
    };
  }
  return { heading: null, body: step };
}

export function DollarArbitrageList({
  dollarRates,
  opportunities,
  spreadHistoryMap,
  capitalArs,
  cuilProfiles,
  cuilAssignments,
  onChangeCuilAssignment,
  revealedDollarIds,
  isAdmin = false,
  hideWhenEmpty = false,
  onRevealDollarOpportunity,
  savingOperationId,
  onRegisterDollarOperation,
  onToast,
}: DollarArbitrageListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean[]>>({});

  const profitableOpportunities = opportunities.filter(
    (o) => o.isProfitable && o.netProfitArs > 0 && !o.isDisabled
  );

  if (profitableOpportunities.length === 0) {
    if (hideWhenEmpty || !dollarRates) {
      return null;
    }
    return (
      <div className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-6 text-center space-y-2">
        <p className="text-base font-extrabold text-[#EAECEF]">
          Sin cruces de Dólar / MEP con ganancia neta positiva ahora.
        </p>
        <p className="text-sm text-[#9CA3AF]">
          Ocultamos las vueltas a pérdida o cerradas para mostrarte solo operaciones rentables.
        </p>
      </div>
    );
  }

  const copyAmountQuietly = async (rawValue: string, label: string) => {
    try {
      await navigator.clipboard.writeText(rawValue);
      onToast?.(`${label} copiado. Abrí la aplicación y pegalo.`);
    } catch {
      onToast?.(`Monto listo: ${label}`);
    }
  };

  const toggleStep = (oppId: string, idx: number, total: number) => {
    setCheckedMap((prev) => {
      const current = Array.from({ length: total }, (_, i) => Boolean(prev[oppId]?.[i]));
      current[idx] = !current[idx];
      return { ...prev, [oppId]: current };
    });
  };

  return (
    <section
      aria-label="Arbitraje Dólar MEP, Blue, Oficial y CCXT Spot"
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 pt-1">
        <h2 className="text-sm sm:text-base font-extrabold theme-accent-text">
          Dólar (MEP / Blue) y Mercado Global
        </h2>
        <span className="text-xs font-mono text-[#9CA3AF]">
          {profitableOpportunities.length}{' '}
          {profitableOpportunities.length === 1 ? 'ruta ganadora' : 'rutas ganadoras'}
        </span>
      </div>

      <div data-testid="dollar-routes-list" className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        {profitableOpportunities.map((opp, idx) => {
          const rank = idx + 1;
          const isDisabled = false;
          const isRevealed = isAdmin || Boolean(revealedDollarIds[opp.id]);
          const isExpanded = expandedId === opp.id && isRevealed;
          const isSaving = savingOperationId === opp.id;
          const isTop3 = rank <= 3 && opp.isProfitable;
          const { buyLeg, sellLeg } = getLegLabels(opp);
          const appLinks = getDollarOpportunityAppLinks(opp);
          const copyCapitalRaw = String(Math.round(capitalArs));
          const copyUsdRaw = opp.usdAmount.toFixed(2);

          const sparkValues = buildRealSpreadSeries({
            buyAsk: opp.buyPrice,
            buyTotalAsk: opp.buyPrice * (1 + opp.feeRatePct / 200),
            sellBid: opp.sellPrice,
            sellTotalBid: opp.sellPrice * (1 - opp.feeRatePct / 200),
            feeRate: opp.feeRatePct / 100,
            liveHistory: spreadHistoryMap[opp.id],
          });

          const checked = Array.from(
            { length: opp.steps.length },
            (_, i) => Boolean(checkedMap[opp.id]?.[i])
          );

          return (
            <article
              key={opp.id}
              data-opportunity-id={opp.id}
              data-mep-disabled={isDisabled ? 'true' : 'false'}
              className={`bg-[#1E2329] border rounded-xl p-3.5 sm:p-4 space-y-3 transition-all duration-300 ${
                isDisabled
                  ? 'border-[#2B3139] opacity-65'
                  : isTop3
                  ? 'top3-glow'
                  : 'border-[#2B3139] hover:border-[#474D57]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="pt-0.5 shrink-0">
                    <PodiumBadge rank={rank} />
                  </div>

                  <div className="min-w-0 space-y-1">
                    {isRevealed ? (
                      <h3 className="text-base font-extrabold text-[#EAECEF] leading-snug flex flex-wrap items-center gap-1.5">
                        <span>{opp.buyLabel}</span>
                        <ArrowRight
                          className="w-4 h-4 theme-accent-text shrink-0"
                          aria-hidden="true"
                        />
                        <span>{opp.sellLabel}</span>
                      </h3>
                    ) : (
                      <h3 className="text-base font-extrabold text-[#EAECEF] leading-snug flex items-center gap-1.5">
                        <Lock
                          className="w-4 h-4 theme-accent-text shrink-0"
                          aria-hidden="true"
                        />
                        <span>{opp.blindCategoryLabel ?? opp.title}</span>
                      </h3>
                    )}

                    {isRevealed ? (
                      <div className="text-xs sm:text-sm font-mono tabular-nums text-[#B7BDC6]">
                        {formatArs(opp.buyPrice, 2)} → {formatArs(opp.sellPrice, 2)} ·{' '}
                        {opp.usdAmount.toFixed(0)} USD
                      </div>
                    ) : (
                      <div className="text-xs sm:text-sm text-[#9CA3AF]">
                        {opp.sourceLabel} · {opp.usdAmount.toFixed(0)} USD
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums shrink-0">
                  <div
                    className={`text-xl sm:text-2xl font-extrabold leading-none tracking-tight ${
                      isDisabled
                        ? 'text-[#9CA3AF]'
                        : opp.isProfitable
                        ? 'text-[#0ECB81]'
                        : 'text-[#F6465D]'
                    }`}
                  >
                    {formatSignedArs(opp.netProfitArs)}
                  </div>
                  <div className="mt-1 flex items-center justify-end gap-2">
                    <span className="hidden sm:inline-block">
                      <Sparkline
                        values={sparkValues}
                        positive={opp.isProfitable && !isDisabled}
                      />
                    </span>
                    <span
                      className={`text-sm font-extrabold ${
                        isDisabled
                          ? 'text-[#9CA3AF]'
                          : opp.isProfitable
                          ? 'text-[#0ECB81]'
                          : 'text-[#F6465D]'
                      }`}
                    >
                      {formatSignedPct(opp.netSpreadPct)}
                    </span>
                  </div>
                </div>
              </div>

              {opp.usesMep && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span data-testid="mep-parking-badge" className="text-[#FCD535]">
                    {opp.parkingBadge ?? '⏳ Espera legal: 1 día hábil'}
                  </span>
                </div>
              )}

              <DualCuilSelector
                routeId={opp.id}
                buyLegLabel={buyLeg}
                sellLegLabel={sellLeg}
                cuilProfiles={cuilProfiles}
                assignment={cuilAssignments[opp.id]}
                onChange={onChangeCuilAssignment}
              />

              {/* Accesos directos a billeteras/bancos para verificar precios y operar rápido */}
              {isRevealed && (
                <div className="grid grid-cols-2 gap-2">
                  {appLinks.buyLinks[0] && (
                    <a
                      href={appLinks.buyLinks[0].url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        void copyAmountQuietly(copyCapitalRaw, formatArs(capitalArs))
                      }
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#0ECB81]/12 hover:bg-[#0ECB81]/22 border border-[#0ECB81]/40 text-xs font-extrabold text-[#0ECB81] transition-colors"
                    >
                      <span className="truncate">Comprar · {appLinks.buyLinks[0].name}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                  {appLinks.sellLinks[0] && (
                    <a
                      href={appLinks.sellLinks[0].url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        void copyAmountQuietly(copyUsdRaw, `${copyUsdRaw} USD`)
                      }
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-[#00D1FF]/12 hover:bg-[#00D1FF]/22 border border-[#00D1FF]/40 text-xs font-extrabold text-[#00D1FF] transition-colors"
                    >
                      <span className="truncate">Vender · {appLinks.sellLinks[0].name}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {!isRevealed ? (
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      onRevealDollarOpportunity(opp);
                      setExpandedId(opp.id);
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed font-extrabold text-sm theme-accent-btn"
                  >
                    <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{isDisabled ? 'Cerrado' : 'Destapar'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => setExpandedId(isExpanded ? null : opp.id)}
                    aria-expanded={isExpanded}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] disabled:opacity-45 border border-[#2B3139] theme-accent-text font-extrabold text-sm transition-colors"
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
                  disabled={isSaving || isDisabled}
                  onClick={() => onRegisterDollarOperation(opp, isRevealed)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] disabled:opacity-45 disabled:cursor-not-allowed border border-[#2B3139] text-[#EAECEF] font-bold text-sm transition-colors"
                >
                  <BookmarkCheck className="w-4 h-4 text-[#0ECB81] shrink-0" aria-hidden="true" />
                  <span>{isSaving ? 'Guardando...' : 'Registrar'}</span>
                </button>
              </div>

              {/* Complete, Easy-to-Follow Step-by-Step Sheet */}
              {isExpanded && (
                <div className="pt-3 border-t border-[#2B3139] space-y-3">
                  {/* Clear Buy vs Sell App Summary + Direct Links */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="bg-[#161A1E] border border-[#0ECB81]/40 rounded-xl p-3 space-y-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-[#0ECB81]">
                          1. COMPRÁS EN
                        </div>
                        <div className="text-base font-extrabold text-[#EAECEF]">
                          {opp.buyLabel}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                          Aprox. {formatArs(opp.buyPrice, 2)} · {opp.usdAmount.toFixed(2)} USD
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {appLinks.buyLinks.map((lnk) => (
                          <a
                            key={lnk.url + lnk.name}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              void copyAmountQuietly(copyCapitalRaw, formatArs(capitalArs))
                            }
                            className="flex-1 min-w-[110px] min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg bg-[#0ECB81]/15 hover:bg-[#0ECB81]/25 border border-[#0ECB81]/45 text-xs font-extrabold text-[#0ECB81] transition-colors"
                          >
                            <span className="truncate">Abrir {lnk.name}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>

                    <div className="bg-[#161A1E] border border-[#00D1FF]/40 rounded-xl p-3 space-y-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-[#00D1FF]">
                          2. VENDÉS EN
                        </div>
                        <div className="text-base font-extrabold text-[#EAECEF]">
                          {opp.sellLabel}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-[#B7BDC6]">
                          Aprox. {formatArs(opp.sellPrice, 2)} · Comisión est. {opp.feeRatePct.toFixed(1)}%
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {appLinks.sellLinks.map((lnk) => (
                          <a
                            key={lnk.url + lnk.name}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              void copyAmountQuietly(copyUsdRaw, `${copyUsdRaw} USD`)
                            }
                            className="flex-1 min-w-[110px] min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 rounded-lg bg-[#00D1FF]/15 hover:bg-[#00D1FF]/25 border border-[#00D1FF]/45 text-xs font-extrabold text-[#00D1FF] transition-colors"
                          >
                            <span className="truncate">Abrir {lnk.name}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Plain-language Money Flow + Important Rule */}
                  <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl px-3.5 py-2.5 space-y-1">
                    <div className="text-sm font-mono tabular-nums text-[#EAECEF]">
                      Ponés <strong>{formatArs(capitalArs)}</strong> → Recibís{' '}
                      <strong className="text-[#0ECB81]">{formatArs(opp.netProceedsArs)}</strong>
                    </div>
                    <div className="text-xs font-semibold text-[#FCD535] leading-snug">
                      {opp.warningNote}
                    </div>
                  </div>

                  {/* Interactive Checklist */}
                  <div className="space-y-2">
                    {opp.steps.map((s, sIdx) => {
                      const { heading, body } = splitStepHeading(s);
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
                            onChange={() => toggleStep(opp.id, sIdx, opp.steps.length)}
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
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
