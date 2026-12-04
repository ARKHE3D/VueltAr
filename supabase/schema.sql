-- ============================================================================
-- Radar Arbitraje Turbo (ArbAR) - Esquema Completo para Supabase PostgreSQL
-- Incluye: Tablas, Índices, Políticas RLS y Función RPC Atómica Pay-Per-Signal
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. TABLA: operators
-- Almacena identidad, PIN cifrado (bcrypt), huella anti-evasión, deuda y metas.
CREATE TABLE IF NOT EXISTS public.operators (
  id BIGSERIAL PRIMARY KEY,
  uid UUID NOT NULL UNIQUE DEFAULT auth.uid(),
  email TEXT NOT NULL,
  nombre TEXT NOT NULL,
  whatsapp TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'OPERADOR' CHECK (role IN ('OPERADOR', 'ADMIN')),
  estado TEXT NOT NULL DEFAULT 'ACTIVO' CHECK (estado IN ('ACTIVO', 'BLOQUEADO_PAGO', 'SUSPENDIDO')),
  whatsapp_opt_in BOOLEAN NOT NULL DEFAULT TRUE,

  -- Control anti-evasión y prueba gratis (1° destape sin costo)
  free_trial_used BOOLEAN NOT NULL DEFAULT FALSE,
  trial_bypass_blocked BOOLEAN NOT NULL DEFAULT FALSE,

  -- Contadores irreversibles de devengo al destapar (ciclo de 3 vueltas)
  unpaid_reveals_count INTEGER NOT NULL DEFAULT 0 CHECK (unpaid_reveals_count >= 0),
  unpaid_gross_profit DOUBLE PRECISION NOT NULL DEFAULT 0,
  unpaid_fee_due DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_paid_fees DOUBLE PRECISION NOT NULL DEFAULT 0,

  -- Metas y métricas operativas (no afectan deuda)
  goal_type TEXT NOT NULL DEFAULT 'Salir de Deudas',
  goal_target DOUBLE PRECISION NOT NULL DEFAULT 300000,
  goal_saved DOUBLE PRECISION NOT NULL DEFAULT 0,
  completed_rounds_count INTEGER NOT NULL DEFAULT 0,
  avg_execution_sec INTEGER NOT NULL DEFAULT 0,

  -- Código único de referencia para transferencias (ej. RADAR-8929)
  payment_ref_code TEXT NOT NULL UNIQUE,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operators_fingerprint ON public.operators (device_fingerprint);
CREATE INDEX IF NOT EXISTS idx_operators_ref_code ON public.operators (payment_ref_code);

-- 2. TABLA: movements
-- Libro mayor inmutable de destapes, liquidaciones y vueltas registradas.
CREATE TABLE IF NOT EXISTS public.movements (
  id BIGSERIAL PRIMARY KEY,
  operator_id BIGINT NOT NULL REFERENCES public.operators(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'TRIAL_GRATIS',
      'REVEAL_DEBT',
      'PAYMENT_SETTLED_MP',
      'ADMIN_SETTLEMENT',
      'ROUND_COMPLETED'
    )
  ),
  route_id TEXT NOT NULL DEFAULT '',
  route_summary TEXT NOT NULL,
  capital_ars DOUBLE PRECISION NOT NULL DEFAULT 0,
  gross_profit_ars DOUBLE PRECISION NOT NULL DEFAULT 0,
  fee_rate_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
  fee_amount_ars DOUBLE PRECISION NOT NULL DEFAULT 0,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movements_operator ON public.movements (operator_id, created_at DESC);

-- 3. TABLA: payment_receipts
-- Comprobantes manuales (OCR) y liquidaciones por Webhook de Mercado Pago.
CREATE TABLE IF NOT EXISTS public.payment_receipts (
  id BIGSERIAL PRIMARY KEY,
  operator_id BIGINT NOT NULL REFERENCES public.operators(id) ON DELETE CASCADE,
  amount_ars DOUBLE PRECISION NOT NULL CHECK (amount_ars > 0),
  payment_ref_code TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'MANUAL_TRANSFER' CHECK (provider IN ('MANUAL_TRANSFER', 'MERCADOPAGO')),
  mp_payment_id TEXT UNIQUE,
  receipt_file_name TEXT NOT NULL DEFAULT '',
  ocr_extracted_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (status IN ('PENDING_REVIEW', 'APPROVED', 'REJECTED')),
  reviewed_by_uid UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_receipts_operator ON public.payment_receipts (operator_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_status ON public.payment_receipts (status);

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;

-- Helper para verificar rol ADMIN sin recursión RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.operators
    WHERE uid = auth.uid() AND role = 'ADMIN'
  );
$$;

-- Políticas para operators
CREATE POLICY "operators_select_own_or_admin"
  ON public.operators FOR SELECT
  USING (uid = auth.uid() OR public.is_admin());

CREATE POLICY "operators_insert_self"
  ON public.operators FOR INSERT
  WITH CHECK (uid = auth.uid() AND role = 'OPERADOR');

CREATE POLICY "operators_update_own_safe_fields"
  ON public.operators FOR UPDATE
  USING (uid = auth.uid() OR public.is_admin())
  WITH CHECK (uid = auth.uid() OR public.is_admin());

-- Políticas para movements (solo lectura del operador; escritura por RPC/Backend)
CREATE POLICY "movements_select_own_or_admin"
  ON public.movements FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.operators o
      WHERE o.id = movements.operator_id
        AND (o.uid = auth.uid() OR public.is_admin())
    )
  );

-- Políticas para payment_receipts
CREATE POLICY "receipts_select_own_or_admin"
  ON public.payment_receipts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.operators o
      WHERE o.id = payment_receipts.operator_id
        AND (o.uid = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "receipts_insert_own"
  ON public.payment_receipts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.operators o
      WHERE o.id = payment_receipts.operator_id
        AND o.uid = auth.uid()
    )
  );

-- ============================================================================
-- 5. FUNCIÓN ATÓMICA PAY-PER-SIGNAL (DESTAPAR RUTA)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.reveal_route_atomic(
  p_uid UUID,
  p_route_id TEXT,
  p_route_summary TEXT,
  p_capital_ars DOUBLE PRECISION,
  p_gross_profit_ars DOUBLE PRECISION
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_op public.operators%ROWTYPE;
  v_fee_rate DOUBLE PRECISION := 0;
  v_fee_ars DOUBLE PRECISION := 0;
  v_event_type TEXT := 'REVEAL_DEBT';
  v_is_trial BOOLEAN := FALSE;
BEGIN
  -- Bloqueo exclusivo de fila para evitar race conditions en doble click
  SELECT * INTO v_op
  FROM public.operators
  WHERE uid = p_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'status', 404, 'error', 'OPERADOR_NO_REGISTRADO');
  END IF;

  -- Bloqueo automático en 4ta vuelta (3/3 impagas), salvo rol ADMIN
  IF v_op.role <> 'ADMIN' AND v_op.unpaid_reveals_count >= 3 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'status', 402,
      'code', 'PAYMENT_REQUIRED',
      'unpaid_reveals_count', v_op.unpaid_reveals_count,
      'unpaid_fee_due', v_op.unpaid_fee_due,
      'unpaid_gross_profit', v_op.unpaid_gross_profit,
      'payment_ref_code', v_op.payment_ref_code
    );
  END IF;

  IF v_op.role = 'ADMIN' THEN
    v_fee_rate := 0;
    v_fee_ars := 0;
    v_event_type := 'TRIAL_GRATIS';
  ELSIF v_op.free_trial_used = FALSE AND v_op.trial_bypass_blocked = FALSE THEN
    v_is_trial := TRUE;
    v_fee_rate := 0;
    v_fee_ars := 0;
    v_event_type := 'TRIAL_GRATIS';

    UPDATE public.operators
    SET free_trial_used = TRUE,
        last_activity_at = NOW()
    WHERE id = v_op.id;
  ELSE
    -- Comisión escalonada según capital declarado
    IF p_capital_ars < 500000 THEN
      v_fee_rate := 0.20;
    ELSIF p_capital_ars < 1500000 THEN
      v_fee_rate := 0.15;
    ELSE
      v_fee_rate := 0.10;
    END IF;

    v_fee_ars := ROUND(GREATEST(0, p_gross_profit_ars) * v_fee_rate);

    UPDATE public.operators
    SET unpaid_reveals_count = unpaid_reveals_count + 1,
        unpaid_gross_profit = unpaid_gross_profit + GREATEST(0, p_gross_profit_ars),
        unpaid_fee_due = unpaid_fee_due + v_fee_ars,
        last_activity_at = NOW()
    WHERE id = v_op.id
    RETURNING * INTO v_op;
  END IF;

  INSERT INTO public.movements (
    operator_id,
    event_type,
    route_id,
    route_summary,
    capital_ars,
    gross_profit_ars,
    fee_rate_pct,
    fee_amount_ars
  ) VALUES (
    v_op.id,
    v_event_type,
    p_route_id,
    p_route_summary,
    p_capital_ars,
    GREATEST(0, p_gross_profit_ars),
    v_fee_rate * 100,
    v_fee_ars
  );

  SELECT * INTO v_op FROM public.operators WHERE id = v_op.id;

  RETURN jsonb_build_object(
    'ok', true,
    'status', 200,
    'is_trial', v_is_trial,
    'fee_rate_pct', v_fee_rate * 100,
    'fee_charged_ars', v_fee_ars,
    'unpaid_reveals_count', v_op.unpaid_reveals_count,
    'unpaid_fee_due', v_op.unpaid_fee_due,
    'unpaid_gross_profit', v_op.unpaid_gross_profit,
    'free_trial_used', v_op.free_trial_used
  );
END;
$$;
