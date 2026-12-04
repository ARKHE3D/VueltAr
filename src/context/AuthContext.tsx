import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  awardOperatorXpInFirestore,
  computeNextStreak,
  DEFAULT_DAILY_GOAL_ARS,
  subscribeToUserOperations,
  syncUserProfileToFirestore,
  updateDailyGoalInFirestore,
  type FirestoreOperationRecord,
  type GamificationProfile,
} from '../lib/firestoreOperations';
import { computeOperatorLevel, getArgentinaTimeParts } from '../utils/arbitrage';

export interface SafeOperator {
  id: number;
  uid: string;
  email: string;
  nombre: string;
  whatsapp: string;
  role: string;
  estado: string;
  whatsappOptIn: boolean;
  freeTrialUsed: boolean;
  trialBypassBlocked: boolean;
  unpaidRevealsCount: number;
  unpaidGrossProfit: number;
  unpaidFeeDue: number;
  totalPaidFees: number;
  goalType: string;
  goalTarget: number;
  goalSaved: number;
  completedRoundsCount: number;
  avgExecutionSec: number;
  paymentRefCode: string;
  proPlanName: string;
  proPassExpiresAt: string | null;
  hasActiveProPass: boolean;
  botPassExpiresAt: string | null;
  hasActiveBotPass: boolean;
  referralCode: string;
  referralBonusReveals: number;
  referralsCount: number;
  lastActivityAt: string;
  createdAt: string;
}

export interface OperatorMovement {
  id: number;
  eventType: string;
  routeId: string;
  routeSummary: string;
  capitalArs: number;
  grossProfitArs: number;
  feeRatePct: number;
  feeAmountArs: number;
  createdAt: string;
}

interface RegisterOperatorPayload {
  nombre: string;
  whatsapp: string;
  pin: string;
  whatsappOptIn: boolean;
  goalType: string;
  goalTarget: number;
  referralCodeUsed?: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  isMasterSession: boolean;
  operator: SafeOperator | null;
  movements: OperatorMovement[];
  firestoreOperations: FirestoreOperationRecord[];
  gamification: GamificationProfile;
  isHistoryLoading: boolean;
  historyError: string | null;
  isAuthReady: boolean;
  isProfileLoading: boolean;
  deviceFingerprint: string;
  signInWithGoogle: () => Promise<User | null>;
  loginWithMasterKey: (email: string, masterKey: string) => Promise<SafeOperator | null>;
  setupMasterKey: (email: string, masterKey: string) => Promise<SafeOperator | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<SafeOperator | null>;
  registerOperator: (payload: RegisterOperatorPayload) => Promise<SafeOperator>;
  setOperatorState: (op: SafeOperator) => void;
  awardEliteXp: (deltaXp?: number) => Promise<{ xp: number; level: 1 | 2 | 3 }>;
  updateDailyGoal: (dailyGoalArs: number) => Promise<number>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const GAMIFICATION_STORAGE_KEY = 'vueltaar_gamification_v1';

function loadInitialGamification(): GamificationProfile {
  const todayKey = getArgentinaTimeParts().dateKey;
  try {
    const raw =
      localStorage.getItem(GAMIFICATION_STORAGE_KEY) ??
      localStorage.getItem('arbar_gamification_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GamificationProfile>;
      const xp = Math.max(0, Math.floor(Number(parsed.xp) || 0));
      const streakDays = computeNextStreak(
        Number(parsed.streakDays) || 1,
        typeof parsed.lastActiveDate === 'string' ? parsed.lastActiveDate : null,
        todayKey
      );
      const dailyGoalArs = Math.max(
        1_000,
        Math.min(1_000_000_000, Number(parsed.dailyGoalArs) || DEFAULT_DAILY_GOAL_ARS)
      );
      const next: GamificationProfile = {
        xp,
        level: computeOperatorLevel(xp).level,
        streakDays,
        lastActiveDate: todayKey,
        dailyGoalArs,
      };
      localStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(next));
      return next;
    }
  } catch {
    // ignore storage errors
  }

  const initial: GamificationProfile = {
    xp: 0,
    level: 1,
    streakDays: 1,
    lastActiveDate: todayKey,
    dailyGoalArs: DEFAULT_DAILY_GOAL_ARS,
  };
  try {
    localStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

async function computeDeviceFingerprint(): Promise<string> {
  try {
    const cached =
      localStorage.getItem('vueltaar_dfp_v1') ?? localStorage.getItem('arbar_dfp_v1');
    if (cached && cached.length >= 16) {
      return cached;
    }
  } catch {
    // ignore storage read error
  }

  let canvasSig = 'no-canvas';
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillText('VueltaAR-FP-v1', 2, 2);
      canvasSig = canvas.toDataURL().slice(-48);
    }
  } catch {
    // ignore canvas error
  }

  const rawSignals = [
    navigator.userAgent,
    navigator.language,
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    String(Intl.DateTimeFormat().resolvedOptions().timeZone || ''),
    String(navigator.hardwareConcurrency || 0),
    canvasSig,
  ].join('|');

  let digestHex = '';
  try {
    const encoded = new TextEncoder().encode(rawSignals);
    const buf = await crypto.subtle.digest('SHA-256', encoded);
    digestHex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    digestHex = btoa(unescape(encodeURIComponent(rawSignals)))
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 32);
  }

  try {
    localStorage.setItem('vueltaar_dfp_v1', digestHex);
  } catch {
    // ignore storage write error
  }
  return digestHex;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  // Sesión Maestra guardada únicamente en memoria de React (nunca en almacenamiento local del navegador)
  const [masterToken, setMasterToken] = useState<string | null>(null);
  const masterTokenRef = useRef<string | null>(null);
  const [operator, setOperator] = useState<SafeOperator | null>(null);
  const [movements, setMovements] = useState<OperatorMovement[]>([]);
  const [firestoreOperations, setFirestoreOperations] = useState<FirestoreOperationRecord[]>([]);
  const [gamification, setGamification] = useState<GamificationProfile>(loadInitialGamification);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isProfileLoading, setIsProfileLoading] = useState(false);
  const [deviceFingerprint, setDeviceFingerprint] = useState<string>('fp-initializing');

  useEffect(() => {
    void computeDeviceFingerprint().then(setDeviceFingerprint);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(gamification));
    } catch {
      // ignore storage errors
    }
  }, [gamification]);

  const authFetch = useCallback(async (input: string, init: RequestInit = {}) => {
    const mToken = masterTokenRef.current;
    let bearerToken: string | null = null;

    if (mToken) {
      bearerToken = mToken;
    } else if (auth.currentUser) {
      bearerToken = await auth.currentUser.getIdToken();
    }

    if (!bearerToken) {
      throw new Error('Debés iniciar sesión primero.');
    }

    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${bearerToken}`);
    if (!headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { ...init, headers });
  }, []);

  const refreshProfile = useCallback(async (): Promise<SafeOperator | null> => {
    const hasSession = Boolean(masterTokenRef.current || auth.currentUser);
    if (!hasSession) {
      setOperator(null);
      setMovements([]);
      return null;
    }

    setIsProfileLoading(true);
    try {
      const res = await authFetch('/api/auth/me');
      if (!res.ok) {
        if (res.status === 401 && masterTokenRef.current) {
          masterTokenRef.current = null;
          setMasterToken(null);
        }
        setOperator(null);
        setMovements([]);
        return null;
      }
      const data = (await res.json()) as {
        registered: boolean;
        operator: SafeOperator | null;
        movements: OperatorMovement[];
      };
      setOperator(data.operator ?? null);
      setMovements(Array.isArray(data.movements) ? data.movements : []);
      return data.operator ?? null;
    } catch {
      return null;
    } finally {
      setIsProfileLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    let unsubscribeOps: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeOps) {
        unsubscribeOps();
        unsubscribeOps = null;
      }

      setFirebaseUser(user);
      setIsAuthReady(true);

      if (user) {
        void refreshProfile();
        if (user.emailVerified) {
          void syncUserProfileToFirestore(user, gamification)
            .then((synced) => {
              setGamification(synced);
            })
            .catch(() => {
              // logged inside handleFirestoreError
            });
        }
        setIsHistoryLoading(true);
        setHistoryError(null);
        unsubscribeOps = subscribeToUserOperations(
          user,
          (records) => {
            setFirestoreOperations(records);
            setIsHistoryLoading(false);
          },
          (msg) => {
            setHistoryError(msg);
            setIsHistoryLoading(false);
          }
        );
      } else if (!masterTokenRef.current) {
        setOperator(null);
        setMovements([]);
        setFirestoreOperations([]);
        setIsHistoryLoading(false);
        setHistoryError(null);
      }
    });

    return () => {
      if (unsubscribeOps) unsubscribeOps();
      unsubscribeAuth();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshProfile]);

  const awardEliteXp = useCallback(
    async (deltaXp = 1): Promise<{ xp: number; level: 1 | 2 | 3 }> => {
      const nextXp = Math.max(0, Math.min(1_000_000, Math.floor(gamification.xp + deltaXp)));
      const nextLevel = computeOperatorLevel(nextXp).level;
      setGamification((prev) => ({
        ...prev,
        xp: nextXp,
        level: nextLevel,
      }));

      const current = auth.currentUser;
      if (current && current.emailVerified) {
        try {
          return await awardOperatorXpInFirestore(current, gamification.xp, deltaXp);
        } catch {
          // Local update already applied
        }
      }
      return { xp: nextXp, level: nextLevel };
    },
    [gamification.xp]
  );

  const updateDailyGoal = useCallback(async (dailyGoalArs: number): Promise<number> => {
    const safeGoal = Math.max(1_000, Math.min(1_000_000_000, Math.round(dailyGoalArs)));
    setGamification((prev) => ({ ...prev, dailyGoalArs: safeGoal }));

    const current = auth.currentUser;
    if (current && current.emailVerified) {
      try {
        return await updateDailyGoalInFirestore(current, safeGoal);
      } catch {
        // Local update already applied
      }
    }
    return safeGoal;
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    masterTokenRef.current = null;
    setMasterToken(null);
    const cred = await signInWithPopup(auth, googleAuthProvider);
    return cred.user ?? null;
  }, []);

  const loginWithMasterKey = useCallback(
    async (email: string, masterKey: string): Promise<SafeOperator | null> => {
      const res = await fetch('/api/master/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, masterKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo iniciar sesión como Maestro.');
      }
      masterTokenRef.current = String(data.token);
      setMasterToken(String(data.token));
      return await refreshProfile();
    },
    [refreshProfile]
  );

  const setupMasterKey = useCallback(
    async (email: string, masterKey: string): Promise<SafeOperator | null> => {
      const res = await fetch('/api/master/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, masterKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo configurar tu clave maestra.');
      }
      masterTokenRef.current = String(data.token);
      setMasterToken(String(data.token));
      return await refreshProfile();
    },
    [refreshProfile]
  );

  const signOut = useCallback(async () => {
    masterTokenRef.current = null;
    setMasterToken(null);
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setOperator(null);
    setMovements([]);
    setFirestoreOperations([]);
  }, []);

  const registerOperator = useCallback(
    async (payload: RegisterOperatorPayload): Promise<SafeOperator> => {
      const fp =
        deviceFingerprint && deviceFingerprint !== 'fp-initializing'
          ? deviceFingerprint
          : await computeDeviceFingerprint();

      const res = await authFetch('/api/auth/register-operator', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          deviceFingerprint: fp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo guardar tu cuenta de operador.');
      }
      setOperator(data.operator);
      if (Array.isArray(data.movements)) {
        setMovements(data.movements);
      }
      return data.operator as SafeOperator;
    },
    [authFetch, deviceFingerprint]
  );

  const isMasterSession = Boolean(masterToken) || operator?.role === 'ADMIN';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        isMasterSession,
        operator,
        movements,
        firestoreOperations,
        gamification,
        isHistoryLoading,
        historyError,
        isAuthReady,
        isProfileLoading,
        deviceFingerprint,
        signInWithGoogle,
        loginWithMasterKey,
        setupMasterKey,
        signOut,
        refreshProfile,
        registerOperator,
        setOperatorState: setOperator,
        awardEliteXp,
        updateDailyGoal,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
