export const PAYMENT_CONFIG = {
  alias: 'seba.digital',
  primaryPlatformName: 'Mercado Pago',
  fallbackAlias: 'Sebas.digital',
  fallbackPlatformName: 'Lemon Cash',
  mercadoPagoMonthlyLimitArs: 500_000,
  holderName: 'Sebastián · VueltaAR',
  maxUnpaidRounds: 3,
  referencePrefix: 'VUELTA',
  mercadoPagoTransferUrl: 'https://www.mercadopago.com.ar/home',
  lemonTransferUrl: 'https://lemon.me/',
  staticPaymentLink: '',
} as const;

export const COMMISSION_TIERS = [
  {
    id: 'starter',
    label: 'Capital menor a $500.000',
    minCapital: 0,
    maxCapitalExclusive: 500_000,
    rate: 0.12,
    ratePct: 12,
  },
  {
    id: 'growth',
    label: 'Capital $500.000 a $1.499.999',
    minCapital: 500_000,
    maxCapitalExclusive: 1_500_000,
    rate: 0.10,
    ratePct: 10,
  },
  {
    id: 'pro',
    label: 'Capital desde $1.500.000',
    minCapital: 1_500_000,
    maxCapitalExclusive: Number.POSITIVE_INFINITY,
    rate: 0.08,
    ratePct: 8,
  },
] as const;

export type ProPlanId = 'PRO_WEEKLY' | 'PRO_MONTHLY';
export type BotPlanId = 'BOT_MONTHLY' | 'BOT_QUARTERLY';
export type PaidPlanId = ProPlanId | BotPlanId;

export interface SubscriptionPlan {
  id: PaidPlanId;
  category: 'RADAR' | 'BOT';
  name: string;
  durationDays: number;
  priceArs: number;
  badge: string;
  includesProPass: boolean;
  includesBot: boolean;
  perks: string[];
}

export const PRO_PASS_PLANS: SubscriptionPlan[] = [
  {
    id: 'PRO_WEEKLY',
    category: 'RADAR',
    name: 'Pase Libre Semanal',
    durationDays: 7,
    priceArs: 7_900,
    badge: '7 días ilimitados',
    includesProPass: true,
    includesBot: false,
    perks: [
      'Destapes ilimitados sin comisión por vuelta',
      'Cadenas en 3 pasos (USDT/USDC/DAI) y Dólar/MEP liberados',
      'Se paga solo con 1 sola vuelta ganadora',
    ],
  },
  {
    id: 'PRO_MONTHLY',
    category: 'RADAR',
    name: 'Pase Libre Mensual',
    durationDays: 30,
    priceArs: 19_900,
    badge: 'Más elegido · Ahorrás 37%',
    includesProPass: true,
    includesBot: false,
    perks: [
      '30 días de destapes 100% ilimitados ($0 comisión)',
      'Acceso total a Cadenas en 3 pasos, Dólar/MEP y Bola de Nieve',
      'Ideal para operar todos los días sin frenos',
    ],
  },
];

export const BOT_PASS_PLANS: SubscriptionPlan[] = [
  {
    id: 'BOT_MONTHLY',
    category: 'BOT',
    name: 'Plan Bot Automático Mensual',
    durationDays: 30,
    priceArs: 49_900,
    badge: 'Operación automática 24/7',
    includesProPass: true,
    includesBot: true,
    perks: [
      'Conectá tu cuenta propia de Binance, Bybit u OKX sin permiso de retiro',
      'Simulación en vivo con precios reales + ejecución automática con tope de pérdida',
      'Incluye Pase Libre Mensual completo en todo el radar ($0 comisión)',
    ],
  },
  {
    id: 'BOT_QUARTERLY',
    category: 'BOT',
    name: 'Plan Bot Automático Trimestral',
    durationDays: 90,
    priceArs: 119_900,
    badge: '90 días · Ahorrás 20%',
    includesProPass: true,
    includesBot: true,
    perks: [
      '3 meses de Bot Automático 24/7 + Pase Libre ilimitado',
      'Control total de tus fondos: tu plata nunca sale de tu billetera',
      'Prioridad en nuevas estrategias automáticas y pares en vivo',
    ],
  },
];

export const ALL_PAID_PLANS: SubscriptionPlan[] = [
  ...PRO_PASS_PLANS,
  ...BOT_PASS_PLANS,
];

export function findPaidPlan(planId: unknown): SubscriptionPlan | undefined {
  if (typeof planId !== 'string') return undefined;
  return ALL_PAID_PLANS.find((p) => p.id === planId);
}

export const REFERRAL_REWARD_CONFIG = {
  referrerBonusReveals: 3,
  referredBonusReveals: 1,
} as const;

export interface AffiliatePlatformConfig {
  key: 'fiwind' | 'binancep2p' | 'lemoncash' | 'bybit';
  name: string;
  stage: string;
  badge: string;
  steps: string;
  referralUrl: string;
  referralCode: string;
}

/**
 * Configuración centralizada de enlaces de invitación.
 * Reemplazá `referralUrl` y `referralCode` por tus enlaces oficiales.
 */
export const AFFILIATE_PLATFORMS: AffiliatePlatformConfig[] = [
  {
    key: 'fiwind',
    name: 'Fiwind',
    stage: 'Etapa 1 · Argentina',
    badge: 'Esencial ARS ↔ USDT/USDC',
    steps:
      '1) Descargá Fiwind y validá DNI + foto de rostro. 2) Copiá tu CVU/Alias en pesos para cargar al instante. 3) Permite cambiar USDC 1:1 a USDT sin comisión.',
    referralUrl: 'https://www.fiwind.io/?ref=VUELTAAR',
    referralCode: 'VUELTAAR',
  },
  {
    key: 'binancep2p',
    name: 'Binance P2P',
    stage: 'Etapa 1 · Argentina y Global',
    badge: 'Mayor Liquidez P2P',
    steps:
      '1) Creá cuenta y verificá identidad. 2) Entrá a Fondos → P2P → Métodos de Pago y cargá tu CBU/CVU. 3) Usá la punta de venta P2P para vender USDT al mejor precio.',
    referralUrl: 'https://accounts.binance.com/register?ref=VUELTAAR',
    referralCode: 'VUELTAAR',
  },
  {
    key: 'lemoncash',
    name: 'Lemon Cash',
    stage: 'Etapa 1 · Argentina',
    badge: 'Rápida 24/7',
    steps:
      '1) Registrate con DNI. 2) Activá tu alias interno para envíos sin costo. 3) Operá 24/7 fines de semana y feriados con transferencias rápidas.',
    referralUrl: 'https://lemon.me/?ref=VUELTAAR',
    referralCode: 'VUELTAAR',
  },
  {
    key: 'bybit',
    name: 'Bybit',
    stage: 'Etapa 2 · Nivel Avanzado',
    badge: 'Puntas Directas y P2P',
    steps:
      '1) Abrí cuenta y activá doble verificación. 2) Habilitá depósitos USDT por red BEP20/Polygon y comercio P2P en pesos para aprovechar puntas altas.',
    referralUrl: 'https://www.bybit.com/invite?ref=VUELTAAR',
    referralCode: 'VUELTAAR',
  },
];
