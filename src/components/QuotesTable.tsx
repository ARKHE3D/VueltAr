import { useEffect, useState } from 'react';
import { ArrowUpDown, ExternalLink } from 'lucide-react';
import {
  formatArs,
  formatRelativeAge,
  getExchangeExecutionProfile,
  type ExchangeQuote,
  type ExchangeSpeedTier,
  type PriceMode,
} from '../utils/arbitrage';

function speedClass(tier: ExchangeSpeedTier): string {
  if (tier === 'fast') return 'text-[#0ECB81]';
  if (tier === 'medium') return 'text-[#FCD535]';
  return 'text-[#F6465D]';
}

interface QuotesTableProps {
  quotes: ExchangeQuote[];
  lowestBuyId?: string;
  highestSellId?: string;
  priceMode: PriceMode;
}

type SortKey = 'ask' | 'bid' | 'totalAsk' | 'totalBid';

export function QuotesTable({
  quotes,
  lowestBuyId,
  highestSellId,
  priceMode,
}: QuotesTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>(
    priceMode === 'total' ? 'totalAsk' : 'ask'
  );
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  useEffect(() => {
    setSortKey(priceMode === 'total' ? 'totalAsk' : 'ask');
    setSortAsc(true);
  }, [priceMode]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'ask' || key === 'totalAsk');
    }
  };

  const sorted = [...quotes].sort((a, b) => {
    const valA = a[sortKey] > 0 ? a[sortKey] : sortAsc ? Number.POSITIVE_INFINITY : -1;
    const valB = b[sortKey] > 0 ? b[sortKey] : sortAsc ? Number.POSITIVE_INFINITY : -1;
    return sortAsc ? valA - valB : valB - valA;
  });

  const buyField: SortKey = priceMode === 'total' ? 'totalAsk' : 'ask';
  const sellField: SortKey = priceMode === 'total' ? 'totalBid' : 'bid';

  return (
    <section
      aria-label="Cotizaciones USDT/ARS por plataforma"
      className="bg-[#1E2329] border border-[#2B3139] rounded-xl overflow-hidden"
    >
      <div className="px-4 py-3.5 border-b border-[#2B3139] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#EAECEF]">
            Precios en vivo (USDT / ARS)
          </h2>
          <p className="text-xs sm:text-sm text-[#9CA3AF]">
            {quotes.length} plataformas · {priceMode === 'total' ? 'Precio final (con comisiones)' : 'Compra / Venta base'}
          </p>
        </div>

        {/* Mobile Sort Toggle (Zero horizontal scrollbars) */}
        <div className="md:hidden grid grid-cols-2 gap-1.5 w-full">
          <button
            type="button"
            onClick={() => handleSort(buyField)}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border text-sm font-bold ${
              sortKey === buyField
                ? 'theme-accent-soft'
                : 'bg-[#0B0E11] border-[#2B3139] text-[#B7BDC6]'
            }`}
          >
            <span>Menor Compra</span>
            <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleSort(sellField)}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg border text-sm font-bold ${
              sortKey === sellField
                ? 'theme-accent-soft'
                : 'bg-[#0B0E11] border-[#2B3139] text-[#B7BDC6]'
            }`}
          >
            <span>Mayor Venta</span>
            <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile Vertical Stacked Cards (Zero horizontal scrollbar!) */}
      <div className="md:hidden divide-y divide-[#2B3139]">
        {sorted.map((q) => {
          const isBestBuy = q.id === lowestBuyId;
          const isBestSell = q.id === highestSellId;
          const displayBuy = priceMode === 'total' ? q.totalAsk : q.ask;
          const displaySell = priceMode === 'total' ? q.totalBid : q.bid;
          const profile = getExchangeExecutionProfile(q.id, q.name);

          return (
            <div key={q.id} className="p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <a
                    href={profile.appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-base font-extrabold text-[#EAECEF] hover:text-[#0ECB81] transition-colors"
                  >
                    <span>{q.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#9CA3AF]" aria-hidden="true" />
                  </a>
                  <div className="text-xs text-[#9CA3AF]">
                    {q.categoryLabel} ·{' '}
                    <span className={`font-bold ${speedClass(profile.speedTier)}`}>
                      {profile.speedLabel}
                    </span>
                    {isBestBuy ? ' · Mejor compra' : ''}
                    {isBestSell ? ' · Mejor venta' : ''}
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#9CA3AF] shrink-0">
                  {formatRelativeAge(q.ageSeconds)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                <div className="bg-[#161A1E] rounded-lg px-3 py-2">
                  <div className="font-sans text-xs text-[#9CA3AF]">Compra</div>
                  <div
                    className={`text-base font-extrabold ${
                      isBestBuy ? 'text-[#0ECB81]' : 'text-[#EAECEF]'
                    }`}
                  >
                    {q.hasBuyPrice ? formatArs(displayBuy, 2) : '—'}
                  </div>
                </div>
                <div className="bg-[#161A1E] rounded-lg px-3 py-2">
                  <div className="font-sans text-xs text-[#9CA3AF]">Venta</div>
                  <div
                    className={`text-base font-extrabold ${
                      isBestSell ? 'text-[#0ECB81]' : 'text-[#EAECEF]'
                    }`}
                  >
                    {q.hasSellPrice ? formatArs(displaySell, 2) : '—'}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Full Table */}
      <div className="hidden md:block">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#2B3139] text-xs font-semibold text-[#9CA3AF] bg-[#161A1E]">
              <th className="py-3 px-4">Plataforma</th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('ask')}
                  className="inline-flex items-center gap-1 hover:text-[#EAECEF] transition-colors"
                >
                  <span>Compra base</span>
                  <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('totalAsk')}
                  className="inline-flex items-center gap-1 hover:text-[#EAECEF] transition-colors"
                >
                  <span>Compra final</span>
                  <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('bid')}
                  className="inline-flex items-center gap-1 hover:text-[#EAECEF] transition-colors"
                >
                  <span>Venta base</span>
                  <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('totalBid')}
                  className="inline-flex items-center gap-1 hover:text-[#EAECEF] transition-colors"
                >
                  <span>Venta final</span>
                  <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="py-3 px-4 text-right">Actualizado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2B3139] text-sm">
            {sorted.map((q) => {
              const isBestBuy = q.id === lowestBuyId;
              const isBestSell = q.id === highestSellId;
              const profile = getExchangeExecutionProfile(q.id, q.name);
              return (
                <tr key={q.id} className="hover:bg-[#252B33] transition-colors h-[48px]">
                  <td className="py-2.5 px-4">
                    <a
                      href={profile.appUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-bold text-[#EAECEF] hover:text-[#0ECB81] transition-colors"
                    >
                      <span>{q.name}</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#9CA3AF]" aria-hidden="true" />
                    </a>
                    <div className="text-xs text-[#9CA3AF]">
                      {q.categoryLabel} ·{' '}
                      <span className={`font-bold ${speedClass(profile.speedTier)}`}>
                        {profile.speedLabel}
                      </span>
                      {isBestBuy ? ' · Compra más baja' : ''}
                      {isBestSell ? ' · Venta más alta' : ''}
                    </div>
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                      isBestBuy && priceMode === 'base'
                        ? 'text-[#0ECB81] font-bold'
                        : 'text-[#EAECEF]'
                    }`}
                  >
                    {q.hasBuyPrice ? formatArs(q.ask, 2) : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                      isBestBuy && priceMode === 'total'
                        ? 'text-[#0ECB81] font-bold'
                        : 'text-[#9CA3AF]'
                    }`}
                  >
                    {q.hasBuyPrice ? formatArs(q.totalAsk, 2) : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                      isBestSell && priceMode === 'base'
                        ? 'text-[#0ECB81] font-bold'
                        : 'text-[#EAECEF]'
                    }`}
                  >
                    {q.hasSellPrice ? formatArs(q.bid, 2) : '—'}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                      isBestSell && priceMode === 'total'
                        ? 'text-[#0ECB81] font-bold'
                        : 'text-[#9CA3AF]'
                    }`}
                  >
                    {q.hasSellPrice ? formatArs(q.totalBid, 2) : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-[#9CA3AF]">
                    {formatRelativeAge(q.ageSeconds)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
