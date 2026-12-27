import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FolderTree,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeSubscriptionsSummary,
  DetectedRecurringCandidate,
  detectUntrackedRecurringCharges,
  SubscriptionComputedItem,
} from '../lib/financeMath';
import { RecurringPaymentInput } from '../lib/firestoreRepo';
import {
  BILLING_CYCLE_LABELS,
  BillingCycle,
  CategoryMeta,
  CurrencyCode,
  formatMoney,
  formatMonthLabel,
  getTodayIso,
  POPULAR_RECURRING_PRESETS,
  RECURRING_KIND_LABELS,
  RecurringKind,
  RecurringPaymentRecord,
  TransactionRecord,
} from '../types';

interface Props {
  monthKey: string;
  currency: CurrencyCode;
  accounts: string[];
  allCategories: CategoryMeta[];
  recurringPayments: RecurringPaymentRecord[];
  allTransactions: TransactionRecord[];
  onOpenCategories: () => void;
  onAddRecurring: (input: RecurringPaymentInput) => Promise<void>;
  onUpdateRecurring: (paymentId: string, input: RecurringPaymentInput) => Promise<void>;
  onToggleActive: (paymentId: string, active: boolean) => Promise<void>;
  onRecordPayment: (
    bill: RecurringPaymentRecord,
    opts: { amount: number; date: string; account: string; createTransaction: boolean }
  ) => Promise<void>;
  onUndoPaidForMonth: (paymentId: string) => Promise<void>;
  onDeleteRecurring: (paymentId: string) => Promise<void>;
}

type FilterTab = 'all' | 'subscription' | 'bill' | 'pending' | 'paid' | 'paused';
type SortMode = 'due' | 'monthly_cost' | 'total_paid';

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const SubscriptionsView: React.FC<Props> = ({
  monthKey,
  currency,
  accounts,
  allCategories,
  recurringPayments,
  allTransactions,
  onOpenCategories,
  onAddRecurring,
  onUpdateRecurring,
  onToggleActive,
  onRecordPayment,
  onUndoPaidForMonth,
  onDeleteRecurring,
}) => {
  const expenseCategories = useMemo(
    () => allCategories.filter((c) => c.kind === 'expense'),
    [allCategories]
  );

  const summary = useMemo(
    () => computeSubscriptionsSummary(recurringPayments, allTransactions, monthKey),
    [recurringPayments, allTransactions, monthKey]
  );

  const detectedCandidates = useMemo(
    () => detectUntrackedRecurringCharges(allTransactions, recurringPayments),
    [allTransactions, recurringPayments]
  );

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [sortMode, setSortMode] = useState<SortMode>('due');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [dismissedDetections, setDismissedDetections] = useState<Set<string>>(new Set());

  // Add / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RecurringPaymentRecord | null>(null);
  const [formKind, setFormKind] = useState<RecurringKind>('subscription');
  const [formTitle, setFormTitle] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formCycle, setFormCycle] = useState<BillingCycle>('monthly');
  const [formDueDay, setFormDueDay] = useState('15');
  const [formBillingMonth, setFormBillingMonth] = useState(String(Number(monthKey.slice(5, 7)) || 1));
  const [formCategory, setFormCategory] = useState('Suscripciones y Telefonía');
  const [formAccount, setFormAccount] = useState(accounts[0] || 'BBVA');
  const [formAutoDebit, setFormAutoDebit] = useState(true);
  const [formNotes, setFormNotes] = useState('');
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Payment confirmation modal state
  const [payingTarget, setPayingTarget] = useState<SubscriptionComputedItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(getTodayIso());
  const [payAccount, setPayAccount] = useState(accounts[0] || 'BBVA');
  const [payCreateTx, setPayCreateTx] = useState(true);
  const [submittingPay, setSubmittingPay] = useState(false);

  const targetYear = monthKey.slice(0, 4);
  const todayIso = getTodayIso();
  const isCurrentMonth = monthKey === todayIso.slice(0, 7);
  const todayDay = Number(todayIso.slice(8, 10)) || 1;

  // Calendar grid geometry for selected monthKey
  const calendarMeta = useMemo(() => {
    const [yr, mo] = monthKey.split('-').map(Number);
    const daysInMonth = yr && mo ? new Date(yr, mo, 0).getDate() : 30;
    const firstWeekdayJs = yr && mo ? new Date(yr, mo - 1, 1).getDay() : 1; // 0=Sun
    const leadingBlanks = (firstWeekdayJs + 6) % 7; // Convert to Monday=0
    return { daysInMonth, leadingBlanks };
  }, [monthKey]);

  const visibleDetections = useMemo(
    () => detectedCandidates.filter((c) => !dismissedDetections.has(c.id)),
    [detectedCandidates, dismissedDetections]
  );

  // Chronological upcoming queue for this month
  const upcomingQueue = useMemo(() => {
    const orderRank: Record<SubscriptionComputedItem['status'], number> = {
      overdue: 0,
      due_soon: 1,
      upcoming: 2,
      paid: 3,
      not_due: 4,
      paused: 5,
    };
    return [...summary.items]
      .filter((entry) => entry.item.active && entry.isDueThisMonth)
      .filter((entry) =>
        selectedCalendarDay !== null
          ? Math.min(entry.item.dueDay, calendarMeta.daysInMonth) === selectedCalendarDay
          : true
      )
      .sort((a, b) => {
        const statusDiff = orderRank[a.status] - orderRank[b.status];
        if (statusDiff !== 0) return statusDiff;
        return a.item.dueDay - b.item.dueDay;
      });
  }, [summary.items, selectedCalendarDay, calendarMeta.daysInMonth]);

  // Filtered & sorted master list
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summary.items
      .filter((entry) => {
        if (filterTab === 'subscription' && entry.item.kind !== 'subscription') return false;
        if (filterTab === 'bill' && entry.item.kind !== 'bill') return false;
        if (filterTab === 'pending' && (!entry.item.active || !entry.isDueThisMonth || entry.isPaidThisMonth)) return false;
        if (filterTab === 'paid' && !entry.isPaidThisMonth) return false;
        if (filterTab === 'paused' && entry.item.active) return false;
        if (q) {
          const hay = `${entry.item.title} ${entry.item.category} ${entry.item.account} ${entry.item.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'monthly_cost') return b.monthlyEquivalent - a.monthlyEquivalent;
        if (sortMode === 'total_paid') return b.totalPaidAllTime - a.totalPaidAllTime;
        // Default: overdue first, then due_soon, then upcoming by dueDay, then paid, then paused
        const rank: Record<SubscriptionComputedItem['status'], number> = {
          overdue: 0,
          due_soon: 1,
          upcoming: 2,
          paid: 3,
          not_due: 4,
          paused: 5,
        };
        const r = rank[a.status] - rank[b.status];
        if (r !== 0) return r;
        return a.item.dueDay - b.item.dueDay;
      });
  }, [summary.items, filterTab, searchQuery, sortMode]);

  const openCreateModal = (preset?: {
    title: string;
    kind: RecurringKind;
    category: string;
    billingCycle: BillingCycle;
    autoDebit: boolean;
    amount: number;
    dueDay?: number;
    account?: string;
  }) => {
    setEditingItem(null);
    setFormKind(preset?.kind || 'subscription');
    setFormTitle(preset?.title || '');
    setFormAmount(preset?.amount ? String(preset.amount) : '');
    setFormCycle(preset?.billingCycle || 'monthly');
    setFormDueDay(String(preset?.dueDay || todayDay));
    setFormBillingMonth(String(Number(monthKey.slice(5, 7)) || 1));
    setFormCategory(
      preset?.category && expenseCategories.some((c) => c.name === preset.category)
        ? preset.category
        : 'Suscripciones y Telefonía'
    );
    setFormAccount(
      preset?.account && accounts.includes(preset.account) ? preset.account : accounts[0] || 'BBVA'
    );
    setFormAutoDebit(preset ? preset.autoDebit : true);
    setFormNotes('');
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (rec: RecurringPaymentRecord) => {
    setEditingItem(rec);
    setFormKind(rec.kind);
    setFormTitle(rec.title);
    setFormAmount(String(rec.amount));
    setFormCycle(rec.billingCycle);
    setFormDueDay(String(rec.dueDay));
    setFormBillingMonth(String(rec.billingMonth || Number(monthKey.slice(5, 7)) || 1));
    setFormCategory(rec.category);
    setFormAccount(accounts.includes(rec.account) ? rec.account : accounts[0] || rec.account);
    setFormAutoDebit(rec.autoDebit);
    setFormNotes(rec.notes || '');
    setFormError(null);
    setEditorOpen(true);
  };

  const openPayModal = (entry: SubscriptionComputedItem) => {
    setPayingTarget(entry);
    setPayAmount(String(entry.item.amount));
    setPayDate(isCurrentMonth ? todayIso : `${monthKey}-${String(Math.min(entry.item.dueDay, calendarMeta.daysInMonth)).padStart(2, '0')}`);
    setPayAccount(
      accounts.includes(entry.item.account) ? entry.item.account : accounts[0] || entry.item.account
    );
    setPayCreateTx(!entry.paidViaMovementThisMonth);
  };

  const handleTrackCandidate = (cand: DetectedRecurringCandidate) => {
    openCreateModal({
      title: cand.title,
      kind: cand.kind,
      category: cand.suggestedCategory,
      billingCycle: 'monthly',
      autoDebit: cand.kind === 'subscription',
      amount: cand.estimatedAmount,
      dueDay: cand.suggestedDueDay,
      account: cand.suggestedAccount,
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(formAmount);
    const numDay = Math.max(1, Math.min(31, Math.round(Number(formDueDay) || 1)));
    if (!formTitle.trim()) {
      setFormError('Escribe el nombre de la suscripción o pago.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError('Ingresa un monto válido mayor a cero.');
      return;
    }

    setSavingForm(true);
    setFormError(null);
    try {
      const payload: RecurringPaymentInput = {
        title: formTitle.trim(),
        kind: formKind,
        category: formCategory,
        account: formAccount,
        amount: numAmount,
        dueDay: numDay,
        active: editingItem ? editingItem.active : true,
        billingCycle: formCycle,
        billingMonth:
          formCycle === 'quarterly' || formCycle === 'semiannual' || formCycle === 'annual'
            ? Number(formBillingMonth) || 1
            : 0,
        autoDebit: formAutoDebit,
        notes: formNotes.trim(),
      };
      if (editingItem) {
        await onUpdateRecurring(editingItem.id, payload);
      } else {
        await onAddRecurring(payload);
      }
      setEditorOpen(false);
      setEditingItem(null);
    } catch (err: any) {
      setFormError(err?.message || 'No se pudo guardar el registro.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingTarget) return;
    const num = Number(payAmount);
    if (!Number.isFinite(num) || num <= 0) return;
    setSubmittingPay(true);
    try {
      await onRecordPayment(payingTarget.item, {
        amount: num,
        date: payDate,
        account: payAccount,
        createTransaction: payCreateTx,
      });
      setPayingTarget(null);
    } finally {
      setSubmittingPay(false);
    }
  };

  const getStatusDisplay = (entry: SubscriptionComputedItem) => {
    switch (entry.status) {
      case 'overdue': {
        const lateDays =
          entry.daysUntilDue !== null && entry.daysUntilDue < 0 ? Math.abs(entry.daysUntilDue) : 0;
        return {
          text:
            isCurrentMonth && lateDays > 0
              ? `Vencido hace ${lateDays} día${lateDays === 1 ? '' : 's'}`
              : 'Pendiente / Vencido',
          colorClass: 'text-[#DC2626]',
          icon: AlertTriangle,
        };
      }
      case 'due_soon': {
        const d = entry.daysUntilDue ?? 0;
        return {
          text: d === 0 ? 'Vence hoy' : `Vence en ${d} día${d === 1 ? '' : 's'}`,
          colorClass: 'text-[#D97706]',
          icon: CalendarClock,
        };
      }
      case 'paid':
        return {
          text: entry.paidViaMovementThisMonth ? 'Pagado (en Movimientos)' : 'Pagado este mes',
          colorClass: 'text-[#16A34A]',
          icon: CheckCircle2,
        };
      case 'paused':
        return {
          text: 'Pausada / Cancelada',
          colorClass: 'text-[#8E8E93]',
          icon: Pause,
        };
      case 'not_due':
        return {
          text: `No cobra en ${MONTH_NAMES_ES[(Number(monthKey.slice(5, 7)) || 1) - 1]}`,
          colorClass: 'text-[#6E6E73]',
          icon: Clock,
        };
      default:
        return {
          text: `Programado día ${entry.item.dueDay}`,
          colorClass: 'text-[#0071E3]',
          icon: Clock,
        };
    }
  };

  const progressPct =
    summary.dueThisMonthTotal > 0
      ? Math.min(100, Math.round((summary.paidThisMonthTotal / summary.dueThisMonthTotal) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Header + Primary Action */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#1D1D1F]">
            Suscripciones y pagos recurrentes
          </h2>
          <p className="text-xs text-[#6E6E73] mt-1">
            Controla exactamente qué se cobra cada mes, cuándo vence y cuánto llevas pagado en el año
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCategories}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white border border-black/[0.06] text-xs font-semibold text-[#1D1D1F] hover:bg-[#FAFAFC] whitespace-nowrap"
          >
            <FolderTree className="w-3.5 h-3.5 text-[#C89B63]" />
            Categorías
          </button>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nueva suscripción o fijo
          </button>
        </div>
      </section>

      {/* Row 1: 4-Metric KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Costo mensual fijo</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#1D1D1F] mt-1.5">
            {formatMoney(summary.monthlyBurn, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">
            Al año: <span className="font-mono-num">{formatMoney(summary.annualBurn, currency)}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Por pagar este mes</p>
          <p
            className={`font-mono-num text-xl sm:text-2xl font-bold mt-1.5 ${
              summary.overdueCount > 0
                ? 'text-[#DC2626]'
                : summary.pendingThisMonthTotal > 0
                ? 'text-[#D97706]'
                : 'text-[#16A34A]'
            }`}
          >
            {formatMoney(summary.pendingThisMonthTotal, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">
            {summary.pendingThisMonthCount === 0
              ? 'Todo al día este mes'
              : `${summary.pendingThisMonthCount} pendiente${summary.pendingThisMonthCount === 1 ? '' : 's'}${
                  summary.overdueCount > 0 ? ` · ${summary.overdueCount} vencido${summary.overdueCount === 1 ? '' : 's'}` : ''
                }`}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Pagado en {formatMonthLabel(monthKey).split(' ')[0]}</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#16A34A] mt-1.5">
            {formatMoney(summary.paidThisMonthTotal, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">
            {summary.paidThisMonthCount} de {summary.dueThisMonthCount} cobros ({progressPct}%)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Acumulado pagado ({targetYear})</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#0071E3] mt-1.5">
            {formatMoney(summary.totalPaidYear, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">
            Histórico total: <span className="font-mono-num">{formatMoney(summary.totalPaidAllTime, currency)}</span>
          </p>
        </div>
      </section>

      {/* Row 2: Auto-Detector for Untracked Recurring Charges */}
      {visibleDetections.length > 0 && (
        <section className="bg-white rounded-3xl border border-black/[0.06] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#C89B63] mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display text-sm font-bold text-[#1D1D1F]">
                  Detectamos {visibleDetections.length} posible{visibleDetections.length === 1 ? '' : 's'} suscripci{visibleDetections.length === 1 ? 'ón' : 'ones'} o cobro{visibleDetections.length === 1 ? '' : 's'} repetido{visibleDetections.length === 1 ? '' : 's'} en tus movimientos
                </h3>
                <p className="text-xs text-[#6E6E73] mt-0.5">
                  Agrégalos con un clic para saber cuándo vuelven a cobrarte y cuánto has pagado en total
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-black/[0.06]">
            {visibleDetections.map((cand) => (
              <div
                key={cand.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#1D1D1F] truncate">{cand.title}</p>
                  <p className="text-xs text-[#6E6E73] mt-0.5">
                    {RECURRING_KIND_LABELS[cand.kind]} · {cand.occurrencesCount} cobro{cand.occurrencesCount === 1 ? '' : 's'} ({cand.distinctMonths} mes{cand.distinctMonths === 1 ? '' : 'es'}) · Día aprox. {cand.suggestedDueDay} · {cand.suggestedAccount} · Pagado:{' '}
                    <span className="font-mono-num font-semibold text-[#1D1D1F]">
                      {formatMoney(cand.totalPaidSoFar, currency)}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num text-xs font-semibold text-[#1D1D1F]">
                    ~{formatMoney(cand.estimatedAmount, currency)}/mes
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTrackCandidate(cand)}
                    className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#0071E3] text-xs font-semibold hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
                  >
                    Rastrear
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedDetections((prev) => {
                        const next = new Set(prev);
                        next.add(cand.id);
                        return next;
                      })
                    }
                    aria-label={`Ocultar sugerencia ${cand.title}`}
                    className="p-1.5 rounded-lg text-[#8E8E93] hover:text-[#1D1D1F] hover:bg-[#F5F5F7]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Row 3: Due-Date Calendar (Left) + Upcoming Payments Checklist (Right) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Monthly Due Calendar */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-black/[0.06] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                  Calendario de pagos · {formatMonthLabel(monthKey)}
                </h3>
                <p className="text-xs text-[#6E6E73] mt-0.5">
                  Toca cualquier día marcado para ver exactamente qué se cobra esa fecha
                </p>
              </div>
              {selectedCalendarDay !== null && (
                <button
                  type="button"
                  onClick={() => setSelectedCalendarDay(null)}
                  className="text-xs font-semibold text-[#0071E3] hover:underline whitespace-nowrap"
                >
                  Ver todo el mes
                </button>
              )}
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center mb-2">
              {WEEKDAYS_ES.map((wd) => (
                <span key={wd} className="text-[11px] font-medium text-[#8E8E93] py-1">
                  {wd}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: calendarMeta.leadingBlanks }).map((_, idx) => (
                <div key={`blank-${idx}`} className="h-12 rounded-xl" />
              ))}
              {Array.from({ length: calendarMeta.daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const dayItems = summary.byDayOfMonth[day] || [];
                const hasItems = dayItems.length > 0;
                const hasOverdue = dayItems.some((d) => d.status === 'overdue');
                const hasDueSoon = dayItems.some((d) => d.status === 'due_soon');
                const allPaid = hasItems && dayItems.every((d) => d.isPaidThisMonth);
                const isTodayCell = isCurrentMonth && day === todayDay;
                const isSelected = selectedCalendarDay === day;
                const dayTotal = dayItems.reduce((s, d) => s + d.expectedThisMonthAmount, 0);

                let cellTone = 'bg-[#FAFAFC] text-[#1D1D1F] hover:bg-[#F2F2F7]';
                if (isSelected) {
                  cellTone = 'bg-[#0071E3] text-white';
                } else if (hasOverdue) {
                  cellTone = 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]';
                } else if (hasDueSoon) {
                  cellTone = 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]';
                } else if (allPaid) {
                  cellTone = 'bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0]';
                } else if (hasItems) {
                  cellTone = 'bg-[#EFF6FF] text-[#0071E3] border border-[#BFDBFE]';
                }

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setSelectedCalendarDay((curr) => (curr === day ? null : day))
                    }
                    className={`h-12 rounded-xl flex flex-col items-center justify-center transition-colors relative ${cellTone} ${
                      isTodayCell && !isSelected ? 'ring-1 ring-[#1D1D1F]' : ''
                    }`}
                  >
                    <span className="font-mono-num text-xs font-semibold leading-none">{day}</span>
                    {hasItems && (
                      <span
                        className={`font-mono-num text-[9px] mt-1 leading-none truncate max-w-[90%] ${
                          isSelected ? 'text-white/90' : 'opacity-80'
                        }`}
                      >
                        {dayTotal >= 1000000
                          ? `${(dayTotal / 1000000).toFixed(1)}M`
                          : dayTotal >= 1000
                          ? `${Math.round(dayTotal / 1000)}k`
                          : dayItems.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-black/[0.06] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6E6E73]">
            <span>
              <strong className="text-[#DC2626]">Rojo</strong>: vencido
            </span>
            <span>
              <strong className="text-[#B45309]">Ámbar</strong>: vence pronto
            </span>
            <span>
              <strong className="text-[#0071E3]">Azul</strong>: programado
            </span>
            <span>
              <strong className="text-[#15803D]">Verde</strong>: pagado
            </span>
          </div>
        </div>

        {/* Chronological Upcoming Queue */}
        <div className="lg:col-span-6 bg-white rounded-3xl border border-black/[0.06] p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                {selectedCalendarDay !== null
                  ? `Cobros del día ${selectedCalendarDay}`
                  : 'Qué toca pagar este mes'}
              </h3>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Ordenado por urgencia: vencidos primero, luego los más cercanos
              </p>
            </div>
            {summary.dueThisMonthTotal > 0 && (
              <span className="font-mono-num text-xs font-semibold text-[#1D1D1F] shrink-0">
                {progressPct}% cubierto
              </span>
            )}
          </div>

          {summary.dueThisMonthTotal > 0 && selectedCalendarDay === null && (
            <div className="h-2 rounded-full bg-[#EFEFF4] overflow-hidden mb-4">
              <div
                className="h-full rounded-full bg-[#16A34A] transition-all duration-300"
                style={{ width: `${Math.max(progressPct > 0 ? 4 : 0, progressPct)}%` }}
              />
            </div>
          )}

          {upcomingQueue.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <Repeat className="w-7 h-7 text-[#8E8E93] mb-2" />
              <p className="text-sm font-semibold text-[#1D1D1F]">
                {selectedCalendarDay !== null
                  ? `Sin pagos programados para el día ${selectedCalendarDay}`
                  : 'Aún no tienes suscripciones ni pagos fijos registrados'}
              </p>
              <p className="text-xs text-[#6E6E73] mt-1 max-w-xs">
                {selectedCalendarDay !== null
                  ? 'Selecciona otro día marcado en el calendario o agrega un nuevo pago para esta fecha.'
                  : 'Registra Netflix, Spotify, internet, celular o servicios para saber siempre cuándo pagar.'}
              </p>
              {selectedCalendarDay === null && (
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar mi primera suscripción
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] overflow-y-auto max-h-[340px] pr-1">
              {upcomingQueue.map((entry) => {
                const statusInfo = getStatusDisplay(entry);
                const StatusIcon = statusInfo.icon;
                return (
                  <div
                    key={entry.item.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                        {entry.item.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-[#6E6E73] mt-0.5">
                        <span className={`inline-flex items-center gap-1 font-semibold ${statusInfo.colorClass}`}>
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                          {statusInfo.text}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Día {entry.item.dueDay}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.item.account}</span>
                        {entry.item.autoDebit && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Débito auto</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono-num text-sm font-semibold text-[#1D1D1F]">
                        {formatMoney(entry.expectedThisMonthAmount, currency)}
                      </span>
                      {entry.isPaidThisMonth ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A]">
                          <Check className="w-3.5 h-3.5" />
                          Pagado
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openPayModal(entry)}
                          className="px-3 py-1.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors whitespace-nowrap"
                        >
                          Pagar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Row 4: Complete Subscriptions & Recurring Bills Ledger + Payment History */}
      <section className="bg-white rounded-3xl border border-black/[0.06] overflow-hidden">
        <div className="p-6 border-b border-black/[0.06] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                Detalle e historial de pagos ({filteredItems.length})
              </h3>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Abre cualquier servicio para ver todas las fechas y montos que ya has pagado
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8E8E93] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar servicio o cuenta..."
                  className="h-9 w-48 sm:w-56 pl-8 pr-3 rounded-xl bg-[#F5F5F7] text-xs text-[#1D1D1F] placeholder:text-[#8E8E93] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                />
              </div>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Ordenar suscripciones"
                className="h-9 px-3 rounded-xl bg-[#F5F5F7] text-xs font-medium text-[#1D1D1F] focus:outline-none"
              >
                <option value="due">Ordenar: Próximo vencimiento</option>
                <option value="monthly_cost">Ordenar: Mayor costo mensual</option>
                <option value="total_paid">Ordenar: Mayor total pagado</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5F5F7] w-fit">
            {(
              [
                { id: 'all', label: `Todos (${summary.items.length})` },
                { id: 'subscription', label: `Suscripciones (${summary.subscriptionsCount})` },
                { id: 'bill', label: `Pagos fijos (${summary.billsCount})` },
                { id: 'pending', label: `Pendientes (${summary.pendingThisMonthCount})` },
                { id: 'paid', label: `Pagados (${summary.paidThisMonthCount})` },
                { id: 'paused', label: `Pausados (${summary.pausedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  filterTab === tab.id ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#1D1D1F]">
              No hay registros en esta vista
            </p>
            <p className="text-xs text-[#6E6E73] mt-1">
              Prueba cambiando el filtro o crea una nueva suscripción / pago recurrente arriba.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {filteredItems.map((entry) => {
              const isExpanded = expandedId === entry.item.id;
              const statusInfo = getStatusDisplay(entry);
              const StatusIcon = statusInfo.icon;

              return (
                <div key={entry.item.id} className={entry.item.active ? '' : 'bg-[#FAFAFC]/70'}>
                  <div className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    {/* Left: Identity + unboxed metadata */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <p className="text-sm font-bold text-[#1D1D1F] truncate">
                          {entry.item.title}
                        </p>
                        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${statusInfo.colorClass}`}>
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                          {statusInfo.text}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#6E6E73] mt-1">
                        <span>{RECURRING_KIND_LABELS[entry.item.kind]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{BILLING_CYCLE_LABELS[entry.item.billingCycle]}</span>
                        <span aria-hidden="true">·</span>
                        <span>Día {entry.item.dueDay}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.item.account}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{entry.item.autoDebit ? 'Débito automático' : 'Pago manual'}</span>
                      </div>
                    </div>

                    {/* Middle: Cost + Total paid so far */}
                    <div className="flex items-center gap-6 shrink-0">
                      <div className="text-left md:text-right">
                        <p className="font-mono-num text-sm font-bold text-[#1D1D1F]">
                          {formatMoney(entry.item.amount, currency)}
                          <span className="text-[11px] font-normal text-[#8E8E93]">
                            {' '}
                            / {BILLING_CYCLE_LABELS[entry.item.billingCycle].toLowerCase()}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#6E6E73] mt-0.5">
                          Pagado en {targetYear}:{' '}
                          <span className="font-mono-num font-semibold text-[#1D1D1F]">
                            {formatMoney(entry.totalPaidYear, currency)}
                          </span>
                          {entry.paymentsCount > 0 && ` (${entry.paymentsCount} cobro${entry.paymentsCount === 1 ? '' : 's'})`}
                        </p>
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.item.active && entry.isDueThisMonth && !entry.isPaidThisMonth && (
                          <button
                            type="button"
                            onClick={() => openPayModal(entry)}
                            className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#0071E3] text-xs font-semibold hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
                          >
                            Registrar pago
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : entry.item.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors whitespace-nowrap"
                        >
                          Historial
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Payment History & Controls */}
                  {isExpanded && (
                    <div className="px-6 pb-5 pt-2 bg-[#FAFAFC] border-t border-black/[0.05] space-y-4">
                      {/* Mini summary figures */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-2 border-b border-black/[0.06]">
                        <div>
                          <p className="text-[11px] text-[#6E6E73]">Equivalente mensual</p>
                          <p className="font-mono-num text-sm font-bold text-[#1D1D1F] mt-0.5">
                            {formatMoney(entry.monthlyEquivalent, currency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[#6E6E73]">Proyección anual</p>
                          <p className="font-mono-num text-sm font-bold text-[#1D1D1F] mt-0.5">
                            {formatMoney(entry.annualEquivalent, currency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[#6E6E73]">Total pagado histórico</p>
                          <p className="font-mono-num text-sm font-bold text-[#0071E3] mt-0.5">
                            {formatMoney(entry.totalPaidAllTime, currency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-[#6E6E73]">Último pago registrado</p>
                          <p className="font-mono-num text-sm font-semibold text-[#1D1D1F] mt-0.5">
                            {entry.lastPaymentDate || 'Sin pagos aún'}
                          </p>
                        </div>
                      </div>

                      {entry.item.notes && (
                        <p className="text-xs text-[#6E6E73]">
                          <span className="font-semibold text-[#1D1D1F]">Nota:</span> {entry.item.notes}
                        </p>
                      )}

                      {/* Matched transaction history */}
                      <div>
                        <p className="text-xs font-semibold text-[#1D1D1F] mb-2">
                          Pagos registrados en tu historial ({entry.matchedTransactions.length})
                        </p>
                        {entry.matchedTransactions.length === 0 ? (
                          <p className="text-xs text-[#6E6E73]">
                            Aún no hay movimientos vinculados a "{entry.item.title}". Cuando registres
                            un pago aquí o importes tus movimientos de Gmail/PDF con este nombre,
                            aparecerán automáticamente con su suma acumulada.
                          </p>
                        ) : (
                          <div className="divide-y divide-black/[0.06] max-h-44 overflow-y-auto">
                            {entry.matchedTransactions.slice(0, 12).map((tx) => (
                              <div
                                key={tx.id}
                                className="py-2 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono-num font-semibold text-[#1D1D1F]">
                                    {tx.date}
                                  </span>
                                  <span className="text-[#6E6E73]">
                                    {' · '}
                                    {tx.merchant || entry.item.title} · {tx.account}
                                  </span>
                                </div>
                                <span className="font-mono-num font-semibold text-[#1D1D1F] shrink-0">
                                  {formatMoney(tx.amount, currency)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Management Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.06]">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(entry.item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/[0.08] text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Editar
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleActive(entry.item.id, !entry.item.active)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/[0.08] text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                          >
                            {entry.item.active ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                Pausar / Cancelar
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 text-[#16A34A]" />
                                Reactivar
                              </>
                            )}
                          </button>

                          {entry.item.lastPaidMonth === monthKey && (
                            <button
                              type="button"
                              onClick={() => onUndoPaidForMonth(entry.item.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/[0.08] text-xs font-semibold text-[#6E6E73] hover:text-[#1D1D1F]"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Desmarcar mes
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteRecurring(entry.item.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Eliminar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal 1: Add / Edit Subscription or Recurring Bill */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl border border-black/[0.08] w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                {editingItem ? `Editar ${editingItem.title}` : 'Nueva suscripción o pago recurrente'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Cerrar"
                className="p-2 rounded-xl text-[#6E6E73] hover:bg-[#F5F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
              {!editingItem && (
                <div>
                  <p className="text-[11px] font-semibold text-[#6E6E73] mb-2">
                    Atajos frecuentes (opcional)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_RECURRING_PRESETS.map((p) => (
                      <button
                        key={p.title}
                        type="button"
                        onClick={() => {
                          setFormTitle(p.title);
                          setFormKind(p.kind);
                          setFormCycle(p.billingCycle);
                          setFormAutoDebit(p.autoDebit);
                          setFormAmount(String(p.suggestedAmount));
                          if (expenseCategories.some((c) => c.name === p.category)) {
                            setFormCategory(p.category);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBF0] text-xs font-medium text-[#1D1D1F] transition-colors whitespace-nowrap"
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Kind segmented toggle */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F5F5F7]">
                {(['subscription', 'bill'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFormKind(k)}
                    className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                      formKind === k ? 'bg-white text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                    }`}
                  >
                    {RECURRING_KIND_LABELS[k]}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                  Nombre del servicio o pago
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ej: Netflix, Spotify, Plan Celular Claro, Luz ESSA"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Valor por cobro ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="29900"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm font-mono-num text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Frecuencia de cobro
                  </label>
                  <select
                    value={formCycle}
                    onChange={(e) => setFormCycle(e.target.value as BillingCycle)}
                    className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] focus:outline-none"
                  >
                    {(Object.keys(BILLING_CYCLE_LABELS) as BillingCycle[]).map((c) => (
                      <option key={c} value={c}>
                        {BILLING_CYCLE_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Día límite / de cobro (1-31)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="31"
                    value={formDueDay}
                    onChange={(e) => setFormDueDay(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm font-mono-num text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  />
                </div>

                {formCycle === 'quarterly' || formCycle === 'semiannual' || formCycle === 'annual' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                      Mes de renovación
                    </label>
                    <select
                      value={formBillingMonth}
                      onChange={(e) => setFormBillingMonth(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] focus:outline-none"
                    >
                      {MONTH_NAMES_ES.map((mName, idx) => (
                        <option key={mName} value={idx + 1}>
                          {mName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                      Cuenta o tarjeta
                    </label>
                    <select
                      value={formAccount}
                      onChange={(e) => setFormAccount(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] focus:outline-none"
                    >
                      {accounts.map((acc) => (
                        <option key={acc} value={acc}>
                          {acc}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {(formCycle === 'quarterly' || formCycle === 'semiannual' || formCycle === 'annual') && (
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Cuenta o tarjeta
                  </label>
                  <select
                    value={formAccount}
                    onChange={(e) => setFormAccount(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] focus:outline-none"
                  >
                    {accounts.map((acc) => (
                      <option key={acc} value={acc}>
                        {acc}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#6E6E73]">Categoría</label>
                  <button
                    type="button"
                    onClick={onOpenCategories}
                    className="text-[11px] font-semibold text-[#0071E3] hover:underline"
                  >
                    + Nueva categoría
                  </button>
                </div>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] focus:outline-none"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#1D1D1F] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formAutoDebit}
                  onChange={(e) => setFormAutoDebit(e.target.checked)}
                  className="w-4 h-4 accent-[#0071E3]"
                />
                <span>
                  <strong>Débito automático</strong> (se cobra solo en tu tarjeta o cuenta)
                </span>
              </label>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                  Nota opcional (correo, plan o recordatorio para cancelar)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ej: Plan familiar compartido / Revisar si lo sigo usando"
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F5F5F7] text-xs text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                />
              </div>

              {formError && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] px-3 py-2 rounded-xl">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 h-11 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="px-5 h-11 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] disabled:opacity-50"
                >
                  {savingForm
                    ? 'Guardando...'
                    : editingItem
                    ? 'Guardar cambios'
                    : 'Agregar al control'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Fast Payment Confirmation */}
      {payingTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl border border-black/[0.08] w-full max-w-md shadow-2xl">
            <div className="px-6 py-4 border-b border-black/[0.06] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                Registrar pago · {payingTarget.item.title}
              </h3>
              <button
                type="button"
                onClick={() => setPayingTarget(null)}
                aria-label="Cerrar"
                className="p-2 rounded-xl text-[#6E6E73] hover:bg-[#F5F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Monto pagado ({currency})
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F5F7] text-sm font-mono-num text-[#1D1D1F] focus:bg-white focus:border focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                    Fecha del pago
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] text-xs font-mono-num text-[#1D1D1F] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E6E73] mb-1">
                  Pagado desde
                </label>
                <select
                  value={payAccount}
                  onChange={(e) => setPayAccount(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] focus:outline-none"
                >
                  {accounts.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#1D1D1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={payCreateTx}
                  onChange={(e) => setPayCreateTx(e.target.checked)}
                  className="w-4 h-4 accent-[#0071E3] mt-0.5"
                />
                <span>
                  <strong>Guardar también en Movimientos</strong> (desmarca si ya lo importaste
                  desde Gmail o PDF para evitar duplicarlo)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingTarget(null)}
                  className="px-4 h-11 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingPay}
                  className="px-5 h-11 rounded-xl bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D] disabled:opacity-50"
                >
                  {submittingPay ? 'Guardando...' : 'Confirmar pago'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
