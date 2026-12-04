import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Flame,
  Megaphone,
  RefreshCw,
  Shield,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth, type SafeOperator } from '../context/AuthContext';
import { findPaidPlan, type PaidPlanId } from '../config/affiliates';
import { formatArs, type PaymentDestinationInfo } from '../utils/arbitrage';

interface PendingReceipt {
  id: number;
  operatorId: number;
  amountArs: number;
  paymentRefCode: string;
  paymentType?: string;
  receiptFileName: string;
  ocrExtractedText: string;
  status: string;
  createdAt: string;
}

interface TopWinner {
  rank: number;
  id: number;
  nombre: string;
  paymentRefCode: string;
  totalProfitArs: number;
  completedRoundsCount: number;
  avgExecutionSec: number;
  bestSingleProfitArs: number;
  hasActiveProPass: boolean;
  referralsCount: number;
}

interface BiggestSingleTrade {
  operatorName: string;
  routeSummary: string;
  capitalArs: number;
  profitArs: number;
  createdAt: string;
}

interface TopRouteStat {
  routeSummary: string;
  count: number;
  totalProfitArs: number;
  avgProfitArs: number;
}

interface RecentOperationItem {
  id: number;
  operatorName: string;
  routeSummary: string;
  capitalArs: number;
  profitArs: number;
  createdAt: string;
}

interface MarketingCopy {
  id: string;
  title: string;
  text: string;
}

interface AdminOverviewData {
  metrics: {
    activeOperatorsCount: number;
    activeProCount: number;
    activeBotCount?: number;
    totalPendingFees: number;
    totalCollectedFees: number;
    debtCollectedFees: number;
    proPassRevenue: number;
    botPassRevenue?: number;
    optInContactsCount: number;
    totalCompletedRounds: number;
    totalVolumeOperatedArs: number;
    totalUserProfitArs: number;
    totalReferralsCount: number;
  };
  paymentRouting: PaymentDestinationInfo;
  topWinners: TopWinner[];
  biggestSingleTrade: BiggestSingleTrade | null;
  topRoutes: TopRouteStat[];
  recentOperations: RecentOperationItem[];
  marketingCopies: MarketingCopy[];
  operators: SafeOperator[];
  optInContacts: { id: number; nombre: string; whatsapp: string; paymentRefCode: string }[];
  pendingReceipts: PendingReceipt[];
}

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type AdminTab = 'resumen' | 'ranking' | 'cobros' | 'publicidad';

export function AdminPanelModal({ isOpen, onClose, onToast }: AdminPanelModalProps) {
  const { authFetch, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('resumen');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [busyOpId, setBusyOpId] = useState<number | null>(null);
  const [isUpdatingRouting, setIsUpdatingRouting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/admin/overview');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'No se pudo cargar el Panel Maestro.');
      }
      setData(json as AdminOverviewData);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error cargando el Panel Maestro.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (isOpen) {
      void loadOverview();
    }
  }, [isOpen, loadOverview]);

  if (!isOpen) return null;

  const handleSettle = async (operatorId: number, receiptId?: number) => {
    setBusyOpId(operatorId);
    try {
      const res = await authFetch('/api/admin/settle', {
        method: 'POST',
        body: JSON.stringify({ operatorId, receiptId }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'No se pudo aprobar el pago.');
      }
      const plan = findPaidPlan(json.activatedPlan);
      onToast(
        plan
          ? `${plan.name} activado para ${json.operator?.nombre ?? 'operador'}.`
          : `Saldo liquidado para ${json.operator?.nombre ?? 'operador'}.`
      );
      await loadOverview();
      await refreshProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al procesar pago.');
    } finally {
      setBusyOpId(null);
    }
  };

  const handleGrantPlan = async (operatorId: number, planId: PaidPlanId) => {
    setBusyOpId(operatorId);
    try {
      const res = await authFetch('/api/admin/grant-pro', {
        method: 'POST',
        body: JSON.stringify({ operatorId, planId }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'No se pudo activar el plan.');
      }
      const plan = findPaidPlan(planId);
      onToast(
        `${plan?.name ?? 'Plan'} activado para ${json.operator?.nombre ?? 'operador'}.`
      );
      await loadOverview();
      await refreshProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error activando el plan.');
    } finally {
      setBusyOpId(null);
    }
  };

  const handleUpdatePaymentRouting = async (patch: {
    mpMonthlyLimitArs?: number;
    forceLemon?: boolean;
  }) => {
    setIsUpdatingRouting(true);
    try {
      const res = await authFetch('/api/admin/payment-routing', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'No se pudo actualizar el alias de cobro.');
      }
      if (json.paymentRouting) {
        setData((prev) =>
          prev ? { ...prev, paymentRouting: json.paymentRouting } : prev
        );
        onToast(
          json.paymentRouting.switchedToLemon
            ? `Cobros derivados a Lemon Cash (${json.paymentRouting.alias}).`
            : `Tope Mercado Pago activo (${formatArs(json.paymentRouting.mpMonthlyLimitArs)}).`
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error actualizando enrutamiento.');
    } finally {
      setIsUpdatingRouting(false);
    }
  };

  const copyText = async (id: string, text: string, successMsg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onToast(successMsg);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      onToast('No se pudo copiar al portapapeles.');
    }
  };

  const handleExportOperatorsCsv = () => {
    if (!data) return;
    const header =
      'Nombre,Correo,WhatsApp,Plan,Bot_Activo,Ganancia_Operador_ARS,Vueltas,Pagado_a_VueltaAR_ARS,Pendiente_ARS,Referidos\n';
    const rows = data.operators.map(
      (op) =>
        `"${op.nombre}","${op.email}","+${op.whatsapp}","${
          op.hasActiveBotPass ? 'BOT' : op.hasActiveProPass ? 'PASE_LIBRE' : 'POR_VUELTA'
        }","${op.hasActiveBotPass ? 'SI' : 'NO'}",${Math.round(op.goalSaved)},${
          op.completedRoundsCount
        },${Math.round(op.totalPaidFees)},${Math.round(op.unpaidFeeDue)},${
          op.referralsCount
        }`
    );
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vueltaar_panel_maestro_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Planilla descargada.');
  };

  const champion = data?.topWinners[0] ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-[#161A1E] border border-[#FCD535]/50 rounded-2xl max-w-4xl w-full p-4 sm:p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-extrabold text-[#FCD535] inline-flex items-center gap-1.5">
              <Shield className="w-4 h-4" aria-hidden="true" />
              <span>PANEL MAESTRO · VUELTAAR EN VIVO</span>
            </span>
            <h2 id="admin-modal-title" className="text-lg sm:text-xl font-black text-[#EAECEF] mt-0.5">
              Mis Ganancias, Mejores Ganadores y Publicidad
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={isLoading}
              aria-label="Actualizar métricas"
              className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0B0E11] hover:bg-[#252B33] border border-[#2B3139] text-xs font-bold text-[#EAECEF]"
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel maestro"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#0B0E11] border border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Pestañas adaptadas a celular */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#0B0E11] border border-[#2B3139] p-1.5 rounded-xl">
          {(
            [
              { id: 'resumen', label: 'Resumen', icon: TrendingUp },
              { id: 'ranking', label: 'Mejores', icon: Trophy },
              {
                id: 'cobros',
                label: `Cobros${
                  data?.pendingReceipts.length ? ` (${data.pendingReceipts.length})` : ''
                }`,
                icon: Crown,
              },
              { id: 'publicidad', label: 'Publicidad', icon: Megaphone },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
                  active
                    ? 'bg-[#FCD535] text-[#0B0E11]'
                    : 'text-[#B7BDC6] hover:bg-[#1E2329] hover:text-[#EAECEF]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="bg-[#F6465D]/15 border border-[#F6465D]/50 rounded-xl px-4 py-3 text-sm font-semibold text-[#EAECEF]"
          >
            {errorMsg}
          </div>
        )}

        {isLoading && !data && (
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-[#1E2329] border border-[#2B3139] animate-pulse"
              />
            ))}
          </div>
        )}

        {data && activeTab === 'resumen' && (
          <div className="space-y-4">
            {/* Mis Ganancias */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-[#1E2329] border border-[#0ECB81]/45 rounded-xl p-3.5">
                <div className="text-xs text-[#9CA3AF]">Tu Recaudación Total</div>
                <div className="font-mono tabular-nums text-xl font-black text-[#0ECB81] mt-0.5">
                  {formatArs(data.metrics.totalCollectedFees)}
                </div>
                <div className="text-xs text-[#9CA3AF] mt-1">
                  Planes: {formatArs(data.metrics.proPassRevenue)}
                </div>
              </div>

              <div className="bg-[#1E2329] border border-[#FCD535]/40 rounded-xl p-3.5">
                <div className="text-xs text-[#9CA3AF]">Por Cobrar Ahora</div>
                <div className="font-mono tabular-nums text-xl font-black text-[#FCD535] mt-0.5">
                  {formatArs(data.metrics.totalPendingFees)}
                </div>
                <div className="text-xs text-[#9CA3AF] mt-1">
                  {data.pendingReceipts.length} comprob. pend.
                </div>
              </div>

              <div className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-3.5">
                <div className="text-xs text-[#9CA3AF]">Operadores / Bot</div>
                <div className="font-mono tabular-nums text-xl font-black text-[#EAECEF] mt-0.5">
                  {data.metrics.activeOperatorsCount}{' '}
                  <span className="text-sm text-[#00D1FF]">
                    ({data.metrics.activeBotCount ?? 0} Bot)
                  </span>
                </div>
                <div className="text-xs text-[#9CA3AF] mt-1">
                  {data.metrics.activeProCount} Pase Libre · {data.metrics.totalReferralsCount}{' '}
                  ref.
                </div>
              </div>

              <div className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-3.5">
                <div className="text-xs text-[#9CA3AF]">Ganado por Comunidad</div>
                <div className="font-mono tabular-nums text-xl font-black text-[#00D1FF] mt-0.5">
                  {formatArs(data.metrics.totalUserProfitArs)}
                </div>
                <div className="text-xs text-[#9CA3AF] mt-1">
                  {data.metrics.totalCompletedRounds} vueltas
                </div>
              </div>
            </div>

            {/* Destacados */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="bg-[#0B0E11] border border-[#FCD535]/50 rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-extrabold text-[#FCD535] flex items-center gap-1.5">
                  <Trophy className="w-4 h-4" aria-hidden="true" />
                  <span>EL MÁS GANADOR</span>
                </div>
                {champion && champion.totalProfitArs > 0 ? (
                  <>
                    <div className="text-lg font-black text-[#EAECEF]">
                      {champion.nombre}{' '}
                      {champion.hasActiveProPass && (
                        <span className="text-xs font-mono text-[#00D1FF]">[PASE LIBRE]</span>
                      )}
                    </div>
                    <div className="font-mono text-2xl font-black text-[#0ECB81]">
                      {formatArs(champion.totalProfitArs)}
                    </div>
                    <div className="text-xs text-[#B7BDC6]">
                      {champion.completedRoundsCount} vueltas · Mejor golpe:{' '}
                      {formatArs(champion.bestSingleProfitArs)}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#9CA3AF]">
                    Todavía no hay vueltas cobradas registradas. Apenas cobren, aparece acá.
                  </p>
                )}
              </div>

              <div className="bg-[#0B0E11] border border-[#0ECB81]/45 rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-extrabold text-[#0ECB81] flex items-center gap-1.5">
                  <Flame className="w-4 h-4" aria-hidden="true" />
                  <span>MEJOR OPERACIÓN INDIVIDUAL</span>
                </div>
                {data.biggestSingleTrade ? (
                  <>
                    <div className="font-mono text-2xl font-black text-[#0ECB81]">
                      +{formatArs(data.biggestSingleTrade.profitArs)}
                    </div>
                    <div className="text-sm font-bold text-[#EAECEF]">
                      {data.biggestSingleTrade.routeSummary}
                    </div>
                    <div className="text-xs text-[#B7BDC6]">
                      {data.biggestSingleTrade.operatorName} · Capital{' '}
                      {formatArs(data.biggestSingleTrade.capitalArs)}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[#9CA3AF]">
                    Sin operaciones completadas todavía.
                  </p>
                )}
              </div>
            </div>

            {/* Rutas Más Rentables */}
            {data.topRoutes.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#B7BDC6] uppercase tracking-wider">
                  Rutas que más plata dejan
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.topRoutes.map((r) => (
                    <div
                      key={r.routeSummary}
                      className="bg-[#1E2329] border border-[#2B3139] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#EAECEF] truncate">
                          {r.routeSummary}
                        </div>
                        <div className="text-xs text-[#9CA3AF]">
                          {r.count} veces · Promedio {formatArs(r.avgProfitArs)}
                        </div>
                      </div>
                      <div className="font-mono text-sm font-extrabold text-[#0ECB81] shrink-0">
                        {formatArs(r.totalProfitArs)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actividad reciente */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold text-[#B7BDC6] uppercase tracking-wider">
                Últimas operaciones registradas ({data.recentOperations.length})
              </h3>
              {data.recentOperations.length === 0 ? (
                <div className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-4 text-sm text-[#9CA3AF]">
                  Cuando los operadores toquen &quot;¡Ya cobré!&quot; o &quot;Registrar&quot;, verás
                  todas las jugadas acá en vivo.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {data.recentOperations.map((op) => (
                    <div
                      key={op.id}
                      className="bg-[#1E2329] border border-[#2B3139] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#EAECEF] truncate">
                          {op.operatorName} · {op.routeSummary}
                        </div>
                        <div className="text-xs text-[#9CA3AF]">
                          Capital {formatArs(op.capitalArs)} ·{' '}
                          {new Date(op.createdAt).toLocaleString('es-AR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                      <div className="font-mono text-sm font-black text-[#0ECB81] shrink-0">
                        +{formatArs(op.profitArs)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {data && activeTab === 'ranking' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#EAECEF] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#0ECB81]" aria-hidden="true" />
                <span>Operadores ({data.operators.length})</span>
              </h3>
              <button
                type="button"
                onClick={handleExportOperatorsCsv}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-xs font-bold text-[#EAECEF]"
              >
                <Download className="w-3.5 h-3.5 text-[#0ECB81]" aria-hidden="true" />
                <span>Exportar planilla</span>
              </button>
            </div>

            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {[...data.operators]
                .sort((a, b) => b.goalSaved - a.goalSaved || b.totalPaidFees - a.totalPaidFees)
                .map((op, idx) => (
                  <div
                    key={op.id}
                    className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[#EAECEF] flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[#FCD535]">#{idx + 1}</span>
                          <span>{op.nombre}</span>
                          {op.hasActiveBotPass && (
                            <span className="px-2 py-0.5 rounded bg-[#00D1FF]/15 text-[#00D1FF] text-xs font-mono">
                              BOT
                            </span>
                          )}
                          {op.hasActiveProPass && !op.hasActiveBotPass && (
                            <span className="px-2 py-0.5 rounded bg-[#0ECB81]/15 text-[#0ECB81] text-xs font-mono">
                              PASE LIBRE
                            </span>
                          )}
                          {op.role === 'ADMIN' && (
                            <span className="px-2 py-0.5 rounded bg-[#FCD535]/15 text-[#FCD535] text-xs font-mono">
                              MAESTRO
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-[#9CA3AF] truncate">
                          +{op.whatsapp} · {op.paymentRefCode} · Código: {op.referralCode}
                        </div>
                      </div>

                      <div className="text-right font-mono shrink-0">
                        <div className="text-sm font-black text-[#0ECB81]">
                          Ganó {formatArs(op.goalSaved)}
                        </div>
                        <div className="text-xs text-[#9CA3AF]">
                          {op.completedRoundsCount} vueltas · {op.referralsCount} inv.
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-[#0B0E11] border border-[#2B3139] rounded-lg p-2 text-center font-mono text-xs">
                      <div>
                        <div className="text-[#9CA3AF]">Bloque</div>
                        <div className="font-bold text-[#EAECEF]">{op.unpaidRevealsCount}/3</div>
                      </div>
                      <div>
                        <div className="text-[#9CA3AF]">Pendiente</div>
                        <div className="font-bold text-[#FCD535]">
                          {formatArs(op.unpaidFeeDue)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#9CA3AF]">Te pagó</div>
                        <div className="font-bold text-[#0ECB81]">
                          {formatArs(op.totalPaidFees)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={busyOpId === op.id}
                        onClick={() => void handleGrantPlan(op.id, 'PRO_WEEKLY')}
                        className="min-h-[38px] px-2 rounded-lg bg-[#0ECB81]/15 hover:bg-[#0ECB81]/25 border border-[#0ECB81]/40 text-[#0ECB81] font-extrabold text-xs"
                      >
                        +7d Pase
                      </button>
                      <button
                        type="button"
                        disabled={busyOpId === op.id}
                        onClick={() => void handleGrantPlan(op.id, 'PRO_MONTHLY')}
                        className="min-h-[38px] px-2 rounded-lg bg-[#0ECB81] hover:brightness-110 text-[#0B0E11] font-extrabold text-xs"
                      >
                        +30d Pase
                      </button>
                      <button
                        type="button"
                        disabled={busyOpId === op.id}
                        onClick={() => void handleGrantPlan(op.id, 'BOT_MONTHLY')}
                        className="min-h-[38px] px-2 rounded-lg bg-[#00D1FF] hover:brightness-110 text-[#0B0E11] font-extrabold text-xs"
                      >
                        +30d Bot
                      </button>
                      {(op.unpaidFeeDue > 0 || op.unpaidRevealsCount > 0) && (
                        <button
                          type="button"
                          disabled={busyOpId === op.id}
                          onClick={() => void handleSettle(op.id)}
                          className="col-span-3 min-h-[38px] px-2.5 rounded-lg bg-[#FCD535] hover:brightness-110 text-[#0B0E11] font-extrabold text-xs"
                        >
                          Liquidar saldo pendiente
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {data && activeTab === 'cobros' && (
          <div className="space-y-4">
            {/* Control de Tope Mercado Pago -> Lemon Cash */}
            {data.paymentRouting && (
              <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#00D1FF]">
                      Cambio Automático de Alias (Mercado Pago → Lemon)
                    </div>
                    <div className="text-sm font-black text-[#EAECEF] mt-0.5">
                      Alias activo:{' '}
                      <span className="font-mono text-[#0ECB81]">
                        {data.paymentRouting.alias}
                      </span>{' '}
                      <span className="text-xs font-bold text-[#9CA3AF]">
                        ({data.paymentRouting.platformName})
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-extrabold font-mono shrink-0 ${
                      data.paymentRouting.switchedToLemon
                        ? 'text-[#0ECB81]'
                        : 'text-[#FCD535]'
                    }`}
                  >
                    {data.paymentRouting.mpUsagePct}% tope
                  </span>
                </div>

                {/* Barra de progreso */}
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-[#1E2329] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        data.paymentRouting.switchedToLemon
                          ? 'bg-[#0ECB81]'
                          : 'bg-[#FCD535]'
                      }`}
                      style={{ width: `${data.paymentRouting.mpUsagePct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#9CA3AF]">
                    <span>
                      Este mes: {formatArs(data.paymentRouting.mpMonthlyCollectedArs)}
                    </span>
                    <span>
                      Tope: {formatArs(data.paymentRouting.mpMonthlyLimitArs)}
                    </span>
                  </div>
                </div>

                {/* Topes rápidos */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[300_000, 500_000, 1_000_000, 2_000_000].map((limitVal) => {
                    const isCurrent = data.paymentRouting.mpMonthlyLimitArs === limitVal;
                    return (
                      <button
                        key={limitVal}
                        type="button"
                        disabled={isUpdatingRouting}
                        onClick={() =>
                          void handleUpdatePaymentRouting({ mpMonthlyLimitArs: limitVal })
                        }
                        className={`min-h-[38px] rounded-lg font-mono text-xs font-extrabold border transition-colors ${
                          isCurrent
                            ? 'bg-[#FCD535]/20 border-[#FCD535] text-[#FCD535]'
                            : 'bg-[#1E2329] border-[#2B3139] text-[#B7BDC6]'
                        }`}
                      >
                        {limitVal >= 1_000_000
                          ? `$${limitVal / 1_000_000}M`
                          : `$${limitVal / 1_000}k`}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={isUpdatingRouting}
                  onClick={() =>
                    void handleUpdatePaymentRouting({
                      forceLemon: !data.paymentRouting.forceLemon,
                    })
                  }
                  className={`w-full min-h-[42px] rounded-xl text-xs font-extrabold border transition-colors ${
                    data.paymentRouting.forceLemon
                      ? 'bg-[#0ECB81]/15 border-[#0ECB81]/50 text-[#0ECB81]'
                      : 'bg-[#1E2329] border-[#2B3139] text-[#EAECEF]'
                  }`}
                >
                  {data.paymentRouting.forceLemon
                    ? '✓ Lemon (Sebas.digital) forzado · Volver a modo automático'
                    : 'Cambiar ahora a Lemon Cash (Sebas.digital)'}
                </button>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-[#FCD535]">
                Comprobantes pendientes ({data.pendingReceipts.length})
              </h3>
              {data.pendingReceipts.length === 0 ? (
                <div className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-4 text-sm text-[#9CA3AF]">
                  No hay comprobantes pendientes de revisión en este momento.
                </div>
              ) : (
                <div className="space-y-2">
                  {data.pendingReceipts.map((r) => {
                    const plan = findPaidPlan(r.paymentType);
                    return (
                      <div
                        key={r.id}
                        className="bg-[#1E2329] border border-[#FCD535]/40 rounded-xl p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-extrabold text-[#EAECEF]">
                              {plan
                                ? plan.includesBot
                                  ? `🤖 ${plan.name}`
                                  : `👑 ${plan.name}`
                                : '💳 Liquidación de Saldo'}{' '}
                              ·{' '}
                              <span className="font-mono text-[#0ECB81]">
                                {formatArs(r.amountArs)}
                              </span>
                            </div>
                            <div className="text-xs font-mono text-[#9CA3AF]">
                              Código: {r.paymentRefCode} · {r.receiptFileName}
                            </div>
                            {r.ocrExtractedText && (
                              <p className="text-xs text-[#B7BDC6] mt-1 break-words">
                                {r.ocrExtractedText}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busyOpId === r.operatorId}
                          onClick={() => void handleSettle(r.operatorId, r.id)}
                          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0ECB81] hover:brightness-110 disabled:opacity-50 text-[#0B0E11] font-extrabold text-sm"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {plan
                              ? `Aprobar y Activar ${plan.name}`
                              : 'Aprobar Pago y Liquidar Saldo'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Lista de WhatsApp Autorizados */}
            <div className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-extrabold text-[#EAECEF]">
                  Base de WhatsApp Autorizados ({data.optInContacts.length})
                </div>
                <div className="text-xs text-[#9CA3AF]">
                  Contactos que autorizaron recibir avisos de oportunidades y promos.
                </div>
              </div>
              <button
                type="button"
                disabled={data.optInContacts.length === 0}
                onClick={() =>
                  void copyText(
                    'optin',
                    data.optInContacts
                      .map((c) => `${c.nombre}: +${c.whatsapp} (${c.paymentRefCode})`)
                      .join('\n'),
                    `${data.optInContacts.length} contactos copiados.`
                  )
                }
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#1E2329] border border-[#2B3139] text-xs font-extrabold text-[#00D1FF] shrink-0 disabled:opacity-50"
              >
                {copiedId === 'optin' ? (
                  <Check className="w-4 h-4 text-[#0ECB81]" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{copiedId === 'optin' ? 'Copiado' : 'Copiar lista'}</span>
              </button>
            </div>
          </div>
        )}

        {data && activeTab === 'publicidad' && (
          <div className="space-y-3">
            <div className="bg-[#0B0E11] border border-[#00D1FF]/40 rounded-xl p-3.5 text-sm text-[#D1D5DB]">
              Textos listos para publicar en{' '}
              <strong className="text-[#EAECEF]">
                Estados de WhatsApp, Videos cortos, TikTok o Anuncios
              </strong>
              , generados automáticamente con los números reales de tu base de datos.
            </div>

            {data.marketingCopies.map((copy) => (
              <div
                key={copy.id}
                className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-extrabold text-[#FCD535]">{copy.title}</div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(copy.id, copy.text, 'Texto publicitario copiado.')
                    }
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#0ECB81] text-[#0B0E11] font-extrabold text-xs shrink-0"
                  >
                    {copiedId === copy.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>¡Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm text-[#EAECEF] bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3 leading-relaxed">
                  {copy.text}
                </pre>
              </div>
            ))}

            <button
              type="button"
              onClick={handleExportOperatorsCsv}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B0E11] hover:bg-[#1E2329] border border-[#2B3139] text-sm font-extrabold text-[#EAECEF]"
            >
              <Download className="w-4 h-4 text-[#0ECB81]" aria-hidden="true" />
              <span>Descargar base completa de operadores (Planilla)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
