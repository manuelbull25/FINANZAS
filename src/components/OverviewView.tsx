import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Mail,
  MessageCircle,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MonthlyAnalytics } from '../lib/financeMath';
import {
  CAT_MOOD_ASSETS,
  CurrencyCode,
  formatMoney,
  TransactionRecord,
} from '../types';
import { CatMascot } from './CatMascot';

interface Props {
  catName: string;
  currency: CurrencyCode;
  analytics: MonthlyAnalytics;
  recentTransactions: TransactionRecord[];
  onOpenChat: (prompt?: string) => void;
  onOpenImport: (tab: 'gmail' | 'csv') => void;
  onOpenAddTx: () => void;
  onEditTx: (tx: TransactionRecord) => void;
  onNavigateTab: (tab: 'home' | 'accounts' | 'movements' | 'subscriptions' | 'plan' | 'reconcile' | 'chat') => void;
}

export const OverviewView: React.FC<Props> = ({
  catName,
  currency,
  analytics,
  recentTransactions,
  onOpenChat,
  onOpenImport,
  onOpenAddTx,
  onEditTx,
  onNavigateTab,
}) => {
  const [petMessage, setPetMessage] = useState<string | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachInsight, setCoachInsight] = useState<{ headline: string; tips: string[] } | null>(null);
  const [coachError, setCoachError] = useState<string | null>(null);

  const asset = CAT_MOOD_ASSETS[analytics.catMood];
  const isCleanStart = recentTransactions.length === 0 && analytics.expenses === 0 && analytics.income === 0;

  const requestCoach = async () => {
    setCoachLoading(true);
    setCoachError(null);
    try {
      const resp = await fetch('/api/forecast/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          catName,
          summary: {
            monthKey: analytics.monthKey,
            income: analytics.income,
            expenses: analytics.expenses,
            netBalance: analytics.netBalance,
            savingsRate: analytics.savingsRate,
            totalBudget: analytics.totalBudget,
            projectedMonthEndExpense: analytics.projectedMonthEndExpense,
            topCategories: analytics.categories.slice(0, 5),
            alerts: analytics.alerts,
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Error al generar diagnóstico.');
      setCoachInsight(data);
    } catch (err: any) {
      setCoachError(err?.message || 'No se pudo consultar el diagnóstico.');
    } finally {
      setCoachLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Focal Hero — Cream Cat Financial Health Companion */}
      <section className="bg-white rounded-3xl border border-black/[0.06] p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <CatMascot
              mood={analytics.catMood}
              catName={catName}
              size="lg"
              onPet={(msg) => {
                setPetMessage(msg);
                window.setTimeout(() => setPetMessage(null), 4500);
              }}
            />

            <div className="max-w-xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73] mb-1.5">
                <span className="font-semibold text-[#1D1D1F]">{catName}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${asset.toneClass}`}>{asset.label}</span>
                <span aria-hidden="true">·</span>
                <span>{analytics.healthLabel}</span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F] leading-tight">
                {isCleanStart
                  ? 'Empecemos tu orden financiero desde cero'
                  : `Balance del mes: ${formatMoney(analytics.netBalance, currency)}`}
              </h2>

              <p className="text-sm text-[#6E6E73] mt-2 leading-relaxed">
                {petMessage || analytics.catStatusMessage}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={() => onOpenChat()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors min-h-[42px]"
                >
                  <MessageCircle className="w-4 h-4" />
                  Hablar con {catName}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenImport('gmail')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors min-h-[42px]"
                >
                  <Mail className="w-4 h-4 text-[#0071E3]" />
                  Sincronizar Gmail
                </button>

                <button
                  type="button"
                  onClick={() => onOpenImport('csv')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors min-h-[42px]"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
                  Importar CSV Wallet
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateTab('reconcile')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5F5F7] text-[#1D1D1F] text-xs font-semibold hover:bg-[#EBEBF0] transition-colors min-h-[42px]"
                >
                  <FileText className="w-4 h-4 text-[#C89B63]" />
                  Subir extracto PDF
                </button>
              </div>
            </div>
          </div>

          {/* Health Ring */}
          <div className="flex lg:flex-col items-center gap-4 lg:gap-2 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-black/[0.06] lg:pl-8 shrink-0">
            <div className="relative w-24 h-24">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#EFEFF4"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke={
                    analytics.healthScore >= 80
                      ? '#16A34A'
                      : analytics.healthScore >= 60
                      ? '#0071E3'
                      : '#D97706'
                  }
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${(analytics.healthScore / 100) * 264} 264`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono-num text-xl font-bold text-[#1D1D1F]">
                  {analytics.healthScore}
                </span>
                <span className="text-[10px] text-[#6E6E73]">salud</span>
              </div>
            </div>
            <div className="text-left lg:text-center">
              <p className="text-xs font-semibold text-[#1D1D1F]">Ahorro estimado</p>
              <p className="font-mono-num text-sm font-semibold text-[#16A34A]">
                {analytics.income > 0 ? `${analytics.savingsRate}%` : 'Sin ingresos aún'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: Clean 4-Metric Financial Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Ingresos del mes</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#16A34A] mt-1.5">
            {formatMoney(analytics.income, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">Salarios y entradas</p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Gastos del mes</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#1D1D1F] mt-1.5">
            {formatMoney(analytics.expenses, currency)}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">
            Ritmo diario: {formatMoney(analytics.dailyBurnRate, currency)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Presupuesto usado</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#1D1D1F] mt-1.5">
            {analytics.totalBudget > 0 ? `${analytics.budgetUsedPercent}%` : 'Sin definir'}
          </p>
          <p className="text-[11px] text-[#8E8E93] mt-1">
            {analytics.totalBudget > 0
              ? `Meta: ${formatMoney(analytics.totalBudget, currency)}`
              : 'Crea límites en Plan'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-black/[0.06] p-5">
          <p className="text-xs text-[#6E6E73]">Pronóstico cierre mes</p>
          <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#0071E3] mt-1.5">
            {formatMoney(analytics.projectedMonthEndExpense, currency)}
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab('subscriptions')}
            className="text-[11px] text-[#0071E3] hover:underline mt-1 text-left"
          >
            Fijos pendientes: {formatMoney(analytics.upcomingUnpaidBills, currency)} →
          </button>
        </div>
      </section>

      {/* Row 3: Smart Alerts (only when real alerts exist) */}
      {analytics.alerts.length > 0 && (
        <section className="bg-white rounded-3xl border border-black/[0.06] p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-base font-bold text-[#1D1D1F]">
              Alertas activas ({analytics.alerts.length})
            </h3>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('subscriptions')}
                className="text-xs font-semibold text-[#0071E3] hover:underline"
              >
                Ver suscripciones
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('plan')}
                className="text-xs font-semibold text-[#6E6E73] hover:text-[#1D1D1F] hover:underline"
              >
                Ver presupuestos
              </button>
            </div>
          </div>
          <div className="divide-y divide-black/[0.06]">
            {analytics.alerts.slice(0, 5).map((alert) => (
              <div key={alert.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                {alert.severity === 'danger' ? (
                  <AlertTriangle className="w-4 h-4 text-[#DC2626] mt-0.5 shrink-0" />
                ) : (
                  <CalendarClock className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#1D1D1F]">{alert.title}</p>
                  <p className="text-xs text-[#6E6E73] mt-0.5">{alert.detail}</p>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    alert.severity === 'danger' ? 'text-[#DC2626]' : 'text-[#D97706]'
                  }`}
                >
                  {alert.severity === 'danger' ? 'Urgente' : 'Aviso'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Row 4: Forecast Chart + Category Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cashflow Forecast Chart */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-black/[0.06] p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                Pronóstico de gasto del mes
              </h3>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Gasto acumulado real vs. proyección al cierre del mes
              </p>
            </div>
            <button
              type="button"
              onClick={requestCoach}
              disabled={coachLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-black/[0.08] text-xs font-semibold text-[#1D1D1F] hover:bg-[#F3EFE8] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C89B63]" />
              {coachLoading ? 'Analizando...' : `Consejo de ${catName}`}
            </button>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.forecastSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="actualFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0071E3" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0071E3" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFEFF4" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#8E8E93' }}
                  axisLine={false}
                  tickLine={false}
                  interval={4}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#8E8E93' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v) =>
                    v >= 1000000
                      ? `${(v / 1000000).toFixed(1)}M`
                      : v >= 1000
                      ? `${Math.round(v / 1000)}k`
                      : `${v}`
                  }
                />
                <Tooltip
                  formatter={(value: any, name: any) => [
                    formatMoney(Number(value) || 0, currency),
                    name === 'actual'
                      ? 'Gasto real'
                      : name === 'projected'
                      ? 'Proyección'
                      : 'Meta presupuesto',
                  ]}
                  labelFormatter={(label) => `Día ${label}`}
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid rgba(0,0,0,0.08)',
                    boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="projected"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  strokeWidth={1.8}
                  fill="none"
                />
                {analytics.totalBudget > 0 && (
                  <Area
                    type="monotone"
                    dataKey="budgetLine"
                    stroke="#16A34A"
                    strokeDasharray="2 4"
                    strokeWidth={1.5}
                    fill="none"
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="actual"
                  stroke="#0071E3"
                  strokeWidth={2.5}
                  fill="url(#actualFill)"
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {coachError && (
            <p className="mt-4 text-xs text-[#DC2626]">{coachError}</p>
          )}

          {coachInsight && (
            <div className="mt-4 pt-4 border-t border-black/[0.06]">
              <p className="text-sm font-semibold text-[#1D1D1F]">{coachInsight.headline}</p>
              <ul className="mt-2 space-y-1.5">
                {coachInsight.tips.map((tip, idx) => (
                  <li key={idx} className="text-xs text-[#6E6E73] leading-relaxed">
                    {idx + 1}. {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Category Spending Distribution */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-black/[0.06] p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-base font-bold text-[#1D1D1F]">
                Categorías del mes
              </h3>
              <p className="text-xs text-[#6E6E73] mt-0.5">
                Basadas en tus hábitos y cuentas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('plan')}
              className="text-xs font-semibold text-[#0071E3] hover:underline"
            >
              Ajustar límites
            </button>
          </div>

          {analytics.categories.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#1D1D1F]">Aún no hay gastos este mes</p>
              <p className="text-xs text-[#6E6E73] mt-1 mb-4">
                Cuando registres compras o sincronices Gmail verás aquí el desglose por categoría.
              </p>
              <button
                type="button"
                onClick={onOpenAddTx}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F5F5F7] text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0]"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar gasto
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {analytics.categories.slice(0, 6).map((item) => {
                const pct = item.budget > 0 ? Math.min(100, item.percentOfBudget || 0) : item.percentOfTotal;
                const isOver = item.budget > 0 && item.spent > item.budget;
                return (
                  <div key={item.category}>
                    <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5">
                      <span className="font-semibold text-[#1D1D1F] truncate">{item.category}</span>
                      <span className="font-mono-num text-[#1D1D1F] shrink-0">
                        {formatMoney(item.spent, currency)}
                        {item.budget > 0 && (
                          <span className="text-[#8E8E93]">
                            {' '}
                            / {formatMoney(item.budget, currency)}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EFEFF4] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, pct)}%`,
                          backgroundColor: isOver ? '#DC2626' : item.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Row 5: Recent Transactions */}
      <section className="bg-white rounded-3xl border border-black/[0.06] p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-bold text-[#1D1D1F]">
            Movimientos recientes
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('movements')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] hover:underline"
          >
            Ver todos
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-[#6E6E73]">
              No hay movimientos en este mes todavía. Usa el botón superior, sincroniza Gmail o
              escríbele a {catName}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {recentTransactions.slice(0, 6).map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => onEditTx(tx)}
                className="w-full py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-left hover:bg-[#FAFAFC] -mx-2 px-2 rounded-xl transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      tx.type === 'income'
                        ? 'bg-[#ECFDF5] text-[#16A34A]'
                        : 'bg-[#F5F5F7] text-[#1D1D1F]'
                    }`}
                  >
                    {tx.type === 'income' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1D1D1F] truncate">
                      {tx.merchant || tx.category}
                    </p>
                    <p className="text-xs text-[#6E6E73] truncate">
                      {tx.category} · {tx.account} · {tx.date}
                    </p>
                  </div>
                </div>

                <span
                  className={`font-mono-num text-sm font-semibold shrink-0 ${
                    tx.type === 'income' ? 'text-[#16A34A]' : 'text-[#1D1D1F]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                  {formatMoney(tx.amount, currency)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
