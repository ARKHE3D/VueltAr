import { Globe } from 'lucide-react';
import {
  formatArs,
  type DollarRatesSnapshot,
  type GlobalSpotSnapshot,
} from '../utils/arbitrage';

interface MarketRatesStripProps {
  dollarRates?: DollarRatesSnapshot | null;
  globalSpot?: GlobalSpotSnapshot | null;
}

export function MarketRatesStrip({ dollarRates, globalSpot }: MarketRatesStripProps) {
  return (
    <section
      aria-label="Cotizaciones Dólar y Mercado Internacional"
      className="bg-[#161A1E] border border-[#2B3139] rounded-xl p-2.5 sm:p-3"
    >
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono tabular-nums">
        <div className="bg-[#1E2329] rounded-lg px-2.5 py-2 flex items-center justify-between sm:block">
          <span className="font-sans text-xs font-semibold text-[#9CA3AF]">Oficial</span>
          <div className="text-sm sm:text-base font-extrabold text-[#EAECEF]">
            {dollarRates?.oficialAsk ? formatArs(dollarRates.oficialAsk, 0) : '—'}
          </div>
        </div>

        <div className="bg-[#1E2329] rounded-lg px-2.5 py-2 flex items-center justify-between sm:block">
          <span className="font-sans text-xs font-semibold text-[#9CA3AF]">Blue</span>
          <div className="text-sm sm:text-base font-extrabold text-[#FCD535]">
            {dollarRates?.blueBid ? formatArs(dollarRates.blueBid, 0) : '—'}
          </div>
        </div>

        <div className="bg-[#1E2329] rounded-lg px-2.5 py-2 flex items-center justify-between sm:block">
          <span className="font-sans text-xs font-semibold text-[#9CA3AF]">MEP</span>
          <div className="text-sm sm:text-base font-extrabold text-[#0ECB81]">
            {dollarRates?.mepAl30Ci ? formatArs(dollarRates.mepAl30Ci, 0) : '—'}
          </div>
        </div>

        <div className="bg-[#1E2329] rounded-lg px-2.5 py-2 flex items-center justify-between sm:block">
          <span className="font-sans text-xs font-semibold text-[#9CA3AF]">CCL</span>
          <div className="text-sm sm:text-base font-extrabold text-[#00D1FF]">
            {dollarRates?.cclAl30Ci ? formatArs(dollarRates.cclAl30Ci, 0) : '—'}
          </div>
        </div>

        <div
          data-testid="ccxt-spot-ticker"
          className="col-span-2 sm:col-span-1 bg-[#1E2329] rounded-lg px-2.5 py-2 flex items-center justify-between sm:block"
        >
          <span className="font-sans text-xs font-semibold text-[#9CA3AF] inline-flex items-center gap-1">
            <Globe className="w-3.5 h-3.5 theme-accent-text shrink-0" aria-hidden="true" />
            <span>{globalSpot ? globalSpot.exchangeName.replace(' Spot', '') : 'Global'}</span>
          </span>
          <div className="text-sm sm:text-base font-extrabold text-[#EAECEF]">
            {globalSpot?.priceArs
              ? formatArs(globalSpot.priceArs, 0)
              : globalSpot?.last
              ? `$${globalSpot.last.toFixed(3)}`
              : '—'}
          </div>
        </div>
      </div>
    </section>
  );
}
