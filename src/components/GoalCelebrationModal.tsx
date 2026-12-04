import { useState } from 'react';
import { Check, Share2, Snowflake, Volume2, VolumeX, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatArs, formatSignedArs, formatSignedPct } from '../utils/arbitrage';

export interface GoalCelebrationPayload {
  profitArs: number;
  spreadPct: number;
  capitalArs: number;
  routeHint: string;
  isChain?: boolean;
}

interface GoalCelebrationModalProps {
  payload: GoalCelebrationPayload | null;
  goalSoundEnabled: boolean;
  snowballRoundNumber: number;
  referralCode?: string | null;
  onToggleSound: () => void;
  onChainSnowball: (profitArs: number) => void;
  onReplayGoalAudio: (profitArs: number) => void;
  onClose: () => void;
}

export function GoalCelebrationModal({
  payload,
  goalSoundEnabled,
  snowballRoundNumber,
  referralCode,
  onToggleSound,
  onChainSnowball,
  onReplayGoalAudio,
  onClose,
}: GoalCelebrationModalProps) {
  const [copied, setCopied] = useState(false);

  if (!payload) return null;

  const compoundedCapital = Math.round(payload.capitalArs + payload.profitArs);

  const handleCopyTicket = async () => {
    const refLine = referralCode
      ? `🎁 Entrá con mi código ${referralCode} y ganá destapes gratis: ${window.location.origin}/?ref=${referralCode}`
      : '🔥 Operando en vivo con VueltaAR';
    const shareText = [
      `⚽ ¡GOLAZO EN VUELTAAR! ${formatSignedArs(payload.profitArs)} limpios (${formatSignedPct(payload.spreadPct)})`,
      `💰 Capital: ${formatArs(payload.capitalArs)} → Nuevo capital: ${formatArs(compoundedCapital)}`,
      payload.isChain
        ? '🔗 Modalidad: Cadena en 3 pasos Multi-Moneda'
        : '📡 Modalidad: Radar VueltaAR en vivo',
      refLine,
    ].join('\n');

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="goal-celebration-title"
      >
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.94 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24 }}
          className="w-full max-w-md bg-[#161A1E] border-2 border-[#0ECB81] rounded-2xl p-5 shadow-[0_0_50px_rgba(14,203,129,0.28)] space-y-4 relative overflow-hidden"
        >
          {/* Top Bar: Sound toggle & Close */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleSound}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-xs font-bold text-[#EAECEF]"
            >
              {goalSoundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-[#0ECB81]" aria-hidden="true" />
                  <span>Grito de Gol: Activo</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-[#9CA3AF]" aria-hidden="true" />
                  <span>Sonido silenciado</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar celebración"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#0B0E11] border border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Stadium Scoreboard Celebration */}
          <div className="text-center space-y-2 py-1">
            <motion.button
              type="button"
              onClick={() => onReplayGoalAudio(payload.profitArs)}
              whileTap={{ scale: 0.92 }}
              title="Tocar para volver a gritar gol"
              className="mx-auto w-16 h-16 rounded-2xl bg-[#0ECB81]/15 border-2 border-[#0ECB81] flex items-center justify-center text-3xl shadow-lg"
            >
              ⚽
            </motion.button>

            <div
              id="goal-celebration-title"
              className="text-2xl sm:text-3xl font-black tracking-tight text-[#0ECB81]"
            >
              ¡GOOOOOLAZO!
            </div>

            <div className="font-mono tabular-nums text-3xl sm:text-4xl font-black text-[#EAECEF]">
              {formatSignedArs(payload.profitArs)}
            </div>

            <p className="text-sm text-[#B7BDC6]">
              Diferencia neta{' '}
              <strong className="text-[#0ECB81] font-mono">
                {formatSignedPct(payload.spreadPct)}
              </strong>{' '}
              · {payload.routeHint}
            </p>
          </div>

          {/* 1-Tap Snowball Auto-Compounding CTA */}
          <div className="bg-[#0B0E11] border border-[#00D1FF]/45 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-[#00D1FF] flex items-center gap-1.5">
                <Snowflake className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>MODO BOLA DE NIEVE (Interés compuesto)</span>
              </span>
              {snowballRoundNumber > 0 && (
                <span className="font-mono font-bold text-[#FCD535]">
                  Vuelta #{snowballRoundNumber + 1}
                </span>
              )}
            </div>
            <p className="text-sm text-[#D1D5DB] leading-snug">
              Sumá esta ganancia directo a tu capital y escaneá la próxima vuelta con{' '}
              <strong className="text-[#EAECEF] font-mono">
                {formatArs(compoundedCapital)}
              </strong>
              .
            </p>
            <button
              type="button"
              onClick={() => onChainSnowball(payload.profitArs)}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#00D1FF] hover:brightness-110 text-[#0B0E11] font-extrabold text-sm transition-all"
            >
              <Snowflake className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Encadenar Bola de Nieve ({formatArs(compoundedCapital)})</span>
            </button>
          </div>

          {/* Share Ticket + Close */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyTicket()}
              className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#1E2329] hover:bg-[#252B33] border border-[#2B3139] text-sm font-extrabold text-[#EAECEF]"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#0ECB81]" aria-hidden="true" />
                  <span className="text-[#0ECB81]">¡Copiado!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4 text-[#FCD535]" aria-hidden="true" />
                  <span>Comprobante Ganador</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] inline-flex items-center justify-center px-3 rounded-xl bg-[#0ECB81] hover:brightness-110 text-[#0B0E11] font-extrabold text-sm"
            >
              Seguir en Radar
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
