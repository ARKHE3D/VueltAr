import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bot,
  CheckCircle2,
  ClipboardList,
  Crown,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BOT_PASS_PLANS } from '../config/affiliates';
import { formatArs } from '../utils/arbitrage';
import { speakArgentineWarning } from '../utils/audioAlert';

interface SafeBotConfig {
  exchangeId: 'binance' | 'bybit' | 'okx';
  pair: string;
  mode: 'SIMULACION' | 'REAL';
  hasCredentials: boolean;
  apiKeyMask: string;
  maxOrderUsdt: number;
  minSpreadPct: number;
  maxDailyLossUsdt: number;
  isActive: boolean;
  lastRunAt: string | null;
  lastStatus: string;
}

interface BotExecutionRecord {
  id: number;
  exchangeId: string;
  pair: string;
  mode: string;
  side: string;
  amountUsdt: number;
  buyPrice: number;
  sellPrice: number;
  spreadPct: number;
  estimatedProfitUsdt: number;
  status: string;
  note: string;
  createdAt: string;
}

interface BotStateData {
  config: SafeBotConfig;
  executions: BotExecutionRecord[];
  stats: {
    totalCycles: number;
    totalMovements?: number;
    profitableCycles: number;
    totalProfitUsdt: number;
    todayLossUsdt: number;
  };
}

interface BotPanelProps {
  onOpenAuth: () => void;
  onOpenBotPlans: () => void;
  onToast: (msg: string) => void;
}

type MovementFilter = 'TODOS' | 'OPERACIONES' | 'AJUSTES' | 'OMITIDOS';

interface PlatformDirectoryItem {
  id: 'binance' | 'bybit' | 'okx';
  label: string;
  platformUrl: string;
  walletUrl: string;
  settingsUrl: string;
  setupTip: string;
}

const EXCHANGE_OPTIONS: readonly PlatformDirectoryItem[] = [
  {
    id: 'binance',
    label: 'Binance',
    platformUrl: 'https://www.binance.com/es-AR/trade/USDT_ARS',
    walletUrl: 'https://www.binance.com/es-AR/my/wallet/account/main',
    settingsUrl: 'https://www.binance.com/es-AR/my/settings/api-management',
    setupTip:
      'En Binance: elegí clave generada por sistema, tildá "Habilitar lectura" y "Operación directa", y dejá destildado "Habilitar retiros".',
  },
  {
    id: 'bybit',
    label: 'Bybit',
    platformUrl: 'https://www.bybit.com/en/trade/spot/USDC/USDT',
    walletUrl: 'https://www.bybit.com/user/assets/home/overview',
    settingsUrl: 'https://www.bybit.com/app/user/api-management',
    setupTip:
      'En Bybit: creá clave de lectura y escritura solo para Mercado Directo, sin permisos de transferencia ni retiros.',
  },
  {
    id: 'okx',
    label: 'OKX',
    platformUrl: 'https://www.okx.com/es-la/trade-spot/usdc-usdt',
    walletUrl: 'https://www.okx.com/es-la/balance/overview',
    settingsUrl: 'https://www.okx.com/es-la/account/my-api',
    setupTip:
      'En OKX: creá la clave con permiso "Operar" y "Leer" solamente, guardá la frase de paso y dejá desactivado "Retirar".',
  },
] as const;

const PLATFORM_BY_ID: Record<string, PlatformDirectoryItem> = {
  binance: EXCHANGE_OPTIONS[0],
  bybit: EXCHANGE_OPTIONS[1],
  okx: EXCHANGE_OPTIONS[2],
};

const PAIR_OPTIONS = [
  'USDC/USDT',
  'DAI/USDT',
  'FDUSD/USDT',
  'BTC/USDT',
  'ETH/USDT',
  'USDT/ARS',
] as const;

function getMovementBadge(exec: BotExecutionRecord): {
  label: string;
  badgeClass: string;
  valueText: string;
  valueClass: string;
} {
  switch (exec.status) {
    case 'EJECUTADO':
      return {
        label: 'Orden real',
        badgeClass: 'bg-[#0ECB81]/15 text-[#0ECB81] border-[#0ECB81]/40',
        valueText: `+${exec.estimatedProfitUsdt.toFixed(2)} USDT`,
        valueClass: 'text-[#0ECB81]',
      };
    case 'SIMULADO':
      return {
        label: 'Simulación ganadora',
        badgeClass: 'bg-[#00D1FF]/15 text-[#00D1FF] border-[#00D1FF]/40',
        valueText: `+${exec.estimatedProfitUsdt.toFixed(2)} USDT`,
        valueClass: 'text-[#0ECB81]',
      };
    case 'ENCENDIDO':
      return {
        label: 'Bot encendido',
        badgeClass: 'bg-[#0ECB81]/15 text-[#0ECB81] border-[#0ECB81]/40',
        valueText: 'Activo',
        valueClass: 'text-[#0ECB81]',
      };
    case 'PAUSADO':
      return {
        label: 'Bot en pausa',
        badgeClass: 'bg-[#FCD535]/15 text-[#FCD535] border-[#FCD535]/40',
        valueText: 'Pausado',
        valueClass: 'text-[#FCD535]',
      };
    case 'AJUSTE':
      return {
        label: 'Configuración',
        badgeClass: 'bg-[#00D1FF]/15 text-[#00D1FF] border-[#00D1FF]/40',
        valueText: 'Guardado',
        valueClass: 'text-[#00D1FF]',
      };
    case 'ERROR':
      return {
        label: 'Alerta / Error',
        badgeClass: 'bg-[#F6465D]/15 text-[#F6465D] border-[#F6465D]/40',
        valueText: 'Revisar',
        valueClass: 'text-[#F6465D]',
      };
    default:
      return {
        label: 'Capital protegido',
        badgeClass: 'bg-[#FCD535]/15 text-[#FCD535] border-[#FCD535]/40',
        valueText: 'Sin entrada',
        valueClass: 'text-[#FCD535]',
      };
  }
}

function escapeCsvField(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function BotPanel({ onOpenAuth, onOpenBotPlans, onToast }: BotPanelProps) {
  const { firebaseUser, isMasterSession, operator, authFetch } = useAuth();
  const isSignedIn = Boolean(firebaseUser || isMasterSession);

  const [hasAccess, setHasAccess] = useState(false);
  const [botState, setBotState] = useState<BotStateData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunningCycle, setIsRunningCycle] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Campos de formulario
  const [exchangeId, setExchangeId] = useState<'binance' | 'bybit' | 'okx'>('binance');
  const [pair, setPair] = useState<string>('USDC/USDT');
  const [mode, setMode] = useState<'SIMULACION' | 'REAL'>('SIMULACION');
  const [maxOrderUsdt, setMaxOrderUsdt] = useState('100');
  const [minSpreadPct, setMinSpreadPct] = useState('0.15');
  const [maxDailyLossUsdt, setMaxDailyLossUsdt] = useState('15');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [movementFilter, setMovementFilter] = useState<MovementFilter>('TODOS');

  const selectedPlatform =
    PLATFORM_BY_ID[exchangeId] ?? EXCHANGE_OPTIONS[0];

  const filteredMovements = useMemo(() => {
    const list = botState?.executions ?? [];
    if (movementFilter === 'TODOS') return list;
    if (movementFilter === 'OPERACIONES') {
      return list.filter((e) => e.status === 'EJECUTADO' || e.status === 'SIMULADO');
    }
    if (movementFilter === 'AJUSTES') {
      return list.filter(
        (e) => e.status === 'AJUSTE' || e.status === 'ENCENDIDO' || e.status === 'PAUSADO'
      );
    }
    return list.filter((e) => e.status === 'OMITIDO' || e.status === 'ERROR');
  }, [botState?.executions, movementFilter]);

  const movementCounts = useMemo(() => {
    const list = botState?.executions ?? [];
    return {
      TODOS: list.length,
      OPERACIONES: list.filter((e) => e.status === 'EJECUTADO' || e.status === 'SIMULADO').length,
      AJUSTES: list.filter(
        (e) => e.status === 'AJUSTE' || e.status === 'ENCENDIDO' || e.status === 'PAUSADO'
      ).length,
      OMITIDOS: list.filter((e) => e.status === 'OMITIDO' || e.status === 'ERROR').length,
    };
  }, [botState?.executions]);

  const handleDownloadMovements = () => {
    if (!botState || botState.executions.length === 0) {
      onToast('Todavía no hay movimientos registrados para descargar.');
      return;
    }
    const headers = [
      'Fecha',
      'Hora',
      'Plataforma',
      'Par',
      'Movimiento',
      'Modo',
      'Monto_USDT',
      'Precio_Compra',
      'Precio_Venta',
      'Diferencia_Porcentaje',
      'Resultado_USDT',
      'Detalle',
    ];
    const rows = botState.executions.map((exec) => {
      const dateObj = new Date(exec.createdAt);
      const badge = getMovementBadge(exec);
      return [
        dateObj.toLocaleDateString('es-AR'),
        dateObj.toLocaleTimeString('es-AR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        PLATFORM_BY_ID[exec.exchangeId]?.label ?? exec.exchangeId.toUpperCase(),
        exec.pair,
        badge.label,
        exec.mode === 'REAL' ? 'Cuenta real' : 'Simulación',
        exec.amountUsdt,
        exec.buyPrice,
        exec.sellPrice,
        exec.spreadPct,
        exec.estimatedProfitUsdt,
        exec.note,
      ]
        .map(escapeCsvField)
        .join(',');
    });
    const csvContent = `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `registro-movimientos-bot-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast('Planilla de movimientos del Bot descargada.');
  };

  const hydrateForm = (cfg: SafeBotConfig) => {
    setExchangeId(cfg.exchangeId);
    setPair(cfg.pair);
    setMode(cfg.mode);
    setMaxOrderUsdt(String(cfg.maxOrderUsdt));
    setMinSpreadPct(String(cfg.minSpreadPct));
    setMaxDailyLossUsdt(String(cfg.maxDailyLossUsdt));
  };

  const loadBotState = useCallback(async () => {
    if (!isSignedIn) {
      setHasAccess(false);
      setBotState(null);
      return;
    }
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/bot/state');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo cargar el Bot Automático.');
      }
      setHasAccess(Boolean(data.hasAccess));
      if (data.state) {
        setBotState(data.state as BotStateData);
        hydrateForm((data.state as BotStateData).config);
      } else {
        setBotState(null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error consultando el Bot Automático.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [authFetch, isSignedIn]);

  useEffect(() => {
    void loadBotState();
  }, [loadBotState, operator?.hasActiveBotPass, isMasterSession]);

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSaving(true);
    try {
      const res = await authFetch('/api/bot/config', {
        method: 'POST',
        body: JSON.stringify({
          exchangeId,
          pair,
          mode,
          apiKey: apiKey.trim() || undefined,
          apiSecret: apiSecret.trim() || undefined,
          passphrase: passphrase.trim() || undefined,
          maxOrderUsdt: Number(maxOrderUsdt),
          minSpreadPct: Number(minSpreadPct),
          maxDailyLossUsdt: Number(maxDailyLossUsdt),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo guardar la configuración.');
      }
      setBotState(data.state as BotStateData);
      setApiKey('');
      setApiSecret('');
      setPassphrase('');
      onToast('Configuración del Bot Automático guardada y cifrada.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error guardando configuración.';
      setErrorMsg(msg);
      speakArgentineWarning(`Ojo che: ${msg}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearKeys = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/bot/config', {
        method: 'POST',
        body: JSON.stringify({
          exchangeId,
          pair,
          mode: 'SIMULACION',
          clearCredentials: true,
          maxOrderUsdt: Number(maxOrderUsdt),
          minSpreadPct: Number(minSpreadPct),
          maxDailyLossUsdt: Number(maxDailyLossUsdt),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudieron borrar las claves.');
      }
      setBotState(data.state as BotStateData);
      hydrateForm((data.state as BotStateData).config);
      onToast('Claves eliminadas. El Bot volvió a modo Simulación.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error borrando claves.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async () => {
    if (!botState) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const nextActive = !botState.config.isActive;
      const res = await authFetch('/api/bot/toggle', {
        method: 'POST',
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo cambiar el estado del Bot.');
      }
      setBotState(data.state as BotStateData);
      onToast(nextActive ? 'Bot Automático encendido.' : 'Bot Automático en pausa.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error cambiando estado.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunCycle = async () => {
    setIsRunningCycle(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/bot/run-cycle', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo ejecutar el ciclo.');
      }
      setBotState(data.state as BotStateData);
      const exec = data.execution as BotExecutionRecord;
      if (exec.status === 'SIMULADO' || exec.status === 'EJECUTADO') {
        onToast(
          `Ciclo completado (${exec.pair}): +${exec.estimatedProfitUsdt.toFixed(2)} USDT estimados.`
        );
        speakArgentineWarning(
          `¡Bien ahí che! El bot automático encontró una diferencia de ${exec.spreadPct.toFixed(
            2
          )} por ciento en ${exec.pair.replace('/', ' contra ')}.`,
          { tone: 'urgent' }
        );
      } else {
        onToast(exec.note || 'Ciclo revisado: capital protegido.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error ejecutando ciclo.';
      setErrorMsg(msg);
      speakArgentineWarning(`Che, el bot frenó por seguridad: ${msg}`);
    } finally {
      setIsRunningCycle(false);
    }
  };

  return (
    <section aria-label="Bot Automático" className="space-y-4">
      {/* Encabezado explicativo */}
      <div className="bg-[#161A1E] border border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#00D1FF]">
              <Bot className="w-4 h-4" aria-hidden="true" />
              <span>OPERACIÓN AUTOMÁTICA SIN CUSTODIA</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#EAECEF]">
              Bot Automático VueltaAR
            </h1>
            <p className="text-sm text-[#B7BDC6] leading-relaxed">
              Tu plata <strong className="text-[#EAECEF]">nunca sale de tu cuenta</strong>. El bot
              se conecta a tu propia billetera en Binance, Bybit u OKX usando claves solo de
              operación (con <strong className="text-[#0ECB81]">retiros bloqueados</strong>) y
              respeta tu tope máximo por orden y pérdida diaria.
            </p>
          </div>
          {isMasterSession && (
            <span className="shrink-0 text-xs font-extrabold text-[#FCD535] bg-[#FCD535]/15 border border-[#FCD535]/40 rounded-lg px-2.5 py-1">
              Acceso Maestro $0
            </span>
          )}
        </div>

        {/* 3 garantías clave */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3 text-xs text-[#D1D5DB]">
            <div className="font-extrabold text-[#0ECB81] flex items-center gap-1.5 mb-0.5">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Cero custodia de fondos</span>
            </div>
            Vos cargás y retirás en tu propia casa de cambio. Nadie puede mover tu saldo afuera.
          </div>
          <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3 text-xs text-[#D1D5DB]">
            <div className="font-extrabold text-[#00D1FF] flex items-center gap-1.5 mb-0.5">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Simulación en vivo gratis</span>
            </div>
            Probá tu estrategia primero con precios reales en vivo y $0 de riesgo antes de pasar a real.
          </div>
          <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3 text-xs text-[#D1D5DB]">
            <div className="font-extrabold text-[#FCD535] flex items-center gap-1.5 mb-0.5">
              <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Claves cifradas en servidor</span>
            </div>
            Se guardan cifradas de extremo a extremo y jamás vuelven a mostrarse completas.
          </div>
        </div>
      </div>

      {/* Caso 1: Usuario no ingresó */}
      {!isSignedIn && (
        <div className="bg-[#161A1E] border border-[#FCD535]/45 rounded-2xl p-5 text-center space-y-3">
          <Lock className="w-8 h-8 text-[#FCD535] mx-auto" aria-hidden="true" />
          <div className="text-base font-black text-[#EAECEF]">
            Ingresá a tu cuenta para activar el Bot Automático
          </div>
          <p className="text-sm text-[#B7BDC6]">
            Si sos el Administrador Maestro, ingresá con tu correo o tu Clave Maestra para tenerlo
            liberado sin costo.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[48px] px-6 rounded-xl bg-[#FCD535] hover:brightness-110 text-[#0B0E11] font-extrabold text-sm"
          >
            Ingresar o Acceso Maestro
          </button>
        </div>
      )}

      {/* Caso 2: Usuario conectado pero SIN Plan Bot */}
      {isSignedIn && !isLoading && !hasAccess && (
        <div className="bg-[#161A1E] border border-[#00D1FF]/45 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FCD535]">
              <Crown className="w-4 h-4" aria-hidden="true" />
              <span>PLAN EXCLUSIVO BOT AUTOMÁTICO</span>
            </div>
            <h2 className="text-lg font-black text-[#EAECEF]">
              El Bot Automático tiene su propio abono aparte del Pase Libre manual
            </h2>
            <p className="text-sm text-[#B7BDC6]">
              Incluye el Bot 24/7 en tu propia cuenta + Pase Libre ilimitado en todo el radar sin
              comisiones por vuelta.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BOT_PASS_PLANS.map((plan) => (
              <div
                key={plan.id}
                className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="text-xs font-extrabold text-[#00D1FF]">{plan.badge}</div>
                  <div className="text-base font-black text-[#EAECEF]">{plan.name}</div>
                  <div className="font-mono tabular-nums text-2xl font-black text-[#0ECB81]">
                    {formatArs(plan.priceArs)}
                  </div>
                  <ul className="space-y-1 text-xs text-[#D1D5DB] pt-1">
                    {plan.perks.map((perk) => (
                      <li key={perk}>✓ {perk}</li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onOpenBotPlans}
                  className="w-full min-h-[46px] rounded-xl bg-[#00D1FF] hover:brightness-110 text-[#0B0E11] font-extrabold text-sm"
                >
                  Activar {plan.name}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Caso 3: Usuario con Plan Bot o Acceso Maestro */}
      {isSignedIn && hasAccess && botState && (
        <div className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="bg-[#F6465D]/15 border border-[#F6465D]/50 rounded-xl px-4 py-3 text-sm font-semibold text-[#EAECEF]"
            >
              {errorMsg}
            </div>
          )}

          {/* Barra de control rápido y métricas */}
          <div className="bg-[#161A1E] border border-[#2B3139] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-[#9CA3AF]">Estado actual del Bot</div>
                <div className="text-base font-black flex items-center gap-2 mt-0.5">
                  <span
                    className={
                      botState.config.isActive ? 'text-[#0ECB81]' : 'text-[#FCD535]'
                    }
                  >
                    {botState.config.isActive ? '● Activo' : '● En pausa'}
                  </span>
                  <span className="text-xs font-mono text-[#9CA3AF]">
                    ({botState.config.mode === 'REAL' ? 'Cuenta real' : 'Simulación en vivo'})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleToggleActive()}
                  className={`flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 border ${
                    botState.config.isActive
                      ? 'bg-[#FCD535]/15 border-[#FCD535]/50 text-[#FCD535]'
                      : 'bg-[#0ECB81]/15 border-[#0ECB81]/50 text-[#0ECB81]'
                  }`}
                >
                  {botState.config.isActive ? (
                    <>
                      <Pause className="w-4 h-4" aria-hidden="true" />
                      <span>Pausar Bot</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Encender Bot</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isRunningCycle}
                  onClick={() => void handleRunCycle()}
                  className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#0ECB81] hover:brightness-110 disabled:opacity-60 text-[#0B0E11] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isRunningCycle ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isRunningCycle ? 'Buscando...' : 'Ejecutar ciclo ahora'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3">
                <div className="text-xs text-[#9CA3AF]">Ciclos revisados</div>
                <div className="font-mono tabular-nums text-lg font-black text-[#EAECEF]">
                  {botState.stats.totalCycles}
                </div>
              </div>
              <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3">
                <div className="text-xs text-[#9CA3AF]">Oportunidades</div>
                <div className="font-mono tabular-nums text-lg font-black text-[#00D1FF]">
                  {botState.stats.profitableCycles}
                </div>
              </div>
              <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3">
                <div className="text-xs text-[#9CA3AF]">Resultado (USDT)</div>
                <div className="font-mono tabular-nums text-lg font-black text-[#0ECB81]">
                  +{botState.stats.totalProfitUsdt.toFixed(2)}
                </div>
              </div>
              <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3">
                <div className="text-xs text-[#9CA3AF]">Pérdida hoy</div>
                <div className="font-mono tabular-nums text-lg font-black text-[#FCD535]">
                  {botState.stats.todayLossUsdt.toFixed(2)} / {botState.config.maxDailyLossUsdt}
                </div>
              </div>
            </div>
          </div>

          {/* Acceso directo a las plataformas y sus configuraciones */}
          <div className="bg-[#161A1E] border border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FCD535]">
                <Settings2 className="w-4 h-4" aria-hidden="true" />
                <span>ACCESO DIRECTO A PLATAFORMAS Y CONFIGURACIÓN</span>
              </div>
              <p className="text-xs sm:text-sm text-[#B7BDC6]">
                Entrá en un toque a tu casa de cambio para ver precios, controlar saldo o ir directo
                a la pantalla donde se crean las claves sin retiro.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {EXCHANGE_OPTIONS.map((plat) => {
                const isSelected = plat.id === exchangeId;
                return (
                  <div
                    key={plat.id}
                    className={`bg-[#0B0E11] rounded-xl p-3.5 space-y-2.5 border ${
                      isSelected ? 'border-[#00D1FF]/60' : 'border-[#2B3139]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-[#EAECEF]">{plat.label}</span>
                      {isSelected && (
                        <span className="text-[11px] font-extrabold text-[#00D1FF] bg-[#00D1FF]/15 border border-[#00D1FF]/40 rounded-md px-2 py-0.5">
                          Elegida
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <a
                        href={plat.platformUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#161A1E] hover:bg-[#1E2329] border border-[#2B3139] text-[#EAECEF] font-bold text-xs inline-flex items-center justify-between gap-2"
                      >
                        <span>Abrir plataforma {plat.label}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" aria-hidden="true" />
                      </a>

                      <a
                        href={plat.settingsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#00D1FF]/10 hover:bg-[#00D1FF]/20 border border-[#00D1FF]/40 text-[#00D1FF] font-extrabold text-xs inline-flex items-center justify-between gap-2"
                      >
                        <span>Configurar claves en {plat.label}</span>
                        <Settings2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </a>

                      <a
                        href={plat.walletUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full min-h-[38px] px-3 rounded-xl bg-transparent hover:bg-[#161A1E] border border-[#2B3139]/70 text-[#B7BDC6] font-semibold text-xs inline-flex items-center justify-between gap-2"
                      >
                        <span>Ver saldo en billetera</span>
                        <Wallet className="w-3.5 h-3.5 text-[#FCD535] shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Configuración */}
          <form
            onSubmit={(e) => void handleSaveConfig(e)}
            className="bg-[#161A1E] border border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <h2 className="text-base font-black text-[#EAECEF]">
              Configuración de estrategia y seguridad
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                  Casa de cambio
                </label>
                <select
                  value={exchangeId}
                  onChange={(e) =>
                    setExchangeId(e.target.value as 'binance' | 'bybit' | 'okx')
                  }
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-bold text-[#EAECEF]"
                >
                  {EXCHANGE_OPTIONS.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                  Par de monedas
                </label>
                <select
                  value={pair}
                  onChange={(e) => setPair(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono font-bold text-[#EAECEF]"
                >
                  {PAIR_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                  Modo de operación
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'SIMULACION' | 'REAL')}
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-bold text-[#EAECEF]"
                >
                  <option value="SIMULACION">Simulación en vivo ($0 riesgo)</option>
                  <option value="REAL">Cuenta real (claves sin retiro)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                  Monto máximo por orden (USDT)
                </label>
                <input
                  type="number"
                  min={10}
                  max={50000}
                  step={10}
                  value={maxOrderUsdt}
                  onChange={(e) => setMaxOrderUsdt(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono font-bold text-[#EAECEF]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                  Diferencia mínima para entrar (%)
                </label>
                <input
                  type="number"
                  min={0.05}
                  max={20}
                  step={0.05}
                  value={minSpreadPct}
                  onChange={(e) => setMinSpreadPct(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono font-bold text-[#EAECEF]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                  Tope de pérdida diaria (USDT)
                </label>
                <input
                  type="number"
                  min={5}
                  max={10000}
                  step={5}
                  value={maxDailyLossUsdt}
                  onChange={(e) => setMaxDailyLossUsdt(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono font-bold text-[#EAECEF]"
                />
              </div>
            </div>

            {/* Accesos rápidos a la plataforma elegida */}
            <div className="flex flex-col sm:flex-row gap-2">
              <a
                href={selectedPlatform.platformUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0B0E11] hover:bg-[#1E2329] border border-[#2B3139] text-xs font-bold text-[#EAECEF] inline-flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#0ECB81]" aria-hidden="true" />
                <span>Abrir {selectedPlatform.label} para operar / revisar</span>
              </a>
              <a
                href={selectedPlatform.settingsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0B0E11] hover:bg-[#1E2329] border border-[#00D1FF]/45 text-xs font-extrabold text-[#00D1FF] inline-flex items-center justify-center gap-2"
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ir a configuración de {selectedPlatform.label}</span>
              </a>
            </div>

            {/* Claves de conexión solo cuando elige Cuenta Real */}
            {mode === 'REAL' && (
              <div className="bg-[#0B0E11] border border-[#00D1FF]/40 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-[#00D1FF]">
                    Conexión segura a tu cuenta de {selectedPlatform.label}
                  </div>
                  {botState.config.hasCredentials && (
                    <button
                      type="button"
                      onClick={() => void handleClearKeys()}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#F6465D] hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Borrar claves ({botState.config.apiKeyMask})</span>
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#B7BDC6] leading-relaxed">
                  {selectedPlatform.setupTip}
                </p>
                <a
                  href={selectedPlatform.settingsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#00D1FF]/15 hover:bg-[#00D1FF]/25 border border-[#00D1FF]/50 text-[#00D1FF] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Ir directo a crear o configurar claves en {selectedPlatform.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                      Clave pública {botState.config.hasCredentials ? '(opcional cambiar)' : ''}
                    </label>
                    <input
                      type="text"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={
                        botState.config.hasCredentials
                          ? `Guardada: ${botState.config.apiKeyMask}`
                          : 'Pegá tu clave pública'
                      }
                      autoComplete="off"
                      className="w-full min-h-[44px] px-3 bg-[#161A1E] border border-[#2B3139] rounded-xl text-xs font-mono text-[#EAECEF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                      Clave secreta {botState.config.hasCredentials ? '(opcional cambiar)' : ''}
                    </label>
                    <input
                      type="password"
                      value={apiSecret}
                      onChange={(e) => setApiSecret(e.target.value)}
                      placeholder={
                        botState.config.hasCredentials
                          ? '•••••••••••• (cifrada)'
                          : 'Pegá tu clave secreta'
                      }
                      autoComplete="new-password"
                      className="w-full min-h-[44px] px-3 bg-[#161A1E] border border-[#2B3139] rounded-xl text-xs font-mono text-[#EAECEF]"
                    />
                  </div>
                </div>

                {exchangeId === 'okx' && (
                  <div>
                    <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                      Frase de paso (solo OKX)
                    </label>
                    <input
                      type="password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      placeholder="Frase de paso creada en OKX"
                      autoComplete="new-password"
                      className="w-full min-h-[44px] px-3 bg-[#161A1E] border border-[#2B3139] rounded-xl text-xs font-mono text-[#EAECEF]"
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[48px] rounded-xl bg-[#00D1FF] hover:brightness-110 disabled:opacity-60 text-[#0B0E11] font-extrabold text-sm inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{isSaving ? 'Guardando...' : 'Guardar configuración del Bot'}</span>
            </button>
          </form>

          {/* Registro completo de movimientos del Bot */}
          <div className="bg-[#161A1E] border border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0ECB81]">
                  <ClipboardList className="w-4 h-4" aria-hidden="true" />
                  <span>HISTORIAL AUDITADO EN BASE DE DATOS</span>
                </div>
                <h2 className="text-base font-black text-[#EAECEF]">
                  Registro de movimientos del Bot ({botState.executions.length})
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => void loadBotState()}
                  className="flex-1 sm:flex-none min-h-[40px] px-3 rounded-xl bg-[#0B0E11] hover:bg-[#1E2329] border border-[#2B3139] text-xs font-bold text-[#EAECEF] inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Actualizar</span>
                </button>
                <button
                  type="button"
                  disabled={botState.executions.length === 0}
                  onClick={handleDownloadMovements}
                  className="flex-1 sm:flex-none min-h-[40px] px-3 rounded-xl bg-[#0ECB81]/15 hover:bg-[#0ECB81]/25 disabled:opacity-50 border border-[#0ECB81]/45 text-xs font-extrabold text-[#0ECB81] inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Descargar planilla</span>
                </button>
              </div>
            </div>

            {/* Filtros sin barra de desplazamiento horizontal */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'TODOS', label: 'Todos', count: movementCounts.TODOS },
                  { id: 'OPERACIONES', label: 'Operaciones', count: movementCounts.OPERACIONES },
                  { id: 'AJUSTES', label: 'Ajustes y estado', count: movementCounts.AJUSTES },
                  { id: 'OMITIDOS', label: 'Protegido / Error', count: movementCounts.OMITIDOS },
                ] as const
              ).map((tab) => {
                const active = movementFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMovementFilter(tab.id)}
                    className={`min-h-[40px] px-2.5 rounded-xl text-xs font-extrabold border transition-colors ${
                      active
                        ? 'bg-[#00D1FF]/15 border-[#00D1FF] text-[#00D1FF]'
                        : 'bg-[#0B0E11] border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF]'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            {filteredMovements.length === 0 ? (
              <p className="text-sm text-[#9CA3AF] bg-[#0B0E11] border border-[#2B3139] rounded-xl p-4">
                {botState.executions.length === 0
                  ? 'Todavía no hay movimientos guardados. Cada vez que guardés una configuración, enciendas o pauses el Bot o ejecutes un ciclo, va a quedar registrado acá con fecha, hora y detalle.'
                  : 'No hay movimientos en esta categoría todavía.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredMovements.map((exec) => {
                  const badge = getMovementBadge(exec);
                  const platformInfo = PLATFORM_BY_ID[exec.exchangeId];
                  const hasPrices = exec.buyPrice > 0 || exec.sellPrice > 0;
                  const createdDate = new Date(exec.createdAt);
                  const formattedStamp = `${createdDate.toLocaleDateString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                  })} · ${createdDate.toLocaleTimeString('es-AR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}`;

                  return (
                    <div
                      key={exec.id}
                      className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${badge.badgeClass}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-xs sm:text-sm font-extrabold text-[#EAECEF]">
                            {platformInfo?.label ?? exec.exchangeId.toUpperCase()} · {exec.pair}
                          </span>
                          <span className="text-[11px] font-semibold text-[#9CA3AF]">
                            ({exec.mode === 'REAL' ? 'Real' : 'Simulación'})
                          </span>
                        </div>
                        <span className={`font-mono text-xs sm:text-sm font-black ${badge.valueClass}`}>
                          {badge.valueText}
                        </span>
                      </div>

                      <p className="text-xs text-[#D1D5DB] leading-relaxed">{exec.note}</p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#2B3139]/70 text-[11px] font-mono text-[#9CA3AF]">
                        <span>
                          {hasPrices
                            ? `Dif: ${exec.spreadPct.toFixed(2)}% · Compra ${exec.buyPrice} / Venta ${exec.sellPrice}${
                                exec.amountUsdt > 0 ? ` · ${exec.amountUsdt} USDT` : ''
                              }`
                            : `Tope: ${exec.amountUsdt} USDT · Dif. mín.: ${exec.spreadPct.toFixed(2)}%`}
                        </span>
                        <span>{formattedStamp}</span>
                      </div>

                      {platformInfo && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <a
                            href={platformInfo.platformUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#161A1E] hover:bg-[#1E2329] border border-[#2B3139] text-[11px] font-bold text-[#EAECEF] inline-flex items-center gap-1.5"
                          >
                            <span>Verificar en {platformInfo.label}</span>
                            <ExternalLink className="w-3 h-3 text-[#0ECB81]" aria-hidden="true" />
                          </a>
                          <a
                            href={platformInfo.settingsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#161A1E] hover:bg-[#1E2329] border border-[#2B3139] text-[11px] font-bold text-[#00D1FF] inline-flex items-center gap-1.5"
                          >
                            <Settings2 className="w-3 h-3" aria-hidden="true" />
                            <span>Configuración {platformInfo.label}</span>
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
