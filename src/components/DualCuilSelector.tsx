import {
  formatDualCuilSummary,
  getCuilColorMeta,
  type CuilProfile,
} from '../utils/arbitrage';

export interface RouteCuilAssignment {
  buyCuilId: string;
  sellCuilId: string;
}

interface DualCuilSelectorProps {
  routeId: string;
  buyLegLabel: string;
  sellLegLabel: string;
  cuilProfiles: CuilProfile[];
  assignment?: RouteCuilAssignment;
  onChange: (routeId: string, next: RouteCuilAssignment) => void;
  compact?: boolean;
}

export function DualCuilSelector({
  routeId,
  buyLegLabel,
  sellLegLabel,
  cuilProfiles,
  assignment,
  onChange,
}: DualCuilSelectorProps) {
  if (cuilProfiles.length < 2) return null;

  const defaultBuyId = cuilProfiles[0].id;
  const defaultSellId = cuilProfiles[1]?.id ?? cuilProfiles[0].id;

  const buyId =
    cuilProfiles.some((c) => c.id === assignment?.buyCuilId)
      ? assignment!.buyCuilId
      : defaultBuyId;
  const sellId =
    cuilProfiles.some((c) => c.id === assignment?.sellCuilId)
      ? assignment!.sellCuilId
      : defaultSellId;

  const buyCuil = cuilProfiles.find((c) => c.id === buyId) ?? cuilProfiles[0];
  const sellCuil = cuilProfiles.find((c) => c.id === sellId) ?? cuilProfiles[0];

  const buyColor = getCuilColorMeta(buyCuil.color);
  const sellColor = getCuilColorMeta(sellCuil.color);
  const isSplit = buyCuil.id !== sellCuil.id;

  const summaryText = formatDualCuilSummary({
    buyLegLabel,
    sellLegLabel,
    buyCuilName: buyCuil.name,
    sellCuilName: sellCuil.name,
  });

  return (
    <div className="bg-[#161A1E] border border-[#2B3139] rounded-xl p-2.5 space-y-2 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${buyColor.dotClass}`}
            aria-hidden="true"
          />
          <select
            aria-label={`Titular para Compra ${buyLegLabel}`}
            value={buyId}
            onChange={(e) => onChange(routeId, { buyCuilId: e.target.value, sellCuilId: sellId })}
            className="w-full min-h-[40px] bg-[#0B0E11] border border-[#2B3139] rounded-lg px-2 text-sm font-semibold text-[#EAECEF] focus:outline-none focus:border-[var(--accent)] truncate"
          >
            {cuilProfiles.map((c) => (
              <option key={c.id} value={c.id}>
                Compra: {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${sellColor.dotClass}`}
            aria-hidden="true"
          />
          <select
            aria-label={`Titular para Venta ${sellLegLabel}`}
            value={sellId}
            onChange={(e) => onChange(routeId, { buyCuilId: buyId, sellCuilId: e.target.value })}
            className="w-full min-h-[40px] bg-[#0B0E11] border border-[#2B3139] rounded-lg px-2 text-sm font-semibold text-[#EAECEF] focus:outline-none focus:border-[var(--accent)] truncate"
          >
            {cuilProfiles.map((c) => (
              <option key={c.id} value={c.id}>
                Venta: {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className={`text-xs font-semibold ${
          isSplit ? 'text-[#0ECB81]' : 'text-[#9CA3AF]'
        }`}
      >
        {summaryText}
      </div>
    </div>
  );
}
