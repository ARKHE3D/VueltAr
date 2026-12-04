import {
  Bell,
  BellRing,
  Bot,
  History,
  LineChart,
  Radar,
  RefreshCw,
  Shield,
  User,
} from 'lucide-react';
import type { SafeOperator } from '../context/AuthContext';
import type { AlertPermissionState } from '../lib/pushNotifications';
import {
  computeOperatorLevel,
  type ArgentinaMarketStatus,
} from '../utils/arbitrage';

export type ActiveSection = 'rutas' | 'bot' | 'cotizaciones' | 'historial';

interface HeaderProps {
  activeSection: ActiveSection;
  onSelectSection: (section: ActiveSection) => void;
  onRefresh: () => void;
  isLoading: boolean;
  operator: SafeOperator | null;
  isSignedIn: boolean;
  isAdmin: boolean;
  xp: number;
  marketStatus: ArgentinaMarketStatus;
  alertPermission: AlertPermissionState;
  onActivateAlerts: () => void;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
  onOpenMasterAccess: () => void;
}

export function Header({
  activeSection,
  onSelectSection,
  onRefresh,
  isLoading,
  operator,
  isSignedIn,
  isAdmin,
  xp,
  marketStatus,
  alertPermission,
  onActivateAlerts,
  onOpenAuth,
  onOpenAdmin,
  onOpenMasterAccess,
}: HeaderProps) {
  const navItems: { id: ActiveSection; label: string; icon: typeof Radar }[] = [
    { id: 'rutas', label: 'Radar', icon: Radar },
    { id: 'bot', label: 'Bot', icon: Bot },
    { id: 'cotizaciones', label: 'Precios', icon: LineChart },
    { id: 'historial', label: 'Historial', icon: History },
  ];

  const levelMeta = computeOperatorLevel(xp);
  const alertsGranted = alertPermission === 'granted';

  const accountLabel = operator
    ? operator.nombre.split(' ')[0].slice(0, 10)
    : isSignedIn
    ? 'Perfil'
    : 'Ingresar';

  return (
    <>
      <header className="border-b border-[#2B3139] bg-[#0B0E11]/95 backdrop-blur-md sticky top-0 z-30 transition-all duration-500">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-13 flex items-center justify-between gap-2 sm:gap-5">
          {/* Zona 1: Marca VueltaAR + estado del mercado */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onOpenMasterAccess}
              aria-label={isAdmin ? 'VueltaAR — Abrir Panel Maestro' : 'VueltaAR — Entrar en Modo Maestro'}
              title={isAdmin ? 'Abrir Panel Maestro' : 'Tocá para entrar en Modo Maestro'}
              className="text-xl font-extrabold tracking-tight text-[#EAECEF] hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded px-1 py-1 cursor-pointer"
            >
              Vuelta<span className="theme-accent-text">AR</span>
            </button>

            <span
              data-testid="market-status-pill"
              title={marketStatus.scheduleLabel}
              className="inline-flex items-center text-xs sm:text-sm font-bold whitespace-nowrap truncate theme-accent-text"
            >
              {marketStatus.pillLabel}
            </span>
          </div>

          {/* Zona 2: Navegación escritorio */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`text-sm font-bold transition-colors whitespace-nowrap shrink-0 py-1.5 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    isActive
                      ? 'theme-accent-text border-[var(--accent)]'
                      : 'text-[#9CA3AF] border-transparent hover:text-[#EAECEF]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: Acciones rápidas táctiles */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onActivateAlerts}
              data-testid="activate-alerts-btn"
              aria-label={alertsGranted ? 'Alertas activas' : 'Activar alertas'}
              title={
                alertsGranted
                  ? 'Alertas activas para diferencias mayores a 1,5%'
                  : 'Activar avisos cuando haya diferencias mayores a 1,5%'
              }
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] min-w-[40px] text-xs sm:text-sm font-bold rounded-lg border transition-all whitespace-nowrap shrink-0 ${
                alertsGranted
                  ? 'bg-[#0ECB81]/15 border-[#0ECB81]/50 text-[#0ECB81]'
                  : 'theme-accent-soft'
              }`}
            >
              {alertsGranted ? (
                <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {alertsGranted ? 'Alertas activas' : 'Alertas'}
              </span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                aria-label="Panel Maestro"
                title="Abrir Panel Maestro (Ganancias, Mejores Ganadores y Publicidad)"
                className="inline-flex items-center justify-center gap-1 px-2.5 min-h-[40px] min-w-[40px] text-xs sm:text-sm font-bold text-[#FCD535] bg-[#FCD535]/15 border border-[#FCD535]/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Shield className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Maestro</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAuth}
              aria-label={`Cuenta ${accountLabel}, Nivel ${levelMeta.level}`}
              title={`${levelMeta.title} (${xp} Pts)`}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] text-xs sm:text-sm font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 theme-level-badge"
            >
              <User className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{accountLabel}</span>
              <span className="font-mono tabular-nums text-xs font-extrabold">
                N{levelMeta.level}
              </span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Actualizar precios"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 min-h-[40px] min-w-[40px] text-xs sm:text-sm font-extrabold rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0 theme-accent-btn"
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {isLoading ? 'Cargando' : 'Actualizar'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Barra inferior táctil móvil */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0E11]/95 backdrop-blur-md border-t border-[#2B3139] pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-colors ${
                  isActive ? 'theme-accent-text' : 'text-[#9CA3AF]'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
