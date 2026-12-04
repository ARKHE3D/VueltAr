import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeOperatorLevel, getArgentinaTimeParts } from '../utils/arbitrage';

export interface FirestoreOperationRecord {
  id: string;
  userId: string;
  fecha: string;
  ruta: string;
  capitalUsado: number;
  gananciaNeta: number;
  spreadNetoPct: number;
}

export interface SaveOperationInput {
  ruta: string;
  capitalUsado: number;
  gananciaNeta: number;
  spreadNetoPct: number;
}

export interface GamificationProfile {
  xp: number;
  level: 1 | 2 | 3;
  streakDays: number;
  lastActiveDate: string; // YYYY-MM-DD Argentina
  dailyGoalArs: number;
}

export const DEFAULT_DAILY_GOAL_ARS = 10_000;

function getYesterdayKey(todayKey: string): string {
  const [y, m, d] = todayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export function computeNextStreak(
  prevStreak: number,
  prevDate: string | null | undefined,
  todayKey: string
): number {
  const safePrev = Math.max(1, Math.floor(Number(prevStreak) || 1));
  if (!prevDate) return 1;
  if (prevDate === todayKey) return safePrev;
  if (prevDate === getYesterdayKey(todayKey)) {
    return Math.min(3650, safePrev + 1);
  }
  return 1;
}

export async function syncUserProfileToFirestore(
  user: User,
  localFallback?: Partial<GamificationProfile>
): Promise<GamificationProfile> {
  const path = `users/${user.uid}`;
  const cleanName = (user.displayName || user.email?.split('@')[0] || 'Operador')
    .trim()
    .slice(0, 100);
  const cleanEmail = (user.email || 'usuario@arbar.app').trim().slice(0, 160);
  const todayKey = getArgentinaTimeParts().dateKey;
  const userRef = doc(db, 'users', user.uid);

  try {
    const snap = await getDoc(userRef);
    const existing = snap.exists() ? snap.data() : null;

    const currentXp = Math.max(
      0,
      Math.min(
        1_000_000,
        Math.floor(
          Number(existing?.xp ?? localFallback?.xp ?? 0) || 0
        )
      )
    );
    const computedLevel = computeOperatorLevel(currentXp).level;
    const prevDate =
      typeof existing?.lastActiveDate === 'string'
        ? existing.lastActiveDate
        : localFallback?.lastActiveDate;
    const prevStreak = Number(existing?.streakDays ?? localFallback?.streakDays ?? 1);
    const nextStreak = computeNextStreak(prevStreak, prevDate, todayKey);
    const dailyGoalArs = Math.max(
      1_000,
      Math.min(
        1_000_000_000,
        Number(existing?.dailyGoalArs ?? localFallback?.dailyGoalArs ?? DEFAULT_DAILY_GOAL_ARS) ||
          DEFAULT_DAILY_GOAL_ARS
      )
    );

    const payload = {
      uid: user.uid,
      displayName: cleanName || 'Operador',
      email: cleanEmail,
      xp: currentXp,
      level: computedLevel,
      streakDays: nextStreak,
      lastActiveDate: todayKey,
      dailyGoalArs,
      updatedAt: serverTimestamp(),
    };

    if (snap.exists()) {
      await setDoc(userRef, payload, { merge: true });
    } else {
      await setDoc(userRef, payload);
    }

    return {
      xp: currentXp,
      level: computedLevel,
      streakDays: nextStreak,
      lastActiveDate: todayKey,
      dailyGoalArs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function awardOperatorXpInFirestore(
  user: User,
  currentXp: number,
  deltaXp = 1
): Promise<{ xp: number; level: 1 | 2 | 3 }> {
  const path = `users/${user.uid}`;
  const nextXp = Math.max(0, Math.min(1_000_000, Math.floor(currentXp + deltaXp)));
  const nextLevel = computeOperatorLevel(nextXp).level;

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      xp: nextXp,
      level: nextLevel,
      updatedAt: serverTimestamp(),
    });
    return { xp: nextXp, level: nextLevel };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDailyGoalInFirestore(
  user: User,
  dailyGoalArs: number
): Promise<number> {
  const path = `users/${user.uid}`;
  const safeGoal = Math.max(1_000, Math.min(1_000_000_000, Math.round(dailyGoalArs)));

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      dailyGoalArs: safeGoal,
      updatedAt: serverTimestamp(),
    });
    return safeGoal;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveArbitrageOperation(
  user: User,
  input: SaveOperationInput
): Promise<string> {
  const path = `users/${user.uid}/operations`;
  const cleanRuta = input.ruta.trim().slice(0, 120);
  const safeCapital = Math.max(
    1,
    Math.min(1_000_000_000_000, Number(input.capitalUsado) || 0)
  );
  const safeProfit = Math.max(
    -1_000_000_000_000,
    Math.min(1_000_000_000_000, Number(input.gananciaNeta) || 0)
  );
  const safeSpread = Math.max(-100, Math.min(1000, Number(input.spreadNetoPct) || 0));
  const fechaIso = new Date().toISOString().slice(0, 40);

  if (cleanRuta.length < 3) {
    throw new Error('El nombre de la ruta es inválido.');
  }

  try {
    const ref = await addDoc(collection(db, 'users', user.uid, 'operations'), {
      userId: user.uid,
      fecha: fechaIso,
      ruta: cleanRuta,
      capitalUsado: safeCapital,
      gananciaNeta: safeProfit,
      spreadNetoPct: safeSpread,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToUserOperations(
  user: User,
  onData: (records: FirestoreOperationRecord[]) => void,
  onErrorCallback?: (message: string) => void
): Unsubscribe {
  const path = `users/${user.uid}/operations`;
  const q = query(
    collection(db, 'users', user.uid, 'operations'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: FirestoreOperationRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId ?? user.uid),
          fecha: String(data.fecha ?? ''),
          ruta: String(data.ruta ?? ''),
          capitalUsado: Number(data.capitalUsado ?? 0),
          gananciaNeta: Number(data.gananciaNeta ?? 0),
          spreadNetoPct: Number(data.spreadNetoPct ?? 0),
        };
      });
      onData(items);
    },
    (error) => {
      if (onErrorCallback) {
        onErrorCallback('No se pudo leer tu historial en Firestore.');
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function deleteArbitrageOperation(
  user: User,
  operationId: string
): Promise<void> {
  const path = `users/${user.uid}/operations/${operationId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'operations', operationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
