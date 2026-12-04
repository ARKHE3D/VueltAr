import { useState, type FormEvent } from 'react';
import { BookOpen, Radar, Search, SlidersHorizontal, Users, Volume2, VolumeX } from 'lucide-react';
import {
  formatSignedArs,
  MAX_CUIL_TITULARES,
  type CuilProfile,
  type PriceMode,
} from '../utils/arbitrage';

interface ControlPanelProps {
  capitalInput: string;
  activeCapital: number;
  onCapitalInputChange: (val: string) => void;
  onSelectPreset: (amount: number) => void;
  onScanSubmit: (e: FormEvent) => void;
  priceMode: PriceMode;
  onPriceModeChange: (mode: PriceMode) => void;
  validationError: string | null;
  isLoading: boolean;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  parallelProfitPotential: number;
  profitableRoutesCount: number;
  cuilProfiles: CuilProfile[];
  goalSoundEnabled: boolean;
  onToggleGoalSound: () => void;
  onOpenCuils: () => void;
  onOpenAcademy: () => void;
}

const CAPITAL_PRESETS = [
  { label: '$100k', value: 100_000 },
  { label: '$500k', value: 500_000 },
  { label: '$1,5M', value: 1_500_000 },
] as const;

export function ControlPanel({
  capitalInput,
  activeCapital,
  onCapitalInputChange,
  onSelectPreset,
  onScanSubmit,
  priceMode,
  onPriceModeChange,
  validationError,
  isLoading,
  searchQuery,
  onSearchQueryChange,
  parallelProfitPotential,
  profitableRoutesCount,
  cuilProfiles,
  goalSoundEnabled,
  onToggleGoalSound,
  onOpenCuils,
  onOpenAcademy,
}: ControlPanelProps) {
  const [showFilters, setShowFilters] = useState(false);

  return (
    <section
      aria-label="Capital de trabajo y escaneo"
      className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-3.5 sm:p-4 space-y-3 transition-all duration-500"
    >
      {/* Top concise profitability summary */}
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="capital-input"
          className="text-sm font-extrabold text-[#EAECEF]"
        >
          Capital (ARS)
        </label>
        <span className="text-sm font-mono tabular-nums font-extrabold text-[#0ECB81]">
          {profitableRoutesCount} rentables · {formatSignedArs(parallelProfitPotential)}
        </span>
      </div>

      <form onSubmit={onScanSubmit} noValidate className="space-y-2.5">
        {/* Big touch-friendly capital input + presets */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div
            className={`flex items-center flex-1 min-w-0 bg-[#0B0E11] border rounded-xl px-3 focus-within:ring-2 transition-colors ${
              validationError
                ? 'border-[#F6465D] focus-within:ring-[#F6465D]/40'
                : 'border-[#2B3139] focus-within:border-[var(--accent)] focus-within:ring-[var(--accent-glow)]'
            }`}
          >
            <span
              className="font-mono text-lg font-extrabold theme-accent-text select-none pr-1.5"
              aria-hidden="true"
            >
              $
            </span>
            <input
              id="capital-input"
              name="capital"
              type="text"
              inputMode="decimal"
              value={capitalInput}
              onChange={(e) => onCapitalInputChange(e.target.value)}
              placeholder="500.000"
              aria-invalid={validationError ? 'true' : 'false'}
              aria-describedby={validationError ? 'capital-error' : undefined}
              className="w-full min-h-[48px] bg-transparent font-mono tabular-nums text-xl font-extrabold text-[#EAECEF] placeholder:text-[#5E6673] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 sm:w-auto shrink-0">
            {CAPITAL_PRESETS.map((preset) => {
              const isSelected = activeCapital === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onSelectPreset(preset.value)}
                  className={`min-h-[44px] sm:min-h-[48px] px-3 rounded-xl font-mono tabular-nums text-sm font-extrabold transition-all border ${
                    isSelected
                      ? 'theme-accent-soft'
                      : 'bg-[#0B0E11] border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Focused Primary Actions Row */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[46px] sm:flex-1 inline-flex items-center justify-center gap-2 px-4 rounded-xl disabled:opacity-60 font-extrabold text-sm theme-accent-btn"
          >
            <Radar className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isLoading ? 'Escaneando...' : 'Escanear'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCuils}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] border border-[#2B3139] text-sm font-bold text-[#EAECEF] transition-colors whitespace-nowrap"
          >
            <Users className="w-4 h-4 theme-accent-text shrink-0" aria-hidden="true" />
            <span>
              Mis CUILs ({cuilProfiles.length}/{MAX_CUIL_TITULARES})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowFilters((p) => !p)}
            aria-expanded={showFilters}
            className={`col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 rounded-xl border text-sm font-bold transition-colors whitespace-nowrap ${
              showFilters || searchQuery || priceMode === 'total'
                ? 'theme-accent-soft'
                : 'bg-[#0B0E11] border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Opciones</span>
          </button>
        </div>

        {/* Collapsible Secondary Options (Price mode, Search, Goal Sound, Guide) */}
        {showFilters && (
          <div className="pt-2.5 border-t border-[#2B3139] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="relative">
              <label htmlFor="exchange-search" className="sr-only">
                Buscar exchange
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]"
                aria-hidden="true"
              />
              <input
                id="exchange-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Filtrar billetera..."
                className="w-full min-h-[44px] pl-9 pr-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm text-[#EAECEF] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div
              role="group"
              aria-label="Modo de cotización"
              className="grid grid-cols-2 p-1 bg-[#0B0E11] border border-[#2B3139] rounded-xl"
            >
              <button
                type="button"
                onClick={() => onPriceModeChange('base')}
                aria-pressed={priceMode === 'base'}
                className={`min-h-[36px] text-sm font-bold rounded-lg transition-colors ${
                  priceMode === 'base'
                    ? 'theme-accent-soft border'
                    : 'text-[#9CA3AF] border border-transparent'
                }`}
              >
                Punta base
              </button>
              <button
                type="button"
                onClick={() => onPriceModeChange('total')}
                aria-pressed={priceMode === 'total'}
                className={`min-h-[36px] text-sm font-bold rounded-lg transition-colors ${
                  priceMode === 'total'
                    ? 'theme-accent-soft border'
                    : 'text-[#9CA3AF] border border-transparent'
                }`}
              >
                Precio final
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleGoalSound}
              aria-pressed={goalSoundEnabled}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3 rounded-xl border text-sm font-bold transition-colors ${
                goalSoundEnabled
                  ? 'bg-[#0ECB81]/12 border-[#0ECB81]/45 text-[#0ECB81]'
                  : 'bg-[#0B0E11] border-[#2B3139] text-[#9CA3AF]'
              }`}
            >
              {goalSoundEnabled ? (
                <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>Voz y Gol: {goalSoundEnabled ? 'Activo' : 'Apagado'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAcademy}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] border border-[#2B3139] text-sm font-bold text-[#EAECEF] transition-colors"
            >
              <BookOpen className="w-4 h-4 theme-accent-text" aria-hidden="true" />
              <span>Guía rápida</span>
            </button>
          </div>
        )}

        {validationError && (
          <p id="capital-error" role="alert" className="text-sm text-[#F6465D] font-bold">
            {validationError}
          </p>
        )}
      </form>
    </section>
  );
}
