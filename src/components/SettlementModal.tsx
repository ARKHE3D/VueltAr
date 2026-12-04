import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  Lock,
  UploadCloud,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  BOT_PASS_PLANS,
  PAYMENT_CONFIG,
  PRO_PASS_PLANS,
  type PaidPlanId,
} from '../config/affiliates';
import { extractRefCodeFromText, formatArs } from '../utils/arbitrage';
import { speakArgentineWarning } from '../utils/audioAlert';

export type SettlementModalMode = 'debt' | 'pro' | 'bot';

interface SettlementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
  initialMode?: SettlementModalMode;
}

interface LivePaymentDestination {
  activeChannel: 'MERCADOPAGO' | 'LEMON';
  alias: string;
  platformName: string;
  transferUrl: string;
  switchedToLemon: boolean;
  switchNotice: string | null;
}

const DEFAULT_DESTINATION: LivePaymentDestination = {
  activeChannel: 'MERCADOPAGO',
  alias: PAYMENT_CONFIG.alias,
  platformName: PAYMENT_CONFIG.primaryPlatformName,
  transferUrl: PAYMENT_CONFIG.mercadoPagoTransferUrl,
  switchedToLemon: false,
  switchNotice: null,
};

export function SettlementModal({
  isOpen,
  onClose,
  onToast,
  initialMode = 'debt',
}: SettlementModalProps) {
  const { operator, authFetch, refreshProfile } = useAuth();
  const [payMode, setPayMode] = useState<SettlementModalMode>(initialMode);
  const [selectedPlan, setSelectedPlan] = useState<PaidPlanId>('PRO_MONTHLY');
  const [destination, setDestination] = useState<LivePaymentDestination>(DEFAULT_DESTINATION);
  const [copiedField, setCopiedField] = useState<'alias' | 'ref' | null>(null);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingMp, setIsLoadingMp] = useState(false);
  const [mpState, setMpState] = useState<{
    mode: 'checkout_pro' | 'payment_link' | 'alias_transfer' | 'lemon_alias_transfer';
    url: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPayMode(initialMode);
    if (initialMode === 'bot') {
      setSelectedPlan('BOT_MONTHLY');
    } else if (initialMode === 'pro') {
      setSelectedPlan('PRO_MONTHLY');
    }
    setMpState(null);
    setErrorMsg(null);
    setSubmittedOk(false);

    let active = true;
    fetch('/api/payments/destination', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: LivePaymentDestination | null) => {
        if (!active || !data || !data.alias) return;
        setDestination(data);
        if (data.switchedToLemon) {
          speakArgentineWarning(
            'Che, atención: llegamos al tope de Mercado Pago. Ahora transferí al alias Sebas punto digital en Lemon Cash.',
            { tone: 'info', dedupeKey: 'lemon-failover-notice' }
          );
        }
      })
      .catch(() => {
        if (active) setDestination(DEFAULT_DESTINATION);
      });

    return () => {
      active = false;
    };
  }, [isOpen, initialMode]);

  if (!isOpen || !operator) return null;

  const isLocked =
    operator.role !== 'ADMIN' &&
    !operator.hasActiveProPass &&
    operator.unpaidRevealsCount >= PAYMENT_CONFIG.maxUnpaidRounds;

  const visiblePlans = payMode === 'bot' ? BOT_PASS_PLANS : PRO_PASS_PLANS;
  const activePlan =
    visiblePlans.find((p) => p.id === selectedPlan) ?? visiblePlans[0];
  const amountDue = payMode === 'debt' ? operator.unpaidFeeDue : activePlan.priceArs;
  const effectivePaymentType = payMode === 'debt' ? 'DEBT' : activePlan.id;

  const handleCopy = async (value: string, field: 'alias' | 'ref') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onToast(
        field === 'alias'
          ? `Alias ${value} (${destination.platformName}) copiado.`
          : `Código ${value} copiado.`
      );
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      onToast(`Copiá manualmente: ${value}`);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFileName(file.name);
    setSubmittedOk(false);
    setErrorMsg(null);

    if (file.type.startsWith('text/') || file.name.endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        setOcrText(text.slice(0, 1000));
      };
      reader.readAsText(file);
    } else {
      setOcrText((prev) =>
        prev.trim()
          ? prev
          : `Archivo: ${file.name} · ${destination.platformName} (${destination.alias}) · Código: ${operator.paymentRefCode}`
      );
    }
  };

  const handleCreatePayLink = async () => {
    setErrorMsg(null);
    setIsLoadingMp(true);
    try {
      const res = await authFetch('/api/payments/mercadopago-preference', {
        method: 'POST',
        body: JSON.stringify({ paymentType: effectivePaymentType }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo preparar el pago.');
      }

      if (data.switchedToLemon) {
        setDestination({
          activeChannel: 'LEMON',
          alias: String(data.alias || PAYMENT_CONFIG.fallbackAlias),
          platformName: String(data.platformName || PAYMENT_CONFIG.fallbackPlatformName),
          transferUrl: String(data.initPoint || PAYMENT_CONFIG.lemonTransferUrl),
          switchedToLemon: true,
          switchNotice: `Por límite de Mercado Pago, transferí en Lemon Cash al alias ${
            data.alias || PAYMENT_CONFIG.fallbackAlias
          }.`,
        });
      }

      const mode =
        data.mode === 'checkout_pro' ||
        data.mode === 'payment_link' ||
        data.mode === 'lemon_alias_transfer'
          ? data.mode
          : 'alias_transfer';
      const url = String(data.initPoint || destination.transferUrl);
      const targetAlias = String(data.alias || destination.alias);
      setMpState({ mode, url });

      if (mode === 'alias_transfer' || mode === 'lemon_alias_transfer') {
        try {
          await navigator.clipboard.writeText(targetAlias);
          setCopiedField('alias');
          onToast(
            mode === 'lemon_alias_transfer'
              ? `Alias Lemon ${targetAlias} copiado. Pegalo en tu billetera para transferir.`
              : `Alias ${targetAlias} copiado. Pegalo en Mercado Pago para transferir.`
          );
        } catch {
          onToast(`Transferí a ${targetAlias} con código ${operator.paymentRefCode}.`);
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo preparar el enlace de pago.';
      setErrorMsg(msg);
      speakArgentineWarning(`Che, hubo un problema preparando el pago: ${msg}`);
    } finally {
      setIsLoadingMp(false);
    }
  };

  const handleSubmitReceipt = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const channelTag = destination.switchedToLemon
        ? `Lemon Cash (${destination.alias})`
        : `Mercado Pago (${destination.alias})`;
      const finalOcr = ocrText.trim()
        ? `${ocrText.trim()} · ${channelTag}`
        : `${effectivePaymentType} ${operator.paymentRefCode} · ${channelTag}`;

      const res = await authFetch('/api/payments/receipt', {
        method: 'POST',
        body: JSON.stringify({
          amountArs: amountDue,
          paymentType: effectivePaymentType,
          receiptFileName: receiptFileName || `comprobante-${operator.paymentRefCode}`,
          ocrExtractedText: finalOcr,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo enviar el comprobante.');
      }
      setSubmittedOk(true);
      onToast(
        payMode === 'debt'
          ? 'Comprobante enviado para aprobación.'
          : `Comprobante de ${activePlan.name} enviado para activación.`
      );
      await refreshProfile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error enviando comprobante.';
      setErrorMsg(msg);
      speakArgentineWarning(`Ojo che, no se pudo enviar el comprobante: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const detectedPreview = extractRefCodeFromText(`${ocrText} ${receiptFileName}`);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settlement-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="bg-[#161A1E] border border-[#FCD535]/55 rounded-2xl max-w-lg w-full p-4 sm:p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-extrabold text-[#FCD535]">
              {payMode === 'bot'
                ? '🤖 Plan Bot Automático · Operación 24/7'
                : payMode === 'pro'
                ? '👑 Pase Libre · Destapes Ilimitados'
                : `Liquidación de Señales (${operator.unpaidRevealsCount}/3 vueltas)`}
            </span>
            <h2 id="settlement-modal-title" className="text-lg font-black text-[#EAECEF] mt-0.5">
              {payMode === 'bot'
                ? 'Activá tu Bot Automático sin custodia'
                : payMode === 'pro'
                ? 'Activá destapes sin comisión'
                : isLocked
                ? 'Bloque de 3 jugadas completado'
                : 'Liquidar saldo o elegir un plan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar liquidación"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#0B0E11] border border-[#2B3139] text-[#B7BDC6] hover:text-[#EAECEF]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Selector 3 modos: Saldo | Pase Libre | Plan Bot */}
        <div className="grid grid-cols-3 gap-1 bg-[#0B0E11] border border-[#2B3139] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setPayMode('debt');
              setMpState(null);
              setSubmittedOk(false);
            }}
            className={`min-h-[44px] rounded-lg text-xs font-extrabold transition-colors px-1 ${
              payMode === 'debt'
                ? 'bg-[#FCD535] text-[#0B0E11]'
                : 'text-[#B7BDC6] hover:text-[#EAECEF]'
            }`}
          >
            Saldo ({formatArs(operator.unpaidFeeDue)})
          </button>
          <button
            type="button"
            onClick={() => {
              setPayMode('pro');
              setSelectedPlan('PRO_MONTHLY');
              setMpState(null);
              setSubmittedOk(false);
            }}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg text-xs font-extrabold transition-colors px-1 ${
              payMode === 'pro'
                ? 'bg-[#0ECB81] text-[#0B0E11]'
                : 'text-[#0ECB81] hover:bg-[#1E2329]'
            }`}
          >
            <Crown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Pase Libre</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPayMode('bot');
              setSelectedPlan('BOT_MONTHLY');
              setMpState(null);
              setSubmittedOk(false);
            }}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1 rounded-lg text-xs font-extrabold transition-colors px-1 ${
              payMode === 'bot'
                ? 'bg-[#00D1FF] text-[#0B0E11]'
                : 'text-[#00D1FF] hover:bg-[#1E2329]'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Plan Bot</span>
          </button>
        </div>

        {payMode === 'debt' && isLocked && (
          <div className="bg-[#FCD535]/10 border border-[#FCD535]/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-[#EAECEF]">
            <Lock className="w-4 h-4 text-[#FCD535] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Llegaste a <strong>3/3 destapes</strong>. Liquidá este bloque o pasate a{' '}
              <strong className="text-[#0ECB81]">Pase Libre</strong> para borrar la deuda y operar
              sin límites.
            </span>
          </div>
        )}

        {/* Aviso automático de cambio a Lemon Cash */}
        {destination.switchedToLemon && (
          <div className="bg-[#0ECB81]/12 border border-[#0ECB81]/50 rounded-xl p-3 flex items-start gap-2.5 text-xs text-[#EAECEF]">
            <AlertTriangle className="w-4 h-4 text-[#0ECB81] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[#0ECB81]">Alias actualizado a Lemon Cash:</strong> Por tope
              mensual de Mercado Pago, ahora transferí al alias{' '}
              <strong className="font-mono text-[#FCD535]">{destination.alias}</strong> en{' '}
              <strong>{destination.platformName}</strong>.
            </span>
          </div>
        )}

        {payMode !== 'debt' ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visiblePlans.map((plan) => {
                const isSelected = activePlan.id === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlan(plan.id);
                      setMpState(null);
                    }}
                    className={`text-left rounded-xl p-3.5 border transition-all space-y-1 ${
                      isSelected
                        ? payMode === 'bot'
                          ? 'bg-[#00D1FF]/12 border-[#00D1FF]'
                          : 'bg-[#0ECB81]/12 border-[#0ECB81]'
                        : 'bg-[#1E2329] border-[#2B3139]'
                    }`}
                  >
                    <div
                      className={`text-xs font-extrabold ${
                        payMode === 'bot' ? 'text-[#00D1FF]' : 'text-[#0ECB81]'
                      }`}
                    >
                      {plan.badge}
                    </div>
                    <div className="text-sm font-black text-[#EAECEF]">{plan.name}</div>
                    <div className="font-mono tabular-nums text-xl font-black text-[#0ECB81]">
                      {formatArs(plan.priceArs)}
                    </div>
                  </button>
                );
              })}
            </div>
            <ul className="bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3 space-y-1 text-xs text-[#D1D5DB]">
              {activePlan.perks.map((perk) => (
                <li key={perk}>✓ {perk}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 bg-[#1E2329] border border-[#2B3139] rounded-xl p-3.5 text-center">
            <div>
              <div className="text-xs text-[#9CA3AF]">Total a liquidar</div>
              <div className="font-mono tabular-nums text-xl font-black text-[#0ECB81] mt-0.5">
                {formatArs(operator.unpaidFeeDue)}
              </div>
            </div>
            <div className="border-l border-[#2B3139] pl-3">
              <div className="text-xs text-[#9CA3AF]">Ganancia neta operada</div>
              <div className="font-mono tabular-nums text-xl font-black text-[#00D1FF] mt-0.5">
                {formatArs(operator.unpaidGrossProfit)}
              </div>
            </div>
          </div>
        )}

        {/* Alias activo y código único */}
        <div className="space-y-2.5 bg-[#0B0E11] border border-[#2B3139] rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[#9CA3AF]">
                Alias activo · <strong className="text-[#0ECB81]">{destination.platformName}</strong>
              </div>
              <div className="font-mono text-base font-extrabold text-[#EAECEF]">
                {destination.alias}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(destination.alias, 'alias')}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#1E2329] border border-[#2B3139] text-xs font-extrabold text-[#0ECB81]"
            >
              {copiedField === 'alias' ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedField === 'alias' ? 'Copiado' : 'Copiar Alias'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#2B3139]">
            <div>
              <div className="text-xs text-[#9CA3AF]">Código en el concepto</div>
              <div className="font-mono text-base font-extrabold text-[#FCD535]">
                {operator.paymentRefCode}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(operator.paymentRefCode, 'ref')}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#1E2329] border border-[#2B3139] text-xs font-extrabold text-[#FCD535]"
            >
              {copiedField === 'ref' ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedField === 'ref' ? 'Copiado' : 'Copiar Código'}</span>
            </button>
          </div>
        </div>

        {/* Botón dinámico Mercado Pago o Lemon Cash */}
        <div>
          {!mpState ? (
            <button
              type="button"
              disabled={isLoadingMp || amountDue <= 0}
              onClick={() => void handleCreatePayLink()}
              className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl disabled:opacity-50 border font-extrabold text-sm transition-colors ${
                destination.switchedToLemon
                  ? 'bg-[#0ECB81]/15 hover:bg-[#0ECB81]/25 border-[#0ECB81]/50 text-[#0ECB81]'
                  : 'bg-[#00D1FF]/15 hover:bg-[#00D1FF]/25 border-[#00D1FF]/45 text-[#00D1FF]'
              }`}
            >
              <CreditCard className="w-4 h-4" aria-hidden="true" />
              <span>
                {isLoadingMp
                  ? 'Preparando...'
                  : destination.switchedToLemon
                  ? `Transferir ${formatArs(amountDue)} a Lemon (${destination.alias})`
                  : `Pagar ${formatArs(amountDue)} con Mercado Pago`}
              </span>
            </button>
          ) : (
            <a
              href={mpState.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-xl text-[#0B0E11] font-extrabold text-sm ${
                mpState.mode === 'lemon_alias_transfer' ? 'bg-[#0ECB81]' : 'bg-[#00D1FF]'
              }`}
            >
              <span>
                {mpState.mode === 'lemon_alias_transfer'
                  ? `Abrir Lemon Cash (${destination.alias})`
                  : `Abrir Mercado Pago (${formatArs(amountDue)})`}
              </span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          )}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="bg-[#F6465D]/15 border border-[#F6465D]/50 rounded-xl px-3.5 py-2.5 text-xs text-[#EAECEF]"
          >
            {errorMsg}
          </div>
        )}

        {submittedOk ? (
          <div className="bg-[#0ECB81]/15 border border-[#0ECB81]/45 rounded-xl p-3.5 text-sm text-[#EAECEF] space-y-1">
            <div className="font-extrabold text-[#0ECB81]">Comprobante enviado</div>
            <p className="text-xs text-[#D1D5DB]">
              Apenas se valide tu transferencia a <strong>{destination.alias}</strong> (
              {operator.paymentRefCode}), se activa al instante.
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitReceipt(e)} className="space-y-2.5">
            <label className="flex items-center justify-center gap-2 min-h-[46px] px-3 rounded-xl border border-dashed border-[#474D57] hover:border-[#0ECB81] bg-[#0B0E11] cursor-pointer text-xs font-bold text-[#EAECEF]">
              <UploadCloud className="w-4 h-4 text-[#0ECB81] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {receiptFileName || 'Adjuntar comprobante (Imagen, PDF o texto)'}
              </span>
              <input
                type="file"
                accept="image/*,.pdf,.txt"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <div>
              <label className="block text-xs font-bold text-[#B7BDC6] mb-1">
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  Nº de operación o nota
                </span>
              </label>
              <textarea
                rows={2}
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder={`Pegá el Nº de transferencia a ${destination.alias} o ${operator.paymentRefCode}`}
                className="w-full px-3 py-2 bg-[#0B0E11] border border-[#2B3139] rounded-xl text-xs font-mono text-[#EAECEF] focus:outline-none focus:border-[#0ECB81]"
              />
              {detectedPreview && (
                <div className="text-xs text-[#0ECB81] font-mono mt-1">
                  Código detectado: {detectedPreview}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || amountDue <= 0}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#0ECB81] hover:brightness-110 disabled:opacity-50 text-[#0B0E11] font-extrabold text-sm transition-colors"
            >
              {isSubmitting
                ? 'Enviando...'
                : payMode === 'debt'
                ? `Informar transferencia (${formatArs(amountDue)})`
                : `Informar pago ${activePlan.name} (${formatArs(amountDue)})`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
