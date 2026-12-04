import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Copy,
  CreditCard,
  Crown,
  Flame,
  Gift,
  Lock,
  RotateCcw,
  Snowflake,
  Target,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Header, type ActiveSection } from './components/Header';
import { MarketRatesStrip } from './components/MarketRatesStrip';
import { GamificationBar } from './components/GamificationBar';
import { ControlPanel } from './components/ControlPanel';
import { RankedRoutesList } from './components/RankedRoutesList';
import { ChainRoutesList } from './components/ChainRoutesList';
import { DollarArbitrageList } from './components/DollarArbitrageList';
import {
  BestRoundAlertModal,
  type BestRoundAlertPayload,
} from './components/BestRoundAlertModal';
import {
  GoalCelebrationModal,
  type GoalCelebrationPayload,
} from './components/GoalCelebrationModal';
import { type RouteCuilAssignment } from './components/DualCuilSelector';
import { DailyLogsPanel } from './components/DailyLogsPanel';
import { MyHistorySection } from './components/MyHistorySection';
import { QuotesTable } from './components/QuotesTable';
import { AccountsModal } from './components/AccountsModal';
import { AcademyModal } from './components/AcademyModal';
import { AuthModal } from './components/AuthModal';
import { SettlementModal, type SettlementModalMode } from './components/SettlementModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { BotPanel } from './components/BotPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  deleteArbitrageOperation,
  saveArbitrageOperation,
} from './lib/firestoreOperations';
import {
  dispatchDesktopSpreadAlert,
  getAlertPermissionState,
  registerAlertServiceWorker,
  requestPushAlertPermission,
  sendAlertsActivatedConfirmation,
  type AlertPermissionState,
} from './lib/pushNotifications';
import {
  getVoiceAlertsEnabled,
  setVoiceAlertsEnabled,
  speakArgentineBestRound,
  speakArgentineWarning,
  triggerGoalCelebrationAudio,
} from './utils/audioAlert';
import {
  calculateCuilCapacity,
  CUIL_COLOR_OPTIONS,
  DEFAULT_CAPITAL_ARS,
  DEFAULT_CUIL_MONTHLY_LIMIT,
  evaluateArgentinaMarketStatus,
  formatArs,
  formatSignedArs,
  formatSignedPct,
  getArgentinaTimeParts,
  getCommissionTier,
  MAX_CUIL_TITULARES,
  parseCapitalInput,
  type ArbitrageRoute,
  type ArbitrageScanResult,
  type ChainArbitrageOpportunity,
  type CompletedRoundLog,
  type CuilColorId,
  type CuilProfile,
  type CuilTrackRole,
  type DollarArbitrageOpportunity,
  type ExchangeQuote,
  type PriceMode,
  type SpreadAlertPayload,
} from './utils/arbitrage';

type RouteFilter = 'profitable' | 'all' | 'cadenas' | 'dolar_mep';

const DEFAULT_ACTIVE_ACCOUNTS: Record<string, boolean> = {
  fiwind: true,
  binancep2p: true,
  binance: true,
  lemoncash: true,
  bybit: true,
  bybitp2p: true,
  okexp2p: true,
  belo: true,
  ripio: false,
  satoshitango: false,
  letsbit: false,
  tiendacrypto: false,
};

const DEFAULT_CUIL_PROFILES: CuilProfile[] = [
  {
    id: 'cuil_1',
    name: 'Titular 1',
    used: 0,
    limit: DEFAULT_CUIL_MONTHLY_LIMIT,
    color: 'emerald',
    trackRole: 'dolar',
  },
];

function RadarArbitrageWorkspace() {
  const {
    firebaseUser,
    isMasterSession,
    operator,
    firestoreOperations,
    gamification,
    isHistoryLoading,
    historyError,
    authFetch,
    setOperatorState,
    refreshProfile,
    signInWithGoogle,
    awardEliteXp,
    updateDailyGoal,
  } = useAuth();

  const [activeSection, setActiveSection] = useState<ActiveSection>('rutas');
  const [capitalInput, setCapitalInput] = useState<string>('500.000');
  const [activeCapital, setActiveCapital] = useState<number>(DEFAULT_CAPITAL_ARS);
  const [priceMode, setPriceMode] = useState<PriceMode>('base');
  const [routeFilter, setRouteFilter] = useState<RouteFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [scanData, setScanData] = useState<ArbitrageScanResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const [alertPermission, setAlertPermission] = useState<AlertPermissionState>(
    getAlertPermissionState
  );

  const [activeAccounts, setActiveAccounts] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('arbar_accounts_v1');
      if (saved) return { ...DEFAULT_ACTIVE_ACCOUNTS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_ACTIVE_ACCOUNTS;
  });

  const [filterByMyAccounts, setFilterByMyAccounts] = useState<boolean>(false);

  const [cuilProfiles, setCuilProfiles] = useState<CuilProfile[]>(() => {
    try {
      const saved = localStorage.getItem('arbar_cuil_profiles_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(0, MAX_CUIL_TITULARES).map((c: CuilProfile, idx: number) => ({
            ...c,
            color: c.color ?? CUIL_COLOR_OPTIONS[idx % CUIL_COLOR_OPTIONS.length].id,
            trackRole: c.trackRole ?? (idx === 0 ? 'dolar' : idx === 1 ? 'mep' : 'crypto'),
          }));
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_CUIL_PROFILES;
  });

  const [cuilAssignments, setCuilAssignments] = useState<Record<string, RouteCuilAssignment>>(() => {
    try {
      const saved = localStorage.getItem('arbar_cuil_assignments_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });

  const [spreadHistoryMap, setSpreadHistoryMap] = useState<Record<string, number[]>>({});

  const [completedLogs, setCompletedLogs] = useState<CompletedRoundLog[]>(() => {
    try {
      const saved = localStorage.getItem('arbar_daily_logs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [revealedRoutes, setRevealedRoutes] = useState<Record<string, string[]>>({});
  const [revealedAtMap, setRevealedAtMap] = useState<Record<string, number>>({});
  const [revealedDollarIds, setRevealedDollarIds] = useState<Record<string, number>>({});
  const [revealedChainIds, setRevealedChainIds] = useState<Record<string, number>>({});
  const [revealingRouteId, setRevealingRouteId] = useState<string | null>(null);
  const [savingOperationRouteId, setSavingOperationRouteId] = useState<string | null>(null);
  const [savingDollarOperationId, setSavingDollarOperationId] = useState<string | null>(null);
  const [savingChainId, setSavingChainId] = useState<string | null>(null);

  const [goalSoundEnabled, setGoalSoundEnabled] = useState<boolean>(() => {
    return getVoiceAlertsEnabled();
  });

  const [goalCelebration, setGoalCelebration] = useState<GoalCelebrationPayload | null>(null);
  const [bestRoundPopup, setBestRoundPopup] = useState<BestRoundAlertPayload | null>(null);
  const lastPopupAlertRef = useRef<{ id: string; profitArs: number; spreadPct: number } | null>(null);
  const lowCuilSpokenRef = useRef<boolean>(false);

  const [snowballState, setSnowballState] = useState<{
    active: boolean;
    rounds: number;
    startCapital: number;
    totalProfit: number;
  }>({
    active: false,
    rounds: 0,
    startCapital: DEFAULT_CAPITAL_ARS,
    totalProfit: 0,
  });

  const [isAccountsOpen, setIsAccountsOpen] = useState(false);
  const [isAcademyOpen, setIsAcademyOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'operador' | 'maestro'>('operador');
  const [isSettlementOpen, setIsSettlementOpen] = useState(false);
  const [settlementMode, setSettlementMode] = useState<SettlementModalMode>('debt');
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  const isFounderAdmin =
    isMasterSession ||
    operator?.role === 'ADMIN' ||
    firebaseUser?.email?.trim().toLowerCase() === 'hisebastian@gmail.com';

  const openAuthModal = useCallback((tab: 'operador' | 'maestro' = 'operador') => {
    setAuthInitialTab(tab);
    setIsAuthOpen(true);
  }, []);

  const handleOpenMasterAccess = useCallback(() => {
    if (isFounderAdmin) {
      setIsAdminOpen(true);
    } else {
      openAuthModal('maestro');
    }
  }, [isFounderAdmin, openAuthModal]);

  const openSettlementModal = useCallback((mode: SettlementModalMode = 'debt') => {
    setSettlementMode(mode);
    setIsSettlementOpen(true);
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref')?.trim().toUpperCase();
      if (ref && ref.length >= 5) {
        localStorage.setItem('vueltaar_pending_ref_v1', ref);
      }
    } catch {
      // ignore
    }
  }, []);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [eliteToast, setEliteToast] = useState<{ xp: number; level: number } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const triggerEliteSpeedReward = useCallback(async () => {
    const updated = await awardEliteXp(1);
    setEliteToast(updated);
    window.setTimeout(() => {
      setEliteToast(null);
    }, 4500);
  }, [awardEliteXp]);

  const fireGoalCelebration = useCallback(
    (payload: GoalCelebrationPayload) => {
      if (payload.profitArs <= 0) return;
      if (goalSoundEnabled) {
        triggerGoalCelebrationAudio(payload.profitArs);
      }
      setGoalCelebration(payload);
    },
    [goalSoundEnabled]
  );

  const handleToggleGoalSound = useCallback(() => {
    setGoalSoundEnabled((prev) => {
      const next = !prev;
      setVoiceAlertsEnabled(next);
      try {
        localStorage.setItem('arbar_goal_sound_v1', String(next));
      } catch {
        // ignore
      }
      if (next) {
        speakArgentineWarning('Voz argentina activada, che. Te aviso al toque cuando salga una vuelta picante.', {
          tone: 'info',
          force: true,
        });
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('arbar_accounts_v1', JSON.stringify(activeAccounts));
    } catch {
      // ignore
    }
  }, [activeAccounts]);

  useEffect(() => {
    try {
      localStorage.setItem('arbar_cuil_profiles_v1', JSON.stringify(cuilProfiles));
    } catch {
      // ignore
    }
  }, [cuilProfiles]);

  useEffect(() => {
    try {
      localStorage.setItem('arbar_cuil_assignments_v1', JSON.stringify(cuilAssignments));
    } catch {
      // ignore
    }
  }, [cuilAssignments]);

  useEffect(() => {
    try {
      localStorage.setItem('arbar_daily_logs_v1', JSON.stringify(completedLogs));
    } catch {
      // ignore
    }
  }, [completedLogs]);

  useEffect(() => {
    void registerAlertServiceWorker();
    setAlertPermission(getAlertPermissionState());
  }, []);

  useEffect(() => {
    if (
      operator &&
      operator.role !== 'ADMIN' &&
      !operator.hasActiveProPass &&
      operator.unpaidRevealsCount >= 3
    ) {
      openSettlementModal('debt');
      speakArgentineWarning(
        '¡Che, ojo! Llegaste a las tres vueltas pendientes. Liquidá tu saldo o activá el Pase Libre para seguir operando.',
        { tone: 'urgent', dedupeKey: 'lock-3-rounds' }
      );
    }
  }, [operator?.unpaidRevealsCount, operator?.role, operator?.hasActiveProPass, openSettlementModal]);

  const runScan = useCallback(async (capital: number, mode: PriceMode) => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const params = new URLSearchParams({
        capital: String(capital),
        mode,
      });
      const response = await fetch(`/api/arbitrage?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || 'Error al obtener cotizaciones en vivo.');
      }

      const result = payload as ArbitrageScanResult;
      setScanData(result);
      setSpreadHistoryMap((prev) => {
        const next: Record<string, number[]> = { ...prev };
        for (const r of result.routes) {
          const hist = prev[r.id] ?? [];
          next[r.id] = [...hist.slice(-11), r.netSpreadPct];
        }
        for (const d of result.dollarOpportunities ?? []) {
          const hist = prev[d.id] ?? [];
          next[d.id] = [...hist.slice(-11), d.netSpreadPct];
        }
        return next;
      });

      if (result.activeAlert && result.activeAlert.spreadPct > 1.5) {
        void dispatchDesktopSpreadAlert(result.activeAlert);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudieron consultar las cotizaciones en vivo.';
      setFetchError(msg);
      speakArgentineWarning(
        '¡Che, pará! No pude actualizar los precios ahora. Tocá reintentar en unos segundos.',
        { tone: 'warning', dedupeKey: 'fetch-error' }
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void runScan(DEFAULT_CAPITAL_ARS, 'base');
    const clockTimer = window.setInterval(() => {
      setNowDate(new Date());
    }, 15_000);
    return () => window.clearInterval(clockTimer);
  }, [runScan]);

  // Live 45s auto-refresh so the best profitable round popup catches market spikes automatically
  useEffect(() => {
    const autoScanTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (isAuthOpen || isSettlementOpen || isAdminOpen || isAccountsOpen || isAcademyOpen) return;
      void runScan(activeCapital, priceMode);
    }, 45_000);
    return () => window.clearInterval(autoScanTimer);
  }, [
    activeCapital,
    priceMode,
    runScan,
    isAuthOpen,
    isSettlementOpen,
    isAdminOpen,
    isAccountsOpen,
    isAcademyOpen,
  ]);

  useEffect(() => {
    if (alertPermission !== 'granted') return;
    const pollAlerts = async () => {
      try {
        const res = await fetch('/api/alerts/latest', { headers: { Accept: 'application/json' } });
        if (!res.ok) return;
        const data = (await res.json()) as { alert?: SpreadAlertPayload | null };
        if (data.alert && data.alert.spreadPct > 1.5) {
          void dispatchDesktopSpreadAlert(data.alert);
        }
      } catch {
        // non-fatal
      }
    };
    const interval = window.setInterval(() => {
      void pollAlerts();
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [alertPermission]);

  const topActiveSpreadPct = useMemo(() => {
    const topCrypto = scanData?.bestRoute?.netSpreadPct ?? 0;
    const topActiveDollar =
      (scanData?.dollarOpportunities ?? []).find((o) => !o.isDisabled)?.netSpreadPct ?? 0;
    const topChain = scanData?.chainOpportunities?.[0]?.netSpreadPct ?? 0;
    return Math.max(topCrypto, topActiveDollar, topChain);
  }, [scanData]);

  const marketStatus = useMemo(
    () => evaluateArgentinaMarketStatus(nowDate, topActiveSpreadPct),
    [nowDate, topActiveSpreadPct]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = marketStatus.themeKey;
    root.dataset.level = String(gamification.level);
  }, [marketStatus.themeKey, gamification.level]);

  const clockText = useMemo(() => {
    const { hour, minute } = getArgentinaTimeParts(nowDate);
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }, [nowDate]);

  const todayProfitArs = useMemo(() => {
    const todayKey = getArgentinaTimeParts(nowDate).dateKey;
    const localSum = completedLogs.reduce((sum, item) => sum + item.netProfitArs, 0);
    const firestoreTodaySum = firestoreOperations
      .filter((op) => {
        if (!op.fecha) return false;
        const parsed = new Date(op.fecha);
        if (Number.isNaN(parsed.getTime())) return false;
        return getArgentinaTimeParts(parsed).dateKey === todayKey;
      })
      .reduce((sum, op) => sum + op.gananciaNeta, 0);
    return Math.max(localSum, firestoreTodaySum);
  }, [completedLogs, firestoreOperations, nowDate]);

  const cuilCapacity = useMemo(
    () => calculateCuilCapacity(cuilProfiles, activeCapital),
    [cuilProfiles, activeCapital]
  );

  // Argentine spoken warning when monthly CUIL capacity is almost exhausted
  useEffect(() => {
    if (cuilCapacity.safeRounds <= 1) {
      if (!lowCuilSpokenRef.current) {
        lowCuilSpokenRef.current = true;
        speakArgentineWarning(
          cuilCapacity.safeRounds === 0
            ? '¡Che, cuidado! Te quedaste sin cupo mensual en el CUIL activo. Sumá otro titular antes de seguir operando para cuidar tu cuenta.'
            : '¡Ojo che! Te queda una sola vuelta de cupo seguro en este CUIL. Prepará otro titular si vas a seguir girando.',
          { tone: 'urgent', dedupeKey: 'low-cuil-cap' }
        );
      }
    } else {
      lowCuilSpokenRef.current = false;
    }
  }, [cuilCapacity.safeRounds]);

  // Compute #1 most profitable round across USDT, Cadenas 3x, and active Dólar/MEP
  const bestOverallOpportunity = useMemo<BestRoundAlertPayload | null>(() => {
    if (!scanData) return null;
    const candidates: BestRoundAlertPayload[] = [];

    const topUsdt = scanData.routes.find((r) => r.isProfitable && r.netProfitArs > 0);
    if (topUsdt) {
      candidates.push({
        id: topUsdt.id,
        kind: 'usdt',
        kindLabel: 'Arbitraje USDT',
        title: topUsdt.hasGatewayFeeWarning
          ? `${topUsdt.buyCategoryLabel} → ${topUsdt.sellCategoryLabel}`
          : `${topUsdt.buyCategoryLabel} → ${topUsdt.sellCategoryLabel}`,
        subtitle: 'Compra y venta directa en pesos',
        netProfitArs: topUsdt.netProfitArs,
        netSpreadPct: topUsdt.netSpreadPct,
        capitalArs: scanData.capitalArs,
        estimatedMinutes: '~3 min',
        detectedAtMs: Date.now(),
      });
    }

    const topChain = (scanData.chainOpportunities ?? []).find(
      (c) => c.isProfitable && c.netProfitArs > 0
    );
    if (topChain) {
      candidates.push({
        id: topChain.id,
        kind: 'chain',
        kindLabel: `Cadena 3 pasos (${topChain.buyCoin} → ${topChain.sellCoin})`,
        title: topChain.blindCategoryLabel,
        subtitle: topChain.samePlatformSwap
          ? 'Cambio 1:1 en la misma billetera'
          : 'Puente 1:1 entre monedas estables',
        netProfitArs: topChain.netProfitArs,
        netSpreadPct: topChain.netSpreadPct,
        capitalArs: scanData.capitalArs,
        estimatedMinutes: topChain.samePlatformSwap ? '~2 min' : '~4 min',
        detectedAtMs: Date.now(),
      });
    }

    const topDollar = (scanData.dollarOpportunities ?? []).find(
      (d) => !d.isDisabled && d.isProfitable && d.netProfitArs > 0
    );
    if (topDollar) {
      candidates.push({
        id: topDollar.id,
        kind: 'dollar',
        kindLabel: 'Dólar / MEP',
        title: topDollar.blindCategoryLabel ?? topDollar.title,
        subtitle: topDollar.cuilStrategyLabel,
        netProfitArs: topDollar.netProfitArs,
        netSpreadPct: topDollar.netSpreadPct,
        capitalArs: scanData.capitalArs,
        estimatedMinutes: topDollar.usesMep ? '1 día hábil (espera legal)' : '~5 min',
        detectedAtMs: Date.now(),
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort(
      (a, b) => b.netProfitArs - a.netProfitArs || b.netSpreadPct - a.netSpreadPct
    );
    return candidates[0];
  }, [scanData]);

  // Mandatory pop-up alert for the single most profitable round (initial profitable scan + any new/stronger opportunity)
  useEffect(() => {
    if (!bestOverallOpportunity || bestOverallOpportunity.netProfitArs <= 0) return;
    if (goalCelebration || isSettlementOpen || isAuthOpen || isAdminOpen) return;

    const prev = lastPopupAlertRef.current;
    const isFirstPopup = prev === null;
    const isNewWinner = prev !== null && prev.id !== bestOverallOpportunity.id;
    const isBiggerJump =
      prev !== null &&
      (bestOverallOpportunity.netProfitArs >= prev.profitArs + 1000 ||
        bestOverallOpportunity.netSpreadPct >= prev.spreadPct + 0.25);

    if (isFirstPopup || isNewWinner || isBiggerJump) {
      lastPopupAlertRef.current = {
        id: bestOverallOpportunity.id,
        profitArs: bestOverallOpportunity.netProfitArs,
        spreadPct: bestOverallOpportunity.netSpreadPct,
      };
      setBestRoundPopup(bestOverallOpportunity);
      speakArgentineBestRound({
        profitArs: bestOverallOpportunity.netProfitArs,
        spreadPct: bestOverallOpportunity.netSpreadPct,
        kindLabel: bestOverallOpportunity.kindLabel,
      });
    }
  }, [
    bestOverallOpportunity,
    goalCelebration,
    isSettlementOpen,
    isAuthOpen,
    isAdminOpen,
  ]);

  const quotesById = useMemo(() => {
    const map: Record<string, ExchangeQuote> = {};
    for (const q of scanData?.quotes ?? []) {
      map[q.id] = q;
    }
    return map;
  }, [scanData]);

  const handleChangeCuilAssignment = useCallback(
    (routeId: string, next: RouteCuilAssignment) => {
      setCuilAssignments((prev) => ({ ...prev, [routeId]: next }));
    },
    []
  );

  const currentTier = useMemo(() => getCommissionTier(activeCapital), [activeCapital]);

  const handleCapitalChange = (val: string) => {
    setCapitalInput(val);
    if (validationError) {
      const parsed = parseCapitalInput(val);
      if (parsed !== null) {
        setValidationError(null);
      }
    }
  };

  const handleScanSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseCapitalInput(capitalInput);
    if (parsed === null) {
      setValidationError('Ingresá un capital mayor a $0 (ej: 500.000).');
      speakArgentineWarning(
        '¡Pará che! Poné un monto de capital mayor a cero pesos para que te calcule las rutas.',
        { tone: 'warning', dedupeKey: 'invalid-capital' }
      );
      return;
    }
    setValidationError(null);
    setActiveCapital(parsed);
    void runScan(parsed, priceMode);
  };

  const handleSelectPreset = (amount: number) => {
    setCapitalInput(amount.toLocaleString('es-AR'));
    setValidationError(null);
    setActiveCapital(amount);
    void runScan(amount, priceMode);
  };

  const handlePriceModeChange = (mode: PriceMode) => {
    if (mode === priceMode) return;
    setPriceMode(mode);
    const parsed = parseCapitalInput(capitalInput);
    const targetCapital = parsed ?? activeCapital;
    if (parsed !== null) {
      setValidationError(null);
      setActiveCapital(parsed);
    }
    void runScan(targetCapital, mode);
  };

  const handleHeaderRefresh = () => {
    const parsed = parseCapitalInput(capitalInput);
    const targetCapital = parsed ?? activeCapital;
    setValidationError(null);
    setActiveCapital(targetCapital);
    void runScan(targetCapital, priceMode);
  };

  const handleActivateAlerts = async () => {
    if (alertPermission === 'granted') {
      if (scanData?.activeAlert) {
        await dispatchDesktopSpreadAlert(scanData.activeAlert, true);
      } else {
        await sendAlertsActivatedConfirmation();
      }
      showToast('Alertas activas: te avisamos si la diferencia supera 1,5%.');
      speakArgentineWarning(
        'Las alertas ya están prendidas, che. Apenas salga una vuelta arriba del uno coma cinco por ciento te aviso al toque.',
        { tone: 'info', dedupeKey: 'alerts-already-on' }
      );
      return;
    }

    const res = await requestPushAlertPermission();
    setAlertPermission(res.permission);
    if (res.permission === 'granted') {
      await sendAlertsActivatedConfirmation();
      showToast('🔔 Alertas en vivo activadas.');
      speakArgentineWarning(
        '¡Listo che! Alertas activadas. No se te va a escapar ninguna vuelta rentable.',
        { tone: 'info', dedupeKey: 'alerts-enabled' }
      );
    } else if (res.permission === 'denied') {
      showToast('Permiso de notificaciones bloqueado en el navegador.');
      speakArgentineWarning(
        '¡Ojo che! Tenés las notificaciones bloqueadas en el navegador. Habilitalas desde el candadito de arriba así no te perdés las vueltas.',
        { tone: 'warning', dedupeKey: 'alerts-blocked' }
      );
    } else {
      showToast('Este navegador no soporta alertas en segundo plano.');
      speakArgentineWarning(
        'Che, este navegador no soporta alertas en segundo plano, pero igual te voy a avisar por ventana emergente y voz acá en pantalla.',
        { tone: 'info', dedupeKey: 'alerts-unsupported' }
      );
    }
  };

  const handleRevealRoute = async (route: ArbitrageRoute) => {
    if ((!firebaseUser && !isMasterSession) || !operator) {
      setIsAuthOpen(true);
      showToast('Ingresá para destapar la ruta.');
      speakArgentineWarning(
        '¡Che! Iniciá sesión primero así te destapo la ruta gratis y te guardo tus ganancias.',
        { tone: 'warning', dedupeKey: 'login-required' }
      );
      return;
    }

    if (
      operator.role !== 'ADMIN' &&
      !operator.hasActiveProPass &&
      operator.unpaidRevealsCount >= 3
    ) {
      openSettlementModal('debt');
      speakArgentineWarning(
        '¡Che, ojo! Llegaste a tres vueltas pendientes. Liquidá tu saldo o pasate a Pase Libre para seguir destapando.',
        { tone: 'urgent', dedupeKey: 'lock-reveal-3' }
      );
      return;
    }

    if (route.hasGatewayFeeWarning) {
      speakArgentineWarning(
        '¡Ojo che! Esta ruta tiene comisión de pasarela alta. Fijate bien el neto antes de transferir.',
        { tone: 'warning', dedupeKey: `gateway-warn-${route.id}` }
      );
    }

    setRevealingRouteId(route.id);
    try {
      const res = await authFetch('/api/reveal-route', {
        method: 'POST',
        body: JSON.stringify({
          buyExchangeId: route.buyExchangeId,
          sellExchangeId: route.sellExchangeId,
          capitalArs: activeCapital,
          mode: priceMode,
        }),
      });

      const data = await res.json();

      if (res.status === 402 || data?.code === 'PAYMENT_REQUIRED') {
        if (data.operator) setOperatorState(data.operator);
        openSettlementModal('debt');
        showToast('Llegaste a 3/3 vueltas pendientes. Liquidá o activá Pase Libre.');
        speakArgentineWarning(
          '¡Pará un toque! Llegaste al límite de tres vueltas pendientes. Liquidá el saldo o activá Pase Libre y seguís al instante.',
          { tone: 'urgent', dedupeKey: 'payment-required-402' }
        );
        return;
      }

      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo destapar la ruta.');
      }

      if (data.operator) {
        setOperatorState(data.operator);
      }

      setRevealedRoutes((prev) => ({
        ...prev,
        [route.id]: Array.isArray(data.steps) ? data.steps : [],
      }));
      setRevealedAtMap((prev) => ({
        ...prev,
        [route.id]: Date.now(),
      }));

      if (data.code === 'PRO_PASS') {
        showToast('👑 Destapada GRATIS con tu Pase Libre.');
      } else if (data.code === 'REFERRAL_BONUS') {
        showToast('🎁 Destapada GRATIS usando tu premio por invitación.');
      } else if (data.isTrial) {
        showToast('¡1° jugada GRATIS destapada! Costo: $0.');
      } else if (data.code === 'ADMIN_BYPASS') {
        showToast('Ruta destapada con Acceso Maestro.');
      } else {
        showToast(
          `Destapada (${data.feeRatePct}% s/ neta = ${formatArs(data.feeChargedArs)}).`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al destapar la ruta.';
      showToast(msg);
      speakArgentineWarning(`¡Che, hubo un error! ${msg}`, { tone: 'warning' });
    } finally {
      setRevealingRouteId(null);
    }
  };

  const handleRevealDollarOpportunity = (opp: DollarArbitrageOpportunity) => {
    if (opp.isDisabled) {
      const reason = opp.disabledReason || 'Ruta MEP cerrada fuera de días hábiles.';
      showToast(reason);
      speakArgentineWarning(
        '¡Ojo che! El Dólar MEP está cerrado ahora porque es fin de semana o feriado. Metele a cripto o Cadenas tres por que funcionan las veinticuatro horas.',
        { tone: 'warning', dedupeKey: 'mep-closed' }
      );
      return;
    }
    const now = Date.now();
    setRevealedDollarIds((prev) => ({ ...prev, [opp.id]: now }));
    setRevealedAtMap((prev) => ({ ...prev, [opp.id]: now }));
    showToast(`Ruta destapada: ${opp.buyLabel} → ${opp.sellLabel}`);
  };

  const handleRegisterOperationToFirestore = async (
    route: ArbitrageRoute,
    isRevealed: boolean
  ) => {
    setSavingOperationRouteId(route.id);
    try {
      let targetUser = firebaseUser;
      if (!targetUser) {
        targetUser = await signInWithGoogle();
      }
      if (!targetUser) {
        setIsAuthOpen(true);
        showToast('Iniciá sesión con Google para guardar.');
        return;
      }

      const routeLabel = isRevealed
        ? `${route.buyExchangeName} → ${route.sellExchangeName}`
        : `${route.buyCategoryLabel} → ${route.sellCategoryLabel} (${formatSignedPct(route.netSpreadPct)})`;

      await saveArbitrageOperation(targetUser, {
        ruta: routeLabel,
        capitalUsado: activeCapital,
        gananciaNeta: route.netProfitArs,
        spreadNetoPct: route.netSpreadPct,
      });

      if (route.netProfitArs > 0) {
        if (operator) {
          authFetch('/api/rounds/complete', {
            method: 'POST',
            body: JSON.stringify({
              routeSummary: routeLabel,
              capitalArs: activeCapital,
              netProfitArs: route.netProfitArs,
              elapsedSec: 120,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.operator) setOperatorState(d.operator);
            })
            .catch(() => {});
        }
        fireGoalCelebration({
          profitArs: route.netProfitArs,
          spreadPct: route.netSpreadPct,
          capitalArs: activeCapital,
          routeHint: routeLabel,
        });
      }

      const revealedAt = revealedAtMap[route.id];
      const elapsedSec = revealedAt ? Math.round((Date.now() - revealedAt) / 1000) : null;
      if (elapsedSec !== null && elapsedSec < 180) {
        await triggerEliteSpeedReward();
      } else {
        showToast(`Guardada en Historial (${formatSignedArs(route.netProfitArs)}).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup')) {
        setIsAuthOpen(true);
        showToast('Tocá "Continuar con Google" para iniciar sesión.');
      } else {
        showToast('No se pudo guardar la operación.');
      }
    } finally {
      setSavingOperationRouteId(null);
    }
  };

  const handleDeleteFirestoreOperation = async (operationId: string) => {
    if (!firebaseUser) return;
    try {
      await deleteArbitrageOperation(firebaseUser, operationId);
      showToast('Operación eliminada.');
    } catch {
      showToast('No se pudo eliminar.');
    }
  };

  const handleRegisterDollarOperationToFirestore = async (
    opp: DollarArbitrageOpportunity,
    isRevealed: boolean
  ) => {
    if (opp.isDisabled) {
      showToast(opp.disabledReason || 'Ruta MEP cerrada hoy.');
      return;
    }
    setSavingDollarOperationId(opp.id);
    try {
      let targetUser = firebaseUser;
      if (!targetUser) {
        targetUser = await signInWithGoogle();
      }
      if (!targetUser) {
        setIsAuthOpen(true);
        showToast('Iniciá sesión con Google para guardar.');
        return;
      }

      const routeLabel = isRevealed
        ? `${opp.title} (${opp.cuilStrategyLabel})`
        : `${opp.blindCategoryLabel ?? opp.title}`;

      await saveArbitrageOperation(targetUser, {
        ruta: routeLabel,
        capitalUsado: activeCapital,
        gananciaNeta: opp.netProfitArs,
        spreadNetoPct: opp.netSpreadPct,
      });

      if (opp.netProfitArs > 0) {
        if (operator) {
          authFetch('/api/rounds/complete', {
            method: 'POST',
            body: JSON.stringify({
              routeSummary: routeLabel,
              capitalArs: activeCapital,
              netProfitArs: opp.netProfitArs,
              elapsedSec: 150,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.operator) setOperatorState(d.operator);
            })
            .catch(() => {});
        }
        fireGoalCelebration({
          profitArs: opp.netProfitArs,
          spreadPct: opp.netSpreadPct,
          capitalArs: activeCapital,
          routeHint: opp.blindCategoryLabel ?? opp.title,
        });
      }

      const revealedAt = revealedAtMap[opp.id] ?? revealedDollarIds[opp.id];
      const elapsedSec = revealedAt ? Math.round((Date.now() - revealedAt) / 1000) : null;
      if (elapsedSec !== null && elapsedSec < 180) {
        await triggerEliteSpeedReward();
      } else {
        showToast(`Guardada en Historial (${formatSignedArs(opp.netProfitArs)}).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup')) {
        setIsAuthOpen(true);
        showToast('Tocá "Continuar con Google" para iniciar sesión.');
      } else {
        showToast('No se pudo guardar la operación.');
      }
    } finally {
      setSavingDollarOperationId(null);
    }
  };

  const handleRevealChain = (chain: ChainArbitrageOpportunity) => {
    const now = Date.now();
    setRevealedChainIds((prev) => ({ ...prev, [chain.id]: now }));
    setRevealedAtMap((prev) => ({ ...prev, [chain.id]: now }));
    showToast(
      `Cadena destapada: ${chain.buyCoin} (${chain.buyExchangeName}) → ${chain.sellCoin} (${chain.sellExchangeName})`
    );
  };

  const handleRegisterChainOperationToFirestore = async (
    chain: ChainArbitrageOpportunity,
    isRevealed: boolean
  ) => {
    setSavingChainId(chain.id);
    try {
      let targetUser = firebaseUser;
      if (!targetUser) {
        targetUser = await signInWithGoogle();
      }
      if (!targetUser) {
        setIsAuthOpen(true);
        showToast('Iniciá sesión con Google para guardar.');
        return;
      }

      const routeLabel = isRevealed
        ? `Cadena 3x: ${chain.buyCoin} (${chain.buyExchangeName}) → ${chain.sellCoin} (${chain.sellExchangeName})`
        : chain.blindCategoryLabel;

      await saveArbitrageOperation(targetUser, {
        ruta: routeLabel,
        capitalUsado: activeCapital,
        gananciaNeta: chain.netProfitArs,
        spreadNetoPct: chain.netSpreadPct,
      });

      if (chain.netProfitArs > 0) {
        if (operator) {
          authFetch('/api/rounds/complete', {
            method: 'POST',
            body: JSON.stringify({
              routeSummary: routeLabel,
              capitalArs: activeCapital,
              netProfitArs: chain.netProfitArs,
              elapsedSec: 160,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.operator) setOperatorState(d.operator);
            })
            .catch(() => {});
        }
        fireGoalCelebration({
          profitArs: chain.netProfitArs,
          spreadPct: chain.netSpreadPct,
          capitalArs: activeCapital,
          routeHint: `${chain.buyCoin} → ${chain.sellCoin}`,
          isChain: true,
        });
      }

      const revealedAt = revealedAtMap[chain.id] ?? revealedChainIds[chain.id];
      const elapsedSec = revealedAt ? Math.round((Date.now() - revealedAt) / 1000) : null;
      if (elapsedSec !== null && elapsedSec < 180) {
        await triggerEliteSpeedReward();
      } else {
        showToast(`Cadena guardada (${formatSignedArs(chain.netProfitArs)}).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup')) {
        setIsAuthOpen(true);
        showToast('Tocá "Continuar con Google" para iniciar sesión.');
      } else {
        showToast('No se pudo guardar la cadena.');
      }
    } finally {
      setSavingChainId(null);
    }
  };

  const handleCompleteChainRound = async (
    chain: ChainArbitrageOpportunity,
    fallbackElapsedSec: number
  ) => {
    const revealedAt = revealedAtMap[chain.id] ?? revealedChainIds[chain.id];
    const realElapsedSec = revealedAt
      ? Math.max(1, Math.round((Date.now() - revealedAt) / 1000))
      : fallbackElapsedSec;

    let chosenCuil = cuilProfiles[0]?.name ?? 'Titular 1';
    setCuilProfiles((prev) => {
      if (prev.length === 0) return prev;
      let bestIdx = 0;
      let maxFree = -Infinity;
      prev.forEach((c, idx) => {
        const free = c.limit - c.used;
        if (free > maxFree) {
          maxFree = free;
          bestIdx = idx;
        }
      });
      chosenCuil = prev[bestIdx].name;
      return prev.map((c, idx) =>
        idx === bestIdx ? { ...c, used: c.used + activeCapital } : c
      );
    });

    const routeLabel = `Cadena 3x: ${chain.buyCoin} (${chain.buyExchangeName}) → ${chain.sellCoin} (${chain.sellExchangeName})`;
    const newLog: CompletedRoundLog = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      time: clockText,
      routeLabel,
      buyExchangeName: `${chain.buyExchangeName} (${chain.buyCoin})`,
      sellExchangeName: `${chain.sellExchangeName} (${chain.sellCoin})`,
      capitalArs: activeCapital,
      netProfitArs: chain.netProfitArs,
      netSpreadPct: chain.netSpreadPct,
      elapsedSec: realElapsedSec,
      cuilName: chosenCuil,
    };

    setCompletedLogs((prev) => [newLog, ...prev]);

    if (chain.netProfitArs > 0) {
      fireGoalCelebration({
        profitArs: chain.netProfitArs,
        spreadPct: chain.netSpreadPct,
        capitalArs: activeCapital,
        routeHint: `${chain.buyCoin} → ${chain.sellCoin}`,
        isChain: true,
      });
    }

    if (firebaseUser) {
      try {
        await saveArbitrageOperation(firebaseUser, {
          ruta: routeLabel,
          capitalUsado: activeCapital,
          gananciaNeta: chain.netProfitArs,
          spreadNetoPct: chain.netSpreadPct,
        });
      } catch {
        // non-fatal
      }
    }

    if (firebaseUser && operator) {
      try {
        const res = await authFetch('/api/rounds/complete', {
          method: 'POST',
          body: JSON.stringify({
            routeSummary: routeLabel,
            capitalArs: activeCapital,
            netProfitArs: chain.netProfitArs,
            elapsedSec: realElapsedSec,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.operator) setOperatorState(data.operator);
          if (data.referralBonusAwarded) {
            showToast('🎁 ¡Bono referido acreditado! Ganaste +1 destape gratis extra.');
          }
        }
      } catch {
        // non-fatal
      }
    }

    if (realElapsedSec < 180) {
      await triggerEliteSpeedReward();
    } else {
      showToast(`Cadena cobrada (${formatSignedArs(chain.netProfitArs)})`);
    }
  };

  const handleChainSnowball = (profitArs: number) => {
    const gain = Math.max(0, Math.round(profitArs));
    const nextCapital = Math.round(activeCapital + gain);
    setSnowballState((prev) =>
      prev.active
        ? {
            active: true,
            rounds: prev.rounds + 1,
            startCapital: prev.startCapital,
            totalProfit: prev.totalProfit + gain,
          }
        : {
            active: true,
            rounds: 1,
            startCapital: activeCapital,
            totalProfit: gain,
          }
    );
    setCapitalInput(nextCapital.toLocaleString('es-AR'));
    setActiveCapital(nextCapital);
    setValidationError(null);
    setGoalCelebration(null);
    void runScan(nextCapital, priceMode);
    showToast(`❄️ Bola de Nieve activa: nuevo capital ${formatArs(nextCapital)}`);
  };

  const handleResetSnowball = () => {
    const restore = snowballState.startCapital || DEFAULT_CAPITAL_ARS;
    setSnowballState({
      active: false,
      rounds: 0,
      startCapital: restore,
      totalProfit: 0,
    });
    setCapitalInput(restore.toLocaleString('es-AR'));
    setActiveCapital(restore);
    void runScan(restore, priceMode);
    showToast(`Capital reiniciado a ${formatArs(restore)}.`);
  };

  const handleQuickGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Sesión iniciada.');
    } catch {
      setIsAuthOpen(true);
    }
  };

  const accountMatchesRoute = useCallback(
    (route: ArbitrageRoute): boolean => {
      const buyKey = route.buyExchangeId.replace(/exchange$/, '');
      const sellKey = route.sellExchangeId.replace(/exchange$/, '');
      const buyOk = Boolean(activeAccounts[route.buyExchangeId] ?? activeAccounts[buyKey]);
      const sellOk = Boolean(activeAccounts[route.sellExchangeId] ?? activeAccounts[sellKey]);
      return buyOk && sellOk;
    },
    [activeAccounts]
  );

  const baseRoutes = useMemo(() => {
    if (!scanData) return [];
    const q = searchQuery.trim().toLowerCase();
    return scanData.routes.filter((route) => {
      // Solo mostramos vueltas con ganancia neta positiva (nunca pérdidas)
      if (!route.isProfitable || route.netProfitArs <= 0) return false;
      if (filterByMyAccounts && !accountMatchesRoute(route)) return false;
      if (q) {
        const matchesBuy =
          route.buyExchangeName.toLowerCase().includes(q) ||
          route.buyExchangeId.toLowerCase().includes(q);
        const matchesSell =
          route.sellExchangeName.toLowerCase().includes(q) ||
          route.sellExchangeId.toLowerCase().includes(q);
        return matchesBuy || matchesSell;
      }
      return true;
    });
  }, [scanData, searchQuery, filterByMyAccounts, accountMatchesRoute]);

  const filteredDollarOpportunities = useMemo(() => {
    const list = [...(scanData?.dollarOpportunities ?? [])]
      .filter((o) => o.isProfitable && o.netProfitArs > 0 && !o.isDisabled)
      .sort((a, b) => b.netProfitArs - a.netProfitArs || b.netSpreadPct - a.netSpreadPct);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        o.buyLabel.toLowerCase().includes(q) ||
        o.sellLabel.toLowerCase().includes(q) ||
        o.cuilStrategyLabel.toLowerCase().includes(q)
    );
  }, [scanData, searchQuery]);

  const filteredChainOpportunities = useMemo(() => {
    const list = [...(scanData?.chainOpportunities ?? [])]
      .filter((c) => c.isProfitable && c.netProfitArs > 0)
      .sort((a, b) => b.netProfitArs - a.netProfitArs || b.netSpreadPct - a.netSpreadPct);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.buyCoin.toLowerCase().includes(q) ||
        c.sellCoin.toLowerCase().includes(q) ||
        c.buyExchangeName.toLowerCase().includes(q) ||
        c.sellExchangeName.toLowerCase().includes(q)
    );
  }, [scanData, searchQuery]);

  const tabCounts = useMemo(() => {
    return {
      all: baseRoutes.length + filteredDollarOpportunities.length,
      profitable: baseRoutes.length,
      cadenas: filteredChainOpportunities.length,
      dolar_mep: filteredDollarOpportunities.length,
    };
  }, [baseRoutes, filteredChainOpportunities, filteredDollarOpportunities]);

  const filteredRoutes = useMemo(() => {
    return [...baseRoutes].sort(
      (a, b) => b.netProfitArs - a.netProfitArs || b.netSpreadPct - a.netSpreadPct
    );
  }, [baseRoutes]);

  const parallelProfitPotential = useMemo(() => {
    if (!scanData) return 0;
    return scanData.routes
      .filter((r) => r.isProfitable)
      .slice(0, 4)
      .reduce((sum, r) => sum + r.netProfitArs, 0);
  }, [scanData]);

  const filteredQuotes = useMemo(() => {
    if (!scanData) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scanData.quotes;
    return scanData.quotes.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)
    );
  }, [scanData, searchQuery]);

  const handleCompleteRound = async (route: ArbitrageRoute, fallbackElapsedSec: number) => {
    const revealedAt = revealedAtMap[route.id];
    const realElapsedSec = revealedAt
      ? Math.max(1, Math.round((Date.now() - revealedAt) / 1000))
      : fallbackElapsedSec;

    let chosenCuil = cuilProfiles[0]?.name ?? 'Titular 1';
    setCuilProfiles((prev) => {
      if (prev.length === 0) return prev;
      let bestIdx = 0;
      let maxFree = -Infinity;
      prev.forEach((c, idx) => {
        const free = c.limit - c.used;
        if (free > maxFree) {
          maxFree = free;
          bestIdx = idx;
        }
      });
      chosenCuil = prev[bestIdx].name;
      return prev.map((c, idx) =>
        idx === bestIdx ? { ...c, used: c.used + activeCapital } : c
      );
    });

    const routeLabel = `${route.buyExchangeName} → ${route.sellExchangeName}`;
    const newLog: CompletedRoundLog = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      time: clockText,
      routeLabel,
      buyExchangeName: route.buyExchangeName,
      sellExchangeName: route.sellExchangeName,
      capitalArs: activeCapital,
      netProfitArs: route.netProfitArs,
      netSpreadPct: route.netSpreadPct,
      elapsedSec: realElapsedSec,
      cuilName: chosenCuil,
    };

    setCompletedLogs((prev) => [newLog, ...prev]);

    if (firebaseUser) {
      try {
        await saveArbitrageOperation(firebaseUser, {
          ruta: routeLabel,
          capitalUsado: activeCapital,
          gananciaNeta: route.netProfitArs,
          spreadNetoPct: route.netSpreadPct,
        });
      } catch {
        // non-fatal
      }
    }

    if (firebaseUser && operator) {
      try {
        const res = await authFetch('/api/rounds/complete', {
          method: 'POST',
          body: JSON.stringify({
            routeSummary: routeLabel,
            capitalArs: activeCapital,
            netProfitArs: route.netProfitArs,
            elapsedSec: realElapsedSec,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.operator) setOperatorState(data.operator);
        }
      } catch {
        // local log remains recorded
      }
    }

    if (route.netProfitArs > 0) {
      fireGoalCelebration({
        profitArs: route.netProfitArs,
        spreadPct: route.netSpreadPct,
        capitalArs: activeCapital,
        routeHint: routeLabel,
      });
    }

    if (realElapsedSec < 180) {
      await triggerEliteSpeedReward();
    } else {
      showToast(`Cobro registrado (${formatSignedArs(route.netProfitArs)})`);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      capitalArs: activeCapital,
      cuilProfiles,
      activeAccounts,
      completedLogs,
      gamification,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vueltaar_respaldo_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo descargado.');
  };

  const handleExportCsv = () => {
    const header = 'Horario,Ruta,Capital_ARS,Diferencia_Neta_Pct,Ganancia_Neta_ARS\n';
    const rowsSource =
      completedLogs.length > 0
        ? completedLogs.map(
            (l) =>
              `${l.time},"${l.routeLabel}",${l.capitalArs},${l.netSpreadPct.toFixed(2)},${Math.round(l.netProfitArs)}`
          )
        : (scanData?.routes.filter((r) => r.isProfitable && r.netProfitArs > 0).slice(0, 10) ?? []).map(
            (r) =>
              `${clockText},"Ruta Protegida",${activeCapital},${r.netSpreadPct.toFixed(2)},${Math.round(r.netProfitArs)}`
          );
    const blob = new Blob([header + rowsSource.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vueltaar_rutas_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Planilla descargada.');
  };

  const revealActionLabel = !operator
    ? 'Destapar ruta (Ingresar)'
    : operator.role === 'ADMIN'
    ? 'Destapar GRATIS (Acceso Maestro)'
    : operator.hasActiveProPass
    ? 'Destapar GRATIS (Pase Libre)'
    : operator.referralBonusReveals > 0
    ? `Destapar GRATIS (${operator.referralBonusReveals} premio invitación)`
    : operator.unpaidRevealsCount >= 3
    ? 'Liquidar saldo (3/3) o Pase Libre'
    : !operator.freeTrialUsed && !operator.trialBypassBlocked
    ? 'Destapar ruta GRATIS (1° jugada)'
    : `Destapar ruta (Tarifa ${currentTier.ratePct}% s/ neta)`;

  const goalPct =
    operator && operator.goalTarget > 0
      ? Math.min(100, Math.round((operator.goalSaved / operator.goalTarget) * 100))
      : 0;

  return (
    <div id="top" className="min-h-screen bg-[#0B0E11] text-[#EAECEF] flex flex-col">
      <Header
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onRefresh={handleHeaderRefresh}
        isLoading={isLoading}
        operator={operator}
        isSignedIn={Boolean(firebaseUser || isMasterSession)}
        isAdmin={isFounderAdmin}
        xp={gamification.xp}
        marketStatus={marketStatus}
        alertPermission={alertPermission}
        onActivateAlerts={() => void handleActivateAlerts()}
        onOpenAuth={() => openAuthModal('operador')}
        onOpenAdmin={() => setIsAdminOpen(true)}
        onOpenMasterAccess={handleOpenMasterAccess}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 pt-3 pb-24 md:pb-10 space-y-3">
        {/* Aviso de liquidación solo si hay saldo pendiente */}
        {operator && !operator.hasActiveProPass && (operator.unpaidFeeDue > 0 || operator.unpaidRevealsCount >= 3) && (
          <div className="bg-[#1E2329] border border-[#FCD535]/50 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="text-sm font-bold text-[#EAECEF]">
              Saldo pendiente:{' '}
              <span className="font-mono tabular-nums text-[#FCD535]">
                {formatArs(operator.unpaidFeeDue)}
              </span>{' '}
              <span className="text-xs text-[#9CA3AF]">({operator.unpaidRevealsCount}/3)</span>
            </div>
            <button
              type="button"
              onClick={() => openSettlementModal('debt')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#FCD535] text-[#0B0E11] font-extrabold text-sm shrink-0"
            >
              <CreditCard className="w-4 h-4" aria-hidden="true" />
              <span>Liquidar</span>
            </button>
          </div>
        )}

        {/* Cotizaciones de dólar y referencia internacional */}
        {activeSection !== 'historial' && activeSection !== 'bot' && (
          <MarketRatesStrip
            dollarRates={scanData?.dollarRates}
            globalSpot={scanData?.globalSpot}
          />
        )}

        {/* BOT AUTOMÁTICO TAB */}
        {activeSection === 'bot' && (
          <BotPanel
            onOpenAuth={() => openAuthModal('operador')}
            onOpenBotPlans={() => openSettlementModal('bot')}
            onToast={showToast}
          />
        )}

        {/* RADAR TAB (100% Focused on finding and executing profit) */}
        {activeSection === 'rutas' && (
          <>
            <ControlPanel
              capitalInput={capitalInput}
              activeCapital={activeCapital}
              onCapitalInputChange={handleCapitalChange}
              onSelectPreset={handleSelectPreset}
              onScanSubmit={handleScanSubmit}
              priceMode={priceMode}
              onPriceModeChange={handlePriceModeChange}
              validationError={validationError}
              isLoading={isLoading}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              parallelProfitPotential={parallelProfitPotential}
              profitableRoutesCount={scanData?.profitableRoutesCount ?? 0}
              cuilProfiles={cuilProfiles}
              goalSoundEnabled={goalSoundEnabled}
              onToggleGoalSound={handleToggleGoalSound}
              onOpenCuils={() => setIsAccountsOpen(true)}
              onOpenAcademy={() => setIsAcademyOpen(true)}
            />

            {snowballState.active && (
              <div className="bg-[#161A1E] border border-[#00D1FF]/50 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Snowflake className="w-5 h-5 text-[#00D1FF] shrink-0" aria-hidden="true" />
                  <div className="min-w-0 text-sm">
                    <span className="font-extrabold text-[#00D1FF]">
                      Bola de Nieve · Vuelta #{snowballState.rounds}
                    </span>{' '}
                    <span className="font-mono tabular-nums font-bold text-[#0ECB81]">
                      {formatSignedArs(snowballState.totalProfit)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleResetSnowball}
                  className="min-h-[38px] px-3 rounded-lg bg-[#0B0E11] border border-[#2B3139] text-xs font-bold text-[#B7BDC6] hover:text-[#EAECEF] shrink-0"
                >
                  Reiniciar
                </button>
              </div>
            )}

            <GamificationBar
              gamification={gamification}
              todayProfitArs={todayProfitArs}
              isSyncedToFirebase={Boolean(firebaseUser)}
              onUpdateDailyGoal={async (nextGoal) => {
                await updateDailyGoal(nextGoal);
                showToast(`Meta diaria: ${formatArs(nextGoal)}.`);
              }}
            />

            {fetchError && (
              <div
                role="alert"
                className="bg-[#F6465D]/10 border border-[#F6465D]/45 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-[#F6465D] shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#EAECEF]">{fetchError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void runScan(activeCapital, priceMode)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 text-sm font-extrabold bg-[#F6465D]/20 text-[#EAECEF] border border-[#F6465D]/50 rounded-xl shrink-0"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Reintentar</span>
                </button>
              </div>
            )}

            {isLoading && !scanData && (
              <div aria-busy="true" aria-label="Cargando rutas" className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-[#1E2329] border border-[#2B3139] rounded-xl h-28 animate-pulse"
                  />
                ))}
              </div>
            )}

            {scanData && (
              <section id="radar-opportunities" aria-label="Rutas de arbitraje rentables" className="space-y-3">
                {/* Re-open Best Round Popup Banner when a profitable opportunity is live */}
                {bestOverallOpportunity && (
                  <button
                    type="button"
                    onClick={() => {
                      setBestRoundPopup(bestOverallOpportunity);
                      speakArgentineBestRound({
                        profitArs: bestOverallOpportunity.netProfitArs,
                        spreadPct: bestOverallOpportunity.netSpreadPct,
                        kindLabel: bestOverallOpportunity.kindLabel,
                        force: true,
                      });
                    }}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#0ECB81]/12 border border-[#0ECB81]/50 flex items-center justify-between gap-2 text-left transition-colors hover:bg-[#0ECB81]/18"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Flame className="w-4 h-4 text-[#FCD535] shrink-0" aria-hidden="true" />
                      <span className="text-xs sm:text-sm font-extrabold text-[#EAECEF] truncate">
                        Vuelta #1 ahora: {bestOverallOpportunity.kindLabel}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-black text-[#0ECB81] shrink-0">
                      +{formatArs(bestOverallOpportunity.netProfitArs)}
                    </span>
                  </button>
                )}

                {/* 4 Pestañas claras: solo rutas con ganancia neta positiva */}
                <div
                  role="tablist"
                  aria-label="Filtrar oportunidades rentables"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#1E2329] border border-[#2B3139] p-1.5 rounded-xl"
                >
                  {(
                    [
                      { id: 'all', label: 'Ganadoras', count: tabCounts.all },
                      { id: 'profitable', label: 'USDT Directas', count: tabCounts.profitable },
                      { id: 'cadenas', label: 'Cadenas 3x', count: tabCounts.cadenas },
                      { id: 'dolar_mep', label: 'Dólar / MEP', count: tabCounts.dolar_mep },
                    ] as const
                  ).map((tab) => {
                    const active = routeFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setRouteFilter(tab.id);
                          if (tab.id === 'dolar_mep' && !marketStatus.isMepOpen) {
                            speakArgentineWarning(
                              '¡Ojo che! El Dólar MEP está cerrado ahora. Igual tenés Dólar Blue y Cripto activos las veinticuatro horas.',
                              { tone: 'warning', dedupeKey: 'mep-tab-closed' }
                            );
                          }
                        }}
                        className={`min-h-[44px] flex items-center justify-between gap-2 px-3.5 rounded-lg text-sm font-extrabold transition-all ${
                          active
                            ? 'theme-accent-btn'
                            : 'text-[#B7BDC6] hover:bg-[#252B33] hover:text-[#EAECEF]'
                        }`}
                      >
                        <span className="truncate">{tab.label}</span>
                        <span
                          className={`font-mono tabular-nums text-xs ${
                            active ? 'opacity-90' : 'text-[#9CA3AF]'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!operator && (
                  <button
                    type="button"
                    onClick={() => openAuthModal('operador')}
                    className="w-full min-h-[44px] px-4 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 theme-accent-soft"
                  >
                    <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Ingresá para destapar tu 1° jugada gratis</span>
                  </button>
                )}

                {routeFilter === 'cadenas' && (
                  <ChainRoutesList
                    chains={filteredChainOpportunities}
                    capitalArs={scanData.capitalArs}
                    revealedChainIds={revealedChainIds}
                    isAdmin={operator?.role === 'ADMIN'}
                    savingChainId={savingChainId}
                    onRevealChain={handleRevealChain}
                    onRegisterChain={(chain, isRev) =>
                      void handleRegisterChainOperationToFirestore(chain, isRev)
                    }
                    onCompleteChainRound={(chain, sec) =>
                      void handleCompleteChainRound(chain, sec)
                    }
                    onToast={showToast}
                  />
                )}

                {routeFilter !== 'dolar_mep' && routeFilter !== 'cadenas' && (
                  <>
                    {filteredRoutes.length === 0 ? (
                      (routeFilter === 'profitable' || filteredDollarOpportunities.length === 0) && (
                        <div className="bg-[#1E2329] border border-[#0ECB81]/35 rounded-xl p-6 text-center space-y-3">
                          <p className="text-base font-extrabold text-[#EAECEF]">
                            Solo mostramos vueltas que te hacen ganar plata.
                          </p>
                          <p className="text-sm text-[#9CA3AF]">
                            En este instante ocultamos las operaciones a pérdida para cuidar tu capital. Apenas aparezca una vuelta ganadora te avisamos en vivo.
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => void runScan(activeCapital, priceMode)}
                              className="min-h-[44px] px-5 rounded-xl font-extrabold text-sm theme-accent-btn"
                            >
                              Actualizar precios ahora
                            </button>
                            {(filterByMyAccounts || searchQuery.trim()) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchQuery('');
                                  setFilterByMyAccounts(false);
                                }}
                                className="min-h-[44px] px-4 rounded-xl bg-[#0B0E11] border border-[#2B3139] font-bold text-sm text-[#EAECEF]"
                              >
                                Ver todas las plataformas
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    ) : (
                      <RankedRoutesList
                        routes={filteredRoutes}
                        quotesById={quotesById}
                        spreadHistoryMap={spreadHistoryMap}
                        capitalArs={scanData.capitalArs}
                        safeRounds={cuilCapacity.safeRounds}
                        titularesCount={cuilCapacity.titularesCount}
                        cuilProfiles={cuilProfiles}
                        cuilAssignments={cuilAssignments}
                        onChangeCuilAssignment={handleChangeCuilAssignment}
                        revealedRoutes={revealedRoutes}
                        isAdmin={operator?.role === 'ADMIN'}
                        revealingRouteId={revealingRouteId}
                        savingOperationRouteId={savingOperationRouteId}
                        revealActionLabel={revealActionLabel}
                        onRevealRoute={(r) => void handleRevealRoute(r)}
                        onRegisterOperation={(r, rev) =>
                          void handleRegisterOperationToFirestore(r, rev)
                        }
                        onCompleteRound={(r, sec) => void handleCompleteRound(r, sec)}
                        onToast={showToast}
                      />
                    )}
                  </>
                )}

                {(routeFilter === 'all' || routeFilter === 'dolar_mep') && (
                  <DollarArbitrageList
                    dollarRates={scanData.dollarRates}
                    opportunities={filteredDollarOpportunities}
                    spreadHistoryMap={spreadHistoryMap}
                    capitalArs={scanData.capitalArs}
                    cuilProfiles={cuilProfiles}
                    cuilAssignments={cuilAssignments}
                    onChangeCuilAssignment={handleChangeCuilAssignment}
                    revealedDollarIds={revealedDollarIds}
                    isAdmin={operator?.role === 'ADMIN'}
                    hideWhenEmpty={routeFilter !== 'dolar_mep'}
                    onRevealDollarOpportunity={handleRevealDollarOpportunity}
                    savingOperationId={savingDollarOperationId}
                    viewMode="cards"
                    onOpenCuilConfig={() => setIsAccountsOpen(true)}
                    onRegisterDollarOperation={(opp, isRev) =>
                      void handleRegisterDollarOperationToFirestore(opp, isRev)
                    }
                    onToast={showToast}
                  />
                )}
              </section>
            )}
          </>
        )}

        {/* PRECIOS TAB (Mobile-safe stacked quotes, zero horizontal scrollbars) */}
        {scanData && activeSection === 'cotizaciones' && (
          <QuotesTable
            quotes={filteredQuotes}
            lowestBuyId={scanData.lowestBuyExchange?.id}
            highestSellId={scanData.highestSellExchange?.id}
            priceMode={priceMode}
          />
        )}

        {/* HISTORIAL TAB (Account stats, Daily Logs, Cloud History) */}
        {activeSection === 'historial' && (
          <div className="space-y-3">
            <GamificationBar
              gamification={gamification}
              todayProfitArs={todayProfitArs}
              isSyncedToFirebase={Boolean(firebaseUser)}
              onUpdateDailyGoal={async (nextGoal) => {
                await updateDailyGoal(nextGoal);
                showToast(`Meta diaria: ${formatArs(nextGoal)}.`);
              }}
            />

            {operator && (
              <section
                aria-label="Estado de cuenta, Pase Pro y Referidos"
                className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-4 space-y-3"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <div className="text-xs text-[#9CA3AF]">Operador</div>
                    <div className="text-sm font-extrabold text-[#EAECEF] truncate">
                      {operator.nombre}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#9CA3AF]">Plan / Bloque</div>
                    <div className="text-sm font-mono font-extrabold text-[#00D1FF]">
                      {operator.role === 'ADMIN'
                        ? '👑 MAESTRO'
                        : operator.hasActiveBotPass
                        ? '🤖 BOT ACTIVO'
                        : operator.hasActiveProPass
                        ? '👑 PASE LIBRE'
                        : `${operator.unpaidRevealsCount}/3 · ${currentTier.ratePct}% neta`}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#9CA3AF]">Destapes Invitación</div>
                    <div className="text-sm font-mono font-extrabold text-[#FCD535]">
                      {operator.referralBonusReveals} gratis ({operator.referralsCount} amigos)
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#9CA3AF] flex items-center gap-1">
                      <Target className="w-3.5 h-3.5 text-[#0ECB81]" aria-hidden="true" />
                      <span className="truncate">{operator.goalType}</span>
                    </div>
                    <div className="text-sm font-mono font-extrabold text-[#0ECB81]">
                      {formatArs(operator.goalSaved)} ({goalPct}%)
                    </div>
                  </div>
                </div>

                {/* Invitaciones y Pase Libre */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      const link = `${window.location.origin}/?ref=${operator.referralCode}`;
                      const text = `🔥 Te paso VueltaAR para arbitrar USDT, USDC, DAI y MEP en vivo. Entrá con mi código ${operator.referralCode} y ganamos destapes gratis: ${link}`;
                      try {
                        await navigator.clipboard.writeText(text);
                        showToast('Enlace de invitación copiado (+3 destapes gratis por amigo).');
                      } catch {
                        showToast(`Tu código de invitación: ${operator.referralCode}`);
                      }
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#FCD535]/12 border border-[#FCD535]/45 text-sm font-extrabold text-[#FCD535]"
                  >
                    <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Invitar (+3 gratis) · {operator.referralCode}</span>
                    <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>

                  {!operator.hasActiveProPass ? (
                    <button
                      type="button"
                      onClick={() => openSettlementModal('pro')}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#00D1FF] text-[#0B0E11] font-extrabold text-sm"
                    >
                      <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Activar Pase Libre (Ilimitado)</span>
                    </button>
                  ) : (
                    <div className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#00D1FF]/15 border border-[#00D1FF]/45 text-sm font-extrabold text-[#00D1FF]">
                      <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {operator.role === 'ADMIN'
                          ? 'Acceso Maestro sin vencimiento'
                          : `Pase Libre hasta ${
                              operator.proPassExpiresAt
                                ? new Date(operator.proPassExpiresAt).toLocaleDateString('es-AR')
                                : 'activo'
                            }`}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {!operator.hasActiveProPass && (operator.unpaidFeeDue > 0 || operator.unpaidRevealsCount >= 3) && (
                    <button
                      type="button"
                      onClick={() => openSettlementModal('debt')}
                      className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#FCD535] text-[#0B0E11] font-extrabold text-sm"
                    >
                      <CreditCard className="w-4 h-4" aria-hidden="true" />
                      <span>Liquidar saldo ({formatArs(operator.unpaidFeeDue)})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void refreshProfile()}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#0B0E11] border border-[#2B3139] text-sm font-bold text-[#EAECEF]"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Sincronizar</span>
                  </button>
                </div>
              </section>
            )}

            <DailyLogsPanel
              logs={completedLogs}
              onClearLogs={() => setCompletedLogs([])}
              onExportCsv={handleExportCsv}
              onExportJson={handleExportJson}
            />

            <MyHistorySection
              firebaseUser={firebaseUser}
              operations={firestoreOperations}
              isLoading={isHistoryLoading}
              errorMessage={historyError}
              onSignIn={() => void handleQuickGoogleSignIn()}
              onDeleteOperation={(id) => void handleDeleteFirestoreOperation(id)}
            />
          </div>
        )}
      </main>

      <AccountsModal
        isOpen={isAccountsOpen}
        onClose={() => setIsAccountsOpen(false)}
        activeAccounts={activeAccounts}
        onToggleAccount={(id) =>
          setActiveAccounts((prev) => ({ ...prev, [id]: !prev[id] }))
        }
        onApplyPreset={(preset) => {
          if (preset === 'basico') {
            setActiveAccounts({
              ...Object.fromEntries(Object.keys(DEFAULT_ACTIVE_ACCOUNTS).map((k) => [k, false])),
              fiwind: true,
              binancep2p: true,
              lemoncash: true,
            });
            showToast('Perfil básico aplicado.');
          } else {
            setActiveAccounts(
              Object.fromEntries(Object.keys(DEFAULT_ACTIVE_ACCOUNTS).map((k) => [k, true]))
            );
            showToast('Todas las plataformas activadas.');
          }
        }}
        filterByMyAccounts={filterByMyAccounts}
        onToggleFilterByMyAccounts={() => setFilterByMyAccounts((p) => !p)}
        cuilProfiles={cuilProfiles}
        onAddCuil={(name, color: CuilColorId, trackRole?: CuilTrackRole) => {
          setCuilProfiles((prev) => {
            if (prev.length >= MAX_CUIL_TITULARES) return prev;
            return [
              ...prev,
              {
                id: `cuil_${Date.now()}`,
                name,
                used: 0,
                limit: DEFAULT_CUIL_MONTHLY_LIMIT,
                color,
                trackRole: trackRole ?? (prev.length === 1 ? 'mep' : 'crypto'),
              },
            ];
          });
          showToast(`Titular "${name}" agregado.`);
        }}
        onUpdateCuilColor={(id, color) =>
          setCuilProfiles((prev) =>
            prev.map((c) => (c.id === id ? { ...c, color } : c))
          )
        }
        onRemoveCuil={(id) =>
          setCuilProfiles((prev) => prev.filter((c) => c.id !== id))
        }
        onResetCuilUsage={() =>
          setCuilProfiles((prev) => prev.map((c) => ({ ...c, used: 0 })))
        }
      />

      <AcademyModal
        isOpen={isAcademyOpen}
        onClose={() => setIsAcademyOpen(false)}
        activeAccounts={activeAccounts}
        onMarkReady={(key) => {
          setActiveAccounts((prev) => ({ ...prev, [key]: true }));
          showToast('Plataforma marcada como activa.');
        }}
      />

      <AuthModal
        isOpen={isAuthOpen}
        initialTab={authInitialTab}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={showToast}
        onOpenProPass={() => openSettlementModal('pro')}
      />

      <SettlementModal
        isOpen={isSettlementOpen}
        initialMode={settlementMode}
        onClose={() => setIsSettlementOpen(false)}
        onToast={showToast}
      />

      <AdminPanelModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        onToast={showToast}
      />

      <BestRoundAlertModal
        payload={bestRoundPopup}
        voiceEnabled={goalSoundEnabled}
        onToggleVoice={handleToggleGoalSound}
        onSpeakNow={() => {
          if (bestRoundPopup) {
            speakArgentineBestRound({
              profitArs: bestRoundPopup.netProfitArs,
              spreadPct: bestRoundPopup.netSpreadPct,
              kindLabel: bestRoundPopup.kindLabel,
              force: true,
            });
          }
        }}
        onGoToRound={(chosen) => {
          setBestRoundPopup(null);
          setActiveSection('rutas');
          if (chosen.kind === 'chain') {
            setRouteFilter('cadenas');
            const targetChain = (scanData?.chainOpportunities ?? []).find(
              (c) => c.id === chosen.id
            );
            if (targetChain) handleRevealChain(targetChain);
          } else if (chosen.kind === 'dollar') {
            setRouteFilter('dolar_mep');
            const targetDollar = (scanData?.dollarOpportunities ?? []).find(
              (d) => d.id === chosen.id
            );
            if (targetDollar && !targetDollar.isDisabled) {
              handleRevealDollarOpportunity(targetDollar);
            }
          } else {
            setRouteFilter('profitable');
            const targetRoute = (scanData?.routes ?? []).find((r) => r.id === chosen.id);
            if (targetRoute && operator) {
              void handleRevealRoute(targetRoute);
            }
          }
          window.setTimeout(() => {
            document
              .getElementById('radar-opportunities')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        }}
        onClose={() => setBestRoundPopup(null)}
      />

      <GoalCelebrationModal
        payload={goalCelebration}
        goalSoundEnabled={goalSoundEnabled}
        snowballRoundNumber={snowballState.rounds}
        referralCode={operator?.referralCode}
        onToggleSound={handleToggleGoalSound}
        onChainSnowball={handleChainSnowball}
        onReplayGoalAudio={(profit) => triggerGoalCelebrationAudio(profit)}
        onClose={() => setGoalCelebration(null)}
      />

      {/* Animated Elite Execution Toast (< 3 min) */}
      <AnimatePresence>
        {eliteToast && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.94 }}
            transition={{ duration: 0.25 }}
            role="status"
            data-testid="elite-speed-toast"
            className="fixed bottom-20 md:bottom-16 left-3 right-3 sm:left-auto sm:right-4 z-50 bg-[#1E2329] border-2 border-[#FCD535] text-[#EAECEF] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3"
          >
            <Zap className="w-5 h-5 text-[#FCD535] shrink-0" aria-hidden="true" />
            <div>
              <div className="text-sm font-extrabold text-[#FCD535]">
                ¡Velocidad de Ejecución Élite! ⚡
              </div>
              <div className="text-xs font-mono text-[#EAECEF]">
                +1 Pt · Total {eliteToast.xp} Pts (Nivel {eliteToast.level})
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-4 left-3 right-3 sm:left-auto sm:right-4 z-50 bg-[#1E2329] border border-[var(--accent-border)] text-[#EAECEF] px-4 py-3 rounded-xl shadow-2xl text-sm font-bold text-center sm:text-left"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RadarArbitrageWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
