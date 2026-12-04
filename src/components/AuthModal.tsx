import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Crown,
  Gift,
  KeyRound,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  Smartphone,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { COMMISSION_TIERS } from '../config/affiliates';
import { formatArs } from '../utils/arbitrage';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'operador' | 'maestro';
  onClose: () => void;
  onSuccess?: (msg: string) => void;
  onOpenProPass?: () => void;
}

const GOAL_TYPES = [
  'Salir de Deudas',
  'Fondo de Emergencia',
  'Ahorro Mensual',
  'Viaje / Compra',
];

export function AuthModal({
  isOpen,
  initialTab = 'operador',
  onClose,
  onSuccess,
  onOpenProPass,
}: AuthModalProps) {
  const {
    firebaseUser,
    isMasterSession,
    operator,
    signInWithGoogle,
    loginWithMasterKey,
    setupMasterKey,
    signOut,
    registerOperator,
  } = useAuth();

  const [loginTab, setLoginTab] = useState<'operador' | 'maestro'>(initialTab);
  const [masterStatus, setMasterStatus] = useState<{
    hasMasterKeyConfigured: boolean;
    usingEnvKey: boolean;
    primaryAdminEmail: string;
  } | null>(null);
  const [masterEmail, setMasterEmail] = useState('HiSebastian@gmail.com');
  const [masterKey, setMasterKey] = useState('');

  const [nombre, setNombre] = useState('');
  const [whatsapp, setWhatsapp] = useState('+54 9 ');
  const [pin, setPin] = useState('');
  const [referralCodeUsed, setReferralCodeUsed] = useState('');
  const [goalType, setGoalType] = useState('Salir de Deudas');
  const [goalTarget, setGoalTarget] = useState('300000');
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [copiedRef, setCopiedRef] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoginTab(initialTab);
    setErrorMsg(null);
    try {
      const pendingRef =
        localStorage.getItem('vueltaar_pending_ref_v1') ??
        localStorage.getItem('arbar_pending_ref_v1');
      if (pendingRef && !referralCodeUsed) {
        setReferralCodeUsed(pendingRef);
      }
    } catch {
      // ignore
    }

    fetch('/api/master/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((st) => {
        if (st) {
          setMasterStatus(st);
          if (st.primaryAdminEmail) {
            setMasterEmail(st.primaryAdminEmail);
          }
        }
      })
      .catch(() => {
        // non-fatal
      });

    if (operator) {
      setNombre(operator.nombre);
      setWhatsapp(operator.whatsapp.startsWith('+') ? operator.whatsapp : `+${operator.whatsapp}`);
      setGoalType(operator.goalType || 'Salir de Deudas');
      setGoalTarget(String(operator.goalTarget || 300000));
      setWhatsappOptIn(operator.whatsappOptIn);
    } else if (firebaseUser?.displayName && !nombre) {
      setNombre(firebaseUser.displayName);
    }
  }, [isOpen, initialTab, operator, firebaseUser, nombre, referralCodeUsed]);

  if (!isOpen) return null;

  const isSignedIn = Boolean(firebaseUser || isMasterSession);
  const showMasterFormOverOperator = loginTab === 'maestro' && !isMasterSession;

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con Google. Verificá que las ventanas emergentes estén habilitadas.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMasterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const shouldSetup = masterStatus && !masterStatus.hasMasterKeyConfigured;
      if (shouldSetup) {
        await setupMasterKey(masterEmail, masterKey);
        onSuccess?.('¡Clave Maestra creada! Acceso total liberado sin costo.');
      } else {
        await loginWithMasterKey(masterEmail, masterKey);
        onSuccess?.('¡Bienvenido! Acceso Maestro activo (Radar, Bot y Panel Maestro).');
      }
      setMasterKey('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo validar el Acceso Maestro.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyMyReferral = async () => {
    if (!operator?.referralCode) return;
    const shareLink = `${window.location.origin}/?ref=${operator.referralCode}`;
    const msg = `🔥 Te paso VueltaAR para arbitrar USDT, USDC, DAI y Dólar MEP en vivo. Entrá con mi código ${operator.referralCode} y ganamos destapes gratis: ${shareLink}`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedRef(true);
      onSuccess?.('Enlace de invitación copiado para compartir por WhatsApp.');
      window.setTimeout(() => setCopiedRef(false), 2400);
    } catch {
      onSuccess?.(`Tu código es ${operator.referralCode}`);
    }
  };

  const handleSubmitProfile = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const saved = await registerOperator({
        nombre,
        whatsapp,
        pin,
        whatsappOptIn,
        goalType,
        goalTarget: Number(goalTarget) || 300000,
        referralCodeUsed: referralCodeUsed.trim() || undefined,
      });

      setPin('');
      onSuccess?.(
        saved.trialBypassBlocked
          ? 'Perfil verificado. Dispositivo detectado previamente: tarifa justa sobre ganancia neta activa.'
          : !saved.freeTrialUsed
          ? '¡Cuenta lista! Tenés tu 1° jugada GRATIS habilitada.'
          : 'Perfil actualizado correctamente.'
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al registrar operador.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-[#161A1E] border border-[#0ECB81]/45 rounded-2xl max-w-lg w-full p-4 sm:p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-extrabold text-[#0ECB81]">
              VueltaAR · Acceso de Operador y Maestro
            </span>
            <h2 id="auth-modal-title" className="text-lg font-black text-[#EAECEF] mt-0.5">
              {isMasterSession && !firebaseUser
                ? 'Sesión Maestra Activa'
                : firebaseUser
                ? operator
                  ? 'Tu Perfil, Planes e Invitaciones'
                  : 'Activá tu cuenta y 1° jugada gratis'
                : 'Ingresá a VueltaAR'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de acceso"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#0B0E11] border border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="bg-[#F6465D]/15 border border-[#F6465D]/50 rounded-xl px-3.5 py-2.5 text-xs text-[#EAECEF] font-semibold"
          >
            {errorMsg}
          </div>
        )}

        {/* Caso 1: Sesión Maestra directa por Clave Maestra */}
        {isMasterSession && !firebaseUser ? (
          <div className="space-y-3">
            <div className="bg-[#FCD535]/12 border border-[#FCD535]/45 rounded-xl p-4 space-y-1.5">
              <div className="text-sm font-black text-[#FCD535] flex items-center gap-1.5">
                <Shield className="w-4 h-4" aria-hidden="true" />
                <span>Administrador Maestro conectado</span>
              </div>
              <p className="text-xs text-[#EAECEF]">
                Correo: <strong className="font-mono">{operator?.email}</strong>
              </p>
              <p className="text-xs text-[#D1D5DB]">
                Tenés todo liberado a $0: Radar ilimitado, Bot Automático y Panel Maestro de
                ganancias y cobros.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                onSuccess?.('Cerraste tu Sesión Maestra.');
                onClose();
              }}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E2329] hover:bg-[#252B33] border border-[#2B3139] text-sm font-extrabold text-[#F6465D]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Cerrar Sesión Maestra</span>
            </button>
          </div>
        ) : !isSignedIn || showMasterFormOverOperator ? (
          <div className="space-y-4">
            {/* Selector Operador vs Acceso Maestro */}
            <div className="grid grid-cols-2 gap-1.5 bg-[#0B0E11] border border-[#2B3139] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setLoginTab('operador');
                  setErrorMsg(null);
                }}
                className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
                  loginTab === 'operador'
                    ? 'bg-[#0ECB81] text-[#0B0E11]'
                    : 'text-[#B7BDC6] hover:text-[#EAECEF]'
                }`}
              >
                Cuenta Operador
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginTab('maestro');
                  setErrorMsg(null);
                }}
                className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs sm:text-sm font-extrabold transition-colors ${
                  loginTab === 'maestro'
                    ? 'bg-[#FCD535] text-[#0B0E11]'
                    : 'text-[#FCD535] hover:bg-[#1E2329]'
                }`}
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>Acceso Maestro</span>
              </button>
            </div>

            {loginTab === 'operador' ? (
              <div className="space-y-3">
                <div className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-3.5 space-y-1.5 text-xs text-[#D1D5DB]">
                  <div className="font-extrabold text-[#EAECEF] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0ECB81] shrink-0" aria-hidden="true" />
                    <span>Cobro justo (solo si ganás neto), Pase Libre o Plan Bot</span>
                  </div>
                  <ul className="space-y-1">
                    <li>
                      • <strong className="text-[#0ECB81]">1° jugada GRATIS ($0)</strong> por
                      dispositivo.
                    </li>
                    {COMMISSION_TIERS.map((tier) => (
                      <li key={tier.id}>
                        • {tier.label}: <strong className="text-[#EAECEF]">{tier.ratePct}%</strong>{' '}
                        sobre ganancia <strong>NETA</strong>.
                      </li>
                    ))}
                    <li>
                      • <strong className="text-[#0ECB81]">Pase Libre</strong>: desde $7.900/sem o
                      $19.900/mes ilimitado.
                    </li>
                    <li>
                      • <strong className="text-[#00D1FF]">Plan Bot Automático</strong>: $49.900/mes
                      (incluye Pase Libre + Bot 24/7).
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleGoogleLogin()}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-4 rounded-xl bg-[#0ECB81] hover:brightness-110 disabled:opacity-60 text-[#0B0E11] font-extrabold text-sm transition-all"
                >
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'Conectando...' : 'Continuar con Google'}</span>
                </button>
                <p className="text-xs text-[#9CA3AF] text-center">
                  Si entrás con tu correo maestro por Google también tenés acceso total automático.
                </p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleMasterSubmit(e)} className="space-y-3">
                <div className="bg-[#FCD535]/10 border border-[#FCD535]/40 rounded-xl p-3.5 text-xs text-[#EAECEF] space-y-1">
                  <div className="font-extrabold text-[#FCD535] flex items-center gap-1.5">
                    <Shield className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {masterStatus && !masterStatus.hasMasterKeyConfigured
                        ? 'Creá tu Clave Maestra (una sola vez)'
                        : 'Ingreso directo del Dueño (Correo + Clave Maestra)'}
                    </span>
                  </div>
                  <p className="text-[#D1D5DB]">
                    {masterStatus && !masterStatus.hasMasterKeyConfigured
                      ? 'Todavía no definiste tu clave maestra. Elegí una clave segura de al menos 8 caracteres para entrar directo al Panel Maestro y al Bot sin costo.'
                      : 'Ingresá con tu correo maestro y tu clave para desbloquear Radar, Bot Automático y Panel Maestro al instante.'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#EAECEF] mb-1">
                    Correo Maestro
                  </label>
                  <input
                    type="email"
                    required
                    value={masterEmail}
                    onChange={(e) => setMasterEmail(e.target.value)}
                    placeholder="tu-correo@gmail.com"
                    className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono text-[#EAECEF] focus:outline-none focus:border-[#FCD535]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#EAECEF] mb-1">
                    {masterStatus && !masterStatus.hasMasterKeyConfigured
                      ? 'Elegí tu nueva Clave Maestra (mín. 8 caracteres)'
                      : 'Clave Maestra'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={masterStatus && !masterStatus.hasMasterKeyConfigured ? 8 : 4}
                    value={masterKey}
                    onChange={(e) => setMasterKey(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono text-[#EAECEF] focus:outline-none focus:border-[#FCD535]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FCD535] hover:brightness-110 disabled:opacity-60 text-[#0B0E11] font-extrabold text-sm"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? 'Verificando...'
                      : masterStatus && !masterStatus.hasMasterKeyConfigured
                      ? 'Guardar Clave Maestra e Ingresar'
                      : 'Entrar como Administrador Maestro'}
                  </span>
                </button>
              </form>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitProfile(e)} className="space-y-3">
            <div className="flex items-center justify-between gap-2 bg-[#0B0E11] border border-[#2B3139] rounded-xl px-3 py-2 text-xs">
              <div className="truncate text-[#B7BDC6]">
                <strong className="text-[#EAECEF]">{firebaseUser?.email}</strong>
                {operator && (
                  <span className="ml-2 font-mono text-[#FCD535]">{operator.paymentRefCode}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-[#F6465D] font-bold shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Salir</span>
              </button>
            </div>

            {operator && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2 bg-[#0B0E11] border border-[#2B3139] rounded-xl p-2.5 text-center text-xs">
                  <div>
                    <div className="text-[#9CA3AF]">Plan</div>
                    <div className="font-mono font-extrabold text-[#00D1FF]">
                      {operator.role === 'ADMIN'
                        ? 'MAESTRO'
                        : operator.hasActiveBotPass
                        ? 'BOT ACTIVO'
                        : operator.hasActiveProPass
                        ? 'PASE LIBRE'
                        : `${operator.unpaidRevealsCount}/3`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#9CA3AF]">Premios</div>
                    <div className="font-mono font-extrabold text-[#FCD535]">
                      {operator.referralBonusReveals} gratis
                    </div>
                  </div>
                  <div>
                    <div className="text-[#9CA3AF]">Saldo</div>
                    <div className="font-mono font-extrabold text-[#0ECB81]">
                      {formatArs(operator.unpaidFeeDue)}
                    </div>
                  </div>
                </div>

                {/* Código de invitación y pase libre */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyMyReferral()}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#FCD535]/12 border border-[#FCD535]/45 text-xs font-extrabold text-[#FCD535]"
                  >
                    {copiedRef ? (
                      <>
                        <Check className="w-4 h-4 text-[#0ECB81]" aria-hidden="true" />
                        <span className="text-[#0ECB81]">¡Enlace copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" aria-hidden="true" />
                        <span>Mi código: {operator.referralCode}</span>
                      </>
                    )}
                  </button>

                  {!operator.hasActiveProPass && onOpenProPass && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProPass();
                      }}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#00D1FF] text-[#0B0E11] text-xs font-extrabold"
                    >
                      <Crown className="w-4 h-4" aria-hidden="true" />
                      <span>Ver Planes</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#EAECEF] mb-1">
                  Nombre o Alias
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Lucas M."
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm text-[#EAECEF] focus:outline-none focus:border-[#0ECB81]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#EAECEF] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5 text-[#0ECB81]" aria-hidden="true" />
                    WhatsApp
                  </span>
                </label>
                <input
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+54 9 11 5555-8929"
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono text-[#EAECEF] focus:outline-none focus:border-[#0ECB81]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#EAECEF] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-[#00D1FF]" aria-hidden="true" />
                    Clave (4-6 núm.)
                  </span>
                </label>
                <input
                  type="password"
                  required
                  inputMode="numeric"
                  pattern="\d{4,6}"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••"
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono text-[#EAECEF] focus:outline-none focus:border-[#0ECB81]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#EAECEF] mb-1">
                  Meta personal
                </label>
                <select
                  value={goalType}
                  onChange={(e) => setGoalType(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-xs text-[#EAECEF] focus:outline-none focus:border-[#0ECB81]"
                >
                  {GOAL_TYPES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-bold text-[#EAECEF] mb-1">
                  Objetivo (Pesos)
                </label>
                <input
                  type="number"
                  min={10000}
                  step={10000}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono text-[#EAECEF] focus:outline-none focus:border-[#0ECB81]"
                />
              </div>
            </div>

            {!operator && (
              <div>
                <label className="block text-xs font-bold text-[#FCD535] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                    Código de invitación (opcional · te suma 1 destape gratis extra)
                  </span>
                </label>
                <input
                  type="text"
                  value={referralCodeUsed}
                  onChange={(e) => setReferralCodeUsed(e.target.value.toUpperCase())}
                  placeholder="Ej. VUELTA-8929"
                  className="w-full min-h-[44px] px-3 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-sm font-mono text-[#EAECEF] focus:outline-none focus:border-[#FCD535]"
                />
              </div>
            )}

            <label className="flex items-start gap-2.5 text-xs text-[#D1D5DB] cursor-pointer bg-[#1E2329] border border-[#2B3139] rounded-xl p-3">
              <input
                type="checkbox"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#0ECB81] shrink-0"
              />
              <span>
                Acepto recibir alertas de oportunidades y avisos de liquidación por WhatsApp.
              </span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#0ECB81] hover:brightness-110 disabled:opacity-60 text-[#0B0E11] font-extrabold text-sm transition-all"
            >
              {isSubmitting
                ? 'Guardando...'
                : operator
                ? 'Actualizar perfil'
                : 'Activar cuenta y continuar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
