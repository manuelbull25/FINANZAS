import {
  BillingCycle,
  BudgetRecord,
  CATEGORIES,
  CategoryMeta,
  CatMood,
  FinancialAccountRecord,
  getCategoryColor,
  getTodayIso,
  RecurringKind,
  RecurringPaymentRecord,
  StatementLineItem,
  TransactionRecord,
  UserProfile,
} from '../types';

export interface FinancialAlert {
  id: string;
  severity: 'danger' | 'warning' | 'info';
  title: string;
  detail: string;
  actionLabel?: string;
}

export interface CategoryBreakdownItem {
  category: string;
  spent: number;
  budget: number;
  percentOfBudget: number | null;
  percentOfTotal: number;
  color: string;
}

export interface ForecastPoint {
  day: number;
  label: string;
  actual: number | null;
  projected: number;
  budgetLine: number | null;
}

export interface MonthlyAnalytics {
  monthKey: string;
  income: number;
  expenses: number;
  transfers: number;
  netBalance: number;
  savingsRate: number;
  totalBudget: number;
  budgetUsedPercent: number;
  dailyBurnRate: number;
  projectedMonthEndExpense: number;
  upcomingUnpaidBills: number;
  projectedMonthEndBalance: number;
  healthScore: number;
  healthLabel: string;
  catMood: CatMood;
  catStatusMessage: string;
  categories: CategoryBreakdownItem[];
  alerts: FinancialAlert[];
  forecastSeries: ForecastPoint[];
  accountSummary: Array<{ account: string; net: number; expenses: number; income: number }>;
}

export function computeMonthlyAnalytics(
  transactions: TransactionRecord[],
  budgets: BudgetRecord[],
  recurringPayments: RecurringPaymentRecord[],
  profile: UserProfile | null,
  monthKey: string,
  allCategories: CategoryMeta[] = CATEGORIES
): MonthlyAnalytics {
  const monthTxs = transactions.filter((t) => t.monthKey === monthKey);
  const monthBudgets = budgets.filter((b) => b.monthKey === monthKey);

  let income = 0;
  let expenses = 0;
  let transfers = 0;

  const byCategory = new Map<string, number>();
  const byAccount = new Map<string, { income: number; expenses: number }>();

  for (const tx of monthTxs) {
    const acc = byAccount.get(tx.account) || { income: 0, expenses: 0 };
    if (tx.type === 'income') {
      income += tx.amount;
      acc.income += tx.amount;
    } else if (tx.type === 'expense') {
      expenses += tx.amount;
      acc.expenses += tx.amount;
      byCategory.set(tx.category, (byCategory.get(tx.category) || 0) + tx.amount);
    } else {
      transfers += tx.amount;
    }
    byAccount.set(tx.account, acc);
  }

  const netBalance = income - expenses;
  const effectiveIncome = income > 0 ? income : profile?.monthlyIncomeGoal || 0;
  const savingsRate = effectiveIncome > 0 ? Math.round(((effectiveIncome - expenses) / effectiveIncome) * 100) : 0;

  const budgetMap = new Map<string, number>();
  let totalBudget = 0;
  for (const b of monthBudgets) {
    budgetMap.set(b.category, b.limitAmount);
    totalBudget += b.limitAmount;
  }

  const allCategoryNames = new Set<string>([...byCategory.keys(), ...budgetMap.keys()]);
  const categories: CategoryBreakdownItem[] = Array.from(allCategoryNames)
    .map((category) => {
      const spent = byCategory.get(category) || 0;
      const budget = budgetMap.get(category) || 0;
      return {
        category,
        spent,
        budget,
        percentOfBudget: budget > 0 ? Math.round((spent / budget) * 100) : null,
        percentOfTotal: expenses > 0 ? Math.round((spent / expenses) * 100) : 0,
        color: getCategoryColor(category, allCategories),
      };
    })
    .sort((a, b) => b.spent - a.spent || b.budget - a.budget);

  // Date math for forecast
  const [year, month] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const todayIso = getTodayIso();
  const currentMonthKey = todayIso.slice(0, 7);
  const currentDay =
    monthKey === currentMonthKey
      ? Math.min(Number(todayIso.slice(8, 10)), daysInMonth)
      : monthKey < currentMonthKey
      ? daysInMonth
      : 1;

  const elapsedDays = Math.max(1, currentDay);
  const remainingDays = Math.max(0, daysInMonth - currentDay);
  const dailyBurnRate = expenses / elapsedDays;

  const subsSummary = computeSubscriptionsSummary(recurringPayments, transactions, monthKey);
  const unpaidRecurring = subsSummary.items
    .filter((item) => item.item.active && item.isDueThisMonth && !item.isPaidThisMonth)
    .map((item) => item.item);
  const upcomingUnpaidBills = subsSummary.pendingThisMonthTotal;

  const projectedMonthEndExpense =
    monthKey < currentMonthKey
      ? expenses
      : Math.round(expenses + dailyBurnRate * remainingDays + upcomingUnpaidBills * 0.5);

  const projectedMonthEndBalance = Math.round(effectiveIncome - projectedMonthEndExpense);
  const budgetUsedPercent = totalBudget > 0 ? Math.round((expenses / totalBudget) * 100) : 0;

  // Build cumulative forecast series
  const dailyExpenseMap = new Map<number, number>();
  for (const tx of monthTxs) {
    if (tx.type !== 'expense') continue;
    const day = Number(tx.date.slice(8, 10));
    if (day >= 1 && day <= daysInMonth) {
      dailyExpenseMap.set(day, (dailyExpenseMap.get(day) || 0) + tx.amount);
    }
  }

  const forecastSeries: ForecastPoint[] = [];
  let runningActual = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    runningActual += dailyExpenseMap.get(d) || 0;
    const isPastOrToday = d <= currentDay;
    const projectedVal = isPastOrToday
      ? runningActual
      : Math.round(expenses + ((projectedMonthEndExpense - expenses) * (d - currentDay)) / Math.max(1, remainingDays));
    forecastSeries.push({
      day: d,
      label: `${d}`,
      actual: isPastOrToday ? Math.round(runningActual) : null,
      projected: projectedVal,
      budgetLine: totalBudget > 0 ? Math.round((totalBudget * d) / daysInMonth) : null,
    });
  }

  // Alerts
  const alerts: FinancialAlert[] = [];

  for (const cat of categories) {
    if (cat.budget > 0 && cat.spent >= cat.budget) {
      alerts.push({
        id: `over-${cat.category}`,
        severity: 'danger',
        title: `Presupuesto excedido en ${cat.category}`,
        detail: `Llevas ${cat.percentOfBudget}% del límite mensual asignado.`,
      });
    } else if (cat.budget > 0 && cat.percentOfBudget !== null && cat.percentOfBudget >= 80) {
      alerts.push({
        id: `warn-${cat.category}`,
        severity: 'warning',
        title: `${cat.category} cerca del límite`,
        detail: `Has consumido el ${cat.percentOfBudget}% de tu presupuesto del mes.`,
      });
    }
  }

  for (const bill of unpaidRecurring) {
    const diff = bill.dueDay - currentDay;
    if (monthKey === currentMonthKey && diff <= 5) {
      alerts.push({
        id: `bill-${bill.id}`,
        severity: diff < 0 ? 'danger' : 'warning',
        title: diff < 0 ? `Pago vencido: ${bill.title}` : `Próximo pago: ${bill.title}`,
        detail:
          diff < 0
            ? `Venció el día ${bill.dueDay} del mes.`
            : diff === 0
            ? 'Vence hoy.'
            : `Vence en ${diff} día${diff === 1 ? '' : 's'} (día ${bill.dueDay}).`,
      });
    }
  }

  if (totalBudget > 0 && projectedMonthEndExpense > totalBudget * 1.05 && monthKey === currentMonthKey) {
    alerts.push({
      id: 'pace-warning',
      severity: 'warning',
      title: 'Ritmo de gasto por encima de tu presupuesto',
      detail: `Al ritmo actual cerrarías el mes por encima de tu meta total.`,
    });
  }

  // Health Score & Cream Cat Mood
  let healthScore = 75;
  let catMood: CatMood = 'calm';
  let healthLabel = 'Empezando con orden';
  let catStatusMessage =
    'Empezamos desde cero. Puedes sincronizar tus últimos 2 meses desde Gmail, subir tu CSV o escribirme tu primer gasto.';

  const hasOverBudget = categories.some((c) => c.budget > 0 && c.spent > c.budget);
  const hasNearBudget = categories.some(
    (c) => c.budget > 0 && c.percentOfBudget !== null && c.percentOfBudget >= 80
  );

  if (monthTxs.length === 0) {
    healthScore = 70;
    catMood = 'calm';
    healthLabel = 'Lista para empezar';
    catStatusMessage =
      'Todo está limpio y listo. Cuéntame un gasto en el chat, sincroniza Gmail o importa tus últimos 2 meses.';
  } else {
    let score = 70;
    if (effectiveIncome > 0) {
      if (savingsRate >= 20) score += 20;
      else if (savingsRate >= 10) score += 10;
      else if (savingsRate < 0) score -= 25;
      else score -= 5;
    }
    if (hasOverBudget) score -= 18;
    else if (hasNearBudget) score -= 6;
    else if (totalBudget > 0) score += 10;

    if (unpaidRecurring.some((b) => monthKey === currentMonthKey && b.dueDay < currentDay)) {
      score -= 10;
    }

    healthScore = Math.max(15, Math.min(100, Math.round(score)));

    if (healthScore >= 82) {
      catMood = 'thriving';
      healthLabel = 'Salud financiera fuerte';
      catStatusMessage = `¡Vas súper bien! Mantienes un ahorro estimado del ${Math.max(0, savingsRate)}% y tus categorías están bajo control.`;
    } else if (healthScore >= 65) {
      catMood = hasNearBudget ? 'curious' : 'calm';
      healthLabel = 'En equilibrio';
      catStatusMessage = hasNearBudget
        ? 'Vas en buen camino, pero vigilo de cerca un par de categorías que se acercan a su límite.'
        : 'Tus finanzas del mes se ven estables. Seguir registrando cada compra te dará claridad total.';
    } else {
      catMood = 'worried';
      healthLabel = 'Necesita atención';
      catStatusMessage = hasOverBudget
        ? 'Una o más categorías superaron su límite. Hablemos en el chat para ajustar el resto del mes sin estrés.'
        : 'Tus gastos van más rápido que tus ingresos este mes. Revisemos juntos dónde recortar un poco.';
    }
  }

  const accountSummary = Array.from(byAccount.entries())
    .map(([account, vals]) => ({
      account,
      income: vals.income,
      expenses: vals.expenses,
      net: vals.income - vals.expenses,
    }))
    .sort((a, b) => Math.abs(b.expenses) - Math.abs(a.expenses));

  return {
    monthKey,
    income,
    expenses,
    transfers,
    netBalance,
    savingsRate,
    totalBudget,
    budgetUsedPercent,
    dailyBurnRate,
    projectedMonthEndExpense,
    upcomingUnpaidBills,
    projectedMonthEndBalance,
    healthScore,
    healthLabel,
    catMood,
    catStatusMessage,
    categories,
    alerts,
    forecastSeries,
    accountSummary,
  };
}

export interface ReconciliationMatchResult {
  matched: Array<{ statement: StatementLineItem; tx: TransactionRecord }>;
  missingFromApp: StatementLineItem[];
  onlyInApp: TransactionRecord[];
}

export function reconcileStatementItems(
  statementItems: StatementLineItem[],
  monthTransactions: TransactionRecord[],
  account: string
): ReconciliationMatchResult {
  const candidates = monthTransactions.filter(
    (t) => account === 'Todas' || t.account.toLowerCase() === account.toLowerCase()
  );
  const usedTxIds = new Set<string>();
  const matched: Array<{ statement: StatementLineItem; tx: TransactionRecord }> = [];
  const missingFromApp: StatementLineItem[] = [];

  for (const item of statementItems) {
    const itemMs = new Date(`${item.date}T12:00:00Z`).getTime();
    let bestMatch: TransactionRecord | null = null;
    let bestScore = Infinity;

    for (const tx of candidates) {
      if (usedTxIds.has(tx.id)) continue;
      const amountDiff = Math.abs(tx.amount - item.amount);
      const tolerance = Math.max(500, item.amount * 0.015);
      if (amountDiff > tolerance) continue;

      const txMs = new Date(`${tx.date}T12:00:00Z`).getTime();
      const dayDiff = Math.abs(txMs - itemMs) / (1000 * 60 * 60 * 24);
      if (dayDiff > 4) continue;

      const score = amountDiff / Math.max(1, item.amount) + dayDiff * 0.1;
      if (score < bestScore) {
        bestScore = score;
        bestMatch = tx;
      }
    }

    if (bestMatch) {
      usedTxIds.add(bestMatch.id);
      matched.push({ statement: item, tx: bestMatch });
    } else {
      missingFromApp.push(item);
    }
  }

  const onlyInApp = candidates.filter((t) => !usedTxIds.has(t.id));
  return { matched, missingFromApp, onlyInApp };
}

export interface ComputedAccountSummary {
  product: FinancialAccountRecord;
  currentBalance: number; // Positive available funds for assets; positive debt owed for credit_card
  availableCredit: number; // Only for credit_card
  utilizationPct: number; // 0..100 for credit_card
  monthInflow: number;
  monthOutflow: number;
  txCount: number;
}

export function computeAccountSummaries(
  products: FinancialAccountRecord[],
  allTransactions: TransactionRecord[],
  monthKey: string
): {
  items: ComputedAccountSummary[];
  totalLiquid: number;
  totalSavingsAndInvest: number;
  totalCreditDebt: number;
  netWorth: number;
} {
  const items: ComputedAccountSummary[] = products.map((product) => {
    const key = product.name.trim().toLowerCase();
    const accountTxs = allTransactions.filter((t) => t.account.trim().toLowerCase() === key);

    let totalIn = 0;
    let totalOut = 0;
    let totalTransfer = 0;
    let monthInflow = 0;
    let monthOutflow = 0;

    for (const tx of accountTxs) {
      if (tx.type === 'income') {
        totalIn += tx.amount;
        if (tx.monthKey === monthKey) monthInflow += tx.amount;
      } else if (tx.type === 'expense') {
        totalOut += tx.amount;
        if (tx.monthKey === monthKey) monthOutflow += tx.amount;
      } else {
        totalTransfer += tx.amount;
        if (tx.monthKey === monthKey) monthInflow += tx.amount;
      }
    }

    if (product.kind === 'credit_card') {
      // Credit card: initialBalance is starting debt, expenses increase debt, transfers/income reduce debt (payments)
      const currentDebt = Math.max(0, Math.round(product.initialBalance + totalOut - totalIn - totalTransfer));
      const availableCredit = Math.max(0, Math.round(product.creditLimit - currentDebt));
      const utilizationPct =
        product.creditLimit > 0 ? Math.min(100, Math.round((currentDebt / product.creditLimit) * 100)) : 0;
      return {
        product,
        currentBalance: currentDebt,
        availableCredit,
        utilizationPct,
        monthInflow,
        monthOutflow,
        txCount: accountTxs.length,
      };
    }

    const currentBalance = Math.round(product.initialBalance + totalIn - totalOut);
    return {
      product,
      currentBalance,
      availableCredit: 0,
      utilizationPct: 0,
      monthInflow,
      monthOutflow,
      txCount: accountTxs.length,
    };
  });

  let totalLiquid = 0;
  let totalSavingsAndInvest = 0;
  let totalCreditDebt = 0;

  for (const item of items) {
    if (item.product.kind === 'credit_card') {
      totalCreditDebt += item.currentBalance;
    } else if (item.product.kind === 'savings' || item.product.kind === 'investment') {
      totalSavingsAndInvest += item.currentBalance;
    } else {
      totalLiquid += item.currentBalance;
    }
  }

  const netWorth = totalLiquid + totalSavingsAndInvest - totalCreditDebt;
  return { items, totalLiquid, totalSavingsAndInvest, totalCreditDebt, netWorth };
}

export interface DebtPayoffCardPlan {
  id: string;
  name: string;
  debt: number;
  interestRateEA: number;
  minimumPayment: number;
  recommendedFirstMonthPayment: number;
  monthsToPayoff: number;
  priorityOrder: number;
}

export interface DebtPayoffSimulation {
  totalDebt: number;
  totalMinimums: number;
  effectiveMonthlyBudget: number;
  monthsToDebtFree: number;
  totalInterestPaid: number;
  interestSavedVsMinimum: number;
  cards: DebtPayoffCardPlan[];
  insufficientBudget: boolean;
}

function eaToMonthlyRate(eaPct: number): number {
  const safe = Math.max(0, Math.min(100, eaPct)) / 100;
  if (safe === 0) return 0;
  return Math.pow(1 + safe, 1 / 12) - 1;
}

function simulateSchedule(
  cards: Array<{ id: string; name: string; debt: number; ea: number; minPay: number }>,
  monthlyBudget: number,
  strategy: 'avalanche' | 'snowball'
) {
  const state = cards.map((c) => ({
    ...c,
    balance: c.debt,
    rate: eaToMonthlyRate(c.ea),
    paidMonth: 0,
    firstMonthPayment: 0,
  }));

  const sortOrder = (a: (typeof state)[number], b: (typeof state)[number]) =>
    strategy === 'avalanche' ? b.ea - a.ea || a.balance - b.balance : a.balance - b.balance || b.ea - a.ea;

  let month = 0;
  let totalInterest = 0;
  const maxMonths = 120;

  while (month < maxMonths && state.some((c) => c.balance > 1)) {
    month++;
    // Accrue monthly interest
    for (const c of state) {
      if (c.balance <= 0) continue;
      const interest = c.balance * c.rate;
      c.balance += interest;
      totalInterest += interest;
    }

    let remainingBudget = monthlyBudget;

    // Step 1: pay minimums on all active cards
    for (const c of state) {
      if (c.balance <= 0) continue;
      const pay = Math.min(c.balance, Math.min(c.minPay, remainingBudget));
      c.balance -= pay;
      remainingBudget -= pay;
      if (month === 1) c.firstMonthPayment += pay;
      if (c.balance <= 1 && c.paidMonth === 0) {
        c.balance = 0;
        c.paidMonth = month;
      }
    }

    // Step 2: direct all extra budget to priority target card(s)
    const activeSorted = state.filter((c) => c.balance > 0).sort(sortOrder);
    for (const c of activeSorted) {
      if (remainingBudget <= 0) break;
      const extra = Math.min(c.balance, remainingBudget);
      c.balance -= extra;
      remainingBudget -= extra;
      if (month === 1) c.firstMonthPayment += extra;
      if (c.balance <= 1 && c.paidMonth === 0) {
        c.balance = 0;
        c.paidMonth = month;
      }
    }
  }

  return {
    months: month,
    totalInterest: Math.round(totalInterest),
    cards: state,
  };
}

export function computeDebtPayoffPlan(
  cardSummaries: ComputedAccountSummary[],
  monthlyBudgetInput: number,
  strategy: 'avalanche' | 'snowball'
): DebtPayoffSimulation {
  const activeCards = cardSummaries
    .filter((c) => c.product.kind === 'credit_card' && c.currentBalance > 0)
    .map((c) => {
      const ea = c.product.interestRateEA > 0 ? c.product.interestRateEA : 28;
      const fallbackMin = Math.max(50000, Math.round(c.currentBalance * 0.05));
      const minPay = c.product.minimumPayment > 0 ? Math.min(c.currentBalance, c.product.minimumPayment) : Math.min(c.currentBalance, fallbackMin);
      return {
        id: c.product.id,
        name: c.product.name,
        debt: c.currentBalance,
        ea,
        minPay,
      };
    });

  const totalDebt = activeCards.reduce((sum, c) => sum + c.debt, 0);
  const totalMinimums = activeCards.reduce((sum, c) => sum + c.minPay, 0);

  if (activeCards.length === 0) {
    return {
      totalDebt: 0,
      totalMinimums: 0,
      effectiveMonthlyBudget: 0,
      monthsToDebtFree: 0,
      totalInterestPaid: 0,
      interestSavedVsMinimum: 0,
      cards: [],
      insufficientBudget: false,
    };
  }

  const effectiveMonthlyBudget = Math.max(totalMinimums, monthlyBudgetInput || totalMinimums);
  const insufficientBudget = monthlyBudgetInput > 0 && monthlyBudgetInput < totalMinimums;

  const chosenSim = simulateSchedule(activeCards, effectiveMonthlyBudget, strategy);
  const minOnlySim = simulateSchedule(activeCards, totalMinimums, strategy);

  const ordered = [...chosenSim.cards].sort((a, b) =>
    strategy === 'avalanche' ? b.ea - a.ea || a.debt - b.debt : a.debt - b.debt || b.ea - a.ea
  );

  return {
    totalDebt,
    totalMinimums,
    effectiveMonthlyBudget,
    monthsToDebtFree: chosenSim.months,
    totalInterestPaid: chosenSim.totalInterest,
    interestSavedVsMinimum: Math.max(0, minOnlySim.totalInterest - chosenSim.totalInterest),
    insufficientBudget,
    cards: ordered.map((c, idx) => ({
      id: c.id,
      name: c.name,
      debt: c.debt,
      interestRateEA: c.ea,
      minimumPayment: c.minPay,
      recommendedFirstMonthPayment: Math.round(c.firstMonthPayment),
      monthsToPayoff: c.paidMonth || chosenSim.months,
      priorityOrder: idx + 1,
    })),
  };
}

// Subscriptions & Recurring Payments Analytics
export type SubscriptionMonthStatus =
  | 'paused'
  | 'paid'
  | 'overdue'
  | 'due_soon'
  | 'upcoming'
  | 'not_due';

export interface SubscriptionComputedItem {
  item: RecurringPaymentRecord;
  isDueThisMonth: boolean;
  isPaidThisMonth: boolean;
  paidViaMovementThisMonth: boolean;
  paidThisMonthAmount: number;
  expectedThisMonthAmount: number;
  monthlyEquivalent: number;
  annualEquivalent: number;
  totalPaidYear: number;
  totalPaidAllTime: number;
  paymentsCount: number;
  averagePayment: number;
  lastPaymentDate: string;
  matchedTransactions: TransactionRecord[];
  daysUntilDue: number | null;
  status: SubscriptionMonthStatus;
}

export interface SubscriptionsSummary {
  items: SubscriptionComputedItem[];
  activeCount: number;
  pausedCount: number;
  subscriptionsCount: number;
  billsCount: number;
  monthlyBurn: number;
  annualBurn: number;
  dueThisMonthTotal: number;
  paidThisMonthTotal: number;
  pendingThisMonthTotal: number;
  dueThisMonthCount: number;
  paidThisMonthCount: number;
  pendingThisMonthCount: number;
  overdueCount: number;
  dueSoonCount: number;
  totalPaidYear: number;
  totalPaidAllTime: number;
  byDayOfMonth: Record<number, SubscriptionComputedItem[]>;
}

export interface DetectedRecurringCandidate {
  id: string;
  title: string;
  kind: RecurringKind;
  estimatedAmount: number;
  suggestedDueDay: number;
  suggestedAccount: string;
  suggestedCategory: string;
  occurrencesCount: number;
  distinctMonths: number;
  totalPaidSoFar: number;
  lastDate: string;
}

const KNOWN_SUBSCRIPTION_BRANDS = [
  'netflix',
  'spotify',
  'youtube',
  'disney',
  'hbo',
  'max',
  'amazon prime',
  'prime video',
  'apple',
  'icloud',
  'google one',
  'google storage',
  'chatgpt',
  'openai',
  'claude',
  'anthropic',
  'canva',
  'adobe',
  'microsoft',
  'office 365',
  'notion',
  'figma',
  'dropbox',
  'crunchyroll',
  'paramount',
  'rappi pro',
  'rappiprime',
  'meli+',
  'smart fit',
  'smartfit',
  'bodytech',
  'audible',
  'duolingo',
  'playstation',
  'xbox',
  'nintendo',
  'uber one',
];

const KNOWN_BILL_BRANDS = [
  'claro',
  'movistar',
  'tigo',
  'wom',
  'etb',
  'directv',
  'colsanitas',
  'sura',
  'sanitas',
  'compania de seguros',
  'seguros',
  'enel',
  'codensa',
  'vanti',
  'epm',
  'essa',
  'acueducto',
  'gases de',
  'arriendo',
  'administracion',
];

function normalizeLabelForMatch(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(com|co|sa|sas|ltda|pagos|pago|pse|recarga|factura|plan|mes|mensual|colombia)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getMonthlyEquivalent(amount: number, cycle: BillingCycle): number {
  const safe = Number.isFinite(amount) && amount > 0 ? amount : 0;
  switch (cycle) {
    case 'biweekly':
      return Math.round(safe * 2);
    case 'quarterly':
      return Math.round(safe / 3);
    case 'semiannual':
      return Math.round(safe / 6);
    case 'annual':
      return Math.round(safe / 12);
    default:
      return Math.round(safe);
  }
}

export function isRecurringDueInMonth(item: RecurringPaymentRecord, monthKey: string): boolean {
  const monthNum = Number(monthKey.slice(5, 7));
  if (!monthNum || monthNum < 1 || monthNum > 12) return true;
  if (item.billingCycle === 'monthly' || item.billingCycle === 'biweekly') return true;
  const anchor = item.billingMonth >= 1 && item.billingMonth <= 12 ? item.billingMonth : 1;
  const diff = (monthNum - anchor + 12) % 12;
  if (item.billingCycle === 'annual') return diff === 0;
  if (item.billingCycle === 'semiannual') return diff % 6 === 0;
  if (item.billingCycle === 'quarterly') return diff % 3 === 0;
  return true;
}

function doesTransactionMatchRecurring(tx: TransactionRecord, rec: RecurringPaymentRecord): boolean {
  if (tx.type !== 'expense') return false;
  if (tx.externalId && tx.externalId.startsWith(`rec:${rec.id}:`)) return true;

  const recNorm = normalizeLabelForMatch(rec.title);
  if (recNorm.length < 3) return false;

  const txText = normalizeLabelForMatch(`${tx.merchant} ${tx.note}`);
  if (!txText) return false;

  let textMatched = false;
  if (txText.includes(recNorm) || (recNorm.length >= 4 && txText.split(' ').some((w) => w.length >= 4 && recNorm.includes(w)))) {
    textMatched = true;
  } else {
    const recTokens = recNorm.split(' ').filter((w) => w.length >= 3);
    if (recTokens.length > 0 && recTokens.every((t) => txText.includes(t))) {
      textMatched = true;
    }
  }

  if (!textMatched) return false;

  // Guard against wildly unrelated amounts (allow variable utilities or FX drift)
  const ratio = tx.amount / Math.max(1, rec.amount);
  return ratio >= 0.25 && ratio <= 3.5;
}

export function computeSubscriptionsSummary(
  recurringPayments: RecurringPaymentRecord[],
  allTransactions: TransactionRecord[],
  monthKey: string
): SubscriptionsSummary {
  const todayIso = getTodayIso();
  const currentMonthKey = todayIso.slice(0, 7);
  const todayDay = Number(todayIso.slice(8, 10)) || 1;
  const targetYear = monthKey.slice(0, 4);
  const [yr, mo] = monthKey.split('-').map(Number);
  const daysInMonth = yr && mo ? new Date(yr, mo, 0).getDate() : 30;

  const expenseTxs = allTransactions.filter((t) => t.type === 'expense');
  const byDayOfMonth: Record<number, SubscriptionComputedItem[]> = {};

  const items: SubscriptionComputedItem[] = recurringPayments.map((item) => {
    const isDueThisMonth = item.active && isRecurringDueInMonth(item, monthKey);
    const expectedThisMonthAmount =
      !isDueThisMonth
        ? 0
        : item.billingCycle === 'biweekly'
        ? Math.round(item.amount * 2)
        : Math.round(item.amount);
    const monthlyEquivalent = getMonthlyEquivalent(item.amount, item.billingCycle);
    const annualEquivalent = monthlyEquivalent * 12;

    const matchedTransactions = expenseTxs
      .filter((tx) => doesTransactionMatchRecurring(tx, item))
      .sort((a, b) => b.date.localeCompare(a.date));

    const monthMatched = matchedTransactions.filter((tx) => tx.monthKey === monthKey);
    const yearMatched = matchedTransactions.filter((tx) => tx.date.startsWith(`${targetYear}-`));

    const paidViaMovementThisMonth = monthMatched.length > 0;
    const isPaidThisMonth = item.lastPaidMonth === monthKey || paidViaMovementThisMonth;

    const paidThisMonthAmount = paidViaMovementThisMonth
      ? monthMatched.reduce((sum, tx) => sum + tx.amount, 0)
      : item.lastPaidMonth === monthKey
      ? expectedThisMonthAmount || item.amount
      : 0;

    let totalPaidYear = yearMatched.reduce((sum, tx) => sum + tx.amount, 0);
    if (totalPaidYear === 0 && item.lastPaidMonth.startsWith(`${targetYear}-`)) {
      totalPaidYear = item.amount;
    }

    let totalPaidAllTime = matchedTransactions.reduce((sum, tx) => sum + tx.amount, 0);
    if (totalPaidAllTime === 0 && item.lastPaidMonth) {
      totalPaidAllTime = item.amount;
    }

    const paymentsCount =
      matchedTransactions.length > 0 ? matchedTransactions.length : item.lastPaidMonth ? 1 : 0;
    const averagePayment = paymentsCount > 0 ? Math.round(totalPaidAllTime / paymentsCount) : item.amount;
    const lastPaymentDate =
      matchedTransactions[0]?.date ||
      (item.lastPaidMonth
        ? `${item.lastPaidMonth}-${String(Math.min(item.dueDay, 28)).padStart(2, '0')}`
        : '');

    const clampedDueDay = Math.min(Math.max(1, item.dueDay), daysInMonth);
    const daysUntilDue =
      monthKey === currentMonthKey
        ? clampedDueDay - todayDay
        : monthKey < currentMonthKey
        ? -1
        : clampedDueDay;

    let status: SubscriptionMonthStatus = 'upcoming';
    if (!item.active) {
      status = 'paused';
    } else if (!isDueThisMonth) {
      status = 'not_due';
    } else if (isPaidThisMonth) {
      status = 'paid';
    } else if (monthKey < currentMonthKey || (monthKey === currentMonthKey && clampedDueDay < todayDay)) {
      status = 'overdue';
    } else if (monthKey === currentMonthKey && clampedDueDay - todayDay <= 5) {
      status = 'due_soon';
    } else {
      status = 'upcoming';
    }

    const computed: SubscriptionComputedItem = {
      item,
      isDueThisMonth,
      isPaidThisMonth,
      paidViaMovementThisMonth,
      paidThisMonthAmount,
      expectedThisMonthAmount,
      monthlyEquivalent,
      annualEquivalent,
      totalPaidYear,
      totalPaidAllTime,
      paymentsCount,
      averagePayment,
      lastPaymentDate,
      matchedTransactions,
      daysUntilDue,
      status,
    };

    if (item.active && isDueThisMonth) {
      if (!byDayOfMonth[clampedDueDay]) byDayOfMonth[clampedDueDay] = [];
      byDayOfMonth[clampedDueDay].push(computed);
    }

    return computed;
  });

  const activeItems = items.filter((i) => i.item.active);
  const dueItems = activeItems.filter((i) => i.isDueThisMonth);
  const monthlyBurn = activeItems.reduce((sum, i) => sum + i.monthlyEquivalent, 0);

  return {
    items,
    activeCount: activeItems.length,
    pausedCount: items.length - activeItems.length,
    subscriptionsCount: activeItems.filter((i) => i.item.kind === 'subscription').length,
    billsCount: activeItems.filter((i) => i.item.kind === 'bill').length,
    monthlyBurn,
    annualBurn: monthlyBurn * 12,
    dueThisMonthTotal: dueItems.reduce((sum, i) => sum + i.expectedThisMonthAmount, 0),
    paidThisMonthTotal: dueItems.reduce((sum, i) => sum + i.paidThisMonthAmount, 0),
    pendingThisMonthTotal: dueItems
      .filter((i) => !i.isPaidThisMonth)
      .reduce((sum, i) => sum + i.expectedThisMonthAmount, 0),
    dueThisMonthCount: dueItems.length,
    paidThisMonthCount: dueItems.filter((i) => i.isPaidThisMonth).length,
    pendingThisMonthCount: dueItems.filter((i) => !i.isPaidThisMonth).length,
    overdueCount: dueItems.filter((i) => i.status === 'overdue').length,
    dueSoonCount: dueItems.filter((i) => i.status === 'due_soon').length,
    totalPaidYear: items.reduce((sum, i) => sum + i.totalPaidYear, 0),
    totalPaidAllTime: items.reduce((sum, i) => sum + i.totalPaidAllTime, 0),
    byDayOfMonth,
  };
}

export function detectUntrackedRecurringCharges(
  allTransactions: TransactionRecord[],
  recurringPayments: RecurringPaymentRecord[]
): DetectedRecurringCandidate[] {
  const existingTitles = recurringPayments.map((r) => normalizeLabelForMatch(r.title)).filter(Boolean);
  const groups = new Map<string, TransactionRecord[]>();

  for (const tx of allTransactions) {
    if (tx.type !== 'expense') continue;
    if (tx.externalId && tx.externalId.startsWith('rec:')) continue;
    const rawName = (tx.merchant || '').trim();
    const norm = normalizeLabelForMatch(rawName);
    if (norm.length < 3) continue;

    // Skip if already tracked
    const alreadyTracked = existingTitles.some(
      (et) => et.length >= 3 && (norm.includes(et) || et.includes(norm))
    );
    if (alreadyTracked) continue;

    // Group by first 2 significant words so slight merchant suffixes merge
    const groupKey = norm.split(' ').slice(0, 2).join(' ');
    const list = groups.get(groupKey) || [];
    list.push(tx);
    groups.set(groupKey, list);
  }

  const candidates: DetectedRecurringCandidate[] = [];

  for (const [key, txs] of groups.entries()) {
    const distinctMonthsSet = new Set(txs.map((t) => t.monthKey));
    const distinctMonths = distinctMonthsSet.size;
    const isKnownSub = KNOWN_SUBSCRIPTION_BRANDS.some((b) => key.includes(b));
    const isKnownBill = KNOWN_BILL_BRANDS.some((b) => key.includes(b));

    if (distinctMonths < 2 && !isKnownSub && !isKnownBill) continue;

    // If not a known brand, ensure amounts are reasonably consistent (not random grocery trips)
    const sortedByDate = [...txs].sort((a, b) => b.date.localeCompare(a.date));
    const amounts = sortedByDate.map((t) => t.amount).sort((a, b) => a - b);
    const median = amounts[Math.floor(amounts.length / 2)] || sortedByDate[0].amount;

    if (!isKnownSub && !isKnownBill) {
      const withinBand = amounts.filter((a) => Math.abs(a - median) / Math.max(1, median) <= 0.25).length;
      const ratioConsistent = withinBand / amounts.length;
      // Ignore frequent daily purchases (e.g., > 2 times per month on average)
      if (txs.length / Math.max(1, distinctMonths) > 2.2 || ratioConsistent < 0.6) continue;
    }

    const latest = sortedByDate[0];
    const days = sortedByDate
      .map((t) => Number(t.date.slice(8, 10)))
      .filter((d) => d >= 1 && d <= 31);
    const suggestedDueDay = days.length > 0 ? Math.round(days.reduce((s, d) => s + d, 0) / days.length) : 15;

    candidates.push({
      id: `det_${key.replace(/\s+/g, '_')}`,
      title: latest.merchant.trim().slice(0, 80),
      kind: isKnownBill || latest.category === 'Servicios y Hogar' ? 'bill' : 'subscription',
      estimatedAmount: Math.round(latest.amount),
      suggestedDueDay: Math.max(1, Math.min(31, suggestedDueDay)),
      suggestedAccount: latest.account,
      suggestedCategory: isKnownSub ? 'Suscripciones y Telefonía' : latest.category,
      occurrencesCount: txs.length,
      distinctMonths,
      totalPaidSoFar: txs.reduce((s, t) => s + t.amount, 0),
      lastDate: latest.date,
    });
  }

  return candidates
    .sort((a, b) => b.distinctMonths - a.distinctMonths || b.totalPaidSoFar - a.totalPaidSoFar)
    .slice(0, 8);
}
