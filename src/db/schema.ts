import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const operators = pgTable('operators', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  nombre: text('nombre').notNull(),
  whatsapp: text('whatsapp').notNull().unique(),
  pinHash: text('pin_hash').notNull(),
  deviceFingerprint: text('device_fingerprint').notNull(),
  role: text('role').notNull().default('OPERADOR'), // 'OPERADOR' | 'ADMIN'
  estado: text('estado').notNull().default('ACTIVO'),
  whatsappOptIn: boolean('whatsapp_opt_in').notNull().default(true),
  freeTrialUsed: boolean('free_trial_used').notNull().default(false),
  trialBypassBlocked: boolean('trial_bypass_blocked').notNull().default(false),
  unpaidRevealsCount: integer('unpaid_reveals_count').notNull().default(0),
  unpaidGrossProfit: doublePrecision('unpaid_gross_profit').notNull().default(0),
  unpaidFeeDue: doublePrecision('unpaid_fee_due').notNull().default(0),
  totalPaidFees: doublePrecision('total_paid_fees').notNull().default(0),
  goalType: text('goal_type').notNull().default('Salir de Deudas'),
  goalTarget: doublePrecision('goal_target').notNull().default(300000),
  goalSaved: doublePrecision('goal_saved').notNull().default(0),
  completedRoundsCount: integer('completed_rounds_count').notNull().default(0),
  avgExecutionSec: integer('avg_execution_sec').notNull().default(0),
  paymentRefCode: text('payment_ref_code').notNull().unique(),
  // Pase Libre, Plan Bot Automático & Referidos
  proPlanName: text('pro_plan_name').notNull().default('PAY_PER_SIGNAL'), // 'PAY_PER_SIGNAL' | 'PRO_WEEKLY' | 'PRO_MONTHLY' | 'BOT_MONTHLY' | 'BOT_QUARTERLY'
  proPassExpiresAt: timestamp('pro_pass_expires_at'),
  botPassExpiresAt: timestamp('bot_pass_expires_at'),
  referralCode: text('referral_code'),
  referredByOperatorId: integer('referred_by_operator_id'),
  referralBonusReveals: integer('referral_bonus_reveals').notNull().default(0),
  referralsCount: integer('referrals_count').notNull().default(0),
  referralRewardClaimed: boolean('referral_reward_claimed').notNull().default(false),
  lastActivityAt: timestamp('last_activity_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const movements = pgTable('movements', {
  id: serial('id').primaryKey(),
  operatorId: integer('operator_id')
    .references(() => operators.id, { onDelete: 'cascade' })
    .notNull(),
  eventType: text('event_type').notNull(), // 'TRIAL_GRATIS' | 'REFERRAL_BONUS' | 'PRO_PASS_REVEAL' | 'REVEAL_DEBT' | 'PAYMENT_SETTLED_MP' | 'ADMIN_SETTLEMENT' | 'PRO_PASS_ACTIVATED' | 'BOT_PASS_ACTIVATED' | 'ROUND_COMPLETED'
  routeId: text('route_id').notNull().default(''),
  routeSummary: text('route_summary').notNull(),
  capitalArs: doublePrecision('capital_ars').notNull().default(0),
  grossProfitArs: doublePrecision('gross_profit_ars').notNull().default(0),
  feeRatePct: doublePrecision('fee_rate_pct').notNull().default(0),
  feeAmountArs: doublePrecision('fee_amount_ars').notNull().default(0),
  metadataJson: text('metadata_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentReceipts = pgTable('payment_receipts', {
  id: serial('id').primaryKey(),
  operatorId: integer('operator_id')
    .references(() => operators.id, { onDelete: 'cascade' })
    .notNull(),
  amountArs: doublePrecision('amount_ars').notNull(),
  paymentRefCode: text('payment_ref_code').notNull(),
  paymentType: text('payment_type').notNull().default('DEBT'), // 'DEBT' | 'PRO_WEEKLY' | 'PRO_MONTHLY' | 'BOT_MONTHLY' | 'BOT_QUARTERLY'
  provider: text('provider').notNull().default('MANUAL_TRANSFER'), // 'MANUAL_TRANSFER' | 'MERCADOPAGO'
  mpPaymentId: text('mp_payment_id'),
  receiptFileName: text('receipt_file_name').notNull().default(''),
  ocrExtractedText: text('ocr_extracted_text').notNull().default(''),
  status: text('status').notNull().default('PENDING_REVIEW'), // 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED'
  reviewedByUid: text('reviewed_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at'),
});

export const systemConfig = pgTable('system_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const botConfigs = pgTable('bot_configs', {
  id: serial('id').primaryKey(),
  operatorUid: text('operator_uid').notNull().unique(),
  exchangeId: text('exchange_id').notNull().default('binance'), // 'binance' | 'bybit' | 'okx'
  pair: text('pair').notNull().default('USDC/USDT'),
  mode: text('mode').notNull().default('SIMULACION'), // 'SIMULACION' | 'REAL'
  encryptedApiKey: text('encrypted_api_key').notNull().default(''),
  encryptedApiSecret: text('encrypted_api_secret').notNull().default(''),
  encryptedPassphrase: text('encrypted_passphrase').notNull().default(''),
  apiKeyMask: text('api_key_mask').notNull().default(''),
  maxOrderUsdt: doublePrecision('max_order_usdt').notNull().default(100),
  minSpreadPct: doublePrecision('min_spread_pct').notNull().default(0.15),
  maxDailyLossUsdt: doublePrecision('max_daily_loss_usdt').notNull().default(15),
  isActive: boolean('is_active').notNull().default(false),
  lastRunAt: timestamp('last_run_at'),
  lastStatus: text('last_status').notNull().default('EN_PAUSA'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const botExecutions = pgTable('bot_executions', {
  id: serial('id').primaryKey(),
  operatorUid: text('operator_uid').notNull(),
  exchangeId: text('exchange_id').notNull(),
  pair: text('pair').notNull(),
  mode: text('mode').notNull(), // 'SIMULACION' | 'REAL'
  side: text('side').notNull(), // 'COMPRA_VENTA' | 'SIN_SENAL' | 'ERROR'
  amountUsdt: doublePrecision('amount_usdt').notNull().default(0),
  buyPrice: doublePrecision('buy_price').notNull().default(0),
  sellPrice: doublePrecision('sell_price').notNull().default(0),
  spreadPct: doublePrecision('spread_pct').notNull().default(0),
  estimatedProfitUsdt: doublePrecision('estimated_profit_usdt').notNull().default(0),
  status: text('status').notNull().default('EJECUTADO'), // 'EJECUTADO' | 'SIMULADO' | 'OMITIDO' | 'ERROR'
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const operatorsRelations = relations(operators, ({ many }) => ({
  movements: many(movements),
  paymentReceipts: many(paymentReceipts),
}));

export const movementsRelations = relations(movements, ({ one }) => ({
  operator: one(operators, {
    fields: [movements.operatorId],
    references: [operators.id],
  }),
}));

export const paymentReceiptsRelations = relations(paymentReceipts, ({ one }) => ({
  operator: one(operators, {
    fields: [paymentReceipts.operatorId],
    references: [operators.id],
  }),
}));
