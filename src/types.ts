export type CurrencyCode = 'COP' | 'USD' | 'MXN' | 'EUR';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionSource = 'manual' | 'chat' | 'gmail' | 'csv' | 'reconcile' | 'whatsapp';
export type CatMood = 'calm' | 'thriving' | 'curious' | 'worried' | 'celebrating';
export type AccountKind = 'cash' | 'checking' | 'savings' | 'credit_card' | 'investment';
export type RecurringKind = 'subscription' | 'bill';
export type BillingCycle = 'monthly' | 'biweekly' | 'quarterly' | 'semiannual' | 'annual';

export interface UserProfile {
  userId: string;
  displayName: string;
  currency: CurrencyCode;
  catName: string;
  monthlyIncomeGoal: number;
  savingsGoalPercent: number;
  accounts: string[];
  lastGmailSyncAt: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  category: string;
  account: string;
  paymentType: string;
  merchant: string;
  note: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  source: TransactionSource;
  externalId: string;
  reconciled: boolean;
}

export interface BudgetRecord {
  id: string;
  userId: string;
  category: string;
  monthKey: string;
  limitAmount: number;
}

export interface RecurringPaymentRecord {
  id: string;
  userId: string;
  title: string;
  category: string;
  account: string;
  amount: number;
  dueDay: number;
  active: boolean;
  lastPaidMonth: string;
  kind: RecurringKind;
  billingCycle: BillingCycle;
  billingMonth: number; // 0 for monthly/biweekly, 1..12 for quarterly/semiannual/annual anchor month
  autoDebit: boolean;
  notes: string;
}

export interface ReconciliationReportRecord {
  id: string;
  userId: string;
  monthKey: string;
  account: string;
  fileName: string;
  statementCount: number;
  matchedCount: number;
  missingCount: number;
  totalStatementAmount: number;
  status: 'pending' | 'completed';
}

export interface ChatMessageRecord {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  text: string;
  mood: CatMood;
  attachedReceipt: boolean;
  createdAtMs?: number;
}

export interface ExtractedTransactionDraft {
  type: TransactionType;
  amount: number;
  category: string;
  account: string;
  paymentType: string;
  merchant: string;
  note: string;
  date: string;
  externalId?: string;
}

export interface StatementLineItem {
  date: string;
  merchant: string;
  amount: number;
  type: TransactionType;
  note: string;
  category: string;
}

export interface StatementCardSummary {
  totalDebt?: number;
  minimumPayment?: number;
  creditLimit?: number;
  interestRateEA?: number;
  statementDay?: number;
  dueDay?: number;
}

export interface CustomCategoryRecord {
  id: string;
  userId: string;
  name: string;
  parentCategory: string;
  kind: TransactionType;
  color: string;
}

export interface FinancialAccountRecord {
  id: string;
  userId: string;
  name: string;
  kind: AccountKind;
  institution: string;
  color: string;
  initialBalance: number;
  creditLimit: number;
  statementDay: number;
  dueDay: number;
  interestRateEA: number;
  minimumPayment: number;
  isVirtual?: boolean;
}

export interface CategoryMeta {
  name: string;
  color: string;
  kind: 'expense' | 'income' | 'transfer';
  group: 'necesidad' | 'deseo' | 'ahorro' | 'ingreso';
  parentCategory?: string;
  customId?: string;
}

export const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  cash: 'Efectivo',
  checking: 'Cuenta bancaria',
  savings: 'Cuenta de ahorro',
  credit_card: 'Tarjeta de crédito',
  investment: 'Inversión / Fondo',
};

export const RECURRING_KIND_LABELS: Record<RecurringKind, string> = {
  subscription: 'Suscripción',
  bill: 'Pago fijo / Servicio',
};

export const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  monthly: 'Mensual',
  biweekly: 'Quincenal',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  annual: 'Anual',
};

export const POPULAR_RECURRING_PRESETS: Array<{
  title: string;
  kind: RecurringKind;
  category: string;
  billingCycle: BillingCycle;
  autoDebit: boolean;
  suggestedAmount: number;
}> = [
  { title: 'Netflix', kind: 'subscription', category: 'Suscripciones y Telefonía', billingCycle: 'monthly', autoDebit: true, suggestedAmount: 29900 },
  { title: 'Spotify', kind: 'subscription', category: 'Suscripciones y Telefonía', billingCycle: 'monthly', autoDebit: true, suggestedAmount: 16900 },
  { title: 'YouTube Premium', kind: 'subscription', category: 'Suscripciones y Telefonía', billingCycle: 'monthly', autoDebit: true, suggestedAmount: 20900 },
  { title: 'iCloud+ / Apple', kind: 'subscription', category: 'Suscripciones y Telefonía', billingCycle: 'monthly', autoDebit: true, suggestedAmount: 12900 },
  { title: 'ChatGPT Plus', kind: 'subscription', category: 'Suscripciones y Telefonía', billingCycle: 'monthly', autoDebit: true, suggestedAmount: 85000 },
  { title: 'Amazon Prime', kind: 'subscription', category: 'Suscripciones y Telefonía', billingCycle: 'monthly', autoDebit: true, suggestedAmount: 24900 },
  { title: 'Plan Celular', kind: 'bill', category: 'Suscripciones y Telefonía', billingCycle: 'monthly', autoDebit: false, suggestedAmount: 65000 },
  { title: 'Internet Hogar', kind: 'bill', category: 'Servicios y Hogar', billingCycle: 'monthly', autoDebit: false, suggestedAmount: 110000 },
  { title: 'Energía / Luz', kind: 'bill', category: 'Servicios y Hogar', billingCycle: 'monthly', autoDebit: false, suggestedAmount: 140000 },
  { title: 'Agua y Gas', kind: 'bill', category: 'Servicios y Hogar', billingCycle: 'monthly', autoDebit: false, suggestedAmount: 95000 },
  { title: 'Gimnasio', kind: 'subscription', category: 'Bienestar y Deporte', billingCycle: 'monthly', autoDebit: true, suggestedAmount: 110000 },
  { title: 'Arriendo / Admin', kind: 'bill', category: 'Servicios y Hogar', billingCycle: 'monthly', autoDebit: false, suggestedAmount: 1500000 },
];

export const CATEGORY_COLOR_SWATCHES: string[] = [
  '#0071E3',
  '#16A34A',
  '#C89B63',
  '#EA580C',
  '#9333EA',
  '#DC2626',
  '#0284C7',
  '#0D9488',
  '#DB2777',
  '#475569',
];

export const CATEGORIES: CategoryMeta[] = [
  { name: 'Mercado', color: '#16A34A', kind: 'expense', group: 'necesidad' },
  { name: 'Restaurantes y Café', color: '#EA580C', kind: 'expense', group: 'deseo' },
  { name: 'Transporte y Viajes', color: '#0071E3', kind: 'expense', group: 'necesidad' },
  { name: 'Salud y Farmacia', color: '#DC2626', kind: 'expense', group: 'necesidad' },
  { name: 'Servicios y Hogar', color: '#0284C7', kind: 'expense', group: 'necesidad' },
  { name: 'Suscripciones y Telefonía', color: '#6366F1', kind: 'expense', group: 'necesidad' },
  { name: 'Reynera (Mascota)', color: '#C89B63', kind: 'expense', group: 'necesidad' },
  { name: 'Familia y Regalos', color: '#DB2777', kind: 'expense', group: 'deseo' },
  { name: 'Bienestar y Deporte', color: '#0D9488', kind: 'expense', group: 'deseo' },
  { name: 'Compras y Ropa', color: '#9333EA', kind: 'expense', group: 'deseo' },
  { name: 'Entretenimiento', color: '#D97706', kind: 'expense', group: 'deseo' },
  { name: 'Inversiones y Educación', color: '#059669', kind: 'expense', group: 'ahorro' },
  { name: 'Deudas, Impuestos y Seguros', color: '#475569', kind: 'expense', group: 'necesidad' },
  { name: 'Salario e Ingresos', color: '#15803D', kind: 'income', group: 'ingreso' },
  { name: 'Transferencias', color: '#64748B', kind: 'transfer', group: 'ahorro' },
  { name: 'Otros', color: '#8E8E93', kind: 'expense', group: 'deseo' },
];

export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.kind === 'expense');

export const DEFAULT_ACCOUNTS: string[] = [
  'BBVA',
  'TC BBVA',
  'NU CUENTA AHORROS',
  'NU CAJITAS',
  'TC NU',
  'Efectivo',
  'Skandia',
];

export const PAYMENT_TYPES: string[] = [
  'Tarjeta débito',
  'Tarjeta crédito',
  'Transferencia',
  'Efectivo',
  'Pago móvil',
  'Pago web',
];

export const CAT_MOOD_ASSETS: Record<
  CatMood,
  { src: string; label: string; toneClass: string; caption: string }
> = {
  calm: {
    src: '/src/assets/images/cat_calm_1797887610159.jpg',
    label: 'Tranquila',
    toneClass: 'text-[#8A6D46]',
    caption: 'Empezando con calma y orden',
  },
  thriving: {
    src: '/src/assets/images/cat_thriving_1797887609903.jpg',
    label: 'Saludable',
    toneClass: 'text-[#16A34A]',
    caption: 'Tu ahorro y presupuesto van creciendo muy bien',
  },
  curious: {
    src: '/src/assets/images/cat_curious_1797887611509.jpg',
    label: 'Atenta',
    toneClass: 'text-[#0071E3]',
    caption: 'Vigilo tus categorías y movimientos nuevos',
  },
  worried: {
    src: '/src/assets/images/cat_worried_1797887611775.jpg',
    label: 'Alerta',
    toneClass: 'text-[#D97706]',
    caption: 'Cuidado: el ritmo de gasto está apretando el mes',
  },
  celebrating: {
    src: '/src/assets/images/cat_celebrating_1797887612482.jpg',
    label: 'Feliz',
    toneClass: 'text-[#16A34A]',
    caption: '¡Excelente paso para tu salud financiera!',
  },
};

export function mapWalletCategory(raw: string): string {
  const normalized = (raw || '').trim().toLowerCase();
  if (!normalized) return 'Otros';
  if (normalized.includes('reynera')) return 'Reynera (Mascota)';
  if (normalized.includes('grocer')) return 'Mercado';
  if (
    normalized.includes('restaurant') ||
    normalized.includes('bar, cafe') ||
    normalized.includes('food & drinks') ||
    normalized.includes('comida')
  ) {
    return 'Restaurantes y Café';
  }
  if (
    normalized.includes('transport') ||
    normalized.includes('taxi') ||
    normalized.includes('long distance') ||
    normalized.includes('holiday') ||
    normalized.includes('trip') ||
    normalized.includes('parking') ||
    normalized.includes('fuel')
  ) {
    return 'Transporte y Viajes';
  }
  if (normalized.includes('health care') || normalized.includes('doctor') || normalized.includes('drug-store') || normalized.includes('chemist')) {
    return 'Salud y Farmacia';
  }
  if (
    normalized.includes('energy') ||
    normalized.includes('utilities') ||
    normalized.includes('housing') ||
    normalized.includes('home, garden') ||
    normalized.includes('maintenance') ||
    normalized.includes('services')
  ) {
    return 'Servicios y Hogar';
  }
  if (
    normalized.includes('telephony') ||
    normalized.includes('software') ||
    normalized.includes('books, audio, subscriptions') ||
    normalized.includes('suscrip')
  ) {
    return 'Suscripciones y Telefonía';
  }
  if (normalized.includes('charity') || normalized.includes('gift')) {
    return 'Familia y Regalos';
  }
  if (normalized.includes('wellness') || normalized.includes('beauty') || normalized.includes('sport') || normalized.includes('fitness')) {
    return 'Bienestar y Deporte';
  }
  if (
    normalized.includes('shopping') ||
    normalized.includes('clothes') ||
    normalized.includes('communication, pc') ||
    normalized.includes('electronics') ||
    normalized.includes('stationery')
  ) {
    return 'Compras y Ropa';
  }
  if (normalized.includes('entertainment') || normalized.includes('culture') || normalized.includes('lottery')) {
    return 'Entretenimiento';
  }
  if (normalized.includes('invest') || normalized.includes('education')) {
    return 'Inversiones y Educación';
  }
  if (
    normalized.includes('loan') ||
    normalized.includes('interest') ||
    normalized.includes('tax') ||
    normalized.includes('insurance') ||
    normalized.includes('charges') ||
    normalized.includes('lending')
  ) {
    return 'Deudas, Impuestos y Seguros';
  }
  if (normalized.includes('wage') || normalized.includes('dues & grants') || normalized.includes('salari')) {
    return 'Salario e Ingresos';
  }
  if (normalized.includes('transfer') || normalized.includes('withdraw')) {
    return 'Transferencias';
  }
  return 'Otros';
}

export function mapWalletPaymentType(raw: string): string {
  const n = (raw || '').trim().toLowerCase();
  if (n.includes('debit')) return 'Tarjeta débito';
  if (n.includes('credit')) return 'Tarjeta crédito';
  if (n.includes('transfer')) return 'Transferencia';
  if (n.includes('mobile')) return 'Pago móvil';
  if (n.includes('web')) return 'Pago web';
  if (n.includes('cash')) return 'Efectivo';
  return 'Transferencia';
}

export function formatCategoryLabel(name: string, parentCategory = ''): string {
  const cleanName = name.trim();
  const cleanParent = parentCategory.trim();
  if (!cleanParent) return cleanName.slice(0, 60);
  return `${cleanParent} › ${cleanName}`.slice(0, 60);
}

export function buildAllCategories(customCategories: CustomCategoryRecord[]): CategoryMeta[] {
  const seen = new Set(CATEGORIES.map((c) => c.name.toLowerCase()));
  const merged: CategoryMeta[] = [...CATEGORIES];

  for (const custom of customCategories) {
    const fullName = formatCategoryLabel(custom.name, custom.parentCategory);
    if (!fullName || seen.has(fullName.toLowerCase())) continue;
    seen.add(fullName.toLowerCase());
    merged.push({
      name: fullName,
      color: custom.color || '#0071E3',
      kind: custom.kind,
      group: custom.kind === 'income' ? 'ingreso' : custom.kind === 'transfer' ? 'ahorro' : 'deseo',
      parentCategory: custom.parentCategory || undefined,
      customId: custom.id,
    });
  }

  return merged;
}

export function inferDefaultProductMeta(name: string): {
  kind: AccountKind;
  institution: string;
  color: string;
  interestRateEA: number;
} {
  const n = name.trim().toLowerCase();
  if (n.includes('tc ') || n.startsWith('tc') || n.includes('tarjeta') || n.includes('credito') || n.includes('crédito') || n.includes('visa') || n.includes('mastercard')) {
    return {
      kind: 'credit_card',
      institution: n.includes('bbva') ? 'BBVA' : n.includes('nu') ? 'Nu' : n.includes('bancolombia') ? 'Bancolombia' : 'Banco',
      color: n.includes('nu') ? '#820AD1' : '#004481',
      interestRateEA: 28,
    };
  }
  if (n.includes('efectivo') || n.includes('cash') || n.includes('billetera')) {
    return { kind: 'cash', institution: 'Efectivo', color: '#16A34A', interestRateEA: 0 };
  }
  if (n.includes('skandia') || n.includes('fondo') || n.includes('inversi') || n.includes('cdt') || n.includes('trii') || n.includes('tyba')) {
    return { kind: 'investment', institution: n.includes('skandia') ? 'Skandia' : 'Inversión', color: '#059669', interestRateEA: 0 };
  }
  if (n.includes('ahorro') || n.includes('cajita') || n.includes('bolsillo')) {
    return {
      kind: 'savings',
      institution: n.includes('nu') ? 'Nu' : n.includes('bbva') ? 'BBVA' : 'Ahorros',
      color: n.includes('nu') ? '#820AD1' : '#0284C7',
      interestRateEA: 0,
    };
  }
  return {
    kind: 'checking',
    institution: n.includes('bbva') ? 'BBVA' : n.includes('nu') ? 'Nu' : n.includes('bancolombia') ? 'Bancolombia' : 'Banco',
    color: n.includes('bbva') ? '#004481' : '#0071E3',
    interestRateEA: 0,
  };
}

export function mergeFinancialAccounts(
  saved: FinancialAccountRecord[],
  profileAccountNames: string[]
): FinancialAccountRecord[] {
  const byName = new Map<string, FinancialAccountRecord>();
  for (const item of saved) {
    byName.set(item.name.trim().toLowerCase(), item);
  }
  const merged: FinancialAccountRecord[] = [...saved];
  for (const rawName of profileAccountNames) {
    const clean = rawName.trim();
    if (!clean || byName.has(clean.toLowerCase())) continue;
    const meta = inferDefaultProductMeta(clean);
    merged.push({
      id: `virtual:${clean}`,
      userId: '',
      name: clean,
      kind: meta.kind,
      institution: meta.institution,
      color: meta.color,
      initialBalance: 0,
      creditLimit: 0,
      statementDay: 0,
      dueDay: 0,
      interestRateEA: meta.interestRateEA,
      minimumPayment: 0,
      isVirtual: true,
    });
  }
  return merged;
}

export function getCategoryColor(name: string, allCategories: CategoryMeta[] = CATEGORIES): string {
  const exact = allCategories.find((c) => c.name === name);
  if (exact) return exact.color;
  if (name.includes(' › ')) {
    const parent = name.split(' › ')[0];
    const parentMeta = allCategories.find((c) => c.name === parent);
    if (parentMeta) return parentMeta.color;
  }
  return '#8E8E93';
}

export function formatMoney(amount: number, currency: CurrencyCode = 'COP'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const maxFrac = currency === 'COP' ? 0 : 2;
  const formatted = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFrac,
  }).format(safe);
  return formatted;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  return getTodayIso().slice(0, 7);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  const label = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
