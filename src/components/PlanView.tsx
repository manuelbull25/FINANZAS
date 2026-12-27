import React, { useMemo, useState } from 'react';
import { CalendarCheck2, Check, ChevronRight, FolderTree, Plus, Trash2 } from 'lucide-react';
import { MonthlyAnalytics } from '../lib/financeMath';
import { RecurringPaymentInput } from '../lib/firestoreRepo';
import {
  BILLING_CYCLE_LABELS,
  BudgetRecord,
  CategoryMeta,
  CurrencyCode,
  formatMoney,
  RecurringPaymentRecord,
} from '../types';

interface Props {
  monthKey: string;
  currency: CurrencyCode;
  accounts: string[];
  allCategories: CategoryMeta[];
  analytics: MonthlyAnalytics;
  budgets: BudgetRecord[];
  recurringPayments: RecurringPaymentRecord[];
  onOpenCategories: () => void;
  onOpenSubscriptions: () => void;
  onSaveBudget: (category: string, limitAmount: number, existingId?: string) => Promise<void>;
  onDeleteBudget: (budgetId: string) => Promise<void>;
  onAddRecurring: (item: RecurringPaymentInput) => Promise<void>;
  onMarkRecurringPaid: (payment: RecurringPaymentRecord) => Promise<void>;
  onDeleteRecurring: (paymentId: string) => Promise<void>;
}

export const PlanView: React.FC<Props> = ({
  monthKey,
  currency,
  accounts,
  allCategories,
  analytics,
  budgets,
  recurringPayments,
  onOpenCategories,
  onOpenSubscriptions,
  onSaveBudget,
  onDeleteBudget,
  onAddRecurring,
  onMarkRecurringPaid,
  onDeleteRecurring,
}) => {
  const expenseCategories = useMemo(
    () => allCategories.filter((c) => c.kind === 'expense'),
    [allCategories]
  );
  const [newBudgetCat, setNewBudgetCat] = useState(expenseCategories[0]?.name || 'Mercado');
  const [newBudgetLimit, setNewBudgetLimit] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  const [billTitle, setBillTitle] = useState('');
  const [billCategory, setBillCategory] = useState('Suscripciones y Telefonía');
  const [billAccount, setBillAccount] = useState(accounts[0] || 'BBVA');
  const [billAmount, setBillAmount] = useState('');
  const [billDay, setBillDay] = useState('15');
  const [savingBill, setSavingBill] = useState(false);

  const monthBudgets = budgets.filter((b) => b.monthKey === monthKey);
  const spentMap = new Map(analytics.categories.map((c) => [c.category, c.spent]));

  const handleBudgetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(newBudgetLimit);
    if (!Number.isFinite(num) || num <= 0) return;
    setSavingBudget(true);
    try {
      const existing = monthBudgets.find((b) => b.category === newBudgetCat);
      await onSaveBudget(newBudgetCat, num, existing?.id);
      setNewBudgetLimit('');
    } finally {
      setSavingBudget(false);
    }
  };

  const handleBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(billAmount);
    const day = Number(billDay);
    if (!billTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    setSavingBill(true);
    try {
      await onAddRecurring({
        title: billTitle.trim(),
        category: billCategory,
        account: billAccount,
        amount: num,
        dueDay: Math.max(1, Math.min(31, day || 15)),
        active: true,
        kind: billCategory === 'Suscripciones y Telefonía' ? 'subscription' : 'bill',
        billingCycle: 'monthly',
        billingMonth: 0,
        autoDebit: false,
        notes: '',
      });
      setBillTitle('');
      setBillAmount('');
    } finally {
      setSavingBill(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Monthly Category Budgets */}
      <section className="lg:col-span-7 bg-white rounded-3xl border border-black/[0.06] p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
              Presupuestos del mes
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Define límites claros por categoría o subcategoría para recibir alertas a tiempo
            </p>
          </div>
          <div className="flex items-center gap-3">
            {analytics.totalBudget > 0 && (
              <span className="font-mono-num text-sm font-semibold text-[#1D1D1F]">
                Total: {formatMoney(analytics.totalBudget, currency)}
              </span>
            )}
            <button
              type="button"
              onClick={onOpenCategories}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0] whitespace-nowrap"
            >
              <FolderTree className="w-3.5 h-3.5 text-[#C89B63]" />
              Categorías
            </button>
          </div>
        </div>

        <form
          onSubmit={handleBudgetSubmit}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-4 rounded-2xl bg-[#F5F5F7]"
        >
          <select
            value={newBudgetCat}
            onChange={(e) => setNewBudgetCat(e.target.value)}
            aria-label="Categoría de presupuesto"
            className="sm:col-span-5 h-11 px-3 rounded-xl bg-white border border-black/[0.06] text-xs font-medium text-[#1D1D1F] focus:outline-none"
          >
            {expenseCategories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="1"
            step="any"
            required
            value={newBudgetLimit}
            onChange={(e) => setNewBudgetLimit(e.target.value)}
            placeholder={`Límite (${currency})`}
            className="sm:col-span-4 h-11 px-3.5 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F] focus:outline-none"
          />

          <button
            type="submit"
            disabled={savingBudget}
            className="sm:col-span-3 h-11 px-4 rounded-xl bg-[#0071E3] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#0077ED] disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Guardar
          </button>
        </form>

        {monthBudgets.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-[#1D1D1F]">
              Aún no tienes límites definidos este mes
            </p>
            <p className="text-xs text-[#6E6E73] mt-1 max-w-sm mx-auto">
              Empieza con 3 o 4 categorías clave (como Mercado, Restaurantes y Café, Transporte y
              Viajes o Reynera) para que tu gatica pueda alertarte a tiempo.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {monthBudgets.map((b) => {
              const spent = spentMap.get(b.category) || 0;
              const pct = Math.round((spent / Math.max(1, b.limitAmount)) * 100);
              const remaining = b.limitAmount - spent;
              const statusColor =
                pct >= 100 ? '#DC2626' : pct >= 80 ? '#D97706' : '#16A34A';

              return (
                <div
                  key={b.id}
                  className="py-3.5 border-b border-black/[0.06] last:border-b-0"
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                        {b.category}
                      </p>
                      <p className="text-xs text-[#6E6E73] mt-0.5">
                        {remaining >= 0
                          ? `Te quedan ${formatMoney(remaining, currency)}`
                          : `Excedido por ${formatMoney(Math.abs(remaining), currency)}`}
                        {' · '}
                        <span style={{ color: statusColor }} className="font-semibold">
                          {pct}%
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-num text-xs font-semibold text-[#1D1D1F]">
                        {formatMoney(spent, currency)} / {formatMoney(b.limitAmount, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteBudget(b.id)}
                        aria-label={`Eliminar presupuesto ${b.category}`}
                        className="p-2 rounded-lg text-[#8E8E93] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-[#EFEFF4] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(3, pct))}%`,
                        backgroundColor: statusColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Scheduled Payments & Reminders */}
      <section className="lg:col-span-5 bg-white rounded-3xl border border-black/[0.06] p-6 space-y-6">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1D1D1F]">
              Suscripciones y pagos fijos
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              Vista rápida · consulta el calendario e historial en Suscripciones
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSubscriptions}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline shrink-0 whitespace-nowrap"
          >
            Ver módulo
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleBillSubmit} className="space-y-3 p-4 rounded-2xl bg-[#F5F5F7]">
          <input
            type="text"
            required
            maxLength={100}
            value={billTitle}
            onChange={(e) => setBillTitle(e.target.value)}
            placeholder="Nombre del pago (Ej: Plan Celular Claro, Luz ESSA, Colsanitas)"
            className="w-full h-10 px-3.5 rounded-xl bg-white border border-black/[0.06] text-xs text-[#1D1D1F] focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              required
              min="1"
              step="any"
              value={billAmount}
              onChange={(e) => setBillAmount(e.target.value)}
              placeholder={`Monto (${currency})`}
              className="h-10 px-3.5 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F] focus:outline-none"
            />
            <input
              type="number"
              required
              min="1"
              max="31"
              value={billDay}
              onChange={(e) => setBillDay(e.target.value)}
              placeholder="Día del mes (1-31)"
              className="h-10 px-3.5 rounded-xl bg-white border border-black/[0.06] text-xs font-mono-num text-[#1D1D1F] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={billCategory}
              onChange={(e) => setBillCategory(e.target.value)}
              aria-label="Categoría del pago"
              className="h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs text-[#1D1D1F] focus:outline-none"
            >
              {expenseCategories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={billAccount}
              onChange={(e) => setBillAccount(e.target.value)}
              aria-label="Cuenta del pago"
              className="h-10 px-3 rounded-xl bg-white border border-black/[0.06] text-xs text-[#1D1D1F] focus:outline-none"
            >
              {accounts.map((acc) => (
                <option key={acc} value={acc}>
                  {acc}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={savingBill}
            className="w-full h-10 rounded-xl bg-[#1D1D1F] text-white text-xs font-semibold hover:bg-black disabled:opacity-50"
          >
            {savingBill ? 'Agregando...' : 'Agregar pago programado'}
          </button>
        </form>

        {recurringPayments.length === 0 ? (
          <div className="py-8 text-center">
            <CalendarCheck2 className="w-6 h-6 text-[#8E8E93] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#1D1D1F]">Sin pagos programados</p>
            <p className="text-xs text-[#6E6E73] mt-1">
              Agrega tus compromisos fijos para que entren en tu pronóstico y alertas.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {recurringPayments.map((bill) => {
              const isPaid = bill.lastPaidMonth === monthKey;
              return (
                <div
                  key={bill.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                      {bill.title}
                    </p>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      {BILLING_CYCLE_LABELS[bill.billingCycle]} · Día {bill.dueDay} · {bill.account} ·{' '}
                      <span className="font-mono-num text-[#1D1D1F] font-medium">
                        {formatMoney(bill.amount, currency)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isPaid ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] px-2.5 py-1.5">
                        <Check className="w-3.5 h-3.5" />
                        Pagado
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMarkRecurringPaid(bill)}
                        className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#0071E3] text-xs font-semibold hover:bg-[#DBEAFE] transition-colors"
                      >
                        Registrar pago
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteRecurring(bill.id)}
                      aria-label={`Eliminar pago ${bill.title}`}
                      className="p-2 rounded-lg text-[#8E8E93] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
