import { formatSignedArs, type SpreadAlertPayload } from '../utils/arbitrage';

export type AlertPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
const notifiedAlertTimestamps = new Map<string, number>();
const ALERT_COOLDOWN_MS = 5 * 60 * 1000; // 5 min cooldown per alert fingerprint

export function getAlertPermissionState(): AlertPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as AlertPermissionState;
}

export async function registerAlertServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function requestPushAlertPermission(): Promise<{
  permission: AlertPermissionState;
  swReady: boolean;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { permission: 'unsupported', swReady: false };
  }

  const reg = await registerAlertServiceWorker();
  let permission = Notification.permission as AlertPermissionState;

  if (permission === 'default') {
    try {
      permission = (await Notification.requestPermission()) as AlertPermissionState;
    } catch {
      permission = 'denied';
    }
  }

  return {
    permission,
    swReady: Boolean(reg),
  };
}

export async function dispatchDesktopSpreadAlert(
  alert: SpreadAlertPayload,
  force = false
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const now = Date.now();
  const lastSent = notifiedAlertTimestamps.get(alert.id) ?? 0;
  if (!force && now - lastSent < ALERT_COOLDOWN_MS) {
    return false;
  }

  notifiedAlertTimestamps.set(alert.id, now);

  const title = `🔥 ArbAR · Spread +${alert.spreadPct.toFixed(2)}% neto`;
  const body = `${alert.routeHint} · Ganancia est. ${formatSignedArs(alert.profitArs)}. Entrá para destapar ahora.`;

  try {
    const reg = await registerAlertServiceWorker();
    if (reg?.active) {
      reg.active.postMessage({
        type: 'SHOW_SPREAD_ALERT',
        title,
        body,
        tag: `arbar-alert-${alert.marketType}`,
        url: '/',
      });
      return true;
    }
    if (reg?.showNotification) {
      await reg.showNotification(title, {
        body,
        tag: `arbar-alert-${alert.marketType}`,
      });
      return true;
    }
    new Notification(title, { body, tag: `arbar-alert-${alert.marketType}` });
    return true;
  } catch {
    return false;
  }
}

export async function sendAlertsActivatedConfirmation(): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const title = '🔔 Alertas ArbAR Activadas';
  const body = 'Te avisaremos en segundo plano apenas el radar detecte un spread > 1,5% neto.';

  try {
    const reg = await registerAlertServiceWorker();
    if (reg?.active) {
      reg.active.postMessage({
        type: 'SHOW_SPREAD_ALERT',
        title,
        body,
        tag: 'arbar-alerts-ready',
        url: '/',
      });
    } else if (reg?.showNotification) {
      await reg.showNotification(title, { body, tag: 'arbar-alerts-ready' });
    } else {
      new Notification(title, { body, tag: 'arbar-alerts-ready' });
    }
  } catch {
    // ignore OS notification error in sandboxed iframes
  }
}
