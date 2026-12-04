import { ArrowRight, Clock, Flame, Volume2, VolumeX, X } from 'lucide-react';
import { formatArs, formatSignedPct } from '../utils/arbitrage';

export interface BestRoundAlertPayload {
  id: string;
  kind: 'usdt' | 'chain' | 'dollar';
  kindLabel: string;
  title: string;
  subtitle: string;
  netProfitArs: number;
  netSpreadPct: number;
  capitalArs: number;
  estimatedMinutes: string;
  detectedAtMs: number;
}

interface BestRoundAlertModalProps {
  payload: BestRoundAlertPayload | null;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onSpeakNow: () => void;
  onGoToRound: (payload: BestRoundAlertPayload) => void;
  onClose: () => void;
}

export function BestRoundAlertModal({
  payload,
  voiceEnabled,
  onToggleVoice,
  onSpeakNow,
  onGoToRound,
  onClose,
}: BestRoundAlertModalProps) {
  if (!payload) return null;

  const isHot = payload.netSpreadPct >= 1.5;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="best-round-popup-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-[#161A1E] border border-[#0ECB81]/60 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
        {/* Top bar: kicker + close */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FCD535]">
              <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isHot ? 'Vuelta picante detectada' : 'Vuelta más rentable ahora'}</span>
            </div>
            <h2
              id="best-round-popup-title"
              className="text-lg font-black text-[#EAECEF] leading-tight"
            >
              {payload.title}
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              {payload.kindLabel} · {payload.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar alerta"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#0B0E11] border border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF] shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Core profit readout */}
        <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-4 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-xs text-[#9CA3AF]">Ganancia neta estimada</div>
              <div className="font-mono tabular-nums text-3xl font-black text-[#0ECB81] leading-none mt-1">
                +{formatArs(payload.netProfitArs)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#9CA3AF]">Diferencia neta</div>
              <div className="font-mono tabular-nums text-xl font-black text-[#FCD535] mt-1">
                {formatSignedPct(payload.netSpreadPct)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#2B3139] text-xs text-[#B7BDC6]">
            <span>
              Capital: <strong className="font-mono text-[#EAECEF]">{formatArs(payload.capitalArs)}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#00D1FF]" aria-hidden="true" />
              <span>{payload.estimatedMinutes}</span>
            </span>
          </div>
        </div>

        <p className="text-xs text-[#D1D5DB] leading-relaxed">
          Los precios en Argentina se mueven rápido. Tocá el botón de abajo para ir directo a esta vuelta, destapar el paso a paso exacto y no perder la diferencia.
        </p>

        {/* Primary thumb-zone actions */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onGoToRound(payload)}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#0ECB81] hover:brightness-110 active:scale-[0.99] text-[#0B0E11] font-extrabold text-sm transition-all"
          >
            <span>Ir a operar esta vuelta ahora</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onSpeakNow}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#1E2329] border border-[#2B3139] text-xs font-extrabold text-[#FCD535]"
            >
              <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Escuchar aviso</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoice}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#1E2329] border border-[#2B3139] text-xs font-bold text-[#B7BDC6]"
            >
              {voiceEnabled ? (
                <>
                  <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Silenciar voz</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-[#0ECB81] shrink-0" aria-hidden="true" />
                  <span>Activar voz</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
