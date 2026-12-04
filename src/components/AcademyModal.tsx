import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { AFFILIATE_PLATFORMS } from '../config/affiliates';

interface AcademyModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeAccounts: Record<string, boolean>;
  onMarkReady: (key: string) => void;
}

export function AcademyModal({
  isOpen,
  onClose,
  activeAccounts,
  onMarkReady,
}: AcademyModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="academy-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-slate-900 border border-sky-500/50 rounded-2xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-sky-400">Guía de Plataformas</span>
            <h2 id="academy-modal-title" className="text-lg font-bold text-slate-50 mt-0.5">
              Apps gratuitas recomendadas para operar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía de apps"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Con tener <strong>Fiwind</strong> y <strong>Binance P2P</strong> (o <strong>Lemon Cash</strong>) ya podés capturar la mayoría de las rutas reales detectadas en CriptoYa.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[55vh] overflow-y-auto pr-1">
          {AFFILIATE_PLATFORMS.map((app) => {
            const ready = Boolean(activeAccounts[app.key]);
            return (
              <div
                key={app.key}
                className={`bg-slate-800/70 border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                  ready ? 'border-emerald-500/60' : 'border-slate-700'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-sky-400">{app.stage}</span>
                    <span className={ready ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                      {ready ? 'Activa' : app.badge}
                    </span>
                  </div>
                  <div className="text-base font-bold text-slate-50">{app.name}</div>
                  <p className="text-sm text-slate-300 leading-relaxed">{app.steps}</p>
                  <div className="text-xs font-mono text-amber-300/90">
                    Código referido: {app.referralCode}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-700/70">
                  <a
                    href={app.referralUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors"
                  >
                    <span>Crear cuenta</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onMarkReady(app.key)}
                    className={`min-h-[42px] px-3.5 rounded-lg font-bold text-sm transition-colors ${
                      ready
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    }`}
                  >
                    {ready ? 'Lista ✓' : 'Marcar Lista'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-slate-800/60 border border-amber-500/30 rounded-xl p-3 flex items-start gap-2.5 text-xs text-slate-300">
          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong className="text-amber-300">Consejo de seguridad:</strong> usá siempre cuentas bancarias y billeteras a tu propio nombre (mismo CUIL) para evitar demoras o retenciones.
          </span>
        </div>
      </div>
    </div>
  );
}
