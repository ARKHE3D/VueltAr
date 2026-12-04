import { useState } from 'react';
import { Check, Plus, Trash2, Users, X } from 'lucide-react';
import {
  CUIL_COLOR_OPTIONS,
  formatArs,
  getCuilColorMeta,
  MAX_CUIL_TITULARES,
  type CuilColorId,
  type CuilProfile,
  type CuilTrackRole,
} from '../utils/arbitrage';

export interface PlatformOption {
  id: string;
  label: string;
}

export const SUPPORTED_PLATFORMS: PlatformOption[] = [
  { id: 'fiwind', label: 'Fiwind' },
  { id: 'binancep2p', label: 'Binance P2P' },
  { id: 'binance', label: 'Binance Directo' },
  { id: 'lemoncash', label: 'Lemon Cash' },
  { id: 'bybit', label: 'Bybit Directo' },
  { id: 'bybitp2p', label: 'Bybit P2P' },
  { id: 'okexp2p', label: 'OKX P2P' },
  { id: 'belo', label: 'Belo' },
  { id: 'ripio', label: 'Ripio' },
  { id: 'satoshitango', label: 'SatoshiTango' },
  { id: 'letsbit', label: "Let'sBit" },
  { id: 'tiendacrypto', label: 'TiendaCrypto' },
];

interface AccountsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeAccounts: Record<string, boolean>;
  onToggleAccount: (id: string) => void;
  onApplyPreset: (preset: 'basico' | 'todas') => void;
  filterByMyAccounts: boolean;
  onToggleFilterByMyAccounts: () => void;
  cuilProfiles: CuilProfile[];
  onAddCuil: (name: string, color: CuilColorId, trackRole?: CuilTrackRole) => void;
  onUpdateCuilColor: (id: string, color: CuilColorId) => void;
  onRemoveCuil: (id: string) => void;
  onResetCuilUsage: () => void;
}

export function AccountsModal({
  isOpen,
  onClose,
  activeAccounts,
  onToggleAccount,
  onApplyPreset,
  filterByMyAccounts,
  onToggleFilterByMyAccounts,
  cuilProfiles,
  onAddCuil,
  onUpdateCuilColor,
  onRemoveCuil,
  onResetCuilUsage,
}: AccountsModalProps) {
  const [newCuilName, setNewCuilName] = useState('');
  const [newCuilColor, setNewCuilColor] = useState<CuilColorId>('sky');
  const [showPlatforms, setShowPlatforms] = useState(false);

  if (!isOpen) return null;

  const canAddMore = cuilProfiles.length < MAX_CUIL_TITULARES;

  const handleAdd = () => {
    if (!canAddMore) return;
    const trimmed = newCuilName.trim();
    const defaultName = `Titular ${cuilProfiles.length + 1}`;
    onAddCuil(trimmed || defaultName, newCuilColor, cuilProfiles.length === 1 ? 'mep' : 'crypto');
    setNewCuilName('');
    const nextColorIdx = (cuilProfiles.length + 1) % CUIL_COLOR_OPTIONS.length;
    setNewCuilColor(CUIL_COLOR_OPTIONS[nextColorIdx].id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="accounts-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-slate-900 border border-emerald-500/50 rounded-2xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-emerald-400">
              Gestión Multi-CUIL ({cuilProfiles.length}/{MAX_CUIL_TITULARES} Titulares)
            </span>
            <h2 id="accounts-modal-title" className="text-lg font-bold text-slate-50 mt-0.5">
              👥 Mis CUILs — Titulares y Colores
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gestión de CUILs"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Users className="w-4 h-4 text-sky-400" aria-hidden="true" />
              <span>Agregá hasta 3 titulares (nombre y color identificador)</span>
            </div>
            <button
              type="button"
              onClick={onResetCuilUsage}
              className="text-xs text-slate-300 hover:text-slate-100 underline py-1"
            >
              Reiniciar cupos
            </button>
          </div>

          <div className="space-y-2 text-xs">
            {cuilProfiles.map((c, idx) => {
              const colorMeta = getCuilColorMeta(c.color);
              const pct = Math.min(100, Math.round((c.used / Math.max(1, c.limit)) * 100));
              return (
                <div
                  key={c.id}
                  className="bg-slate-900 border border-slate-700/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-3 h-3 rounded-full shrink-0 ${colorMeta.dotClass}`}
                          aria-hidden="true"
                        />
                        <span className="font-bold text-slate-100 truncate">{c.name}</span>
                      </div>
                      <span className="font-mono tabular-nums text-xs text-emerald-400 shrink-0">
                        {formatArs(c.used)} / {formatArs(c.limit)} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="flex items-center gap-1" role="group" aria-label={`Color de ${c.name}`}>
                      {CUIL_COLOR_OPTIONS.map((opt) => {
                        const active = colorMeta.id === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateCuilColor(c.id, opt.id)}
                            aria-label={`Asignar color ${opt.label} a ${c.name}`}
                            aria-pressed={active}
                            className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform ${
                              opt.dotClass
                            } ${active ? 'ring-2 ring-white scale-110' : 'opacity-60 hover:opacity-100'}`}
                          >
                            {active && <Check className="w-3 h-3 text-slate-950 stroke-[3]" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>

                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => onRemoveCuil(c.id)}
                        aria-label={`Eliminar ${c.name}`}
                        className="p-1.5 text-rose-400 hover:text-rose-300 transition-colors ml-1"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {canAddMore ? (
            <div className="pt-1 space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newCuilName}
                  onChange={(e) => setNewCuilName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAdd();
                    }
                  }}
                  placeholder={`Nombre del Titular ${cuilProfiles.length + 1} (ej: Titular B / Socio)`}
                  className="flex-1 min-h-[44px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={handleAdd}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm whitespace-nowrap transition-colors"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Agregar Titular</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span>Color identificador:</span>
                {CUIL_COLOR_OPTIONS.map((opt) => {
                  const selected = newCuilColor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewCuilColor(opt.id)}
                      aria-label={`Color ${opt.label}`}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg border text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-slate-800 border-slate-400 text-slate-50'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${opt.dotClass}`} aria-hidden="true" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-amber-300 font-medium pt-1">
              Máximo de {MAX_CUIL_TITULARES} titulares alcanzado. Eliminá uno si querés reemplazarlo.
            </p>
          )}
        </div>

        <div className="border-t border-slate-800 pt-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowPlatforms((p) => !p)}
            aria-expanded={showPlatforms}
            className="text-xs font-semibold text-sky-400 hover:text-sky-300"
          >
            {showPlatforms
              ? 'Ocultar filtro de plataformas activas'
              : 'Configurar plataformas activas y filtro por cuentas'}
          </button>

          {showPlatforms && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onApplyPreset('basico')}
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs border border-slate-700 transition-colors"
                >
                  Perfil Básico (3 apps)
                </button>
                <button
                  type="button"
                  onClick={() => onApplyPreset('todas')}
                  className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40 font-semibold text-xs transition-colors"
                >
                  Activar Todas las Plataformas
                </button>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/70 border border-slate-700 cursor-pointer text-xs">
                <span className="font-medium text-slate-200">
                  Mostrar únicamente rutas entre mis cuentas activas
                </span>
                <input
                  type="checkbox"
                  checked={filterByMyAccounts}
                  onChange={onToggleFilterByMyAccounts}
                  className="w-4 h-4 accent-emerald-500"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {SUPPORTED_PLATFORMS.map((plat) => (
                  <label
                    key={plat.id}
                    className="flex items-center gap-2 p-2 rounded-xl bg-slate-800/60 border border-slate-700/80 hover:border-emerald-500/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(activeAccounts[plat.id])}
                      onChange={() => onToggleAccount(plat.id)}
                      className="accent-emerald-500 w-4 h-4"
                    />
                    <span className="font-medium text-slate-100 truncate">{plat.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs uppercase transition-colors"
        >
          Listo — Volver al Centro de Comando
        </button>
      </div>
    </div>
  );
}
